import type { JSX } from '@solidjs/web'
import type { Accessor } from 'solid-js'
import { For, Show, createEffect, createMemo, createSignal, onCleanup } from 'solid-js'

import type { OnThisPageEntry } from '../../../hooks/use-table-of-contents'
import { DOCS_INLINE_CODE_CLASS } from '../markdown.recipe'

const TOC_SCROLL_PADDING = 8

function findScrollContainer(element: HTMLElement): HTMLElement | null {
  let parent = element.parentElement
  while (parent) {
    const { overflowY } = getComputedStyle(parent)
    if (overflowY === 'auto' || overflowY === 'scroll') {
      return parent
    }
    parent = parent.parentElement
  }
  return null
}

function scrollRangeIntoContainer(
  listElement: HTMLElement,
  firstAnchor: HTMLAnchorElement,
  lastAnchor: HTMLAnchorElement,
  instant: boolean,
): boolean {
  const container = findScrollContainer(listElement)
  if (!container) {
    return false
  }

  const containerRect = container.getBoundingClientRect()
  const firstRect = firstAnchor.getBoundingClientRect()
  const lastRect = lastAnchor.getBoundingClientRect()
  if (containerRect.height <= 0 || firstRect.height <= 0 || lastRect.height <= 0) {
    return false
  }

  const rangeTop = firstRect.top
  const rangeBottom = lastRect.bottom
  const rangeHeight = rangeBottom - rangeTop
  const paddedTop = containerRect.top + TOC_SCROLL_PADDING
  const paddedBottom = containerRect.bottom - TOC_SCROLL_PADDING
  const availableHeight = paddedBottom - paddedTop

  let targetTop: number | undefined

  if (rangeHeight > availableHeight) {
    if (instant || rangeTop < paddedTop || rangeTop > paddedBottom) {
      targetTop = Math.max(0, container.scrollTop + (rangeTop - paddedTop))
    }
  } else if (rangeTop < paddedTop || rangeBottom > paddedBottom) {
    if (instant) {
      const rangeCenter = (rangeTop + rangeBottom) / 2
      const containerCenter = (containerRect.top + containerRect.bottom) / 2
      const maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight)
      targetTop = Math.min(
        maxScrollTop,
        Math.max(0, container.scrollTop + (rangeCenter - containerCenter)),
      )
    } else if (rangeTop < paddedTop) {
      targetTop = Math.max(0, container.scrollTop + (rangeTop - paddedTop))
    } else {
      targetTop = container.scrollTop + (rangeBottom - paddedBottom)
    }
  }

  if (targetTop !== undefined) {
    if (instant) {
      container.scrollTop = targetTop
    } else if (typeof container.scrollTo === 'function') {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      container.scrollTo({
        top: targetTop,
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      })
    } else {
      container.scrollTop = targetTop
    }
  }

  return true
}

export function EntryLabel(props: { label: string }) {
  return (
    <Show when={props.label.startsWith('`') && props.label.endsWith('`')} fallback={props.label}>
      <code class={DOCS_INLINE_CODE_CLASS}>{props.label.slice(1, -1)}</code>
    </Show>
  )
}

export interface TocListProps {
  entries: Array<OnThisPageEntry>
  activeIds: Accessor<Array<string>>
  primaryActiveId: Accessor<string>
  class?: string
  /** Typography and inline padding of each link; nesting indents inside it. */
  itemClass: string
  onItemClick?: (event: MouseEvent) => void
}

/**
 * Table of contents links with a highlight block behind the entries in view. The block is a
 * full-size layer clipped to the active range, so moving between sections animates `clip-path`.
 */
export function TocList(props: TocListProps) {
  const [list, setList] = createSignal<HTMLElement>()
  const [positions, setPositions] = createSignal(new Map<string, [number, number]>())
  const [listHeight, setListHeight] = createSignal(0)
  const [loaded, setLoaded] = createSignal(false)
  let loadedFrame: number | undefined
  let hasInitialScrolled = false

  onCleanup(() => {
    if (loadedFrame !== undefined) {
      cancelAnimationFrame(loadedFrame)
    }
  })

  const measure = (element: HTMLElement) => {
    const rootRect = element.getBoundingClientRect()
    const useRect = rootRect.height > 0
    const next = new Map<string, [number, number]>()
    for (const anchor of element.querySelectorAll<HTMLAnchorElement>('a[data-toc-id]')) {
      const tocId = anchor.dataset.tocId
      if (!tocId) {
        continue
      }
      if (useRect) {
        const rect = anchor.getBoundingClientRect()
        const top = rect.top - rootRect.top
        next.set(tocId, [top, top + rect.height])
      } else {
        next.set(tocId, [anchor.offsetTop, anchor.offsetTop + anchor.offsetHeight])
      }
    }
    setPositions(next)
    setListHeight(useRect ? rootRect.height : element.offsetHeight)
  }

  const syncScrollPosition = (
    element: HTMLElement,
    ids: Array<string>,
    primaryId: string,
    instant: boolean,
  ) => {
    const firstId = ids[0] || primaryId
    const lastId = ids.at(-1) || firstId
    if (!firstId) {
      return
    }
    let firstAnchor: HTMLAnchorElement | undefined
    let lastAnchor: HTMLAnchorElement | undefined
    for (const anchor of element.querySelectorAll<HTMLAnchorElement>('a[data-toc-id]')) {
      const tocId = anchor.dataset.tocId
      if (tocId === firstId) {
        firstAnchor = anchor
      }
      if (tocId === lastId) {
        lastAnchor = anchor
      }
    }
    if (!firstAnchor) {
      return
    }
    if (scrollRangeIntoContainer(element, firstAnchor, lastAnchor ?? firstAnchor, instant)) {
      hasInitialScrolled = true
    }
  }

  // Also covers lists that mount hidden (a collapsed panel) and measure once they are shown.
  createEffect(list, (element) => {
    if (!element) {
      return
    }
    const resizeObserver = new ResizeObserver(() => {
      measure(element)
      if (!hasInitialScrolled) {
        syncScrollPosition(element, props.activeIds(), props.primaryActiveId(), true)
      }
    })
    resizeObserver.observe(element)
    return () => resizeObserver.disconnect()
  })

  createEffect(
    () => [props.entries, list()] as const,
    ([, element]) => {
      hasInitialScrolled = false
      if (element) {
        measure(element)
      }
    },
  )

  const blockStyle = createMemo((): JSX.CSSProperties | undefined => {
    const ids = props.activeIds()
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

  // Position immediately on mount/open, then smoothly keep the full active indicator range in view.
  createEffect(
    () => [props.activeIds(), props.primaryActiveId(), list()] as const,
    ([ids, primaryId, element]) => {
      if (!element) {
        return
      }
      syncScrollPosition(element, ids, primaryId, !hasInitialScrolled)
    },
  )

  return (
    <div ref={setList} class={['flex flex-col relative', props.class]}>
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
            aria-current={props.primaryActiveId() === entry.id ? 'location' : undefined}
            data-active={props.activeIds().includes(entry.id) ? '' : undefined}
            class={[
              'text-muted-foreground transition-colors relative data-active:text-primary hover:text-foreground',
              props.itemClass,
            ]}
            onClick={(event) => props.onItemClick?.(event)}
          >
            <span
              class="block truncate"
              style={{ 'padding-inline-start': `${Math.max(0, entry.level - 1) * 0.75}rem` }}
            >
              <EntryLabel label={entry.label} />
            </span>
          </a>
        )}
      </For>
    </div>
  )
}
