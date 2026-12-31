import { getInput } from '@formisch/solid/v2'
import { fireEvent, render, waitFor, within } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import * as v from 'valibot'
import { describe, expect, vi, it } from 'vitest'

import { MoraineProvider } from '../../provider/index'
import { renderWithOwner } from '../../test-util/owner-render'
import { Field } from '../field'
import { createForm } from '../index'

import { Select } from './select'
const ITEMS = [
  { label: 'Apple', value: 'apple' },
  { label: 'Banana', value: 'banana' },
  { label: 'Cherry', value: 'cherry', disabled: true },
]

describe('select', () => {
  it('renders Control, primary Trigger, and Value anatomy', () => {
    const screen = render(() => <Select items={ITEMS} defaultValue="apple" />)
    const control = screen.container.querySelector('[data-slot="select-control"]')!
    const trigger = screen.getByRole('combobox')
    expect(control).toBeInstanceOf(HTMLDivElement)
    expect(trigger.tagName).toBe('BUTTON')
    expect(trigger.getAttribute('data-slot')).toBe('select-trigger')
    expect(control.querySelector('[data-slot="select-value"]')?.textContent).toBe('Apple')
    expect(control.querySelector('input[data-slot="input"]')).toBeNull()
  })

  it('clear renders an accessible button outside the trigger and supports keyboard clear', () => {
    const onClear = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Select items={ITEMS} defaultValue="apple" clearable onClear={onClear} />
    ))
    const trigger = screen.getByRole('combobox')
    const clear = screen.container.querySelector<HTMLElement>('[data-slot="select-clear"]')!
    expect(clear.tagName).toBe('BUTTON')
    expect(clear.tabIndex).toBe(-1)
    expect(clear.className).toContain('outline-none')
    expect(clear.className).not.toContain('focus-visible:ring-')
    expect(clear.getAttribute('aria-label')).toBe('Clear selection')
    expect(trigger.contains(clear)).toBe(false)
    fireEvent.click(clear)
    expect(onClear).toHaveBeenCalledOnce()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(screen.container.querySelector('[data-slot="select-value"]')?.textContent).toBe('')

    // Test keyboard clearing via Backspace on trigger
    const onClearKey = vi.fn<(...args: Array<any>) => void>()
    const screenKey = render(() => (
      <Select items={ITEMS} defaultValue="banana" clearable onClear={onClearKey} />
    ))
    const triggerKey = screenKey.getByRole('combobox')
    fireEvent.keyDown(triggerKey, { key: 'Backspace' })
    expect(onClearKey).toHaveBeenCalledOnce()
    expect(screenKey.container.querySelector('[data-slot="select-value"]')?.textContent).toBe('')
  })

  it('selects values, closes, and restores trigger focus', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <Select items={ITEMS} defaultOpen onValueChange={onChange} />)
    fireEvent.click(within(document.body).getAllByRole('option', { hidden: true })[1]!)
    expect(onChange).toHaveBeenLastCalledWith('banana')
    expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('false')
    await Promise.resolve()
    expect(document.activeElement).toBe(screen.getByRole('combobox'))
  })

  it('scrolls the selected option within the listbox without moving the page', async () => {
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView
    const page = document.documentElement
    const pageScroll = page.scrollTop
    page.scrollTop = 320
    HTMLElement.prototype.scrollIntoView = vi.fn<() => any>(() => {
      page.scrollTop = 0
    })

    try {
      const screen = render(() => <Select items={ITEMS} defaultValue="banana" />)
      fireEvent.click(screen.getByRole('combobox'))

      const listbox = within(document.body).getByRole('listbox', { hidden: true })
      const selected = within(listbox).getByRole('option', { name: 'Banana', hidden: true })
      Object.defineProperties(listbox, {
        clientHeight: { configurable: true, value: 80 },
        scrollHeight: { configurable: true, value: 240 },
      })
      vi.spyOn(listbox, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 120, 80))
      vi.spyOn(selected, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 120, 32))

      await Promise.resolve()
      expect(listbox.scrollTop).toBe(52)
      expect(page.scrollTop).toBe(320)
      expect(selected.hasAttribute('data-selected')).toBe(true)
    } finally {
      HTMLElement.prototype.scrollIntoView = originalScrollIntoView
      page.scrollTop = pageScroll
      vi.restoreAllMocks()
    }
  })

  it('inherits read-only listbox semantics', () => {
    const screen = render(() => <Select items={ITEMS} defaultOpen readOnly />)
    expect(screen.getByRole('combobox').getAttribute('aria-readonly')).toBe('true')
    expect(
      within(document.body).getByRole('listbox', { hidden: true }).getAttribute('aria-readonly'),
    ).toBe('true')
  })

  it('keeps typeahead without exposing search state', () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <Select items={ITEMS} onValueChange={onChange} />)
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'b' })
    expect(onChange).toHaveBeenLastCalledWith('banana')
  })

  it('renders unresolved, empty-string, and numeric values', () => {
    const [value, setValue] = createSignal<string | number | undefined>('missing')
    const screen = render(() => (
      <Select
        items={[
          { label: 'Empty', value: '' },
          { label: 'One', value: 1 },
        ]}
        value={value()}
        onValueChange={setValue}
      />
    ))
    const displayed = () =>
      screen.container.querySelector('[data-slot="select-value"]')?.textContent
    expect(displayed()).toBe('missing')
    flush(() => setValue(''))
    expect(displayed()).toBe('Empty')
    flush(() => setValue(1))
    expect(displayed()).toBe('One')
  })

  it('treats a selected empty string as present for required validation', () => {
    const screen = render(() => (
      <form>
        <Select
          name="choice"
          required
          items={[{ label: 'Explicit empty value', value: '' }]}
          value=""
        />
      </form>
    ))
    const form = screen.container.querySelector('form')!
    expect(form.checkValidity()).toBe(true)
    expect(new FormData(form).getAll('choice')).toEqual([''])
  })

  it('renders groups and separators while navigating only enabled options', () => {
    const screen = render(() => (
      <Select
        defaultOpen
        items={[
          { type: 'group', label: 'Fruit', children: ITEMS },
          { type: 'separator' },
          { type: 'group', label: 'Vegetables', children: [{ label: 'Carrot', value: 'carrot' }] },
          { type: 'group', label: 'Empty', children: [] },
        ]}
      />
    ))
    expect(
      within(document.body)
        .getAllByRole('group')
        .map((group) => group.textContent),
    ).toEqual(['Fruit', 'Vegetables'])
    expect(document.body.querySelector('[data-slot="select-separator"]')).not.toBeNull()
    expect(within(document.body).getAllByRole('option', { hidden: true })).toHaveLength(4)
    expect(
      within(document.body)
        .getByRole('option', { hidden: true, name: 'Cherry' })
        .getAttribute('aria-disabled'),
    ).toBe('true')
    const trigger = screen.getByRole('combobox')
    const listbox = within(document.body).getByRole('listbox', { hidden: true })
    fireEvent.keyDown(listbox, { key: 'Home' })
    fireEvent.keyDown(listbox, { key: 'ArrowDown' })
    fireEvent.keyDown(listbox, { key: 'ArrowDown' })
    fireEvent.keyDown(listbox, { key: 'Enter' })
    expect(trigger.textContent).toContain('Carrot')
  })

  it('moves the highlight with Home, End, ArrowDown, and ArrowUp, and leaves PageDown and PageUp to brace-ui', () => {
    const items = Array.from({ length: 25 }, (_, index) => `Item ${index + 1}`)
    render(() => <Select defaultOpen items={items} />)
    const listbox = within(document.body).getByRole('listbox', { hidden: true })
    const activeOption = () =>
      document.body.querySelector('[data-slot="select-item"][data-highlighted]')

    fireEvent.keyDown(listbox, { key: 'Home' })
    expect(activeOption()?.textContent).toContain('Item 1')

    fireEvent.keyDown(listbox, { key: 'PageDown' })
    expect(activeOption()?.textContent).toContain('Item 1')

    fireEvent.keyDown(listbox, { key: 'PageUp' })
    expect(activeOption()?.textContent).toContain('Item 1')

    fireEvent.keyDown(listbox, { key: 'ArrowDown' })
    expect(activeOption()?.textContent).toContain('Item 2')

    fireEvent.keyDown(listbox, { key: 'End' })
    expect(activeOption()?.textContent).toContain('Item 25')

    fireEvent.keyDown(listbox, { key: 'ArrowUp' })
    expect(activeOption()?.textContent).toContain('Item 24')
  })

  it('omits the empty state for an empty collection', () => {
    render(() => <Select defaultOpen items={[]} />)
    expect(within(document.body).getByRole('listbox')).toBeTruthy()
    expect(document.body.querySelector('[data-slot="select-empty"]')).toBeNull()
    expect(within(document.body).queryByText('No items')).toBeNull()
  })

  it('renders custom emptyRender with static JSX and Component', () => {
    const screen1 = render(() => (
      <Select defaultOpen items={[]} emptyRender={<span>No options</span>} />
    ))
    expect(within(document.body).getByText('No options')).toBeTruthy()
    screen1.unmount()

    const screen2 = render(() => (
      <Select<string>
        defaultOpen
        items={[]}
        defaultValue="custom"
        emptyRender={(props) => (
          <div>
            <span>Value: {String(props.selectedValue)}</span>
            <button type="button" onClick={props.close}>
              Dismiss
            </button>
          </div>
        )}
      />
    ))
    expect(within(document.body).getByText('Value: custom')).toBeTruthy()
    fireEvent.click(within(document.body).getByText('Dismiss'))
    expect(screen2.getByRole('combobox').getAttribute('aria-expanded')).toBe('false')
    screen2.unmount()

    const screen3 = render(() => (
      <Select<string>
        defaultOpen
        items={[]}
        emptyRender={(props) => <span>Value: {String(props.selectedValue)}</span>}
      />
    ))
    expect(within(document.body).getByText('Value: null')).toBeTruthy()
    screen3.unmount()
  })

  it('keeps the trigger structure while loading', () => {
    const screen = render(() => <Select items={ITEMS} defaultValue="apple" clearable loading />)
    expect(screen.getByRole('combobox')).toBeTruthy()
    expect(screen.container.querySelector('[data-loading]')).toBeTruthy()
    expect(screen.container.querySelector('[data-slot="select-clear"]')).toBeNull()
  })

  it('exposes loading state on the trailing slot', () => {
    const [loading, setLoading] = createSignal(false)
    const screen = render(() => <Select items={ITEMS} loading={loading()} />)
    const trailing = screen.container.querySelector('[data-slot="select-trailing"]')!
    expect(trailing).not.toBeNull()
    expect(trailing.hasAttribute('data-loading')).toBe(false)
    flush(() => setLoading(true))
    expect(screen.container.querySelector('[data-slot="select-trailing"]')).toBe(trailing)
    expect(trailing.hasAttribute('data-loading')).toBe(true)
    flush(() => setLoading(false))
    expect(trailing.hasAttribute('data-loading')).toBe(false)
  })

  it('forwards shared content behavior through the reactive local props proxy', async () => {
    const onBottomReached = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Select
        items={ITEMS}
        defaultOpen
        itemRender={(state) => `Rendered ${state.item.label}`}
        itemProps={() => ({ 'data-item-prop': '' })}
        listboxProps={{ 'data-testid': 'forwarded-listbox' }}
        onBottomReached={onBottomReached}
        scrollThreshold={7}
        gutter={8}
        overflowPadding={12}
      />
    ))
    const listbox = within(document.body).getByTestId('forwarded-listbox')
    const first = within(document.body).getAllByRole('option', { hidden: true })[0]!
    expect(first.textContent).toBe('Rendered Apple')
    expect(first.getAttribute('data-item-prop')).toBe('')
    await Promise.resolve()
    Object.defineProperties(listbox, {
      scrollTop: { configurable: true, value: 73 },
      clientHeight: { configurable: true, value: 20 },
      scrollHeight: { configurable: true, value: 100 },
    })
    fireEvent.scroll(listbox)
    expect(onBottomReached).toHaveBeenCalledOnce()
    expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('true')
  })

  it('serializes and resets one logical value', async () => {
    const screen = render(() => (
      <form>
        <Select name="fruit" items={ITEMS} defaultValue="apple" defaultOpen />
      </form>
    ))
    fireEvent.click(within(document.body).getAllByRole('option', { hidden: true })[1]!)
    const form = screen.container.querySelector('form')!
    expect(new FormData(form).getAll('fruit')).toEqual(['banana'])
    form.reset()
    await Promise.resolve()
    expect(new FormData(form).getAll('fruit')).toEqual(['apple'])
  })

  it('updates Form.Field and shows a placeholder for a null selection', () => {
    const { screen, value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({
            choice: v.pipe(
              v.nullable(v.string()),
              v.check((value): value is string => value !== null, 'Choose a fruit'),
            ),
          }),
          initialInput: { choice: null },
          validate: 'input',
        }),
      (form) => (
        <MoraineProvider>
          <form.Form>
            <form.Field name="choice" label="Choice">
              <Select items={ITEMS} placeholder="Choose a fruit" defaultOpen />
            </form.Field>
          </form.Form>
        </MoraineProvider>
      ),
    )

    expect(screen.container.querySelector('[data-slot="select-value"]')?.textContent).toBe(
      'Choose a fruit',
    )
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Banana' }))
    expect(getInput(form)).toEqual({ choice: 'banana' })
    expect(screen.container.querySelector('[data-slot="select-value"]')?.textContent).toBe('Banana')
  })

  it('keeps falsey and null Form.Field values scalar through changes and reset', async () => {
    const { screen, value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ choice: v.nullable(v.union([v.string(), v.number()])) }),
          initialInput: { choice: null as string | number | null },
        }),
      (form) => (
        <MoraineProvider>
          <form.Form>
            <form.Field name="choice" label="Choice">
              <Select
                items={[
                  { label: 'Empty', value: '' },
                  { label: 'Zero', value: 0 },
                ]}
                clearable
                closeOnSelect={false}
                defaultOpen
              />
            </form.Field>
          </form.Form>
        </MoraineProvider>
      ),
    )

    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Empty' }))
    expect(getInput(form)).toEqual({ choice: '' })
    fireEvent.click(screen.container.querySelector<HTMLElement>('[data-slot="select-clear"]')!)
    expect(getInput(form)).toEqual({ choice: null })
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Zero' }))
    expect(getInput(form)).toEqual({ choice: 0 })
    screen.container.querySelector('form')!.reset()
    await Promise.resolve()
    expect(getInput(form)).toEqual({ choice: null })
  })

  it('synchronizes controlled scalar Form.Field values without array projection', () => {
    const [controlled, setControlled] = createSignal<string | number | undefined>('apple')
    const { value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ choice: v.optional(v.union([v.string(), v.number()])) }),
          initialInput: { choice: undefined as string | number | undefined },
        }),
      (form) => (
        <form.Form>
          <form.Field name="choice" label="Choice">
            <Select
              items={[...ITEMS, { label: 'Empty', value: '' }, { label: 'Zero', value: 0 }]}
              value={controlled()}
            />
          </form.Field>
        </form.Form>
      ),
    )

    expect(getInput(form)).toEqual({ choice: 'apple' })
    flush(() => setControlled(0))
    expect(getInput(form)).toEqual({ choice: 0 })
    flush(() => setControlled(''))
    expect(getInput(form)).toEqual({ choice: '' })
    flush(() => setControlled(undefined))
    expect(getInput(form)).toEqual({ choice: '' })
  })

  it('treats value undefined as uncontrolled and applies defaultValue', () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Select
        items={ITEMS}
        value={undefined}
        defaultValue="banana"
        defaultOpen
        onValueChange={onChange}
      />
    ))
    const displayed = () =>
      screen.container.querySelector('[data-slot="select-value"]')?.textContent

    expect(displayed()).toBe('Banana')
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Apple' }))
    expect(onChange).toHaveBeenLastCalledWith('apple')
    expect(displayed()).toBe('Apple')
  })

  it('keeps a defined value authoritative over defaultValue and user selection', () => {
    const [value, setValue] = createSignal<string | undefined>('apple')
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Select
        items={ITEMS}
        value={value()}
        defaultValue="banana"
        defaultOpen
        onValueChange={onChange}
      />
    ))
    const displayed = () =>
      screen.container.querySelector('[data-slot="select-value"]')?.textContent

    expect(displayed()).toBe('Apple')
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Banana' }))
    expect(onChange).toHaveBeenLastCalledWith('banana')
    expect(displayed()).toBe('Apple')
    flush(() => setValue('banana'))
    expect(displayed()).toBe('Banana')
  })

  it('treats value null as a controlled empty selection', () => {
    const [value, setValue] = createSignal<string | null | undefined>('banana')
    const onChange = vi.fn<(next: string | null | undefined) => any>((next) => setValue(next))
    const screen = render(() => (
      <Select
        items={ITEMS}
        value={value()}
        defaultValue="apple"
        defaultOpen
        onValueChange={onChange}
      />
    ))
    const displayed = () =>
      screen.container.querySelector('[data-slot="select-value"]')?.textContent

    expect(displayed()).toBe('Banana')
    flush(() => setValue(null))
    expect(displayed()).toBe('')
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Apple' }))
    expect(onChange).toHaveBeenLastCalledWith('apple')
    expect(displayed()).toBe('Apple')
  })

  it('stays uncontrolled with defaultValue inside a standalone Field without a binding', () => {
    const screen = render(() => (
      <Field name="role" label="Role">
        <Select items={ITEMS} defaultValue="apple" defaultOpen />
      </Field>
    ))
    const displayed = () =>
      screen.container.querySelector('[data-slot="select-value"]')?.textContent

    expect(displayed()).toBe('Apple')
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Banana' }))
    expect(displayed()).toBe('Banana')
    expect(screen.container.querySelector<HTMLInputElement>('input[name="role"]')?.value).toBe(
      'banana',
    )
  })

  it('shows defaultValue inside Form.Field before the binding writes the initial value', async () => {
    const { screen, value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ choice: v.optional(v.string()) }),
        }),
      (form) => (
        <MoraineProvider>
          <form.Form>
            <form.Field name="choice" label="Choice">
              <Select items={ITEMS} defaultValue="apple" />
            </form.Field>
          </form.Form>
        </MoraineProvider>
      ),
    )

    expect(screen.container.querySelector('[data-slot="select-value"]')?.textContent).toBe('Apple')
    await Promise.resolve()
    expect(getInput(form)).toEqual({ choice: 'apple' })
    expect(screen.container.querySelector('[data-slot="select-value"]')?.textContent).toBe('Apple')
  })

  it('hands back to the initial default when a defined value becomes undefined', () => {
    const [value, setValue] = createSignal<string | undefined>('apple')
    const screen = render(() => (
      <Select items={ITEMS} value={value()} defaultValue="banana" defaultOpen />
    ))
    const displayed = () =>
      screen.container.querySelector('[data-slot="select-value"]')?.textContent

    expect(displayed()).toBe('Apple')
    flush(() => setValue(undefined))
    expect(displayed()).toBe('Banana')
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Apple' }))
    expect(displayed()).toBe('Apple')
  })

  it('falls back to the Form.Field value while value is undefined', () => {
    const { screen, value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ choice: v.optional(v.string()) }),
          initialInput: { choice: 'banana' },
        }),
      (form) => (
        <MoraineProvider>
          <form.Form>
            <form.Field name="choice" label="Choice">
              <Select items={ITEMS} value={undefined} defaultOpen />
            </form.Field>
          </form.Form>
        </MoraineProvider>
      ),
    )

    expect(screen.container.querySelector('[data-slot="select-value"]')?.textContent).toBe('Banana')
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Apple' }))
    expect(getInput(form)).toEqual({ choice: 'apple' })
    expect(screen.container.querySelector('[data-slot="select-value"]')?.textContent).toBe('Apple')
  })

  it('routes classes, styles, and class to their slots', () => {
    const screen = render(() => (
      <Select
        items={ITEMS}
        defaultValue="apple"
        clearable
        class="user-root"
        classes={{ trigger: 'user-trigger', value: 'user-value', clear: 'user-clear' }}
        styles={{ trigger: { 'min-width': '200px' } }}
      />
    ))
    const control = screen.container.querySelector<HTMLElement>('[data-slot="select-control"]')!

    expect(control.className).toContain('user-root')
    expect(screen.getByRole('combobox').className).toContain('user-trigger')
    expect(screen.getByRole('combobox').style.minWidth).toBe('200px')
    expect(control.querySelector('[data-slot="select-value"]')!.className).toContain('user-value')
    expect(control.querySelector('[data-slot="select-clear"]')!.className).toContain('user-clear')
  })
})

