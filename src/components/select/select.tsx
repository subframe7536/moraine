import type { JSX } from '@solidjs/web'
import { Select as UiSelect } from 'brace-ui/select'
import { createMemo, omit, Show } from 'solid-js'

import { useCn } from '../../provider/cn-context'
import { useRecipe } from '../../provider/index'
import { useMessages } from '../../provider/locale/locale-context'
import { mergeUiSlotProps } from '../../shared/merge-ui-slot-props'
import { callHandler } from '../../shared/utils'
import { useFieldContext } from '../field/field-context'
import { Icon } from '../icon/index'
import {
  createSource,
  labelString,
  normalizeSelectEntries,
  serializeSourceValue,
  singleValueToSelection,
} from '../shared/form/select/collection'
import { ClearButton, createSelectClearKeyDownHandler } from '../shared/form/select/control-action'
import { DefaultSelectContent } from '../shared/form/select/default-content'
import {
  SINGLE_SELECT_LOCAL_PROP_KEYS,
  SINGLE_SELECT_ROOT_FORWARD_PROP_KEYS,
} from '../shared/form/select/props'
import { createClosedTypeahead, createSelectState } from '../shared/form/select/select-state'

import { defaultSelectMessages } from './select.messages'
import { selectRecipe } from './select.recipe'
import type { SelectProps, SelectT } from './select.types'

/**
 * Single, non-editable collection selection from a popup list. Items may be strings or
 * `{ value, label }` objects, optionally grouped. Use `Combobox` when users need to type a query
 * or virtualize a large collection, and `MultiSelect` for several values. Wrap it in `Field` for a label, description, and validation
 * message.
 */
