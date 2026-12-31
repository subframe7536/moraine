import { getInput } from '@formisch/solid/v2'
import { fireEvent, render, waitFor, within } from '@solidjs/testing-library'
import { createSignal, flush, untrack } from 'solid-js'
import * as v from 'valibot'
import { describe, expect, onTestFinished, vi, it } from 'vitest'

import { MoraineProvider } from '../../provider/index'
import { renderWithOwner } from '../../test-util/owner-render'
import { scrollViewport } from '../../test-util/virtualizer-layout'
import { createListVirtualizer } from '../../virtualizer'
import { Field } from '../field/field'
import { createForm } from '../index'

import { Combobox } from './combobox'
import type { ComboboxT } from './combobox.types'
const ITEMS = [
  { label: 'Apple', value: 'apple' },
  { label: 'Banana', value: 'banana' },
  { label: 'Cherry', value: 'cherry', disabled: true },
]

describe('combobox', () => {
  it('uses one input focus owner and a secondary non-tab-stop trigger', () => {
    const screen = render(() => <Combobox items={ITEMS} />)
    const input = screen.getByRole('combobox')
    const trigger = screen.getByRole('button', { name: 'Toggle options' })
    expect(input.tagName).toBe('INPUT')
    expect(trigger.getAttribute('data-slot')).toBe('combobox-trigger')
    expect(trigger.tabIndex).toBe(-1)
    expect(trigger.getAttribute('role')).toBeNull()
    expect(screen.container.querySelectorAll('input[data-slot="combobox-input"]')).toHaveLength(1)
  })

  it('announces list autocomplete for an editable input', () => {
    const screen = render(() => <Combobox items={ITEMS} />)
    const input = screen.getByRole<HTMLInputElement>('combobox')
    expect(input.readOnly).toBe(false)
    expect(input.getAttribute('aria-readonly')).toBeNull()
    expect(input.getAttribute('aria-autocomplete')).toBe('list')
    expect(input.getAttribute('autocomplete')).toBe('off')
  })

  it('supports custom autocomplete attribute', () => {
    const screen = render(() => <Combobox items={ITEMS} autoComplete="off email" />)
    const input = screen.getByRole<HTMLInputElement>('combobox')
    expect(input.getAttribute('autocomplete')).toBe('off email')
  })

  it('control clicks do not open by default', () => {
    const screen = render(() => <Combobox items={ITEMS} />)
    const control = screen.container.querySelector<HTMLElement>('[data-slot="combobox-control"]')!
    const input = screen.getByRole('combobox')
    fireEvent.click(control)
    expect(input.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(input)
    expect(input.getAttribute('aria-expanded')).toBe('false')
  })

  it('openOnControlClick=true enables pointer-open', () => {
    const screen = render(() => <Combobox items={ITEMS} openOnControlClick />)
    const input = screen.getByRole('combobox')
    fireEvent.click(input)
    expect(input.getAttribute('aria-expanded')).toBe('true')
  })

  it('typing opens independently of openOnControlClick', () => {
    const screen = render(() => <Combobox items={ITEMS} openOnControlClick={false} />)
    const input = screen.getByRole<HTMLInputElement>('combobox')
    fireEvent.input(input, { target: { value: 'ba' } })
    expect(input.getAttribute('aria-expanded')).toBe('true')
    expect(within(document.body).getAllByRole('option', { hidden: true })).toHaveLength(1)
  })

  it('secondary trigger toggles without bubbling into control open', () => {
    const screen = render(() => <Combobox items={ITEMS} />)
    const input = screen.getByRole('combobox')
    const trigger = screen.getByRole('button', { name: 'Toggle options' })
    fireEvent.click(trigger)
    expect(input.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(trigger)
    expect(input.getAttribute('aria-expanded')).toBe('false')
  })

  it('does not open a read-only field from the trigger and does not promise autocomplete', () => {
    const screen = render(() => <Combobox items={ITEMS} readOnly />)
    const input = screen.getByRole<HTMLInputElement>('combobox')
    const trigger = screen.getByRole('button', { name: 'Toggle options' })
    expect(input.readOnly).toBe(true)
    expect(input.getAttribute('aria-readonly')).toBe('true')
    expect(input.getAttribute('aria-autocomplete')).toBe('none')
    expect(trigger.getAttribute('aria-readonly')).toBe('true')
    fireEvent.click(trigger)
    expect(input.getAttribute('aria-expanded')).toBe('false')
  })

  it('keeps an open read-only listbox marked read-only', () => {
    const screen = render(() => <Combobox items={ITEMS} readOnly defaultOpen />)
    const input = screen.getByRole<HTMLInputElement>('combobox')
    const listbox = within(document.body).getByRole('listbox', { hidden: true })
    expect(listbox.id).toBe(input.getAttribute('aria-controls'))
    expect(listbox.getAttribute('aria-readonly')).toBe('true')
  })

  it('inherits read-only autocomplete semantics from Field', () => {
    const screen = render(() => (
      <Field readOnly>
        <Combobox items={ITEMS} />
      </Field>
    ))
    const input = screen.getByRole<HTMLInputElement>('combobox')
    expect(input.readOnly).toBe(true)
    expect(input.getAttribute('aria-readonly')).toBe('true')
    expect(input.getAttribute('aria-autocomplete')).toBe('none')
  })

  it('validates required selection and submits with the form', () => {
    const screen = render(() => (
      <form>
        <Combobox name="fruit" items={ITEMS} required />
      </form>
    ))
    const form = screen.container.querySelector('form')!
    const input = screen.getByRole<HTMLInputElement>('combobox')
    expect(form.checkValidity()).toBe(false)
    expect(document.activeElement).toBe(input)

    fireEvent.input(input, { target: { value: 'app' } })
    expect(form.checkValidity()).toBe(false)

    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Apple' }))
    expect(form.checkValidity()).toBe(true)
    expect(new FormData(form).getAll('fruit')).toEqual(['apple'])
  })

  it('clear and trigger coexist and clear does not open', () => {
    const onClear = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Combobox items={ITEMS} defaultValue="apple" clearable onClear={onClear} />
    ))
    expect(screen.getByRole('button', { name: 'Toggle options' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
    expect(onClear).toHaveBeenCalledOnce()
    expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('false')
  })

  it('keeps the trigger structurally present while loading', () => {
    const screen = render(() => <Combobox items={ITEMS} defaultValue="apple" clearable loading />)
    const trigger = screen.getByRole('button', { name: 'Loading' })
    expect(trigger.getAttribute('data-slot')).toBe('combobox-trigger')
    expect(trigger.hasAttribute('data-loading')).toBe(true)
  })

  it('keeps query and committed value independent with exit-safe cleanup', async () => {
    const onSearchValueChange = vi.fn<(...args: Array<any>) => void>()
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Combobox
        items={ITEMS}
        defaultValue="apple"
        defaultOpen
        onSearchValueChange={onSearchValueChange}
        onValueChange={onChange}
      />
    ))
    const input = screen.getByRole<HTMLInputElement>('combobox')
    fireEvent.input(input, { target: { value: 'ba' } })
    expect(input.value).toBe('ba')
    fireEvent.click(within(document.body).getByRole('option', { hidden: true }))
    expect(onChange).toHaveBeenLastCalledWith('banana')
    expect(input.value).toBe('Banana')
    await waitFor(() => expect(onSearchValueChange).toHaveBeenLastCalledWith(''))
  })

  it('supports controlled query and external filtering', () => {
    const [query, setQuery] = createSignal('')
    const screen = render(() => (
      <Combobox
        items={ITEMS}
        searchValue={query()}
        onSearchValueChange={setQuery}
        filterMethod={false}
        defaultOpen
      />
    ))
    fireEvent.input(screen.getByRole('combobox'), { target: { value: 'not-filtered' } })
    expect(untrack(query)).toBe('not-filtered')
    expect(within(document.body).getAllByRole('option', { hidden: true })).toHaveLength(3)
  })

  it('keeps a controlled query until the parent applies onSearchValueChange', () => {
    const [query, setQuery] = createSignal('ap')
    const onSearchValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Combobox
        items={ITEMS}
        searchValue={query()}
        onSearchValueChange={onSearchValueChange}
        defaultOpen
      />
    ))
    const input = screen.getByRole<HTMLInputElement>('combobox')
    const options = () => within(document.body).getAllByRole('option', { hidden: true })

    expect(input.value).toBe('ap')
    expect(options().map((option) => option.textContent)).toEqual(['Apple'])

    fireEvent.input(input, { target: { value: 'ap' } })
    expect(onSearchValueChange).not.toHaveBeenCalled()
    expect(untrack(query)).toBe('ap')

    fireEvent.input(input, { target: { value: 'ba' } })
    expect(onSearchValueChange).toHaveBeenCalledExactlyOnceWith('ba')
    expect(untrack(query)).toBe('ap')
    expect(options().map((option) => option.textContent)).toEqual(['Apple'])

    flush(() => setQuery('ba'))
    expect(input.value).toBe('ba')
    expect(options().map((option) => option.textContent)).toEqual(['Banana'])
  })

  it('does not publish partial IME composition', () => {
    const onSearchValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Combobox items={ITEMS} onSearchValueChange={onSearchValueChange} />
    ))
    const input = screen.getByRole('combobox')
    fireEvent.compositionStart(input)
    fireEvent.input(input, { target: { value: 'ば' }, isComposing: true })
    expect(onSearchValueChange).not.toHaveBeenCalled()
    fireEvent.compositionEnd(input, { data: 'ば' })
    expect(onSearchValueChange).toHaveBeenLastCalledWith('ば')
  })

  it('serializes and resets the committed value, not the query', () => {
    const screen = render(() => (
      <form>
        <Combobox name="fruit" items={ITEMS} defaultValue="apple" />
      </form>
    ))
    const form = screen.container.querySelector('form')!
    const input = screen.getByRole('combobox')
    fireEvent.input(input, { target: { value: 'ba' } })

    expect(input.getAttribute('name')).toBeNull()
    expect(new FormData(form).getAll('fruit')).toEqual(['apple'])
    fireEvent.reset(form)
    expect(new FormData(form).getAll('fruit')).toEqual(['apple'])
  })

  it('keeps Form.Field selection values scalar across falsey changes and reset', async () => {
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
              <Combobox
                items={[
                  { label: 'Empty', value: '' },
                  { label: 'Zero', value: 0 },
                ]}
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
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Zero' }))
    expect(getInput(form)).toEqual({ choice: 0 })
    screen.container.querySelector('form')!.reset()
    await Promise.resolve()
    expect(getInput(form)).toEqual({ choice: null })
  })

  it('synchronizes controlled scalar Form.Field values as primitives', () => {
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
            <Combobox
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
      <Combobox items={ITEMS} value={undefined} defaultValue="banana" onValueChange={onChange} />
    ))
    const input = screen.getByRole<HTMLInputElement>('combobox')

    expect(input.value).toBe('Banana')
    fireEvent.click(screen.getByRole('button', { name: 'Toggle options' }))
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Apple' }))
    expect(onChange).toHaveBeenLastCalledWith('apple')
    expect(input.value).toBe('Apple')
  })

  it('keeps a defined value authoritative over defaultValue and user selection', () => {
    const [value, setValue] = createSignal<string | undefined>('apple')
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Combobox items={ITEMS} value={value()} defaultValue="banana" onValueChange={onChange} />
    ))
    const input = screen.getByRole<HTMLInputElement>('combobox')

    expect(input.value).toBe('Apple')
    fireEvent.click(screen.getByRole('button', { name: 'Toggle options' }))
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Banana' }))
    expect(onChange).toHaveBeenLastCalledWith('banana')
    expect(input.value).toBe('Apple')
    flush(() => setValue('banana'))
    expect(input.value).toBe('Banana')
  })

  it('treats value null as a controlled empty selection', () => {
    const [value, setValue] = createSignal<string | null | undefined>('banana')
    const onChange = vi.fn<(next: string | null | undefined) => any>((next) => setValue(next))
    const screen = render(() => (
      <Combobox items={ITEMS} value={value()} defaultValue="apple" onValueChange={onChange} />
    ))
    const input = screen.getByRole<HTMLInputElement>('combobox')

    expect(input.value).toBe('Banana')
    flush(() => setValue(null))
    expect(input.value).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Toggle options' }))
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Apple' }))
    expect(onChange).toHaveBeenLastCalledWith('apple')
    expect(input.value).toBe('Apple')
  })

  it('hands back to the initial default when a defined value becomes undefined', () => {
    const [value, setValue] = createSignal<string | undefined>('apple')
    const screen = render(() => <Combobox items={ITEMS} value={value()} defaultValue="banana" />)
    const input = screen.getByRole<HTMLInputElement>('combobox')

    expect(input.value).toBe('Apple')
    flush(() => setValue(undefined))
    expect(input.value).toBe('Banana')
    fireEvent.click(screen.getByRole('button', { name: 'Toggle options' }))
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Apple' }))
    expect(input.value).toBe('Apple')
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
              <Combobox items={ITEMS} value={undefined} />
            </form.Field>
          </form.Form>
        </MoraineProvider>
      ),
    )
    const input = screen.getByRole<HTMLInputElement>('combobox')

    expect(input.value).toBe('Banana')
    fireEvent.click(screen.getByRole('button', { name: 'Toggle options' }))
    fireEvent.click(within(document.body).getByRole('option', { hidden: true, name: 'Apple' }))
    expect(getInput(form)).toEqual({ choice: 'apple' })
  })

  it('preserves empty-string Form.Field selection when search filtering removes the empty-string item', () => {
    const { screen, value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ choice: v.nullable(v.string()) }),
          initialInput: { choice: '' },
        }),
      (form) => (
        <MoraineProvider>
          <form.Form>
            <form.Field name="choice" label="Choice">
              <Combobox
                items={[
                  { label: 'None', value: '' },
                  { label: 'Apple', value: 'apple' },
                ]}
              />
            </form.Field>
          </form.Form>
        </MoraineProvider>
      ),
    )

    expect(getInput(form)).toEqual({ choice: '' })
    const input = screen.getByRole<HTMLInputElement>('combobox')
    expect(input.value).toBe('None')

    // Filter to hide 'None' (which has value '')
    fireEvent.input(input, { target: { value: 'app' } })
    expect(within(document.body).getAllByRole('option', { hidden: true })).toHaveLength(1)
    expect(within(document.body).queryByRole('option', { hidden: true, name: 'None' })).toBeNull()

    // Form value remains ''
    expect(getInput(form)).toEqual({ choice: '' })
  })

  it('preserves initial empty-string Form.Field selection when defaultSearchValue hides the empty item', () => {
    const { value: form } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ choice: v.nullable(v.string()) }),
          initialInput: { choice: '' },
        }),
      (form) => (
        <MoraineProvider>
          <form.Form>
            <form.Field name="choice" label="Choice">
              <Combobox
                items={[
                  { label: 'None', value: '' },
                  { label: 'Apple', value: 'apple' },
                ]}
                defaultSearchValue="app"
              />
            </form.Field>
          </form.Form>
        </MoraineProvider>
      ),
    )

    expect(getInput(form)).toEqual({ choice: '' })
  })

  it('treats empty string as unselected when items do not contain an empty string value', () => {
    const { screen } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ choice: v.nullable(v.string()) }),
          initialInput: { choice: '' },
        }),
      (form) => (
        <MoraineProvider>
          <form.Form>
            <form.Field name="choice" label="Choice">
              <Combobox items={['Apple', 'Banana']} />
            </form.Field>
          </form.Form>
        </MoraineProvider>
      ),
    )

    expect(new FormData(screen.container.querySelector('form')!).has('choice')).toBe(false)
  })

  it('marks the editable control with data-editable', () => {
    const screen = render(() => <Combobox items={ITEMS} />)
    const control = screen.container.querySelector('[data-slot="combobox-control"]')!
    expect(control.hasAttribute('data-editable')).toBe(true)
  })
})

