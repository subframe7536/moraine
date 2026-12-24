import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import * as v from 'valibot'
import { describe, expect, vi, it } from 'vitest'

import { renderWithOwner } from '../../test-util/owner-render'
import { FieldProvider } from '../field/field-context'
import type { FieldBinding } from '../field/field-context'
import { createForm } from '../form'

import { Switch } from './switch'
function expectSwitchChecked(element: Element, checked: boolean): void {
  expect(element.getAttribute('aria-checked')).toBe(String(checked))
}

describe('switch', () => {
  it('forwards root ref and inner inputRef', () => {
    let rootEl: HTMLDivElement | undefined
    let inputEl: HTMLInputElement | undefined

    render(() => (
      <Switch ref={(el) => (rootEl = el)} inputRef={(el) => (inputEl = el)} label="Ref test" />
    ))

    expect(rootEl).toBeInstanceOf(HTMLDivElement)
    expect(rootEl?.getAttribute('data-slot')).toBe('switch')
    expect(inputEl).toBeInstanceOf(HTMLInputElement)
  })

  it('applies tabIndex to the focusable track instead of the root', () => {
    const screen = render(() => <Switch tabindex={-1} label="Skipped" />)

    expect(
      screen.container.querySelector('[data-slot="switch-track"]')?.getAttribute('tabindex'),
    ).toBe('-1')
    expect(screen.container.querySelector('[data-slot="switch"]')?.hasAttribute('tabindex')).toBe(
      false,
    )
  })

  it('fires a root onPointerDown handler when the track is pressed', () => {
    const onPointerDown = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <Switch onPointerDown={onPointerDown} label="Press me" />)
    const track = screen.getByRole('switch')

    fireEvent.pointerDown(track)
    expect(onPointerDown).toHaveBeenCalledTimes(1)
    expect(onPointerDown.mock.calls[0]?.[0].target).toBe(track)
  })

  it('names the switch by its label and describes it by its description', () => {
    const screen = render(() => <Switch label="Email alerts" description="Receive updates" />)

    const switchInput = screen.getByRole('switch', { name: 'Email alerts' })
    const description = screen.getByText('Receive updates')

    expect(switchInput.getAttribute('aria-describedby')).toBe(description.id)
  })

  it('supports uncontrolled toggle', async () => {
    const screen = render(() => <Switch label="Marketing" />)
    const switchInput = screen.getByRole('switch', { name: 'Marketing' })
    const root = screen.container.querySelector('[data-slot="switch"]')!
    const thumb = screen.container.querySelector('[data-slot="switch-thumb"]')!

    expectSwitchChecked(switchInput, false)
    expect(root.getAttribute('data-unchecked')).toBe('')
    expect(thumb.getAttribute('data-unchecked')).toBe('')
    fireEvent.click(switchInput)
    expectSwitchChecked(switchInput, true)
    expect(root.getAttribute('data-checked')).toBe('')
    expect(root.hasAttribute('data-unchecked')).toBe(false)
    expect(thumb.getAttribute('data-checked')).toBe('')
  })

  it.each([' ', 'Enter'])(
    'does not toggle from a %s keydown and keyup alone, only from the click',
    async (key) => {
      const onChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => <Switch label="Keyboard" onCheckedChange={onChange} />)
      const switchInput = screen.getByRole('switch', { name: 'Keyboard' })

      fireEvent.keyDown(switchInput, { key })
      fireEvent.keyUp(switchInput, { key })

      expect(onChange).not.toHaveBeenCalled()

      fireEvent.click(switchInput, { detail: 0 })

      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenLastCalledWith(true)
      expectSwitchChecked(switchInput, true)
    },
  )

  it('forwards visual focus boundaries to a bound Field without changing value', () => {
    const emit = vi.fn<(...args: Array<any>) => void>()
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const binding: FieldBinding = {
      emit,
      setValue: vi.fn<(...args: Array<any>) => void>(),
    }
    const screen = render(() => (
      <FieldProvider value={{ binding }}>
        <Switch label="Bound switch" onCheckedChange={onChange} />
      </FieldProvider>
    ))
    const track = screen.getByRole('switch', { name: 'Bound switch' })
    const hiddenInput = screen.container.querySelector(
      '[data-slot="switch-input"]',
    ) as HTMLInputElement

    fireEvent.focus(track)
    fireEvent.blur(track)

    expect(emit).toHaveBeenNthCalledWith(1, 'focus', expect.any(FocusEvent))
    expect(emit).toHaveBeenNthCalledWith(2, 'blur', expect.any(FocusEvent))
    expect(onChange).not.toHaveBeenCalled()

    fireEvent.focus(hiddenInput)
    fireEvent.blur(hiddenInput)

    expect(emit).toHaveBeenCalledTimes(2)
  })

  it('calls user onFocus and onBlur when the control gains and loses focus', () => {
    const onFocus = vi.fn<(...args: Array<any>) => void>()
    const onBlur = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <Switch label="Focusable" onFocus={onFocus} onBlur={onBlur} />)
    const track = screen.getByRole('switch', { name: 'Focusable' })
    const root = screen.container.querySelector('[data-slot="switch"]')!

    fireEvent.focus(root)
    expect(onFocus).not.toHaveBeenCalled()

    fireEvent.focus(track)
    expect(onFocus).toHaveBeenCalledTimes(1)
    expect(onFocus.mock.calls[0]?.[0].target).toBe(track)

    fireEvent.blur(track)
    expect(onBlur).toHaveBeenCalledTimes(1)
    expect(onBlur.mock.calls[0]?.[0].target).toBe(track)
  })

  it('marks a Form.Field switch touched on visual focus and validates on blur', async () => {
    const schema = v.object({
      enabled: v.pipe(
        v.boolean(),
        v.check((checked) => checked, 'Enable the setting.'),
      ),
    })
    const { screen, value: form } = renderWithOwner(
      () => createForm({ schema, initialInput: { enabled: false }, validate: 'blur' }),
      (form) => (
        <form.Form>
          <form.Field name="enabled" label="Enabled">
            <Switch />
          </form.Field>
        </form.Form>
      ),
    )
    const track = screen.getByRole('switch', { name: 'Enabled' })

    fireEvent.focus(track)
    expect(form.isTouched).toBe(true)

    fireEvent.blur(track)

    await waitFor(() => expect(screen.getByText('Enable the setting.')).not.toBeNull())
    expect(track.getAttribute('aria-invalid')).toBe('true')
  })

  it('does not toggle when disabled', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <Switch disabled label="Disabled" onCheckedChange={onChange} />)
    const switchInput = screen.getByRole('switch', { name: 'Disabled' })
    expect(switchInput.getAttribute('aria-disabled')).toBe('true')

    fireEvent.click(switchInput)

    expectSwitchChecked(switchInput, false)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('passes id, name, value and required attributes to input', () => {
    const screen = render(() => (
      <Switch id="newsletter-switch" name="newsletter" value="yes" required label="Newsletter" />
    ))

    const switchInput = screen.getByRole('switch', { name: 'Newsletter' })
    const input = screen.container.querySelector('[data-slot="switch-input"]')

    expect(switchInput.getAttribute('id')).toBe('newsletter-switch')
    expect(input?.getAttribute('id')).toBe('newsletter-switch-input')
    expect(input?.classList.contains('peer')).toBe(true)
    expect(input?.getAttribute('tabindex')).toBe('-1')
    expect(input?.getAttribute('aria-hidden')).toBe('true')
    expect(input?.getAttribute('name')).toBe('newsletter')
    expect(input?.getAttribute('value')).toBe('yes')
    expect(input?.getAttribute('required')).not.toBeNull()
  })

  it('keeps controlled state while emitting onCheckedChange', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <Switch checked label="Controlled" onCheckedChange={onChange} />)
    const switchInput = screen.getByRole('switch', { name: 'Controlled' })

    fireEvent.click(switchInput)

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(false)

    await waitFor(() => {
      expectSwitchChecked(switchInput, true)
    })
  })

  it('does not toggle a controlled readOnly switch', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Switch checked readOnly label="Readonly" onCheckedChange={onChange} />
    ))
    const switchInput = screen.getByRole('switch', { name: 'Readonly' })

    expect(switchInput.getAttribute('aria-readonly')).toBe('true')

    fireEvent.click(switchInput)

    expectSwitchChecked(switchInput, true)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not toggle an uncontrolled readOnly switch', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Switch readOnly label="Readonly uncontrolled" onCheckedChange={onChange} />
    ))
    const switchInput = screen.getByRole('switch', {
      name: 'Readonly uncontrolled',
    })

    fireEvent.click(switchInput)

    expectSwitchChecked(switchInput, false)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('maps custom numeric values for controlled switch', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Switch
        checked={1}
        trueValue={1}
        falseValue={0}
        label="Visibility"
        onCheckedChange={onChange}
      />
    ))
    const switchInput = screen.getByRole('switch', { name: 'Visibility' })

    expectSwitchChecked(switchInput, true)

    fireEvent.click(switchInput)

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(0)

    await waitFor(() => {
      expectSwitchChecked(switchInput, true)
    })
  })

  it('shows loading icon and disables interaction when loading', () => {
    const screen = render(() => (
      <Switch loading label="Loading" loadingIcon={<span data-testid="loading-icon">L</span>} />
    ))

    const switchInput = screen.getByRole('switch', { name: 'Loading' })
    expect(switchInput.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByTestId('loading-icon').textContent).toBe('L')

    fireEvent.click(switchInput)

    expectSwitchChecked(switchInput, false)
  })

  it('switches between unchecked and checked icons', async () => {
    const screen = render(() => (
      <Switch
        label="Icon state"
        checkedIcon={<span data-testid="checked-icon">C</span>}
        uncheckedIcon={<span data-testid="unchecked-icon">U</span>}
      />
    ))
    const switchInput = screen.getByRole('switch', { name: 'Icon state' })

    expect(screen.getByTestId('unchecked-icon').textContent).toBe('U')
    fireEvent.click(switchInput)
    expect(screen.getByTestId('checked-icon').textContent).toBe('C')
  })

  it('submits hidden switch value only when checked and resets to default state', async () => {
    const screen = render(() => (
      <form>
        <Switch name="enabled" value="yes" defaultChecked label="Enabled" />
        <button type="reset">Reset</button>
      </form>
    ))

    const form = screen.container.querySelector('form') as HTMLFormElement
    const switchInput = screen.getByRole('switch', { name: 'Enabled' })

    expectSwitchChecked(switchInput, true)
    expect(new FormData(form).get('enabled')).toBe('yes')

    fireEvent.click(switchInput)

    expectSwitchChecked(switchInput, false)
    expect(new FormData(form).has('enabled')).toBe(false)

    form.reset()

    await waitFor(() => {
      expectSwitchChecked(switchInput, true)
      expect(new FormData(form).get('enabled')).toBe('yes')
    })
  })

  it('defaults the native value to a string or number trueValue, otherwise on', () => {
    const screen = render(() => (
      <form>
        <Switch
          name="theme"
          trueValue="dark"
          falseValue="light"
          defaultChecked="dark"
          label="Theme"
        />
        <Switch name="level" trueValue={2} falseValue={0} defaultChecked={2} label="Level" />
        <Switch name="enabled" defaultChecked label="Enabled" />
        <Switch name="custom" value="yes" trueValue="dark" defaultChecked="dark" label="Custom" />
      </form>
    ))
    const form = screen.container.querySelector('form') as HTMLFormElement
    const data = new FormData(form)

    expect(data.get('theme')).toBe('dark')
    expect(data.get('level')).toBe('2')
    expect(data.get('enabled')).toBe('on')
    expect(data.get('custom')).toBe('yes')
  })

  it('resolves defaultChecked against trueValue and falseValue', () => {
    const screen = render(() => (
      <>
        <Switch trueValue="dark" falseValue="light" defaultChecked="dark" label="On" />
        <Switch trueValue="dark" falseValue="light" defaultChecked="light" label="Off" />
      </>
    ))
    expect(screen.getByRole('switch', { name: 'On' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('switch', { name: 'Off' }).getAttribute('aria-checked')).toBe('false')
  })

  it('resets uncontrolled state to the initial default without emitting changes', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <form>
        <Switch name="enabled" defaultChecked={false} label="Enabled" onCheckedChange={onChange} />
      </form>
    ))
    const form = screen.container.querySelector('form') as HTMLFormElement
    const switchInput = screen.getByRole('switch', { name: 'Enabled' })

    fireEvent.click(switchInput)
    expectSwitchChecked(switchInput, true)
    expect(onChange).toHaveBeenCalledTimes(1)

    form.reset()

    await waitFor(() => expectSwitchChecked(switchInput, false))
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('resets controlled switches to their latest value without callbacks or form value drift', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <form>
        <Switch
          checked={0}
          falseValue={0}
          label="Visibility"
          name="visibility"
          trueValue={1}
          onCheckedChange={onChange}
        />
      </form>
    ))
    const form = screen.container.querySelector('form') as HTMLFormElement
    const switchInput = screen.getByRole('switch', { name: 'Visibility' })

    fireEvent.click(switchInput)
    expect(onChange).toHaveBeenCalledWith(1)

    form.reset()

    await waitFor(() => {
      expectSwitchChecked(switchInput, false)
      expect(new FormData(form).has('visibility')).toBe(false)
    })
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('implicitly submits the form on Enter through the default submitter', () => {
    const onSubmit = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        <Switch name="enabled" label="Enabled" />
        <button type="submit">Send</button>
      </form>
    ))

    const switchInput = screen.getByRole('switch', { name: 'Enabled' })
    const submitter = screen.getByRole('button', { name: 'Send' })
    const onSubmitterClick = vi.fn<(...args: Array<any>) => void>()
    submitter.addEventListener('click', onSubmitterClick)

    expectSwitchChecked(switchInput, false)
    fireEvent.keyDown(switchInput, { key: 'Enter' })

    expect(onSubmitterClick).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expectSwitchChecked(switchInput, false)
  })

  it('implicitly submits the form on Enter without a submit button', () => {
    const onSubmit = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        <Switch name="enabled" label="Enabled" />
      </form>
    ))

    const switchInput = screen.getByRole('switch', { name: 'Enabled' })
    fireEvent.keyDown(switchInput, { key: 'Enter' })

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expectSwitchChecked(switchInput, false)
  })

  it('associates the hidden input with an external form through the form prop', () => {
    const screen = render(() => (
      <>
        <form id="external-form" />
        <Switch form="external-form" name="enabled" label="Enabled" />
      </>
    ))

    const externalForm = screen.container.querySelector<HTMLFormElement>('#external-form')!
    const input = screen.container.querySelector<HTMLInputElement>('[data-slot="switch-input"]')!

    expect(input.getAttribute('form')).toBe('external-form')
    expect(input.form).toBe(externalForm)
  })

  it('passes user classes and styles to their slots', () => {
    const screen = render(() => (
      <Switch
        label="Classes"
        classes={{ root: 'user-root', track: 'user-track' }}
        styles={{ root: { width: '200px' } }}
      />
    ))
    const root = screen.container.querySelector<HTMLElement>('[data-slot="switch"]')
    const track = screen.container.querySelector('[data-slot="switch-track"]')

    expect(root?.classList.contains('user-root')).toBe(true)
    expect(root?.style.width).toBe('200px')
    expect(track?.classList.contains('user-track')).toBe(true)
  })

  it('runs the caller click handler before toggling and respects cancellation', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const onClick = vi.fn<(event: MouseEvent) => any>((event) => event.preventDefault())
    const screen = render(() => (
      <Switch label="Canceled" onCheckedChange={onChange} onClick={onClick} />
    ))
    const switchInput = screen.getByRole('switch', { name: 'Canceled' })

    fireEvent.click(switchInput, { shiftKey: true })

    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onClick.mock.calls[0]?.[0].shiftKey).toBe(true)
    expect(onChange).not.toHaveBeenCalled()
    expectSwitchChecked(switchInput, false)
  })

  it('renders falsy numeric label and description content', () => {
    const screen = render(() => <Switch label={0} description={0} />)

    expect(screen.getByRole('switch', { name: '0' })).not.toBeNull()
    expect(screen.getAllByText('0')).toHaveLength(2)
  })
})
