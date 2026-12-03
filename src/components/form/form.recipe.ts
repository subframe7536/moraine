import { defineRecipe } from '../../theme/recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'

import type { FormStyleSlot } from './form.style-types'
export type FormDataAttributes = DefineDataAttributes<
  keyof FormStyleSlot,
  {
    root: 'submitting'
  }
>

export const formRecipe = /* @__PURE__ */ defineRecipe<FormStyleSlot, never, FormDataAttributes>(
  'form',
  {
    base: {
      root: 'w-full space-y-4 data-submitting:opacity-80',
    },
  },
)
