import { useLocation } from '@solidjs/router'
import { Show, createMemo, createSignal } from 'solid-js'

import { Drawer, Icon } from '../../../../../src'
import { DOCS_FOCUS_RING_CLASS } from '../../../../shared/docs-focus.recipe'
import { useTableOfContents } from '../../../hooks/use-table-of-contents'
import type { OnThisPageEntry } from '../../../hooks/use-table-of-contents'

import { EntryLabel, TocList } from './toc-list'

/**
 * Narrow-viewport table of contents: a bar that sticks to the top of the scroll container, shows
 * the current section, and opens the full list in a bottom drawer.
 */
export function CompactOnThisPage(props: { entries: Array<OnThisPageEntry> }) {
  const location = useLocation()
  const [open, setOpen] = createSignal(false)
  const [bar, setBar] = createSignal<HTMLElement>()
  const { activeIds, primaryActiveId } = useTableOfContents(
    () => props.entries,
    () => location.hash || (typeof window === 'undefined' ? '' : window.location.hash),
    bar,
  )
  const current = createMemo(() => props.entries.find((entry) => entry.id === primaryActiveId()))

  return (
    <Show when={props.entries.length > 0}>
      <div
        ref={setBar}
        // Bleeds into the article padding so the bar spans the page while its text stays on the
        // content edge.
        class="px-5 border-b border-border/60 bg-background shadow-surface top-0 sticky z-sticky -mx-5 sm:(px-8 -mx-8) xl:hidden"
      >
        <Drawer open={open()} onOpenChange={setOpen}>
          <Drawer.Trigger
            class={`text-sm py-2.5 flex gap-2 w-full transition-colors items-center hover:text-foreground ${DOCS_FOCUS_RING_CLASS}`}
          >
            <span class="text-start flex flex-1 min-w-0 whitespace-pre overflow-hidden">
              <span class="text-muted-foreground shrink-0">
                {current() ? 'On this page - ' : 'On this page'}
              </span>
              <Show when={current()} keyed>
                {(entry) => (
                  <span class="text-foreground font-medium min-w-0 truncate animate-docs-page-slide-up motion-reduce:animate-none">
                    <EntryLabel label={entry.label} />
                  </span>
                )}
              </Show>
            </span>
            <Icon name="i-lucide:chevrons-up-down" class="text-muted-foreground shrink-0 size-4" />
          </Drawer.Trigger>
          <Drawer.Content title="On this page" class="max-h-80%">
            <Drawer.Body as="nav" aria-label="On This Page" class="pb-4 overscroll-contain">
              <TocList
                entries={props.entries}
                activeIds={activeIds}
                primaryActiveId={primaryActiveId}
                class="-mx-2"
                itemClass={`text-sm px-2 py-1.5 rounded-md ${DOCS_FOCUS_RING_CLASS}`}
                onItemClick={(event) => {
                  if (
                    event.button === 0 &&
                    !event.metaKey &&
                    !event.ctrlKey &&
                    !event.shiftKey &&
                    !event.altKey
                  ) {
                    setOpen(false)
                  }
                }}
              />
            </Drawer.Body>
          </Drawer.Content>
        </Drawer>
      </div>
    </Show>
  )
}
