import type { JSX } from '@solidjs/web'
import { NumberField as UiNumberField } from 'brace-ui/number-field'
import { createEffect, createMemo, createSignal, onSettled, omit, Show, untrack } from 'solid-js'

import { useRecipe } from '../../provider'
import { useLocale, useMessages } from '../../provider/locale/locale-context'
import { attachEventListener } from '../../shared/event-listener'
import {
  CONTROLLABLE_VALUE_OMIT_KEYS,
  FOCUS_EVENT_OMIT_KEYS,
  FORM_CONTROL_OMIT_KEYS,
  ROOT_STYLE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { callHandler, clamp, createId, invokeRef, mergeDefinedProps } from '../../shared/utils'
import { useFieldContext, useFormField } from '../field/field-context'
import { Icon } from '../icon'
import { useFormReset } from '../shared/form/use-form-reset'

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

function hasDigit(text: string): boolean {
  return /\p{Nd}/u.test(text)
}

function endsWithDecimalSeparator(
  text: string,
  locale: Intl.LocalesArgument,
  options: Intl.NumberFormatOptions,
): boolean {
  const decimal = new Intl.NumberFormat(locale, options)
    .formatToParts(1.1)
    .find((part) => part.type === 'decimal')?.value
  return decimal !== undefined && text.trimEnd().endsWith(decimal)
}

function isBoundaryKey(details: { reason: string; event: Event }): boolean {
  const key = (details.event as KeyboardEvent).key
  return details.reason === 'keyboard' && (key === 'Home' || key === 'End')
}

function emptyStepDirection(details: { reason: string; event: Event }): 1 | -1 {
  if (details.reason === 'decrement-press') {
    return -1
  }
  const { event } = details
  if (details.reason === 'keyboard') {
    const key = (event as KeyboardEvent).key
    return key === 'ArrowDown' || key === 'PageDown' ? -1 : 1
  }
  if (details.reason === 'wheel') {
    return (event as WheelEvent).deltaY > 0 ? -1 : 1
  }
  return 1
}

function emptyStepAmount(event: Event, step: number, largeStep: number): number {
  const { altKey, shiftKey, key } = event as KeyboardEvent
  if (altKey) {
    return 0.1
  }
  return shiftKey || key === 'PageUp' || key === 'PageDown' ? largeStep : step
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
  // aria-valuetext describes aria-valuenow. The editable draft may still be outside
  // the range until blur, even though brace has already clamped the numeric value.
  const valueFormatter = createMemo(
    () => new Intl.NumberFormat(effectiveLocale(), merged.formatOptions ?? DEFAULT_FORMAT_OPTIONS),
  )
  const effectiveLargeStep = createMemo(() => merged.largeStep ?? merged.step * 10)
  const effectiveIncrementIcon = createMemo(
    () => merged.incrementIcon ?? (isVertical() ? 'icon-chevron-up' : 'icon-plus'),
  )
  const effectiveDecrementIcon = createMemo(
    () => merged.decrementIcon ?? (isVertical() ? 'icon-chevron-down' : 'icon-minus'),
  )
  // brace-ui forwards the hidden input through `inputRef`. Handle its native `invalid` event like
  // the other form controls: suppress the browser bubble and move focus to the visible input.
  const [hiddenInput, setHiddenInput] = createSignal<HTMLInputElement>()
  let hiddenInputEl: HTMLInputElement | undefined
  // Parsed value of typed text that brace reported while the text ends with a decimal separator
  // (`12.`). The report is canceled so the callback fires once on blur or Enter instead.
  let pendingTypedValue: number | null | undefined
  // The last value this component emitted, to tell a parent echo from an external change.
  let lastEmitted: { value: number | null } | undefined
  let syncingText = false
  // A controlled change reported to the field whose `change` is still owed. An uncontrolled
  // control emits `change` with every value (so `validate: 'change'` follows typing); a controlled
  // one waits for the commit (blur, Enter, step, wheel). Either way a commit adds no second `change`.
  let uncommittedChange = false
  const commitFieldChange = (): void => {
    if (uncommittedChange) {
      uncommittedChange = false
      field.emit('change')
    }
  }

  /**
   * Pushes a value through brace's hidden `<input>` change path. brace handles that event by
   * accepting the value and re-formatting the visible text, which is the only public way to
   * discard dirty typed text (brace keeps it until blur while its `value` prop changes).
   */
  const commitThroughHiddenInput = (next: number | null): void => {
    if (!hiddenInputEl) {
      return
    }
    hiddenInputEl.value = next === null ? '' : String(next)
    hiddenInputEl.dispatchEvent(new Event('change', { bubbles: true }))
  }

  const readHiddenValue = (): number | null => {
    const parsed = hiddenInputEl?.valueAsNumber
    return parsed === undefined || Number.isNaN(parsed) ? null : parsed
  }

  // brace may clamp the value while re-formatting. Its callback is dropped (not canceled, which
  // would skip the text update) because this is not a user change. A clamped external value is
  // therefore not reported back: the parent owns its value, and emitting here would make a
  // programmatic set look like user input (and could loop with a parent that re-sets it).
  const syncTextTo = (value: number | null): void => {
    syncingText = true
    try {
      commitThroughHiddenInput(value)
    } finally {
      syncingText = false
    }
  }

  // A native reset leaves brace's controlled text as typed (it restores the dirty text, not the
  // value), so show the controlled value again once the reset settles.
  useFormReset(
    () => visibleInputEl?.form,
    () => {
      const value = boundFieldValue()
      if (value !== undefined) {
        pendingTypedValue = undefined
        syncTextTo(value)
      }
    },
  )

  // brace keeps dirty typed text when its controlled `value` changes, so an external change
  // (reset button, server data, Formisch `setInput`) would not reach the visible text.
  createEffect(
    () => boundFieldValue(),
    (value) => {
      if (value === undefined) {
        return
      }
      const echoed = lastEmitted
      lastEmitted = undefined
      if (
        (echoed && Object.is(echoed.value, value)) ||
        (pendingTypedValue !== undefined && Object.is(pendingTypedValue, value))
      ) {
        return
      }
      pendingTypedValue = undefined
      syncTextTo(value)
    },
    { defer: true },
  )

  createEffect(hiddenInput, (input) =>
    attachEventListener(input, 'invalid', (event) => {
      event.preventDefault()
      visibleInputEl?.focus()
    }),
  )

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
      return () => window.clearTimeout(timer)
    }
    focusNow()
    return undefined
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
      role="spinbutton"
      render={(inputProps, state) => (
        <input
          {...inputProps}
          aria-valuetext={state.value === null ? undefined : valueFormatter().format(state.value)}
        />
      )}
      {...inputSlot}
      id={field.id()}
      form={merged.form}
      placeholder={merged.placeholder}
      // Off iOS, keep a keyboard with a decimal separator; on iOS brace picks `decimal` or `text`
      // (for negative values) itself.
      inputmode={isIOSPlatform() ? undefined : 'decimal'}
      aria-label={props['aria-label']}
      {...field.ariaAttrs()}
      aria-describedby={
        [props['aria-describedby'], field.ariaAttrs()['aria-describedby']]
          .filter(Boolean)
          .join(' ') || undefined
      }
      // Runs before brace parses the text. brace stays silent for text it cannot parse, so a value
      // held for an earlier `12.` must not outlive the text it came from.
      onInput={() => {
        pendingTypedValue = undefined
      }}
      onKeyDown={(event) => {
        callHandler(event, props.onKeyDown)
        // brace ignores Enter. Commit and re-format the typed text like blur does, keeping focus.
        if (
          event.key !== 'Enter' ||
          event.defaultPrevented ||
          event.isComposing ||
          event.keyCode === 229 ||
          field.disabled() ||
          field.readOnly()
        ) {
          return
        }
        const pending = pendingTypedValue
        pendingTypedValue = undefined
        commitThroughHiddenInput(pending === undefined ? readHiddenValue() : pending)
        commitFieldChange()
      }}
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
      onBlur={(event) => {
        callHandler(event, props.onBlur)
        // brace keeps text without digits (`-`, `.`) after blur. Restore the last value first.
        const text = event.currentTarget.value
        if (
          !event.defaultPrevented &&
          text.trim() !== '' &&
          !hasDigit(text) &&
          !field.disabled() &&
          !field.readOnly()
        ) {
          pendingTypedValue = undefined
          commitThroughHiddenInput(readHiddenValue())
        }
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
      repeat={merged.repeat}
      inputRef={(el: HTMLInputElement) => {
        hiddenInputEl = el
        setHiddenInput(el)
      }}
      name={field.name()}
      form={merged.form}
      disabled={field.disabled()}
      readOnly={field.readOnly()}
      required={field.required()}
      onValueChange={(nextValue, details) => {
        if (syncingText) {
          return
        }
        if (details.reason === 'none' && details.event.type === 'reset') {
          if (merged.value === undefined && field.bound()) {
            field.setFormValue(nextValue)
          }
          return
        }
        if (
          details.reason === 'input-change' &&
          nextValue !== null &&
          endsWithDecimalSeparator(
            (details.event.target as HTMLInputElement | null)?.value ?? '',
            effectiveLocale(),
            merged.formatOptions ?? DEFAULT_FORMAT_OPTIONS,
          )
        ) {
          pendingTypedValue = nextValue
          details.cancel()
          return
        }
        pendingTypedValue = undefined
        const emitter = mapStepEmitter(details.reason)
        // brace steps an empty field to 0 (it leaves `details.direction` unset in that case).
        // Step from 0 instead, so the first increment gives `step`.
        const fromEmpty =
          emitter !== undefined &&
          details.direction === undefined &&
          nextValue === 0 &&
          !isBoundaryKey(details)
        const direction = fromEmpty ? emptyStepDirection(details) : details.direction
        const stepValue = fromEmpty
          ? clamp(
              emptyStepDirection(details) *
                emptyStepAmount(details.event, merged.step, effectiveLargeStep()),
              merged.min ?? Number.MIN_SAFE_INTEGER,
              merged.max ?? Number.MAX_SAFE_INTEGER,
            )
          : nextValue
        if (emitter && stepValue !== null && props.onStep) {
          const type = direction === -1 ? 'decrement' : 'increment'
          const offset =
            fromEmpty || typeof details.offset !== 'number' || !Number.isFinite(details.offset)
              ? merged.step
              : Math.abs(details.offset)
          const stepEvent = details.event
          const wasPrevented = stepEvent.defaultPrevented
          props.onStep({
            type,
            emitter,
            offset,
            value: stepValue,
            event: stepEvent,
          })
          if (!wasPrevented && stepEvent.defaultPrevented) {
            details.cancel()
            return
          }
        }
        if (fromEmpty && stepValue !== nextValue) {
          // Re-enter through the hidden input so the normal change path applies the value.
          details.cancel()
          commitThroughHiddenInput(stepValue)
          return
        }
        const emitted = { value: nextValue }
        lastEmitted = emitted
        // The echo effect normally clears this. If the parent ignores the value no effect runs,
        // so drop the record afterwards or a later external set to the same number looks like an echo.
        setTimeout(() => {
          if (lastEmitted === emitted) {
            lastEmitted = undefined
          }
        })
        if (merged.value === undefined) {
          field.setFormValue(nextValue)
        }
        merged.onValueChange?.(nextValue)
        field.emit('input')
        if (merged.value === undefined) {
          field.emit('change')
        } else {
          uncommittedChange = true
        }
      }}
      onValueCommitted={commitFieldChange}
      data-slot="number-input"
      {...rootSlot}
      {...rest}
      ref={(el: HTMLDivElement) => {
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