it('selects, submits, clears, and resets string shorthand values', async () => {
  const onChange = vi.fn<(...args: Array<any>) => void>()
  const screen = render(() => (
    <form>
      <Select
        name="string-fruit"
        items={['Apple', 'Banana']}
        defaultValue="Apple"
        defaultOpen
        clearable
        onValueChange={onChange}
      />
    </form>
  ))
  const form = screen.container.querySelector('form')!
  fireEvent.click(within(document.body).getByRole('option', { name: 'Banana', hidden: true }))
  expect(onChange).toHaveBeenLastCalledWith('Banana')
  expect(new FormData(form).getAll('string-fruit')).toEqual(['Banana'])
  fireEvent.click(screen.container.querySelector<HTMLElement>('[data-slot="select-clear"]')!)
  expect(onChange).toHaveBeenLastCalledWith(null)
  form.reset()
  await Promise.resolve()
  expect(new FormData(form).getAll('string-fruit')).toEqual(['Apple'])
})

it('updates mixed string groups and passes normalized objects to row callbacks', () => {
  const object = { value: 1, label: 'One', extra: true }
  const [keys, setKeys] = createSignal(['Apple', 'Banana'])
  const seen: Array<unknown> = []
  const screen = render(() => (
    <Select<string | typeof object>
      items={[object, { type: 'group', label: 'Fruit', children: keys() }]}
      defaultOpen
      isItemDisabled={(item) => item.value === 'Banana'}
      itemRender={({ item }) => {
        seen.push(item)
        return item.label
      }}
      itemProps={({ item }) => ({ 'data-value': item.value })}
    />
  ))
  expect(seen).toContain(object)
  expect(seen).toContainEqual({ value: 'Apple', label: 'Apple' })
  expect(
    within(document.body)
      .getByRole('option', { name: 'Banana', hidden: true })
      .getAttribute('aria-disabled'),
  ).toBe('true')
  flush(() => setKeys(['Cherry']))
  expect(within(document.body).queryByRole('option', { name: 'Apple', hidden: true })).toBeNull()
  expect(
    within(document.body)
      .getByRole('option', { name: 'Cherry', hidden: true })
      .getAttribute('data-value'),
  ).toBe('Cherry')
  expect(screen.getByRole('combobox')).toBeTruthy()
})

