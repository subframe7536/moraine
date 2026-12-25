import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { DirectionProvider } from 'brace-ui/direction-provider'
import { Radio as UiRadio } from 'brace-ui/radio'
import { RadioGroup as UiRadioGroup } from 'brace-ui/radio-group'
import type { Ref } from 'solid-js'
import {
  For,
  Show,
  createEffect,
  createMemo,
  createProjection,
  createSignal,
  onCleanup,
  untrack,
  omit,
} from 'solid-js'

import { useLocale, useRecipe } from '../../provider'
import { resolveTextDirection } from '../../shared/direction'
import {
  CONTROLLABLE_VALUE_OMIT_KEYS,
  FOCUS_EVENT_OMIT_KEYS,
  FORM_CONTROL_OMIT_KEYS,
  ROOT_STYLE_OMIT_KEYS,
  VARIANT_SIZE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { createSelectableCollectionNavigation } from '../../shared/selectable-collection-navigation'
import { callHandler, createId, mergeDefinedProps } from '../../shared/utils'
import type { Orientation } from '../../theme/style-types'
import { useFormField, useFieldContext } from '../field/field-context'
import { useHiddenInputAttributes } from '../shared/check-control/hidden-input-attributes'
import { submitFormDefault } from '../shared/form/submit-form-default'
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
  const controlRefs = new Map<string, HTMLElement>()
  const { dir: providerDir } = useLocale()
  let groupEl: HTMLFieldSetElement | undefined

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

  createEffect(tabbableItemId, (itemId) => {
    field.setControlRef(itemId ? controlRefs.get(itemId) : undefined)
  })

  function isSelected(item: NormalizedRadioGroupItem): boolean {
    return selectedMap[item.id] === true
  }

  function onChange(nextValue: string): void {
    if (field.disabled() || field.readOnly() || nextValue === selectedValue()) {
      return
    }

    setSelectedValue(nextValue)
  }

  const direction = () =>
    resolveTextDirection(
      typeof props.dir === 'string' ? props.dir : undefined,
      providerDir(),
      groupEl,
    )

  // brace-ui moves focus and selection for plain arrow keys. Shift+Arrow, Home, and End only move
  // focus, so they are handled here and marked as default-prevented before brace-ui sees them.
  const { onNavigationKeyDown: onFocusOnlyKeyDown } = createSelectableCollectionNavigation<
    NormalizedRadioGroupItem,
    string
  >({
    items: normalizedItems,
    getValue: (item) => item.id,
    isDisabled: (item) => item.disabled || field.disabled(),
    loop: () => merged.loop,
    focusValue: (id) => controlRefs.get(id)?.focus(),
    activationMode: () => 'manual',
    getDirection: direction,
    onSelect: () => undefined,
  })

  function onItemKeyDown(event: KeyboardEvent, item: NormalizedRadioGroupItem): void {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) {
      return
    }
    // A native radio submits its form on Enter; the brace-ui control only prevents the key.
    if (event.key === 'Enter' && !event.shiftKey) {
      submitFormDefault(event.currentTarget as HTMLElement, inputRefs.get(item.id))
      return
    }
    if (
      (event.shiftKey && event.key.startsWith('Arrow')) ||
      event.key === 'Home' ||
      event.key === 'End'
    ) {
      onFocusOnlyKeyDown(event, item.id, merged.orientation)
    }
  }

  let disposed = false
  onCleanup(() => {
    disposed = true
  })

  useFormReset(
    () => inputRefs.values().next().value?.form ?? groupEl?.closest('form'),
    () => {
      resetSelectedValue()
    },
  )

  const onGroupFocusIn: JSX.EventHandler<HTMLElement, FocusEvent> = (event) => {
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

  const onGroupFocusOut: JSX.EventHandler<HTMLElement, FocusEvent> = (event) => {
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
      <DirectionProvider direction={direction()}>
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
          onValueChange={onChange}
          onFocusIn={onGroupFocusIn}
          onFocusOut={onGroupFocusOut}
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

                    const [inputElement, setInputElement] = createSignal<HTMLInputElement>()
                    let control: HTMLElement | undefined
                    useHiddenInputAttributes(inputElement, () => ({
                      id: item().inputId,
                      slot: 'radio-group-input',
                    }))
                    onCleanup(() => {
                      // Owners dispose asynchronously, so a recreated item may already have
                      // registered its new elements; only delete this item's own.
                      const shouldRestoreFocus =
                        control !== undefined && getActiveElement(control.ownerDocument) === control
                      if (controlRefs.get(itemId) === control) {
                        controlRefs.delete(itemId)
                      }
                      if (inputRefs.get(itemId) === inputElement()) {
                        inputRefs.delete(itemId)
                      }

                      if (shouldRestoreFocus) {
                        queueMicrotask(() => {
                          if (!disposed) {
                            controlRefs.get(tabbableItemId() ?? '')?.focus()
                          }
                        })
                      }
                    })

                    return (
                      <ItemTag id={item().id} data-slot="radio-group-item" {...itemSlot}>
                        <div data-slot="radio-group-container" {...containerSlot}>
                          <UiRadio.Root
                            id={item().inputId}
                            value={item().value}
                            disabled={item().disabled}
                            aria-labelledby={item().label ? item().labelId : undefined}
                            inputRef={[
                              (element: HTMLInputElement) => {
                                setInputElement(element)
                                inputRefs.set(itemId, element)
                              },
                            ]}
                            onKeyDown={(event: KeyboardEvent) => onItemKeyDown(event, item())}
                            render={(uiRadioProps) => {
                              const uiRadioRest = omit(
                                uiRadioProps,
                                'children',
                                'class',
                                'style',
                                'ref',
                                'aria-invalid',
                                'aria-describedby',
                                'aria-labelledby',
                                'data-checked',
                                'data-unchecked',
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
                                <span
                                  data-slot="radio-group-control"
                                  {...controlSlot}
                                  {...uiRadioRest}
                                  aria-labelledby={item().label ? item().labelId : undefined}
                                  aria-describedby={
                                    [item().descriptionId, field.ariaAttrs()['aria-describedby']]
                                      .filter(Boolean)
                                      .join(' ') || undefined
                                  }
                                  aria-invalid={field.ariaAttrs()['aria-invalid']}
                                  ref={[
                                    uiRadioProps.ref as Ref<HTMLSpanElement>,
                                    (element: HTMLSpanElement) => {
                                      control = element
                                      controlRefs.set(itemId, element)
                                    },
                                  ]}
                                >
                                  <UiRadio.Indicator
                                    render={(uiIndicatorProps) => {
                                      const uiIndicatorRest = omit(
                                        uiIndicatorProps,
                                        'children',
                                        'class',
                                        'style',
                                        'ref',
                                        'data-checked',
                                        'data-unchecked',
                                        'data-disabled',
                                        'data-readonly',
                                        'data-required',
                                        'data-valid',
                                        'data-invalid',
                                        'data-touched',
                                        'data-dirty',
                                        'data-filled',
                                        'data-focused',
                                        'data-starting-style',
                                        'data-ending-style',
                                      )
                                      return (
                                        <span
                                          data-slot="radio-group-indicator"
                                          {...indicatorSlot}
                                          {...uiIndicatorRest}
                                          ref={uiIndicatorProps.ref as Ref<HTMLSpanElement>}
                                        />
                                      )
                                    }}
                                  />
                                </span>
                              )
                            }}
                          />
                        </div>

                        <Show when={item().label || item().description}>
                          <div data-slot="radio-group-wrapper" {...wrapperSlot}>
                            <Show when={item().label}>
                              <Show
                                when={variants.variant === 'list'}
                                fallback={
                                  <p
                                    id={item().labelId}
                                    data-slot="radio-group-label"
                                    {...labelSlot}
                                  >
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
      </DirectionProvider>
    </div>
  )
}