it('selects, submits, clears, and resets string shorthand values', async () => {
  const onChange = vi.fn<(...args: Array<any>) => void>()
  const screen = render(() => (
    <form>
      <Combobox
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
  fireEvent.click(screen.container.querySelector<HTMLElement>('[data-slot="combobox-clear"]')!)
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
    <Combobox<string | typeof object>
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

it('filters normalized string items and commits a keyboard selection', () => {
  const filterMethod = vi.fn<(query: string, item: { value: string; label: string }) => any>(
    (query, item) => item.label.toLowerCase().includes(query.toLowerCase()),
  )
  const onChange = vi.fn<(...args: Array<any>) => void>()
  const screen = render(() => (
    <Combobox
      items={['Apple', 'Banana']}
      defaultOpen
      filterMethod={filterMethod}
      onValueChange={onChange}
    />
  ))
  const input = screen.getByRole('combobox')
  fireEvent.input(input, { target: { value: 'ban' } })
  expect(within(document.body).getAllByRole('option', { hidden: true })).toHaveLength(1)
  expect(filterMethod).toHaveBeenCalledWith('ban', { value: 'Banana', label: 'Banana' })
  fireEvent.keyDown(input, { key: 'ArrowDown' })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onChange).toHaveBeenLastCalledWith('Banana')
})

it('filters items with Intl.Collator from the provider locale', () => {
  const screen = render(() => (
    <MoraineProvider locale="en-US">
      <Combobox items={['Apple', 'Banana']} defaultOpen />
    </MoraineProvider>
  ))
  fireEvent.input(screen.getByRole('combobox'), { target: { value: 'AP' } })
  expect(within(document.body).getByRole('option', { name: 'Apple', hidden: true })).toBeTruthy()
  expect(within(document.body).queryByRole('option', { name: 'Banana', hidden: true })).toBeNull()
})

it('keeps Home and End on the query caret while the list is open', () => {
  const screen = render(() => <Combobox items={ITEMS} defaultOpen />)
  const input = screen.getByRole<HTMLInputElement>('combobox')
  fireEvent.input(input, { target: { value: 'a' } })
  fireEvent.keyDown(input, { key: 'ArrowDown' })
  const highlighted = () =>
    within(document.body)
      .getAllByRole('option', { hidden: true })
      .find((option) => option.hasAttribute('data-highlighted'))?.textContent
  const current = highlighted()
  input.setSelectionRange(1, 1)
  const home = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Home' })
  input.dispatchEvent(home)
  expect(input.selectionStart).toBe(0)
  expect(input.selectionEnd).toBe(0)
  expect(highlighted()).toBe(current)

  const end = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'End' })
  input.dispatchEvent(end)
  expect(input.selectionStart).toBe(1)
  expect(input.selectionEnd).toBe(1)
  expect(highlighted()).toBe(current)
})

it('lets Enter submit when the open list has nothing to commit', () => {
  const screen = render(() => (
    <form>
      <Combobox items={ITEMS} defaultOpen />
    </form>
  ))
  const input = screen.getByRole('combobox')
  fireEvent.input(input, { target: { value: 'zzzz' } })
  const enter = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' })
  input.dispatchEvent(enter)
  flush()
  expect(enter.defaultPrevented).toBe(false)
  expect(input.getAttribute('aria-expanded')).toBe('false')
})

it('commits Android composition input immediately', () => {
  const userAgent = vi
    .spyOn(navigator, 'userAgent', 'get')
    .mockReturnValue('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36')
  const onSearchValueChange = vi.fn<(...args: Array<any>) => void>()
  try {
    const screen = render(() => (
      <Combobox items={ITEMS} onSearchValueChange={onSearchValueChange} />
    ))
    const input = screen.getByRole('combobox')
    fireEvent.compositionStart(input)
    fireEvent.input(input, { target: { value: 'ば' }, isComposing: true })
    expect(onSearchValueChange).toHaveBeenCalledWith('ば')
  } finally {
    userAgent.mockRestore()
  }
})

it('ignores Enter immediately after compositionend', () => {
  vi.useFakeTimers()
  try {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <Combobox items={ITEMS} defaultOpen onValueChange={onChange} />)
    const input = screen.getByRole('combobox')
    fireEvent.compositionStart(input)
    fireEvent.compositionEnd(input)
    // brace-ui drops the confirming Enter so it cannot submit a form either.
    const enter = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' })
    input.dispatchEvent(enter)
    expect(enter.defaultPrevented).toBe(true)
    expect(onChange).not.toHaveBeenCalled()
  } finally {
    vi.useRealTimers()
  }
})

