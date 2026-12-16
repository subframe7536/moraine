import type { JSX } from '@solidjs/web'
import { OTPField as UiOTPField } from 'brace-ui/otp-field'
import {
  createEffect,
  createMemo,
  createSignal,
  omit,
  onSettled,
  Repeat,
  Show,
  untrack,
} from 'solid-js'

import { useRecipe } from '../../provider'
import { useMessages } from '../../provider/locale/locale-context'
import { createLazyMemo } from '../../shared/create-lazy-memo'
import {
  CONTROLLABLE_VALUE_OMIT_KEYS,
  FOCUS_EVENT_OMIT_KEYS,
  FORM_CONTROL_OMIT_KEYS,
  ROOT_STYLE_OMIT_KEYS,
  VARIANT_SIZE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { callHandler, createId } from '../../shared/utils'
import { useFieldContext, useFormField } from '../field/field-context'
import { useFormReset } from '../shared/form/use-form-reset'

import { defaultPinInputMessages } from './pin-input.messages'
import { pinInputRecipe } from './pin-input.recipe'
import type { PinInputProps } from './pin-input.types'

function mapValidationType(type: PinInputProps['validationType']) {
  if (type === 'number') {
    return 'numeric' as const
  }
  if (type === 'alpha') {
    return 'alpha' as const
  }
  if (type === 'alphanumeric') {
    return 'alphanumeric' as const
  }
  return 'none' as const
}

/**
 * Row of single-character inputs for verification codes, OTPs, and numeric PINs. `validationType`
 * restricts the accepted characters, and `onComplete` fires once every slot is filled. The value is
 * uncontrolled with `defaultValue` or controlled through `value` and `onValueChange`, which
 * receives the joined string. Wrap it in `Field` for a label and validation message.
 */
export function PinInput(props: PinInputProps): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    ...VARIANT_SIZE_OMIT_KEYS,
    ...CONTROLLABLE_VALUE_OMIT_KEYS,
    ...FORM_CONTROL_OMIT_KEYS,
    ...FOCUS_EVENT_OMIT_KEYS,
    'id',
    'form',
    'length',
    'validationType',
    'mask',
    'otp',
    'placeholder',
    'groupSize',
    'separator',
    'onComplete',
    'onValueInvalid',
    'autoSubmit',
    'inputMode',
    'normalizeValue',
    'onFocusIn',
    'onFocusOut',
    'autoFocus',
    'autoFocusDelay',
    'translations',
    'ref',
    'inputsRef',
  )

  const length = () => Math.max(1, props.length ?? 5)
  const generatedId = createId(() => props.id, 'pin-input')
  const field = useFormField(props, {
    bind: false,
    focus: true,
    labelFor: true,
    get defaultId() {
      return generatedId()
    },
    get initialValue() {
      return props.value ?? props.defaultValue ?? ''
    },
  })
  const themeField = useFieldContext()
  const messages = useMessages('pinInput', defaultPinInputMessages, () => props.translations)

  const inputEls: Array<HTMLInputElement | null> = []
  let rootEl: HTMLDivElement | undefined
  const initialDefaultValue = untrack(() => props.defaultValue ?? '')
  const [uncontrolledValue, setUncontrolledValue] = createSignal(initialDefaultValue)

  const controlledValue = () => {
    if (props.value !== undefined) {
      return props.value
    }
    if (field.bound()) {
      const formVal = field.value()
      return typeof formVal === 'string' ? formVal : ''
    }
    return uncontrolledValue()
  }

  const getForm = (): HTMLFormElement | null => {
    const explicitFormId = untrack(() => props.form)
    if (explicitFormId && rootEl) {
      const candidate = rootEl.ownerDocument.getElementById(explicitFormId)
      if (candidate instanceof HTMLFormElement) {
        return candidate
      }
    }
    return rootEl?.closest('form') ?? null
  }

  useFormReset(getForm, () => {
    if (props.value === undefined && !field.bound()) {
      setUncontrolledValue(initialDefaultValue)
    }
    const target = untrack(controlledValue)
    const hidden =
      rootEl?.parentElement?.querySelector<HTMLInputElement>('input[aria-hidden="true"]') ??
      rootEl?.querySelector<HTMLInputElement>('input[aria-hidden="true"]')
    if (hidden) {
      hidden.defaultValue = target
      hidden.value = target
    }
  })

  createEffect(
    () => props.value,
    (val) => {
      if (val !== undefined) {
        field.setFormValue(val)
      }
    },
  )

  const isInvalid = () => !field.disabled() && field.invalid()

  const {
    slots: { root: rootSlot, separator: separatorSlot },
    slotWith,
  } = useRecipe(pinInputRecipe, props, {
    data: {
      root: { invalid: isInvalid },
    },
    context: () => ({ variants: { size: themeField?.size } }),
  })

  function updateInputsRef(): void {
    const refCb = untrack(() => props.inputsRef)
    if (!refCb) {
      return
    }
    const len = length()
    const filtered: Array<HTMLInputElement> = []
    for (let i = 0; i < len; i++) {
      const el = inputEls[i]
      if (el) {
        filtered.push(el)
      }
    }
    if (filtered.length > 0 && typeof refCb === 'function') {
      refCb(filtered)
    }
  }

  function focusActiveInput(): void {
    if (field.disabled()) {
      return
    }
    const target =
      inputEls.find((el) => el && el.tabIndex === 0) ??
      inputEls.find((el) => el && el.value === '') ??
      inputEls.at(-1)
    target?.focus()
  }

  onSettled(() => {
    updateInputsRef()
    field.setControlRef(inputEls[0] ?? undefined)
    let autoFocusTimeoutId: ReturnType<typeof setTimeout> | undefined
    if (props.autoFocus) {
      autoFocusTimeoutId = setTimeout(() => {
        focusActiveInput()
      }, props.autoFocusDelay ?? 0)
    }
    return () => {
      if (autoFocusTimeoutId !== undefined) {
        clearTimeout(autoFocusTimeoutId)
      }
      inputEls.length = 0
    }
  })

  createEffect(
    length,
    (len) => {
      inputEls.length = len
      updateInputsRef()
    },
    { defer: true },
  )

  const separatorPositions = createMemo<ReadonlySet<number> | null>(() => {
    const size = props.groupSize
    const len = length()
    const positions = new Set<number>()
    if (typeof size === 'number' && Number.isInteger(size) && size > 0) {
      for (let pos = size; pos < len; pos += size) {
        positions.add(pos)
      }
    } else if (Array.isArray(size)) {
      let pos = 0
      for (const groupSize of size) {
        pos += groupSize
        positions.add(pos)
      }
    }
    for (const pos of positions) {
      if (!(pos > 0) || !(pos < len)) {
        positions.delete(pos)
      }
    }
    return positions.size > 0 ? positions : null
  })

  function hasSeparator(index: number): boolean {
    return separatorPositions()?.has(index + 1) ?? false
  }

  return (
    <UiOTPField.Root
      id={field.id()}
      name={field.name()}
      form={props.form}
      length={length()}
      value={controlledValue()}
      defaultValue={props.defaultValue}
      mask={props.mask}
      autoComplete={props.otp ? 'one-time-code' : 'off'}
      inputMode={props.inputMode}
      validationType={mapValidationType(props.validationType)}
      normalizeValue={props.normalizeValue}
      autoSubmit={props.autoSubmit}
      disabled={field.disabled()}
      readOnly={field.readOnly()}
      required={field.required()}
      onValueChange={(nextValue) => {
        if (props.value === undefined) {
          if (field.bound()) {
            field.setFormValue(nextValue)
          } else {
            setUncontrolledValue(nextValue)
          }
        }
        props.onValueChange?.(nextValue)
        field.emit('input')
        field.emit('change')
      }}
      onValueComplete={(completedValue) => {
        props.onComplete?.(completedValue)
      }}
      onValueInvalid={(rawValue, details) => {
        if (details.patternMismatch) {
          props.onValueInvalid?.({ value: rawValue, reason: 'patternMismatch' })
        }
        if (details.tooLong) {
          props.onValueInvalid?.({ value: rawValue, reason: 'tooLong' })
        }
      }}
      render={(uiRootProps) => (
        <div
          data-slot="pin-input"
          {...uiRootProps}
          {...rootSlot}
          {...rest}
          id={`${field.id()}-root`}
          {...field.ariaAttrs()}
          ref={(el) => {
            rootEl = el
            if (typeof uiRootProps.ref === 'function') {
              uiRootProps.ref(el)
            }
            const userRef = untrack(() => props.ref)
            if (typeof userRef === 'function') {
              userRef(el)
            }
          }}
          onFocusIn={(event) => {
            if (
              callHandler(event, props.onFocusIn).defaultPrevented ||
              (event.relatedTarget && event.currentTarget.contains(event.relatedTarget as Node))
            ) {
              return
            }
            if (!callHandler(event, props.onFocus).defaultPrevented) {
              field.emit('focus', event)
            }
          }}
          onFocusOut={(event) => {
            if (
              callHandler(event, props.onFocusOut).defaultPrevented ||
              (event.relatedTarget && event.currentTarget.contains(event.relatedTarget as Node))
            ) {
              return
            }
            if (!callHandler(event, props.onBlur).defaultPrevented) {
              field.emit('blur', event)
            }
          }}
          onMouseDown={(event) => {
            if (
              event.button === 0 &&
              (event.target === event.currentTarget ||
                (event.target as HTMLElement)?.closest('[data-slot="pin-input-separator"]'))
            ) {
              event.preventDefault()
              focusActiveInput()
            }
          }}
          onClick={(event) => {
            if (
              event.target === event.currentTarget ||
              (event.target as HTMLElement)?.closest('[data-slot="pin-input-separator"]')
            ) {
              focusActiveInput()
            }
          }}
        >
          <Repeat count={length()}>
            {(idx) => {
              const itemSlot = slotWith('input', {
                data: { invalid: isInvalid },
              })

              return (
                <>
                  <UiOTPField.Input
                    data-slot="pin-input-input"
                    {...itemSlot}
                    placeholder={props.placeholder}
                    aria-label={messages().input({ index: idx + 1, length: length() })}
                    aria-invalid={field.ariaAttrs()['aria-invalid']}
                    aria-describedby={field.ariaAttrs()['aria-describedby']}
                    ref={(el) => {
                      inputEls[idx] = el
                    }}
                  />

                  <Show when={hasSeparator(idx)}>
                    {(_shown) => {
                      const separator = createLazyMemo(() => props.separator)
                      return (
                        <span
                          data-slot="pin-input-separator"
                          role="presentation"
                          aria-hidden="true"
                          {...separatorSlot}
                        >
                          <Show
                            when={typeof separator() === 'function' && separator()}
                            fallback={(separator() as JSX.Element) ?? '-'}
                            keyed
                          >
                            {(Separator) => <Separator index={idx} />}
                          </Show>
                        </span>
                      )
                    }}
                  </Show>
                </>
              )
            }}
          </Repeat>
        </div>
      )}
    />
  )
}
