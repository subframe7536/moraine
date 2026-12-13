import type { JSX } from '@solidjs/web'
import { isServer } from '@solidjs/web'
import { OTPField as UiOTPField } from '@subf/ui/otp-field'
import type { Ref } from 'solid-js'
import {
  createEffect,
  createMemo,
  createSignal,
  Repeat,
  onSettled,
  Show,
  untrack,
  omit,
} from 'solid-js'

import { useRecipe } from '../../provider'
import { useLocale, useMessages } from '../../provider/locale/locale-context'
import { createLazyMemo } from '../../shared/create-lazy-memo'
import { HiddenInput } from '../../shared/hidden-input'
import { createKeyDownHandler } from '../../shared/keyboard'
import type { KeyEvent } from '../../shared/keyboard'
import {
  CONTROLLABLE_VALUE_OMIT_KEYS,
  FOCUS_EVENT_OMIT_KEYS,
  FORM_CONTROL_OMIT_KEYS,
  ROOT_STYLE_OMIT_KEYS,
  VARIANT_SIZE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { callHandler, createId, isAndroidUserAgent } from '../../shared/utils'
import { useFieldContext, useFormField } from '../field/field-context'
import { useFormReset } from '../shared/form/use-form-reset'
import { useHiddenInputValidation } from '../shared/form/use-hidden-input-validation'

import { createPinInput } from './create-pin-input'
import {
  VALIDATION_CONFIG,
  createEmptyChars,
  filterInputText,
  filterTypedChars,
  spliceChars,
} from './pin-input-value'
import { defaultPinInputMessages } from './pin-input.messages'
import { pinInputRecipe } from './pin-input.recipe'
import type { PinInputProps } from './pin-input.types'
function hasBoundaryModifier(event: KeyEvent<HTMLInputElement>): boolean {
  return (event.ctrlKey || event.metaKey) && !event.altKey
}

/**
 * Row of single-character inputs for verification codes, OTPs, and numeric PINs. `validationType`
 * restricts the accepted characters, and `onComplete` fires once every slot is filled. The value is
 * uncontrolled with `defaultValue` or controlled through `value` and `onValueChange`, which
 * receives the joined string. Wrap it in `Field` for a label and validation message.
 *
 * @example
 * ```tsx
 * import { Field, PinInput } from 'moraine'

 *
 * <Field label="Verification code">
 *   <PinInput
 *     length={6}
 *     validationType="number"
 *     otp
 *     onComplete={(code) => console.log(code)}
 *   />
 * </Field>
 * ```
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
  const validationType = () => props.validationType ?? 'text'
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
  const providerLocale = useLocale()

  const inputEls: Array<HTMLInputElement | null> = []
  let rootEl: HTMLDivElement | undefined
  let hiddenInputEl: HTMLInputElement | undefined

  const getOwningForm = () =>
    hiddenInputEl?.form ?? inputEls[0]?.form ?? rootEl?.closest('form') ?? null

  function completeValue(joined: string): void {
    props.onComplete?.(joined)
    if (props.autoSubmit) {
      const formElement = getOwningForm()
      if (formElement && typeof formElement.requestSubmit === 'function') {
        // The deferred completion drain can run before the inputs' `value`
        // bindings apply; requestSubmit validates synchronously, so write them first.
        if (hiddenInputEl) {
          hiddenInputEl.value = joined
        }
        const slotChars = state.chars()
        for (let i = 0; i < inputEls.length; i++) {
          const el = inputEls[i]
          if (el) {
            el.value = slotChars[i] ?? ''
          }
        }
        formElement.requestSubmit()
      }
    }
  }

  const { nativeInvalid, resetNativeInvalid, onInvalid } = useHiddenInputValidation({
    focusTarget: () => inputEls[state.getTargetIndex()] ?? inputEls[0],
  })

  const state = createPinInput({
    length,
    validationType,
    normalizeValue: () => props.normalizeValue,
    value: () => props.value,
    defaultValue: untrack(() => props.defaultValue),
    fieldValue: field.value,
    setFormFieldValue: field.setFormValue,
    disabled: field.disabled,
    readOnly: field.readOnly,
    onValueChange: () => props.onValueChange,
    completeValue,
    resetNativeInvalid,
    emitChange: () => field.emit('change'),
    emitInput: () => field.emit('input'),
    inputEls,
  })

  const {
    chars,
    joinedValue,
    filled,
    complete,
    focusedIndex,
    setFocusedIndex,
    focused,
    focusInput,
    getTargetIndex,
    getValidTargetIndex,
    queueAction,
    setChars,
    resetChars,
  } = state

  createEffect(getTargetIndex, (index) => {
    field.setControlRef(inputEls[index] ?? undefined)
  })

  const fieldDataState = {
    disabled: field.disabled,
    invalid: () => !field.disabled() && (field.invalid() || nativeInvalid()),
    readonly: field.readOnly,
    required: field.required,
  }

  const {
    slots: { root: rootSlot, separator: separatorSlot },
    slotWith,
  } = useRecipe(pinInputRecipe, props, {
    data: {
      root: {
        ...fieldDataState,
        complete,
        filled,
        focused,
      },
    },
    context: () => ({ variants: { size: themeField?.size } }),
  })

  function updateInputsRef(): void {
    if (!props.inputsRef) {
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
    if (filtered.length > 0 && typeof props.inputsRef === 'function') {
      props.inputsRef(filtered)
    }
  }

  onSettled(() => {
    updateInputsRef()
    return () => {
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

  createEffect(
    chars,
    (currentChars) => {
      const focused = untrack(focusedIndex)
      if (focused !== null) {
        const firstEmpty = currentChars.indexOf('')
        const isSelectable =
          focused < currentChars.length && (currentChars[focused] !== '' || focused === firstEmpty)
        if (!isSelectable) {
          focusInput(untrack(getTargetIndex))
        }
      }
    },
    { defer: true },
  )

  /**
   * Commits raw input text (`onInput` and IME `compositionend`) into the slot at `idx`,
   * distributing consecutive valid characters across following slots.
   */
  function handleSlotInput(element: HTMLInputElement, idx: number): void {
    if (field.disabled() || field.readOnly()) {
      element.value = chars()[idx] ?? ''
      return
    }

    const raw = element.value
    const currentSlotChar = chars()[idx] ?? ''

    // Find newly typed characters
    let typed = raw
    if (raw.length > 1) {
      if (raw.startsWith(currentSlotChar)) {
        typed = raw.slice(currentSlotChar.length)
      } else if (raw.endsWith(currentSlotChar)) {
        typed = raw.slice(0, raw.length - currentSlotChar.length)
      }
    }

    const [validChars, rejected] = filterTypedChars(typed, validationType(), props.normalizeValue)
    if (rejected !== '') {
      props.onValueInvalid?.({ value: rejected, reason: 'patternMismatch' })
    }

    if (validChars.length === 0) {
      if (raw === '') {
        const next = [...chars()]
        next[idx] = ''
        element.value = props.value === undefined ? '' : currentSlotChar
        setChars(next)
      } else {
        // Restore the rejected character and keep the slot selected, matching focus behavior.
        element.value = currentSlotChar
        element.select()
      }
      return
    }

    // Multiple valid characters (autofill or IME text) distribute across slots,
    // replacing the characters that occupied them.
    if (validChars.length > 1) {
      const next = spliceChars(chars(), idx, validChars, length())
      const nextJoined = next.join('')
      element.value = props.value === undefined ? (next[idx] ?? '') : currentSlotChar
      setChars(next)
      queueAction(nextJoined, Math.min(idx + validChars.length, length() - 1))
      return
    }

    const next = [...chars()]
    next[idx] = validChars[0] ?? ''
    const nextJoined = next.join('')
    element.value = props.value === undefined ? (next[idx] ?? '') : currentSlotChar
    setChars(next)

    if (idx < length() - 1) {
      queueAction(nextJoined, idx + 1)
    } else {
      element.select()
    }
  }

  // Separators sit after the last input of every group except the final one.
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

  onSettled(() => {
    let autoFocusTimeoutId: ReturnType<typeof setTimeout> | undefined
    if (props.autoFocus) {
      autoFocusTimeoutId = setTimeout(() => {
        if (!field.disabled()) {
          focusInput(getTargetIndex())
        }
      }, props.autoFocusDelay ?? 0)
    }
    return () => {
      if (autoFocusTimeoutId !== undefined) {
        clearTimeout(autoFocusTimeoutId)
      }
    }
  })

  useFormReset(getOwningForm, resetChars)

  const validationConfig = () => VALIDATION_CONFIG[validationType()]
  const inputMode = () => props.inputMode ?? validationConfig()?.inputMode ?? 'text'

  /** The single tabbable slot: the focused one, or the first editable target otherwise. */
  function tabbableIndex(): number {
    const index = focusedIndex()
    return index !== null ? Math.min(index, length() - 1) : getTargetIndex()
  }

  // While an IME composition is active, intermediate text is exposed through `input`
  // as an accumulating string; committing per event would fill too many slots.
  const [composing, setComposing] = createSignal(false)

  // Sync slot input DOM values on the client without a JSX `value` binding, which
  // Solid 2 re-applies on any spread/attribute update and would overwrite IME drafts.
  createEffect(
    () => [chars(), composing()] as const,
    ([currentChars, isComposing]) => {
      if (isComposing) {
        return
      }
      for (let i = 0; i < inputEls.length; i++) {
        const el = inputEls[i]
        const nextVal = currentChars[i] ?? ''
        if (el && el.value !== nextVal) {
          el.value = nextVal
        }
      }
    },
  )

  const moveToStart = (event: KeyEvent<HTMLInputElement>) => {
    event.stopPropagation()
    focusInput(0)
  }

  const moveToEnd = (event: KeyEvent<HTMLInputElement>) => {
    event.stopPropagation()
    focusInput(getTargetIndex())
  }

  const onSlotKeyDown = createKeyDownHandler<HTMLInputElement, [number]>({
    disabled: () => field.disabled(),
    composing: () => composing(),
    direction: () => providerLocale.dir(),
    orientation: 'horizontal',
    keys: {
      previous: (event, idx) => {
        event.stopPropagation()
        focusInput(hasBoundaryModifier(event) ? 0 : Math.max(0, idx - 1))
      },
      next: (event, idx) => {
        event.stopPropagation()
        const end = getTargetIndex()
        focusInput(hasBoundaryModifier(event) ? end : Math.min(end, idx + 1))
      },
      Home: moveToStart,
      ArrowUp: moveToStart,
      End: moveToEnd,
      ArrowDown: moveToEnd,
      Backspace: {
        when: () => !field.readOnly(),
        handle: (event, idx) => {
          event.stopPropagation()
          if (hasBoundaryModifier(event)) {
            const next = createEmptyChars(length())
            setChars(next)
            queueAction('', 0)
            return
          }

          if (chars()[idx] !== '') {
            const next = [...chars()]
            next[idx] = ''
            setChars(next)
          } else {
            const prevIdx = Math.max(0, idx - 1)
            const next = [...chars()]
            next[prevIdx] = ''
            const nextJoined = next.join('')
            setChars(next)
            queueAction(nextJoined, prevIdx)
          }
        },
      },
      Delete: {
        when: () => !field.readOnly(),
        handle: (event, idx) => {
          event.stopPropagation()
          const next = [...chars()]
          next[idx] = ''
          setChars(next)
        },
      },
    },
  })

  const uiValidationType = () => {
    const type = validationType()
    if (type === 'number') {
      return 'numeric' as const
    }
    if (type === 'alphanumeric') {
      return 'alphanumeric' as const
    }
    return 'none' as const
  }

  return (
    <UiOTPField.Root
      id={field.id()}
      length={length()}
      value={joinedValue()}
      mask={props.mask}
      autoComplete={props.otp ? 'one-time-code' : 'off'}
      inputMode={inputMode()}
      validationType={uiValidationType()}
      disabled={field.disabled()}
      readOnly={field.readOnly()}
      render={(uiRootProps) => {
        const uiRootRest = omit(
          uiRootProps,
          'children',
          'class',
          'style',
          'ref',
          'aria-describedby',
          'aria-labelledby',
          'data-complete',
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
          <div
            role="group"
            data-slot="pin-input"
            {...rootSlot}
            {...uiRootRest}
            {...rest}
            id={`${field.id()}-root`}
            {...field.ariaAttrs()}
            ref={[
              uiRootProps.ref as Ref<HTMLDivElement>,
              (element) => {
                rootEl = element
              },
              props.ref,
            ]}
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
                focusInput(getTargetIndex())
              }
            }}
            onClick={(event) => {
              if (
                event.target === event.currentTarget ||
                (event.target as HTMLElement)?.closest('[data-slot="pin-input-separator"]')
              ) {
                focusInput(getTargetIndex())
              }
            }}
          >
            <Show when={field.name()}>
              <HiddenInput
                type="text"
                name={field.name()}
                form={props.form}
                value={joinedValue()}
                autocomplete={props.otp ? 'one-time-code' : 'off'}
                inputmode={inputMode()}
                minlength={length()}
                maxlength={length()}
                pattern={validationConfig()?.getRootPattern(length())}
                disabled={field.disabled()}
                readonly={field.readOnly()}
                required={field.required()}
                tabindex={-1}
                aria-hidden="true"
                onInvalid={onInvalid}
                ref={(element) => {
                  hiddenInputEl = element
                }}
                onFocus={() => {
                  if (!field.disabled()) {
                    focusInput(getTargetIndex())
                  }
                }}
                onInput={(event) => {
                  if (field.disabled() || field.readOnly() || event.defaultPrevented) {
                    event.currentTarget.value = joinedValue()
                    return
                  }

                  const raw = event.currentTarget.value
                  const [validChars, rejected] = filterInputText(
                    raw,
                    validationType(),
                    props.normalizeValue,
                  )
                  if (rejected !== '') {
                    props.onValueInvalid?.({ value: rejected, reason: 'patternMismatch' })
                  }

                  const next = spliceChars(createEmptyChars(length()), 0, validChars, length())
                  const nextJoined = next.join('')
                  setChars(next)
                  event.currentTarget.value = props.value === undefined ? nextJoined : joinedValue()
                  if (nextJoined !== '') {
                    queueAction(nextJoined, Math.min(validChars.length, length()) - 1)
                  }
                }}
              />
            </Show>

            <Repeat count={length()}>
              {(idx) => {
                const itemSlot = slotWith('input', {
                  data: {
                    ...fieldDataState,
                    complete,
                    focused: () => focusedIndex() === idx && !field.disabled(),
                    filled: () => chars()[idx] !== '',
                  },
                })

                return (
                  <>
                    <UiOTPField.Input
                      render={(uiInputProps) => {
                        const uiInputRest = omit(
                          uiInputProps,
                          'children',
                          'class',
                          'style',
                          'ref',
                          'id',
                          'type',
                          'inputmode',
                          'pattern',
                          'autocomplete',
                          'autocorrect',
                          'autocapitalize',
                          'spellcheck',
                          'enterkeyhint',
                          'maxlength',
                          'tabindex',
                          'form',
                          'placeholder',
                          'disabled',
                          'readonly',
                          'required',
                          'value',
                          'aria-label',
                          'aria-invalid',
                          'aria-describedby',
                          'data-complete',
                          'data-disabled',
                          'data-readonly',
                          'data-required',
                          'data-valid',
                          'data-invalid',
                          'data-touched',
                          'data-dirty',
                          'data-filled',
                          'data-focused',
                          'onFocus',
                          'onBlur',
                          'onMouseDown',
                          'onClick',
                          'onKeyDown',
                          'onInput',
                          'onCompositionStart',
                          'onCompositionEnd',
                          'onPaste',
                        )
                        return (
                          <input
                            data-slot="pin-input-input"
                            {...itemSlot}
                            {...uiInputRest}
                            id={idx === 0 ? field.id() : `${field.id()}-${idx}`}
                            ref={(element) => {
                              inputEls[idx] = element
                            }}
                            type={props.mask ? 'password' : 'text'}
                            inputmode={inputMode()}
                            pattern={validationConfig()?.slotPattern}
                            autocomplete={idx === 0 && props.otp ? 'one-time-code' : 'off'}
                            autocorrect="off"
                            autocapitalize="off"
                            spellcheck="false"
                            enterkeyhint={idx === length() - 1 ? 'done' : 'next'}
                            maxlength={idx === 0 ? length() : undefined}
                            tabindex={idx === tabbableIndex() ? 0 : -1}
                            form={props.form}
                            placeholder={focusedIndex() === idx ? '' : (props.placeholder ?? '')}
                            disabled={field.disabled()}
                            readonly={field.readOnly()}
                            required={field.required()}
                            {...(isServer ? { value: chars()[idx] ?? '' } : {})}
                            aria-label={messages().input({ index: idx + 1, length: length() })}
                            aria-invalid={
                              field.ariaAttrs()['aria-invalid'] ||
                              (nativeInvalid() ? 'true' : undefined)
                            }
                            aria-describedby={field.ariaAttrs()['aria-describedby']}
                            onFocus={(event) => {
                              if (event.defaultPrevented || field.disabled()) {
                                return
                              }
                              const targetIdx = getValidTargetIndex(idx)
                              if (targetIdx !== idx) {
                                focusInput(targetIdx)
                                return
                              }
                              setFocusedIndex(idx)
                              event.currentTarget.select()
                            }}
                            onBlur={(event) => {
                              if (
                                event.relatedTarget &&
                                rootEl?.contains(event.relatedTarget as Node)
                              ) {
                                return
                              }
                              if (focusedIndex() === idx) {
                                setFocusedIndex(null)
                              }
                            }}
                            onMouseDown={(event) => {
                              if (
                                event.button !== 0 ||
                                event.defaultPrevented ||
                                field.disabled()
                              ) {
                                return
                              }
                              event.preventDefault()
                              focusInput(getValidTargetIndex(idx))
                            }}
                            onClick={(event) => {
                              if (event.defaultPrevented || field.disabled()) {
                                return
                              }
                              focusInput(getValidTargetIndex(idx))
                            }}
                            onKeyDown={(event) => onSlotKeyDown(event, idx)}
                            onInput={(event) => {
                              if (composing()) {
                                return
                              }
                              if (event.defaultPrevented) {
                                event.currentTarget.value = chars()[idx] ?? ''
                                return
                              }
                              handleSlotInput(event.currentTarget, idx)
                            }}
                            onCompositionStart={() => {
                              if (!isAndroidUserAgent()) {
                                setComposing(true)
                              }
                            }}
                            onCompositionEnd={(event) => {
                              if (!composing()) {
                                return
                              }
                              setComposing(false)
                              handleSlotInput(event.currentTarget, idx)
                            }}
                            onPaste={(event) => {
                              if (event.defaultPrevented || field.disabled() || field.readOnly()) {
                                return
                              }

                              let pastedText: string
                              try {
                                pastedText = event.clipboardData?.getData('text/plain') ?? ''
                              } catch {
                                return
                              }
                              event.preventDefault()

                              const [validChars, rejected] = filterInputText(
                                pastedText,
                                validationType(),
                                props.normalizeValue,
                              )
                              if (rejected !== '') {
                                props.onValueInvalid?.({
                                  value: rejected,
                                  reason: 'patternMismatch',
                                })
                              }
                              if (validChars.length > length()) {
                                props.onValueInvalid?.({
                                  value: validChars.slice(length()).join(''),
                                  reason: 'tooLong',
                                })
                              }
                              if (validChars.length === 0) {
                                return
                              }

                              const next = spliceChars(chars(), idx, validChars, length())
                              const nextJoined = next.join('')
                              setChars(next, !next.includes(''))
                              queueAction(
                                nextJoined,
                                Math.min(idx + validChars.length, length() - 1),
                              )
                            }}
                          />
                        )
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
        )
      }}
    />
  )
}