it('combobox clearable provides non-tabbable button without focus ring and keyboard clear', () => {
  const onClear = vi.fn<(...args: Array<any>) => void>()
  const screen = render(() => (
    <Combobox items={['Apple', 'Banana']} defaultValue="Apple" clearable onClear={onClear} />
  ))
  const clear = screen.container.querySelector<HTMLElement>('[data-slot="combobox-clear"]')!
  expect(clear).toBeTruthy()
  expect(clear.tabIndex).toBe(-1)
  expect(clear.getAttribute('aria-label')).toBe('Clear selection')
  expect(clear.className).toContain('outline-none')
  expect(clear.className).not.toContain('focus-visible:ring-')

  const input = screen.getByRole('combobox')
  // Escape when closed clears
  fireEvent.keyDown(input, { key: 'Escape' })
  expect(onClear).toHaveBeenCalledOnce()
})

it('scrolls a distant initial selection into view once the virtualizer mounts', async () => {
  const items: Array<ComboboxT.Item<string>> = Array.from({ length: 1000 }, (_, index) => ({
    label: `Item ${index}`,
    value: `item-${index}`,
  }))
  // jsdom has no layout; TanStack clamps scroll offsets to `scrollHeight - clientHeight`.
  const scrollHeight = vi
    .spyOn(HTMLElement.prototype, 'scrollHeight', 'get')
    .mockReturnValue(32_000)
  const clientHeight = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(160)
  onTestFinished(() => {
    scrollHeight.mockRestore()
    clientHeight.mockRestore()
  })
  // jsdom has no `Element.scrollTo`, so the scroll the virtualizer requests is recorded here.
  const scrollTo = vi.fn<(...args: Array<any>) => void>()
  Object.defineProperty(Element.prototype, 'scrollTo', { configurable: true, value: scrollTo })
  onTestFinished(() => {
    Reflect.deleteProperty(Element.prototype, 'scrollTo')
  })
  const virtualizer = createListVirtualizer<ComboboxT.Row<ComboboxT.Item<string>>>({
    estimateSize: () => 32,
    ...scrollViewport(200, 160),
  })
  render(() => (
    <Combobox items={items} defaultValue="item-999" defaultOpen virtualizer={virtualizer} />
  ))

  await Promise.resolve()

  // Row 999 ends at 32,000 px; aligning its end to a 160 px viewport gives 31,840.
  expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top: 31_840 }))
})

