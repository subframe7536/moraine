import { defineRecipe } from '../../theme/recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'
import type { BaseSelectDataAttributes } from '../shared/form/select/base/base-select.recipe'
import {
  FIELD_SIZES,
  PRIMARY_TRIGGER_CLASS,
  SELECT_LOADING_ICON_CLASS,
  SELECT_FAMILY_SLOTS,
  SELECT_TRIGGER_FIELD_VARIANTS,
} from '../shared/form/select/select-field.recipe'
import type { SelectItemDataAttributes } from '../shared/form/select/select-field.recipe'

import type { SelectStyleSlot, SelectStyleVariants } from './select.style-types'
export type SelectDataAttributes = DefineDataAttributes<
  keyof SelectStyleSlot,
  BaseSelectDataAttributes &
    SelectItemDataAttributes & {
      trailing: 'loading'
      value: 'placeholder'
    }
>

export const selectRecipe = /* @__PURE__ */ defineRecipe<
  SelectStyleSlot,
  SelectStyleVariants,
  SelectDataAttributes
>('select', {
  base: {
    ...SELECT_FAMILY_SLOTS,
    trigger: PRIMARY_TRIGGER_CLASS,
    trailing: SELECT_LOADING_ICON_CLASS,
    value: 'flex-1 min-w-0 truncate py-1.5 data-placeholder:text-muted-foreground',
  },
  defaultVariants: { variant: 'outline', size: 'md' },
  variants: {
    variant: {
      ...SELECT_TRIGGER_FIELD_VARIANTS,
      ghost: {
        ...SELECT_TRIGGER_FIELD_VARIANTS.ghost,
        value: 'data-placeholder:accent-fg-muted-foreground',
      },
    },
    size: FIELD_SIZES,
  },
} as const)
