import type { JSX } from '@solidjs/web'
import { DirectionProvider } from 'brace-ui/direction-provider'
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
import { useLocale, useMessages } from '../../provider/locale/locale-context'
import { createLazyMemo } from '../../shared/create-lazy-memo'
import { resolveTextDirection } from '../../shared/direction'
import { attachEventListener } from '../../shared/event-listener'
import {
  CONTROLLABLE_VALUE_OMIT_KEYS,
  FOCUS_EVENT_OMIT_KEYS,
  FORM_CONTROL_OMIT_KEYS,
  ROOT_STYLE_OMIT_KEYS,
  VARIANT_SIZE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { callHandler, createId, invokeRef } from '../../shared/utils'
import { useFieldContext, useFormField } from '../field/field-context'
import { useFormReset } from '../shared/form/use-form-reset'
import { useHiddenInputValidation } from '../shared/form/use-hidden-input-validation'

import { splitPinInputText, stripPastedSeparators } from './pin-input-value'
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
  const { dir: providerDir } = useLocale()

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
  })

  createEffect(
    () => props.value,
    (val) => {
      if (val !== undefined) {
        field.setFormValue(val)
      }
    },
  )

  // The slot that should receive focus: the first empty one, or the last when all are filled.
  const targetIndex = () => Math.min(controlledValue().length, length() - 1)
  const [hiddenInput, setHiddenInput] = createSignal<HTMLInputElement>()
  const { nativeInvalid, resetNativeInvalid, onInvalid } = useHiddenInputValidation({
    focusTarget: () => inputEls[untrack(targetIndex)] ?? inputEls[0],
  })
  const isInvalid = () => !field.disabled() && (field.invalid() || nativeInvalid())
  const validationType = () => props.validationType ?? 'text'
  const [focusedSlot, setFocusedSlot] = createSignal<number | null>(null)

  function applyValue(nextValue: string): void {
    resetNativeInvalid()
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
  }

  function reportInvalid(
    rawValue: string,
    details: { patternMismatch?: boolean; tooLong?: boolean },
  ): void {
    const [chars, refused] = splitPinInputText(rawValue, validationType(), props.normalizeValue)
    if (details.patternMismatch && refused !== '') {
      props.onValueInvalid?.({ value: refused, reason: 'patternMismatch' })
    }
    if (details.tooLong && chars.length > length()) {
      props.onValueInvalid?.({ value: chars.slice(length()).join(''), reason: 'tooLong' })
    }
  }

  // A Field or form focuses its control ref, so keep it on the slot that accepts the next character.
  createEffect(targetIndex, (index) => {
    field.setControlRef(inputEls[index] ?? inputEls[0] ?? undefined)
  })

  // brace renders the hidden input as the root's next sibling without forwarding handlers.
  createEffect(hiddenInput, (input) => {
    if (!input) {
      return
    }
    const removeInvalid = attachEventListener(input, 'invalid', (event) => {
      callHandler(event, onInvalid)
    })
    // brace moves focus from the hidden input to the first slot; continue to the editable one.
    const removeFocus = attachEventListener(input, 'focus', () => {
      if (!field.disabled()) {
        inputEls[untrack(targetIndex)]?.focus()
      }
    })
    return () => {
      removeInvalid()
      removeFocus()
    }
  })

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
    if (filtered.length > 0) {
      invokeRef(refCb, filtered)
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

  function findHiddenInput(): HTMLInputElement | undefined {
    const sibling = rootEl?.nextElementSibling
    return sibling instanceof HTMLInputElement && sibling.getAttribute('aria-hidden') === 'true'
      ? sibling
      : undefined
  }

  onSettled(() => {
    updateInputsRef()
    field.setControlRef(inputEls[untrack(targetIndex)] ?? inputEls[0] ?? undefined)
    setHiddenInput(findHiddenInput())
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
      setHiddenInput(findHiddenInput())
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

  // OTPField reads the direction when an arrow key is pressed, so resolving it from the DOM here
  // follows `<html dir>` and `dir` ancestors without a brace `DirectionProvider` above.
  const direction = () =>
    resolveTextDirection(
      typeof props.dir === 'string' ? props.dir : undefined,
      providerDir(),
      rootEl,
    )

  return (
    <DirectionProvider direction={direction()}>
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
        onValueChange={applyValue}
        onValueComplete={(completedValue) => {
          props.onComplete?.(completedValue)
        }}
        onValueInvalid={reportInvalid}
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
              invokeRef(uiRootProps.ref, el)
              invokeRef(
                untrack(() => props.ref),
                el,
              )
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
                      placeholder={focusedSlot() === idx ? '' : props.placeholder}
                      aria-label={messages().input({ index: idx + 1, length: length() })}
                      aria-invalid={isInvalid() ? 'true' : undefined}
                      aria-describedby={field.ariaAttrs()['aria-describedby']}
                      ref={(el) => {
                        inputEls[idx] = el
                      }}
                      onFocus={() => setFocusedSlot(idx)}
                      onBlur={() => {
                        if (untrack(focusedSlot) === idx) {
                          setFocusedSlot(null)
                        }
                      }}
                      onMouseDown={(event) => {
                        // Only the primary button moves focus between slots.
                        if (event.button !== 0) {
                          event.preventDefault()
                        }
                      }}
                      onKeyDown={(event) => {
                        // Backspace in a filled slot clears it and keeps focus there; in an empty
                        // slot brace clears the previous slot and moves to it.
                        if (
                          event.key !== 'Backspace' ||
                          event.ctrlKey ||
                          event.metaKey ||
                          event.altKey ||
                          event.isComposing ||
                          field.disabled() ||
                          field.readOnly()
                        ) {
                          return
                        }
                        const current = controlledValue()
                        if ((current[idx] ?? '') === '') {
                          return
                        }
                        event.preventDefault()
                        event.stopPropagation()
                        applyValue(`${current.slice(0, idx)}${current.slice(idx + 1)}`)
                      }}
                      onPaste={(event) => {
                        // brace fills the slots from pasted text but keeps separators, so the paste
                        // is replayed without them.
                        let text: string
                        try {
                          text = event.clipboardData?.getData('text/plain') ?? ''
                        } catch {
                          return
                        }
                        const stripped = stripPastedSeparators(text)
                        if (stripped === text) {
                          return
                        }
                        event.preventDefault()
                        event.stopPropagation()
                        const replay = new Event('paste', { bubbles: true, cancelable: true })
                        Object.defineProperty(replay, 'clipboardData', {
                          value: { getData: () => stripped },
                        })
                        event.currentTarget.dispatchEvent(replay)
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
    </DirectionProvider>
  )
}
