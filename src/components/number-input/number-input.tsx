import type { JSX } from '@solidjs/web'
import { NumberField as UiNumberField } from 'brace-ui/number-field'
import { createEffect, createMemo, createSignal, onSettled, omit, Show, untrack } from 'solid-js'

import { useRecipe } from '../../provider'
import { useLocale, useMessages } from '../../provider/locale/locale-context'
import { attachEventListener } from '../../shared/event-listener'
import { isComposingKeyboardEvent } from '../../shared/keyboard'
import {
  CONTROLLABLE_VALUE_OMIT_KEYS,
  FOCUS_EVENT_OMIT_KEYS,
  FORM_CONTROL_OMIT_KEYS,
  ROOT_STYLE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { callHandler, clamp, createId, invokeRef, mergeDefinedProps } from '../../shared/utils'
import { useFieldContext, useFormField } from '../field/field-context'
import { Icon } from '../icon'

import { createTouchRepeatController } from './number-input-touch-repeat'
import type { TouchRepeatConfig } from './number-input-touch-repeat'
import { defaultNumberInputMessages } from './number-input.messages'
import { numberInputRecipe } from './number-input.recipe'
import type { NumberInputProps, NumberInputT } from './number-input.types'

/** Without `formatOptions`, the value is shown in full: no grouping and no fraction rounding. */
const DEFAULT_FORMAT_OPTIONS: Intl.NumberFormatOptions = {
  useGrouping: false,
  maximumFractionDigits: 20,
}

function isIOSPlatform(): boolean {
  if (typeof navigator === 'undefined') {
    return false
  }
  return (
    /iP(?:hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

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
    'aria-describedby',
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

  const initialDefaultValue = untrack(() => merged.defaultValue ?? undefined)
  const initialFieldValue = untrack(() =>
    merged.value !== undefined ? merged.value : merged.defaultValue,
  )

  const generatedId = createId(() => merged.id, 'number-input')
  const field = useFormField(merged, {
    get defaultId() {
      return generatedId()
    },
    initialValue: initialFieldValue ?? undefined,
  })

  const boundFieldValue = createMemo<number | null | undefined>(() => {
    if (merged.value !== undefined) {
      return merged.value
    }
    if (!field.bound()) {
      return undefined
    }
    const formValue = field.value()
    if (typeof formValue === 'number' && Number.isFinite(formValue)) {
      return formValue
    }
    if (typeof formValue === 'string' && formValue.trim() !== '') {
      const parsed = Number(formValue)
      if (Number.isFinite(parsed)) {
        return parsed
      }
    }
    return null
  })

  // Explicit controlled props remain authoritative for Field/Formisch integrations.
  createEffect(
    () => [merged.value, merged.min, merged.max, field.value()] as const,
    ([value, min, max, formValue]) => {
      if (value === undefined) {
        return
      }
      if (value === null) {
        if (formValue !== undefined) {
          field.setFormValue(undefined)
        }
        return
      }
      const boundedValue = clamp(
        value,
        min ?? Number.MIN_SAFE_INTEGER,
        max ?? Number.MAX_SAFE_INTEGER,
      )
      if (!Object.is(formValue, boundedValue)) {
        field.setFormValue(boundedValue)
      }
    },
  )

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

  let visibleInputEl: HTMLInputElement | undefined
  let rootEl: HTMLDivElement | undefined
  let pendingPageStepEvent: KeyboardEvent | undefined
  let restoreFocusOnOrientationChange = false

  const isVertical = createMemo<boolean>((prev) => {
    const next = variants.orientation === 'vertical'
    if (prev !== undefined && prev !== next && visibleInputEl) {
      if (visibleInputEl.ownerDocument.activeElement === visibleInputEl) {
        restoreFocusOnOrientationChange = true
      }
    }
    return next
  })

  createEffect(isVertical, () => {
    if (restoreFocusOnOrientationChange) {
      restoreFocusOnOrientationChange = false
      visibleInputEl?.focus({ preventScroll: true })
    }
  })

  const effectiveLocale = createMemo(() => merged.locale ?? providerLocale())
  const effectiveLargeStep = createMemo(() => merged.largeStep ?? merged.step * 10)
  const effectiveIncrementIcon = createMemo(
    () => merged.incrementIcon ?? (isVertical() ? 'icon-chevron-up' : 'icon-plus'),
  )
  const effectiveDecrementIcon = createMemo(
    () => merged.decrementIcon ?? (isVertical() ? 'icon-chevron-down' : 'icon-minus'),
  )
  const normalizedRepeat = createMemo<TouchRepeatConfig | false>(() => {
    if (merged.repeat === false) {
      return false
    }
    const cfg =
      typeof merged.repeat === 'object' && merged.repeat !== null ? merged.repeat : undefined
    const delay =
      typeof cfg?.delay === 'number' && Number.isFinite(cfg.delay) ? Math.max(0, cfg.delay) : 500
    const interval =
      typeof cfg?.interval === 'number' && Number.isFinite(cfg.interval)
        ? Math.max(16, cfg.interval)
        : 80
    const throttle =
      typeof cfg?.throttle === 'number' && Number.isFinite(cfg.throttle)
        ? Math.max(0, cfg.throttle)
        : 0
    return {
      delay,
      interval,
      throttle,
      pointerTypes: cfg?.pointerTypes ?? 'all',
    }
  })

  // Brace handles mouse repeat natively; touch/pen holds are owned by touchRepeat so
  // pre-delay cancellations never step early and short taps keep the real click path.
  const uiRepeat = createMemo(() => {
    const cfg = normalizedRepeat()
    if (!cfg) {
      return false
    }
    if (cfg.pointerTypes !== 'all' && cfg.pointerTypes !== 'mouse') {
      return false
    }
    return {
      delay: cfg.delay,
      interval: cfg.interval,
      throttle: cfg.throttle,
      pointerTypes: 'mouse' as const,
    }
  })

  const touchRepeat = createTouchRepeatController({
    repeat: normalizedRepeat,
    isDisabled: (kind) =>
      field.disabled() ||
      field.readOnly() ||
      (kind === 'increment' ? merged.incrementDisabled : merged.decrementDisabled),
  })

  // brace renders the submitted hidden input after the root without forwarding handlers. Handle
  // its native `invalid` event like the other form controls: suppress the browser bubble and move
  // focus to the visible input.
  const [hiddenInput, setHiddenInput] = createSignal<HTMLInputElement>()
  createEffect(hiddenInput, (input) =>
    attachEventListener(input, 'invalid', (event) => {
      event.preventDefault()
      visibleInputEl?.focus()
    }),
  )

  let autoFocused = false
  onSettled(() => {
    const sibling = rootEl?.nextElementSibling
    if (sibling instanceof HTMLInputElement && sibling.getAttribute('aria-hidden') === 'true') {
      setHiddenInput(sibling)
    }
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
      return () => window.clearTimeout(timer)
    }
    focusNow()
    return undefined
  })

  // A completed click on a step button moves focus to the input; holds keep focus where it was.
  const focusInputAfterClick = (event: MouseEvent): void => {
    if (event.defaultPrevented || field.disabled()) {
      return
    }
    visibleInputEl?.focus({ preventScroll: true })
  }

  const DecrementButton = (): JSX.Element => (
    <UiNumberField.Decrement
      data-slot="number-input-decrement"
      {...decrementSlot}
      aria-label={messages().decrement}
      disabled={merged.decrementDisabled}
      render={(uiProps) => {
        const uiRest = omit(
          uiProps,
          'onPointerDown',
          'onPointerMove',
          'onPointerCancel',
          'onPointerLeave',
          'onContextMenu',
          'onKeyDown',
          'onClick',
        )
        return (
          <button
            {...uiRest}
            onPointerDown={(event) => {
              touchRepeat.handlePointerDown('decrement', event, uiProps.onClick)
              callHandler(event, uiProps.onPointerDown)
            }}
            onPointerMove={(event) => {
              touchRepeat.handlePointerMove('decrement', event)
              callHandler(event, uiProps.onPointerMove)
            }}
            onPointerCancel={(event) => {
              touchRepeat.handlePointerCancel('decrement', event)
              callHandler(event, uiProps.onPointerCancel)
            }}
            onPointerLeave={(event) => {
              touchRepeat.handlePointerLeave('decrement', event)
              callHandler(event, uiProps.onPointerLeave)
            }}
            onContextMenu={(event) => {
              touchRepeat.handleContextMenu('decrement', event)
              callHandler(event, uiProps.onContextMenu)
            }}
            onKeyDown={(event) => {
              touchRepeat.handleKeyDown('decrement')
              callHandler(event, uiProps.onKeyDown)
            }}
            onClick={(event) => {
              touchRepeat.handleClick('decrement', event, uiProps.onClick)
              focusInputAfterClick(event)
            }}
          />
        )
      }}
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
      render={(uiProps) => {
        const uiRest = omit(
          uiProps,
          'onPointerDown',
          'onPointerMove',
          'onPointerCancel',
          'onPointerLeave',
          'onContextMenu',
          'onKeyDown',
          'onClick',
        )
        return (
          <button
            {...uiRest}
            onPointerDown={(event) => {
              touchRepeat.handlePointerDown('increment', event, uiProps.onClick)
              callHandler(event, uiProps.onPointerDown)
            }}
            onPointerMove={(event) => {
              touchRepeat.handlePointerMove('increment', event)
              callHandler(event, uiProps.onPointerMove)
            }}
            onPointerCancel={(event) => {
              touchRepeat.handlePointerCancel('increment', event)
              callHandler(event, uiProps.onPointerCancel)
            }}
            onPointerLeave={(event) => {
              touchRepeat.handlePointerLeave('increment', event)
              callHandler(event, uiProps.onPointerLeave)
            }}
            onContextMenu={(event) => {
              touchRepeat.handleContextMenu('increment', event)
              callHandler(event, uiProps.onContextMenu)
            }}
            onKeyDown={(event) => {
              touchRepeat.handleKeyDown('increment')
              callHandler(event, uiProps.onKeyDown)
            }}
            onClick={(event) => {
              touchRepeat.handleClick('increment', event, uiProps.onClick)
              focusInputAfterClick(event)
            }}
          />
        )
      }}
    >
      <Icon name={effectiveIncrementIcon()} />
    </UiNumberField.Increment>
  )

  const VisibleInput = (): JSX.Element => (
    <UiNumberField.Input
      data-slot="number-input-input"
      role="spinbutton"
      {...inputSlot}
      id={field.id()}
      form={merged.form}
      placeholder={merged.placeholder}
      // Off iOS, keep a keyboard with a decimal separator; on iOS brace picks `decimal` or `text`
      // (for negative values) itself.
      inputmode={isIOSPlatform() ? undefined : 'decimal'}
      aria-label={props['aria-label']}
      aria-invalid={field.invalid() ? 'true' : undefined}
      {...field.ariaAttrs()}
      aria-describedby={
        [props['aria-describedby'], field.ariaAttrs()['aria-describedby']]
          .filter(Boolean)
          .join(' ') || undefined
      }
      ref={(el: HTMLInputElement) => {
        visibleInputEl = el
        field.setControlRef(el)
        invokeRef(
          untrack(() => props.inputRef),
          el,
        )
      }}
      onFocus={(event) => {
        callHandler(event, props.onFocus)
        if (!event.defaultPrevented) {
          field.emit('focus', event)
        }
      }}
      onKeyDown={(event) => {
        // Keys that finish or navigate an IME composition belong to the composition.
        if (isComposingKeyboardEvent(event)) {
          ;(event as KeyboardEvent & { preventBaseUIHandler?: () => void }).preventBaseUIHandler?.()
          return
        }
        if (
          event.defaultPrevented ||
          field.disabled() ||
          field.readOnly() ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey
        ) {
          return
        }
        if (event.key !== 'PageUp' && event.key !== 'PageDown') {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        pendingPageStepEvent = event
        try {
          event.currentTarget.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: event.key === 'PageUp' ? 'ArrowUp' : 'ArrowDown',
              shiftKey: true,
              bubbles: true,
              cancelable: true,
            }),
          )
        } finally {
          pendingPageStepEvent = undefined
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
      value={boundFieldValue()}
      defaultValue={initialDefaultValue}
      min={merged.min}
      max={merged.max}
      step={merged.step}
      largeStep={effectiveLargeStep()}
      snapOnStep={merged.stepSnapping}
      allowWheelScrub={merged.wheel}
      format={merged.formatOptions ?? DEFAULT_FORMAT_OPTIONS}
      locale={effectiveLocale()}
      repeat={uiRepeat()}
      name={field.name()}
      form={merged.form}
      disabled={field.disabled()}
      readOnly={field.readOnly()}
      required={field.required()}
      onValueChange={(nextValue, details) => {
        if (details.reason === 'none' && details.event.type === 'reset') {
          if (merged.value === undefined && field.bound()) {
            field.setFormValue(nextValue)
          }
          return
        }
        const emitter = mapStepEmitter(details.reason)
        if (emitter && nextValue !== null && props.onStep) {
          const type = details.direction === -1 ? 'decrement' : 'increment'
          const offset =
            typeof details.offset === 'number' && Number.isFinite(details.offset)
              ? Math.abs(details.offset)
              : merged.step
          const stepEvent = pendingPageStepEvent ?? details.event
          const wasPrevented = stepEvent.defaultPrevented
          props.onStep({
            type,
            emitter,
            offset,
            value: nextValue,
            event: stepEvent,
          })
          if (!wasPrevented && stepEvent.defaultPrevented) {
            details.cancel()
            return
          }
        }
        if (merged.value === undefined) {
          field.setFormValue(nextValue)
        }
        merged.onValueChange?.(nextValue)
        field.emit('input')
        if (merged.value === undefined) {
          field.emit('change')
        }
      }}
      onValueCommitted={() => {
        field.emit('change')
      }}
      data-slot="number-input"
      {...rootSlot}
      {...rest}
      ref={(el: HTMLDivElement) => {
        rootEl = el
        invokeRef(
          untrack(() => props.ref),
          el,
        )
      }}
    >
      <Show when={!isVertical() && merged.decrement}>
        <DecrementButton />
      </Show>
      <VisibleInput />
      <Show when={!isVertical() && merged.increment}>
        <IncrementButton />
      </Show>
      <Show when={isVertical() && (merged.increment || merged.decrement)}>
        <div data-slot="number-input-controls" {...controlsSlot}>
          <Show when={merged.increment}>
            <IncrementButton />
          </Show>
          <Show when={merged.decrement}>
            <DecrementButton />
          </Show>
        </div>
      </Show>
    </UiNumberField.Root>
  )
}
