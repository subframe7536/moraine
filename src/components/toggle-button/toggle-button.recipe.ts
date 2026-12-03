import { defineRecipe } from '../../theme/recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'

import type { ToggleButtonStyleSlot, ToggleButtonStyleVariants } from './toggle-button.style-types'
export type ToggleButtonDataAttributes = DefineDataAttributes<
  keyof ToggleButtonStyleSlot,
  {
    root: 'pressed'
  }
>

export const toggleButtonRecipe = /* @__PURE__ */ defineRecipe<
  ToggleButtonStyleSlot,
  ToggleButtonStyleVariants,
  ToggleButtonDataAttributes
>('toggleButton', {
  base: { root: '', leading: '', label: '', trailing: '' },
  defaultVariants: {
    variant: 'ghost',
    activeVariant: 'soft',
    tone: 'neutral',
    activeTone: 'neutral',
    size: 'md',
  },
})
