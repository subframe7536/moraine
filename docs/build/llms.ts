// oxlint-disable eslint/no-await-in-loop -- Document generation order is part of the emitted llms output.
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import type { ServerResponse } from 'node:http'

import path from 'pathe'
import {
  createMdxMdastHandle,
  defineMdastPlugin,
  dropHandle,
  resolveMdastSubscriptions,
  visitMdastHandle,
} from 'satteri'
import type { Plugin } from 'vite'
import YAML from 'yaml'

import packageMetadata from '../../package.json' with { type: 'json' }
import { DEFAULT_ICON_SHORTCUTS } from '../../src/theme/icons.ts'
import { renderAnatomyText } from '../shared/anatomy.ts'
import { formatDocsColorTokenDefault, listDocsColorTokens } from '../shared/color-tokens.ts'

import { parseAnatomyNode, validateAnatomy, validateAnatomyConfig } from './anatomy.ts'
import { loadComponentApiDoc } from './api-doc/load.ts'
import { createApiReferenceModel } from './api-doc/presentation.ts'
import type { PresentationAttributesSection, PresentationPropItem } from './api-doc/presentation.ts'
import type { ComponentApi } from './api-doc/types.ts'
import { readFrontmatterData } from './markdown/frontmatter.ts'
import {
  asObjectRecord,
  getMdxAttributeValue,
  getStaticStringAttribute,
  readCodeTabSource,
} from './markdown/mdx.ts'
import type { MdxNode } from './markdown/mdx.ts'
import { DOCS_MDX_FEATURES } from './markdown/plugins.ts'
import { resolvePreviewFile } from './markdown/previews.ts'
import { parsePreviewCode } from './previews/ast.ts'
import { resolvePreviewExportName } from './previews/module.ts'
import { resolvePreviewComponentSource } from './previews/source.ts'
import { scanDocsRoutes } from './routes.ts'
import type { DocsRouteEntry } from './routes.ts'
export interface LlmsTxtPluginOptions {
  projectRoot: string
  siteName: string
  description: string
  siteUrl: string
}

export interface LlmsDocument {
  fileName: string
  source: string
}

interface MdxComponentNode extends MdxNode {
  name: string
  attributes: Array<unknown>
  start: number
  end: number
  hasChildren: boolean
}

interface PageConversionContext {
  projectRoot: string
  siteUrl: string
  routes: Array<DocsRouteEntry>
  sourcePath: string
  markdownSource?: string
}

const SECTION_TITLES = new Map<string, string>([
  ['overview', 'Overview'],
  ['guides', 'Guides'],
  ['styling', 'Styling'],
  ['utils', 'Utilities'],
  ['composition', 'Composition'],
  ['reference', 'Reference'],
  ['buttons', 'Buttons'],
  ['form', 'Form'],
  ['select', 'Select'],
  ['overlay', 'Overlay'],
  ['navigation', 'Navigation'],
  ['layout', 'Layout'],
  ['display', 'Display'],
  ['hooks', 'Hooks'],
])

