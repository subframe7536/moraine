// @vitest-environment node

import { describe, expect, it, vi } from 'vitest'

import type { ComponentApi } from '../api-doc/types.ts'

import { createDocsMdxOptions } from './page.ts'

const BUTTON_API_DOC: ComponentApi = {
  key: 'button',
  name: 'Button',
  kind: 'single',
  parts: [
    {
      id: 'button',
      name: 'Button',
      access: { kind: 'export', name: 'Button' },
      props: [
        {
          name: 'variant',
          optional: true,
          type: 'string',
        },
      ],
    },
  ],
  slots: [],
  dataAttributes: [],
}

vi.mock('../api-doc/load.ts', () => ({
  loadApiDocIndex: () => ({
    components: [
      {
        key: BUTTON_API_DOC.key,
        name: BUTTON_API_DOC.name,
        category: 'buttons',
      },
    ],
  }),
  loadComponentApiDoc: (sourcePath: string) =>
    /[\\/]button[\\/]/.test(sourcePath) ? BUTTON_API_DOC : null,
}))

const FRONTMATTER = {
  title: 'Button',
  description: 'Button description.',
  group: 'Buttons',
  sidebar: { order: 10 },
  search: { tags: ['buttons'] },
}

describe('createDocsMdxOptions', () => {
  it('uses the default MDX route path resolver', () => {
    const projectRoot = '/tmp/moraine-project'
    const options = createDocsMdxOptions(projectRoot)

    expect('transformPath' in options).toBe(false)
    expect(options.jsx).toEqual({ overrides: ['kbd', 'code'] })
    expect(options.components).toBe('/routes/components/markdown/mdx-components')
  })

  it('extends the built-in MDX route with docs metadata and layout content', async () => {
    const projectRoot = '/tmp/moraine-project'
    const options = createDocsMdxOptions(projectRoot)
    const extension = await options.extendLoad?.(
      {
        source: '# Button',
        code: 'function MDXContent() {}',
        component: 'MDXContent',
        frontmatter: FRONTMATTER,
        routeConfig: {},
        data: { __moraineOnThisPageEntries: [{ id: 'button', label: 'Button', level: 1 }] },
      },
      {
        path: 'components/button/index.tsx',
        sourcePath: 'pages/components/button/index.mdx',
        moduleId: '/tmp/button.mdx.solid-file-router.tsx',
      },
    )

    expect(extension?.routeConfig?.info).toMatchObject({
      key: 'button',
      title: 'Button',
      order: 10,
      surface: 'components',
      section: 'buttons',
      markdownPath: '/components/button.md',
      sections: [
        { id: 'button', label: 'Button', level: 1 },
        { id: 'api-reference', label: 'API Reference', level: 1 },
        { id: 'api-props', label: 'Props', level: 2 },
      ],
    })
    expect(extension?.routeConfig?.metadata).toEqual({
      title: 'Button | Moraine',
      description: 'Button description.',
      canonical: 'https://moraine.subf.dev/components/button',
      meta: [
        { property: 'og:title', content: 'Button | Moraine' },
        { property: 'og:description', content: 'Button description.' },
        { property: 'og:url', content: 'https://moraine.subf.dev/components/button' },
        { name: 'twitter:title', content: 'Button | Moraine' },
        { name: 'twitter:description', content: 'Button description.' },
      ],
    })
    expect(extension?.mdxContent).toContain('<components.Markdown')
    expect(extension?.mdxContent).toContain('<MDXContent {...props} />')
    expect(extension?.mdxContent).toContain('routePath={"/components/button"}')
    expect(extension?.mdxContent).not.toContain('metadata={')
    expect(extension?.mdxContent).not.toContain('frontmatter={')
    expect(extension?.mdxContent).not.toContain('onThisPageEntries={')
    expect(extension?.mdxContent).not.toContain('markdownPath={')
  })

  it('adds generated API sections after MDX headings', async () => {
    const options = createDocsMdxOptions('/tmp/moraine-project')
    const extension = await options.extendLoad?.(
      {
        source: '## Usage',
        code: 'function MDXContent() {}',
        component: 'MDXContent',
        frontmatter: FRONTMATTER,
        routeConfig: {},
        data: { __moraineOnThisPageEntries: [{ id: 'usage', label: 'Usage', level: 1 }] },
      },
      {
        path: 'components/(general)/button/index.tsx',
        sourcePath: 'pages/components/(general)/button/index.mdx',
        moduleId: '/tmp/button.mdx.solid-file-router.tsx',
      },
    )

    expect(extension?.routeConfig?.info).toMatchObject({
      sections: [
        { id: 'usage', label: 'Usage', level: 1 },
        { id: 'api-reference', label: 'API Reference', level: 1 },
        { id: 'api-props', label: 'Props', level: 2 },
      ],
    })
  })

  it('preserves MDX heading metadata for pages without an API document', async () => {
    const options = createDocsMdxOptions('/tmp/moraine-project')
    const extension = await options.extendLoad?.(
      {
        source: '## Usage',
        code: 'function MDXContent() {}',
        component: 'MDXContent',
        frontmatter: FRONTMATTER,
        routeConfig: {},
        data: { __moraineOnThisPageEntries: [{ id: 'usage', label: 'Usage', level: 1 }] },
      },
      {
        path: 'components/(form)/input/index.tsx',
        sourcePath: 'pages/components/(form)/input/index.mdx',
        moduleId: '/tmp/input.mdx.solid-file-router.tsx',
      },
    )

    expect(extension?.routeConfig?.info).toMatchObject({
      key: 'input',
      sections: [{ id: 'usage', label: 'Usage', level: 1 }],
    })
  })

  it('uses ordinary documentation metadata for Getting Started', async () => {
    const options = createDocsMdxOptions('/tmp/moraine-project')
    const extension = await options.extendLoad?.(
      {
        source: '# Getting Started',
        code: 'function MDXContent() {}',
        component: 'MDXContent',
        frontmatter: {
          title: 'Getting Started',
          description: 'Install and configure Moraine.',
          sidebar: { order: 1 },
          search: { tags: ['install'] },
        },
        routeConfig: {},
        data: {},
      },
      {
        path: 'docs/(overview)/getting-started.tsx',
        sourcePath: 'pages/docs/(overview)/getting-started.mdx',
        moduleId: '/tmp/start.mdx.solid-file-router.tsx',
      },
    )

    expect(extension?.routeConfig?.info).toMatchObject({
      key: 'getting-started',
      title: 'Getting Started',
    })
    expect(extension?.routeConfig?.metadata).toMatchObject({
      title: 'Getting Started | Moraine',
      canonical: 'https://moraine.subf.dev/docs/getting-started',
    })
  })

  it('defers apiDoc highlighting to virtual:api-doc/<key> when lazyApiDoc is enabled', async () => {
    const options = createDocsMdxOptions('/tmp/moraine-project', { lazyApiDoc: true })
    expect(options.mdastPlugins?.length).toBe(4)

    const extension = await options.extendLoad?.(
      {
        source: '## Usage\n\nUse Button.',
        code: 'function MDXContent() {}',
        component: 'MDXContent',
        frontmatter: FRONTMATTER,
        routeConfig: {},
        data: { __moraineOnThisPageEntries: [{ id: 'button', label: 'Button', level: 1 }] },
      },
      {
        path: 'components/button/index.tsx',
        sourcePath: 'pages/components/button/index.mdx',
      },
    )

    expect(extension?.routeConfig?.info).toMatchObject({
      key: 'button',
      sections: [
        { id: 'button', label: 'Button', level: 1 },
        { id: 'api-reference', label: 'API Reference', level: 1 },
        { id: 'api-props', label: 'Props', level: 2 },
      ],
    })
    expect(extension?.mdxContent).toContain('apiDoc={__moraineApiDoc}')
  })

  it('extracts matching routeConfig in lightweight extendRoute without highlighting or anatomy validation', async () => {
    const options = createDocsMdxOptions('/tmp/moraine-project', { lazyApiDoc: true })
    const routeExtension = await options.extendRoute?.(
      {
        source: [
          '# Button',
          '## Usage',
          '### With `icon`',
          '## Usage',
          '###### Deep heading ignored',
          '<Anatomy value={{root: {missing: true}}} />',
        ].join('\n\n'),
        frontmatter: FRONTMATTER,
        routeConfig: {},
      },
      {
        path: 'components/button/index.tsx',
        sourcePath: 'pages/components/button/index.mdx',
      },
    )

    expect(routeExtension).toEqual({
      info: expect.objectContaining({
        key: 'button',
        sections: [
          { id: 'usage', label: 'Usage', level: 1 },
          { id: 'with-icon', label: 'With icon', level: 2 },
          { id: 'usage-2', label: 'Usage', level: 1 },
          { id: 'api-reference', label: 'API Reference', level: 1 },
          { id: 'api-props', label: 'Props', level: 2 },
        ],
      }),
      metadata: expect.objectContaining({
        title: 'Button | Moraine',
      }),
    })
  })
})
