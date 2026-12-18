import { getInput, setInput } from '@formisch/solid/v2'
import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { createSignal, flush, untrack } from 'solid-js'
import * as v from 'valibot'
import { describe, expect, it, vi } from 'vitest'

import { renderWithOwner } from '../../test-util/owner-render'
import { Field } from '../field'
import { createForm } from '../form'

import { NumberInput } from './number-input'
import type { NumberInputT } from './number-input.types'

function query<T extends HTMLElement = HTMLElement>(container: HTMLElement, selector: string): T {
  return container.querySelector<T>(selector)!
}

describe('numberInput', () => {
  it('renders horizontal layout with decrement, input, and increment slots', () => {
    const screen = render(() => <NumberInput defaultValue={5} min={0} max={10} />)

    const root = query(screen.container, '[data-slot="number-input"]')
    const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
    const dec = query<HTMLButtonElement>(screen.container, '[data-slot="number-input-decrement"]')
    const inc = query<HTMLButtonElement>(screen.container, '[data-slot="number-input-increment"]')

    expect(Array.from(root.children).map((el) => el.getAttribute('data-slot'))).toEqual([
      'number-input-decrement',
      'number-input-input',
      'number-input-increment',
    ])
    expect(input.value).toBe('5')
    expect(dec.getAttribute('aria-label')).toBe('Decrement')
    expect(inc.getAttribute('aria-label')).toBe('Increment')
  })

  it('exposes spinbutton role and numeric ARIA attributes', () => {
    const screen = render(() => <NumberInput defaultValue={5} min={0} max={10} />)
    const spinbutton = screen.getByRole<HTMLInputElement>('spinbutton')

    expect(spinbutton.getAttribute('aria-valuenow')).toBe('5')
    expect(spinbutton.getAttribute('aria-valuemin')).toBe('0')
    expect(spinbutton.getAttribute('aria-valuemax')).toBe('10')
    expect(spinbutton.getAttribute('aria-valuetext')).toBe('5')

    fireEvent.keyDown(spinbutton, { key: 'ArrowUp' })
    expect(spinbutton.getAttribute('aria-valuenow')).toBe('6')
    expect(spinbutton.getAttribute('aria-valuetext')).toBe('6')
  })

  it('renders vertical layout with stacked controls and auto-align', () => {
    const screen = render(() => <NumberInput defaultValue={5} orientation="vertical" />)

    const root = query(screen.container, '[data-slot="number-input"]')
    const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
    const controls = query(screen.container, '[data-slot="number-input-controls"]')

    expect(Array.from(root.children).map((el) => el.getAttribute('data-slot'))).toEqual([
      'number-input-input',
      'number-input-controls',
    ])
    expect(Array.from(controls.children).map((el) => el.getAttribute('data-slot'))).toEqual([
      'number-input-increment',
      'number-input-decrement',
    ])
    expect(input.hasAttribute('data-auto-align')).toBe(true)
  })

  it('preserves the native input element and focus across orientation changes', () => {
    const [orientation, setOrientation] = createSignal<'vertical' | 'horizontal'>('vertical')
    const screen = render(() => <NumberInput defaultValue={5} orientation={orientation()} />)
    const input = screen.getByRole<HTMLInputElement>('spinbutton')

    input.focus()
    expect(document.activeElement).toBe(input)

    flush(() => setOrientation('horizontal'))
    expect(screen.getByRole('spinbutton')).toBe(input)
    expect(document.activeElement).toBe(input)

    flush(() => setOrientation('vertical'))
    expect(screen.getByRole('spinbutton')).toBe(input)
    expect(document.activeElement).toBe(input)
  })

  it('hides increment and decrement buttons when disabled via props', () => {
    const screen = render(() => (
      <NumberInput defaultValue={3} increment={false} decrement={false} />
    ))

    expect(screen.container.querySelector('[data-slot="number-input-increment"]')).toBeNull()
    expect(screen.container.querySelector('[data-slot="number-input-decrement"]')).toBeNull()
  })

  it('steps value on button clicks and keyboard arrows with min/max clamping', () => {
    const onValueChange = vi.fn<(value: number | null) => void>()
    const screen = render(() => (
      <NumberInput defaultValue={8} min={0} max={10} step={2} onValueChange={onValueChange} />
    ))

    const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
    const inc = query<HTMLButtonElement>(screen.container, '[data-slot="number-input-increment"]')
    const dec = query<HTMLButtonElement>(screen.container, '[data-slot="number-input-decrement"]')

    fireEvent.pointerDown(inc, { button: 0, pointerType: 'mouse' })
    fireEvent.pointerUp(inc, { button: 0, pointerType: 'mouse' })
    fireEvent.click(inc)
    expect(input.value).toBe('10')
    expect(onValueChange).toHaveBeenLastCalledWith(10)
    expect(inc.hasAttribute('data-disabled')).toBe(true)

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(input.value).toBe('8')
    expect(onValueChange).toHaveBeenLastCalledWith(8)

    fireEvent.keyDown(input, { key: 'Home' })
    expect(input.value).toBe('0')
    expect(dec.hasAttribute('data-disabled')).toBe(true)

    fireEvent.keyDown(input, { key: 'End' })
    expect(input.value).toBe('10')
  })

  it('reports actual details.offset on normal and largeStep stepping', () => {
    const onStep = vi.fn<(details: NumberInputT.StepDetails) => void>()
    const screen = render(() => (
      <NumberInput defaultValue={10} step={2} largeStep={10} wheel onStep={onStep} />
    ))
    const spinbutton = screen.getByRole<HTMLInputElement>('spinbutton')

    spinbutton.focus()
    fireEvent.keyDown(spinbutton, { key: 'ArrowUp', shiftKey: true })
    expect(onStep).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: 'increment',
        emitter: 'keyboard',
        offset: 10,
        value: 20,
      }),
    )

    fireEvent.keyDown(spinbutton, { key: 'ArrowDown' })
    expect(onStep).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: 'decrement',
        emitter: 'keyboard',
        offset: 2,
        value: 18,
      }),
    )

    flush(() =>
      spinbutton.dispatchEvent(
        new WheelEvent('wheel', { deltaY: -1, shiftKey: true, bubbles: true, cancelable: true }),
      ),
    )
    expect(onStep).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: 'increment',
        emitter: 'wheel',
        offset: 10,
        value: 20,
      }),
    )
  })

  it('supports controlled value updates', () => {
    const [value, setValue] = createSignal<number | null>(10)
    const screen = render(() => <NumberInput value={value()} onValueChange={setValue} step={5} />)

    const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
    expect(input.value).toBe('10')

    fireEvent.keyDown(input, { key: 'ArrowUp' })
    expect(untrack(value)).toBe(15)
    expect(input.value).toBe('15')

    setValue(42)
    flush()
    expect(input.value).toBe('42')
  })

  it('formats values using locale and formatOptions', () => {
    const screen = render(() => (
      <NumberInput
        defaultValue={19.5}
        locale="de-DE"
        formatOptions={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }}
      />
    ))

    const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
    expect(input.value).toBe('19,50')
  })

  it('calls onStep and allows cancelling button clicks via preventDefault', () => {
    const onStep = vi.fn<(details: NumberInputT.StepDetails) => void>((details) => {
      if (details.value > 5) {
        details.event.preventDefault()
      }
    })
    const screen = render(() => <NumberInput defaultValue={5} onStep={onStep} />)

    const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
    const inc = query<HTMLButtonElement>(screen.container, '[data-slot="number-input-increment"]')
    fireEvent.click(inc)
    expect(onStep).toHaveBeenCalledTimes(1)
    expect(input.value).toBe('5')

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(onStep).toHaveBeenCalledTimes(2)
    expect(input.value).toBe('4')
  })

  it('respects disabled, readOnly, and per-button disabled props', () => {
    const screen = render(() => (
      <NumberInput defaultValue={5} incrementDisabled decrementDisabled />
    ))
    expect(
      query<HTMLButtonElement>(
        screen.container,
        '[data-slot="number-input-increment"]',
      ).hasAttribute('data-disabled'),
    ).toBe(true)
    expect(
      query<HTMLButtonElement>(
        screen.container,
        '[data-slot="number-input-decrement"]',
      ).hasAttribute('data-disabled'),
    ).toBe(true)

    const onChange = vi.fn<(value: number | null) => void>()
    const readOnlyScreen = render(() => (
      <NumberInput defaultValue={5} readOnly onValueChange={onChange} />
    ))
    const input = query<HTMLInputElement>(
      readOnlyScreen.container,
      '[data-slot="number-input-input"]',
    )
    fireEvent.keyDown(input, { key: 'ArrowUp' })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('supports translations, onFocus, onBlur, ref, inputRef, and classes', () => {
    const onFocus = vi.fn<(event: FocusEvent) => void>()
    const onBlur = vi.fn<(event: FocusEvent) => void>()
    let rootRef: HTMLDivElement | undefined
    let inputEl: HTMLInputElement | undefined

    const screen = render(() => (
      <NumberInput
        defaultValue={1}
        class="custom-root"
        classes={{ input: 'custom-input' }}
        translations={{ increment: 'Add one', decrement: 'Remove one' }}
        onFocus={onFocus}
        onBlur={onBlur}
        ref={(el) => {
          rootRef = el
        }}
        inputRef={(el) => {
          inputEl = el
        }}
      />
    ))

    const root = query(screen.container, '[data-slot="number-input"]')
    const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
    expect(rootRef).toBe(root)
    expect(inputEl).toBe(input)
    expect(root.className).toContain('custom-root')
    expect(input.className).toContain('custom-input')
    expect(
      query(screen.container, '[data-slot="number-input-increment"]').getAttribute('aria-label'),
    ).toBe('Add one')
    expect(
      query(screen.container, '[data-slot="number-input-decrement"]').getAttribute('aria-label'),
    ).toBe('Remove one')

    fireEvent.focus(input)
    fireEvent.blur(input)
    expect(onFocus).toHaveBeenCalledTimes(1)
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  it('integrates with Field for invalid, required, and form submission', () => {
    const screen = render(() => (
      <form>
        <Field label="Quantity" name="qty" error="Invalid" required>
          <NumberInput defaultValue={7} />
        </Field>
      </form>
    ))

    const root = query(screen.container, '[data-slot="number-input"]')
    const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
    const form = query<HTMLFormElement>(screen.container, 'form')

    expect(root.hasAttribute('data-invalid')).toBe(true)
    expect(input.hasAttribute('data-invalid')).toBe(true)
    expect(new FormData(form).get('qty')).toBe('7')
  })

  it('binds Formisch field value and reacts to external updates when no explicit value is passed', async () => {
    const onValueChange = vi.fn<(value: number | null) => void>()
    const { screen, value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ quantity: v.pipe(v.number(), v.minValue(5, 'Too small.')) }),
          initialInput: { quantity: 6 },
          validate: 'change',
        }),
      (form) => (
        <form.Form>
          <form.Field name="quantity" label="Quantity">
            <NumberInput onValueChange={onValueChange} />
          </form.Field>
        </form.Form>
      ),
    )

    const spinbutton = screen.getByLabelText<HTMLInputElement>('Quantity')
    expect(spinbutton.value).toBe('6')

    flush(() => setInput(form, { path: ['quantity'], input: 9 }))
    expect(spinbutton.value).toBe('9')
    expect(onValueChange).not.toHaveBeenCalled()

    fireEvent.input(spinbutton, { target: { value: '2' } })
    expect(getInput(form)).toEqual({ quantity: 2 })
    expect(onValueChange).toHaveBeenCalledWith(2)
    await waitFor(() => expect(screen.getByText('Too small.')).not.toBeNull())
  })

  it('keeps Formisch form value at 5 when controlled value=5 owner rejects 7', () => {
    const [value, setValue] = createSignal(5)
    const onValueChange = vi.fn<(next: number | null) => void>()
    const { screen, value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ quantity: v.number() }),
          initialInput: { quantity: 5 },
        }),
      (form) => (
        <form.Form>
          <form.Field name="quantity" label="Quantity">
            <NumberInput value={value()} onValueChange={onValueChange} />
          </form.Field>
        </form.Form>
      ),
    )

    const spinbutton = screen.getByLabelText<HTMLInputElement>('Quantity')
    fireEvent.input(spinbutton, { target: { value: '7' } })

    expect(onValueChange).toHaveBeenCalledWith(7)
    expect(getInput(form)).toEqual({ quantity: 5 })

    fireEvent.blur(spinbutton)
    expect(spinbutton.value).toBe('5')

    flush(() => setValue(8))
    expect(spinbutton.value).toBe('8')
    expect(getInput(form)).toEqual({ quantity: 8 })

    flush(() => setInput(form, { path: ['quantity'], input: 9 }))
    expect(spinbutton.value).toBe('8')
    expect(getInput(form)).toEqual({ quantity: 8 })
  })

  it('restores initial uncontrolled snapshot on form.reset without firing extra onValueChange', async () => {
    const [defaultValue, setDefaultValue] = createSignal(2)
    const onValueChange = vi.fn<(next: number | null) => void>()
    const screen = render(() => (
      <form>
        <NumberInput name="quantity" defaultValue={defaultValue()} onValueChange={onValueChange} />
      </form>
    ))
    const form = query<HTMLFormElement>(screen.container, 'form')
    const spinbutton = screen.getByRole<HTMLInputElement>('spinbutton')

    flush(() => setDefaultValue(9))
    fireEvent.input(spinbutton, { target: { value: '7' } })
    expect(spinbutton.value).toBe('7')
    expect(onValueChange).toHaveBeenCalledTimes(1)

    form.reset()
    await Promise.resolve()

    expect(spinbutton.value).toBe('2')
    expect(new FormData(form).get('quantity')).toBe('2')
    expect(onValueChange).toHaveBeenCalledTimes(1)
  })

  it('steps by largeStep on PageUp and PageDown without double-triggering and reports actual offset', () => {
    const onStep = vi.fn<(details: NumberInputT.StepDetails) => void>()
    const onValueChange = vi.fn<(value: number | null) => void>()
    const screen = render(() => (
      <NumberInput
        defaultValue={10}
        step={2}
        largeStep={10}
        onStep={onStep}
        onValueChange={onValueChange}
      />
    ))
    const spinbutton = screen.getByRole<HTMLInputElement>('spinbutton')
    spinbutton.focus()

    fireEvent.keyDown(spinbutton, { key: 'PageUp' })
    expect(spinbutton.value).toBe('20')
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(20)
    expect(onStep).toHaveBeenCalledTimes(1)
    expect(onStep).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: 'increment',
        emitter: 'keyboard',
        offset: 10,
        value: 20,
      }),
    )
    expect((onStep.mock.calls[0]?.[0]?.event as KeyboardEvent | undefined)?.key).toBe('PageUp')

    fireEvent.keyDown(spinbutton, { key: 'PageDown' })
    expect(spinbutton.value).toBe('10')
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(onValueChange).toHaveBeenLastCalledWith(10)
    expect(onStep).toHaveBeenCalledTimes(2)
    expect(onStep).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: 'decrement',
        emitter: 'keyboard',
        offset: 10,
        value: 10,
      }),
    )
    expect((onStep.mock.calls[1]?.[0]?.event as KeyboardEvent | undefined)?.key).toBe('PageDown')
  })

  it('ignores PageDown during IME composition and steps normally when not composing', () => {
    const onStep = vi.fn<(details: NumberInputT.StepDetails) => void>()
    const onValueChange = vi.fn<(value: number | null) => void>()
    const screen = render(() => (
      <NumberInput
        defaultValue={20}
        step={2}
        largeStep={10}
        onStep={onStep}
        onValueChange={onValueChange}
      />
    ))
    const spinbutton = screen.getByRole<HTMLInputElement>('spinbutton')
    spinbutton.focus()

    fireEvent.keyDown(spinbutton, { key: 'PageDown', isComposing: true })
    expect(spinbutton.value).toBe('20')
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onStep).not.toHaveBeenCalled()

    const legacyComposing = new KeyboardEvent('keydown', {
      key: 'PageDown',
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(legacyComposing, 'keyCode', { value: 229 })
    Object.defineProperty(legacyComposing, 'which', { value: 229 })
    spinbutton.dispatchEvent(legacyComposing)
    expect(spinbutton.value).toBe('20')
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onStep).not.toHaveBeenCalled()

    fireEvent.keyDown(spinbutton, { key: 'PageDown' })
    expect(spinbutton.value).toBe('10')
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(10)
    expect(onStep).toHaveBeenCalledTimes(1)
    expect(onStep).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: 'decrement',
        emitter: 'keyboard',
        offset: 10,
        value: 10,
      }),
    )
  })

  it('preserves Moraine legacy repeat defaults (delay=500, interval=80, pointerTypes=all)', async () => {
    vi.useFakeTimers()
    try {
      const screen = render(() => <NumberInput defaultValue={0} />)
      const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
      const inc = query<HTMLButtonElement>(screen.container, '[data-slot="number-input-increment"]')

      // Mouse hold: immediate step, then 500ms delay (not 400ms), then 80ms interval (not 60ms)
      fireEvent.pointerDown(inc, { button: 0, pointerType: 'mouse', pointerId: 1 })
      expect(input.value).toBe('1')

      await vi.advanceTimersByTimeAsync(450)
      expect(input.value).toBe('1')

      await vi.advanceTimersByTimeAsync(50)
      expect(input.value).toBe('2')

      await vi.advanceTimersByTimeAsync(70)
      expect(input.value).toBe('2')

      await vi.advanceTimersByTimeAsync(10)
      expect(input.value).toBe('3')

      fireEvent.pointerUp(window, { button: 0, pointerType: 'mouse', pointerId: 1 })
      await vi.advanceTimersByTimeAsync(300)
      expect(input.value).toBe('3')

      // Touch hold waits the full 500ms delay before the first repeated step, then repeats every 80ms
      fireEvent.pointerDown(inc, { button: 0, pointerType: 'touch', pointerId: 2 })
      await vi.advanceTimersByTimeAsync(130)
      expect(input.value).toBe('3')
      await vi.advanceTimersByTimeAsync(369)
      expect(input.value).toBe('3')

      await vi.advanceTimersByTimeAsync(1)
      expect(input.value).toBe('4')

      await vi.advanceTimersByTimeAsync(79)
      expect(input.value).toBe('4')

      await vi.advanceTimersByTimeAsync(1)
      expect(input.value).toBe('5')

      fireEvent.pointerUp(window, { button: 0, pointerType: 'touch', pointerId: 2 })
      // Trailing browser click after a touch hold is suppressed so release does not double-step
      fireEvent.click(inc)
      await vi.advanceTimersByTimeAsync(300)
      expect(input.value).toBe('5')
    } finally {
      vi.useRealTimers()
    }
  })

  it('clamps repeat interval to >=16, forwards throttle and pointerTypes, and leaves single click/keyboard/IME unaffected', async () => {
    vi.useFakeTimers()
    try {
      // 1) interval < 16 is clamped to 16 and omitted pointerTypes stays 'all'
      const clampView = render(() => (
        <NumberInput defaultValue={0} repeat={{ delay: 100, interval: 4 }} />
      ))
      const clampInput = query<HTMLInputElement>(
        clampView.container,
        '[data-slot="number-input-input"]',
      )
      const clampInc = query<HTMLButtonElement>(
        clampView.container,
        '[data-slot="number-input-increment"]',
      )

      fireEvent.pointerDown(clampInc, { button: 0, pointerType: 'touch', pointerId: 10 })
      await vi.advanceTimersByTimeAsync(99) // before delay -> still 0
      expect(clampInput.value).toBe('0')
      await vi.advanceTimersByTimeAsync(1) // delay=100 -> 1
      expect(clampInput.value).toBe('1')
      await vi.advanceTimersByTimeAsync(15) // clamped to 16ms -> still 1
      expect(clampInput.value).toBe('1')
      await vi.advanceTimersByTimeAsync(1) // 16ms -> 2
      expect(clampInput.value).toBe('2')
      fireEvent.pointerUp(window, { button: 0, pointerType: 'touch', pointerId: 10 })
      clampView.unmount()

      // 2) throttle & pointerTypes only limit press-and-hold repeat
      const onStep = vi.fn<(details: NumberInputT.StepDetails) => void>()
      const screen = render(() => (
        <NumberInput
          defaultValue={0}
          repeat={{ delay: 100, interval: 30, throttle: 120, pointerTypes: 'mouse' }}
          onStep={onStep}
        />
      ))
      const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
      const inc = query<HTMLButtonElement>(screen.container, '[data-slot="number-input-increment"]')

      // Touch hold is blocked from repeating, but normal click still steps once
      fireEvent.pointerDown(inc, { button: 0, pointerType: 'touch', pointerId: 11 })
      await vi.advanceTimersByTimeAsync(500)
      expect(input.value).toBe('0')
      fireEvent.pointerUp(window, { button: 0, pointerType: 'touch', pointerId: 11 })
      fireEvent.click(inc)
      expect(input.value).toBe('1')

      // Mouse hold repeats, throttled to >= 120ms between steps
      fireEvent.pointerDown(inc, { button: 0, pointerType: 'mouse', pointerId: 12 })
      expect(input.value).toBe('2') // t=0
      await vi.advanceTimersByTimeAsync(100) // t=100 (< 120ms throttle -> skipped)
      expect(input.value).toBe('2')
      await vi.advanceTimersByTimeAsync(30) // t=130 (>= 120ms -> steps to 3)
      expect(input.value).toBe('3')
      await vi.advanceTimersByTimeAsync(90) // t=220 (< 130+120 -> skipped)
      expect(input.value).toBe('3')
      await vi.advanceTimersByTimeAsync(30) // t=250 (>= 130+120 -> steps to 4)
      expect(input.value).toBe('4')
      fireEvent.pointerUp(window, { button: 0, pointerType: 'mouse', pointerId: 12 })

      // Rapid single clicks are NOT throttled
      fireEvent.click(inc)
      fireEvent.click(inc)
      expect(input.value).toBe('6')

      // Rapid keyboard stepping is NOT throttled, and IME guard still holds
      input.focus()
      fireEvent.keyDown(input, { key: 'ArrowUp' })
      expect(input.value).toBe('7')
      fireEvent.keyDown(input, { key: 'PageUp' })
      expect(input.value).toBe('10')
      fireEvent.keyDown(input, { key: 'PageUp' })
      expect(input.value).toBe('20')
      fireEvent.keyDown(input, { key: 'PageDown', isComposing: true })
      expect(input.value).toBe('20')
      screen.unmount()

      // 3) repeat={false} disables hold-repeat while single click still works
      const disabledView = render(() => <NumberInput defaultValue={5} repeat={false} />)
      const disabledInput = query<HTMLInputElement>(
        disabledView.container,
        '[data-slot="number-input-input"]',
      )
      const disabledInc = query<HTMLButtonElement>(
        disabledView.container,
        '[data-slot="number-input-increment"]',
      )
      fireEvent.pointerDown(disabledInc, { button: 0, pointerType: 'mouse', pointerId: 13 })
      expect(disabledInput.value).toBe('6')
      await vi.advanceTimersByTimeAsync(1000)
      expect(disabledInput.value).toBe('6')
      fireEvent.pointerUp(disabledInc, { button: 0, pointerType: 'mouse', pointerId: 13 })
      fireEvent.click(disabledInc, { detail: 1 })
      expect(disabledInput.value).toBe('6') // suppressed follow-up pointer click after pointerUp
      fireEvent.click(disabledInc)
      expect(disabledInput.value).toBe('7') // normal subsequent click steps
      disabledView.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('cancels touch and pen press before delay without stepping, while short tap steps once via click', async () => {
    vi.useFakeTimers()
    try {
      const onValueChange = vi.fn<(value: number | null) => void>()
      const onStep = vi.fn<(details: NumberInputT.StepDetails) => void>()
      const screen = render(() => (
        <NumberInput defaultValue={0} onValueChange={onValueChange} onStep={onStep} />
      ))
      const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
      const inc = query<HTMLButtonElement>(screen.container, '[data-slot="number-input-increment"]')

      // 1) Touch canceled at 130ms (before 500ms delay) with no click -> stays 0, zero callbacks
      fireEvent.pointerDown(inc, {
        button: 0,
        pointerType: 'touch',
        pointerId: 21,
        clientX: 10,
        clientY: 10,
      })
      await vi.advanceTimersByTimeAsync(130)
      fireEvent.pointerCancel(window, { button: 0, pointerType: 'touch', pointerId: 21 })
      await vi.advanceTimersByTimeAsync(600)
      expect(input.value).toBe('0')
      expect(onValueChange).not.toHaveBeenCalled()
      expect(onStep).not.toHaveBeenCalled()

      // 2) Pen dragged away before delay -> stays 0, zero callbacks
      fireEvent.pointerDown(inc, {
        button: 0,
        pointerType: 'pen',
        pointerId: 22,
        clientX: 10,
        clientY: 10,
      })
      await vi.advanceTimersByTimeAsync(100)
      fireEvent.pointerMove(inc, {
        pointerType: 'pen',
        pointerId: 22,
        clientX: 30,
        clientY: 10,
      })
      await vi.advanceTimersByTimeAsync(600)
      expect(input.value).toBe('0')
      expect(onValueChange).not.toHaveBeenCalled()
      expect(onStep).not.toHaveBeenCalled()

      // 3) Short touch tap released before delay steps once via real click
      fireEvent.pointerDown(inc, { button: 0, pointerType: 'touch', pointerId: 23 })
      await vi.advanceTimersByTimeAsync(130)
      fireEvent.pointerUp(window, { button: 0, pointerType: 'touch', pointerId: 23 })
      expect(input.value).toBe('0')
      fireEvent.click(inc)
      expect(input.value).toBe('1')
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(onValueChange).toHaveBeenLastCalledWith(1)
      expect(onStep).toHaveBeenCalledTimes(1)

      // 4) Short tap click remains cancellable via onStep event.preventDefault()
      onStep.mockImplementationOnce((details) => {
        details.event.preventDefault()
      })
      fireEvent.pointerDown(inc, { button: 0, pointerType: 'touch', pointerId: 24 })
      await vi.advanceTimersByTimeAsync(80)
      fireEvent.pointerUp(window, { button: 0, pointerType: 'touch', pointerId: 24 })
      fireEvent.click(inc)
      expect(input.value).toBe('1')
      expect(onValueChange).toHaveBeenCalledTimes(1)
      screen.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('respects touch/pen pointerTypes and throttle on touch hold without affecting mouse or single taps', async () => {
    vi.useFakeTimers()
    try {
      const screen = render(() => (
        <NumberInput
          defaultValue={0}
          repeat={{ delay: 100, interval: 30, throttle: 120, pointerTypes: 'touch' }}
        />
      ))
      const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
      const inc = query<HTMLButtonElement>(screen.container, '[data-slot="number-input-increment"]')

      // Pen hold is not allowed when pointerTypes is 'touch'
      fireEvent.pointerDown(inc, { button: 0, pointerType: 'pen', pointerId: 31 })
      await vi.advanceTimersByTimeAsync(400)
      expect(input.value).toBe('0')
      fireEvent.pointerUp(window, { button: 0, pointerType: 'pen', pointerId: 31 })

      // Touch hold repeats after delay=100 and respects throttle=120
      fireEvent.pointerDown(inc, { button: 0, pointerType: 'touch', pointerId: 32 })
      await vi.advanceTimersByTimeAsync(99)
      expect(input.value).toBe('0')
      await vi.advanceTimersByTimeAsync(1) // t=100 -> 1
      expect(input.value).toBe('1')
      await vi.advanceTimersByTimeAsync(90) // t=190 (< 100+120 -> skipped)
      expect(input.value).toBe('1')
      await vi.advanceTimersByTimeAsync(30) // t=220 (>= 100+120 -> 2)
      expect(input.value).toBe('2')
      fireEvent.pointerUp(window, { button: 0, pointerType: 'touch', pointerId: 32 })
      fireEvent.click(inc) // suppressed trailing click
      expect(input.value).toBe('2')

      // Subsequent normal tap steps once
      fireEvent.pointerDown(inc, { button: 0, pointerType: 'touch', pointerId: 33 })
      await vi.advanceTimersByTimeAsync(40)
      fireEvent.pointerUp(window, { button: 0, pointerType: 'touch', pointerId: 33 })
      fireEvent.click(inc)
      expect(input.value).toBe('3')
      screen.unmount()
    } finally {
      vi.useRealTimers()
    }
  })
  it('suppresses trailing click once when pen drags out and back after repeat started, without swallowing next tap or keyboard', async () => {
    vi.useFakeTimers()
    try {
      const onValueChange = vi.fn<(value: number | null) => void>()
      const onStep = vi.fn<(details: NumberInputT.StepDetails) => void>()
      const screen = render(() => (
        <NumberInput defaultValue={0} onValueChange={onValueChange} onStep={onStep} />
      ))
      const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
      const inc = query<HTMLButtonElement>(screen.container, '[data-slot="number-input-increment"]')

      // Pen hold for 585ms -> 2 repeated steps (500ms, 580ms)
      fireEvent.pointerDown(inc, {
        button: 0,
        pointerType: 'pen',
        pointerId: 41,
        clientX: 10,
        clientY: 10,
      })
      await vi.advanceTimersByTimeAsync(585)
      expect(input.value).toBe('2')
      expect(onValueChange).toHaveBeenCalledTimes(2)
      expect(onStep).toHaveBeenCalledTimes(2)

      // Drag pen out ~57px and leave button -> repeat stops immediately
      fireEvent.pointerMove(inc, { pointerType: 'pen', pointerId: 41, clientX: 67, clientY: 10 })
      fireEvent.pointerLeave(inc, { pointerType: 'pen', pointerId: 41, clientX: 67, clientY: 10 })
      await vi.advanceTimersByTimeAsync(200)
      expect(input.value).toBe('2')

      // Drag back onto same button and release -> trailing click is suppressed once
      fireEvent.pointerMove(inc, { pointerType: 'pen', pointerId: 41, clientX: 12, clientY: 10 })
      fireEvent.pointerUp(inc, { button: 0, pointerType: 'pen', pointerId: 41 })
      fireEvent.click(inc)
      expect(input.value).toBe('2')
      expect(onValueChange).toHaveBeenCalledTimes(2)
      expect(onStep).toHaveBeenCalledTimes(2)

      // Next genuine tap still steps once
      fireEvent.pointerDown(inc, { button: 0, pointerType: 'pen', pointerId: 42 })
      await vi.advanceTimersByTimeAsync(50)
      fireEvent.pointerUp(inc, { button: 0, pointerType: 'pen', pointerId: 42 })
      fireEvent.click(inc)
      expect(input.value).toBe('3')

      // Rapid consecutive short taps each step once
      fireEvent.pointerDown(inc, { button: 0, pointerType: 'touch', pointerId: 43 })
      await vi.advanceTimersByTimeAsync(30)
      fireEvent.pointerUp(inc, { button: 0, pointerType: 'touch', pointerId: 43 })
      fireEvent.click(inc)
      fireEvent.pointerDown(inc, { button: 0, pointerType: 'touch', pointerId: 44 })
      await vi.advanceTimersByTimeAsync(30)
      fireEvent.pointerUp(inc, { button: 0, pointerType: 'touch', pointerId: 44 })
      fireEvent.click(inc)
      expect(input.value).toBe('5')

      // Keyboard activation after a hold release outside button is never swallowed
      fireEvent.pointerDown(inc, {
        button: 0,
        pointerType: 'pen',
        pointerId: 45,
        clientX: 10,
        clientY: 10,
      })
      await vi.advanceTimersByTimeAsync(505)
      expect(input.value).toBe('6')
      fireEvent.pointerMove(inc, { pointerType: 'pen', pointerId: 45, clientX: 80, clientY: 10 })
      fireEvent.pointerUp(window, { button: 0, pointerType: 'pen', pointerId: 45 })
      fireEvent.keyDown(inc, { key: 'Enter' })
      fireEvent.click(inc)
      expect(input.value).toBe('7')
      screen.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('deduplicates trailing click when repeat becomes false or disabled toggles transiently mid-hold', async () => {
    vi.useFakeTimers()
    try {
      const [repeat, setRepeat] = createSignal(true)
      const [disabled, setDisabled] = createSignal(false)
      const onValueChange = vi.fn<(value: number | null) => void>()
      const screen = render(() => (
        <NumberInput
          defaultValue={0}
          repeat={repeat()}
          disabled={disabled()}
          onValueChange={onValueChange}
        />
      ))
      const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
      const inc = query<HTMLButtonElement>(screen.container, '[data-slot="number-input-increment"]')

      // 1) repeat toggled to false while still holding after first repeat step
      fireEvent.pointerDown(inc, { button: 0, pointerType: 'touch', pointerId: 51 })
      await vi.advanceTimersByTimeAsync(505)
      expect(input.value).toBe('1')
      flush(() => setRepeat(false))
      await vi.advanceTimersByTimeAsync(200)
      expect(input.value).toBe('1')
      fireEvent.pointerUp(inc, { button: 0, pointerType: 'touch', pointerId: 51 })
      fireEvent.click(inc)
      expect(input.value).toBe('1')
      expect(onValueChange).toHaveBeenCalledTimes(1)

      // 2) disabled toggled true then back to false while still holding after first repeat step
      flush(() => setRepeat(true))
      fireEvent.pointerDown(inc, { button: 0, pointerType: 'pen', pointerId: 52 })
      await vi.advanceTimersByTimeAsync(505)
      expect(input.value).toBe('2')
      flush(() => setDisabled(true))
      await vi.advanceTimersByTimeAsync(500)
      flush(() => setDisabled(false))
      fireEvent.pointerUp(inc, { button: 0, pointerType: 'pen', pointerId: 52 })
      fireEvent.click(inc)
      expect(input.value).toBe('2')
      expect(onValueChange).toHaveBeenCalledTimes(2)
      screen.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not let a programmatic click inside a synchronous pointerup handler steal the trailing click suppression token', async () => {
    vi.useFakeTimers()
    try {
      const screen = render(() => <NumberInput defaultValue={0} />)
      const input = query<HTMLInputElement>(screen.container, '[data-slot="number-input-input"]')
      const inc = query<HTMLButtonElement>(screen.container, '[data-slot="number-input-increment"]')

      const onSyncPointerUp = () => {
        inc.click()
      }
      inc.addEventListener('pointerup', onSyncPointerUp)
      try {
        fireEvent.pointerDown(inc, { button: 0, pointerType: 'pen', pointerId: 61 })
        await vi.advanceTimersByTimeAsync(505)
        expect(input.value).toBe('1')

        // Synchronous pointerup handler triggers programmatic inc.click() (1 -> 2)
        fireEvent.pointerUp(inc, { button: 0, pointerType: 'pen', pointerId: 61 })
        expect(input.value).toBe('2')

        // Trailing click from the pointer sequence is still suppressed (stays 2, not 3)
        fireEvent.click(inc)
        expect(input.value).toBe('2')
      } finally {
        inc.removeEventListener('pointerup', onSyncPointerUp)
        screen.unmount()
      }
    } finally {
      vi.useRealTimers()
    }
  })
})
