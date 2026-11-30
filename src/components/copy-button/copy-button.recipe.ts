import { defineRecipe } from '../../theme/recipe'
import { TONE_CLASS } from '../../theme/recipe-common.recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'
import { BUTTON_ACTION_VARIANT, BUTTON_BASE_ROOT_CLASS, BUTTON_SIZE } from '../button/button.recipe'

import type { CopyButtonStyleSlot, CopyButtonStyleVariants } from './copy-button.style-types'
export type CopyButtonDataAttributes = DefineDataAttributes<
  keyof CopyButtonStyleSlot,
  {
    root: 'copied' | 'disabled'
    icon: 'copied'
  }
>

export const copyButtonRecipe = /* @__PURE__ */ defineRecipe<
  CopyButtonStyleSlot,
  CopyButtonStyleVariants,
  CopyButtonDataAttributes
>('copyButton', {
  base: {
    root: BUTTON_BASE_ROOT_CLASS,
    icon: '',
    label: 'min-w-0 truncate',
  },
  defaultVariants: {
    size: 'md',
    variant: 'ghost',
    tone: 'neutral',
  },
  variants: {
    variant: BUTTON_ACTION_VARIANT,
    tone: TONE_CLASS,
    size: BUTTON_SIZE,
  },
})
