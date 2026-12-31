import type { JSX } from '@solidjs/web'
import { Combobox as UiCombobox } from 'brace-ui/combobox'
import { createMemo, createSignal, omit, Show } from 'solid-js'

import { useCn } from '../../provider/cn-context'
import { useRecipe } from '../../provider/index'
import { useMessages } from '../../provider/locale/locale-context'
import { createLazyMemo } from '../../shared/create-lazy-memo'
import { createKeyDownHandler } from '../../shared/keyboard'
import { mergeUiSlotProps } from '../../shared/merge-ui-slot-props'
import { renderWithProps } from '../../shared/render-with-props'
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
import { useControlPress } from '../shared/form/select/control-action'
import { DefaultSelectContent } from '../shared/form/select/default-content'
import {
  COMBOBOX_LOCAL_PROP_KEYS,
  SINGLE_SELECT_ROOT_FORWARD_PROP_KEYS,
} from '../shared/form/select/props'
import { useComboboxSearch } from '../shared/form/select/search'
import {
  SELECT_LOADING_ICON_CLASS,
  selectLoadingData,
} from '../shared/form/select/select-field.recipe'
import { createSelectState } from '../shared/form/select/select-state'

import { defaultComboboxMessages } from './combobox.messages'
import { comboboxRecipe } from './combobox.recipe'
import type { ComboboxProps, ComboboxT } from './combobox.types'

/**
 * Single collection selection with an editable query input. Items may be strings or
 * `{ value, label }` objects, optionally grouped.
 */
function isAndroid(): boolean {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
}

