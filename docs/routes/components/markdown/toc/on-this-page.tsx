import { useLocation } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { For, Show, createEffect, createMemo, createSignal, onCleanup } from 'solid-js'

import { FOCUS_VISIBLE_RING_CLASS } from '../../../../../src/theme/recipe-common.recipe'
import { useTableOfContents } from '../../../hooks/use-table-of-contents'
import type { OnThisPageEntry } from '../../../hooks/use-table-of-contents'
import { DOCS_INLINE_CODE_CLASS } from '../markdown.recipe'
function getOnThisPageIndentStyle(level: number) {
  const indentLevel = Math.max(0, level - 1)
  return { 'padding-inline-start': `${indentLevel * 0.75}rem` }
}

export function OnThisPage(props: { entries: Array<OnThisPageEntry>; class?: string }) {
  const location = useLocation()
  const [nav, setNav] = createSignal<HTMLElement>()
  const [list, setList] = createSignal<HTMLElement>()
  const [positions, setPositions] = createSignal(new Map<string, [number, number]>())
  const [listHeight, setListHeight] = createSignal(0)
  const [loaded, setLoaded] = createSignal(false)
  const [scrollRoot, setScrollRoot] = createSignal<HTMLElement>()
  let loadedFrame: number | undefined

  onCleanup(() => {
    if (loadedFrame !== undefined) {
      cancelAnimationFrame(loadedFrame)
    }
  })

  // The page tree is built detached and attached later (after hydration or a client navigation
  // commits), so the scroll root and the heading targets resolve only once the nav is connected.
  createEffect(nav, (element) => {
    if (!element) {
      return
    }
    let frame = 0
    const resolve = () => {
      if (element.isConnected) {
        setScrollRoot(element.closest<HTMLElement>('[data-slot="sidebar-inset"]') ?? undefined)
      } else {
        frame = requestAnimationFrame(resolve)
      }
    }
    resolve()
    return () => cancelAnimationFrame(frame)
  })
  const { activeIds, primaryActiveId } = useTableOfContents(
    () => props.entries,
    () => location.hash || (typeof window === 'undefined' ? '' : window.location.hash),
    scrollRoot,
  )

  const measure = (element: HTMLElement) => {
    const next = new Map<string, [number, number]>()
    for (const anchor of element.querySelectorAll<HTMLAnchorElement>('a[data-toc-id]')) {
      const tocId = anchor.dataset.tocId
      if (tocId) {
        next.set(tocId, [anchor.offsetTop, anchor.offsetTop + anchor.offsetHeight])
      }
    }
    setPositions(next)
    setListHeight(element.offsetHeight)
  }

  createEffect(list, (element) => {
    if (!element) {
      return
    }
    const resizeObserver = new ResizeObserver(() => measure(element))
    resizeObserver.observe(element)
    return () => resizeObserver.disconnect()
  })

  createEffect(
    () => [props.entries, list()] as const,
    ([, element]) => {
      if (element) {
        measure(element)
      }
    },
  )

  const blockStyle = createMemo((): JSX.CSSProperties | undefined => {
    const ids = activeIds()
    const cached = positions()
    const firstId = ids[0]
    const lastId = ids.at(-1)
    const first = firstId ? cached.get(firstId) : undefined
    const last = lastId ? cached.get(lastId) : undefined
    const height = listHeight()
    if (!first || !last || height <= 0) {
      return undefined
    }
    return {
      'clip-path': `inset(${Math.max(0, first[0])}px 0 ${Math.max(0, height - last[1])}px 0 round 8px)`,
    }
  })

  createEffect(
    () => [blockStyle(), loaded()] as const,
    ([style, isLoaded]) => {
      if (style && !isLoaded && loadedFrame === undefined) {
        loadedFrame = requestAnimationFrame(() => {
          loadedFrame = undefined
          setLoaded(true)
        })
      }
    },
  )

  // The nav is its own scroll container; keep the active entry inside it.
  createEffect(
    () => [primaryActiveId(), list()] as const,
    ([id, element]) => {
      if (!id || !element) {
        return
      }
      for (const anchor of element.querySelectorAll<HTMLAnchorElement>('a[data-toc-id]')) {
        if (anchor.dataset.tocId === id) {
          anchor.scrollIntoView({ block: 'nearest' })
          return
        }
      }
    },
  )

  return (
    <nav ref={setNav} aria-label="On This Page" class={props.class}>
      <p class="text-[0.68rem] text-muted-foreground/80 tracking-[0.14em] font-semibold px-3 uppercase">
        On This Page
      </p>
      <Show
        when={props.entries.length > 0}
        fallback={<p class="text-xs text-muted-foreground mt-3">No sections</p>}
      >
        <div ref={setList} class="mt-2 py-1 flex flex-col relative">
          <Show when={blockStyle()}>
            {(style) => (
              <div
                aria-hidden="true"
                data-loaded={loaded() ? '' : undefined}
                class="rounded-lg pointer-events-none inset-0 absolute animate-docs-page-fade-in from-primary/10 to-primary/5 bg-gradient-to-r motion-reduce:transition-none motion-reduce:animate-none motion-safe:data-loaded:transition-clip-path"
                style={style()}
              />
            )}
          </Show>
          <For each={props.entries}>
            {(entry) => (
              <a
                href={`#${encodeURIComponent(entry.id)}`}
                target="_self"
                data-toc-id={entry.id}
                aria-current={primaryActiveId() === entry.id ? 'location' : undefined}
                data-active={activeIds().includes(entry.id) ? '' : undefined}
                class={`text-xs text-muted-foreground leading-7 px-3 py-1 transition-colors relative data-active:text-primary hover:text-foreground ${FOCUS_VISIBLE_RING_CLASS}`}
              >
                <span class="block truncate" style={getOnThisPageIndentStyle(entry.level)}>
                  <Show
                    when={entry.label.startsWith('`') && entry.label.endsWith('`')}
                    fallback={entry.label}
                  >
                    <code class={DOCS_INLINE_CODE_CLASS}>{entry.label.slice(1, -1)}</code>
                  </Show>
                </span>
              </a>
            )}
          </For>
        </div>
      </Show>
    </nav>
  )
}
