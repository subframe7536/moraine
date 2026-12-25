import type { JSX } from '@solidjs/web'
import type { Accessor } from 'solid-js'
import { createEffect, createMemo, createSignal, flush, For, onSettled, untrack } from 'solid-js'

import { createControllableValue } from '../../../../shared/controllable-value'
import { attachEventListener } from '../../../../shared/event-listener'
import { HiddenInput } from '../../../../shared/hidden-input'
import { createTypeahead } from '../../../../shared/typeahead'
import { createId } from '../../../../shared/utils'
import { dataSlotName } from '../../../../theme/data-slot'
import { useFormField } from '../../../field/field-context'
import { createDismissGuard, emitOpenChange } from '../../overlay/dismiss-guard'
import type { OpenChangeRequest } from '../../overlay/dismiss-guard'
import { resolveCollisionAvoidance } from '../../overlay/placement'
import type { ResolvedCollisionAvoidance } from '../../overlay/placement'
import type { OverlayOpenChangeReason } from '../../overlay/types'
import { useFormReset } from '../use-form-reset'
import { useHiddenInputValidation } from '../use-hidden-input-validation'

import {
  diagnoseDuplicateItems,
  labelString,
  normalizeSelection,
  sameValue,
  selectionEqual,
} from './collection'
import type {
  SelectBaseItem,
  SelectDisclosureProps,
  SelectItemBehaviorProps,
  SelectPopupProps,
  SelectResetProps,
  SelectValue,
} from './types'

function toFormValue<T extends SelectValue>(
  values: ReadonlyArray<T>,
  multiple: boolean,
): Array<T> | T | null {
  return multiple ? [...values] : (values[0] ?? null)
}

function fromFormValue<T extends SelectValue>(
  formValue: unknown,
  multiple: boolean,
  emptyIsValue: boolean,
): Array<T> {
  if (multiple) {
    return Array.isArray(formValue) ? formValue : []
  }
  if (typeof formValue === 'string' || typeof formValue === 'number') {
    return formValue === '' && !emptyIsValue ? [] : [formValue as T]
  }
  return []
}

function formValueMatches(
  values: ReadonlyArray<SelectValue>,
  formValue: unknown,
  multiple: boolean,
) {
  return multiple
    ? Array.isArray(formValue) && selectionEqual(values, formValue)
    : Object.is(values[0] ?? null, formValue)
}

export interface CreateSelectStateOptions<T extends SelectBaseItem> {
  slotOwner: string
  multiple: boolean
  items: Accessor<ReadonlyArray<T>>
  /**
   * Every selectable item, used to match browser autofill text. Defaults to `items`; pass the
   * unfiltered collection when `items` is a search view.
   */
  autofillItems?: Accessor<ReadonlyArray<T>>
  getItemByValue?: (value: T['value']) => T | undefined
  serializeValue: (value: T['value']) => string | undefined
  value: Accessor<ReadonlyArray<T['value']> | undefined>
  defaultValue: () => ReadonlyArray<T['value']> | undefined
  onValueChange?: (values: Array<T['value']>) => void
  onReset?: () => void
  closeOnSelect?: Accessor<boolean>
  isItemDisabled?: (item: T, values: ReadonlyArray<T['value']>) => boolean
  props: SelectDisclosureProps &
    SelectPopupProps &
    SelectItemBehaviorProps<T> &
    SelectResetProps & {
      id?: string
      name?: string
      required?: boolean
      disabled?: boolean
      readOnly?: boolean
    }
}

export interface SelectState<T extends SelectBaseItem> {
  slotName: (slot: string) => string
  id: Accessor<string>
  listboxId: Accessor<string>
  disabled: Accessor<boolean>
  readOnly: Accessor<boolean>
  required: Accessor<boolean>
  locked: Accessor<boolean>
  invalid: Accessor<boolean>
  ariaAttrs: Accessor<JSX.AriaAttributes>
  value: Accessor<Array<T['value']>>
  selectedValues: Accessor<Set<T['value']>>
  isSelected: (value: T['value']) => boolean
  itemDisabled: (item: T) => boolean
  open: Accessor<boolean>
  setOpen: (next: boolean, reason?: OverlayOpenChangeReason) => void
  handleOpenChange: (next: boolean, eventDetails: { reason: string; cancel: () => void }) => void
  highlightedValue: Accessor<T['value'] | undefined>
  setHighlightedValue: (value: T['value'] | undefined) => void
  anchor: Accessor<HTMLElement | undefined>
  setAnchor: (el: HTMLElement | undefined) => void
  focusOwner: Accessor<HTMLElement | undefined>
  setFocusOwner: (el: HTMLElement | undefined) => void
  setPopup: (el: HTMLElement | undefined) => void
  itemId: (value: T['value']) => string
  /** Emits field `focus` when focus enters the control or popup from outside both. */
  onFocusIn: (event: FocusEvent) => void
  /** Emits field `blur` when focus leaves both the control and the popup. */
  onFocusOut: (event: FocusEvent) => void
  change: (next: ReadonlyArray<T['value']>) => void
  collisionAvoidance: Accessor<ResolvedCollisionAvoidance>
  HiddenInputs: () => JSX.Element
}

