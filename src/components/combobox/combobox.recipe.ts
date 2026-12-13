import { defineRecipe } from '../../theme/recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'
import type { BaseSelectDataAttributes } from '../shared/form/select/base/base-select.recipe'
import {
  FIELD_INPUT_CLASS,
  FIELD_SIZES,
  FIELD_VARIANTS,
  SECONDARY_TRIGGER_CLASS,
  SELECT_FAMILY_SLOTS,
} from '../shared/form/select/select-field.recipe'
import type { SelectItemDataAttributes } from '../shared/form/select/select-field.recipe'

import type { ComboboxStyleSlot, ComboboxStyleVariants } from './combobox.style-types'
export type ComboboxDataAttributes = DefineDataAttributes<
  keyof ComboboxStyleSlot,
  SelectItemDataAttributes & {
    control: 'closed' | 'disabled' | 'editable' | 'expanded' | 'invalid' | 'readonly' | 'required'
    content: BaseSelectDataAttributes['content']
    item: BaseSelectDataAttributes['item']
    trigger: 'loading'
  }
>

export const comboboxRecipe = /* @__PURE__ */ defineRecipe<
  ComboboxStyleSlot,
  ComboboxStyleVariants,
  ComboboxDataAttributes
>('combobox', {
  base: {
    ...SELECT_FAMILY_SLOTS,
    empty: '',
    input: `${FIELD_INPUT_CLASS} text-start min-w-0 truncate py-1.5`,
    trigger: SECONDARY_TRIGGER_CLASS,
  },
  defaultVariants: { variant: 'outline', size: 'md' },
  variants: {
    variant: {
      ...FIELD_VARIANTS,
      ghost: { ...FIELD_VARIANTS.ghost, trigger: 'accent-fg-muted-foreground' },
    },
    size: FIELD_SIZES,
  },
} as const)
