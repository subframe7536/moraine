import type { ComponentStyleConfig } from '../../theme/types'
import type {
  SelectBaseStyleSlot,
  SelectControlStyleVariants,
  SelectItemStyleSlot,
} from '../shared/form/select/style-types'

export interface ComboboxControlStyleSlot<T = unknown> {
  /** Outer visual field and floating anchor. */
  control?: T

  /** Icon shown before the editable input. */
  leading?: T

  /** Editable query input and authoritative combobox focus owner. */
  input?: T

  /** Button used to clear the selected value and query. */
  clear?: T

  /** Secondary button that toggles the popup. */
  trigger?: T
}
export interface ComboboxStyleSlot<T = unknown>
  extends SelectBaseStyleSlot<T>, ComboboxControlStyleSlot<T>, SelectItemStyleSlot<T> {}
export type ComboboxStyleVariants = SelectControlStyleVariants

export type ComboboxStyleConfig = ComponentStyleConfig<ComboboxStyleSlot, ComboboxStyleVariants>
