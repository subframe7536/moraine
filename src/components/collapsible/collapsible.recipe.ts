import { defineRecipe } from '../../theme/recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'

import type { CollapsibleStyleSlot } from './collapsible.style-types'
export type CollapsibleDataAttributes = DefineDataAttributes<
  keyof CollapsibleStyleSlot,
  {
    root: 'closed' | 'expanded'
    trigger: 'closed' | 'disabled' | 'expanded'
    content: 'closed' | 'expanded'
  }
>

export type CollapsibleWrapperDataAttributes = 'closed' | 'expanded' | 'transition'

// The height wrapper is implementation-only: brace-ui's panel measures it and writes
// `--collapsible-panel-height`, and holds it mounted while the height transition runs.
export const COLLAPSIBLE_CONTENT_WRAPPER_CLASS =
  'data-transition:h-(--collapsible-panel-height) data-transition:transition-[height] data-transition:duration-200 data-transition:ease-out data-transition:overflow-hidden data-transition:data-ending-style:h-0 data-transition:data-starting-style:h-0 data-transition:motion-reduce:transition-none'

export const collapsibleRecipe = /* @__PURE__ */ defineRecipe<
  CollapsibleStyleSlot,
  never,
  CollapsibleDataAttributes
>('collapsible', {
  base: {
    root: '',
    trigger: '',
    content: '',
  },
})