function isTabKey(event: Event | undefined): boolean {
  return event?.type === 'keydown' && (event as KeyboardEvent).key === 'Tab'
}

export function createSelectState<T extends SelectBaseItem>(
  options: CreateSelectStateOptions<T>,
): SelectState<T> {
  const { props, multiple } = options
  const slotName = (slot: string) => dataSlotName(options.slotOwner, slot)
  type Value = ReadonlyArray<T['value']>
  const normalize = (values: Value): Array<T['value']> => normalizeSelection(values, multiple)
  const id = createId(() => props.id, options.slotOwner)
  const initial = untrack(() => normalize(options.defaultValue() ?? []))
  const field = useFormField(props, {
    get defaultId() {
      return id()
    },
    get initialValue() {
      return multiple ? toFormValue(initial, true) : initial[0]
    },
  })
  const [mounted, setMounted] = createSignal(false)
  onSettled(() => {
    setMounted(true)
  })
  const itemByValue = createMemo(() => {
    const byValue = new Map<T['value'], T>()
    for (const item of options.items()) {
      if (!byValue.has(item.value)) {
        byValue.set(item.value, item)
      }
    }
    return byValue
  })
  createEffect(options.items, diagnoseDuplicateItems)

  function getCanonicalItem(value: T['value']): T | undefined {
    if (options.getItemByValue) {
      return options.getItemByValue(value)
    }
    return itemByValue().get(value)
  }

  const [selection, setSelection] = createControllableValue<Value>({
    value: () => {
      const controlled = options.value()
      if (controlled !== undefined) {
        return controlled
      }
      if (!field.bound()) {
        return undefined
      }
      const formValue = field.value()
      if (formValue === undefined) {
        return mounted() ? [] : undefined
      }
      return fromFormValue<T['value']>(
        formValue,
        multiple,
        formValue === '' && getCanonicalItem('') !== undefined,
      )
    },
    defaultValue: () => initial,
  })

  const value = createMemo(() => normalize(selection()), { equals: selectionEqual })
  const selectedValues = createMemo(() => new Set(value()))
  const isSelected = (v: T['value']) => selectedValues().has(v)
  const itemDisabled = (item: T) => {
    const canonical = getCanonicalItem(item.value) ?? item
    return Boolean(
      canonical.disabled || (options.isItemDisabled ?? props.isItemDisabled)?.(canonical, value()),
    )
  }

  const [open, setOpenValue] = createControllableValue<boolean, OpenChangeRequest>({
    value: () => props.open,
    defaultValue: () => props.defaultOpen ?? false,
    beforeChange: (next, details) =>
      emitOpenChange(
        next,
        details ?? { reason: 'imperative-action' },
        props.onOpenChange,
        props.onClosePrevented,
      ),
  })
  const [highlightedValue, setHighlightedValue] = createSignal<T['value'] | undefined>()
  const [anchor, setAnchor] = createSignal<HTMLElement>()
  const [focusOwner, setFocusOwner] = createSignal<HTMLElement>()
  const [popup, setPopup] = createSignal<HTMLElement>()

  createEffect(focusOwner, (element) => {
    field.setControlRef(element)
  })

  createEffect(field.disabled, (isDisabled) => {
    if (isDisabled && untrack(open)) {
      setOpenValue(false)
    }
  })

  const listboxId = () => `${field.id()}-listbox`
  const itemId = (v: T['value']) =>
    `${listboxId()}-${encodeURIComponent(`${typeof v}:${String(v)}`)}`
  const locked = () => field.disabled() || field.readOnly()
  const { nativeInvalid, resetNativeInvalid, onInvalid } = useHiddenInputValidation({
    focusTarget: focusOwner,
  })
  const invalid = () => field.invalid() || nativeInvalid()
  const ariaAttrs = (): JSX.AriaAttributes =>
    nativeInvalid() ? { ...field.ariaAttrs(), 'aria-invalid': 'true' } : field.ariaAttrs()

  let formInput: HTMLInputElement | undefined

  function setOpen(next: boolean, reason: OverlayOpenChangeReason = 'imperative-action') {
    if (!next || !field.disabled()) {
      setOpenValue(next, { reason })
    }
  }

  const guardDismiss = createDismissGuard({
    closeOnEscape: () => props.closeOnEscape,
    closeOnOutsideClick: () => props.closeOnOutsideClick,
    onClosePrevented: () => props.onClosePrevented?.(),
    // Pointer presses and focus moving elsewhere are blocked; `Tab` out of the control still closes.
    isOutside: (details) =>
      details.reason === 'outside-press' ||
      (details.reason === 'focus-out' && !tabbing && !isTabKey(details.event)),
  })

  function handleOpenChange(
    next: boolean,
    eventDetails: { reason: string; event?: Event; cancel: () => void },
  ) {
    if (next && field.disabled()) {
      eventDetails.cancel()
      return
    }
    if (!next) {
      if (guardDismiss(eventDetails)) {
        return
      }
      if (eventDetails.reason === 'item-press' && options.closeOnSelect?.() === false) {
        eventDetails.cancel()
        return
      }
    }
    setOpenValue(next, eventDetails)
  }

  // Set while a `Tab` keydown from the control or popup moves focus, so the resulting
  // `focus-out` close is told apart from focus moved by a pointer or script.
  let tabbing = false
  createEffect(
    () => (open() ? (anchor()?.ownerDocument ?? undefined) : undefined),
    (doc) =>
      attachEventListener(
        doc,
        'keydown',
        (event) => {
          if (event.key !== 'Tab' || !containsFocusTarget(event.target)) {
            return
          }
          tabbing = true
          setTimeout(() => {
            tabbing = false
          })
        },
        true,
      ),
  )

  let focusWithin = false

  function containsFocusTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) {
      return false
    }
    return Boolean(untrack(anchor)?.contains(target) || untrack(popup)?.contains(target))
  }

  function onFocusIn(event: FocusEvent) {
    if (focusWithin || containsFocusTarget(event.relatedTarget)) {
      return
    }
    focusWithin = true
    field.emit('focus', event)
  }

  function onFocusOut(event: FocusEvent) {
    if (!focusWithin || containsFocusTarget(event.relatedTarget)) {
      return
    }
    focusWithin = false
    field.emit('blur', event)
  }

  function change(next: Value) {
    if (locked()) {
      return
    }
    const before = value()
    const after = normalize(next)
    if (selectionEqual(before, after)) {
      return
    }
    resetNativeInvalid()
    setSelection(after)
    if (options.value() === undefined) {
      field.setFormValue(toFormValue(after, multiple))
    }
    options.onValueChange?.(after)
    field.emit('change')
    field.emit('input')
  }

  // Sync controlled value changes into form field binding
  createEffect(
    () => [options.value(), value(), field.bound(), field.value()] as const,
    ([controlled, current, bound, formVal]) => {
      if (controlled !== undefined && bound && !formValueMatches(current, formVal, multiple)) {
        field.setFormValue(toFormValue(current, multiple))
      }
    },
  )

  useFormReset(
    () => formInput?.form,
    () => {
      resetNativeInvalid()
      if (options.value() === undefined) {
        setSelection(initial)
        field.setFormValue(toFormValue(initial, multiple))
      }
      options.onReset?.()
    },
  )

  const collisionAvoidance = createMemo(() => resolveCollisionAvoidance(props))

  /** Form strings of the selection; disabled items serialize to `undefined` and are omitted. */
  const serialized = createMemo(
    () => value().flatMap((selected) => options.serializeValue(selected) ?? []),
    { equals: selectionEqual },
  )
  const primarySerialized = () => serialized()[0] ?? ''
  const secondarySerialized = createMemo(() => serialized().slice(1), { equals: selectionEqual })

  /** Native autofill writes the form string or label of an enabled item into the input. */
  function findAutofillItem(text: string): T | undefined {
    const target = text.toLowerCase()
    if (!target) {
      return undefined
    }
    return (options.autofillItems ?? options.items)().find(
      (item) =>
        !itemDisabled(item) &&
        (options.serializeValue(item.value)?.toLowerCase() === target ||
          labelString(item, props.getItemLabel).toLowerCase() === target),
    )
  }

  function handleFormInputEdit(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget
    const match = multiple || locked() ? undefined : findAutofillItem(input.value)
    if (match) {
      change([match.value])
    }
    // Typed or unmatched text never becomes the submitted value.
    input.value = match ? (options.serializeValue(match.value) ?? '') : primarySerialized()
  }

  function HiddenInputs(): JSX.Element {
    return (
      <>
        <HiddenInput
          ref={(el) => {
            formInput = el
          }}
          type="text"
          aria-hidden="true"
          tabindex={-1}
          name={serialized().length > 0 ? field.name() : undefined}
          form={props.form}
          value={primarySerialized()}
          defaultValue={primarySerialized()}
          disabled={field.disabled()}
          required={field.required() && value().length === 0}
          onInput={handleFormInputEdit}
          onChange={handleFormInputEdit}
          onInvalid={onInvalid}
        />
        <For each={secondarySerialized()} keyed={false}>
          {(serializedValue) => (
            <HiddenInput
              type="hidden"
              visuallyHidden={false}
              name={field.name()}
              form={props.form}
              value={serializedValue()}
              disabled={field.disabled()}
            />
          )}
        </For>
      </>
    )
  }

  return {
    slotName,
    id: field.id,
    listboxId,
    disabled: field.disabled,
    readOnly: field.readOnly,
    required: field.required,
    locked,
    invalid,
    ariaAttrs,
    value,
    selectedValues,
    isSelected,
    itemDisabled,
    open,
    setOpen,
    handleOpenChange,
    highlightedValue,
    setHighlightedValue,
    anchor,
    setAnchor,
    focusOwner,
    setFocusOwner,
    setPopup,
    itemId,
    onFocusIn,
    onFocusOut,
    change,
    collisionAvoidance,
    HiddenInputs,
  }
}