function normalizeSiteUrl(siteUrl: string): string {
  return siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`
}

function absoluteUrl(siteUrl: string, value: string): string {
  return new URL(value.replace(/^\//, ''), normalizeSiteUrl(siteUrl)).toString()
}

function markdownFileName(route: DocsRouteEntry): string {
  return route.info.markdownPath.slice(1)
}

function markdownPageUrl(siteUrl: string, route: DocsRouteEntry): string {
  return absoluteUrl(siteUrl, markdownFileName(route))
}

function jsonFileName(route: DocsRouteEntry): string {
  return `${route.info.routePath.slice(1)}.json`
}

function jsonPageUrl(siteUrl: string, route: DocsRouteEntry): string {
  return absoluteUrl(siteUrl, jsonFileName(route))
}

function renderFrontmatter(title: string, description: string): string {
  return `---\n${YAML.stringify({
    title,
    description,
    package: packageMetadata.name,
    version: packageMetadata.version,
    repository: packageMetadata.repository.url.replace(/^git\+/, '').replace(/\.git$/, ''),
  })}---\n\n`
}

function routeByPath(routes: Array<DocsRouteEntry>): Map<string, DocsRouteEntry> {
  return new Map(routes.map((route) => [route.info.routePath, route]))
}

function escapeTableCell(value: string): string {
  return value
    .replaceAll('\\', String.raw`\\`)
    .replaceAll('|', String.raw`\|`)
    .replaceAll(/\r?\n/g, '<br>')
}

function renderTableRow(row: ReadonlyArray<string>): string {
  return `| ${row.map(escapeTableCell).join(' | ')} |`
}

function renderTable(
  rows: ReadonlyArray<ReadonlyArray<string>>,
  headers: ReadonlyArray<string>,
): string {
  return [
    renderTableRow(headers),
    renderTableRow(headers.map(() => '---')),
    ...rows.map(renderTableRow),
  ].join('\n')
}

function renderPropTable(props: ReadonlyArray<PresentationPropItem>, nameColumn = 'Prop'): string {
  const rows = props.map((prop) => [
    `${prop.name}${!prop.optional ? '*' : ''}`,
    prop.type,
    prop.defaultValue ?? '—',
    prop.description ?? '—',
  ])
  return renderTable(rows, [nameColumn, 'Type', 'Default', 'Description'])
}

function renderPropExamples(propItems: ReadonlyArray<PresentationPropItem>): string {
  return propItems
    .flatMap((prop) => {
      const examples = prop.examples
      if (!examples?.length) {
        return []
      }
      return [
        [
          `**\`${prop.name}\` ${examples.length > 1 ? 'examples' : 'example'}**`,
          '',
          ...examples.map((code) => codeFence('tsx', code)),
        ].join('\n'),
      ]
    })
    .join('\n')
}

function renderAttributes(attributes: PresentationAttributesSection): string {
  return renderTable(
    attributes.items.map((attribute) => [
      `\`${attribute.name}\``,
      attribute.slots.map((slot) => `\`${slot}\``).join(', '),
      attribute.description ?? '—',
    ]),
    ['Attributes', 'Slot', 'Description'],
  )
}

function renderApiReference(apiDoc: ComponentApi): string {
  const model = createApiReferenceModel(apiDoc)
  if (!model) {
    return ''
  }

  const output: Array<string> = ['## API Reference', '']
  if (model.attributes) {
    output.push('### Attributes', '', renderAttributes(model.attributes), '')
  }
  output.push('### Props', '')

  if (model.parts.length === 1) {
    const rootPart = model.parts[0]
    if (rootPart) {
      const description = rootPart.description ?? model.description
      if (description) {
        output.push(description, '')
      }
      if (rootPart.props.length > 0) {
        output.push(renderPropTable(rootPart.props), '')
        const examples = renderPropExamples(rootPart.props)
        if (examples) {
          output.push(examples)
        }
      }
    }
  } else {
    for (const part of model.parts) {
      output.push(`#### ${part.heading}`, '')
      if (part.description) {
        output.push(part.description, '')
      }

      if (part.props.length) {
        output.push(renderPropTable(part.props), '')
        const examples = renderPropExamples(part.props)
        if (examples) {
          output.push(examples)
        }
      }
    }
  }

  return `${output.join('\n').trimEnd()}\n`
}

function getComponentAttribute(node: MdxComponentNode, name: string, id: string): string | null {
  return getStaticStringAttribute({ attributes: node.attributes }, node.name, name, id)
}

