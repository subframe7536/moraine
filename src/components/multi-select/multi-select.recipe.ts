import { defineRecipe } from '../../theme/recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'
import type { BaseSelectDataAttributes } from '../shared/form/select/base/base-select.recipe'
import {
  SECONDARY_TRIGGER_CLASS,
  SELECT_FAMILY_SLOTS,
  SELECT_TRIGGER_FIELD_VARIANTS,
  TAG_FIELD_CONTROL_CLASS,
  TAG_FIELD_INPUT_CLASS,
  TAG_SIZES,
  TAG_SLOTS,
} from '../shared/form/select/select-field.recipe'
import type { SelectItemDataAttributes } from '../shared/form/select/select-field.recipe'

import type { MultiSelectStyleSlot, MultiSelectStyleVariants } from './multi-select.style-types'
export const MULTI_SELECT_PLACEHOLDER_CLASS = 'text-muted-foreground/70 py-0.5 flex-1 min-w-12'

export type MultiSelectDataAttributes = DefineDataAttributes<
  keyof MultiSelectStyleSlot,
  SelectItemDataAttributes & {
    control:
      | 'closed'
      | 'disabled'
      | 'editable'
      | 'expanded'
      | 'invalid'
      | 'readonly'
      | 'required'
      | 'tags'
    content: BaseSelectDataAttributes['content']
    item: BaseSelectDataAttributes['item']
    input: 'duplicate'
    trigger: 'closed' | 'disabled' | 'expanded' | 'invalid' | 'loading'
  }
>

export const multiSelectRecipe = /* @__PURE__ */ defineRecipe<
  MultiSelectStyleSlot,
  MultiSelectStyleVariants,
  MultiSelectDataAttributes
>('multiSelect', {
  base: {
    ...SELECT_FAMILY_SLOTS,
    empty: '',
    control: TAG_FIELD_CONTROL_CLASS,
    input: TAG_FIELD_INPUT_CLASS,
    trigger: SECONDARY_TRIGGER_CLASS,
    ...TAG_SLOTS,
    tagOverflow: 'text-muted-foreground px-1 flex items-center',
  },
  defaultVariants: { variant: 'outline', size: 'md' },
  variants: {
    variant: {
      ...SELECT_TRIGGER_FIELD_VARIANTS,
      ghost: {
        ...SELECT_TRIGGER_FIELD_VARIANTS.ghost,
        trigger: `${SELECT_TRIGGER_FIELD_VARIANTS.ghost.trigger} accent-fg-muted-foreground`,
        tagOverflow: 'accent-fg-muted-foreground',
      },
    },
    size: TAG_SIZES,
  },
})
