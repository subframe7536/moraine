import { getInput, setInput } from '@formisch/solid/v2'
import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import * as v from 'valibot'
import { describe, expect, vi, it } from 'vitest'

import { renderWithOwner } from '../../test-util/owner-render'
import { Field } from '../field'
import { FieldProvider } from '../field/field-context'
import type { FieldBinding } from '../field/field-context'
import { createForm } from '../form'

import { RadioGroup } from './radio-group'
function isChecked(radio: Element): boolean {
  return radio.getAttribute('aria-checked') === 'true'
}

/** The hidden native input brace-ui renders right after a radio control. */
function hiddenInputOf(radio: Element): HTMLInputElement {
  return radio.nextElementSibling as HTMLInputElement
}

describe('radioGroup', () => {
  it('forwards root ref', () => {
    let rootEl: HTMLDivElement | undefined
    render(() => <RadioGroup ref={(el) => (rootEl = el)} items={['A', 'B']} />)
    expect(rootEl).toBeInstanceOf(HTMLDivElement)
    expect(rootEl?.getAttribute('data-slot')).toBe('radio-group')
  })

  it('names the radiogroup by the Field label and describes it by the Field description', () => {
    const screen = render(() => (
      <Field label="Plan" description="Select one plan">
        <RadioGroup items={['Basic', 'Pro']} />
      </Field>
    ))

    const group = screen.getByRole('radiogroup', { name: 'Plan' })
    const description = screen.getByText('Select one plan')

    expect(screen.getByRole('radio', { name: 'Basic' })).not.toBeNull()
    expect(screen.getByRole('radio', { name: 'Pro' })).not.toBeNull()
    expect(group.getAttribute('aria-describedby')).toContain(description.id)
  })

  it('keeps item elements when items are replaced with equivalent objects', () => {
    const [items, setItems] = createSignal([
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ])
    const screen = render(() => <RadioGroup items={items()} />)
    const first = screen.getByRole('radio', { name: 'A' })

    setItems([
      { value: 'a', label: 'A2' },
      { value: 'b', label: 'B' },
    ])
    flush()

    expect(screen.getByRole('radio', { name: 'A2' })).toBe(first)
  })

  it('names the radiogroup by its legend', () => {
    const screen = render(() => (
      <RadioGroup legend="Visibility" items={['Public', 'Private']} required />
    ))

    const group = screen.getByRole('radiogroup', { name: 'Visibility' })
    const legend = screen.container.querySelector('[data-slot="radio-group-legend"]')!

    expect(group.tagName).toBe('FIELDSET')
    expect(group.getAttribute('aria-labelledby')).toBe(legend.id)
  })

  it('exposes required, disabled and readonly state through aria and data attributes', () => {
    const disabledScreen = render(() => <RadioGroup required disabled items={['Basic', 'Pro']} />)
    const disabledGroup = disabledScreen.getByRole('radiogroup')
    const disabledRadio = disabledScreen.getByRole('radio', { name: 'Basic' })
    const disabledControl = disabledScreen.container.querySelector(
      '[data-slot="radio-group-control"]',
    )
    const disabledItem = disabledScreen.container.querySelector('[data-slot="radio-group-item"]')

    expect(disabledGroup.getAttribute('aria-required')).toBe('true')
    expect(disabledGroup.getAttribute('aria-disabled')).toBe('true')
    expect(disabledGroup.getAttribute('data-required')).toBe('')
    expect(disabledGroup.getAttribute('data-disabled')).toBe('')
    expect(hiddenInputOf(disabledRadio).required).toBe(true)
    expect(hiddenInputOf(disabledRadio).disabled).toBe(true)
    expect(disabledRadio.getAttribute('aria-required')).toBe('true')
    expect(disabledRadio.getAttribute('aria-disabled')).toBe('true')
    expect(disabledControl?.getAttribute('data-required')).toBe('')
    expect(disabledControl?.getAttribute('data-disabled')).toBe('')
    expect(disabledItem?.getAttribute('data-disabled')).toBe('')

    disabledScreen.unmount()

    const readOnlyScreen = render(() => <RadioGroup readOnly items={['Basic']} />)
    const readOnlyGroup = readOnlyScreen.getByRole('radiogroup')
    const readOnlyRadio = readOnlyScreen.getByRole('radio', { name: 'Basic' })

    expect(readOnlyGroup.getAttribute('aria-readonly')).toBe('true')
    expect(readOnlyGroup.getAttribute('data-readonly')).toBe('')
    expect(hiddenInputOf(readOnlyRadio).readOnly).toBe(true)
    expect(readOnlyRadio.getAttribute('aria-readonly')).toBe('true')
  })

  it('maps object items using default value/label/description fields', () => {
    const items = [{ value: 'pro', label: 'Pro', description: 'Best value' }]
    const screen = render(() => <RadioGroup items={items} />)

    const input = screen.container.querySelector('[data-slot="radio-group-input"]')
    expect(input?.getAttribute('value')).toBe('pro')
    expect(screen.getByText('Best value')).not.toBeNull()
  })

  it('associates the hidden inputs with an external form through the form prop', () => {
    const screen = render(() => (
      <>
        <form id="external-form" />
        <RadioGroup form="external-form" name="plan" items={['A', 'B']} />
      </>
    ))

    const externalForm = screen.container.querySelector<HTMLFormElement>('#external-form')!
    const inputs = screen.container.querySelectorAll<HTMLInputElement>(
      '[data-slot="radio-group-input"]',
    )

    expect(inputs.length).toBe(2)
    for (const input of inputs) {
      expect(input.getAttribute('form')).toBe('external-form')
      expect(input.form).toBe(externalForm)
    }
  })

  it('resets selection when the associated external form resets', async () => {
    const screen = render(() => (
      <>
        <form id="external-form" />
        <RadioGroup form="external-form" name="plan" defaultValue="A" items={['A', 'B']} />
      </>
    ))
    const externalForm = screen.container.querySelector<HTMLFormElement>('#external-form')!
    const radioA = screen.getByRole('radio', { name: 'A' })
    const radioB = screen.getByRole('radio', { name: 'B' })

    fireEvent.click(radioB)
    expect(new FormData(externalForm).getAll('plan')).toEqual(['B'])

    externalForm.reset()
    await Promise.resolve()

    expect(isChecked(radioA)).toBe(true)
    expect(isChecked(radioB)).toBe(false)
    expect(new FormData(externalForm).getAll('plan')).toEqual(['A'])
  })

  it('supports uncontrolled selection changes', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <RadioGroup items={['A', 'B']} defaultValue="A" onValueChange={onChange} />
    ))

    const radioA = screen.getByRole('radio', { name: 'A' })
    const radioB = screen.getByRole('radio', { name: 'B' })

    expect(isChecked(radioA)).toBe(true)
    expect(isChecked(radioB)).toBe(false)

    fireEvent.click(radioB)

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith('B')
    expect(isChecked(radioB)).toBe(true)
  })

  it('changes selection with arrow keys', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <RadioGroup items={['A', 'B', 'C']} defaultValue="A" onValueChange={onChange} />
    ))

    const radioA = screen.getByRole('radio', { name: 'A' })
    const radioB = screen.getByRole('radio', { name: 'B' })
    const radioC = screen.getByRole('radio', { name: 'C' })

    radioA.focus()

    fireEvent.keyDown(radioA, { key: 'ArrowDown' })
    expect(isChecked(radioB)).toBe(true)

    fireEvent.keyDown(radioB, { key: 'ArrowDown' })
    expect(isChecked(radioC)).toBe(true)

    fireEvent.keyDown(radioC, { key: 'ArrowUp' })
    expect(isChecked(radioB)).toBe(true)
    expect(onChange).toHaveBeenCalledWith('B')
    expect(onChange).toHaveBeenCalledWith('C')
  })

  it('moves focus without selecting on Shift+Arrow and Home/End', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <RadioGroup items={['A', 'B', 'C']} defaultValue="A" onValueChange={onChange} />
    ))

    const radioA = screen.getByRole('radio', { name: 'A' })
    const radioB = screen.getByRole('radio', { name: 'B' })
    const radioC = screen.getByRole('radio', { name: 'C' })

    radioA.focus()

    fireEvent.keyDown(radioA, { key: 'ArrowDown', shiftKey: true })
    expect(document.activeElement).toBe(radioB)
    expect(isChecked(radioA)).toBe(true)
    expect(isChecked(radioB)).toBe(false)

    fireEvent.keyDown(radioB, { key: 'End' })
    expect(document.activeElement).toBe(radioC)
    expect(isChecked(radioC)).toBe(false)

    fireEvent.keyDown(radioC, { key: 'Home' })
    expect(document.activeElement).toBe(radioA)
    expect(isChecked(radioA)).toBe(true)
    expect(onChange).not.toHaveBeenCalled()

    fireEvent.keyDown(radioA, { key: 'ArrowDown' })
    expect(isChecked(radioB)).toBe(true)
    expect(onChange).toHaveBeenCalledWith('B')
  })

  it('does not wrap selection when loop is false', () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <RadioGroup items={['A', 'B']} defaultValue="A" loop={false} onValueChange={onChange} />
    ))
    const radioA = screen.getByRole('radio', { name: 'A' })
    const radioB = screen.getByRole('radio', { name: 'B' })

    radioA.focus()
    fireEvent.keyDown(radioA, { key: 'ArrowUp' })
    expect(isChecked(radioA)).toBe(true)
    expect(isChecked(radioB)).toBe(false)
    expect(onChange).not.toHaveBeenCalled()

    fireEvent.keyDown(radioA, { key: 'ArrowDown' })
    expect(isChecked(radioB)).toBe(true)
    expect(onChange).toHaveBeenCalledWith('B')

    fireEvent.keyDown(radioB, { key: 'ArrowDown' })
    expect(isChecked(radioB)).toBe(true)
  })

  it('selects with Space on keyup and ignores Enter', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <RadioGroup items={['A', 'B']} onValueChange={onChange} />)
    const radioA = screen.getByRole('radio', { name: 'A' })

    radioA.focus()
    const spaceDown = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: ' ' })
    radioA.dispatchEvent(spaceDown)

    expect(spaceDown.defaultPrevented).toBe(true)
    expect(onChange).not.toHaveBeenCalled()
    expect(isChecked(radioA)).toBe(false)

    const spaceUp = new KeyboardEvent('keyup', { bubbles: true, cancelable: true, key: ' ' })
    radioA.dispatchEvent(spaceUp)
    flush()

    expect(spaceUp.defaultPrevented).toBe(true)
    expect(onChange).toHaveBeenCalledOnce()
    expect(onChange).toHaveBeenCalledWith('A')
    expect(isChecked(radioA)).toBe(true)

    onChange.mockClear()
    const radioB = screen.getByRole('radio', { name: 'B' })
    const enter = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' })
    radioB.dispatchEvent(enter)

    expect(isChecked(radioB)).toBe(false)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('renders each radio as a span with role radio beside a hidden native input', () => {
    const screen = render(() => <RadioGroup name="plan" items={['A', 'B']} defaultValue="B" />)
    const radioA = screen.getByRole('radio', { name: 'A' })
    const radioB = screen.getByRole('radio', { name: 'B' })

    expect(radioA.tagName).toBe('SPAN')
    expect(radioA.getAttribute('data-slot')).toBe('radio-group-control')
    expect(radioB.getAttribute('data-checked')).toBe('')
    expect(radioB.querySelector('[data-slot="radio-group-indicator"]')).not.toBeNull()
    expect(radioA.querySelector('[data-slot="radio-group-indicator"]')).toBeNull()

    const inputA = hiddenInputOf(radioA)
    const inputB = hiddenInputOf(radioB)
    expect(inputA.type).toBe('radio')
    expect(inputA.getAttribute('data-slot')).toBe('radio-group-input')
    expect(inputA.name).toBe('plan')
    expect(inputA.value).toBe('A')
    expect(inputA.checked).toBe(false)
    expect(inputB.checked).toBe(true)
    expect(inputA.getAttribute('aria-hidden')).toBe('true')
  })

  it('prevents Enter without submitting or changing the selection (brace-ui)', async () => {
    const onSubmit = vi.fn<(...args: Array<any>) => void>((event: SubmitEvent) =>
      event.preventDefault(),
    )
    const screen = render(() => (
      <form onSubmit={onSubmit}>
        <RadioGroup items={['A', 'B']} defaultValue="A" />
        <button type="submit">Send</button>
      </form>
    ))
    const radioA = screen.getByRole('radio', { name: 'A' })

    radioA.focus()
    const enter = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' })
    radioA.dispatchEvent(enter)
    await Promise.resolve()

    expect(enter.defaultPrevented).toBe(true)
    expect(onSubmit).not.toHaveBeenCalled()
    expect(isChecked(radioA)).toBe(true)
  })

  it('selects an item from its list label and marks the invalid state on the control', async () => {
    const screen = render(() => (
      <Field label="Plan" error="Pick a plan">
        <RadioGroup items={['A', 'B']} />
      </Field>
    ))
    const radioB = screen.getByRole('radio', { name: 'B' })

    expect(radioB.getAttribute('aria-invalid')).toBe('true')
    expect(radioB.getAttribute('data-invalid')).toBe('')

    fireEvent.click(screen.getByText('B'))

    await waitFor(() => expect(isChecked(radioB)).toBe(true))
  })

  it('forwards Field focus boundaries only when focus enters or leaves the group', () => {
    const emit = vi.fn<(...args: Array<any>) => void>()
    const binding: FieldBinding = {
      emit,
      setValue: vi.fn<(...args: Array<any>) => void>(),
    }
    const screen = render(() => (
      <>
        <FieldProvider value={{ binding }}>
          <RadioGroup items={['A', 'B']} />
        </FieldProvider>
        <button type="button">Outside</button>
      </>
    ))
    const radioA = screen.getByRole('radio', { name: 'A' })
    const radioB = screen.getByRole('radio', { name: 'B' })

    radioA.focus()
    expect(emit).toHaveBeenNthCalledWith(1, 'focus', expect.any(FocusEvent))

    radioB.focus()
    expect(emit).toHaveBeenCalledTimes(1)

    screen.getByRole('button', { name: 'Outside' }).focus()
    expect(emit).toHaveBeenNthCalledWith(2, 'blur', expect.any(FocusEvent))
  })

  it('calls user onFocus once when focus enters the group and onBlur when it leaves', () => {
    const onFocus = vi.fn<(...args: Array<any>) => void>()
    const onBlur = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <>
        <RadioGroup items={['A', 'B']} onFocus={onFocus} onBlur={onBlur} />
        <button type="button">Outside</button>
      </>
    ))
    const radioA = screen.getByRole('radio', { name: 'A' })
    const radioB = screen.getByRole('radio', { name: 'B' })

    radioA.focus()
    expect(onFocus).toHaveBeenCalledTimes(1)

    radioB.focus()
    expect(onFocus).toHaveBeenCalledTimes(1)
    expect(onBlur).not.toHaveBeenCalled()

    screen.getByRole('button', { name: 'Outside' }).focus()
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  it('still calls user onFocusIn and onFocusOut for every item focus change', () => {
    const onFocusIn = vi.fn<(...args: Array<any>) => void>()
    const onFocusOut = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <>
        <RadioGroup items={['A', 'B']} onFocusIn={onFocusIn} onFocusOut={onFocusOut} />
        <button type="button">Outside</button>
      </>
    ))
    const radioA = screen.getByRole('radio', { name: 'A' })
    const radioB = screen.getByRole('radio', { name: 'B' })

    radioA.focus()
    expect(onFocusIn).toHaveBeenCalledTimes(1)
    expect(onFocusIn.mock.calls[0]?.[0].target).toBe(radioA)

    radioB.focus()
    expect(onFocusIn).toHaveBeenCalledTimes(2)
    expect(onFocusOut).toHaveBeenCalledTimes(1)
    expect(onFocusOut.mock.calls[0]?.[0].target).toBe(radioA)

    screen.getByRole('button', { name: 'Outside' }).focus()
    expect(onFocusOut).toHaveBeenCalledTimes(2)
  })

  it('marks a Form.Field radio group touched on entry and validates only after focus leaves', async () => {
    const schema = v.object({
      plan: v.pipe(
        v.string(),
        v.check((value) => value === 'pro', 'Choose the Pro plan.'),
      ),
    })
    const { screen, value: form } = renderWithOwner(
      () => createForm({ schema, initialInput: { plan: 'basic' }, validate: 'blur' }),
      (form) => (
        <form.Form>
          <form.Field name="plan" label="Plan">
            <RadioGroup items={['basic', 'pro']} />
          </form.Field>
          <button type="button">Outside</button>
        </form.Form>
      ),
    )
    const basic = screen.getByRole('radio', { name: 'basic' })
    const pro = screen.getByRole('radio', { name: 'pro' })

    basic.focus()
    flush()
    expect(form.isTouched).toBe(true)

    pro.focus()
    expect(screen.queryByText('Choose the Pro plan.')).toBeNull()

    screen.getByRole('button', { name: 'Outside' }).focus()

    await waitFor(() => expect(screen.getByText('Choose the Pro plan.')).not.toBeNull())
    expect(screen.getByRole('radiogroup').getAttribute('aria-invalid')).toBe('true')
  })

  it('allows Shift+Arrow navigation and ignores Alt/Ctrl/Meta navigation', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <RadioGroup items={['A', 'B', 'C']} defaultValue="A" onValueChange={onChange} />
    ))
    const radioA = screen.getByRole('radio', { name: 'A' })
    const radioB = screen.getByRole('radio', { name: 'B' })

    radioA.focus()
    fireEvent.keyDown(radioA, { key: 'ArrowDown', shiftKey: true })
    expect(document.activeElement).toBe(radioB)
    expect(isChecked(radioB)).toBe(false)

    for (const modifier of ['altKey', 'ctrlKey', 'metaKey'] as const) {
      const event = new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        key: 'ArrowDown',
        [modifier]: true,
      })
      radioB.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(false)
      expect(document.activeElement).toBe(radioB)
    }
    expect(onChange).not.toHaveBeenCalled()
  })

  it('uses horizontal RTL direction and skips disabled items', async () => {
    const screen = render(() => (
      <RadioGroup
        dir="rtl"
        orientation="horizontal"
        defaultValue="A"
        items={['A', { value: 'B', label: 'B', disabled: true }, 'C']}
      />
    ))
    const radioA = screen.getByRole('radio', { name: 'A' })
    const radioC = screen.getByRole('radio', { name: 'C' })

    radioA.focus()
    fireEvent.keyDown(radioA, { key: 'ArrowLeft' })

    expect(document.activeElement).toBe(radioC)
    expect(isChecked(radioC)).toBe(true)
  })

  it('assigns one roving tab stop for empty, stale, and all-disabled groups', () => {
    const empty = render(() => <RadioGroup items={[]} />)
    expect(empty.queryAllByRole('radio')).toHaveLength(0)
    empty.unmount()

    const stale = render(() => (
      <RadioGroup value="missing" items={[{ value: 'A', label: 'A', disabled: true }, 'B', 'C']} />
    ))
    const staleRadios = stale.getAllByRole('radio')
    expect(staleRadios.map((radio) => radio.getAttribute('tabindex'))).toEqual(['-1', '0', '-1'])
    stale.unmount()

    const disabled = render(() => <RadioGroup disabled items={['A', 'B']} />)
    expect(disabled.getAllByRole('radio').map((radio) => radio.getAttribute('tabindex'))).toEqual([
      '-1',
      '-1',
    ])
  })

  it('keeps controlled value until parent updates', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <RadioGroup items={['A', 'B']} value="A" onValueChange={onChange} />
    ))

    const radioA = screen.getByRole('radio', { name: 'A' })
    const radioB = screen.getByRole('radio', { name: 'B' })

    fireEvent.click(radioB)

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith('B')

    await waitFor(() => {
      expect(isChecked(radioA)).toBe(true)
      expect(isChecked(radioB)).toBe(false)
    })
  })

  it('synchronizes explicit controlled values with Field and restores rejected DOM state', async () => {
    const [value, setValue] = createSignal('A')
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const { screen, value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ plan: v.string() }),
          initialInput: { plan: 'A' },
        }),
      (form) => (
        <form.Form>
          <form.Field name="plan" label="Plan">
            <RadioGroup value={value()} items={['A', 'B']} onValueChange={onChange} />
          </form.Field>
        </form.Form>
      ),
    )
    const radioA = screen.getByRole('radio', { name: 'A' })
    const radioB = screen.getByRole('radio', { name: 'B' })

    fireEvent.click(radioB)
    expect(onChange).toHaveBeenCalledWith('B')
    expect(isChecked(radioA)).toBe(true)
    expect(isChecked(radioB)).toBe(false)
    expect(getInput(form)).toEqual({ plan: 'A' })

    flush(() => setValue('B'))
    expect(isChecked(radioB)).toBe(true)
    expect(getInput(form)).toEqual({ plan: 'B' })

    flush(() => setInput(form, { path: ['plan'], input: 'A' }))
    expect(isChecked(radioB)).toBe(true)
    expect(getInput(form)).toEqual({ plan: 'B' })
  })

  it('reacts to external Formisch input without publishing callbacks', () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const { screen, value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ plan: v.string() }),
          initialInput: { plan: 'A' },
        }),
      (form) => (
        <form.Form>
          <form.Field name="plan" label="Plan">
            <RadioGroup items={['A', 'B']} onValueChange={onChange} />
          </form.Field>
        </form.Form>
      ),
    )

    flush(() => setInput(form, { path: ['plan'], input: 'B' }))

    expect(screen.getByRole('radio', { name: 'B' }).getAttribute('aria-checked')).toBe('true')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('keeps unique item identity for duplicate values and submits the shared value once', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <form>
        <RadioGroup
          name="plan"
          defaultValue="same"
          items={[
            { value: 'same', label: 'First', description: 'First description' },
            { value: 'same', label: 'Second', description: 'Second description' },
          ]}
          onValueChange={onChange}
        />
      </form>
    ))
    const form = screen.container.querySelector('form') as HTMLFormElement
    const radios = screen.getAllByRole('radio')

    expect(new Set(radios.map((radio) => radio.id)).size).toBe(2)
    expect(new FormData(form).getAll('plan')).toEqual(['same'])

    radios[0]?.focus()
    fireEvent.keyDown(radios[0]!, { key: 'ArrowDown' })

    expect(document.activeElement).toBe(radios[1])
    expect(new FormData(form).getAll('plan')).toEqual(['same'])
    expect(onChange).not.toHaveBeenCalled()
  })

  it('links item labels and descriptions while retaining Field group messages', () => {
    const screen = render(() => (
      <Field label="Plan" description="Choose one">
        <RadioGroup
          items={[
            { value: 'basic', label: 'Basic', description: 'Basic description' },
            { value: 'pro', label: 'Pro', description: 'Pro description' },
          ]}
        />
      </Field>
    ))
    const group = screen.getByRole('radiogroup')
    const groupLabel = screen.getByText('Plan')
    const groupDescription = screen.getByText('Choose one')

    expect(group.getAttribute('aria-labelledby')).toBe(groupLabel.id)
    expect(group.getAttribute('aria-describedby')).toContain(groupDescription.id)

    for (const name of ['Basic', 'Pro']) {
      const radio = screen.getByRole('radio', { name })
      const itemDescription = screen.getByText(`${name} description`)
      expect(radio.getAttribute('aria-labelledby')).toBe(screen.getByText(name).id)
      expect(radio.getAttribute('aria-describedby')).toContain(itemDescription.id)
      expect(radio.getAttribute('aria-describedby')).toContain(groupDescription.id)
    }
  })

  it('moves focus to the next tab stop when a focused item is removed', async () => {
    const [items, setItems] = createSignal<Array<string | { value: string; label: string }>>([
      'A',
      'B',
      'C',
    ])
    const screen = render(() => <RadioGroup value="B" items={items()} />)
    const radioB = screen.getByRole('radio', { name: 'B' })

    radioB.focus()
    flush(() => setItems((current) => current.filter((item) => item !== 'B')))
    await Promise.resolve()

    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'A' }))
  })

  it('restores focus after removing a focused item inside an open shadow root', async () => {
    const host = document.createElement('div')
    const shadow = host.attachShadow({ mode: 'open' })
    document.body.append(host)
    try {
      const [items, setItems] = createSignal<Array<string | { value: string; label: string }>>([
        'A',
        'B',
      ])
      const screen = render(() => <RadioGroup value="B" items={items()} />, {
        container: shadow as unknown as HTMLElement,
      })
      const radioB = screen.getByRole('radio', { name: 'B' })

      radioB.focus()
      flush(() => setItems((current) => current.filter((item) => item !== 'B')))
      await Promise.resolve()

      expect(shadow.activeElement).toBe(screen.getByRole('radio', { name: 'A' }))
      screen.unmount()
    } finally {
      host.remove()
    }
  })

  it('restores focus after removing a focused item in its owner document', async () => {
    const frame = document.createElement('iframe')
    document.body.append(frame)
    const frameDocument = frame.contentDocument
    if (!frameDocument) {
      throw new TypeError('Expected iframe owner document')
    }

    try {
      const [items, setItems] = createSignal<Array<string | { value: string; label: string }>>([
        'A',
        'B',
      ])
      const screen = render(() => <RadioGroup value="B" items={items()} />, {
        container: frameDocument.body,
      })
      const radioB = screen.getByRole('radio', { name: 'B' })

      radioB.focus()
      flush(() => setItems((current) => current.filter((item) => item !== 'B')))
      await Promise.resolve()

      expect(frameDocument.activeElement).toBe(screen.getByRole('radio', { name: 'A' }))
      screen.unmount()
    } finally {
      frame.remove()
    }
  })

  it('reports the orientation to assistive technology', () => {
    const screen = render(() => <RadioGroup items={['A', 'B']} orientation="horizontal" />)

    expect(screen.getByRole('radiogroup').getAttribute('aria-orientation')).toBe('horizontal')
  })

  it('defaults the orientation to vertical', () => {
    const screen = render(() => <RadioGroup items={['A', 'B']} />)

    expect(screen.getByRole('radiogroup').getAttribute('aria-orientation')).toBe('vertical')
  })

  it.each(['card', 'table'] as const)(
    'marks the selected %s item for state styles',
    async (variant) => {
      const screen = render(() => (
        <RadioGroup items={['A', 'B']} variant={variant} defaultValue="A" />
      ))
      const items = screen.container.querySelectorAll('[data-slot="radio-group-item"]')
      const firstItem = items[0]!
      const secondItem = items[1]!

      expect(items).toHaveLength(2)
      expect(firstItem.getAttribute('data-checked')).toBe('')
      expect(secondItem.getAttribute('data-checked')).toBeNull()

      fireEvent.click(secondItem)

      await waitFor(() => {
        expect(firstItem.getAttribute('data-checked')).toBeNull()
        expect(secondItem.getAttribute('data-checked')).toBe('')
      })
    },
  )

  it('respects canceled group clicks and nested interactive label descendants', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const canceled = render(() => (
      <RadioGroup
        variant="card"
        items={['A', 'B']}
        onClick={(event: MouseEvent) => event.preventDefault()}
        onValueChange={onChange}
      />
    ))

    fireEvent.click(canceled.container.querySelectorAll('[data-slot="radio-group-item"]')[1]!)
    expect(onChange).not.toHaveBeenCalled()
    canceled.unmount()

    const nested = render(() => (
      <RadioGroup
        variant="card"
        items={[{ value: 'A', label: <button type="button">Details</button> }]}
        onValueChange={onChange}
      />
    ))
    fireEvent.click(nested.getByRole('button', { name: 'Details' }))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('preserves native FormData, required validity, readonly submission, and reset snapshots', async () => {
    const [defaultValue, setDefaultValue] = createSignal('A')
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <form>
        <RadioGroup
          name="plan"
          required
          defaultValue={defaultValue()}
          items={['A', 'B']}
          onValueChange={onChange}
        />
      </form>
    ))
    const form = screen.container.querySelector('form') as HTMLFormElement
    const radioA = screen.getByRole('radio', { name: 'A' })
    const radioB = screen.getByRole('radio', { name: 'B' })

    expect(form.checkValidity()).toBe(true)
    expect(new FormData(form).getAll('plan')).toEqual(['A'])
    flush(() => setDefaultValue('B'))
    fireEvent.click(radioB)
    expect(new FormData(form).getAll('plan')).toEqual(['B'])

    form.reset()
    await Promise.resolve()

    expect(isChecked(radioA)).toBe(true)
    expect(isChecked(radioB)).toBe(false)
    expect(new FormData(form).getAll('plan')).toEqual(['A'])
    expect(onChange).toHaveBeenCalledTimes(1)

    screen.unmount()
    const empty = render(() => (
      <form>
        <RadioGroup name="required-plan" required items={['A', 'B']} />
      </form>
    ))
    expect((empty.container.querySelector('form') as HTMLFormElement).checkValidity()).toBe(false)
    empty.unmount()

    const readOnly = render(() => (
      <form>
        <RadioGroup name="readonly-plan" readOnly defaultValue="A" items={['A', 'B']} />
      </form>
    ))
    expect(new FormData(readOnly.container.querySelector('form')!).getAll('readonly-plan')).toEqual(
      ['A'],
    )
  })

  it.each([
    ['table', true],
    ['list', false],
  ] as const)(
    'a click on the item container of a %s radio group selects it: %s',
    async (variant, selects) => {
      const screen = render(() => (
        <RadioGroup items={['A', 'B']} variant={variant} defaultValue="A" />
      ))

      const radioA = screen.getByRole('radio', { name: 'A' })
      const radioB = screen.getByRole('radio', { name: 'B' })
      const items = screen.container.querySelectorAll('[data-slot="radio-group-item"]')

      fireEvent.click(items[1] as HTMLElement)

      await waitFor(() => {
        expect(isChecked(radioA)).toBe(!selects)
        expect(isChecked(radioB)).toBe(selects)
      })
    },
  )

  it('sets aria-readonly and prevents changes when readOnly', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <RadioGroup items={['Dogs', 'Cats', 'Dragons']} readOnly onValueChange={onChange} />
    ))

    const group = screen.getByRole('radiogroup')
    const dragons = screen.getByRole('radio', { name: 'Dragons' })

    expect(group.getAttribute('aria-readonly')).toBe('true')
    expect(isChecked(dragons)).toBe(false)

    fireEvent.click(dragons)

    expect(isChecked(dragons)).toBe(false)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('applies class and style overrides to their slots', () => {
    const screen = render(() => (
      <RadioGroup
        items={['A']}
        classes={{ root: 'user-root' }}
        styles={{
          item: { width: '200px' },
          control: { width: '200px' },
          label: { width: '200px' },
        }}
      />
    ))

    const root = screen.container.querySelector<HTMLElement>('[data-slot="radio-group"]')
    const item = screen.container.querySelector<HTMLElement>('[data-slot="radio-group-item"]')
    const base = screen.container.querySelector<HTMLElement>('[data-slot="radio-group-control"]')
    const label = screen.container.querySelector<HTMLElement>('[data-slot="radio-group-label"]')

    expect(root?.classList.contains('user-root')).toBe(true)
    expect(item?.style.width).toBe('200px')
    expect(base?.style.width).toBe('200px')
    expect(label?.style.width).toBe('200px')
  })
})
