import type { ComponentStyleConfig } from '../../theme/types'
import type { BaseSelectStyleSlot } from '../shared/form/select/base/base-select.style-types'
import type {
  SelectControlStyleVariants,
  SelectItemStyleSlot,
} from '../shared/form/select/style-types'

export interface SelectControlStyleSlot<T = unknown> {
  /** Outer visual field and floating anchor. */
  control?: T

  /** Text presentation of the selected value. */
  value?: T

  /** Icon shown before the select input or value. */
  leading?: T

  /** Icon shown after the selected value. */
  trailing?: T

  /** Primary interactive button that toggles the popup. */
  trigger?: T

  /** Pointer-only affordance used to clear the selected value. */
  clear?: T
}
export interface SelectStyleSlot<T = unknown>
  extends
    Omit<BaseSelectStyleSlot<T>, 'empty'>,
    SelectControlStyleSlot<T>,
    Omit<SelectItemStyleSlot<T>, 'empty'> {}
export type SelectStyleVariants = SelectControlStyleVariants

export type SelectStyleConfig = ComponentStyleConfig<SelectStyleSlot, SelectStyleVariants>