it('supports typeahead with string shorthand', () => {
  const onChange = vi.fn<(...args: Array<any>) => void>()
  const screen = render(() => <Select items={['Apple', 'Banana']} onValueChange={onChange} />)
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'b' })
  expect(onChange).toHaveBeenLastCalledWith('Banana')
})

it('forwards flip fallback placements with alignment and preserves flip=[] on Select', async () => {
  const origWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth')
  const origHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight')
  const origClientWidth = Object.getOwnPropertyDescriptor(document.documentElement, 'clientWidth')
  const origClientHeight = Object.getOwnPropertyDescriptor(document.documentElement, 'clientHeight')
  const origOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
  const origOffsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get() {
      return this.getAttribute('data-slot') === 'select-positioner' ? 100 : 0
    },
  })
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get() {
      return this.getAttribute('data-slot') === 'select-positioner' ? 90 : 0
    },
  })
  const rectSpy = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute('data-slot') === 'select-control') {
        return new DOMRect(120, 170, 100, 28)
      }
      if (this.getAttribute('data-slot') === 'select-positioner') {
        return new DOMRect(0, 0, 100, 90)
      }
      return new DOMRect(0, 0, 0, 0)
    })

  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 })
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 220 })
  Object.defineProperty(document.documentElement, 'clientWidth', {
    configurable: true,
    value: 320,
  })
  Object.defineProperty(document.documentElement, 'clientHeight', {
    configurable: true,
    value: 220,
  })

  try {
    const [flipProp, setFlipProp] = createSignal<boolean | Array<'top-end'>>(['top-end'])
    const view = render(() => <Select items={ITEMS} open placement="bottom" flip={flipProp()} />)

    await waitFor(() => {
      const content = document.body.querySelector('[data-slot="select-content"]')
      expect(content?.getAttribute('data-side')).toBe('top')
      expect(content?.getAttribute('data-align')).toBe('end')
    })

    flush(() => setFlipProp([]))
    await waitFor(() => {
      const content = document.body.querySelector('[data-slot="select-content"]')
      expect(content?.getAttribute('data-side')).toBe('bottom')
    })
    view.unmount()
  } finally {
    rectSpy.mockRestore()
    if (origOffsetWidth) {
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', origOffsetWidth)
    }
    if (origOffsetHeight) {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', origOffsetHeight)
    }
    if (origWidth) {
      Object.defineProperty(window, 'innerWidth', origWidth)
    }
    if (origHeight) {
      Object.defineProperty(window, 'innerHeight', origHeight)
    }
    if (origClientWidth) {
      Object.defineProperty(document.documentElement, 'clientWidth', origClientWidth)
    }
    if (origClientHeight) {
      Object.defineProperty(document.documentElement, 'clientHeight', origClientHeight)
    }
  }
})

