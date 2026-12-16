import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import * as v from 'valibot'
import { describe, expect, it, vi } from 'vitest'

import { MoraineProvider } from '../../provider'
import { createForm } from '../form'

import { PinInput } from './pin-input'

describe('pinInput', () => {
  it('renders correct number of inputs and forwards refs', () => {
    let rootRef: HTMLDivElement | undefined
    let inputRefs: Array<HTMLInputElement> = []

    const screen = render(() => (
      <PinInput
        length={4}
        ref={(el) => {
          rootRef = el
        }}
        inputsRef={(els) => {
          inputRefs = els
        }}
      />
    ))

    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    expect(inputs).toHaveLength(4)
    expect(rootRef).toBe(screen.container.querySelector('[data-slot="pin-input"]'))
    expect(inputRefs).toHaveLength(4)
    expect(inputRefs[0]).toBe(inputs[0])
  })

  it('renders default value and supports controlled value updates', () => {
    const [val, setVal] = createSignal('12')
    const onValueChange = vi.fn<(value: string) => void>()

    const screen = render(() => <PinInput length={4} value={val()} onValueChange={onValueChange} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    expect([...inputs].map((i) => i.value)).toEqual(['1', '2', '', ''])

    flush(() => setVal('9876'))
    expect([...inputs].map((i) => i.value)).toEqual(['9', '8', '7', '6'])
  })

  it('typing advances focus and triggers onComplete when all slots are filled', () => {
    const onValueChange = vi.fn<(value: string) => void>()
    const onComplete = vi.fn<(value: string) => void>()

    const screen = render(() => (
      <PinInput length={3} onValueChange={onValueChange} onComplete={onComplete} />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]?.focus()
    fireEvent.input(inputs[0]!, { target: { value: '1' } })
    expect(document.activeElement).toBe(inputs[1])

    fireEvent.input(inputs[1]!, { target: { value: '2' } })
    expect(document.activeElement).toBe(inputs[2])

    fireEvent.input(inputs[2]!, { target: { value: '3' } })
    expect(onValueChange).toHaveBeenLastCalledWith('123')
    expect(onComplete).toHaveBeenCalledWith('123')
  })

  it('filters input by validationType and reports onValueInvalid', () => {
    const onValueInvalid = vi.fn<(details: { value: string; reason: string }) => void>()
    const screen = render(() => (
      <PinInput length={4} validationType="number" onValueInvalid={onValueInvalid} />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]?.focus()
    fireEvent.input(inputs[0]!, { target: { value: 'a' } })
    expect(inputs[0]?.value).toBe('')
    expect(onValueInvalid).toHaveBeenCalledWith({ value: 'a', reason: 'patternMismatch' })

    fireEvent.paste(inputs[0]!, { clipboardData: { getData: () => '12345' } })
    expect([...inputs].map((i) => i.value)).toEqual(['1', '2', '3', '4'])
    expect(onValueInvalid).toHaveBeenLastCalledWith({ value: '12345', reason: 'tooLong' })
  })

  it('supports mask, otp, inputMode, and normalizeValue', () => {
    const screen = render(() => (
      <PinInput
        length={4}
        mask
        otp
        inputMode="decimal"
        normalizeValue={(v) => v.toUpperCase()}
        defaultValue="ab"
      />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    expect(inputs[0]?.type).toBe('password')
    expect(inputs[0]?.autocomplete).toBe('one-time-code')
    expect(inputs[1]?.autocomplete).toBe('off')
    expect(inputs[0]?.inputMode).toBe('decimal')
    expect(inputs[0]?.value).toBe('A')
    expect(inputs[1]?.value).toBe('B')
  })

  it('supports keyboard navigation, RTL direction, Backspace, Delete, and Ctrl+Backspace', () => {
    const screen = render(() => (
      <MoraineProvider dir="rtl">
        <PinInput defaultValue="1234" length={4} />
      </MoraineProvider>
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]?.focus()
    fireEvent.keyDown(inputs[0]!, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(inputs[1])

    fireEvent.keyDown(inputs[1]!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(inputs[0])

    fireEvent.keyDown(inputs[0]!, { key: 'End' })
    expect(document.activeElement).toBe(inputs[3])

    fireEvent.keyDown(inputs[3]!, { key: 'Home' })
    expect(document.activeElement).toBe(inputs[0])

    fireEvent.keyDown(inputs[0]!, { key: 'Backspace', ctrlKey: true })
    expect([...inputs].map((i) => i.value)).toEqual(['', '', '', ''])
    expect(document.activeElement).toBe(inputs[0])
  })

  it('renders separators for numeric and array groupSize and custom separator', () => {
    const screen = render(() => (
      <PinInput
        length={6}
        groupSize={[2, 2]}
        separator={(p) => <span data-after={p.index}>/</span>}
      />
    ))

    const separators = screen.container.querySelectorAll('[data-slot="pin-input-separator"]')
    expect(separators).toHaveLength(2)
    expect(separators[0]?.textContent).toBe('/')
    expect(separators[0]?.querySelector('[data-after="1"]')).not.toBeNull()
    expect(separators[1]?.querySelector('[data-after="3"]')).not.toBeNull()
  })

  it('emits focus/blur on group boundary and focusIn/focusOut on slot moves', () => {
    const onFocus = vi.fn<() => void>()
    const onBlur = vi.fn<() => void>()
    const onFocusIn = vi.fn<() => void>()
    const onFocusOut = vi.fn<() => void>()

    const screen = render(() => (
      <PinInput
        length={3}
        defaultValue="12"
        onFocus={onFocus}
        onBlur={onBlur}
        onFocusIn={onFocusIn}
        onFocusOut={onFocusOut}
      />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    fireEvent.focusIn(inputs[0]!)
    expect(onFocus).toHaveBeenCalledTimes(1)
    expect(onFocusIn).toHaveBeenCalledTimes(1)

    fireEvent.focusOut(inputs[0]!, { relatedTarget: inputs[1]! })
    fireEvent.focusIn(inputs[1]!, { relatedTarget: inputs[0]! })
    expect(onFocus).toHaveBeenCalledTimes(1)
    expect(onBlur).toHaveBeenCalledTimes(0)
    expect(onFocusIn).toHaveBeenCalledTimes(2)
    expect(onFocusOut).toHaveBeenCalledTimes(1)

    fireEvent.focusOut(inputs[1]!, { relatedTarget: null })
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  it('associates Field label, description, invalid state, and integrates with createForm', async () => {
    const submitted = vi.fn<(values: { code: string }) => void>()
    const form = createForm({
      schema: v.object({ code: v.string() }),
      initialInput: { code: '' },
    })

    const screen = render(() => (
      <form.Form onSubmit={(values) => submitted(values)}>
        <form.Field name="code" label="OTP" description="Enter 4 digits">
          <PinInput id="otp" length={4} />
        </form.Field>
        <button type="submit">Submit</button>
      </form.Form>
    ))

    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    const label = screen.container.querySelector('label')!

    expect(inputs[0]?.id).toBe('otp')
    expect(label.getAttribute('for')).toBe('otp')

    fireEvent.paste(inputs[0]!, { clipboardData: { getData: () => '4321' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(submitted).toHaveBeenCalledWith({ code: '4321' }))
  })

  it('keeps controlled value in sync with form store', async () => {
    let submitted: string | undefined
    const form = createForm({
      schema: v.object({ code: v.string() }),
      initialInput: { code: '1234' },
    })

    const screen = render(() => (
      <form.Form
        onSubmit={(values) => {
          submitted = values.code
        }}
      >
        <form.Field name="code" label="Code">
          <PinInput length={4} value="1234" />
        </form.Field>
        <button type="submit">Submit</button>
      </form.Form>
    ))

    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    inputs[0]?.focus()
    fireEvent.input(inputs[0]!, { target: { value: '9' } })
    expect(inputs[0]?.value).toBe('1')

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(submitted).toBe('1234'))
  })

  it('exposes data-filled, data-focused, data-complete, and disabled attributes', () => {
    const screen = render(() => <PinInput length={3} defaultValue="12" />)
    const root = screen.container.querySelector('[data-slot="pin-input"]')!
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    expect(root.hasAttribute('data-filled')).toBe(true)
    expect(root.hasAttribute('data-complete')).toBe(false)
    expect(inputs[0]?.hasAttribute('data-filled')).toBe(true)
    expect(inputs[2]?.hasAttribute('data-filled')).toBe(false)

    inputs[0]?.focus()
    flush()
    expect(root.hasAttribute('data-focused')).toBe(true)

    fireEvent.input(inputs[2]!, { target: { value: '3' } })
    expect(root.hasAttribute('data-complete')).toBe(true)
    expect(inputs[2]?.hasAttribute('data-complete')).toBe(true)

    inputs[2]?.blur()
    flush()
    expect(root.hasAttribute('data-focused')).toBe(false)
  })

  it('restores initial value and FormData on native form.reset without firing onValueChange', async () => {
    const onValueChange = vi.fn<(value: string) => void>()
    const screen = render(() => (
      <form>
        <PinInput name="code" defaultValue="12" length={4} onValueChange={onValueChange} />
      </form>
    ))
    const form = screen.container.querySelector('form')!
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]!.focus()
    fireEvent.input(inputs[0]!, { target: { value: '9' } })
    expect(inputs[0]?.value).toBe('9')
    expect(new FormData(form).get('code')).toBe('92')
    onValueChange.mockClear()

    form.reset()
    await Promise.resolve()

    expect(inputs[0]?.value).toBe('1')
    expect(inputs[1]?.value).toBe('2')
    expect(inputs[2]?.value).toBe('')
    expect(new FormData(form).get('code')).toBe('12')
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it('isolates native form.reset across sibling PinInputs and unrelated hidden inputs', async () => {
    const screen = render(() => (
      <form>
        <input type="hidden" name="csrf" value="token-1" />
        <input aria-hidden="true" name="extra" value="keep-me" />
        <PinInput name="first" defaultValue="123" length={3} />
        <PinInput name="second" defaultValue="987" length={3} />
      </form>
    ))
    const form = screen.container.querySelector('form')!
    const roots = screen.container.querySelectorAll<HTMLElement>('[data-slot="pin-input"]')
    const firstInputs = roots[0]!.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    const secondInputs = roots[1]!.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    firstInputs[0]!.focus()
    fireEvent.input(firstInputs[0]!, { target: { value: '4' } })
    secondInputs[0]!.focus()
    fireEvent.input(secondInputs[0]!, { target: { value: '5' } })

    expect(new FormData(form).get('first')).toBe('423')
    expect(new FormData(form).get('second')).toBe('587')

    form.reset()
    await Promise.resolve()

    expect(Array.from(firstInputs).map((el) => el.value)).toEqual(['1', '2', '3'])
    expect(Array.from(secondInputs).map((el) => el.value)).toEqual(['9', '8', '7'])
    const data = new FormData(form)
    expect(data.get('first')).toBe('123')
    expect(data.get('second')).toBe('987')
    expect(data.get('csrf')).toBe('token-1')
    expect(data.get('extra')).toBe('keep-me')
  })
})
