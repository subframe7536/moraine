import type { Accessor } from 'solid-js'
import { Show } from 'solid-js'

import { Icon } from '../../../../../src'
import { FOCUS_VISIBLE_RING_CLASS } from '../../../../../src/theme/recipe-common.recipe'
import type { OnThisPageEntry } from '../../../hooks/use-table-of-contents'

import { TocList } from './toc-list'

export interface OnThisPageProps {
  entries: Array<OnThisPageEntry>
  activeIds: Accessor<Array<string>>
  primaryActiveId: Accessor<string>
  class?: string
}

export function OnThisPage(props: OnThisPageProps) {
  return (
    <nav aria-label="On This Page" class={props.class}>
      <p class="text-[0.68rem] text-muted-foreground/80 tracking-[0.14em] font-semibold px-3 flex gap-1.5 uppercase items-center">
        <Icon name="i-lucide:text-align-start" class="shrink-0 size-3.5" />
        <span>On This Page</span>
      </p>
      <Show
        when={props.entries.length > 0}
        fallback={<p class="text-xs text-muted-foreground mt-3 px-3">No sections</p>}
      >
        <TocList
          entries={props.entries}
          activeIds={props.activeIds}
          primaryActiveId={props.primaryActiveId}
          class="mt-2 py-1"
          itemClass={`text-xs leading-7 px-3 py-1 ${FOCUS_VISIBLE_RING_CLASS}`}
        />
      </Show>
    </nav>
  )
}
