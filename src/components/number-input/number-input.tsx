import type { JSX } from '@solidjs/web'
import { NumberField as UiNumberField } from 'brace-ui/number-field'
import { createMemo, onCleanup, onSettled, omit, Show, untrack } from 'solid-js'

import { useRecipe } from '../../provider'
import { useLocale, useMessages } from '../../provider/locale/locale-context'
import {
  CONTROLLABLE_VALUE_OMIT_KEYS,
  FOCUS_EVENT_OMIT_KEYS,
  FORM_CONTROL_OMIT_KEYS,
  ROOT_STYLE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { callHandler, createId, mergeDefinedProps } from '../../shared/utils'
import { useFieldContext, useFormField } from '../field/field-context'
import { Icon } from '../icon'

import { defaultNumberInputMessages } from './number-input.messages'
import { numberInputRecipe } from './number-input.recipe'
import type { NumberInputProps, NumberInputT } from './number-input.types'

function mapStepEmitter(reason: string): NumberInputT.StepDetails['emitter'] | undefined {
  if (reason === 'increment-press' || reason === 'decrement-press') {
    return 'button'
  }
  if (reason === 'keyboard') {
    return 'keyboard'
  }
  if (reason === 'wheel') {
    return 'wheel'
  }
  return undefined
}

/**
 * Numeric input with increment and decrement buttons, locale formatting, and keyboard or wheel
 * stepping built on `brace-ui/number-field`.
 */
export function NumberInput(props: NumberInputProps): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    ...CONTROLLABLE_VALUE_OMIT_KEYS,
    ...FORM_CONTROL_OMIT_KEYS,
    ...FOCUS_EVENT_OMIT_KEYS,
    'id',
    'form',
    'min',
    'max',
    'step',
    'largeStep',
    'locale',
    'formatOptions',
    'stepSnapping',
    'placeholder',
    'increment',
    'incrementIcon',
    'incrementDisabled',
    'decrement',
    'decrementIcon',
    'decrementDisabled',
    'autoFocus',
    'autoFocusDelay',
    'wheel',
    'inputRef',
    'onStep',
    'repeat',
    'translations',
    'size',
    'variant',
    'textAlign',
    'orientation',
    'ref',
    'aria-label',
  )

  const themeField = useFieldContext()
  const { locale: providerLocale } = useLocale()
  const messages = useMessages('numberInput', defaultNumberInputMessages, () => props.translations)

  const merged = mergeDefinedProps(
    {
      step: 1,
      stepSnapping: true,
      increment: true,
      decrement: true,
      incrementDisabled: false,
      decrementDisabled: false,
      autoFocus: false,
      autoFocusDelay: 0,
      wheel: false,
      repeat: true,
    },
    props,
  )

  const generatedId = createId(() => merged.id, 'number-input')
  const field = useFormField(merged, {
    get defaultId() {
      return generatedId()
    },
  })

  const {
    slots: {
      root: rootSlot,
      input: inputSlot,
      increment: incrementSlot,
      decrement: decrementSlot,
      controls: controlsSlot,
    },
    variants,
  } = useRecipe(numberInputRecipe, props, {
    data: {
      root: {
        invalid: () => field.invalid(),
      },
      input: {
        invalid: () => field.invalid(),
        autoAlign: (): boolean => props.textAlign === undefined && isVertical(),
      },
    },
    context: () => ({ variants: { size: themeField?.size } }),
  })

  const isVertical = createMemo<boolean>(() => variants.orientation === 'vertical')
  const effectiveLocale = createMemo(() => merged.locale ?? providerLocale())
  const effectiveLargeStep = createMemo(() => merged.largeStep ?? merged.step * 10)
  const effectiveIncrementIcon = createMemo(
    () => merged.incrementIcon ?? (isVertical() ? 'icon-chevron-up' : 'icon-plus'),
  )
  const effectiveDecrementIcon = createMemo(
    () => merged.decrementIcon ?? (isVertical() ? 'icon-chevron-down' : 'icon-minus'),
  )
  const uiRepeat = createMemo(() => {
    if (typeof merged.repeat === 'boolean') {
      return merged.repeat
    }
    return {
      delay: merged.repeat.delay,
      interval: merged.repeat.interval,
    }
  })

  let visibleInputEl: HTMLInputElement | undefined

  let autoFocused = false
  onSettled(() => {
    if (autoFocused || !merged.autoFocus || field.disabled()) {
      return
    }
    autoFocused = true
    const focusNow = (): void => {
      if (!field.disabled()) {
        visibleInputEl?.focus()
      }
    }
    if (merged.autoFocusDelay > 0) {
      const timer = window.setTimeout(focusNow, merged.autoFocusDelay)
      onCleanup(() => window.clearTimeout(timer))
    } else {
      focusNow()
    }
  })

  onSettled(() => {
    if (field.value() === undefined) {
      const initial = merged.value ?? merged.defaultValue ?? null
      field.setFormValue(initial)
    }
  })

  const DecrementButton = (): JSX.Element => (
    <UiNumberField.Decrement
      data-slot="number-input-decrement"
      {...decrementSlot}
      aria-label={messages().decrement}
      disabled={merged.decrementDisabled}
    >
      <Icon name={effectiveDecrementIcon()} />
    </UiNumberField.Decrement>
  )

  const IncrementButton = (): JSX.Element => (
    <UiNumberField.Increment
      data-slot="number-input-increment"
      {...incrementSlot}
      aria-label={messages().increment}
      disabled={merged.incrementDisabled}
    >
      <Icon name={effectiveIncrementIcon()} />
    </UiNumberField.Increment>
  )

  const VisibleInput = (): JSX.Element => (
    <UiNumberField.Input
      data-slot="number-input-input"
      {...inputSlot}
      id={field.id()}
      form={merged.form}
      placeholder={merged.placeholder}
      aria-label={props['aria-label']}
      aria-invalid={field.invalid() ? 'true' : undefined}
      {...field.ariaAttrs()}
      ref={(el: HTMLInputElement) => {
        visibleInputEl = el
        field.setControlRef(el)
        const ref = untrack(() => props.inputRef)
        if (typeof ref === 'function') {
          ref(el)
        }
      }}
      onFocus={(event) => {
        callHandler(event, props.onFocus)
        if (!event.defaultPrevented) {
          field.emit('focus', event)
        }
      }}
      onBlur={(event) => {
        callHandler(event, props.onBlur)
        if (!event.defaultPrevented) {
          field.emit('blur', event)
        }
      }}
    />
  )

  return (
    <UiNumberField.Root
      id={field.id()}
      render={(rootProps) => <div {...rootProps} id={`${field.id()}-root`} />}
      value={merged.value}
      defaultValue={merged.defaultValue ?? undefined}
      min={merged.min}
      max={merged.max}
      step={merged.step}
      largeStep={effectiveLargeStep()}
      snapOnStep={merged.stepSnapping}
      allowWheelScrub={merged.wheel}
      format={merged.formatOptions}
      locale={effectiveLocale()}
      repeat={uiRepeat()}
      name={field.name()}
      form={merged.form}
      disabled={field.disabled()}
      readOnly={field.readOnly()}
      required={field.required()}
      onValueChange={(nextValue, details) => {
        const emitter = mapStepEmitter(details.reason)
        if (emitter && nextValue !== null && props.onStep) {
          const type = details.direction === -1 ? 'decrement' : 'increment'
          const wasPrevented = details.event.defaultPrevented
          props.onStep({
            type,
            emitter,
            offset: merged.step,
            value: nextValue,
            event: details.event,
          })
          if (!wasPrevented && details.event.defaultPrevented) {
            details.cancel()
            return
          }
        }
        field.setFormValue(nextValue)
        merged.onValueChange?.(nextValue)
        field.emit('input')
      }}
      onValueCommitted={() => {
        field.emit('change')
      }}
      data-slot="number-input"
      {...rootSlot}
      {...rest}
      ref={(el: HTMLDivElement) => {
        const ref = untrack(() => props.ref)
        if (typeof ref === 'function') {
          ref(el)
        }
      }}
    >
      <Show
        when={isVertical()}
        fallback={
          <>
            <Show when={merged.decrement}>
              <DecrementButton />
            </Show>
            <VisibleInput />
            <Show when={merged.increment}>
              <IncrementButton />
            </Show>
          </>
        }
      >
        <VisibleInput />
        <Show when={merged.increment || merged.decrement}>
          <div data-slot="number-input-controls" {...controlsSlot}>
            <Show when={merged.increment}>
              <IncrementButton />
            </Show>
            <Show when={merged.decrement}>
              <DecrementButton />
            </Show>
          </div>
        </Show>
      </Show>
    </UiNumberField.Root>
  )
}
