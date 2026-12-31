import type { JSX } from '@solidjs/web'
import type { Accessor } from 'solid-js'
import { createEffect, createMemo, createSignal, For, onSettled, Show, untrack } from 'solid-js'

import { createControllableValue } from '../../../../shared/controllable-value'
import { createId } from '../../../../shared/utils'
import { dataSlotName } from '../../../../theme/data-slot'
import { useFormField } from '../../../field/field-context'
import { resolveCollisionAvoidance } from '../../overlay/placement'
import type { ResolvedCollisionAvoidance } from '../../overlay/placement'
import type { OverlayOpenChangeDetails, OverlayOpenChangeReason } from '../../overlay/types'
import { useFormReset } from '../use-form-reset'
import { useHiddenInputValidation } from '../use-hidden-input-validation'

import { diagnoseDuplicateItems, normalizeSelection, selectionEqual } from './collection'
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

interface CreateSelectStateOptions<T extends SelectBaseItem> {
  slotOwner: string
  multiple: boolean
  items: Accessor<ReadonlyArray<T>>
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

/** What a root passes to brace-ui so its single hidden input serves this control. */
export interface HiddenInputBindings<T extends SelectBaseItem> {
  readonly name: string | undefined
  readonly form: string | undefined
  inputRef: (element: HTMLInputElement | null) => void
  guardAutofill: (
    next: T['value'] | null | undefined,
    details: { reason: string; cancel: () => void },
  ) => boolean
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
  handleOpenChange: (next: boolean, eventDetails: SelectOpenChangeDetails) => void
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
  /** Props for brace-ui's own hidden input, plus a guard for its autofill matches. */
  hiddenInput: HiddenInputBindings<T>
  /** Per-value submission inputs for multiple selection; renders nothing otherwise. */
  SubmittedValues: () => JSX.Element
}

/** brace-ui's open-change details as `handleOpenChange` receives them. */
type SelectOpenChangeDetails = OverlayOpenChangeDetails & { readonly isCanceled?: boolean }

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

  const [uncontrolledOpen, setUncontrolledOpen] = createSignal(
    untrack(() => props.defaultOpen ?? false),
  )
  const open = () => props.open ?? uncontrolledOpen()
  function commitOpen(next: boolean): void {
    if (props.open === undefined) {
      setUncontrolledOpen(next)
    }
  }
  // Changes moraine starts itself (control clicks, key handlers, the disabled close) have no
  // brace-ui event details, so this builds them.
  function requestOpen(next: boolean, reason: OverlayOpenChangeReason): void {
    let canceled = false
    props.onOpenChange?.(next, {
      reason,
      cancel: () => {
        canceled = true
      },
    })
    if (!canceled) {
      commitOpen(next)
    }
  }
  const [highlightedValue, setHighlightedValue] = createSignal<T['value'] | undefined>()
  const [anchor, setAnchor] = createSignal<HTMLElement>()
  const [focusOwner, setFocusOwner] = createSignal<HTMLElement>()
  const [popup, setPopup] = createSignal<HTMLElement>()

  createEffect(focusOwner, (element) => {
    field.setControlRef(element)
  })

  createEffect(field.disabled, (isDisabled) => {
    if (isDisabled && untrack(open)) {
      requestOpen(false, 'imperative-action')
    }
  })

  const listboxId = () => `${field.id()}-listbox`
  const itemId = (v: T['value']) =>
    `${listboxId()}-${encodeURIComponent(`${typeof v}:${String(v)}`)}`
  const locked = () => field.disabled() || field.readOnly()
  // brace-ui's hidden input shows the browser's validation bubble and redirects its focus to
  // the control, so `invalid` is observed here without being default-prevented.
  const { nativeInvalid, resetNativeInvalid, onInvalid } = useHiddenInputValidation({
    focusTarget: focusOwner,
    preventDefault: false,
  })
  const invalid = () => field.invalid() || nativeInvalid()
  const ariaAttrs = (): JSX.AriaAttributes =>
    nativeInvalid() ? { ...field.ariaAttrs(), 'aria-invalid': 'true' } : field.ariaAttrs()

  let formInput: HTMLInputElement | undefined

  function setOpen(next: boolean, reason: OverlayOpenChangeReason = 'imperative-action') {
    if (!next || !field.disabled()) {
      requestOpen(next, reason)
    }
  }

  function handleOpenChange(next: boolean, eventDetails: SelectOpenChangeDetails) {
    if (next && field.disabled()) {
      eventDetails.cancel()
      return
    }
    if (!next && eventDetails.reason === 'item-press' && options.closeOnSelect?.() === false) {
      eventDetails.cancel()
      return
    }
    props.onOpenChange?.(next, eventDetails)
    if (!eventDetails.isCanceled) {
      commitOpen(next)
    }
  }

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

  /**
   * Wires brace-ui's own hidden input (rendered by the `Select` / `Combobox` root) to this state;
   * there is no second Moraine input. `name` is dropped while nothing is submittable, so a
   * selected disabled item (or an empty selection) adds no entry to the form data.
   */
  const hiddenInput = {
    get name(): string | undefined {
      return multiple || serialized().length === 0 ? undefined : field.name()
    },
    get form(): string | undefined {
      return props.form
    },
    // brace-ui's Combobox root calls this with `null` on cleanup.
    inputRef: (element: HTMLInputElement | null) => {
      formInput?.removeEventListener('invalid', onInvalid as EventListener)
      formInput = element ?? undefined
      formInput?.addEventListener('invalid', onInvalid as EventListener)
    },
    /**
     * brace-ui's autofill handler matches by label or serialized value and knows nothing about
     * disabled items, so a match on one is canceled here.
     */
    guardAutofill: (
      next: T['value'] | null | undefined,
      details: { reason: string; cancel: () => void },
    ): boolean => {
      if (details.reason !== 'none' || next === null || next === undefined) {
        return true
      }
      const item = getCanonicalItem(next)
      if (item && itemDisabled(item)) {
        details.cancel()
        return false
      }
      return true
    },
  }

  /**
   * Submission carriers for multiple selection. brace-ui joins the selection into one nameless
   * value on its own hidden input, so each enabled value gets a `type="hidden"` entry here (the
   * same shape brace-ui renders for named multiple selects, but without selected disabled items).
   */
  function SubmittedValues(): JSX.Element {
    return (
      <Show when={multiple}>
        <For each={serialized()} keyed={false}>
          {(serializedValue) => (
            <input
              type="hidden"
              name={field.name()}
              form={props.form}
              value={serializedValue()}
              disabled={field.disabled()}
            />
          )}
        </For>
      </Show>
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
    hiddenInput,
    SubmittedValues,
  }
}
