import type { JSX } from '@solidjs/web'
import { Switch as UiSwitch } from 'brace-ui/switch'
import type { Ref } from 'solid-js'
import {
  Show,
  createEffect,
  createMemo,
  createSignal,
  merge,
  onFlush,
  untrack,
  omit,
} from 'solid-js'

import { useRecipe } from '../../provider'
import { createControllableValue } from '../../shared/controllable-value'
import { hasContent } from '../../shared/jsx-content'
import { createKeyDownHandler } from '../../shared/keyboard'
import {
  FOCUS_EVENT_OMIT_KEYS,
  FORM_CONTROL_OMIT_KEYS,
  ROOT_STYLE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { callHandler, createId, mergeDefinedProps } from '../../shared/utils'
import { useFormField, useFieldContext } from '../field/field-context'
import type { IconT } from '../icon'
import { Icon } from '../icon'
import { useHiddenInputAttributes } from '../shared/check-control/hidden-input-attributes'
import { submitFormDefault } from '../shared/form/submit-form-default'
import { useFormReset } from '../shared/form/use-form-reset'

import { switchRecipe } from './switch.recipe'
import type { SwitchProps } from './switch.types'
/**
 * On/off toggle with switch semantics, an optional `label` and `description`, and icon and loading
 * states. Use it for a setting whose state takes effect immediately, `Checkbox` for an independent
 * form choice that may be part of a set, and `ToggleButton` for a pressed command button.
 * Controlled with `checked` and `onCheckedChange`, or uncontrolled with `defaultChecked`;
 * `trueValue` and `falseValue` map the state to domain values.
 *
 * @example
 * ```tsx
 * import { createSignal } from 'solid-js'

 * import { Switch } from 'moraine'

 *
 * const [enabled, setEnabled] = createSignal(false)
 *
 * <Switch
 *   checked={enabled()}
 *   onCheckedChange={setEnabled}
 *   label="Airplane mode"
 *   description="Turns off all wireless connections."
 * />
 * ```
 */
export function Switch<TTrue = boolean, TFalse = boolean>(
  props: SwitchProps<TTrue, TFalse>,
): JSX.Element {
  type RootProps = SwitchProps<TTrue, TFalse> & {
    onClick?: JSX.EventHandlerUnion<HTMLDivElement, MouseEvent>
    ref?: Ref<HTMLDivElement>
  }
  const local = props as RootProps
  const rest = omit(
    props as RootProps,
    ...ROOT_STYLE_OMIT_KEYS,
    ...FORM_CONTROL_OMIT_KEYS,
    ...FOCUS_EVENT_OMIT_KEYS,
    'ref',
    'inputRef',
    'id',
    'form',
    'value',
    'checked',
    'defaultChecked',
    'trueValue',
    'falseValue',
    'loading',
    'loadingIcon',
    'checkedIcon',
    'uncheckedIcon',
    'label',
    'description',
    'onCheckedChange',
    'size',
    'onClick',
    'tabindex',
  )
  const themeField = useFieldContext()
  const {
    slots: {
      root: rootSlot,
      track: trackSlot,
      thumb: thumbSlot,
      icon: iconSlot,
      wrapper: wrapperSlot,
      label: labelSlot,
      description: descriptionSlot,
    },
  } = useRecipe(switchRecipe, local, {
    data: {
      root: {
        checked: () => checked(),
        unchecked: () => !checked(),
        disabled: () => field.disabled(),
        readonly: () => field.readOnly(),
        required: () => field.required(),
        invalid: () => field.invalid(),
        loading: () => merged.loading,
      },
      track: {
        checked: () => checked(),
        unchecked: () => !checked(),
        disabled: () => field.disabled(),
        readonly: () => field.readOnly(),
        invalid: () => field.invalid(),
      },
      thumb: {
        checked: () => checked(),
        unchecked: () => !checked(),
        disabled: () => field.disabled(),
      },
      icon: {
        checked: () => !merged.loading && checked(),
        unchecked: () => !merged.loading && !checked(),
        loading: () => merged.loading,
      },
      label: {
        required: () => field.required(),
      },
    },
    context: () => ({ variants: { size: themeField?.size } }),
  })

  const merged = mergeDefinedProps(
    {
      loading: false,
      loadingIcon: 'icon-loading' as const,
      trueValue: true,
      falseValue: false,
    },
    local,
  )
  const nativeValue = () =>
    merged.value ??
    (typeof merged.trueValue === 'string' || typeof merged.trueValue === 'number'
      ? String(merged.trueValue)
      : 'on')
  const label = createMemo(() => merged.label)
  const description = createMemo(() => merged.description)
  const showLabel = () => hasContent(label())
  const showDescription = () => hasContent(description())

  const generatedId = createId(() => merged.id, 'switch')
  const fieldProps = merge(merged, {
    get disabled() {
      return merged.loading ? true : merged.disabled
    },
  })
  const field = useFormField(fieldProps, {
    get defaultId() {
      return generatedId()
    },
    get initialValue() {
      return (
        normalizeFieldValue(
          merged.checked !== undefined ? merged.checked : merged.defaultChecked,
        ) ?? merged.falseValue
      )
    },
  })

  const labelId = () => `${field.id()}-label`
  const descriptionId = () => `${field.id()}-description`

  let inputEl: HTMLInputElement | undefined
  const [inputElement, setInputElement] = createSignal<HTMLInputElement>()
  useHiddenInputAttributes(inputElement, () => ({
    id: `${field.id()}-input`,
    slot: 'switch-input',
  }))
  const initialDefaultChecked = untrack(() => toCheckedState(merged.defaultChecked))

  function toCheckedState(value: unknown): boolean {
    if (value === merged.trueValue) {
      return true
    }

    if (value === merged.falseValue) {
      return false
    }

    return typeof value === 'boolean' ? value : false
  }

  function normalizeFieldValue(
    value: unknown,
    trueValue: unknown = merged.trueValue,
    falseValue: unknown = merged.falseValue,
  ): unknown {
    if (value === undefined) {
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

  const [checked, setChecked] = createControllableValue<boolean>({
    value: () => {
      if (merged.checked !== undefined) {
        return toCheckedState(merged.checked)
      }

      if (field.value() !== undefined) {
        return toCheckedState(field.value())
      }

      return undefined
    },
    defaultValue: () => toCheckedState(merged.defaultChecked),
  })

  createEffect(
    () => [field.path(), merged.checked, merged.trueValue, merged.falseValue],
    ([, value, trueValue, falseValue]) => {
      if (value !== undefined) {
        field.setFormValue(normalizeFieldValue(value, trueValue, falseValue))
      }
    },
  )

  function handleCheckedChange(nextChecked: boolean): void {
    const nextValue = nextChecked ? (merged.trueValue as TTrue) : (merged.falseValue as TFalse)

    setChecked(nextChecked)

    if (merged.checked === undefined) {
      field.setFormValue(nextValue)
    }
    merged.onCheckedChange?.(nextValue)
    field.emit('change')
    field.emit('input')
  }

  const switchAriaAttrs = () => {
    const attrs = { ...field.ariaAttrs() }
    const describedBy = [attrs['aria-describedby'], showDescription() ? descriptionId() : undefined]
      .filter(Boolean)
      .join(' ')

    if (describedBy) {
      attrs['aria-describedby'] = describedBy
    }
    if (!attrs['aria-labelledby'] && showLabel()) {
      attrs['aria-labelledby'] = labelId()
    }

    return attrs
  }

  function toggle(): void {
    if (field.disabled() || field.readOnly()) {
      return
    }

    handleCheckedChange(!checked())
  }

  useFormReset(
    () => inputEl?.form,
    () => {
      const controlledChecked = merged.checked
      const nextChecked =
        controlledChecked === undefined ? initialDefaultChecked : toCheckedState(controlledChecked)

      if (controlledChecked === undefined) {
        setChecked(nextChecked)
      }

      field.setFormValue(nextChecked ? merged.trueValue : merged.falseValue)
      // A form-level restore may round `checked()` back to its current value, in which case
      // the `checked` property binding never re-applies; sync the DOM after the reset flush.
      onFlush(() => {
        if (inputEl) {
          inputEl.checked = checked()
        }
      })
    },
  )

  // Keeps focus on the hidden input when it is already focused, so the press does not blur it.
  function onPointerDown(event: PointerEvent): void {
    if (inputEl !== undefined && inputEl.ownerDocument.activeElement === inputEl) {
      event.preventDefault()
    }
  }

  function onTrackFocus(event: FocusEvent): void {
    callHandler(event, local.onFocus)
    field.emit('focus', event)
  }

  function onTrackBlur(event: FocusEvent): void {
    callHandler(event, local.onBlur)
    field.emit('blur', event)
  }

  // Switches toggle with Space only; Enter implicitly submits the form instead of
  // activating the button, matching a native checkbox.
  const onTrackKeyDown = createKeyDownHandler<HTMLButtonElement>({
    keys: {
      Enter: (event) => submitFormDefault(event.currentTarget, inputEl),
    },
  })

  const resolvedIconName = createMemo<IconT.Name | undefined>(() => {
    if (merged.loading) {
      return merged.loadingIcon
    }

    return checked() ? merged.checkedIcon : merged.uncheckedIcon
  })

  const onRootClick: JSX.EventHandler<HTMLDivElement, MouseEvent> = (event) => {
    const { defaultPrevented } = callHandler(event, local.onClick)
    if (defaultPrevented || event.button !== 0) {
      return
    }

    const target = event.target
    if (target instanceof Element && target.closest('[data-slot="switch-track"]')) {
      toggle()
    }
  }

  return (
    <div data-slot="switch" {...rootSlot} {...rest} ref={local.ref} onClick={onRootClick}>
      <UiSwitch.Root
        id={field.id()}
        name={field.name()}
        form={merged.form}
        value={nativeValue()}
        checked={checked()}
        required={field.required()}
        disabled={field.disabled()}
        readOnly={field.readOnly()}
        nativeButton
        inputRef={[
          (element: HTMLInputElement) => {
            inputEl = element
            setInputElement(element)
          },
          local.inputRef,
        ]}
        onCheckedChange={(nextChecked) => {
          if (field.disabled() || field.readOnly()) {
            return
          }
          handleCheckedChange(nextChecked)
          onFlush(() => {
            if (inputEl) {
              inputEl.checked = checked()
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
              data-slot="switch-track"
              type="button"
              role="switch"
              {...switchAriaAttrs()}
              {...trackSlot}
              {...uiRootRest}
              ref={field.setControlRef}
              id={field.id()}
              tabindex={local.tabindex}
              disabled={field.disabled()}
              aria-checked={checked() ? 'true' : 'false'}
              onPointerDown={onPointerDown}
              onKeyDown={onTrackKeyDown}
              onFocus={onTrackFocus}
              onBlur={onTrackBlur}
            >
              <UiSwitch.Thumb
                render={(uiThumbProps) => {
                  const uiThumbRest = omit(
                    uiThumbProps,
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
                  )
                  return (
                    <span
                      data-slot="switch-thumb"
                      {...thumbSlot}
                      {...uiThumbRest}
                      ref={uiThumbProps.ref as Ref<HTMLSpanElement>}
                    >
                      <Show when={resolvedIconName()} keyed>
                        {(iconName) => (
                          <Icon data-slot="switch-icon" name={iconName} {...iconSlot} />
                        )}
                      </Show>
                    </span>
                  )
                }}
              />
            </button>
          )
        }}
      />

      <Show when={showLabel() || showDescription()}>
        <span data-slot="switch-wrapper" {...wrapperSlot}>
          <Show when={showLabel()}>
            <label for={field.id()} id={labelId()} data-slot="switch-label" {...labelSlot}>
              {label()}
            </label>
          </Show>

          <Show when={showDescription()}>
            <span id={descriptionId()} data-slot="switch-description" {...descriptionSlot}>
              {description()}
            </span>
          </Show>
        </span>
      </Show>
    </div>
  )
}
