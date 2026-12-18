import type { JSX } from '@solidjs/web'
import type { Accessor } from 'solid-js'
import { createEffect, createMemo, createSignal, For, onSettled, untrack } from 'solid-js'

import { createControllableValue } from '../../../../shared/controllable-value'
import { HiddenInput } from '../../../../shared/hidden-input'
import { createId } from '../../../../shared/utils'
import { dataSlotName } from '../../../../theme/data-slot'
import { useFormField } from '../../../field/field-context'
import { resolveCollisionAvoidance } from '../../overlay/placement'
import type { ResolvedCollisionAvoidance } from '../../overlay/placement'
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

export interface CreateSelectStateOptions<T extends SelectBaseItem> {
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
  setOpen: (next: boolean) => void
  handleOpenChange: (next: boolean, eventDetails: { reason: string; cancel: () => void }) => void
  highlightedValue: Accessor<T['value'] | undefined>
  setHighlightedValue: (value: T['value'] | undefined) => void
  anchor: Accessor<HTMLElement | undefined>
  setAnchor: (el: HTMLElement | undefined) => void
  focusOwner: Accessor<HTMLElement | undefined>
  setFocusOwner: (el: HTMLElement | undefined) => void
  change: (next: ReadonlyArray<T['value']>) => void
  collisionAvoidance: Accessor<ResolvedCollisionAvoidance>
  HiddenInputs: () => JSX.Element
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

  const [open, setOpenValue] = createControllableValue<boolean>({
    value: () => props.open,
    defaultValue: () => props.defaultOpen ?? false,
    onChange: (next) => props.onOpenChange?.(next),
  })
  const [highlightedValue, setHighlightedValue] = createSignal<T['value'] | undefined>()
  const [anchor, setAnchor] = createSignal<HTMLElement>()
  const [focusOwner, setFocusOwner] = createSignal<HTMLElement>()

  createEffect(focusOwner, (element) => {
    field.setControlRef(element)
  })

  createEffect(field.disabled, (isDisabled) => {
    if (isDisabled && untrack(open)) {
      setOpenValue(false)
    }
  })

  const listboxId = () => `${field.id()}-listbox`
  const locked = () => field.disabled() || field.readOnly()
  const { nativeInvalid, resetNativeInvalid, onInvalid } = useHiddenInputValidation({
    focusTarget: focusOwner,
  })
  const invalid = () => field.invalid() || nativeInvalid()
  const ariaAttrs = (): JSX.AriaAttributes =>
    nativeInvalid() ? { ...field.ariaAttrs(), 'aria-invalid': 'true' } : field.ariaAttrs()

  let formInput: HTMLInputElement | undefined

  function setOpen(next: boolean) {
    if (!next || !field.disabled()) {
      setOpenValue(next)
    }
  }

  function handleOpenChange(next: boolean, eventDetails: { reason: string; cancel: () => void }) {
    if (next && field.disabled()) {
      eventDetails.cancel()
      return
    }
    if (!next) {
      if (eventDetails.reason === 'escape-key' && props.closeOnEscape === false) {
        eventDetails.cancel()
        props.onClosePrevented?.()
        return
      }
      if (
        (eventDetails.reason === 'outside-press' || eventDetails.reason === 'focus-out') &&
        props.closeOnOutsideClick === false
      ) {
        eventDetails.cancel()
        props.onClosePrevented?.()
        return
      }
      if (eventDetails.reason === 'item-press' && options.closeOnSelect?.() === false) {
        eventDetails.cancel()
        return
      }
    }
    setOpen(next)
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

  const submittedValues = () =>
    value().length > 0 ? value().map((v) => options.serializeValue(v) ?? '') : ['']

  function HiddenInputs(): JSX.Element {
    return (
      <For each={submittedValues()}>
        {(serialized, index) => (
          <HiddenInput
            ref={(el) => {
              if (index() === 0) {
                formInput = el
              }
            }}
            name={field.name()}
            form={props.form}
            value={serialized}
            defaultValue={serialized}
            disabled={field.disabled() || (value().length === 0 && !field.required())}
            required={index() === 0 && field.required() && value().length === 0}
            onInvalid={index() === 0 ? onInvalid : undefined}
          />
        )}
      </For>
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
    change,
    collisionAvoidance,
    HiddenInputs,
  }
}

export function matchClosedTypeahead<T extends SelectBaseItem>(
  event: KeyboardEvent,
  items: ReadonlyArray<T>,
  getLabel: (item: T) => string,
  isDisabled: (item: T) => boolean,
  currentValue: T['value'] | undefined,
): T | undefined {
  if (
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.key.length !== 1 ||
    event.key === ' '
  ) {
    return undefined
  }
  const needle = event.key.toLocaleLowerCase()
  const enabled = items.filter((item) => !isDisabled(item))
  if (enabled.length === 0) {
    return undefined
  }
  const startIndex =
    currentValue !== undefined
      ? enabled.findIndex((item) => Object.is(item.value, currentValue))
      : -1
  for (let offset = 1; offset <= enabled.length; offset += 1) {
    const candidate = enabled[(startIndex + offset) % enabled.length]
    if (candidate && getLabel(candidate).toLocaleLowerCase().startsWith(needle)) {
      return candidate
    }
  }
  return undefined
}
