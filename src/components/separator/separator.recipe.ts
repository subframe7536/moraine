import { defineRecipe } from '../../theme/recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'

import type { SeparatorStyleSlot, SeparatorStyleVariants } from './separator.style-types'
export type SeparatorDataAttributes = DefineDataAttributes<
  keyof SeparatorStyleSlot,
  {
    root: 'orientation'
  }
>

export const separatorRecipe = /* @__PURE__ */ defineRecipe<
  SeparatorStyleSlot,
  SeparatorStyleVariants,
  SeparatorDataAttributes
>('separator', {
  base: {
    root: 'bg-border shrink-0',
  },
  defaultVariants: {
    orientation: 'horizontal',
  },
  variants: {
    orientation: {
      horizontal: { root: 'h-px w-full' },
      vertical: { root: 'h-full w-px' },
    },
  },
})
