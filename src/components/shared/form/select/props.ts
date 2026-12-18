import {
  CONTROLLABLE_VALUE_OMIT_KEYS,
  FORM_CONTROL_OMIT_KEYS,
  ROOT_STYLE_OMIT_KEYS,
  VARIANT_SIZE_OMIT_KEYS,
} from '../../../../shared/omit-keys'

/** Shared Select-family props intercepted by the root state. */
export const SELECT_ROOT_FORWARD_PROP_KEYS = [
  'getItemLabel',
  'id',
  ...FORM_CONTROL_OMIT_KEYS,
  'form',
  'open',
  'defaultOpen',
  'onOpenChange',
  'onExitComplete',
  'preventScroll',
  'isItemDisabled',
  'placement',
  'align',
  'gutter',
  'shift',
  'flip',
  'slide',
  'overflowPadding',
  'closeOnEscape',
  'closeOnOutsideClick',
  'onClosePrevented',
] as const

/** Single-value Select wrappers may additionally configure closing after selection. */
export const SINGLE_SELECT_ROOT_FORWARD_PROP_KEYS = [
  ...SELECT_ROOT_FORWARD_PROP_KEYS,
  'closeOnSelect',
] as const

/** Local props intercepted by Select. */
export const SELECT_LOCAL_PROP_KEYS = [
  'items',
  ...CONTROLLABLE_VALUE_OMIT_KEYS,
  'onReset',
  ...ROOT_STYLE_OMIT_KEYS,
  ...VARIANT_SIZE_OMIT_KEYS,
  'itemRender',
  'itemProps',
  'listboxProps',
  'onBottomReached',
  'scrollThreshold',
  'emptyRender',
  'placeholder',
  'clearable',
  'onClear',
  'loading',
  'leading',
  'loadingIcon',
  'trailing',
  'clearIcon',
  'ref',
  'translations',
] as const

/** Local props intercepted by Select only. */
export const SINGLE_SELECT_LOCAL_PROP_KEYS = [...SELECT_LOCAL_PROP_KEYS, 'triggerRef'] as const

/** Local props intercepted by Combobox. */
export const COMBOBOX_LOCAL_PROP_KEYS = [
  ...SELECT_LOCAL_PROP_KEYS,
  'virtualizer',
  'searchValue',
  'defaultSearchValue',
  'onSearchValueChange',
  'searchMaxLength',
  'autoComplete',
  'filterMethod',
  'openOnControlClick',
  'inputRef',
] as const

/** Local props intercepted by MultiSelect. */
export const MULTI_SELECT_LOCAL_PROP_KEYS = [
  ...COMBOBOX_LOCAL_PROP_KEYS,
  'searchable',
  'tagRender',
  'tagOverflowRender',
  'createItem',
  'maxValues',
  'maxVisible',
  'removeIcon',
  'tokenSeparators',
] as const