/**
 * Closed-trigger typeahead: buffers typed characters for a short timeout, so typing `ba` matches
 * `Banana` before `Avocado`, starting after `currentValue` and skipping disabled items. Returns the
 * `handleKeyDown` that reports whether the key was consumed.
 */
export function createClosedTypeahead<T extends SelectBaseItem>(options: {
  items: Accessor<ReadonlyArray<T>>
  getLabel: (item: T) => string
  isDisabled: (item: T) => boolean
  currentValue: Accessor<T['value'] | undefined>
  onMatch: (item: T) => void
}): (event: KeyboardEvent) => boolean {
  const typeahead = createTypeahead<T>({
    getItems: options.items,
    getStartIndex: () => {
      const current = options.currentValue()
      return current === undefined
        ? -1
        : options.items().findIndex((item) => sameValue(item.value, current))
    },
    getText: options.getLabel,
    isDisabled: options.isDisabled,
    onMatch: (item) => options.onMatch(item),
  })
  return (event) => !event.isComposing && typeahead.handleKeyDown(event)
}

const PAGE_STEP = 10

/**
 * `PageUp` / `PageDown` for an editable combobox input: moves the highlight by a page of enabled
 * items, clamped to the ends. brace-ui only exposes single-step list navigation, so the move is
 * replayed as arrow key steps through `step` (the brace-ui input key handler). Returns whether the
 * key was handled.
 */
