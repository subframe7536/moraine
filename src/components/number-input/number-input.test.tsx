import { fireEvent, render } from '@solidjs/testing-library'
import { createSignal, flush, untrack } from 'solid-js'
import { describe, expect, it, vi } from 'vitest'

import { Field } from '../field'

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
})