describe('select form and keyboard regressions', () => {
  it('keeps the hidden form input out of the tab order and accessibility tree', () => {
    const screen = render(() => (
      <form>
        <Select name="choice" items={ITEMS} defaultValue="apple" />
      </form>
    ))
    const inputs = Array.from(screen.container.querySelectorAll<HTMLInputElement>('input'))
    const named = inputs.filter((input) => input.name === 'choice')
    expect(named).toHaveLength(1)
    expect(named[0]!.type).toBe('text')
    expect(named[0]!.tabIndex).toBe(-1)
    expect(named[0]!.getAttribute('aria-hidden')).toBe('true')
    expect(named[0]!.style.position).toBe('absolute')
    expect(inputs.every((input) => input.tabIndex === -1)).toBe(true)
  })

  it('forwards autoComplete to the hidden form input', () => {
    const screen = render(() => (
      <form>
        <Select name="country" autoComplete="country-name" items={ITEMS} />
      </form>
    ))
    const input = screen.container.querySelector<HTMLInputElement>('input[aria-hidden="true"]')!
    expect(input.getAttribute('autocomplete')).toBe('country-name')
    expect(screen.container.querySelector('[data-slot="select-control"]')).not.toHaveProperty(
      'autoComplete',
      'country-name',
    )
  })

  it('matches a hidden form input change to the corresponding item and ignores typed text', () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <form>
        <Select items={ITEMS} name="choice" onValueChange={onChange} />
      </form>
    ))
    const form = screen.container.querySelector('form')!
    const input = screen.container.querySelector<HTMLInputElement>('input[aria-hidden="true"]')!
    fireEvent.change(input, { target: { value: 'banana' } })
    expect(onChange).toHaveBeenLastCalledWith('banana')
    expect(input.value).toBe('banana')
    fireEvent.change(input, { target: { value: 'Apple' } })
    expect(onChange).toHaveBeenLastCalledWith('apple')
    expect(input.value).toBe('apple')
    fireEvent.input(input, { target: { value: 'typed' } })
    fireEvent.change(input, { target: { value: 'unknown' } })
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(input.value).toBe('apple')
    expect(new FormData(form).getAll('choice')).toEqual(['apple'])
    fireEvent.change(input, { target: { value: 'cherry' } })
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(input.value).toBe('apple')
  })

  it('renders exactly one hidden input, which brace-ui owns', () => {
    const screen = render(() => (
      <form>
        <Select name="choice" items={ITEMS} defaultValue="apple" required />
      </form>
    ))
    expect(screen.container.querySelectorAll('input')).toHaveLength(1)
    expect(screen.container.querySelectorAll('input[aria-hidden="true"]')).toHaveLength(1)
  })

  it('does not select a disabled item through browser autofill', () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <form>
        <Select name="choice" items={ITEMS} onValueChange={onChange} />
      </form>
    ))
    const input = screen.container.querySelector<HTMLInputElement>('input[aria-hidden="true"]')!
    fireEvent.change(input, { target: { value: 'Cherry' } })
    expect(onChange).not.toHaveBeenCalled()
    expect(input.value).toBe('')
  })

  it('leaves the native invalid event uncanceled so the browser shows its bubble', () => {
    const screen = render(() => (
      <form>
        <Select name="choice" items={ITEMS} required />
      </form>
    ))
    const input = screen.container.querySelector<HTMLInputElement>('input[aria-hidden="true"]')!
    const event = new Event('invalid', { cancelable: true })
    input.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
  })

  it('does not block submission of an empty readOnly required select', () => {
    const screen = render(() => (
      <form>
        <Select name="choice" items={ITEMS} required readOnly />
      </form>
    ))
    expect(screen.container.querySelector('form')!.checkValidity()).toBe(true)
  })

  it('omits a selected disabled item and the empty selection from submission', () => {
    const screen = render(() => (
      <form>
        <Select name="choice" items={ITEMS} defaultValue="cherry" />
        <Select name="empty" items={ITEMS} />
      </form>
    ))
    const form = screen.container.querySelector('form')!
    const data = new FormData(form)
    expect(data.has('choice')).toBe(false)
    expect(data.has('empty')).toBe(false)
    expect(form.checkValidity()).toBe(true)
  })

  it('emits field blur only when focus leaves the trigger and popup', async () => {
    const { screen, value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({
            choice: v.pipe(v.nullable(v.string()), v.nonNullable(v.string(), 'Choose a fruit')),
          }),
          initialInput: { choice: null },
          validate: 'blur',
        }),
      (form) => (
        <form.Form>
          <form.Field name="choice" label="Choice">
            <Select items={ITEMS} />
          </form.Field>
          <button type="button">Outside</button>
        </form.Form>
      ),
    )
    const trigger = screen.getByRole('combobox')
    trigger.focus()
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'))
    expect(form.isTouched).toBe(true)
    const option = within(document.body).getAllByRole('option', { hidden: true })[0]!
    option.focus()
    trigger.focus()
    await Promise.resolve()
    expect(screen.queryByText('Choose a fruit')).toBeNull()
    screen.getByRole('button', { name: 'Outside' }).focus()
    await waitFor(() => expect(screen.getByText('Choose a fruit')).toBeTruthy())
  })

  it('buffers closed-trigger typeahead characters', () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Select items={['Apple', 'Banana', 'Avocado']} onValueChange={onChange} />
    ))
    const trigger = screen.getByRole('combobox')
    fireEvent.keyDown(trigger, { key: 'b' })
    fireEvent.keyDown(trigger, { key: 'a' })
    expect(onChange).toHaveBeenLastCalledWith('Banana')
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('skips disabled items on arrow, Home, End, and initial highlight', async () => {
    render(() => (
      <Select
        defaultOpen
        items={[
          { label: 'Locked first', value: 'first', disabled: true },
          { label: 'Apple', value: 'apple' },
          { label: 'Cherry', value: 'cherry', disabled: true },
          { label: 'Banana', value: 'banana' },
          { label: 'Locked last', value: 'last', disabled: true },
        ]}
      />
    ))
    const listbox = within(document.body).getByRole('listbox', { hidden: true })
    const active = () =>
      document.body.querySelector('[data-slot="select-item"][data-highlighted]')?.textContent
    await waitFor(() => expect(active()).toBe('Apple'))
    fireEvent.keyDown(listbox, { key: 'ArrowDown' })
    expect(active()).toBe('Banana')
    fireEvent.keyDown(listbox, { key: 'ArrowDown' })
    expect(active()).toBe('Apple')
    fireEvent.keyDown(listbox, { key: 'ArrowUp' })
    expect(active()).toBe('Banana')
    fireEvent.keyDown(listbox, { key: 'Home' })
    expect(active()).toBe('Apple')
    fireEvent.keyDown(listbox, { key: 'End' })
    expect(active()).toBe('Banana')
    fireEvent.keyDown(listbox, { key: 'PageUp' })
    expect(active()).toBe('Banana')
  })

  it('locks body scroll by default without a click-swallowing backdrop', async () => {
    const onOutside = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <>
        <Select items={ITEMS} defaultOpen />
        <button type="button" onClick={onOutside}>
          Outside
        </button>
      </>
    ))
    await waitFor(() => expect(document.body.style.getPropertyValue('overflow')).toBe('hidden'))
    expect(document.body.querySelector('[data-base-ui-inert]')).toBeNull()
    const outside = screen.getByRole('button', { name: 'Outside' })
    fireEvent.pointerDown(outside)
    fireEvent.click(outside)
    expect(onOutside).toHaveBeenCalledTimes(1)
    screen.unmount()
    expect(document.body.style.getPropertyValue('overflow')).toBe('')
  })

  it('keeps the page scrollable with preventScroll={false}', async () => {
    render(() => <Select items={ITEMS} defaultOpen preventScroll={false} />)
    await waitFor(() =>
      expect(within(document.body).getByRole('listbox', { hidden: true })).toBeTruthy(),
    )
    expect(document.body.style.getPropertyValue('overflow')).toBe('')
  })

  it('closes on Tab', async () => {
    const screen = render(() => <Select items={ITEMS} defaultOpen />)
    const trigger = screen.getByRole('combobox')
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'))
    const listbox = within(document.body).getByRole('listbox', { hidden: true })
    fireEvent.keyDown(listbox, { key: 'Tab' })
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'))
  })

  it('associates grouped options with their group through aria-owns', () => {
    render(() => (
      <Select
        defaultOpen
        items={[
          { type: 'group', label: 'Fruit', children: ITEMS },
          { type: 'group', label: 'Vegetables', children: [{ label: 'Carrot', value: 'carrot' }] },
        ]}
      />
    ))
    const [fruit, vegetables] = within(document.body).getAllByRole('group', { hidden: true })
    const owned = (group: HTMLElement) =>
      (group.getAttribute('aria-owns') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent)
    expect(owned(fruit!)).toEqual(['Apple', 'Banana', 'Cherry'])
    expect(owned(vegetables!)).toEqual(['Carrot'])
    expect(fruit!.getAttribute('aria-labelledby')).toBe(
      within(fruit!).getByText('Fruit').getAttribute('id'),
    )
  })

  it('composes array-form itemProps refs', () => {
    const first = vi.fn<(element: HTMLDivElement) => void>()
    const second = vi.fn<(element: HTMLDivElement) => void>()
    render(() => <Select defaultOpen items={ITEMS} itemProps={() => ({ ref: [first, second] })} />)
    expect(first).toHaveBeenCalledTimes(3)
    expect(second).toHaveBeenCalledTimes(3)
    expect(first.mock.calls[0]![0].getAttribute('role')).toBe('option')
  })
})