export function handleComboboxPageKey<T extends SelectBaseItem>(
  event: KeyboardEvent,
  state: Pick<SelectState<T>, 'open' | 'highlightedValue' | 'itemDisabled'>,
  items: ReadonlyArray<T>,
  step: (event: KeyboardEvent) => void,
): boolean {
  if (
    (event.key !== 'PageDown' && event.key !== 'PageUp') ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    !state.open()
  ) {
    return false
  }
  const enabled = items.filter((item) => !state.itemDisabled(item))
  if (enabled.length === 0) {
    return false
  }
  event.preventDefault()
  const down = event.key === 'PageDown'
  const highlighted = state.highlightedValue()
  const current =
    highlighted === undefined ? -1 : enabled.findIndex((item) => sameValue(item.value, highlighted))
  // Without a highlight the first arrow step lands on the first (or last) enabled item.
  const steps =
    current < 0
      ? Math.min(enabled.length, PAGE_STEP)
      : Math.abs(
          Math.max(0, Math.min(enabled.length - 1, current + (down ? PAGE_STEP : -PAGE_STEP))) -
            current,
        )
  const key = down ? 'ArrowDown' : 'ArrowUp'
  for (let index = 0; index < steps; index += 1) {
    step(new KeyboardEvent('keydown', { key, cancelable: true }))
    // Each step reads the highlight the previous one wrote.
    flush()
  }
  return true
}