function codeFence(language: string, source: string): string {
  const fenceLength = Math.max(
    3,
    ...[...source.matchAll(/`+/g)]
      .map((match) => match[0]?.length ?? 0)
      .map((length) => length + 1),
  )
  const fence = '`'.repeat(fenceLength)
  return `${fence}${language}\n${source.trimEnd()}\n${fence}\n`
}

async function renderPreview(previewPath: string, context: PageConversionContext) {
  const previewSourcePath = resolvePreviewFile(context.sourcePath, previewPath)
  const source = await readFile(previewSourcePath, 'utf8')
  resolvePreviewExportName(await parsePreviewCode(source), previewSourcePath)
  const componentSource = await resolvePreviewComponentSource(source, parsePreviewCode)
  if (!componentSource) {
    throw new Error(`[docs-llms] unable to extract the preview component from ${previewSourcePath}`)
  }
  return codeFence('tsx', componentSource)
}

async function renderPreviewNode(node: MdxComponentNode, context: PageConversionContext) {
  const previewPath = getComponentAttribute(node, 'path', context.sourcePath)?.trim()
  if (!previewPath) {
    throw new Error(
      `[docs-llms] <Preview /> requires a static "path" string in ${context.sourcePath}`,
    )
  }
  if (node.hasChildren) {
    throw new Error(`[docs-llms] <Preview /> cannot have children in ${context.sourcePath}`)
  }

  return renderPreview(previewPath, context)
}

function renderCodeTabsNode(node: MdxComponentNode, context: PageConversionContext): string {
  const tabs = (node.children ?? [])
    .map((child) => readCodeTabSource(child, context.markdownSource))
    .filter((item) => item !== null)
  if (tabs.length > 0) {
    return tabs
      .map((item) => {
        const lang = item.lang || 'bash'
        const title = item.title === item.lang ? '' : item.title
        return codeFence(title ? `${lang} ${title}` : lang, item.code)
      })
      .join('\n')
  }

  const items = getMdxAttributeValue(node, 'items')
  if (Array.isArray(items)) {
    return items
      .map(asObjectRecord)
      .filter((item) => item !== null)
      .map((item) => {
        const lang = typeof item.lang === 'string' && item.lang ? item.lang : 'bash'
        const title = typeof item.title === 'string' ? item.title : ''
        const code = typeof item.code === 'string' ? item.code : ''
        return codeFence(title ? `${lang} ${title}` : lang, code)
      })
      .join('\n')
  }

  const packageName = getComponentAttribute(node, 'package', context.sourcePath)?.trim()
  if (packageName) {
    return [
      codeFence('bash bun', `bun add ${packageName}`),
      codeFence('bash pnpm', `pnpm add ${packageName}`),
      codeFence('bash npm', `npm i ${packageName}`),
    ].join('\n')
  }

  return ''
}

function renderComponentNode(
  node: MdxComponentNode,
  context: PageConversionContext,
): Promise<string> | string {
  if (node.name === 'Anatomy') {
    return parseAnatomyNode(node, context.sourcePath).then((value) => {
      const api = loadComponentApiDoc(context.sourcePath)
      const config = validateAnatomyConfig(value, context.sourcePath, api ?? undefined)
      const name =
        api?.parts[0]?.name ??
        readFrontmatterData(context.markdownSource ?? '', context.sourcePath).title
      return codeFence('text', renderAnatomyText(name, config))
    })
  }
  if (node.name === 'IconGallery') {
    return DEFAULT_ICON_SHORTCUTS.map(([name]) => `- \`${name}\``).join('\n')
  }
  if (node.name === 'ColorTokenTable') {
    return [
      '| Token | CSS variable | Light default | Dark default |',
      '| :---- | :----------- | :------------ | :----------- |',
      ...listDocsColorTokens().map(
        (token) =>
          `| \`${token.name}\` | \`${token.cssVariable}\` | ${formatDocsColorTokenDefault(token.defaults.light)} | ${formatDocsColorTokenDefault(token.defaults.dark)} |`,
      ),
    ].join('\n')
  }
  if (node.name === 'ComponentsIndex') {
    const output: Array<string> = []
    for (const section of [
      'layout',
      'display',
      'buttons',
      'form',
      'select',
      'overlay',
      'navigation',
    ]) {
      output.push(`## ${SECTION_TITLES.get(section)}`, '')
      const pages = context.routes
        .filter((route) => route.info.surface === 'components' && route.info.section === section)
        .sort((a, b) => a.info.title.localeCompare(b.info.title))
      for (const page of pages) {
        output.push(
          `- [${page.info.title}](${markdownPageUrl(context.siteUrl, page)}): ${page.info.description}`,
        )
      }
      output.push('')
    }
    return output.join('\n')
  }
  if (node.name === 'HooksIndex') {
    const output: Array<string> = []
    const pages = context.routes
      .filter((route) => route.info.surface === 'hooks' && route.info.routePath !== '/hooks')
      .sort((a, b) => a.info.title.localeCompare(b.info.title))
    for (const page of pages) {
      output.push(
        `- [${page.info.title}](${markdownPageUrl(context.siteUrl, page)}): ${page.info.description}`,
      )
    }
    return output.join('\n')
  }
  if (node.name === '__esm__') {
    return ''
  }
  if (node.name === 'Preview') {
    return renderPreviewNode(node, context)
  }
  if (node.name === 'CodeTabs') {
    return renderCodeTabsNode(node, context)
  }
  if (
    node.name === 'AlertDialog' ||
    node.name === 'Toast' ||
    node.name === 'ToastHosts' ||
    node.name === 'Playground'
  ) {
    return ''
  }
  throw new Error(`[docs-llms] unsupported JSX component <${node.name}> in ${context.sourcePath}`)
}

function copyMdxNode(value: unknown): MdxNode | null {
  const record = asObjectRecord(value)
  if (!record) {
    return null
  }
  const position = asObjectRecord(record.position)
  const start = asObjectRecord(position?.start)
  const end = asObjectRecord(position?.end)
  const children = Array.isArray(record.children)
    ? record.children.map(copyMdxNode).filter((child) => child !== null)
    : undefined
  return {
    ...(typeof record.type === 'string' ? { type: record.type } : {}),
    ...(typeof record.name === 'string' ? { name: record.name } : {}),
    ...(Array.isArray(record.attributes) ? { attributes: [...record.attributes] } : {}),
    ...(typeof record.value === 'string' ? { value: record.value } : {}),
    ...(typeof record.lang === 'string' ? { lang: record.lang } : {}),
    ...(typeof record.meta === 'string' ? { meta: record.meta } : {}),
    ...(typeof start?.offset === 'number' && typeof end?.offset === 'number'
      ? { position: { start: { offset: start.offset }, end: { offset: end.offset } } }
      : {}),
    ...(children ? { children } : {}),
  }
}

function createLlmsMdastPlugin(sourcePath: string, nodes: Array<MdxComponentNode>) {
  const visit = (node: unknown) => {
    const record = asObjectRecord(node)
    const position = asObjectRecord(record?.position)
    const start = asObjectRecord(position?.start)
    const end = asObjectRecord(position?.end)
    if (
      !record ||
      typeof record.name !== 'string' ||
      record.name[0] !== record.name[0]?.toUpperCase() ||
      record.name === 'CodeTabs.Item' ||
      !Array.isArray(record.attributes) ||
      typeof start?.offset !== 'number' ||
      typeof end?.offset !== 'number'
    ) {
      return
    }
    const snapshot = copyMdxNode(node)
    if (!snapshot) {
      return
    }
    nodes.push({
      ...snapshot,
      name: record.name,
      attributes: record.attributes,
      start: start.offset,
      end: end.offset,
      hasChildren: Array.isArray(record.children) && record.children.length > 0,
    })
  }

  return defineMdastPlugin({
    name: `moraine-llms-components-${path.basename(sourcePath)}`,
    mdxJsxFlowElement: visit,
    mdxJsxTextElement: visit,
    mdxjsEsm(node: unknown) {
      const record = asObjectRecord(node)
      const position = asObjectRecord(record?.position)
      const start = asObjectRecord(position?.start)
      const end = asObjectRecord(position?.end)
      if (typeof start?.offset === 'number' && typeof end?.offset === 'number') {
        nodes.push({
          name: '__esm__',
          attributes: [],
          start: start.offset,
          end: end.offset,
          hasChildren: false,
        })
      }
    },
  })
}

async function collectMdxComponents(source: string, sourcePath: string) {
  const nodes: Array<MdxComponentNode> = []
  const plugin = createLlmsMdastPlugin(sourcePath, nodes)
  const handle = createMdxMdastHandle(source, DOCS_MDX_FEATURES, true)
  try {
    await visitMdastHandle(
      handle,
      plugin,
      resolveMdastSubscriptions(plugin),
      source,
      undefined,
      {},
      'mdx',
    )
  } finally {
    dropHandle(handle)
  }
  return nodes
}

async function convertPageMarkdown(
  source: string,
  context: PageConversionContext,
): Promise<string> {
  const markdownSource = source
  const components = await collectMdxComponents(markdownSource, context.sourcePath)
  const pageContext: PageConversionContext = {
    ...context,
    markdownSource,
  }
  const replacements = await Promise.all(
    components.map(async (node) => ({
      start: node.start,
      end: node.end,
      value: await renderComponentNode(node, pageContext),
    })),
  )

  let output = markdownSource
  for (const replacement of replacements.sort((left, right) => right.start - left.start)) {
    output = `${output.slice(0, replacement.start)}${replacement.value}${output.slice(replacement.end)}`
  }

  const frontmatter = readFrontmatterData(source.slice(0, 4096), context.sourcePath)
  output = output.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '')
  // The Playground is docs-only UI, so its section heading goes with it.
  output = output.replace(/^## Playground[ \t]*\r?\n/m, '')
  output = normalizeInternalLinks(output, context.siteUrl, context.routes)
  const header = `# ${frontmatter.title}\n\n> ${frontmatter.description}\n`
  const body = output.trim()
  const apiDoc = loadComponentApiDoc(context.sourcePath)
  const content = `${header}\n${body}${body ? '\n\n' : '\n'}${apiDoc ? `\n${renderApiReference(apiDoc)}` : ''}`
  const normalizedContent = content.replaceAll(/\n{3,}/g, '\n\n')
  return `${renderFrontmatter(frontmatter.title, frontmatter.description)}${normalizedContent}`
}

function normalizeInternalLinks(
  markdown: string,
  siteUrl: string,
  routes: Array<DocsRouteEntry>,
): string {
  const routeMap = routeByPath(routes)
  return markdown.replaceAll(/\]\((\/[^)]+)\)/g, (match, href: string) => {
    const hrefMatch = href.match(/^\/([^?#]*)([?#].*)?$/)
    if (!hrefMatch) {
      return match
    }
    const route = routeMap.get(`/${hrefMatch[1]}`)
    return route ? `](${markdownPageUrl(siteUrl, route)}${hrefMatch[2] ?? ''})` : match
  })
}

export function buildLlmsTxt(
  options: LlmsTxtPluginOptions,
  routes = scanDocsRoutes(options.projectRoot),
) {
  const schemaUrl = absoluteUrl(options.siteUrl, 'component-api.schema.json')
  const output = [
    `# ${options.siteName}`,
    '',
    `> ${options.description}`,
    '',
    `Start with Getting Started and Installation. Use the linked Markdown pages for component behavior, examples, and API details. Component API declarations are also available as structured JSON conforming to the [Component API JSON Schema](${schemaUrl}).`,
  ]
  let currentSurface: string | undefined
  let currentSection: string | undefined
  for (const route of routes) {
    const { surface, section } = route.info
    if (surface !== currentSurface) {
      currentSurface = surface
      currentSection = undefined
      output.push(
        '',
        `## ${surface === 'docs' ? 'Docs' : surface === 'hooks' ? 'Hooks' : 'Components'}`,
        '',
      )
    }
    if (section !== currentSection) {
      currentSection = section
      output.push('', `### ${SECTION_TITLES.get(section) ?? section}`, '')
    }
    const mdUrl = markdownPageUrl(options.siteUrl, route)
    if (route.info.surface === 'components' && route.info.api) {
      const jsonUrl = jsonPageUrl(options.siteUrl, route)
      output.push(
        `- [${route.info.title}](${mdUrl}) ([JSON](${jsonUrl})): ${route.info.description}`,
      )
    } else {
      output.push(`- [${route.info.title}](${mdUrl}): ${route.info.description}`)
    }
  }
  return `${renderFrontmatter(options.siteName, options.description)}${output.join('\n').trimEnd()}\n`
}

export async function buildLlmsDocuments(
  options: LlmsTxtPluginOptions,
): Promise<Array<LlmsDocument>> {
  const routes = scanDocsRoutes(options.projectRoot)
  const documents: Array<LlmsDocument> = [
    { fileName: 'llms.txt', source: buildLlmsTxt(options, routes) },
  ]
  const schemaUrl = absoluteUrl(options.siteUrl, 'component-api.schema.json')
  for (const route of routes) {
    const source = readFileSync(route.sourcePath, 'utf8')
    const apiDoc = loadComponentApiDoc(route.sourcePath)
    if (route.info.surface === 'components' && route.info.routePath !== '/components') {
      await validateAnatomy(source, route.sourcePath, apiDoc ?? undefined)
    }
    documents.push({
      fileName: markdownFileName(route),
      source: await convertPageMarkdown(source, {
        projectRoot: options.projectRoot,
        siteUrl: normalizeSiteUrl(options.siteUrl),
        routes,
        sourcePath: route.sourcePath,
      }),
    })
    if (route.info.surface === 'components' && route.info.api && apiDoc) {
      const componentJson = {
        $schema: schemaUrl,
        ...apiDoc,
      }
      documents.push({
        fileName: jsonFileName(route),
        source: `${JSON.stringify(componentJson, null, 2)}\n`,
      })
    }
  }
  return documents
}

function isLlmsPath(url: string): boolean {
  return (
    url === '/llms.txt' ||
    /^\/(?:docs\/(?:[a-z0-9-]+\/)*[a-z0-9-]+|(?:components|hooks)(?:\/[a-z0-9-]+)?)\.(?:md|json)$/.test(
      url,
    )
  )
}

function sendDocumentResponse(res: ServerResponse, document: LlmsDocument): void {
  const contentType = document.fileName.endsWith('.json')
    ? 'application/json; charset=utf-8'
    : 'text/markdown; charset=utf-8'
  res.statusCode = 200
  res.setHeader('Content-Type', contentType)
  res.setHeader('Cache-Control', 'no-cache')
  res.end(document.source)
}

export function llmsTxtPlugin(options: LlmsTxtPluginOptions): Plugin {
  let documentsPromise: Promise<Array<LlmsDocument>> | undefined
  const pagesRoot = path.resolve(options.projectRoot, 'docs/pages')

  const getDocuments = () => {
    documentsPromise ??= buildLlmsDocuments(options).catch((error: unknown) => {
      documentsPromise = undefined
      throw error
    })
    return documentsPromise
  }

  const invalidate = () => {
    documentsPromise = undefined
  }

  return {
    name: 'moraine-llms-txt',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const requestUrl = request.url ?? '/'
        const pathname = requestUrl.split('?')[0] ?? '/'
        if (!isLlmsPath(pathname)) {
          next()
          return
        }
        try {
          const document = (await getDocuments()).find((item) => `/${item.fileName}` === pathname)
          if (!document) {
            next()
            return
          }
          sendDocumentResponse(response, document)
        } catch (error) {
          next(error)
        }
      })
    },
    watchChange(id) {
      const absoluteId = path.resolve(id)
      if (absoluteId === pagesRoot || absoluteId.startsWith(`${pagesRoot}${path.sep}`)) {
        invalidate()
      }
    },
    async generateBundle() {
      if (this.environment.name === 'ssr') {
        return
      }
      for (const document of await getDocuments()) {
        this.emitFile({ type: 'asset', fileName: document.fileName, source: document.source })
      }
    },
  }
}
