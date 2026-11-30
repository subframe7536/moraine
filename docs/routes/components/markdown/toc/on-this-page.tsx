import { useLocation } from '@solidjs/router'
import { Show, createSignal } from 'solid-js'

import { FOCUS_VISIBLE_RING_CLASS } from '../../../../../src/theme/recipe-common.recipe'
import { useTableOfContents } from '../../../hooks/use-table-of-contents'
import type { OnThisPageEntry } from '../../../hooks/use-table-of-contents'

import { TocList } from './toc-list'

export function OnThisPage(props: { entries: Array<OnThisPageEntry>; class?: string }) {
  const location = useLocation()
  const [nav, setNav] = createSignal<HTMLElement>()
  const { activeIds, primaryActiveId } = useTableOfContents(
    () => props.entries,
    () => location.hash || (typeof window === 'undefined' ? '' : window.location.hash),
    nav,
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
        <TocList
          entries={props.entries}
          activeIds={activeIds}
          primaryActiveId={primaryActiveId}
          class="mt-2 py-1"
          itemClass={`text-xs leading-7 px-3 py-1 ${FOCUS_VISIBLE_RING_CLASS}`}
        />
      </Show>
    </nav>
  )
}
