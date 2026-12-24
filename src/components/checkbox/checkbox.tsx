import type { JSX } from '@solidjs/web'
import { Checkbox as UiCheckbox } from 'brace-ui/checkbox'
import type { Ref } from 'solid-js'
import { Show, createEffect, createMemo, createSignal, onFlush, untrack, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { createControllableValue } from '../../shared/controllable-value'
import { createKeyDownHandler, createKeyUpHandler } from '../../shared/keyboard'
import {
  FOCUS_EVENT_OMIT_KEYS,
  FORM_CONTROL_OMIT_KEYS,
  ROOT_STYLE_OMIT_KEYS,
  VARIANT_SIZE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { callHandler, createId, invokeRef, mergeDefinedProps } from '../../shared/utils'
import { VISUALLY_HIDDEN_CLASS } from '../../theme/recipe-common.recipe'
import { useFormField, useFieldContext } from '../field/field-context'
import { Icon } from '../icon'
import { useHiddenInputAttributes } from '../shared/check-control/hidden-input-attributes'
import { isInteractiveTarget } from '../shared/form/is-interactive-target'
import { submitFormDefault } from '../shared/form/submit-form-default'
import { useFormReset } from '../shared/form/use-form-reset'

import { CHECKBOX_ICON_CLASS, checkboxRecipe } from './checkbox.recipe'
import type { CheckboxProps } from './checkbox.types'
/**
 * Single checkbox control for an independent boolean or mapped choice, with optional `label` and
 * `description`. Use `Switch` for an immediate on/off setting and `CheckboxGroup` when several
 * choices submit as one array. Pair `checked` with `onCheckedChange` for controlled state or use
 * `defaultChecked`; `trueValue` and `falseValue` map the state to domain values, and
 * `checked="indeterminate"` shows the mixed presentation without a third value.
 *
 * @example
 * ```tsx
 * import { createSignal } from 'solid-js'

 * import { Checkbox } from 'moraine'

 *
 * const [subscribed, setSubscribed] = createSignal(false)
 *
 * <Checkbox
 *   checked={subscribed()}
 *   onCheckedChange={setSubscribed}
 *   label="Subscribe to product updates"
 * />
 * ```
 */
export function Checkbox<TTrue = boolean, TFalse = boolean>(
  props: CheckboxProps<TTrue, TFalse>,
): JSX.Element {
  return <CheckboxCore {...props} bound />
}

type CheckboxCoreProps<TTrue, TFalse> = CheckboxProps<TTrue, TFalse> & {
  /** Whether the value binds to the closest Field; checkbox group items are unbound. */
  bound: boolean
  onClick?: JSX.EventHandlerUnion<HTMLDivElement, MouseEvent>
}

/** Checkbox implementation shared with CheckboxGroup, which renders unbound items. */
export function CheckboxCore<TTrue = boolean, TFalse = boolean>(
  props: CheckboxCoreProps<TTrue, TFalse>,
): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    ...VARIANT_SIZE_OMIT_KEYS,
    ...FORM_CONTROL_OMIT_KEYS,
    ...FOCUS_EVENT_OMIT_KEYS,
    'id',
    'value',
    'checked',
    'defaultChecked',
    'trueValue',
    'falseValue',
    'label',
    'description',
    'bound',
    'onCheckedChange',
    'form',
    'checkedIcon',
    'indeterminateIcon',
    'inputRef',
    'indicatorPosition',
    'onClick',
    'tabindex',
  )
  const themeField = useFieldContext()
  const indicatorPositionRef: { current?: () => string | undefined } = {}
  const {
    slots: {
      root: rootSlot,
      container: containerSlot,
      control: controlSlot,
      indicator: indicatorSlot,
      wrapper: wrapperSlot,
      label: labelSlot,
      description: descriptionSlot,
    },
    variants,
  } = useRecipe(checkboxRecipe, props, {
    data: {
      root: {
        checked: () => resolvedChecked(),
        unchecked: () => !resolvedChecked() && !indeterminate(),
        indeterminate: () => indeterminate(),
        disabled: () => field.disabled(),
        readonly: () => field.readOnly(),
        required: () => field.required(),
        invalid: () => field.invalid(),
      },
      control: {
        checked: () => resolvedChecked(),
        unchecked: () => !resolvedChecked() && !indeterminate(),
        disabled: () => field.disabled(),
        indeterminate: () => indeterminate(),
        readonly: () => field.readOnly(),
        required: () => field.required(),
        invalid: () => field.invalid(),
      },
      indicator: {
        checked: () => resolvedChecked(),
        disabled: () => field.disabled(),
        indeterminate: () => indeterminate(),
      },
      label: {
        required: () => field.required(),
      },
    },
    context: () => ({ variants: { size: themeField?.size } }),
    enforced: {
      control: () => ({
        class: indicatorPositionRef.current?.() === 'hidden' ? VISUALLY_HIDDEN_CLASS : undefined,
      }),
    },
  })
  indicatorPositionRef.current = () => variants.indicatorPosition

  const merged = mergeDefinedProps(
    {
      checkedIcon: 'icon-check' as const,
      indeterminateIcon: 'icon-minus' as const,
      trueValue: true,
      falseValue: false,
    },

    props,
  )
  const label = createMemo(() => merged.label)
  const description = createMemo(() => merged.description)
  const nativeValue = () =>
    merged.value ??
    (typeof merged.trueValue === 'string' || typeof merged.trueValue === 'number'
      ? String(merged.trueValue)
      : 'on')

  const generatedId = createId(() => merged.id, 'checkbox')
  const field = useFormField(merged, {
    get bind() {
      return props.bound
    },
    get defaultId() {
      return generatedId()
    },
    get initialValue() {
      return props.bound
        ? (normalizeFieldValue(
            merged.checked !== undefined ? merged.checked : merged.defaultChecked,
          ) ?? merged.falseValue)
        : undefined
    },
  })

  const defaultCheckedState = createMemo<boolean | 'indeterminate'>(() => {
    if (merged.defaultChecked === undefined) {
      return false
    }

    return toCheckedState(merged.defaultChecked)
  })
  const initialDefaultChecked = untrack(defaultCheckedState)

  let inputEl: HTMLInputElement | undefined
  const [inputElement, setInputElement] = createSignal<HTMLInputElement>()
  useHiddenInputAttributes(inputElement, () => ({
    id: `${field.id()}-input`,
    slot: 'checkbox-input',
  }))

  function toCheckedState(value: unknown): boolean | 'indeterminate' {
    if (value === 'indeterminate') {
      return 'indeterminate'
    }

    return value === merged.trueValue || (typeof value === 'boolean' && value)
  }

  function normalizeFieldValue(
    value: unknown,
    trueValue: unknown = merged.trueValue,
    falseValue: unknown = merged.falseValue,
  ): unknown {
    if (value === undefined || value === 'indeterminate') {
      return value
    }

    if (value === trueValue || value === falseValue) {
      return value
    }

    if (typeof value === 'boolean') {
      return value ? trueValue : falseValue
    }

    return value
  }

  function toChangeValue(nextChecked: boolean): TTrue | TFalse {
    return nextChecked ? (merged.trueValue as TTrue) : (merged.falseValue as TFalse)
  }

  const [checked, setChecked] = createControllableValue<boolean | 'indeterminate'>({
    value: () => {
      if (merged.checked !== undefined) {
        return toCheckedState(merged.checked)
      }

      if (props.bound && field.value() !== undefined) {
        return toCheckedState(field.value())
      }

      return undefined
    },
    defaultValue: () => initialDefaultChecked,
  })

  const resolvedChecked = createMemo<boolean>(() => {
    const value = checked()

    return value === 'indeterminate' ? false : value
  })

  const indeterminate = createMemo<boolean>(() => checked() === 'indeterminate')

  createEffect(
    () => [field.path(), merged.checked, merged.trueValue, merged.falseValue, props.bound] as const,
    ([, value, trueValue, falseValue, bound]) => {
      if (bound && value !== undefined) {
        field.setFormValue(normalizeFieldValue(value, trueValue, falseValue))
      }
    },
  )

  function handleCheckedChange(nextChecked: boolean): void {
    const nextValue = toChangeValue(nextChecked)

    setChecked(nextChecked)

    if (!props.bound) {
      merged.onCheckedChange?.(nextValue)
      return
    }

    if (merged.checked === undefined) {
      field.setFormValue(nextValue)
    }
    merged.onCheckedChange?.(nextValue)
    field.emit('change')
    field.emit('input')
  }

  const labelId = () => `${field.id()}-label`
  const descriptionId = () => (description() ? `${field.id()}-description` : undefined)
  const checkboxAriaAttrs = () => {
    const attrs = { ...field.ariaAttrs() }
    const describedBy = [attrs['aria-describedby'], descriptionId()].filter(Boolean).join(' ')

    if (describedBy) {
      attrs['aria-describedby'] = describedBy
    }
    if (!attrs['aria-labelledby'] && label()) {
      attrs['aria-labelledby'] = labelId()
    }

    return attrs
  }

  createEffect(indeterminate, (isIndeterminate) => {
    if (inputEl) {
      inputEl.indeterminate = isIndeterminate
    }
  })

  useFormReset(
    () => inputEl?.form,
    () => {
      const explicitlyControlled = merged.checked !== undefined
      const nextChecked = explicitlyControlled ? checked() : initialDefaultChecked

      if (!explicitlyControlled) {
        setChecked(nextChecked)

        if (props.bound) {
          field.setFormValue(
            nextChecked === 'indeterminate'
              ? undefined
              : nextChecked
                ? merged.trueValue
                : merged.falseValue,
          )
        }
      }

      // A form-level restore may round `checked()` back to its current value, in which case
      // the `checked` property binding never re-applies; sync the DOM after the reset flush.
      onFlush(() => {
        if (inputEl) {
          inputEl.checked = checked() === true
          inputEl.indeterminate = checked() === 'indeterminate'
        }
      })
    },
  )

  function toggle(): void {
    if (field.disabled() || field.readOnly()) {
      return
    }

    handleCheckedChange(!resolvedChecked())
  }

  let enterPressed = false

  const onControlKeyDown = createKeyDownHandler<HTMLButtonElement>({
    keys: {
      Enter: (event) => {
        enterPressed = true
        submitFormDefault(event.currentTarget, inputEl)
      },
    },
  })

  const onControlKeyUp = createKeyUpHandler<HTMLButtonElement>({
    keys: {
      Enter: { handle: () => (enterPressed = false), preventDefault: false },
    },
  })

  function onControlClick(event: MouseEvent): void {
    if (enterPressed) {
      event.preventDefault()
    }
  }

  function onControlFocus(event: FocusEvent): void {
    callHandler(event, props.onFocus)
    if (props.bound) {
      field.emit('focus', event)
    }
  }

  function onControlBlur(event: FocusEvent): void {
    enterPressed = false
    callHandler(event, props.onBlur)
    if (props.bound) {
      field.emit('blur', event)
    }
  }

  // Keeps focus on the hidden input when it is already focused, so the press does not blur it.
  const onPointerDown: JSX.EventHandler<HTMLButtonElement, PointerEvent> = (event) => {
    if (inputEl !== undefined && inputEl.ownerDocument.activeElement === inputEl) {
      event.preventDefault()
    }
  }

  const onRootClick: JSX.EventHandler<HTMLDivElement, MouseEvent> = (event) => {
    const { defaultPrevented } = callHandler(event, props.onClick)
    if (defaultPrevented) {
      return
    }
    if (event.button !== 0) {
      return
    }

    const target = event.target
    if (!(target instanceof Element)) {
      return
    }

    if (target.closest('[data-slot="checkbox-control"]')) {
      toggle()
      return
    }

    if (variants.variant !== 'card' || isInteractiveTarget(target)) {
      return
    }

    toggle()
  }

  return (
    <div data-slot="checkbox" {...rootSlot} {...rest} onClick={onRootClick}>
      <div data-slot="checkbox-container" {...containerSlot}>
        <UiCheckbox.Root
          id={field.id()}
          name={field.name()}
          form={merged.form}
          value={nativeValue()}
          checked={resolvedChecked()}
          indeterminate={indeterminate()}
          required={field.required()}
          disabled={field.disabled()}
          readOnly={field.readOnly()}
          nativeButton
          inputRef={[
            (element: HTMLInputElement) => {
              inputEl = element
              setInputElement(element)
            },
            (element: HTMLInputElement) => {
              invokeRef(
                untrack(() => props.inputRef),
                element,
              )
            },
          ]}
          onCheckedChange={(nextChecked) => {
            if (field.disabled() || field.readOnly()) {
              return
            }
            handleCheckedChange(nextChecked)
            onFlush(() => {
              if (inputEl) {
                inputEl.checked = resolvedChecked()
                inputEl.indeterminate = indeterminate()
              }
            })
          }}
          render={(uiRootProps) => {
            const uiRootRest = omit(
              uiRootProps,
              'children',
              'class',
              'style',
              'ref',
              'id',
              'type',
              'role',
              'tabindex',
              'disabled',
              'aria-checked',
              'aria-readonly',
              'aria-required',
              'aria-disabled',
              'aria-invalid',
              'aria-describedby',
              'aria-labelledby',
              'data-checked',
              'data-unchecked',
              'data-indeterminate',
              'data-disabled',
              'data-readonly',
              'data-required',
              'data-valid',
              'data-invalid',
              'data-touched',
              'data-dirty',
              'data-filled',
              'data-focused',
              'onClick',
              'onFocus',
              'onBlur',
              'onKeyDown',
              'onKeyUp',
            )
            return (
              <button
                data-slot="checkbox-control"
                type="button"
                role="checkbox"
                {...checkboxAriaAttrs()}
                {...controlSlot}
                {...uiRootRest}
                ref={field.setControlRef}
                id={field.id()}
                tabindex={props.tabindex}
                disabled={field.disabled()}
                aria-checked={indeterminate() ? 'mixed' : resolvedChecked() ? 'true' : 'false'}
                onPointerDown={onPointerDown}
                onClick={onControlClick}
                onKeyDown={onControlKeyDown}
                onKeyUp={onControlKeyUp}
                onFocus={onControlFocus}
                onBlur={onControlBlur}
              >
                <UiCheckbox.Indicator
                  render={(uiIndicatorProps) => {
                    const uiIndicatorRest = omit(
                      uiIndicatorProps,
                      'children',
                      'class',
                      'style',
                      'ref',
                      'data-checked',
                      'data-unchecked',
                      'data-indeterminate',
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
                        data-slot="checkbox-indicator"
                        {...indicatorSlot}
                        {...uiIndicatorRest}
                        ref={uiIndicatorProps.ref as Ref<HTMLSpanElement>}
                      >
                        <Icon
                          name={indeterminate() ? merged.indeterminateIcon : merged.checkedIcon}
                          data-slot="checkbox-icon"
                          class={CHECKBOX_ICON_CLASS}
                        />
                      </span>
                    )
                  }}
                />
              </button>
            )
          }}
        />
      </div>

      <Show when={label() || description()}>
        <div data-slot="checkbox-wrapper" {...wrapperSlot}>
          <Show when={label()}>
            <Show
              when={variants.variant === 'card'}
              fallback={
                <label for={field.id()} id={labelId()} data-slot="checkbox-label" {...labelSlot}>
                  {label()}
                </label>
              }
            >
              <p id={labelId()} data-slot="checkbox-label" {...labelSlot}>
                {label()}
              </p>
            </Show>
          </Show>

          <Show when={description()}>
            <p id={descriptionId()} data-slot="checkbox-description" {...descriptionSlot}>
              {description()}
            </p>
          </Show>
        </div>
      </Show>
    </div>
  )
}
