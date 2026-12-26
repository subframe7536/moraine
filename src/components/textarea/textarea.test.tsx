import { getInput, setInput } from '@formisch/solid/v2'
import { fireEvent, render } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import * as v from 'valibot'
import { afterEach, describe, expect, vi, it } from 'vitest'

import { renderWithOwner } from '../../test-util/owner-render'
import { createForm } from '../form'

import { Textarea } from './textarea'
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('textarea', () => {
  it('forwards ref to its only native element', () => {
    let control: HTMLTextAreaElement | undefined
    const screen = render(() => <Textarea ref={(el) => (control = el)} placeholder="ref test" />)
    expect(control).toBeInstanceOf(HTMLTextAreaElement)
    expect(screen.container.firstElementChild).toBe(control)
    expect(control?.getAttribute('data-slot')).toBe('textarea')
    expect(control?.placeholder).toBe('ref test')
  })

  it('renders autoComplete as the native autocomplete attribute', () => {
    const screen = render(() => <Textarea autoComplete="street-address" />)
    const textarea = screen.container.querySelector('textarea')!

    expect(textarea.getAttribute('autocomplete')).toBe('street-address')
    expect(
      render(() => <Textarea />)
        .container.querySelector('textarea')
        ?.hasAttribute('autocomplete'),
    ).toBe(false)
  })

  it('renders base attributes', () => {
    const screen = render(() => (
      <Textarea id="bio" name="bio" rows={4} placeholder="Write bio" required disabled />
    ))
    const textarea = screen.getByPlaceholderText<HTMLTextAreaElement>('Write bio')
    const root = screen.container.querySelector('[data-slot="textarea"]')

    expect(textarea.getAttribute('id')).toBe('bio')
    expect(textarea.getAttribute('name')).toBe('bio')
    expect(textarea.rows).toBe(4)
    expect(textarea.required).toBe(true)
    expect(textarea.disabled).toBe(true)
    expect(textarea.getAttribute('aria-required')).toBe('true')
    expect(textarea.getAttribute('aria-disabled')).toBe('true')
    expect(root?.getAttribute('data-required')).toBe('')
    expect(root?.getAttribute('data-disabled')).toBe('')
    expect(textarea.getAttribute('data-required')).toBe('')
    expect(textarea.getAttribute('data-disabled')).toBe('')
  })

  it('exposes readonly state through aria and data attributes', () => {
    const screen = render(() => <Textarea readOnly />)
    const textarea = screen.getByRole<HTMLTextAreaElement>('textbox')
    const root = screen.container.querySelector('[data-slot="textarea"]')

    expect(textarea.readOnly).toBe(true)
    expect(textarea.getAttribute('aria-readonly')).toBe('true')
    expect(root?.getAttribute('data-readonly')).toBe('')
    expect(textarea.getAttribute('data-readonly')).toBe('')
  })

  it('applies trim, lazy and empty value strategy modifiers', async () => {
    const onTrim = vi.fn<(...args: Array<any>) => void>()
    const onLazy = vi.fn<(...args: Array<any>) => void>()
    const onPreserve = vi.fn<(...args: Array<any>) => void>()
    const onNullable = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <>
        <Textarea onValueChange={onTrim} modifiers={{ trim: true }} />
        <Textarea onValueChange={onLazy} modifiers={{ lazy: true }} />
        <Textarea onValueChange={onPreserve} />
        <Textarea onValueChange={onNullable} modifiers={{ empty: 'null' }} />
      </>
    ))
    const [trimInput, lazyInput, preserveInput, nullableInput] = screen.getAllByRole('textbox')

    fireEvent.input(trimInput!, {
      target: { value: ' value  ' },
      currentTarget: { value: ' value  ' },
    })
    expect(onTrim).toHaveBeenLastCalledWith('value')

    fireEvent.input(lazyInput!, {
      target: { value: 'lazy' },
      currentTarget: { value: 'lazy' },
    })
    expect(onLazy).toHaveBeenCalledTimes(0)
    fireEvent.change(lazyInput!, {
      target: { value: 'lazy' },
      currentTarget: { value: 'lazy' },
    })
    expect(onLazy).toHaveBeenLastCalledWith('lazy')

    fireEvent.input(preserveInput!, {
      target: { value: '' },
      currentTarget: { value: '' },
    })
    expect(onPreserve).toHaveBeenLastCalledWith('')

    fireEvent.input(nullableInput!, {
      target: { value: '' },
      currentTarget: { value: '' },
    })
    expect(onNullable).toHaveBeenLastCalledWith(null)
  })

  it('clears the displayed text when a controlled value becomes null', () => {
    const [value, setValue] = createSignal<string | number | null>('Filled')
    const screen = render(() => <Textarea value={value()} />)
    const textarea = screen.getByRole<HTMLTextAreaElement>('textbox')

    expect(textarea.value).toBe('Filled')

    flush(() => setValue(null))
    expect(textarea.value).toBe('')
  })

  it('syncs trimmed DOM value on change', async () => {
    const screen = render(() => <Textarea modifiers={{ trim: true, lazy: true }} />)
    const textarea = screen.getByRole<HTMLTextAreaElement>('textbox')

    fireEvent.change(textarea, {
      target: { value: 'value  ' },
      currentTarget: { value: 'value  ' },
    })

    expect(textarea.value).toBe('value')
  })

  it('autoresizes with CSS field-sizing and caps the height at maxRows when supported', () => {
    vi.spyOn(CSS, 'supports').mockReturnValue(true)
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      boxSizing: 'border-box',
      lineHeight: '16px',
      fontSize: '14px',
      paddingTop: '0px',
      paddingBottom: '0px',
      borderTopWidth: '0px',
      borderBottomWidth: '0px',
    } as CSSStyleDeclaration)
    const screen = render(() => (
      <>
        <Textarea autoResize rows={2} />
        <Textarea autoResize rows={2} maxRows={3} />
        <Textarea rows={2} />
      </>
    ))
    const [resizable, maxLimited, fixed] = screen.getAllByRole('textbox') as [
      HTMLTextAreaElement,
      HTMLTextAreaElement,
      HTMLTextAreaElement,
    ]
    expect(resizable.style.getPropertyValue('field-sizing')).toBe('content')
    expect(resizable.style.maxHeight).toBe('')
    expect(maxLimited.style.maxHeight).toBe('48px')
    expect(fixed.style.getPropertyValue('field-sizing')).toBe('')
    expect(fixed.rows).toBe(2)
  })

  it('autoresizes to the content height in pixels and caps it at maxRows without field-sizing', async () => {
    vi.spyOn(CSS, 'supports').mockReturnValue(false)
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      () =>
        ({
          boxSizing: 'border-box',
          lineHeight: '16px',
          fontSize: '14px',
          paddingTop: '0px',
          paddingBottom: '0px',
          borderTopWidth: '0px',
          borderBottomWidth: '0px',
        }) as CSSStyleDeclaration,
    )

    const screen = render(() => (
      <>
        <Textarea autoResize rows={2} />
        <Textarea autoResize rows={2} maxRows={3} />
      </>
    ))

    const [resizable, maxLimited] = screen.getAllByRole('textbox') as [
      HTMLTextAreaElement,
      HTMLTextAreaElement,
    ]

    Object.defineProperty(resizable, 'scrollHeight', {
      configurable: true,
      value: 120,
    })
    fireEvent.input(resizable, {
      target: { value: 'a' },
      currentTarget: { value: 'a' },
    })
    expect(resizable.style.height).toBe('120px')

    Object.defineProperty(maxLimited, 'scrollHeight', {
      configurable: true,
      value: 200,
    })
    fireEvent.input(maxLimited, {
      target: { value: 'b' },
      currentTarget: { value: 'b' },
    })
    expect(maxLimited.style.height).toBe('48px')
    expect(maxLimited.style.maxHeight).toBe('48px')
    expect(maxLimited.style.overflowY).toBe('auto')
  })

  it('measures autoresize with the owner window of an iframe-hosted textarea', () => {
    vi.spyOn(CSS, 'supports').mockReturnValue(false)
    const iframe = document.createElement('iframe')
    document.body.append(iframe)
    const ownerDocument = iframe.contentDocument!
    const ownerWindow = iframe.contentWindow!
    const container = ownerDocument.createElement('div')
    ownerDocument.body.append(container)
    vi.spyOn(ownerWindow, 'getComputedStyle').mockReturnValue({
      boxSizing: 'border-box',
      lineHeight: '16px',
      fontSize: '14px',
      paddingTop: '0px',
      paddingBottom: '0px',
      borderTopWidth: '0px',
      borderBottomWidth: '0px',
    } as CSSStyleDeclaration)

    const screen = render(() => <Textarea autoResize rows={2} maxRows={4} />, {
      container,
      baseElement: ownerDocument.body,
    })
    const textarea = screen.getByRole<HTMLTextAreaElement>('textbox')
    Object.defineProperty(textarea, 'scrollHeight', { configurable: true, value: 72 })

    expect(textarea.ownerDocument).toBe(ownerDocument)
    fireEvent.input(textarea, { target: { value: 'a' }, currentTarget: { value: 'a' } })
    expect(textarea.style.height).toBe('64px')

    screen.unmount()
    iframe.remove()
  })

  it('applies classes.root to the root element', () => {
    const screen = render(() => <Textarea classes={{ root: 'root-override' }} />)
    const root = screen.container.querySelector('[data-slot="textarea"]')

    expect(root?.className).toContain('root-override')
  })

  it('applies styles.root override', () => {
    const screen = render(() => <Textarea styles={{ root: { width: '200px' } }} />)
    const root = screen.container.querySelector<HTMLElement>('[data-slot="textarea"]')

    expect(root?.style.width).toBe('200px')
  })

  it('accepts controlled updates from native onInput', () => {
    const [value, setValue] = createSignal('abc')
    const screen = render(() => (
      <Textarea value={value()} onInput={(event) => setValue(event.currentTarget.value)} />
    ))
    const textarea = screen.getByRole<HTMLTextAreaElement>('textbox')

    fireEvent.input(textarea, { target: { value: 'abcd' } })

    expect(textarea.value).toBe('abcd')
  })

  it('keeps the DOM and Field aligned when a controlled edit is rejected', async () => {
    const [value, setValue] = createSignal('Locked')
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const { screen, value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ value: v.string() }),
          initialInput: { value: 'Locked' },
        }),
      (form) => (
        <form.Form>
          <form.Field name="value" label="Value">
            <Textarea value={value()} onValueChange={onValueChange} />
          </form.Field>
        </form.Form>
      ),
    )
    const textarea = screen.getByLabelText<HTMLTextAreaElement>('Value')

    fireEvent.input(textarea, { target: { value: 'Rejected' } })

    expect(onValueChange).toHaveBeenCalledWith('Rejected')
    expect(textarea.value).toBe('Locked')
    expect(getInput(form)).toEqual({ value: 'Locked' })

    flush(() => setValue('Accepted'))
    expect(textarea.value).toBe('Accepted')
    expect(getInput(form)).toEqual({ value: 'Accepted' })
  })

  it('defers controlled rollback until composition completes', async () => {
    const screen = render(() => <Textarea value="Locked" />)
    const textarea = screen.getByRole<HTMLTextAreaElement>('textbox')

    fireEvent.compositionStart(textarea)
    fireEvent.input(textarea, {
      target: { value: '拼' },
      currentTarget: { value: '拼' },
    })

    expect(textarea.value).toBe('拼')

    fireEvent.compositionEnd(textarea)
    fireEvent.input(textarea, {
      target: { value: '拼音' },
      currentTarget: { value: '拼音' },
    })

    expect(textarea.value).toBe('拼音')
    await Promise.resolve()
    await Promise.resolve()
    expect(textarea.value).toBe('Locked')
  })

  it('keeps a lazy controlled composition draft until change commits it once', async () => {
    const [value, setValue] = createSignal('')
    const onValueChange = vi.fn<(nextValue: string) => any>((nextValue) => setValue(nextValue))
    const screen = render(() => (
      <Textarea value={value()} modifiers={{ lazy: true }} onValueChange={onValueChange} />
    ))
    const textarea = screen.getByRole<HTMLTextAreaElement>('textbox')

    fireEvent.compositionStart(textarea)
    fireEvent.input(textarea, {
      target: { value: '拼音' },
      currentTarget: { value: '拼音' },
    })
    fireEvent.compositionEnd(textarea)
    await Promise.resolve()

    expect(textarea.value).toBe('拼音')
    expect(onValueChange).not.toHaveBeenCalled()

    fireEvent.change(textarea, {
      target: { value: '拼音' },
      currentTarget: { value: '拼音' },
    })

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith('拼音')
    expect(textarea.value).toBe('拼音')
  })

  it('keeps a lazy Formisch composition draft until change commits it once', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const { screen, value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ value: v.string() }),
          initialInput: { value: '' },
        }),
      (form) => (
        <form.Form>
          <form.Field name="value" label="Value">
            <Textarea modifiers={{ lazy: true }} onValueChange={onValueChange} />
          </form.Field>
        </form.Form>
      ),
    )
    const textarea = screen.getByLabelText<HTMLTextAreaElement>('Value')

    fireEvent.compositionStart(textarea)
    fireEvent.input(textarea, {
      target: { value: '拼音' },
      currentTarget: { value: '拼音' },
    })
    fireEvent.compositionEnd(textarea)
    await Promise.resolve()

    expect(textarea.value).toBe('拼音')
    expect(getInput(form)).toEqual({ value: '' })
    expect(onValueChange).not.toHaveBeenCalled()

    fireEvent.change(textarea, {
      target: { value: '拼音' },
      currentTarget: { value: '拼音' },
    })

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(getInput(form)).toEqual({ value: '拼音' })
  })

  it('resizes for external Formisch values and reactive row constraints', () => {
    vi.spyOn(CSS, 'supports').mockReturnValue(false)
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      () =>
        ({
          boxSizing: 'border-box',
          lineHeight: '16px',
          fontSize: '14px',
          paddingTop: '0px',
          paddingBottom: '0px',
          borderTopWidth: '0px',
          borderBottomWidth: '0px',
        }) as CSSStyleDeclaration,
    )
    const [rows, setRows] = createSignal(2)
    const [maxRows, setMaxRows] = createSignal(3)
    const [autoResize, setAutoResize] = createSignal(true)
    const { screen, value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ value: v.string() }),
          initialInput: { value: 'Initial' },
        }),
      (form) => (
        <form.Form>
          <form.Field name="value" label="Value">
            <Textarea autoResize={autoResize()} rows={rows()} maxRows={maxRows()} />
          </form.Field>
        </form.Form>
      ),
    )
    const textarea = screen.getByLabelText<HTMLTextAreaElement>('Value')
    let scrollHeight = 72
    Object.defineProperty(textarea, 'scrollHeight', {
      configurable: true,
      get: () => scrollHeight,
    })

    fireEvent.input(textarea, { target: { value: 'Initial!' } })
    expect(textarea.style.height).toBe('48px')
    expect(textarea.style.overflowY).toBe('auto')

    // External values are written to the DOM by moraine, so brace-ui refits on the next input.
    scrollHeight = 40
    flush(() => setInput(form, { path: ['value'], input: 'External' }))
    expect(textarea.value).toBe('External')
    fireEvent.input(textarea, { target: { value: 'External!' } })
    expect(textarea.style.height).toBe('40px')

    scrollHeight = 120
    flush(() => setMaxRows(5))
    expect(textarea.style.height).toBe('80px')

    flush(() => setRows(4))
    flush(() => setAutoResize(false))
    expect(textarea.rows).toBe(4)
    expect(textarea.style.height).toBe('')
  })

  it('does not focus after unmount while the autofocus timer is pending', () => {
    vi.useFakeTimers()
    const screen = render(() => <Textarea autoFocus autoFocusDelay={100} autoResize rows={2} />)
    const textarea = screen.getByRole<HTMLTextAreaElement>('textbox')
    const focus = vi.spyOn(textarea, 'focus')

    screen.unmount()
    vi.runAllTimers()

    expect(focus).not.toHaveBeenCalled()
  })
})