describe('combobox virtualized keyboard navigation', () => {
  // 300 rows of 32 px in a 160 px viewport: only the first few rows mount, so rows 1-120 and
  // 280-299, which are disabled, are mostly outside the mounted window.
  function setup() {
    const items: Array<ComboboxT.Item<string>> = Array.from({ length: 300 }, (_, index) => ({
      label: `Item ${index}`,
      value: `item-${index}`,
      disabled: (index >= 1 && index <= 120) || index >= 280,
    }))
    const scrollHeight = vi
      .spyOn(HTMLElement.prototype, 'scrollHeight', 'get')
      .mockReturnValue(300 * 32)
    const clientHeight = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(160)
    onTestFinished(() => {
      scrollHeight.mockRestore()
      clientHeight.mockRestore()
    })
    // jsdom has no `Element.scrollTo`; the virtualizer scrolls the highlighted row through it.
    const scrollTo = vi.fn<(...args: Array<any>) => void>()
    Object.defineProperty(Element.prototype, 'scrollTo', { configurable: true, value: scrollTo })
    onTestFinished(() => {
      Reflect.deleteProperty(Element.prototype, 'scrollTo')
    })
    const virtualizer = createListVirtualizer<ComboboxT.Row<ComboboxT.Item<string>>>({
      estimateSize: () => 32,
      ...scrollViewport(200, 160),
    })
    const screen = render(() => <Combobox items={items} defaultOpen virtualizer={virtualizer} />)
    const input = screen.getByRole('combobox')
    const press = (key: string) => {
      fireEvent.keyDown(input, { key })
      flush()
    }
    // Aligning the end of row `index` to the 160 px viewport.
    const rowTop = (index: number) => index * 32 + 32 - 160
    return { press, scrollTo, rowTop }
  }

  it('moves past a disabled run that is not mounted', async () => {
    const { press, scrollTo, rowTop } = setup()
    await Promise.resolve()
    press('ArrowDown')
    press('ArrowDown')
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top: rowTop(121) }))
    press('ArrowDown')
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top: rowTop(122) }))
  })

  it('wraps ArrowUp to the last enabled item outside the mounted window', async () => {
    const { press, scrollTo, rowTop } = setup()
    await Promise.resolve()
    press('ArrowUp')
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top: rowTop(279) }))
  })
})