export function Select<T extends string | SelectT.Item = string | SelectT.Item>(
  props: SelectProps<T>,
): JSX.Element {
  type Item = SelectT.NormalizedItem<T>
  type Value = Item['value']
  const rootProps = omit(
    props,
    ...SINGLE_SELECT_LOCAL_PROP_KEYS,
    ...SINGLE_SELECT_ROOT_FORWARD_PROP_KEYS,
  )
  const cn = useCn()
  const field = useFieldContext()
  const messages = useMessages('select', defaultSelectMessages, () => props.translations)
  const source = createMemo((prev: ReturnType<typeof createSource<Item>> | undefined) =>
    createSource(normalizeSelectEntries<T>(props.items ?? []), undefined, prev),
  )
  const selection = createMemo(() => singleValueToSelection(props.value))
  const defaultSelection = () => singleValueToSelection(props.defaultValue)

  const state = createSelectState<Item>({
    slotOwner: 'select',
    multiple: false,
    items: () => source().items,
    serializeValue: (value) => serializeSourceValue(source(), value),
    value: selection,
    defaultValue: defaultSelection,
    onValueChange: (values) => props.onValueChange?.(values[0] ?? null),
    onReset: () => props.onReset?.(),
    closeOnSelect: () => props.closeOnSelect ?? true,
    props,
  })

  const {
    slots,
    slots: {
      control: controlSlot,
      trigger: triggerSlot,
      leading: leadingSlot,
      trailing: trailingSlot,
      clear: clearSlot,
    },
    slotWith,
  } = useRecipe(selectRecipe, props, {
    slot: 'control',
    data: {
      control: {
        closed: () => !state.open(),
        disabled: state.disabled,
        expanded: state.open,
        invalid: state.invalid,
        readonly: state.readOnly,
        required: state.required,
      },
      trigger: {
        closed: () => !state.open(),
        disabled: state.disabled,
        expanded: state.open,
        invalid: state.invalid,
      },
      trailing: { loading: () => props.loading },
    },
    context: () => ({ variants: { size: field?.size } }),
  })

  const selectedItem = () => {
    const first = state.value()[0]
    return first !== undefined ? source().byValue.get(first) : undefined
  }
  const hasValue = () => state.value().length > 0
  const valueSlot = slotWith('value', {
    data: { placeholder: () => !hasValue() },
  })

  function clear(): void {
    if (state.locked()) {
      return
    }
    state.change([])
    props.onClear?.()
    state.focusOwner()?.focus()
  }

  const clearKeyDown = createSelectClearKeyDownHandler({
    clearable: () => props.clearable,
    canClear: hasValue,
    clear,
  })

  const closedTypeahead = createClosedTypeahead<Item>({
    items: () => source().items,
    getLabel: (item) => labelString(item, props.getItemLabel),
    isDisabled: state.itemDisabled,
    currentValue: () => state.value()[0],
    onMatch: (item) => state.change([item.value]),
  })

  const uiItems = createMemo(() =>
    source().items.map((item) => ({
      value: item.value,
      label: labelString(item, props.getItemLabel),
    })),
  )

  return (
    <UiSelect.Root<Value>
      id={state.id()}
      multiple={false}
      value={state.value()[0] ?? null}
      onValueChange={(next) => {
        state.change(next === null ? [] : [next])
      }}
      open={state.open()}
      onOpenChange={(next, details) => state.handleOpenChange(next, details)}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) {
          state.setHighlightedValue(undefined)
          props.onExitComplete?.()
        }
      }}
      onItemHighlighted={(val) => state.setHighlightedValue(val)}
      items={uiItems()}
      modal={false}
      preventScroll={props.preventScroll ?? true}
      disabled={state.disabled()}
      readOnly={state.readOnly()}
      required={state.required()}
    >
      <div
        data-slot="select-control"
        {...controlSlot}
        {...rootProps}
        ref={[state.setAnchor, props.ref]}
        onFocusIn={(event) => {
          callHandler(event, rootProps.onFocusIn)
          state.onFocusIn(event)
        }}
        onFocusOut={(event) => {
          callHandler(event, rootProps.onFocusOut)
          state.onFocusOut(event)
        }}
      >
        <UiSelect.Trigger
          disabled={state.disabled()}
          render={(uiProps) => (
            <button
              {...uiProps}
              {...state.ariaAttrs()}
              {...mergeUiSlotProps(uiProps, triggerSlot, cn, {
                expanded: state.open,
                closed: () => !state.open(),
                disabled: state.disabled,
                invalid: state.invalid,
              })}
              type="button"
              id={state.id()}
              data-slot="select-trigger"
              aria-busy={props.loading ? 'true' : undefined}
              aria-readonly={state.readOnly() ? 'true' : undefined}
              aria-required={state.required() ? 'true' : undefined}
              ref={[uiProps.ref, state.setFocusOwner, props.triggerRef]}
              onKeyDown={(event) => {
                clearKeyDown(event)
                if (
                  !event.defaultPrevented &&
                  !state.open() &&
                  !state.locked() &&
                  closedTypeahead(event)
                ) {
                  return
                }
                if (!event.defaultPrevented) {
                  callHandler(event, uiProps.onKeyDown)
                }
              }}
            >
              <Show when={props.leading}>
                {(icon) => <Icon name={icon()} data-slot="select-leading" {...leadingSlot} />}
              </Show>
              <span data-slot="select-value" {...valueSlot}>
                {selectedItem()?.label ??
                  (hasValue()
                    ? String(state.value()[0])
                    : (props.placeholder ?? messages().placeholder))}
              </span>
              <Icon
                data-slot="select-trailing"
                name={
                  props.loading
                    ? (props.loadingIcon ?? 'icon-loading')
                    : (props.trailing ?? 'icon-chevron-down')
                }
                {...trailingSlot}
              />
            </button>
          )}
        />
        <Show when={!props.loading && props.clearable && hasValue()}>
          <ClearButton
            dataSlot="select-clear"
            ariaLabel={messages().clear}
            slot={clearSlot}
            disabled={state.locked()}
            clearIcon={props.clearIcon}
            onFocusOwner={() => state.focusOwner()?.focus()}
            onClear={clear}
          />
        </Show>
        <state.HiddenInputs />
      </div>
      <DefaultSelectContent
        {...props}
        mode="select"
        state={state}
        view={source()}
        slot={(slot) => slots[slot as keyof typeof slots]}
      />
    </UiSelect.Root>
  )
}
