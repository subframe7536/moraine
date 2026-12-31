import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import * as v from 'valibot'
import { describe, expect, vi, it } from 'vitest'

import { MoraineProvider } from '../../provider'
import { renderWithOwner } from '../../test-util/owner-render'
import { Field } from '../field/field'
import { createForm } from '../form'

import { PinInput } from './pin-input'
describe('pinInput', () => {
  it('renders correct number of inputs and forwards refs', () => {
    let rootEl: HTMLDivElement | undefined
    let inputs: Array<HTMLInputElement> = []

    render(() => (
      <PinInput
        ref={(el) => (rootEl = el)}
        inputsRef={(els) => (inputs = els)}
        length={4}
        placeholder="○"
      />
    ))

    expect(rootEl).toBeInstanceOf(HTMLDivElement)
    expect(rootEl?.getAttribute('data-slot')).toBe('pin-input')
    expect(inputs).toHaveLength(4)
    expect(inputs[0]?.getAttribute('data-slot')).toBe('pin-input-input')
    expect(inputs[0]?.placeholder).toBe('○')
    expect(inputs[0]?.getAttribute('aria-label')).toBe('Pin input 1 of 4')
    expect(inputs[3]?.getAttribute('aria-label')).toBe('Pin input 4 of 4')
  })

  it('does not call inputsRef on unmount', () => {
    const inputsRef = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <PinInput length={2} inputsRef={inputsRef} />)
    expect(inputsRef).toHaveBeenCalledOnce()

    screen.unmount()

    expect(inputsRef).toHaveBeenCalledOnce()
  })

  it('clears placeholder when an input is focused and restores it on blur', () => {
    const screen = render(() => <PinInput length={3} placeholder="○" />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    expect(inputs[0]?.placeholder).toBe('○')
    expect(inputs[1]?.placeholder).toBe('○')

    fireEvent.focus(inputs[0]!)
    expect(inputs[0]?.placeholder).toBe('')
    expect(inputs[1]?.placeholder).toBe('○')

    fireEvent.blur(inputs[0]!)
    expect(inputs[0]?.placeholder).toBe('○')
  })

  it('keeps text selected when clicking on an already focused input', () => {
    const screen = render(() => <PinInput defaultValue="1234" length={4} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]?.focus()
    expect(inputs[0]?.selectionStart).toBe(0)
    expect(inputs[0]?.selectionEnd).toBe(1)

    // Simulate clicking on the already focused input
    fireEvent.mouseDown(inputs[0]!)
    expect(inputs[0]?.selectionStart).toBe(0)
    expect(inputs[0]?.selectionEnd).toBe(1)

    fireEvent.click(inputs[0]!)
    expect(inputs[0]?.selectionStart).toBe(0)
    expect(inputs[0]?.selectionEnd).toBe(1)
  })

  it('allows selecting any entered input and the first empty input, redirecting later empty inputs', () => {
    const screen = render(() => <PinInput defaultValue="12" length={4} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    // A pointer press is mousedown then click; brace moves focus on mousedown.
    const press = (input: HTMLInputElement) => {
      fireEvent.mouseDown(input, { button: 0 })
      fireEvent.click(input)
    }

    // Click on input 0 (already entered) -> focuses input 0 with text selected
    press(inputs[0]!)
    expect(document.activeElement).toBe(inputs[0])
    expect(inputs[0]?.selectionStart).toBe(0)
    expect(inputs[0]?.selectionEnd).toBe(1)

    // Click on input 1 (already entered) -> focuses input 1 with text selected
    press(inputs[1]!)
    expect(document.activeElement).toBe(inputs[1])
    expect(inputs[1]?.selectionStart).toBe(0)
    expect(inputs[1]?.selectionEnd).toBe(1)

    // Click on input 2 (first empty input) -> focuses input 2
    press(inputs[2]!)
    expect(document.activeElement).toBe(inputs[2])

    // Click on input 3 (empty after first empty) -> redirects to input 2
    press(inputs[3]!)
    expect(document.activeElement).toBe(inputs[2])
  })

  it('redirects focus to the first empty slot when a later empty slot is focused directly', () => {
    const screen = render(() => <PinInput defaultValue="12" length={4} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[3]?.focus()
    expect(document.activeElement).toBe(inputs[2])
  })

  it('focuses the last input on click when all inputs are filled by default', () => {
    const screen = render(() => <PinInput defaultValue="1234" length={4} groupSize={2} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    const separator = screen.container.querySelector<HTMLElement>(
      '[data-slot="pin-input-separator"]',
    )

    // Click on separator when all filled -> focuses last input with text selected
    fireEvent.click(separator!)
    expect(document.activeElement).toBe(inputs[3])
    expect(inputs[3]?.selectionStart).toBe(0)
    expect(inputs[3]?.selectionEnd).toBe(1)
  })

  it('renders the default value across slots', () => {
    const screen = render(() => <PinInput defaultValue="987" length={4} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    expect(inputs[0]?.value).toBe('9')
    expect(inputs[1]?.value).toBe('8')
    expect(inputs[2]?.value).toBe('7')
    expect(inputs[3]?.value).toBe('')
  })

  it('supports controlled value updates', () => {
    const [value, setValue] = createSignal('ab')
    const screen = render(() => <PinInput value={value()} length={4} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    expect(inputs[0]?.value).toBe('a')
    expect(inputs[1]?.value).toBe('b')
    expect(inputs[2]?.value).toBe('')

    flush(() => setValue('xyz'))
    expect(inputs[0]?.value).toBe('x')
    expect(inputs[1]?.value).toBe('y')
    expect(inputs[2]?.value).toBe('z')
  })

  it('typing a character advances focus to the next input', () => {
    const screen = render(() => <PinInput length={3} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]?.focus()
    fireEvent.input(inputs[0]!, { target: { value: '1' } })

    expect(inputs[0]?.value).toBe('1')
    expect(document.activeElement).toBe(inputs[1])

    fireEvent.input(inputs[1]!, { target: { value: '2' } })
    expect(inputs[1]?.value).toBe('2')
    expect(document.activeElement).toBe(inputs[2])
  })

  it('triggers onComplete when all slots are filled', () => {
    const onComplete = vi.fn<(...args: Array<any>) => void>()
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <PinInput length={3} onComplete={onComplete} onValueChange={onValueChange} />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    fireEvent.input(inputs[0]!, { target: { value: 'A' } })
    expect(onComplete).not.toHaveBeenCalled()
    expect(onValueChange).toHaveBeenCalledWith('A')

    fireEvent.input(inputs[1]!, { target: { value: 'B' } })
    expect(onComplete).not.toHaveBeenCalled()

    fireEvent.input(inputs[2]!, { target: { value: 'C' } })
    expect(onComplete).toHaveBeenCalledWith('ABC')
    expect(onValueChange).toHaveBeenCalledWith('ABC')
  })

  it('validationType="number" only accepts digits', () => {
    const screen = render(() => <PinInput validationType="number" length={3} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    expect(inputs[0]?.inputMode).toBe('numeric')
    expect(inputs[0]?.pattern).toBe(String.raw`\d{1}`)

    fireEvent.input(inputs[0]!, { target: { value: 'a' } })
    expect(inputs[0]?.value).toBe('')

    fireEvent.input(inputs[0]!, { target: { value: '5' } })
    expect(inputs[0]?.value).toBe('5')
  })

  it('mask prop renders inputs with type="password"', () => {
    const screen = render(() => <PinInput mask length={3} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>('input[type="password"]')
    expect(inputs).toHaveLength(3)
  })

  it('otp prop sets autocomplete="one-time-code" on the first input', () => {
    const screen = render(() => <PinInput otp length={3} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    expect(inputs[0]?.autocomplete).toBe('one-time-code')
    expect(inputs[1]?.autocomplete).toBe('off')
  })

  it('handles backspace on non-empty and empty inputs', () => {
    const screen = render(() => <PinInput defaultValue="123" length={3} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[2]?.focus()
    // brace-ui clears a filled slot and moves focus to the previous one
    fireEvent.keyDown(inputs[2]!, { key: 'Backspace' })
    expect(inputs[2]?.value).toBe('')
    expect(document.activeElement).toBe(inputs[1])

    // Backspace on an empty slot clears the previous slot and moves focus there
    inputs[2]?.focus()
    fireEvent.keyDown(inputs[2]!, { key: 'Backspace' })
    expect(inputs[1]?.value).toBe('')
    expect(document.activeElement).toBe(inputs[1])
  })

  it('cmd/Ctrl+Backspace clears all slots and focuses first input', () => {
    const screen = render(() => <PinInput defaultValue="123" length={3} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[2]?.focus()
    fireEvent.keyDown(inputs[2]!, { key: 'Backspace', metaKey: true })

    expect(inputs[0]?.value).toBe('')
    expect(inputs[1]?.value).toBe('')
    expect(inputs[2]?.value).toBe('')
    expect(document.activeElement).toBe(inputs[0])
  })

  // KNOWN REGRESSION: brace OTPField stores a contiguous string and cannot keep an empty middle
  // slot, so Delete in a middle slot shifts the following characters left.
  it.fails('delete key clears current slot without moving focus', () => {
    const screen = render(() => <PinInput defaultValue="123" length={3} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[1]?.focus()
    fireEvent.keyDown(inputs[1]!, { key: 'Delete' })

    expect(inputs[1]?.value).toBe('')
    expect(document.activeElement).toBe(inputs[1])
    expect(inputs[0]?.value).toBe('1')
    expect(inputs[2]?.value).toBe('3')
  })

  // KNOWN REGRESSION: brace OTPField stores a contiguous string and cannot keep an empty middle
  // slot, so Delete in a middle slot shifts the following characters left.
  it.fails('keeps a hole in a middle slot when the controlled value echoes back', () => {
    const [value, setValue] = createSignal('123')
    const screen = render(() => (
      <PinInput length={3} value={value()} onValueChange={(next) => setValue(next)} />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[1]?.focus()
    fireEvent.keyDown(inputs[1]!, { key: 'Delete' })

    expect([...inputs].map((input) => input.value)).toEqual(['1', '', '3'])
  })

  // KNOWN REGRESSION: brace OTPField stores a contiguous string and cannot keep an empty middle
  // slot, so Delete in a middle slot shifts the following characters left.
  it.fails('keeps a hole in a middle slot inside form.Field', async () => {
    const { screen } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ code: v.string() }),
          initialInput: { code: '123' },
          validate: 'submit',
        }),
      (form) => (
        <form.Form>
          <form.Field name="code">
            <PinInput length={3} validationType="number" />
          </form.Field>
        </form.Form>
      ),
    )
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    expect([...inputs].map((input) => input.value)).toEqual(['1', '2', '3'])

    inputs[1]?.focus()
    fireEvent.keyDown(inputs[1]!, { key: 'Delete' })
    await Promise.resolve()

    expect([...inputs].map((input) => input.value)).toEqual(['1', '', '3'])
  })

  it('arrow keys and Home/End navigate between inputs', () => {
    const screen = render(() => <PinInput defaultValue="1234" length={4} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]?.focus()
    expect(document.activeElement).toBe(inputs[0])

    fireEvent.keyDown(inputs[0]!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(inputs[1])

    fireEvent.keyDown(inputs[1]!, { key: 'End' })
    expect(document.activeElement).toBe(inputs[3])

    fireEvent.keyDown(inputs[3]!, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(inputs[2])

    fireEvent.keyDown(inputs[2]!, { key: 'Home' })
    expect(document.activeElement).toBe(inputs[0])
  })

  it('flips horizontal arrow navigation in RTL direction', () => {
    const screen = render(() => (
      <MoraineProvider dir="rtl">
        <PinInput defaultValue="1234" length={4} />
      </MoraineProvider>
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]?.focus()
    expect(document.activeElement).toBe(inputs[0])

    // In RTL, ArrowLeft moves forward (next slot: index 1)
    fireEvent.keyDown(inputs[0]!, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(inputs[1])

    // In RTL, ArrowRight moves backward (previous slot: index 0)
    fireEvent.keyDown(inputs[1]!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(inputs[0])
  })

  /** Presses ArrowLeft on the first slot, then ArrowRight, and returns the focused slot indexes. */
  function pressArrows(inputs: NodeListOf<HTMLInputElement>): Array<number> {
    const focused: Array<number> = []
    inputs[0]?.focus()
    fireEvent.keyDown(inputs[0]!, { key: 'ArrowLeft' })
    focused.push([...inputs].indexOf(document.activeElement as HTMLInputElement))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    focused.push([...inputs].indexOf(document.activeElement as HTMLInputElement))
    return focused
  }

  it('flips horizontal arrow navigation under <html dir="rtl"> without a provider', () => {
    const previousDir = document.documentElement.getAttribute('dir')
    document.documentElement.setAttribute('dir', 'rtl')
    try {
      const screen = render(() => <PinInput defaultValue="1234" length={4} />)
      // RTL: ArrowLeft moves to the next slot and ArrowRight back.
      expect(
        pressArrows(
          screen.container.querySelectorAll<HTMLInputElement>('[data-slot="pin-input-input"]'),
        ),
      ).toEqual([1, 0])
    } finally {
      if (previousDir === null) {
        document.documentElement.removeAttribute('dir')
      } else {
        document.documentElement.setAttribute('dir', previousDir)
      }
    }
  })

  it('flips horizontal arrow navigation inside a parent dir="rtl"', () => {
    const screen = render(() => (
      <div dir="rtl">
        <PinInput defaultValue="1234" length={4} />
      </div>
    ))
    // RTL: ArrowLeft moves to the next slot and ArrowRight back.
    expect(
      pressArrows(
        screen.container.querySelectorAll<HTMLInputElement>('[data-slot="pin-input-input"]'),
      ),
    ).toEqual([1, 0])
  })

  it('lets an explicit dir or the provider direction override an inherited RTL direction', () => {
    const screen = render(() => (
      <div dir="rtl">
        <PinInput dir="ltr" defaultValue="1234" length={4} data-testid="explicit" />
        <MoraineProvider dir="ltr">
          <PinInput defaultValue="1234" length={4} data-testid="provider" />
        </MoraineProvider>
      </div>
    ))
    for (const testId of ['explicit', 'provider']) {
      const inputs = screen
        .getByTestId(testId)
        .querySelectorAll<HTMLInputElement>('[data-slot="pin-input-input"]')
      inputs[0]?.focus()
      fireEvent.keyDown(inputs[0]!, { key: 'ArrowRight' })
      expect(document.activeElement).toBe(inputs[1])
      fireEvent.keyDown(inputs[1]!, { key: 'ArrowLeft' })
      expect(document.activeElement).toBe(inputs[0])
    }
  })

  it('arrow keys clamp navigation to the first empty slot when inputs are partially filled', () => {
    const screen = render(() => <PinInput defaultValue="12" length={4} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]?.focus()
    expect(document.activeElement).toBe(inputs[0])

    fireEvent.keyDown(inputs[0]!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(inputs[1])

    fireEvent.keyDown(inputs[1]!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(inputs[2])

    // ArrowRight on first empty slot (index 2) does not navigate into empty slot 3
    fireEvent.keyDown(inputs[2]!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(inputs[2])

    // End on index 0 navigates to the first empty slot (index 2), not index 3
    fireEvent.keyDown(inputs[0]!, { key: 'End' })
    expect(document.activeElement).toBe(inputs[2])
  })

  it('paste distributes characters across inputs and keeps dashes for text validation', () => {
    const onComplete = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <PinInput length={7} onComplete={onComplete} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]?.focus()
    fireEvent.paste(inputs[0]!, {
      clipboardData: {
        getData: () => '123-456',
      },
    })

    expect([...inputs].map((input) => input.value).join('')).toBe('123-456')
    expect(onComplete).toHaveBeenCalledWith('123-456')
  })

  it('paste drops dashes and reports them through onValueInvalid for numeric validation', () => {
    const onComplete = vi.fn<(...args: Array<any>) => void>()
    const onValueInvalid = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <PinInput
        length={6}
        validationType="number"
        onComplete={onComplete}
        onValueInvalid={onValueInvalid}
      />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]?.focus()
    fireEvent.paste(inputs[0]!, {
      clipboardData: {
        getData: () => '123-456',
      },
    })

    expect([...inputs].map((input) => input.value).join('')).toBe('123456')
    expect(onComplete).toHaveBeenCalledWith('123456')
    expect(onValueInvalid).toHaveBeenCalledWith({ value: '-', reason: 'patternMismatch' })
  })

  it('renders one default separator for a 6-slot pin with a numeric step', () => {
    const screen = render(() => <PinInput length={6} groupSize={3} />)
    const separators = screen.container.querySelectorAll('[data-slot="pin-input-separator"]')
    expect(separators).toHaveLength(1)
    expect(separators[0]?.textContent).toBe('-')
  })

  it('renders separators at specified positions with sizes array', () => {
    const screen = render(() => <PinInput length={7} groupSize={[3, 1, 3]} />)
    const separators = screen.container.querySelectorAll('[data-slot="pin-input-separator"]')
    expect(separators).toHaveLength(2)
  })

  it('renders custom separator', () => {
    const screen = render(() => (
      <PinInput
        length={6}
        groupSize={3}
        separator={(props) => <span class="custom-sep">#{props.index}</span>}
      />
    ))
    const customSep = screen.container.querySelector('.custom-sep')
    expect(customSep).not.toBeNull()
    expect(customSep?.textContent).toBe('#2')
  })

  it('emits focus and blur only when entering or leaving the group', () => {
    const onFocus = vi.fn<(...args: Array<any>) => void>()
    const onBlur = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <PinInput length={3} onFocus={onFocus} onBlur={onBlur} />)
    const root = screen.container.querySelector<HTMLElement>('[data-slot="pin-input"]')!
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    // Focus enters from outside
    fireEvent.focusIn(root, { relatedTarget: null })
    expect(onFocus).toHaveBeenCalledTimes(1)

    // Move focus between input 0 and input 1 (inside group)
    fireEvent.focusOut(root, { relatedTarget: inputs[1] })
    expect(onBlur).not.toHaveBeenCalled()

    fireEvent.focusIn(root, { relatedTarget: inputs[0] })
    expect(onFocus).toHaveBeenCalledTimes(1)

    // Focus leaves group entirely
    fireEvent.focusOut(root, { relatedTarget: document.body })
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  it('calls onFocusIn and onFocusOut for every move between slots', () => {
    const onFocusIn = vi.fn<(...args: Array<any>) => void>()
    const onFocusOut = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <PinInput length={3} onFocusIn={onFocusIn} onFocusOut={onFocusOut} />
    ))
    const root = screen.container.querySelector<HTMLElement>('[data-slot="pin-input"]')!
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    fireEvent.focusIn(root, { relatedTarget: null })
    fireEvent.focusOut(root, { relatedTarget: inputs[1] })
    fireEvent.focusIn(root, { relatedTarget: inputs[0] })
    fireEvent.focusOut(root, { relatedTarget: document.body })

    expect(onFocusIn).toHaveBeenCalledTimes(2)
    expect(onFocusOut).toHaveBeenCalledTimes(2)
  })

  it('renders hidden input with form name', () => {
    const screen = render(() => <PinInput name="verification_code" defaultValue="123" length={4} />)
    const hidden = screen.container.querySelector<HTMLInputElement>(
      'input[name="verification_code"]',
    )
    expect(hidden).not.toBeNull()
    expect(hidden?.type).toBe('text')
    expect(hidden?.getAttribute('aria-hidden')).toBe('true')
    expect(hidden?.name).toBe('verification_code')
    expect(hidden?.value).toBe('123')
  })

  it('disabled state disables all inputs', () => {
    const screen = render(() => <PinInput disabled length={3} />)
    const root = screen.container.querySelector('[data-slot="pin-input"]')
    expect(root?.getAttribute('data-disabled')).toBe('')

    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    expect(inputs[0]?.disabled).toBe(true)
    expect(inputs[1]?.disabled).toBe(true)
    expect(inputs[2]?.disabled).toBe(true)
  })

  it('supports custom classes and styles', () => {
    const screen = render(() => (
      <PinInput
        classes={{ root: 'custom-root', input: 'custom-input', separator: 'custom-separator' }}
        styles={{ root: { 'margin-top': '10px' } }}
        groupSize={2}
        length={4}
      />
    ))
    const root = screen.container.querySelector('[data-slot="pin-input"]')!
    expect(root.className).toContain('custom-root')
    expect(root.getAttribute('style')).toContain('margin-top: 10px')

    const input = screen.container.querySelector('[data-slot="pin-input-input"]')!
    expect(input.className).toContain('custom-input')

    const separator = screen.container.querySelector('[data-slot="pin-input-separator"]')!
    expect(separator.className).toContain('custom-separator')
  })

  it('integrates with form.Field and createForm', async () => {
    let submitted = ''
    const { screen } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({
            code: v.pipe(
              v.string('Verification code is required'),
              v.length(4, 'Verification code must be 4 digits'),
              v.regex(/^\d+$/, 'Verification code must contain digits only'),
            ),
          }),
          initialInput: { code: '' },
          validate: 'submit',
        }),
      (form) => (
        <form.Form
          onSubmit={(output) => {
            submitted = output.code
          }}
        >
          <form.Field name="code" label="Verification code" required>
            <PinInput length={4} validationType="number" />
          </form.Field>
          <button type="submit">Verify</button>
        </form.Form>
      ),
    )

    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    expect(inputs).toHaveLength(4)

    // Type digits one by one
    inputs[0]?.focus()
    fireEvent.input(inputs[0]!, { target: { value: '1' } })
    expect(inputs[0]?.value).toBe('1')
    expect(document.activeElement).toBe(inputs[1])

    fireEvent.input(inputs[1]!, { target: { value: '2' } })
    expect(inputs[1]?.value).toBe('2')
    expect(document.activeElement).toBe(inputs[2])

    fireEvent.input(inputs[2]!, { target: { value: '3' } })
    expect(inputs[2]?.value).toBe('3')
    expect(document.activeElement).toBe(inputs[3])

    fireEvent.input(inputs[3]!, { target: { value: '4' } })
    expect(inputs[3]?.value).toBe('4')

    // Submit form
    const submitBtn = screen.getByRole('button', { name: 'Verify' })
    fireEvent.click(submitBtn)
    await waitFor(() => expect(submitted).toBe('1234'))
  })

  it('distributes multi-character typed/autofilled value across slots in onInput', () => {
    const screen = render(() => <PinInput length={4} validationType="number" />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]?.focus()
    fireEvent.input(inputs[0]!, { target: { value: '1234' } })

    expect(inputs[0]?.value).toBe('1')
    expect(inputs[1]?.value).toBe('2')
    expect(inputs[2]?.value).toBe('3')
    expect(inputs[3]?.value).toBe('4')
    expect(document.activeElement).toBe(inputs[3])
  })

  it('associates Field label and description with the group and inputs', () => {
    const screen = render(() => (
      <Field label="Verification code" description="Enter the 4-digit code.">
        <PinInput length={4} />
      </Field>
    ))

    const label = screen.container.querySelector('label')!
    const description = screen.container.querySelector('[data-slot="field-description"]')!
    const root = screen.container.querySelector('[data-slot="pin-input"]')!
    const inputs = screen.container.querySelectorAll('[data-slot="pin-input-input"]')

    // The group is labelled through aria-labelledby, and the label targets the first slot.
    expect(label.getAttribute('for')).toBe(inputs[0]?.id)
    expect(inputs[0]?.id).toBeTruthy()
    expect(root.getAttribute('aria-labelledby')).toBe(label.id)
    expect(root.getAttribute('aria-describedby')).toBe(description.id)
    expect(inputs[0]?.getAttribute('aria-describedby')).toBe(description.id)
    expect(inputs[3]?.getAttribute('aria-describedby')).toBe(description.id)
  })

  it('uses the control id for the first slot so a Field label focuses the input', () => {
    const screen = render(() => (
      <Field label="Code">
        <PinInput id="otp" length={3} defaultValue="1" />
      </Field>
    ))
    const label = screen.container.querySelector('label')!
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    expect(inputs[0]?.id).toBe('otp')
    // Later slots derive their ids from the control id (`otp-2` for the second slot).
    expect(inputs[1]?.id).toBe('otp-2')
    expect(label.getAttribute('for')).toBe('otp')
  })

  it('form reset restores the default value without firing value callbacks', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <form>
        <PinInput name="code" defaultValue="12" length={4} onValueChange={onValueChange} />
      </form>
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    const form = screen.container.querySelector('form')!

    inputs[0]!.focus()
    fireEvent.input(inputs[0]!, { target: { value: '9' } })
    expect(inputs[0]?.value).toBe('9')
    onValueChange.mockClear()

    form.reset()
    await waitFor(() => expect(inputs[0]?.value).toBe('1'))
    expect(inputs[1]?.value).toBe('2')
    expect(inputs[2]?.value).toBe('')
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it('form reset keeps the controlled value without firing value callbacks', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <form>
        <PinInput name="code" value="1234" length={4} onValueChange={onValueChange} />
      </form>
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    const form = screen.container.querySelector('form')!

    form.reset()
    await waitFor(() => expect(inputs[0]?.value).toBe('1'))
    expect(inputs[3]?.value).toBe('4')
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it('restores the input value when a controlled update is not accepted', () => {
    const screen = render(() => <PinInput value="1234" length={4} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]!.focus()
    fireEvent.input(inputs[0]!, { target: { value: '9' } })
    expect(inputs[0]?.value).toBe('1')

    fireEvent.input(inputs[0]!, { target: { value: '99' } })
    expect(inputs[0]?.value).toBe('1')
  })

  it('controlled value keeps the form store in sync with the prop', async () => {
    let submitted = ''
    const { screen } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ code: v.string() }),
          initialInput: { code: '' },
          validate: 'submit',
        }),
      (form) => (
        <form.Form
          onSubmit={(output) => {
            submitted = output.code
          }}
        >
          <form.Field name="code" label="Code">
            <PinInput length={4} value="1234" />
          </form.Field>
          <button type="submit">Submit</button>
        </form.Form>
      ),
    )

    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    inputs[0]!.focus()
    fireEvent.input(inputs[0]!, { target: { value: '9' } })
    expect(inputs[0]?.value).toBe('1')

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(submitted).toBe('1234'))
  })

  it('ignores non-primary mouse buttons on inputs', () => {
    const screen = render(() => <PinInput defaultValue="12" length={4} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]!.focus()
    fireEvent.mouseDown(inputs[3]!, { button: 2 })
    expect(document.activeElement).toBe(inputs[0])
  })

  it('buffers IME composition and commits once on compositionend', () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <PinInput length={4} validationType="alphanumeric" onValueChange={onValueChange} />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]!.focus()
    fireEvent.compositionStart(inputs[0]!)

    // Intermediate composition text stays in the DOM but is not committed.
    fireEvent.input(inputs[0]!, { target: { value: 'd' } })
    fireEvent.input(inputs[0]!, { target: { value: 'dd' } })
    fireEvent.input(inputs[0]!, { target: { value: 'ddd' } })
    expect(onValueChange).not.toHaveBeenCalled()
    expect(inputs[0]?.value).toBe('ddd')

    fireEvent.compositionEnd(inputs[0]!, { target: { value: 'ddd' } })

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith('ddd')
    expect([...inputs].map((input) => input.value)).toEqual(['d', 'd', 'd', ''])
    expect(document.activeElement).toBe(inputs[3])
  })

  it('ignores keyboard commands while a composition is buffered', () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <PinInput
        defaultValue="12"
        length={4}
        validationType="alphanumeric"
        onValueChange={onValueChange}
      />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[2]!.focus()
    fireEvent.compositionStart(inputs[2]!)
    fireEvent.input(inputs[2]!, { target: { value: 'a' } })

    fireEvent.keyDown(inputs[2]!, { key: 'Backspace' })
    expect(onValueChange).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(inputs[2])
    expect([...inputs].map((input) => input.value)).toEqual(['1', '2', 'a', ''])

    fireEvent.compositionEnd(inputs[2]!, { target: { value: '' } })
    expect(onValueChange).not.toHaveBeenCalled()
    expect([...inputs].map((input) => input.value)).toEqual(['1', '2', '', ''])
  })

  it('commits each input during IME composition on Android', () => {
    const userAgentSpy = vi
      .spyOn(window.navigator, 'userAgent', 'get')
      .mockReturnValue('Mozilla/5.0 (Linux; Android 10)')

    try {
      const onValueChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <PinInput length={3} validationType="alphanumeric" onValueChange={onValueChange} />
      ))
      const inputs = screen.container.querySelectorAll<HTMLInputElement>(
        '[data-slot="pin-input-input"]',
      )

      inputs[0]!.focus()
      fireEvent.compositionStart(inputs[0]!)
      fireEvent.input(inputs[0]!, { target: { value: 'a' } })

      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(document.activeElement).toBe(inputs[1])

      fireEvent.compositionEnd(inputs[0]!)
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect([...inputs].map((input) => input.value)).toEqual(['a', '', ''])
    } finally {
      userAgentSpy.mockRestore()
    }
  })

  it('distributes autofilled text entered through the hidden input', () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const onValueInvalid = vi.fn<(...args: Array<any>) => void>()
    const onComplete = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <PinInput
        name="code"
        length={6}
        validationType="number"
        onValueChange={onValueChange}
        onValueInvalid={onValueInvalid}
        onComplete={onComplete}
      />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    const hidden = screen.container.querySelector<HTMLInputElement>('input[name="code"]')!

    fireEvent.input(hidden, { target: { value: '12a34b56' } })

    expect([...inputs].map((input) => input.value)).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(hidden.value).toBe('123456')
    expect(document.activeElement).toBe(inputs[5])
    expect(onValueChange).toHaveBeenCalledWith('123456')
    expect(onValueInvalid).toHaveBeenCalledWith({ value: 'ab', reason: 'patternMismatch' })
    expect(onComplete).toHaveBeenCalledWith('123456')
  })

  it('clears slots and moves focus to the first slot when hidden input autofill is cleared', async () => {
    const screen = render(() => <PinInput name="code" length={4} validationType="number" />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    const hidden = screen.container.querySelector<HTMLInputElement>('input[name="code"]')!

    fireEvent.input(hidden, { target: { value: '1234' } })
    expect(document.activeElement).toBe(inputs[3])

    fireEvent.input(hidden, { target: { value: '' } })
    expect([...inputs].map((input) => input.value)).toEqual(['', '', '', ''])
    await waitFor(() => expect(document.activeElement).toBe(inputs[0]))
  })

  it('redirects hidden input focus to the first slot (brace-ui)', () => {
    const screen = render(() => <PinInput name="code" length={4} defaultValue="12" />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    const hidden = screen.container.querySelector<HTMLInputElement>('input[name="code"]')!

    hidden.focus()
    expect(document.activeElement).toBe(inputs[0])
  })

  it('carries native validation attributes on the hidden input', () => {
    const screen = render(() => (
      <PinInput name="code" length={4} validationType="number" required otp />
    ))
    const hidden = screen.container.querySelector<HTMLInputElement>('input[name="code"]')!

    expect(hidden.minLength).toBe(4)
    expect(hidden.maxLength).toBe(4)
    expect(hidden.pattern).toBe(String.raw`\d{4}`)
    expect(hidden.required).toBe(true)
    expect(hidden.inputMode).toBe('numeric')
    expect(hidden.autocomplete).toBe('one-time-code')
    expect(hidden.tabIndex).toBe(-1)
  })

  it('renders exactly one hidden input and observes its invalid event without a name', () => {
    const screen = render(() => <PinInput length={4} required />)
    const hidden = screen.container.querySelectorAll<HTMLInputElement>('input[aria-hidden="true"]')
    expect(hidden).toHaveLength(1)
    const root = screen.container.querySelector('[data-slot="pin-input"]')!

    const invalidEvent = new Event('invalid', { cancelable: true })
    hidden[0]!.dispatchEvent(invalidEvent)

    flush()
    expect(invalidEvent.defaultPrevented).toBe(true)
    expect(root.getAttribute('data-invalid')).toBe('')
  })

  it('observes invalid on a hidden input that brace-ui re-rendered after mount', () => {
    const screen = render(() => <PinInput length={4} required />)
    const root = screen.container.querySelector('[data-slot="pin-input"]')!
    const original = screen.container.querySelector<HTMLInputElement>('input[aria-hidden="true"]')!
    // Replace the element the way a brace-ui re-render would. A listener bound to the first
    // element at mount (the old `nextElementSibling` lookup) never sees events from the new one.
    const replacement = original.cloneNode() as HTMLInputElement
    original.replaceWith(replacement)

    const invalidEvent = new Event('invalid', { cancelable: true })
    replacement.dispatchEvent(invalidEvent)

    flush()
    expect(invalidEvent.defaultPrevented).toBe(true)
    expect(root.getAttribute('data-invalid')).toBe('')
  })

  it('handles native invalid event on hidden input and focuses visible input', () => {
    const screen = render(() => (
      <PinInput name="code" length={4} validationType="number" required />
    ))
    const hidden = screen.container.querySelector<HTMLInputElement>('input[name="code"]')!
    const root = screen.container.querySelector('[data-slot="pin-input"]')!
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    const invalidEvent = new Event('invalid', { cancelable: true })
    hidden.dispatchEvent(invalidEvent)

    flush()
    expect(invalidEvent.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(inputs[0])
    expect(root.getAttribute('data-invalid')).toBe('')
    expect(inputs[0]?.getAttribute('aria-invalid')).toBe('true')

    fireEvent.input(inputs[0]!, { target: { value: '1' } })
    expect(root.getAttribute('data-invalid')).toBeNull()
    expect(inputs[0]?.getAttribute('aria-invalid')).toBeNull()
  })

  it.each([
    ['disabled', { disabled: true }],
    ['readOnly', { readOnly: true }],
  ])('ignores hidden input autofill when %s', (_name, props) => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <PinInput
        name="code"
        length={4}
        validationType="number"
        onValueChange={onValueChange}
        {...props}
      />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    const hidden = screen.container.querySelector<HTMLInputElement>('input[name="code"]')!

    fireEvent.input(hidden, { target: { value: '1234' } })

    expect([...inputs].map((input) => input.value)).toEqual(['', '', '', ''])
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it('autoSubmit submits the owning form when the value completes', () => {
    const handleSubmit = vi.fn<(event: SubmitEvent) => any>((event) => {
      event.preventDefault()
    })
    const screen = render(() => (
      <form onSubmit={handleSubmit}>
        <PinInput name="code" length={4} validationType="number" autoSubmit />
      </form>
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    fireEvent.input(inputs[0]!, { target: { value: '1234' } })
    expect(handleSubmit).toHaveBeenCalledTimes(1)
  })

  it('autoSubmit does not submit while the value is incomplete', () => {
    const handleSubmit = vi.fn<(event: SubmitEvent) => any>((event) => {
      event.preventDefault()
    })
    const screen = render(() => (
      <form onSubmit={handleSubmit}>
        <PinInput name="code" length={4} validationType="number" autoSubmit />
      </form>
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    fireEvent.input(inputs[0]!, { target: { value: '123' } })
    expect(handleSubmit).not.toHaveBeenCalled()
  })

  it('does not fire onComplete while a controlled completion is not applied', () => {
    const onComplete = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <PinInput value="12" length={4} validationType="number" onComplete={onComplete} />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[2]!.focus()
    fireEvent.input(inputs[2]!, { target: { value: '34' } })

    expect([...inputs].map((input) => input.value)).toEqual(['1', '2', '', ''])
    expect(onComplete).not.toHaveBeenCalled()
  })

  it('fires onComplete once a controlled completion is applied', () => {
    const [value, setValue] = createSignal<string>('12')
    const onComplete = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <PinInput
        value={value()}
        onValueChange={(next) => setValue(next)}
        length={4}
        validationType="number"
        onComplete={onComplete}
      />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[2]!.focus()
    fireEvent.input(inputs[2]!, { target: { value: '34' } })

    expect(onComplete).toHaveBeenCalledWith('1234')
  })

  it('does not fire onComplete for externally applied controlled values', () => {
    const [value, setValue] = createSignal<string>('12')
    const onComplete = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <PinInput value={value()} length={4} validationType="number" onComplete={onComplete} />
    ))

    flush(() => setValue('1234'))
    expect(onComplete).not.toHaveBeenCalled()
  })

  it('keeps focus in place when a controlled update is not applied', () => {
    const screen = render(() => <PinInput value="12" length={4} validationType="number" />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[2]!.focus()
    fireEvent.input(inputs[2]!, { target: { value: '3' } })

    expect(inputs[2]?.value).toBe('')
    expect(document.activeElement).toBe(inputs[2])
  })

  it('fires onComplete again when a complete paste reconfirms the value', () => {
    const onComplete = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <PinInput defaultValue="1234" length={4} onComplete={onComplete} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]!.focus()
    fireEvent.paste(inputs[0]!, { clipboardData: { getData: () => '1234' } })

    expect(onComplete).toHaveBeenCalledWith('1234')
  })

  it('reports refused characters via onValueInvalid', () => {
    const onValueInvalid = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <PinInput length={4} validationType="number" onValueInvalid={onValueInvalid} />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]!.focus()
    fireEvent.input(inputs[0]!, { target: { value: 'a' } })
    expect(onValueInvalid).toHaveBeenLastCalledWith({ value: 'a', reason: 'patternMismatch' })
    expect(inputs[0]?.value).toBe('')

    fireEvent.paste(inputs[0]!, { clipboardData: { getData: () => '1a23' } })
    expect(onValueInvalid).toHaveBeenLastCalledWith({ value: 'a', reason: 'patternMismatch' })
    expect([...inputs].map((input) => input.value)).toEqual(['1', '2', '3', ''])
    expect(onValueInvalid).toHaveBeenCalledTimes(2)
  })

  it('reports pasted text longer than the pin as tooLong', () => {
    const onValueInvalid = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <PinInput length={4} validationType="number" onValueInvalid={onValueInvalid} />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    fireEvent.paste(inputs[0]!, { clipboardData: { getData: () => '12a345' } })
    expect(onValueInvalid).toHaveBeenNthCalledWith(1, { value: 'a', reason: 'patternMismatch' })
    expect(onValueInvalid).toHaveBeenNthCalledWith(2, { value: '5', reason: 'tooLong' })
    expect([...inputs].map((input) => input.value)).toEqual(['1', '2', '3', '4'])
  })

  it('normalizeValue transforms entered and external values before filtering', () => {
    const screen = render(() => (
      <PinInput
        length={4}
        validationType="alphanumeric"
        normalizeValue={(value) => value.toUpperCase()}
      />
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    fireEvent.input(inputs[0]!, { target: { value: 'ab' } })
    expect(inputs[0]?.value).toBe('A')
    expect(inputs[1]?.value).toBe('B')

    const initial = render(() => (
      <PinInput
        length={4}
        validationType="alphanumeric"
        defaultValue="abcd"
        normalizeValue={(value) => value.toUpperCase()}
      />
    ))
    const initialInputs = initial.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    expect([...initialInputs].map((input) => input.value)).toEqual(['A', 'B', 'C', 'D'])
  })

  it('inputMode overrides the validation-derived inputMode', () => {
    const screen = render(() => <PinInput length={3} validationType="number" inputMode="tel" />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    expect(inputs[0]?.inputMode).toBe('tel')
  })

  it('exposes a single tab stop on the focused or first editable slot', () => {
    const screen = render(() => <PinInput length={4} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    expect([...inputs].map((input) => input.tabIndex)).toEqual([0, -1, -1, -1])

    inputs[0]!.focus()
    fireEvent.input(inputs[0]!, { target: { value: '1' } })

    expect([...inputs].map((input) => input.tabIndex)).toEqual([-1, 0, -1, -1])
  })

  it('marks root and slots with filled, focused, and complete data attributes', () => {
    const screen = render(() => <PinInput length={3} defaultValue="12" />)
    const root = screen.container.querySelector('[data-slot="pin-input"]')!
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    expect(root.hasAttribute('data-filled')).toBe(true)
    expect(root.hasAttribute('data-complete')).toBe(false)
    expect(inputs[0]?.hasAttribute('data-filled')).toBe(true)
    expect(inputs[2]?.hasAttribute('data-filled')).toBe(false)

    inputs[0]!.focus()
    flush()
    expect(root.hasAttribute('data-focused')).toBe(true)

    fireEvent.input(inputs[2]!, { target: { value: '3' } })
    expect(root.hasAttribute('data-complete')).toBe(true)
    expect(inputs[2]?.hasAttribute('data-complete')).toBe(true)
    expect(inputs[2]?.hasAttribute('data-filled')).toBe(true)

    // Completing the code from the last slot moves focus there; blur whichever slot holds it.
    ;(document.activeElement as HTMLElement).blur()
    flush()
    expect(root.hasAttribute('data-focused')).toBe(false)
  })

  it('arrowUp and ArrowDown move focus to the field boundaries', () => {
    const screen = render(() => <PinInput defaultValue="1234" length={6} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[1]!.focus()
    fireEvent.keyDown(inputs[1]!, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(inputs[0])

    fireEvent.keyDown(inputs[0]!, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(inputs[4])
  })

  it('rejects whitespace characters', () => {
    const screen = render(() => <PinInput length={4} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]!.focus()
    fireEvent.input(inputs[0]!, { target: { value: ' ' } })
    expect(inputs[0]?.value).toBe('')
  })

  it('ctrl+Alt+ArrowLeft navigates one slot instead of the boundary', () => {
    const screen = render(() => <PinInput defaultValue="1234" length={6} />)
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[3]!.focus()
    fireEvent.keyDown(inputs[3]!, { key: 'ArrowLeft', ctrlKey: true, altKey: true })
    expect(document.activeElement).toBe(inputs[2])
  })

  it('associates slot inputs with an external form via the form prop', () => {
    const screen = render(() => (
      <>
        <form id="external-form" />
        <PinInput name="code" form="external-form" length={3} />
      </>
    ))
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )
    const hidden = screen.container.querySelector<HTMLInputElement>('input[name="code"]')!

    expect(inputs[0]?.getAttribute('form')).toBe('external-form')
    expect(hidden.getAttribute('form')).toBe('external-form')
  })

  it('validates on change inside form.Field with validate change', async () => {
    const { screen } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ code: v.pipe(v.string(), v.length(4, 'Enter 4 digits.')) }),
          initialInput: { code: '' },
          validate: 'change',
        }),
      (form) => (
        <form.Form>
          <form.Field name="code">
            <PinInput length={4} />
          </form.Field>
        </form.Form>
      ),
    )
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]!.focus()
    fireEvent.input(inputs[0]!, { target: { value: '1' } })

    await waitFor(() => expect(screen.getByText('Enter 4 digits.')).not.toBeNull())
  })

  it('focuses the first empty slot when submitting an invalid form with a partial value', async () => {
    const { screen } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ code: v.pipe(v.string(), v.length(4, 'Enter 4 digits.')) }),
          initialInput: { code: '12' },
        }),
      (form) => (
        <form.Form>
          <form.Field name="code">
            <PinInput length={4} />
          </form.Field>
        </form.Form>
      ),
    )
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    fireEvent.submit(screen.container.querySelector('form')!)

    await waitFor(() => expect(document.activeElement).toBe(inputs[2]))
  })

  it('focuses the last slot when submitting an invalid form with every slot filled', async () => {
    const { screen } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ code: v.pipe(v.string(), v.regex(/^0+$/, 'Use zeros only.')) }),
          initialInput: { code: '1234' },
        }),
      (form) => (
        <form.Form>
          <form.Field name="code">
            <PinInput length={4} />
          </form.Field>
        </form.Form>
      ),
    )
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    fireEvent.submit(screen.container.querySelector('form')!)

    await waitFor(() => expect(document.activeElement).toBe(inputs[3]))
  })

  it('moves invalid focus to the first empty slot when focus starts in a filled slot', async () => {
    const { screen } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ code: v.pipe(v.string(), v.length(4, 'Enter 4 digits.')) }),
          initialInput: { code: '12' },
        }),
      (form) => (
        <form.Form>
          <form.Field name="code">
            <PinInput length={4} defaultValue="12" />
          </form.Field>
        </form.Form>
      ),
    )
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="pin-input-input"]',
    )

    inputs[0]!.focus()
    expect(document.activeElement).toBe(inputs[0])

    fireEvent.submit(screen.container.querySelector('form')!)

    await waitFor(() => expect(document.activeElement).toBe(inputs[2]))
  })
})

describe('pinInput combined scenarios', () => {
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
    expect(onValueInvalid).toHaveBeenLastCalledWith({ value: '5', reason: 'tooLong' })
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