it('custom emptyRender shows the selected value and its close action dismisses the popup', () => {
  const screen = render(() => (
    <Combobox
      items={[] as Array<string>}
      defaultValue="Banana"
      defaultOpen
      emptyRender={(props) => (
        <button type="button" onClick={props.close}>
          Custom empty {props.selectedValue}
        </button>
      )}
    />
  ))

  fireEvent.click(within(document.body).getByRole('button', { name: 'Custom empty Banana' }))
  expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('false')
})

describe('combobox form and keyboard regressions', () => {
  const highlighted = () =>
    document.body.querySelector('[data-slot="combobox-item"][data-highlighted]')?.textContent

  it('keeps the hidden form input out of the tab order and accessibility tree', () => {
    const screen = render(() => (
      <form>
        <Combobox name="choice" items={ITEMS} defaultValue="apple" />
      </form>
    ))
    const named = Array.from(
      screen.container.querySelectorAll<HTMLInputElement>('input[name="choice"]'),
    )
    expect(named).toHaveLength(1)
    expect(screen.container.querySelectorAll('input[aria-hidden="true"]')).toHaveLength(1)
    expect(named[0]!.type).toBe('text')
    expect(named[0]!.tabIndex).toBe(-1)
    expect(named[0]!.getAttribute('aria-hidden')).toBe('true')
    expect(named[0]!.value).toBe('apple')
  })

  it('matches browser autofill on the hidden form input against the full collection', () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <form>
        <Combobox name="choice" items={ITEMS} onValueChange={onChange} />
      </form>
    ))
    // Nothing is submittable yet, so the hidden input has no `name`.
    expect(screen.container.querySelector('input[name="choice"]')).toBeNull()
    const formInput = screen.container.querySelector<HTMLInputElement>('input[aria-hidden="true"]')!
    fireEvent.change(formInput, { target: { value: 'Banana' } })
    expect(onChange).toHaveBeenLastCalledWith('banana')
    expect(formInput.value).toBe('banana')
    fireEvent.change(formInput, { target: { value: 'unknown' } })
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(formInput.value).toBe('banana')
  })

  it('matches autofill against items hidden by the current search', () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <form>
        <Combobox name="choice" items={ITEMS} defaultSearchValue="app" onValueChange={onChange} />
      </form>
    ))
    const formInput = screen.container.querySelector<HTMLInputElement>('input[aria-hidden="true"]')!
    fireEvent.change(formInput, { target: { value: 'Banana' } })
    expect(onChange).toHaveBeenLastCalledWith('banana')
  })

  it('does not select a disabled item through browser autofill', () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <form>
        <Combobox name="choice" items={ITEMS} onValueChange={onChange} />
      </form>
    ))
    const formInput = screen.container.querySelector<HTMLInputElement>('input[aria-hidden="true"]')!
    fireEvent.change(formInput, { target: { value: 'Cherry' } })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not block submission of an empty readOnly required combobox', () => {
    const screen = render(() => (
      <form>
        <Combobox name="choice" items={ITEMS} required readOnly />
      </form>
    ))
    expect(screen.container.querySelector('form')!.checkValidity()).toBe(true)
  })

  it('omits a selected disabled item from submission', () => {
    const screen = render(() => (
      <form>
        <Combobox name="choice" items={ITEMS} defaultValue="cherry" />
      </form>
    ))
    expect(new FormData(screen.container.querySelector('form')!).has('choice')).toBe(false)
  })

  it('emits field blur when focus leaves the input', async () => {
    const { screen } = renderWithOwner(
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
            <Combobox items={ITEMS} />
          </form.Field>
          <button type="button">Outside</button>
        </form.Form>
      ),
    )
    const input = screen.getByRole('combobox')
    input.focus()
    await Promise.resolve()
    expect(screen.queryByText('Choose a fruit')).toBeNull()
    screen.getByRole('button', { name: 'Outside' }).focus()
    await waitFor(() => expect(screen.getByText('Choose a fruit')).toBeTruthy())
  })

  it('leaves PageUp and PageDown to brace-ui, which does not move the highlight', () => {
    const items = Array.from({ length: 25 }, (_, index) => `Item ${index + 1}`)
    const screen = render(() => <Combobox items={items} defaultOpen />)
    const input = screen.getByRole('combobox')
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(highlighted()).toBe('Item 2')
    fireEvent.keyDown(input, { key: 'PageDown' })
    expect(highlighted()).toBe('Item 2')
    fireEvent.keyDown(input, { key: 'PageUp' })
    expect(highlighted()).toBe('Item 2')
  })

  it('closes on Tab', async () => {
    const screen = render(() => (
      <>
        <Combobox items={ITEMS} />
        <button type="button">Next</button>
      </>
    ))
    const input = screen.getByRole('combobox')
    input.focus()
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    await waitFor(() => expect(input.getAttribute('aria-expanded')).toBe('true'))
    fireEvent.keyDown(input, { key: 'Tab' })
    screen.getByRole('button', { name: 'Next' }).focus()
    await waitFor(() => expect(input.getAttribute('aria-expanded')).toBe('false'))
  })

  it('stays open when onOpenChange cancels a focus-out close', async () => {
    const onOpenChange = vi.fn<(open: boolean, details: { cancel: () => void }) => void>(
      (open, details) => {
        if (!open) {
          details.cancel()
        }
      },
    )
    const screen = render(() => (
      <>
        <Combobox items={ITEMS} onOpenChange={onOpenChange} />
        <button type="button">Next</button>
      </>
    ))
    const input = screen.getByRole('combobox')
    input.focus()
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    await waitFor(() => expect(input.getAttribute('aria-expanded')).toBe('true'))
    screen.getByRole('button', { name: 'Next' }).focus()
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything()))
    expect(input.getAttribute('aria-expanded')).toBe('true')
  })

  it('locks body scroll by default without a click-swallowing backdrop', async () => {
    const screen = render(() => <Combobox items={ITEMS} defaultOpen />)
    await waitFor(() => expect(document.body.style.getPropertyValue('overflow')).toBe('hidden'))
    expect(document.body.querySelector('[data-base-ui-inert]')).toBeNull()
    screen.unmount()
    expect(document.body.style.getPropertyValue('overflow')).toBe('')
  })

  it('associates grouped options with their group through aria-owns', () => {
    render(() => (
      <Combobox defaultOpen items={[{ type: 'group', label: 'Fruit', children: ITEMS }]} />
    ))
    const group = within(document.body).getByRole('group', { hidden: true })
    expect(
      group
        .getAttribute('aria-owns')!
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent),
    ).toEqual(['Apple', 'Banana', 'Cherry'])
  })
})

describe('combobox right-to-left', () => {
  it('keeps vertical navigation and leaves horizontal arrows to the text caret', () => {
    const screen = render(() => (
      <MoraineProvider dir="rtl">
        <Combobox items={ITEMS} defaultOpen />
      </MoraineProvider>
    ))
    const input = screen.getByRole<HTMLInputElement>('combobox')
    const active = () => {
      const id = input.getAttribute('aria-activedescendant')
      return id ? document.getElementById(id)?.textContent : undefined
    }
    input.focus()
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    flush()
    expect(active()).toBe('Apple')
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    flush()
    expect(active()).toBe('Banana')
    for (const key of ['ArrowLeft', 'ArrowRight']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      input.dispatchEvent(event)
      flush()
      expect(event.defaultPrevented).toBe(false)
      expect(active()).toBe('Banana')
    }
  })
})
