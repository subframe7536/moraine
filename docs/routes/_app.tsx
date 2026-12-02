import { useIsRouting, useLocation, useNavigate } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { defineRoute } from 'solid-file-router'
import { Show, createEffect, createMemo, createSignal, untrack, Loading } from 'solid-js'

import { Button, MoraineProvider, Progress, Sidebar } from '../../src'
import { createMediaQuery } from '../../src/utils'
import { DOCS_SITE } from '../build/site-meta'
import { DOCS_FOCUS_RING_OFFSET_CLASS } from '../shared/docs-focus.recipe'
import { DOCS_MOBILE_QUERY } from '../shared/docs-layout'

import { DocsHeader, DocsSidebar, DocsSidebarHeader } from './components/layout'
import { DocsTocContext } from './components/markdown/toc'
import type { DocsTocState } from './components/markdown/toc'
import { getDocsPages } from './docs-route'
import { revealHashTarget, useHashScrolling } from './hooks/use-hash-scrolling'
import { useScrollRetention } from './hooks/use-scroll-retention'
import { useTheme } from './hooks/use-theme'
function DocsAppLayout(props: { children?: JSX.Element }): JSX.Element {
  const pages = getDocsPages()
  const location = useLocation()
  const navigate = useNavigate()
  const isRouting = useIsRouting()
  const { theme, updateTheme } = useTheme()
  const [paletteOpen, setPaletteOpen] = createSignal(false)
  const [routingFromPath, setRoutingFromPath] = createSignal<string>()
  const [mainEl, setMainEl] = createSignal<HTMLElement>()
  const [tocState, setTocState] = createSignal<DocsTocState | undefined>(undefined)
  const registerToc = (state: DocsTocState) => {
    setTocState(state)
    return () => {
      setTocState((current) => (current === state ? undefined : current))
    }
  }

  const activePage = createMemo(() => {
    const normalizedPath =
      location.pathname === '/' ? '/' : location.pathname.replaceAll(/\/$/g, '')
    return pages.find((page) => page.path === normalizedPath)?.path ?? ''
  })

  const [committedPage, setCommittedPage] = createSignal(untrack(activePage))
  const navigationLoading = createMemo(() => isRouting() && location.pathname === routingFromPath())
  const isLanding = createMemo(() => location.pathname === '/')
  const isMobile = createMediaQuery(DOCS_MOBILE_QUERY)
  let renderedPage = untrack(committedPage)

  createEffect(
    () => [activePage(), isRouting(), mainEl()] as const,
    ([page, routing, main]) => {
      if (routing) {
        return
      }

      if (page === renderedPage) {
        return
      }

      renderedPage = page
      main?.scrollTo({ top: 0 })
      setCommittedPage(page)
    },
  )

  createEffect(isRouting, (routing) => {
    if (!routing) {
      setRoutingFromPath(undefined)
      return
    }

    setRoutingFromPath((path) => path ?? untrack(() => location.pathname))
  })

  const navigateToPage = (pagePath: string) => {
    const path = pages.find((page) => page.path === pagePath)?.path
    if (path) {
      navigate(path)
    }
  }

  useScrollRetention({
    element: mainEl,
    path: () => location.pathname,
  })
  useHashScrolling({
    element: mainEl,
    path: () => location.pathname,
    hash: () => location.hash,
    ready: () => !isRouting() && committedPage() === activePage(),
  })

  function DocsShell() {
    const frame = Sidebar.useContext()

    return (
      <>
        <a
          href="#main-content"
          class={`z-toast text-foreground px-4 py-2 rounded-md bg-background transition-transform left-1/2 top-2 fixed ${DOCS_FOCUS_RING_OFFSET_CLASS} -translate-x-1/2 -translate-y-full focus-visible:translate-y-0`}
        >
          Skip to main content
        </a>

        <DocsHeader
          pages={pages}
          paletteOpen={paletteOpen}
          setPaletteOpen={setPaletteOpen}
          onNavigate={navigateToPage}
          theme={theme}
          updateTheme={updateTheme}
        />

        <div class="flex flex-1 min-h-0 w-full overflow-hidden">
          <Show when={!isLanding() || frame.mobile()}>
            <Sidebar.Panel data-docs-sidebar class="border-r-0 bg-background">
              <Show when={frame.mobile()}>
                <Sidebar.Header class="p-0">
                  <DocsSidebarHeader />
                </Sidebar.Header>
              </Show>
              <Sidebar.Content class="overscroll-contain">
                <DocsSidebar pages={pages} activePage={committedPage} />
              </Sidebar.Content>
              <Show when={frame.mobile()}>
                <Sidebar.Footer class="p-3 border-t border-border">
                  <Button
                    as="a"
                    href="https://github.com/subframe7536/moraine"
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="ghost"
                    size="sm"
                    leading="i-lucide:github"
                    class="text-xs font-medium h-10 w-full justify-start"
                  >
                    GitHub repository
                  </Button>
                </Sidebar.Footer>
              </Show>
            </Sidebar.Panel>
          </Show>

          <Sidebar.Inset
            id="main-content"
            data-docs-main
            class="overscroll-contain"
            ref={(element) => setMainEl(element)}
            onClick={(event) => {
              if (
                event.defaultPrevented ||
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey ||
                !(event.target instanceof Element)
              ) {
                return
              }
              const anchor = event.target.closest<HTMLAnchorElement>('a[data-toc-id]')
              const root = event.currentTarget
              if (!anchor || !root.contains(anchor)) {
                return
              }
              requestAnimationFrame(() => {
                const target = root.ownerDocument.getElementById(anchor.dataset.tocId ?? '')
                if (root.isConnected && target && root.contains(target)) {
                  revealHashTarget(root, target)
                }
              })
            }}
          >
            <Loading fallback={<div class="px-5 py-8 min-h-screen sm:px-8" />}>
              {props.children}
            </Loading>
          </Sidebar.Inset>
        </div>
      </>
    )
  }

  return (
    <>
      <Show when={navigationLoading()}>
        <Progress
          aria-label="Loading page"
          size="sm"
          class="pointer-events-none inset-x-0 top-0 fixed z-floating"
          classes={{
            track: 'rounded-none bg-transparent',
            indicator: 'rounded-none motion-reduce:animate-none',
          }}
        />
      </Show>
      <DocsTocContext value={{ toc: tocState, registerToc }}>
        <Sidebar mobile={isMobile()} class="flex-col h-dvh max-h-dvh">
          <DocsShell />
        </Sidebar>
      </DocsTocContext>
    </>
  )
}

const DEFAULT_TITLE = 'Moraine Docs'

export const route = defineRoute({
  metadata: {
    title: DEFAULT_TITLE,
    description: DOCS_SITE.description,
    canonical: DOCS_SITE.siteUrl,
    meta: [
      { property: 'og:title', content: DEFAULT_TITLE },
      { property: 'og:description', content: DOCS_SITE.description },
      { property: 'og:url', content: DOCS_SITE.siteUrl },
      { name: 'twitter:title', content: DEFAULT_TITLE },
      { name: 'twitter:description', content: DOCS_SITE.description },
    ],
  },
})

export default function DocsApp(props: { children?: JSX.Element }): JSX.Element {
  return (
    <MoraineProvider>
      <DocsAppLayout>{props.children}</DocsAppLayout>
    </MoraineProvider>
  )
}
