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

// The height wrapper is implementation-only: it needs library styling for
// measurement and presence, but is not a stable family styling responsibility.
export const COLLAPSIBLE_CONTENT_WRAPPER_CLASS =
  'data-transition:h-(--mo-collapsible-content-height) data-transition:overflow-hidden data-transition:data-closed:h-0 data-transition:data-closed:animate-accordion-up data-transition:data-expanded:animate-accordion-down data-transition:motion-reduce:animate-none'

export const collapsibleRecipe = /* @__PURE__ */ defineRecipe<
  CollapsibleStyleSlot,
  never,
  CollapsibleDataAttributes
>('collapsible', {
  base: {
    '--mo-collapsible-content-height': '0px',
    root: '',
    trigger: '',
    content: '',
  },
})