describe('select behavior ported from the pre-brace-ui base select', () => {
  it('validates required and focuses the trigger', () => {
    const screen = render(() => (
      <form>
        <Select items={ITEMS} required name="choice" />
      </form>
    ))
    const form = screen.container.querySelector('form')!
    expect(form.checkValidity()).toBe(false)
    expect(document.activeElement).toBe(screen.getByRole('combobox'))
  })

  it('marks the trigger invalid after native validation fails and clears it on reset', async () => {
    const screen = render(() => (
      <form>
        <Select items={ITEMS} required name="choice" />
      </form>
    ))
    const form = screen.container.querySelector('form')!
    const trigger = screen.getByRole('combobox')
    expect(trigger.hasAttribute('aria-invalid')).toBe(false)
    form.checkValidity()
    await waitFor(() => expect(trigger.getAttribute('aria-invalid')).toBe('true'))
    form.reset()
    await waitFor(() => expect(trigger.hasAttribute('aria-invalid')).toBe(false))
  })

  it('submits a single selection as one named value that validates as required', () => {
    const screen = render(() => (
      <form>
        <Select name="choice" items={ITEMS} defaultValue="apple" required />
      </form>
    ))
    const form = screen.container.querySelector('form')!
    expect(form.checkValidity()).toBe(true)
    expect(new FormData(form).getAll('choice')).toEqual(['apple'])
  })

  it('resets uncontrolled values and omits disabled controls from submission', async () => {
    const [disabled, setDisabled] = createSignal(false)
    const screen = render(() => (
      <form>
        <Select
          items={ITEMS}
          name="choice"
          defaultValue="apple"
          defaultOpen
          disabled={disabled()}
          closeOnSelect={false}
        />
      </form>
    ))
    const form = screen.container.querySelector('form')!
    fireEvent.click(within(document.body).getAllByRole('option', { hidden: true })[1]!)
    expect(new FormData(form).get('choice')).toBe('banana')
    form.reset()
    await waitFor(() => expect(new FormData(form).get('choice')).toBe('apple'))
    flush(() => setDisabled(true))
    expect(new FormData(form).has('choice')).toBe(false)
  })

  it.each(['disabled', 'readOnly'] as const)('blocks root %s mutations', (key) => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Select items={ITEMS} {...{ [key]: true }} defaultOpen onValueChange={onChange} />
    ))
    const option = within(document.body).queryAllByRole('option', { hidden: true })[0]
    if (option) {
      fireEvent.click(option)
    }
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'a' })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('disabled items cannot be selected', () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    render(() => <Select items={ITEMS} defaultOpen onValueChange={onChange} />)
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Cherry' }))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('typeahead uses the raw label resolver', () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Select
        items={[
          { value: 1, label: 'Alpha', extra: 'first' },
          { value: 2, label: 'Beta', extra: 'second' },
        ]}
        getItemLabel={(item) => item.extra}
        onValueChange={onChange}
      />
    ))
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 's' })
    expect(onChange).toHaveBeenCalledWith(2)
  })

  it('connects group headings and keeps separators decorative', () => {
    render(() => (
      <Select
        defaultOpen
        items={[
          { type: 'group', label: 'Letters', children: ITEMS.slice(0, 2) },
          { type: 'separator' },
          { type: 'group', label: 'More', children: [{ label: 'Carrot', value: 'carrot' }] },
        ]}
      />
    ))
    const [group] = within(document.body).getAllByRole('group', { hidden: true })
    expect(group!.getAttribute('aria-labelledby')).toBe(
      within(document.body).getByText('Letters').id,
    )
    const separator = document.body.querySelector('[data-slot="select-separator"]')!
    expect(separator.getAttribute('role')).toBe('presentation')
    expect(separator.getAttribute('aria-hidden')).toBe('true')
    const listbox = within(document.body).getByRole('listbox', { hidden: true })
    fireEvent.keyDown(listbox, { key: 'End' })
    expect(
      document.body.querySelector('[data-slot="select-item"][data-highlighted]')?.textContent,
    ).toBe('Carrot')
  })
})

describe('select right-to-left', () => {
  const highlighted = () =>
    document.body.querySelector('[data-slot="select-item"][data-highlighted]')?.textContent

  it('keeps vertical navigation and ignores horizontal arrows in the list', async () => {
    const screen = render(() => (
      <MoraineProvider dir="rtl">
        <Select items={ITEMS} />
      </MoraineProvider>
    ))
    const trigger = screen.getByRole('combobox')
    trigger.focus()
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'))
    const listbox = within(document.body).getByRole('listbox', { hidden: true })
    await waitFor(() => expect(highlighted()).toBe('Apple'))
    fireEvent.keyDown(listbox, { key: 'ArrowDown' })
    await waitFor(() => expect(highlighted()).toBe('Banana'))
    fireEvent.keyDown(listbox, { key: 'ArrowRight' })
    fireEvent.keyDown(listbox, { key: 'ArrowLeft' })
    flush()
    expect(highlighted()).toBe('Banana')
  })
})
