import type { JSX } from '@solidjs/web'
import type { Accessor } from 'solid-js'
import { For, Show, createEffect, createMemo, createSignal, onCleanup } from 'solid-js'

import type { OnThisPageEntry } from '../../../hooks/use-table-of-contents'
import { DOCS_INLINE_CODE_CLASS } from '../markdown.recipe'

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

  onCleanup(() => {
    if (loadedFrame !== undefined) {
      cancelAnimationFrame(loadedFrame)
    }
  })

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

  // Also covers lists that mount hidden (a collapsed panel) and measure once they are shown.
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

  // The list sits in its own scroll container; keep the active entry inside it.
  createEffect(
    () => [props.primaryActiveId(), list()] as const,
    ([id, element]) => {
      if (!id || !element) {
        return
      }
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      for (const anchor of element.querySelectorAll<HTMLAnchorElement>('a[data-toc-id]')) {
        if (anchor.dataset.tocId === id) {
          anchor.scrollIntoView({
            block: 'nearest',
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
          })
          return
        }
      }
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