export function Combobox<T extends string | ComboboxT.Item = string | ComboboxT.Item>(
  props: ComboboxProps<T>,
): JSX.Element {
  type Item = ComboboxT.NormalizedItem<T>
  type Value = Item['value']
  const rootProps = omit(
    props,
    ...COMBOBOX_LOCAL_PROP_KEYS,
    ...SINGLE_SELECT_ROOT_FORWARD_PROP_KEYS,
  )
  const cn = useCn()
  const field = useFieldContext()
  const messages = useMessages('combobox', defaultComboboxMessages, () => props.translations)
  const source = createMemo((prev: ReturnType<typeof createSource<Item>> | undefined) =>
    createSource(normalizeSelectEntries<T>(props.items ?? []), undefined, prev),
  )
  const search = useComboboxSearch(
    props,
    () => true,
    () => source(),
    () => props.getItemLabel,
  )
  const selection = createMemo(() => singleValueToSelection(props.value))
  const defaultSelection = () => singleValueToSelection(props.defaultValue)

  const state = createSelectState<Item>({
    slotOwner: 'combobox',
    multiple: false,
    items: () => search.view().items,
    getItemByValue: (value) => source().byValue.get(value),
    serializeValue: (value) => serializeSourceValue(source(), value),
    value: selection,
    defaultValue: defaultSelection,
    onValueChange: (values) => props.onValueChange?.(values[0] ?? null),
    onReset: () => {
      search.setValue('')
      props.onReset?.()
    },
    closeOnSelect: () => props.closeOnSelect ?? true,
    props,
  })

  const {
    slots,
    slots: {
      control: controlSlot,
      leading: leadingSlot,
      input: inputSlot,
      clear: clearSlot,
      trigger: triggerSlot,
    },
  } = useRecipe(comboboxRecipe, props, {
    slot: 'control',
    data: {
      control: {
        closed: () => !state.open(),
        disabled: state.disabled,
        editable: true,
        expanded: state.open,
        invalid: state.invalid,
        readonly: state.readOnly,
        required: state.required,
      },
      trigger: { loading: () => props.loading },
    },
    context: () => ({ variants: { size: field?.size } }),
  })

  const selectedItem = () => {
    const first = state.value()[0]
    return first !== undefined ? source().byValue.get(first) : undefined
  }
  const selectedLabel = () => {
    const item = selectedItem()
    return item
      ? labelString(item, props.getItemLabel)
      : state.value().length
        ? String(state.value()[0])
        : ''
  }

  const [composing, setComposing] = createSignal(false)
  const [draft, setDraft] = createSignal('')
  let compositionEndAt = -Infinity
  const canClear = () => state.value().length > 0 || Boolean(search.value())

  function truncate(next: string): string {
    return props.searchMaxLength !== undefined && props.searchMaxLength >= 0
      ? next.slice(0, props.searchMaxLength)
      : next
  }

  function focusInput(): void {
    state.focusOwner()?.focus()
  }

  function clear(): void {
    if (state.locked()) {
      return
    }
    setComposing(false)
    setDraft('')
    state.change([])
    search.setValue('')
    props.onClear?.()
    focusInput()
  }

  // A clear press can change the value and the input text in one press; report it once.
  let clearPressNotified = false
  function notifyClearPress(): void {
    if (clearPressNotified) {
      return
    }
    clearPressNotified = true
    queueMicrotask(() => {
      clearPressNotified = false
    })
    props.onClear?.()
  }

  const dispatchInputKeyDown = createKeyDownHandler<HTMLInputElement>({
    keys: {
      Escape: {
        when: () => Boolean(props.clearable) && canClear() && !state.open(),
        handle: clear,
      },
      Delete: {
        when: () => Boolean(props.clearable) && canClear() && !search.value(),
        handle: clear,
      },
      Backspace: {
        when: () => Boolean(props.clearable) && canClear() && !search.value(),
        handle: clear,
      },
    },
  })

  const controlPress = useControlPress({
    focusOwner: state.focusOwner,
    focus: focusInput,
    openOnControlClick: () => props.openOnControlClick ?? false,
    setOpen: state.setOpen,
    get onPointerDown() {
      return rootProps.onPointerDown
    },
    get onClick() {
      return rootProps.onClick
    },
  })

  const displayValue = () => {
    if (composing()) {
      return draft()
    }
    return state.open() ? search.value() : selectedLabel()
  }

  const uiItemValues = createMemo(() => search.view().items.map((item) => item.value))
  // brace-ui's hidden input matches browser autofill against `items`, so that is the full
  // collection and `filteredItems` is the search view.
  const uiAllItemValues = createMemo(() => source().items.map((item) => item.value))

  return (
    <UiCombobox.Root<Value>
      id={state.id()}
      multiple={false}
      value={state.value()[0] ?? null}
      onValueChange={(next, details) => {
        if (!state.hiddenInput.guardAutofill(next, details)) {
          return
        }
        state.change(next === null ? [] : [next])
        if (details.reason === 'clear-press') {
          notifyClearPress()
        }
      }}
      name={state.hiddenInput.name}
      form={state.hiddenInput.form}
      inputRef={state.hiddenInput.inputRef}
      inputValue={displayValue()}
      onInputValueChange={(next, details) => {
        if (details.reason === 'clear-press') {
          setComposing(false)
          setDraft('')
          search.setValue('')
          notifyClearPress()
          return
        }
        if (details.reason === 'input-change') {
          if (state.locked()) {
            return
          }
          if (composing()) {
            setDraft(next)
            return
          }
          const truncated = truncate(next)
          if (truncated !== next && details.event?.currentTarget instanceof HTMLInputElement) {
            details.event.currentTarget.value = truncated
          }
          search.setValue(truncated)
          if (!state.open()) {
            state.setOpen(true)
          }
        }
      }}
      open={state.open()}
      onOpenChange={(next, details) => state.handleOpenChange(next, details)}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) {
          state.setHighlightedValue(undefined)
          search.setValue('')
          props.onExitComplete?.()
        }
      }}
      onItemHighlighted={(val) => state.setHighlightedValue(val)}
      items={uiAllItemValues()}
      filteredItems={uiItemValues()}
      filter={null}
      openOnInputClick={props.openOnControlClick ?? false}
      modal={false}
      preventScroll={props.preventScroll ?? true}
      disabled={state.disabled()}
      readOnly={state.readOnly()}
      required={state.required()}
      itemToStringLabel={(val) => {
        const item = source().byValue.get(val)
        return item ? labelString(item, props.getItemLabel) : String(val)
      }}
    >
      <div
        data-slot="combobox-control"
        {...controlSlot}
        {...rootProps}
        {...controlPress}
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
        <Show when={props.leading}>
          {(icon) => <Icon name={icon()} data-slot="combobox-leading" {...leadingSlot} />}
        </Show>
        <UiCombobox.Input
          disabled={state.disabled()}
          render={(uiProps) => (
            <input
              {...uiProps}
              {...state.ariaAttrs()}
              {...mergeUiSlotProps(uiProps, inputSlot, cn)}
              id={state.id()}
              data-slot="combobox-input"
              aria-autocomplete={state.readOnly() ? 'none' : 'list'}
              maxlength={props.searchMaxLength}
              autocomplete={props.autoComplete ?? 'off'}
              readonly={state.readOnly()}
              aria-readonly={state.readOnly() ? 'true' : undefined}
              aria-required={state.required() ? 'true' : undefined}
              placeholder={(props.placeholder ?? messages().placeholder) || undefined}
              ref={[uiProps.ref, state.setFocusOwner, props.inputRef]}
              onInput={(event) => {
                if (event.isComposing && isAndroid()) {
                  if (!state.locked()) {
                    const truncated = truncate(event.currentTarget.value)
                    event.currentTarget.value = truncated
                    search.setValue(truncated)
                    if (!state.open()) {
                      state.setOpen(true)
                    }
                  }
                  return
                }
                callHandler(event, uiProps.onInput)
              }}
              onCompositionStart={(event) => {
                if (!isAndroid()) {
                  setComposing(true)
                  setDraft(event.currentTarget.value)
                  callHandler(event, uiProps.onCompositionStart)
                }
              }}
              onCompositionEnd={(event) => {
                setComposing(false)
                compositionEndAt = Date.now()
                const committed = truncate(event.currentTarget.value)
                setDraft('')
                if (!state.locked()) {
                  search.setValue(committed)
                  if (!state.open()) {
                    state.setOpen(true)
                  }
                }
                callHandler(event, uiProps.onCompositionEnd)
              }}
              onKeyDown={(event) => {
                if (composing() || event.isComposing) {
                  return
                }
                if (event.key === 'Enter' && Date.now() - compositionEndAt < 50) {
                  return
                }
                if (event.key === 'Enter' && state.open() && search.view().items.length === 0) {
                  state.setOpen(false)
                  return
                }
                if (!state.locked()) {
                  dispatchInputKeyDown(event)
                }
                if (!event.defaultPrevented) {
                  callHandler(event, uiProps.onKeyDown)
                }
              }}
            />
          )}
        />
        <Show when={!props.loading && props.clearable}>
          <UiCombobox.Clear
            data-slot="combobox-clear"
            aria-label={messages().clear}
            disabled={state.locked()}
            {...clearSlot}
          >
            <Icon name={props.clearIcon ?? 'icon-close'} />
          </UiCombobox.Clear>
        </Show>
        <UiCombobox.Trigger
          data-slot="combobox-trigger"
          aria-label={props.loading ? messages().loading : messages().toggle}
          aria-busy={props.loading ? 'true' : undefined}
          disabled={state.disabled()}
          {...triggerSlot}
        >
          <Icon
            name={
              props.loading
                ? (props.loadingIcon ?? 'icon-loading')
                : (props.trailing ?? 'icon-chevron-down')
            }
            {...selectLoadingData(props.loading)}
            class={SELECT_LOADING_ICON_CLASS}
          />
        </UiCombobox.Trigger>
      </div>
      <DefaultSelectContent
        {...props}
        mode="combobox"
        state={state}
        view={search.view()}
        slot={(slot) => slots[slot]}
        emptyRender={(emptyProps) => {
          const emptyRender = createLazyMemo(() => props.emptyRender)
          return (
            <Show when={emptyRender() !== undefined} fallback={messages().empty}>
              {renderWithProps(emptyRender(), {
                get searchValue() {
                  return search.value()
                },
                get selectedValue() {
                  return emptyProps.selectedValue
                },
                close: emptyProps.close,
              })}
            </Show>
          )
        }}
      />
    </UiCombobox.Root>
  )
}
