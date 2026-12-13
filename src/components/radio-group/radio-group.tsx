import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { RadioGroup as UiRadioGroup } from '@subf/ui/radio-group'
import type { Ref } from 'solid-js'
import {
  For,
  Show,
  createEffect,
  createMemo,
  createProjection,
  onCleanup,
  onSettled,
  untrack,
  omit,
} from 'solid-js'

import { useRecipe } from '../../provider'
import { HiddenInput } from '../../shared/hidden-input'
import { createKeyDownHandler, createKeyUpHandler, normalizeKey } from '../../shared/keyboard'
import {
  CONTROLLABLE_VALUE_OMIT_KEYS,
  FOCUS_EVENT_OMIT_KEYS,
  FORM_CONTROL_OMIT_KEYS,
  ROOT_STYLE_OMIT_KEYS,
  VARIANT_SIZE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { createSelectableCollectionNavigation } from '../../shared/selectable-collection-navigation'
import { callHandler, createId, mergeDefinedProps } from '../../shared/utils'
import { PEER_CLASS } from '../../theme/recipe-common.recipe'
import type { Orientation } from '../../theme/style-types'
import { useFormField, useFieldContext } from '../field/field-context'
import { useFormReset } from '../shared/form/use-form-reset'
import { useFormValue } from '../shared/form/use-form-value'
import { containsComposed, getActiveElement, isNode } from '../shared/overlay/dom'

import { radioGroupRecipe } from './radio-group.recipe'
import type { RadioGroupProps } from './radio-group.types'
interface NormalizedRadioGroupItem {
  id: string
  inputId: string
  labelId: string
  descriptionId?: string
  value: string
  label?: JSX.Element
  description?: JSX.Element
  disabled: boolean
}

/**
 * Single-choice group of radio items rendered from an `items` array of strings or
 * `{ value, label, description, disabled }` objects. Use it for one choice from a small visible
 * set; use `Select` for a longer or space-constrained collection and `CheckboxGroup` when several
 * options may be selected. The value is a string, uncontrolled with `defaultValue` or controlled
 * through `value` and `onValueChange`. Wrap it in `Field` for a label, description, and validation
 * message.
 *
 * @example
 * ```tsx
 * import { createSignal } from 'solid-js'

 * import { Field, RadioGroup } from 'moraine'

 *
 * const [visibility, setVisibility] = createSignal('public')
 *
 * <Field label="Visibility">
 *   <RadioGroup
 *     items={[
 *       { value: 'public', label: 'Public' },
 *       { value: 'private', label: 'Private' },
 *     ]}
 *     value={visibility()}
 *     onValueChange={setVisibility}
 *   />
 * </Field>
 * ```
 */
export function RadioGroup(props: RadioGroupProps): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    ...VARIANT_SIZE_OMIT_KEYS,
    ...CONTROLLABLE_VALUE_OMIT_KEYS,
    ...FORM_CONTROL_OMIT_KEYS,
    ...FOCUS_EVENT_OMIT_KEYS,
    'id',
    'form',
    'orientation',
    'items',
    'legend',
    'loop',
    'indicatorPosition',
    'ref',
    'onFocusIn',
    'onFocusOut',
  )
  const themeField = useFieldContext()
  const {
    slots: {
      root: rootSlot,
      fieldset: fieldsetSlot,
      legend: legendSlot,
      container: containerSlot,
      wrapper: wrapperSlot,
      label: labelSlot,
      description: descriptionSlot,
    },
    slotWith,
    variants,
  } = useRecipe(radioGroupRecipe, props, {
    data: {
      root: {
        invalid: () => field.invalid(),
        disabled: () => field.disabled(),
        readonly: () => field.readOnly(),
        required: () => field.required(),
      },
      fieldset: {
        invalid: () => field.invalid(),
        disabled: () => field.disabled(),
        readonly: () => field.readOnly(),
        required: () => field.required(),
      },
      legend: {
        required: () => field.required(),
      },
    },
    context: () => ({ variants: { size: themeField?.size } }),
  })
  const merged = mergeDefinedProps(
    {
      loop: true,
    },
    props,
    {
      get orientation(): Orientation {
        return variants.orientation ?? 'vertical'
      },
    },
  )

  const legend = createMemo(() => merged.legend)
  const legendId = () => `${groupId()}-legend`
  const items = createMemo(() => merged.items ?? [])

  const initialDefaultValue = untrack(() => merged.defaultValue ?? '')

  const groupId = createId(() => merged.id, 'radio-group')
  const field = useFormField(merged, {
    bind: false,
    focus: true,
    get defaultId() {
      return groupId()
    },
    initialValue: initialDefaultValue,
  })

  const [selectedValue, setSelectedValue, resetSelectedValue] = useFormValue<string>({
    value: () => merged.value,
    defaultValue: () => initialDefaultValue,
    onValueChange: (val) => merged.onValueChange?.(val),
    field,
  })
  const inputRefs = new Map<string, HTMLInputElement>()
  let groupEl: HTMLFieldSetElement | undefined
  let pressedSpaceItemId: string | undefined

  const normalizedItems = createMemo<Array<NormalizedRadioGroupItem>>(() => {
    const valueOccurrences = new Map<string, number>()

    return items().map((item, index) => {
      const value = typeof item === 'string' ? item : (item.value ?? String(index))
      const occurrence = valueOccurrences.get(value) ?? 0
      valueOccurrences.set(value, occurrence + 1)
      const baseId = `${groupId()}:item:${encodeURIComponent(value)}:${occurrence}`

      if (typeof item === 'string') {
        return {
          id: baseId,
          inputId: `${baseId}-input`,
          labelId: `${baseId}-label`,
          value: item,
          label: item,
          disabled: false,
        }
      }

      const label = item.label
      const description = item.description

      return {
        id: baseId,
        inputId: `${baseId}-input`,
        labelId: `${baseId}-label`,
        descriptionId: description ? `${baseId}-description` : undefined,
        value,
        label,
        description,
        disabled: Boolean(item.disabled),
      }
    })
  })

  const selectedItemId = createMemo(
    () => normalizedItems().find((item) => item.value === selectedValue())?.id,
  )
  const tabbableItemId = createMemo(() => {
    const selectedId = selectedItemId()
    const selectedItem = normalizedItems().find((item) => item.id === selectedId)
    if (selectedItem && !selectedItem.disabled && !field.disabled()) {
      return selectedId
    }

    return normalizedItems().find((item) => !item.disabled && !field.disabled())?.id
  })

  let previousSelectedId: string | undefined
  const selectedMap = createProjection<Record<string, boolean>>((draft) => {
    const next = selectedItemId()
    if (previousSelectedId !== undefined && previousSelectedId !== next) {
      delete draft[previousSelectedId]
    }
    if (next !== undefined) {
      draft[next] = true
    }
    previousSelectedId = next
  }, {})

  let previousTabbableId: string | undefined
  const tabbableMap = createProjection<Record<string, boolean>>((draft) => {
    const next = tabbableItemId()
    if (previousTabbableId !== undefined && previousTabbableId !== next) {
      delete draft[previousTabbableId]
    }
    if (next !== undefined) {
      draft[next] = true
    }
    previousTabbableId = next
  }, {})

  createEffect(tabbableItemId, (itemId) => {
    field.setControlRef(itemId ? inputRefs.get(itemId) : undefined)
  })
  function isSelected(item: NormalizedRadioGroupItem): boolean {
    return selectedMap[item.id] === true
  }
  function isTabbable(item: NormalizedRadioGroupItem): boolean {
    return tabbableMap[item.id] === true
  }

  function syncInputCheckedState(): void {
    for (const item of normalizedItems()) {
      const input = inputRefs.get(item.id)
      if (input) {
        input.checked = isSelected(item)
      }
    }
  }

  function onChange(nextValue: string): void {
    if (field.disabled() || field.readOnly() || nextValue === selectedValue()) {
      syncInputCheckedState()
      return
    }

    setSelectedValue(nextValue)
    syncInputCheckedState()
  }
  const navigationOptions = {
    items: normalizedItems,
    getValue: (item: NormalizedRadioGroupItem) => item.id,
    isDisabled: (item: NormalizedRadioGroupItem) => item.disabled || field.disabled(),
    loop: () => merged.loop,
    focusValue: (id: string) => inputRefs.get(id)?.focus(),
  }
  const { onNavigationKeyDown } = createSelectableCollectionNavigation<
    NormalizedRadioGroupItem,
    string
  >({
    ...navigationOptions,
    onSelect: (id) => {
      const item = normalizedItems().find((candidate) => candidate.id === id)
      if (item) {
        onChange(item.value)
      }
    },
  })
  const { onNavigationKeyDown: onFocusOnlyKeyDown } = createSelectableCollectionNavigation<
    NormalizedRadioGroupItem,
    string
  >({
    ...navigationOptions,
    activationMode: () => 'manual',
    onSelect: () => undefined,
  })

  const onItemKeyDown = createKeyDownHandler<HTMLInputElement, [NormalizedRadioGroupItem]>({
    disabled: (_event, item) => field.disabled() || field.readOnly() || item.disabled,
    ignoreModifiers: ['alt', 'ctrl', 'meta'],
    ignore: ['Enter'],
    keys: {
      ' ': (event, item) => {
        if (!event.repeat) {
          pressedSpaceItemId = item.id
        }
      },
    },
    onUnhandled: (event, item) => {
      const dispatch =
        event.shiftKey || event.key === 'Home' || event.key === 'End'
          ? onFocusOnlyKeyDown
          : onNavigationKeyDown
      dispatch(event, item.id, merged.orientation)
    },
  })

  const dispatchItemKeyUp = createKeyUpHandler<HTMLInputElement, [NormalizedRadioGroupItem]>({
    disabled: (_event, item) => field.disabled() || field.readOnly() || item.disabled,
    ignoreModifiers: ['alt', 'ctrl', 'meta'],
    keys: {
      ' ': (_event, item) => onChange(item.value),
    },
  })

  function onItemKeyUp(event: KeyboardEvent, item: NormalizedRadioGroupItem): void {
    if (normalizeKey(event.key) !== ' ' || pressedSpaceItemId !== item.id) {
      return
    }

    pressedSpaceItemId = undefined
    dispatchItemKeyUp(event, item)
  }

  let disposed = false
  onSettled(() => {
    for (const item of normalizedItems()) {
      const input = inputRefs.get(item.id)
      if (input) {
        input.defaultChecked = isSelected(item)
      }
    }
    return () => {
      disposed = true
    }
  })

  useFormReset(
    () => inputRefs.values().next().value?.form ?? groupEl?.closest('form'),
    () => {
      resetSelectedValue()
      syncInputCheckedState()
    },
  )

  const onGroupFocusIn: JSX.EventHandler<HTMLFieldSetElement, FocusEvent> = (event) => {
    const { defaultPrevented } = callHandler(event, props.onFocusIn)
    if (defaultPrevented) {
      return
    }

    const relatedTarget = event.relatedTarget
    if (isNode(relatedTarget) && containsComposed(event.currentTarget, relatedTarget)) {
      return
    }

    callHandler(event, props.onFocus)
    field.emit('focus', event)
  }

  const onGroupFocusOut: JSX.EventHandler<HTMLFieldSetElement, FocusEvent> = (event) => {
    const { defaultPrevented } = callHandler(event, props.onFocusOut)
    if (defaultPrevented) {
      return
    }

    const relatedTarget = event.relatedTarget
    if (isNode(relatedTarget) && containsComposed(event.currentTarget, relatedTarget)) {
      return
    }

    callHandler(event, props.onBlur)
    field.emit('blur', event)
  }

  const ItemTag = dynamic(() => (variants.variant === 'list' ? 'div' : 'label'))

  return (
    <div data-slot="radio-group" {...rootSlot} {...rest} id={`${groupId()}-root`} ref={props.ref}>
      <UiRadioGroup
        id={groupId()}
        name={field.name()}
        form={merged.form}
        value={selectedValue()}
        disabled={field.disabled()}
        readOnly={field.readOnly()}
        required={field.required()}
        orientation={merged.orientation}
        loop={merged.loop}
        aria-labelledby={
          field.ariaAttrs()['aria-labelledby'] ?? (legend() ? legendId() : undefined)
        }
        render={(groupProps) => {
          const groupRest = omit(
            groupProps,
            'children',
            'class',
            'style',
            'ref',
            'onKeyDown',
            'onBlur',
            'data-orientation',
            'data-disabled',
            'data-readonly',
            'data-required',
            'data-valid',
            'data-invalid',
            'data-touched',
            'data-dirty',
            'data-filled',
            'data-focused',
          )
          return (
            <fieldset
              data-slot="radio-group-fieldset"
              {...fieldsetSlot}
              {...groupRest}
              {...field.ariaAttrs()}
              disabled={field.disabled()}
              ref={[
                groupProps.ref as Ref<HTMLFieldSetElement>,
                (element) => {
                  groupEl = element
                },
              ]}
              onFocusIn={onGroupFocusIn}
              onFocusOut={onGroupFocusOut}
            >
              <Show when={legend()}>
                <legend id={legendId()} data-slot="radio-group-legend" {...legendSlot}>
                  {legend()}
                </legend>
              </Show>

              <For each={normalizedItems()} keyed={(item) => item.id}>
                {(item) => {
                  // The row is keyed by `id`, so it is fixed for this row's lifetime.
                  const itemId = untrack(() => item().id)
                  const disabled = createMemo(() => item().disabled || field.disabled())
                  const selected = createMemo(() => isSelected(item()))
                  const itemSlot = slotWith('item', {
                    data: {
                      checked: selected,
                      disabled,
                    },
                  })
                  const controlSlot = slotWith('control', {
                    data: {
                      checked: selected,
                      invalid: field.invalid,
                      disabled,
                      readonly: field.readOnly,
                      required: field.required,
                    },
                  })
                  const indicatorSlot = slotWith('indicator', {
                    data: { checked: selected },
                  })

                  let input: HTMLInputElement | undefined
                  onCleanup(() => {
                    // Owners dispose asynchronously — a recreated item may already
                    // have registered its new input, so only delete this item's own.
                    const shouldRestoreFocus =
                      input !== undefined && getActiveElement(input.ownerDocument) === input
                    if (inputRefs.get(itemId) === input) {
                      inputRefs.delete(itemId)
                    }

                    if (shouldRestoreFocus) {
                      queueMicrotask(() => {
                        if (!disposed) {
                          inputRefs.get(tabbableItemId() ?? '')?.focus()
                        }
                      })
                    }
                  })

                  return (
                    <ItemTag id={item().id} data-slot="radio-group-item" {...itemSlot}>
                      <div data-slot="radio-group-container" {...containerSlot}>
                        <HiddenInput
                          ref={[
                            (element) => {
                              input = element
                            },
                            (element) => inputRefs.set(itemId, element),
                          ]}
                          id={item().inputId}
                          type="radio"
                          name={field.name()}
                          form={merged.form}
                          value={item().value}
                          checked={selected()}
                          required={field.required()}
                          disabled={disabled()}
                          readonly={field.readOnly()}
                          aria-required={field.required() ? 'true' : undefined}
                          aria-disabled={disabled() ? 'true' : undefined}
                          aria-readonly={field.readOnly() ? 'true' : undefined}
                          aria-labelledby={item().label ? item().labelId : undefined}
                          aria-describedby={
                            [item().descriptionId, field.ariaAttrs()['aria-describedby']]
                              .filter(Boolean)
                              .join(' ') || undefined
                          }
                          tabindex={isTabbable(item()) ? 0 : -1}
                          class={PEER_CLASS}
                          data-slot="radio-group-input"
                          onChange={(event) => {
                            event.stopPropagation()
                            onChange(item().value)
                          }}
                          onKeyDown={(event) => {
                            onItemKeyDown(event, item())
                          }}
                          onKeyUp={(event) => onItemKeyUp(event, item())}
                          onBlur={() => {
                            if (pressedSpaceItemId === itemId) {
                              pressedSpaceItemId = undefined
                            }
                          }}
                        />

                        <div data-slot="radio-group-control" {...controlSlot}>
                          <Show when={selected()}>
                            <div data-slot="radio-group-indicator" {...indicatorSlot} />
                          </Show>
                        </div>
                      </div>

                      <Show when={item().label || item().description}>
                        <div data-slot="radio-group-wrapper" {...wrapperSlot}>
                          <Show when={item().label}>
                            <Show
                              when={variants.variant === 'list'}
                              fallback={
                                <p id={item().labelId} data-slot="radio-group-label" {...labelSlot}>
                                  {item().label}
                                </p>
                              }
                            >
                              <label
                                id={item().labelId}
                                for={item().inputId}
                                data-slot="radio-group-label"
                                {...labelSlot}
                              >
                                {item().label}
                              </label>
                            </Show>
                          </Show>

                          <Show when={item().description}>
                            <p
                              id={item().descriptionId}
                              data-slot="radio-group-description"
                              {...descriptionSlot}
                            >
                              {item().description}
                            </p>
                          </Show>
                        </div>
                      </Show>
                    </ItemTag>
                  )
                }}
              </For>
            </fieldset>
          )
        }}
      />
    </div>
  )
}
