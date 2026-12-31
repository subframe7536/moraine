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
// `--collapsible-panel-height`, and holds it mounted while the exit animation runs. Height is `auto`
// at rest so content that grows while open is not clipped; the keyframes animate between `0` and the
// measured pixel height only while opening or closing. The keyframes also set `overflow: hidden`, so
// the content is clipped only while they run. The wrapper is not a recipe slot, so its height
// variable is the exported style constant below, like the Tree row padding.
export const COLLAPSIBLE_CONTENT_WRAPPER_STYLE = {
  '--mo-collapsible-content-height': 'var(--collapsible-panel-height)',
}

export const COLLAPSIBLE_CONTENT_WRAPPER_CLASS =
  'data-transition:data-closed:h-0 data-transition:data-closed:overflow-hidden data-transition:data-closed:animate-accordion-up data-transition:data-expanded:animate-accordion-down data-transition:motion-reduce:animate-none'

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
