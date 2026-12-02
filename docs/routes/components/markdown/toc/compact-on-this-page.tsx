import type { Accessor } from 'solid-js'
import { Show, createEffect, createMemo, createSignal } from 'solid-js'

import { Collapsible, Icon, Popover } from '../../../../../src'
import { createMediaQuery } from '../../../../../src/utils'
import { DOCS_FOCUS_RING_CLASS } from '../../../../shared/docs-focus.recipe'
import { DOCS_MOBILE_QUERY } from '../../../../shared/docs-layout'
import { revealHashTarget } from '../../../hooks/use-hash-scrolling'
import type { OnThisPageEntry } from '../../../hooks/use-table-of-contents'

import { EntryLabel, TocList } from './toc-list'
import { TocProgressCircle } from './toc-progress-circle'

export interface CompactOnThisPageProps {
  entries: Array<OnThisPageEntry>
  activeIds: Accessor<Array<string>>
  primaryActiveId: Accessor<string>
  progress: Accessor<number>
  scrollRoot: Accessor<HTMLElement | undefined>
}

function TocTriggerContent(props: {
  progress: number
  current: OnThisPageEntry | undefined
  open: boolean
}) {
  return (
    <>
      <TocProgressCircle progress={props.progress} />
      <span class="text-start flex flex-1 gap-1.5 min-w-0 items-center overflow-hidden">
        <span class="text-muted-foreground shrink-0">On this page</span>
        <Show when={props.current} keyed>
          {(entry) => (
            <>
              <Icon
                name="i-lucide:chevron-right"
                class="text-muted-foreground/70 shrink-0 size-3.5"
              />
              <span class="text-foreground font-medium min-w-0 truncate animate-docs-page-slide-up motion-reduce:animate-none">
                <EntryLabel label={entry.label} />
              </span>
            </>
          )}
        </Show>
      </span>
      <Icon
        name="i-lucide:chevron-down"
        class={[
          'text-muted-foreground shrink-0 size-4 transition-transform duration-200 motion-reduce:transition-none',
          props.open && 'rotate-180',
        ]}
      />
    </>
  )
}

/**
 * Compact table of contents below `xl`: switches at `lg` (`DOCS_MOBILE_QUERY`) between a
 * `Popover` on medium-wide viewports and an inline `Collapsible` on mobile viewports, prefixed
 * with a circular reading progress indicator.
 */
export function CompactOnThisPage(props: CompactOnThisPageProps) {
  const isMobile = createMediaQuery(DOCS_MOBILE_QUERY)
  const [open, setOpen] = createSignal(false)
  const current = createMemo(() =>
    props.entries.find((entry) => entry.id === props.primaryActiveId()),
  )

  createEffect(isMobile, () => {
    setOpen(false)
  })

  const handleItemClick = (event: MouseEvent) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return
    }
    setOpen(false)
    // Popover content renders in a portal outside `#main-content`, so mirror the shell's anchor
    // reveal adjustment directly for compact TOC navigation.
    const anchor =
      event.currentTarget instanceof HTMLAnchorElement
        ? event.currentTarget
        : event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>('a[data-toc-id]')
          : null
    const root = props.scrollRoot()
    const tocId = anchor?.dataset.tocId
    if (!root || !tocId) {
      return
    }
    requestAnimationFrame(() => {
      const target = root.ownerDocument.getElementById(tocId)
      if (root.isConnected && target && root.contains(target)) {
        revealHashTarget(root, target)
      }
    })
  }

  const triggerClass = `text-sm py-2.5 flex gap-2 w-full transition-colors items-center hover:text-foreground ${DOCS_FOCUS_RING_CLASS}`

  return (
    <Show when={props.entries.length > 0}>
      <div
        // Bleeds into the article padding so the bar spans the page while its text stays on the
        // content edge.
        class="px-5 border-b border-border/60 bg-background/85 shadow-surface top-0 sticky z-sticky backdrop-blur-md -mx-5 sm:(px-8 -mx-8) xl:hidden"
      >
        <Show
          when={isMobile()}
          fallback={
            <Popover
              open={open()}
              onOpenChange={setOpen}
              placement="bottom"
              align="start"
              gutter={6}
            >
              <Popover.Trigger class={triggerClass}>
                <TocTriggerContent progress={props.progress()} current={current()} open={open()} />
              </Popover.Trigger>
              <Popover.Content class="p-2 overscroll-contain max-h-[min(60dvh,24rem)] max-w-[calc(100vw-2rem)] w-72 overflow-y-auto">
                <nav aria-label="On This Page">
                  <TocList
                    entries={props.entries}
                    activeIds={props.activeIds}
                    primaryActiveId={props.primaryActiveId}
                    itemClass={`text-sm px-2.5 py-1.5 rounded-md ${DOCS_FOCUS_RING_CLASS}`}
                    onItemClick={handleItemClick}
                  />
                </nav>
              </Popover.Content>
            </Popover>
          }
        >
          <Collapsible open={open()} onOpenChange={setOpen}>
            <Collapsible.Trigger class={triggerClass}>
              <TocTriggerContent progress={props.progress()} current={current()} open={open()} />
            </Collapsible.Trigger>
            <Collapsible.Content
              as="nav"
              aria-label="On This Page"
              class="overscroll-contain border-t border-border/60 max-h-[min(60dvh,24rem)] overflow-y-auto"
            >
              <div class="py-2">
                <TocList
                  entries={props.entries}
                  activeIds={props.activeIds}
                  primaryActiveId={props.primaryActiveId}
                  class="-mx-2"
                  itemClass={`text-sm px-2 py-1.5 rounded-md ${DOCS_FOCUS_RING_CLASS}`}
                  onItemClick={handleItemClick}
                />
              </div>
            </Collapsible.Content>
          </Collapsible>
        </Show>
      </div>
    </Show>
  )
}
