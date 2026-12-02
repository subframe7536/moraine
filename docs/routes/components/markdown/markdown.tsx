import { useLocation } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { useRouteInfo } from 'solid-file-router'
import { createSignal, onSettled } from 'solid-js'

import type { ComponentApi } from '../../../build/api-doc/types'
import { useTableOfContents } from '../../hooks/use-table-of-contents'

import { DocsApiReference } from './api-reference'
import { ComponentDocContext } from './component-doc.context'
import { DocsPageHeader } from './docs-page-header'
import { DocsPageNavigation } from './navigation'
import { CompactOnThisPage, OnThisPage, useDocsToc } from './toc'

export type ExamplePageApiDoc = ComponentApi

export interface DocsMdxCodeTabItem {
  label: string
  value: string
  html: string
}

export interface RenderExampleMarkdownPageInput {
  routePath: string
  apiDoc?: ExamplePageApiDoc
  sourcePath?: string
  upstreamHref?: string
  children?: JSX.Element
}

export function Markdown(input: RenderExampleMarkdownPageInput) {
  const location = useLocation()
  const routeInfo = useRouteInfo()
  const docsToc = useDocsToc()
  const [articleEl, setArticleEl] = createSignal<HTMLElement>()
  // Index routes in solid-file-router's routeInfo carry a trailing slash (e.g. `/components/accordion/`).
  const info = () =>
    routeInfo[input.routePath] ??
    (input.routePath === '/' ? undefined : routeInfo[`${input.routePath}/`])
  const pageTitle = () => info()?.title ?? ''
  const onThisPageEntries = () => info()?.sections ?? []
  const { activeIds, primaryActiveId, progress, scrollRoot } = useTableOfContents(
    onThisPageEntries,
    () => location.hash || (typeof window === 'undefined' ? '' : window.location.hash),
    articleEl,
  )

  onSettled(() =>
    docsToc?.registerToc({
      pageTitle,
      entries: onThisPageEntries,
      activeIds,
      primaryActiveId,
      progress,
      scrollRoot,
    }),
  )

  return (
    <article ref={setArticleEl} class="text-foreground min-h-screen w-full">
      <CompactOnThisPage
        pageTitle={pageTitle()}
        entries={onThisPageEntries()}
        activeIds={activeIds}
        primaryActiveId={primaryActiveId}
        progress={progress}
        scrollRoot={scrollRoot}
      />

      <div class="px-5 flex gap-8 w-full items-start sm:px-8">
        <div class="mx-auto flex-1 max-w-4xl min-w-0 w-full">
          <DocsPageHeader
            title={pageTitle()}
            description={info()?.description ?? ''}
            surface={info()?.surface ?? 'docs'}
            markdownPath={info()?.markdownPath ?? ''}
            apiDoc={input.apiDoc}
            sourcePath={input.sourcePath}
            upstreamHref={input.upstreamHref}
          />

          <div class="mb-24 mt-8 min-w-0 w-full">
            <ComponentDocContext
              value={{
                name: input.apiDoc?.parts[0]?.name ?? pageTitle(),
                api: input.apiDoc,
              }}
            >
              {input.children}
            </ComponentDocContext>
            <DocsApiReference apiDoc={input.apiDoc} />
            <DocsPageNavigation currentPagePath={input.routePath} />
          </div>
        </div>
        <OnThisPage
          class="overscroll-contain shrink-0 max-h-[calc(100dvh-100px)] w-60 hidden scrollbar-none overflow-y-auto xl:(block top-6 sticky)"
          entries={onThisPageEntries()}
          activeIds={activeIds}
          primaryActiveId={primaryActiveId}
        />
      </div>
    </article>
  )
}
