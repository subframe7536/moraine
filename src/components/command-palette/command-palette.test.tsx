import { fireEvent, render, waitFor, within } from '@solidjs/testing-library'
import { For, createSignal, flush } from 'solid-js'
import { afterEach, describe, expect, vi, it } from 'vitest'

import { MoraineProvider } from '../../provider'
import { finishExitMotion } from '../../test-util/overlay-test'
import { defineTheme } from '../../theme'
import { Dialog } from '../dialog'

import { CommandPalette } from './command-palette'
import type { CommandPaletteT } from './command-palette.types'
const body = () => within(document.body)

afterEach(() => {
  vi.useRealTimers()
})

const GROUPS: Array<CommandPaletteT.Group> = [
  {
    type: 'group',
    label: 'Actions',
    children: [
      {
        value: 'new-file',
        label: 'New File',
        leadingRender: () => <span class="i-lucide-file-plus" />,
        trailingRender: () => <span>⌘N</span>,
      },
      {
        value: 'open-folder',
        label: 'Open Folder',
        leadingRender: () => <span class="i-lucide-folder-open" />,
      },
      { value: 'disabled-action', label: 'Disabled Action', disabled: true },
    ],
  },
  {
    type: 'group',
    label: 'Navigation',
    children: [
      { value: 'go-dashboard', label: 'Go to Dashboard' },
      { value: 'go-settings', label: 'Go to Settings' },
    ],
  },
]

describe('commandPalette', () => {
  it('keeps an identified listbox around the empty state', () => {
    const screen = render(() => <CommandPalette items={[]} autoFocus={false} />)
    const input = screen.getByRole('combobox')
    const listbox = screen.getByRole('listbox')
    expect(input.getAttribute('aria-controls')).toBe(listbox.id)
    expect(input.getAttribute('aria-label')).toBe('Search...')
    expect(listbox.querySelector('[data-slot="command-palette-empty"]')?.textContent).toBe(
      'No results.',
    )
  })

  it('keeps explicit input naming ahead of the placeholder fallback', () => {
    const labelled = render(() => (
      <CommandPalette
        items={[]}
        autoFocus={false}
        inputProps={{ 'aria-labelledby': 'search-title' }}
      />
    ))
    const input = labelled.getByRole('combobox')
    expect(input.getAttribute('aria-labelledby')).toBe('search-title')
    expect(input.hasAttribute('aria-label')).toBe(false)
    labelled.unmount()

    const named = render(() => (
      <CommandPalette
        items={[]}
        autoFocus={false}
        inputProps={{ 'aria-label': 'Find a command' }}
      />
    ))
    expect(named.getByRole('combobox').getAttribute('aria-label')).toBe('Find a command')
  })

  it('protects virtual row identity and positional semantics', () => {
    render(() => (
      <CommandPalette
        autoFocus={false}
        items={[{ type: 'group', children: [{ value: 'run', label: 'Run' }] }]}
        virtualizer={{
          scrollToIndex: () => {},
          virtualRender: (context) => (
            <For each={context.entries}>
              {(entry) =>
                context.render(entry, 0, {
                  id: 'wrong-row',
                  role: 'button',
                  'aria-selected': false,
                  'aria-posinset': 99,
                  'aria-setsize': 99,
                })
              }
            </For>
          ),
        }}
      />
    ))
    const option = body().getByRole('option')
    expect(option.id).not.toBe('wrong-row')
    expect(option.getAttribute('aria-selected')).toBe('true')
    expect(option.getAttribute('aria-posinset')).toBe('1')
    expect(option.getAttribute('aria-setsize')).toBe('1')
    expect(option.getAttribute('data-slot')).toBe('command-palette-item')
  })

  it('updates replacement item data in a retained virtual row renderer', () => {
    const initial = { value: 'run', label: 'Run', disabled: false }
    const replacement = { value: 'run', label: 'Run again', disabled: true }
    const [item, setItem] = createSignal(initial)
    const onSelect = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <CommandPalette
        autoFocus={false}
        items={[{ type: 'group', children: [item()] }]}
        onSelect={onSelect}
        itemRender={(context) => (
          <span>
            {context.item.label}:{context.disabled ? 'disabled' : 'enabled'}
          </span>
        )}
        virtualizer={{
          scrollToIndex: () => {},
          virtualRender: (context) => {
            const entry = context.entries[0]!
            return context.render(entry, 0, { 'data-index': 0 })
          },
        }}
      />
    ))

    expect(body().getByRole('option').textContent).toBe('Run:enabled')
    flush(() => setItem(replacement))
    const disabledOption = body().getByRole('option')
    expect(disabledOption.textContent).toBe('Run again:disabled')
    expect(disabledOption.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(disabledOption)
    expect(onSelect).not.toHaveBeenCalled()

    const enabled = { ...replacement, disabled: false }
    flush(() => setItem(enabled))
    const enabledOption = body().getByRole('option')
    expect(enabledOption.textContent).toBe('Run again:enabled')
    fireEvent.click(enabledOption)
    expect(onSelect).toHaveBeenCalledWith(enabled)
  })

  it('protects listbox and option semantics from forwarded props', async () => {
    const select = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <CommandPalette
        autoFocus={false}
        items={[{ type: 'group', children: [{ value: 'run', label: 'Run' }] }]}
        onSelect={select}
        listboxProps={{ id: 'wrong', role: 'menu', 'data-slot': 'wrong-list' }}
        itemProps={() => ({
          id: 'wrong-item',
          role: 'button',
          'aria-selected': false,
          'data-slot': 'wrong-item',
          onClick: (event) => event.preventDefault(),
        })}
      />
    ))
    const input = body().getByRole('combobox')
    const listbox = body().getByRole('listbox')
    const option = body().getByRole('option')
    expect(listbox.id).not.toBe('wrong')
    expect(input.getAttribute('aria-controls')).toBe(listbox.id)
    expect(option.id).not.toBe('wrong-item')
    expect(input.getAttribute('aria-activedescendant')).toBe(option.id)
    expect(option.getAttribute('aria-selected')).toBe('true')
    expect(listbox.getAttribute('data-slot')).toBe('command-palette-listbox')
    expect(option.getAttribute('data-slot')).toBe('command-palette-item')
    fireEvent.click(option)
    expect(select).not.toHaveBeenCalled()
  })

  it('forwards ref to root div and inputRef to input element', async () => {
    let rootRef: HTMLDivElement | undefined
    let inputRef: HTMLInputElement | undefined
    render(() => (
      <CommandPalette
        ref={(el) => (rootRef = el)}
        inputRef={(el) => (inputRef = el)}
        items={GROUPS}
      />
    ))
    await waitFor(() => {
      expect(rootRef).toBeInstanceOf(HTMLDivElement)
      expect(inputRef).toBeInstanceOf(HTMLInputElement)
    })
  })
  it('focuses the standalone input without a native autofocus attribute', async () => {
    render(() => <CommandPalette items={GROUPS} />)

    await waitFor(() => {
      const input = document.body.querySelector(
        '[data-slot="command-palette-input"]',
      ) as HTMLInputElement

      expect(input).not.toBeNull()
      expect(input.hasAttribute('autofocus')).toBe(false)
      expect(document.activeElement).toBe(input)
    })
  })

  it('renders the search input, group labels, items, and per-item leading and trailing content', () => {
    render(() => <CommandPalette items={GROUPS} autoFocus={false} />)

    expect(body().getByPlaceholderText('Search...')).toBeTruthy()
    expect(body().getByRole('group', { name: 'Actions' })).toBeTruthy()
    expect(body().getByRole('group', { name: 'Navigation' })).toBeTruthy()
    expect(body().getAllByRole('option')).toHaveLength(5)

    const newFile = body().getByRole('option', { name: /New File/ })
    expect(newFile.querySelector('[data-slot="command-palette-item-leading"]')).not.toBeNull()
    expect(within(newFile).getByText('⌘N')).toBeTruthy()
    const dashboard = body().getByRole('option', { name: 'Go to Dashboard' })
    expect(dashboard.querySelector('[data-slot="command-palette-item-leading"]')).toBeNull()
    expect(dashboard.querySelector('[data-slot="command-palette-item-trailing"]')).toBeNull()
  })

  it('filters as the user types, reports the term, and shows the empty state without matches', () => {
    const onSearchValueChange = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <CommandPalette items={GROUPS} autoFocus={false} onSearchValueChange={onSearchValueChange} />
    ))
    const input = body().getByRole('combobox')

    fireEvent.input(input, { target: { value: 'settings' } })
    expect(onSearchValueChange).toHaveBeenLastCalledWith('settings')
    expect(
      body()
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Go to Settings'])
    expect(body().queryByRole('group', { name: 'Actions' })).toBeNull()

    fireEvent.input(input, { target: { value: 'zzz' } })
    expect(body().queryByRole('option')).toBeNull()
    expect(body().getByText('No results.')).toBeTruthy()
  })

  it('keeps a controlled searchValue until the parent updates it', () => {
    const [term, setTerm] = createSignal('settings')
    render(() => <CommandPalette items={GROUPS} autoFocus={false} searchValue={term()} />)
    const input = body().getByRole<HTMLInputElement>('combobox')

    expect(input.value).toBe('settings')
    flush(() => setTerm('dashboard'))
    expect(input.value).toBe('dashboard')
    expect(
      body()
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Go to Dashboard'])
  })

  it('moves the highlight through enabled commands with wrapping and ignores disabled ones', () => {
    const onSelect = vi.fn<(...args: Array<any>) => void>()
    render(() => <CommandPalette items={GROUPS} autoFocus={false} onSelect={onSelect} />)
    const input = body().getByRole('combobox')
    const active = () => document.getElementById(input.getAttribute('aria-activedescendant')!)

    expect(active()?.textContent).toContain('New File')
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(active()?.textContent).toContain('Open Folder')
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(active()?.textContent).toContain('Go to Dashboard')

    fireEvent.keyDown(input, { key: 'ArrowUp' })
    fireEvent.keyDown(input, { key: 'ArrowUp' })
    fireEvent.keyDown(input, { key: 'ArrowUp' })
    expect(active()?.textContent).toContain('Go to Settings')

    fireEvent.click(body().getByRole('option', { name: 'Disabled Action' }))
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('fires item and palette selection callbacks and closes by default', async () => {
    const onItemSelect = vi.fn<(...args: Array<any>) => void>()
    const onSelect = vi.fn<(...args: Array<any>) => void>()
    const onCloseRequest = vi.fn<(...args: Array<any>) => void>()
    const selectedItem = { value: 'action', label: 'Action', onSelect: onItemSelect }

    render(() => (
      <CommandPalette
        items={[{ type: 'group', children: [selectedItem] }]}
        onSelect={onSelect}
        onCloseRequest={onCloseRequest}
      />
    ))

    await waitFor(() => body().getByText('Action'))

    const item = document.body.querySelector('[data-slot="command-palette-item"]') as HTMLElement
    fireEvent.click(item)

    expect(onItemSelect).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenCalledWith(selectedItem)
    expect(onCloseRequest).toHaveBeenCalledTimes(1)
  })

  it('prevents mouse pointerdown but preserves touch and pen tap synthesis', async () => {
    const onSelect = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <CommandPalette
        items={[{ type: 'group', children: [{ value: 'action', label: 'Action' }] }]}
        closeOnSelect={false}
        onSelect={onSelect}
      />
    ))
    const item = body()
      .getByText('Action')
      .closest('[data-slot="command-palette-item"]') as HTMLElement
    const mouseEvent = new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      pointerType: 'mouse',
    })
    const touchEvent = new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      pointerType: 'touch',
    })
    const penEvent = new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      pointerType: 'pen',
    })

    item.dispatchEvent(mouseEvent)
    item.dispatchEvent(touchEvent)
    item.dispatchEvent(penEvent)
    fireEvent.click(item)

    expect(mouseEvent.defaultPrevented).toBe(true)
    expect(touchEvent.defaultPrevented).toBe(false)
    expect(penEvent.defaultPrevented).toBe(false)
    expect(onSelect).toHaveBeenCalledTimes(1)
  })

  it('preserves caller pointerdown cancellation', () => {
    render(() => (
      <CommandPalette
        items={[{ type: 'group', children: [{ value: 'action', label: 'Action' }] }]}
        itemProps={() => ({ onPointerDown: (event) => event.preventDefault() })}
      />
    ))
    const item = body()
      .getByText('Action')
      .closest('[data-slot="command-palette-item"]') as HTMLElement
    const touchEvent = new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      pointerType: 'touch',
    })

    item.dispatchEvent(touchEvent)

    expect(touchEvent.defaultPrevented).toBe(true)
  })

  it('keeps the palette open when closeOnSelect is false', async () => {
    const onSelect = vi.fn<(...args: Array<any>) => void>()
    const onCloseRequest = vi.fn<(...args: Array<any>) => void>()

    render(() => (
      <CommandPalette
        items={[{ type: 'group', children: [{ value: 'action', label: 'Action' }] }]}
        closeOnSelect={false}
        onSelect={onSelect}
        onCloseRequest={onCloseRequest}
      />
    ))

    await waitFor(() => body().getByText('Action'))
    fireEvent.click(
      document.body.querySelector('[data-slot="command-palette-item"]') as HTMLElement,
    )

    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onCloseRequest).not.toHaveBeenCalled()
    expect(document.body.querySelector('[data-slot="command-palette-item"]')).not.toBeNull()
  })

  it('activates the highlighted item on Enter', async () => {
    const onSelect = vi.fn<(...args: Array<any>) => void>()

    render(() => (
      <CommandPalette
        items={[
          {
            type: 'group',
            children: [
              { value: 'first', label: 'First' },
              { value: 'second', label: 'Second' },
            ],
          },
        ]}
        onSelect={onSelect}
      />
    ))

    const input = body().getByPlaceholderText('Search...')
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onSelect).toHaveBeenCalledTimes(1)
  })

  it('does not activate a command from composition Enter events', () => {
    vi.useFakeTimers()
    const onSelect = vi.fn<(...args: Array<any>) => void>()
    const onCloseRequest = vi.fn<(...args: Array<any>) => void>()
    const onCompositionStart = vi.fn<(...args: Array<any>) => void>()
    const onCompositionEnd = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <CommandPalette
        items={[{ type: 'group', children: [{ value: 'action', label: 'Action' }] }]}
        filterMethod={false}
        onSelect={onSelect}
        onCloseRequest={onCloseRequest}
        inputProps={{ onCompositionStart, onCompositionEnd }}
      />
    ))
    const input = screen.getByRole('combobox')

    fireEvent.compositionStart(input)
    fireEvent.input(input, { target: { value: '候補' } })
    const composingEnter = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'Enter',
    })
    input.dispatchEvent(composingEnter)

    fireEvent.compositionEnd(input)
    const completionEnter = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'Enter',
    })
    input.dispatchEvent(completionEnter)

    expect((input as HTMLInputElement).value).toBe('候補')
    expect(onCompositionStart).toHaveBeenCalledOnce()
    expect(onCompositionEnd).toHaveBeenCalledOnce()
    expect(composingEnter.defaultPrevented).toBe(false)
    expect(completionEnter.defaultPrevented).toBe(false)
    expect(onSelect).not.toHaveBeenCalled()
    expect(onCloseRequest).not.toHaveBeenCalled()

    vi.advanceTimersByTime(100)
    const intentionalEnter = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'Enter',
    })
    input.dispatchEvent(intentionalEnter)

    expect(intentionalEnter.defaultPrevented).toBe(true)
    expect(onSelect).toHaveBeenCalledOnce()
    expect(onCloseRequest).toHaveBeenCalledOnce()
  })

  it('ignores Enter that follows a second composition session shortly after it ends', () => {
    vi.useFakeTimers()
    const onSelect = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <CommandPalette
        items={[{ type: 'group', children: [{ value: 'action', label: 'Action' }] }]}
        onSelect={onSelect}
      />
    ))
    const input = screen.getByRole('combobox')

    fireEvent.compositionStart(input)
    fireEvent.compositionEnd(input)
    vi.advanceTimersByTime(50)
    fireEvent.compositionStart(input)
    fireEvent.compositionEnd(input)
    vi.advanceTimersByTime(50)

    const guardedEnter = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'Enter',
    })
    input.dispatchEvent(guardedEnter)
    expect(guardedEnter.defaultPrevented).toBe(false)
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('does not filter on partial IME composition', () => {
    const onSearchValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <CommandPalette items={GROUPS} onSearchValueChange={onSearchValueChange} />
    ))
    const input = screen.getByRole('combobox')
    fireEvent.compositionStart(input)
    fireEvent.input(input, { target: { value: 'zzzz' } })
    expect(onSearchValueChange).not.toHaveBeenCalled()
    expect(body().getByRole('option', { name: /New File/ })).not.toBeNull()
    fireEvent.compositionEnd(input)
    expect(onSearchValueChange).toHaveBeenCalledWith('zzzz')
    expect(body().queryByRole('option', { name: /New File/ })).toBeNull()
  })

  it('truncates committed search text to searchMaxLength', () => {
    const onSearchValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <CommandPalette
        items={GROUPS}
        autoFocus={false}
        searchMaxLength={3}
        onSearchValueChange={onSearchValueChange}
      />
    ))
    const input = screen.getByRole<HTMLInputElement>('combobox')
    expect(input.maxLength).toBe(3)
    fireEvent.compositionStart(input)
    fireEvent.input(input, { target: { value: 'settings' } })
    fireEvent.compositionEnd(input)
    expect(onSearchValueChange).toHaveBeenLastCalledWith('set')
    expect(input.value).toBe('set')
    expect(body().getByRole('option', { name: /Settings/ })).not.toBeNull()
  })

  it('keeps Home and End on the search caret', () => {
    const screen = render(() => <CommandPalette items={GROUPS} />)
    const input = screen.getByRole('combobox')
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    const highlighted = () =>
      body()
        .getAllByRole('option')
        .find((option) => option.hasAttribute('data-highlighted'))?.textContent
    const current = highlighted()
    const home = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Home' })
    input.dispatchEvent(home)
    expect(home.defaultPrevented).toBe(false)
    expect(highlighted()).toBe(current)
  })

  it('supports overriding built-in icons', () => {
    const [loading, setLoading] = createSignal(false)
    render(() => (
      <CommandPalette
        autoFocus={false}
        closable
        leading="icon-hash"
        loadingIcon="icon-reload"
        closeIcon="icon-minus"
        loading={loading()}
        items={GROUPS}
      />
    ))
    const leading = () =>
      document.body.querySelector<HTMLElement>('[data-slot="command-palette-input-leading"]')!
    const close = document.body.querySelector<HTMLElement>(
      '[data-slot="command-palette-close"] > *',
    )!

    expect(leading().className).toContain('icon-hash')
    expect(leading().hasAttribute('aria-busy')).toBe(false)
    expect(close.className).toContain('icon-minus')

    flush(() => setLoading(true))
    expect(leading().className).toContain('icon-reload')
    expect(leading().getAttribute('aria-busy')).toBe('true')
  })

  it('shows a close button only when closable and reports clicks through onCloseRequest', () => {
    const onCloseRequest = vi.fn<(...args: Array<any>) => void>()
    const closable = render(() => (
      <CommandPalette items={GROUPS} autoFocus={false} closable onCloseRequest={onCloseRequest} />
    ))
    fireEvent.click(closable.getByRole('button', { name: 'Close' }))
    expect(onCloseRequest).toHaveBeenCalledTimes(1)
    closable.unmount()

    const plain = render(() => <CommandPalette items={GROUPS} autoFocus={false} />)
    expect(plain.queryByRole('button', { name: 'Close' })).toBeNull()
  })

  it('composes with Dialog for trigger and controlled close behavior', async () => {
    const [open, setOpen] = createSignal(false)

    render(() => (
      <Dialog open={open()} onOpenChange={setOpen} closable={false}>
        <Dialog.Trigger as="button" type="button">
          Open palette
        </Dialog.Trigger>
        <Dialog.Content>
          <Dialog.Body>
            <CommandPalette items={GROUPS} closable onCloseRequest={() => setOpen(false)} />
          </Dialog.Body>
        </Dialog.Content>
      </Dialog>
    ))

    expect(document.body.querySelector('[data-slot="command-palette-input"]')).toBeNull()
    fireEvent.click(document.body.querySelector('[data-slot="dialog-trigger"]') as HTMLElement)

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="command-palette-input"]')).not.toBeNull()
      expect(document.activeElement).toBe(
        document.body.querySelector('[data-slot="command-palette-input"]'),
      )
    })

    fireEvent.click(
      document.body.querySelector('[data-slot="command-palette-close"]') as HTMLElement,
    )
    await finishExitMotion()

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="command-palette-input"]')).toBeNull()
    })
  })

  it('disabled item has data-disabled attribute', async () => {
    render(() => <CommandPalette items={GROUPS} />)

    await waitFor(() => {
      const items = document.body.querySelectorAll('[data-slot="command-palette-item"]')
      const disabledItem = [...items].find((el) => el.getAttribute('data-disabled') !== null)
      expect(disabledItem).toBeTruthy()
    })
  })

  it('renders custom placeholder', async () => {
    render(() => <CommandPalette items={GROUPS} placeholder="Type a command..." />)

    await waitFor(() => {
      expect(body().getByPlaceholderText('Type a command...')).toBeTruthy()
    })
  })

  it('routes classes and styles to each slot', () => {
    render(() => (
      <CommandPalette
        autoFocus={false}
        closable
        items={GROUPS}
        classes={{
          root: 'user-root',
          inputWrapper: 'user-input-wrapper',
          input: 'user-input',
          listbox: 'user-listbox',
          footer: 'user-footer',
          group: 'user-group',
          groupLabel: 'user-group-label',
          item: 'user-item',
          itemTrailing: 'user-item-trailing',
          inputLeading: 'user-input-leading',
          close: 'user-close',
        }}
        styles={{ footer: { width: '200px' } }}
        footerRender={() => <span>Footer content</span>}
      />
    ))
    const slot = (name: string) =>
      document.body.querySelector<HTMLElement>(`[data-slot="command-palette-${name}"]`)!

    expect(slot('input-wrapper').className).toContain('user-input-wrapper')
    expect(slot('input').className).toContain('user-input')
    expect(slot('listbox').className).toContain('user-listbox')
    expect(slot('footer').className).toContain('user-footer')
    expect(slot('footer').style.width).toBe('200px')
    expect(slot('group').className).toContain('user-group')
    expect(slot('group-label').className).toContain('user-group-label')
    expect(slot('item').className).toContain('user-item')
    expect(slot('item-trailing').className).toContain('user-item-trailing')
    expect(slot('input-leading').className).toContain('user-input-leading')
    expect(slot('close').className).toContain('user-close')
    expect(document.body.querySelector('[data-slot="command-palette"]')!.className).toContain(
      'user-root',
    )
  })

  it('routes classes and styles to the empty slot', () => {
    render(() => (
      <CommandPalette
        autoFocus={false}
        items={[]}
        classes={{ empty: 'user-empty' }}
        styles={{ empty: { width: '200px' } }}
      />
    ))
    const empty = document.body.querySelector<HTMLElement>('[data-slot="command-palette-empty"]')!

    expect(empty.className).toContain('user-empty')
    expect(empty.style.width).toBe('200px')
  })

  it('warns for duplicate item values while keeping items renderable', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    render(() => (
      <CommandPalette
        items={[
          {
            type: 'group',
            children: [
              { value: 'dup', label: 'First' },
              { value: 'dup', label: 'Second' },
            ],
          },
        ]}
      />
    ))

    await waitFor(() => {
      expect(body().getByText('First')).toBeTruthy()
      expect(body().getByText('Second')).toBeTruthy()
    })

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('[moraine] CommandPalette'))
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('duplicate item value "dup"'))
    warnSpy.mockRestore()
  })

  it('renders footerRender and emptyRender with current state', async () => {
    render(() => (
      <CommandPalette
        items={[]}
        searchValue="missing"
        emptyRender={(ctx) => <span>Empty {ctx.searchValue}</span>}
        footerRender={(ctx) => <span>Groups {ctx.groups.length}</span>}
      />
    ))

    await waitFor(() => {
      expect(body().getByText('Empty missing')).toBeTruthy()
      expect(body().getByText('Groups 0')).toBeTruthy()
    })
  })

  it('keeps the list unchanged on Backspace with an empty input', async () => {
    render(() => <CommandPalette items={GROUPS} />)

    const input = body().getByPlaceholderText('Search...')
    fireEvent.keyDown(input, { key: 'Backspace' })

    await waitFor(() => {
      expect(body().getByText('New File')).toBeTruthy()
      expect(body().getByText('Go to Dashboard')).toBeTruthy()
    })
  })

  it('passes filtered visibleGroups to footerRender', async () => {
    render(() => (
      <CommandPalette
        items={GROUPS}
        searchValue="Settings"
        footerRender={(ctx) => (
          <span>Visible {ctx.visibleGroups.flatMap((group) => group.children ?? []).length}</span>
        )}
      />
    ))

    await waitFor(() => {
      expect(body().getByText('Visible 1')).toBeTruthy()
    })
  })

  it('passes filtered visibleGroups to emptyRender', async () => {
    render(() => (
      <CommandPalette
        items={GROUPS}
        searchValue="missing"
        emptyRender={(ctx) => (
          <span>
            Empty {ctx.searchValue}:
            {ctx.visibleGroups.flatMap((group) => group.children ?? []).length}
          </span>
        )}
      />
    ))

    await waitFor(() => {
      expect(body().getByText('Empty missing:0')).toBeTruthy()
    })
  })

  it('supports custom itemRender with runtime item context', async () => {
    render(() => (
      <CommandPalette
        items={[
          {
            type: 'group',
            children: [{ value: 'action', label: 'Action', description: 'Run it' }],
          },
        ]}
        itemRender={(ctx) => (
          <span data-testid="custom-item">
            {ctx.item.label}:{ctx.item.description}:{ctx.highlighted ? 'highlighted' : 'idle'}
          </span>
        )}
      />
    ))

    await waitFor(() => {
      expect(body().getByTestId('custom-item').textContent).toBe('Action:Run it:highlighted')
    })
  })

  it('passes filtered visibleGroups to itemRender', async () => {
    render(() => (
      <CommandPalette
        items={GROUPS}
        searchValue="Settings"
        itemRender={(ctx) => (
          <span data-testid="visible-groups">
            {ctx.item.value}:{ctx.visibleGroups.flatMap((group) => group.children ?? []).length}
          </span>
        )}
      />
    ))

    await waitFor(() => {
      expect(body().getByTestId('visible-groups').textContent).toBe('go-settings:1')
    })
  })

  it('infers custom item metadata in itemRender', async () => {
    interface CustomItem extends CommandPaletteT.Item {
      route: string
    }

    render(() => (
      <CommandPalette<CustomItem>
        items={[
          {
            type: 'group',
            label: 'g',
            children: [{ value: 'action', label: 'Action', route: '/docs/action' }],
          },
        ]}
        itemRender={(ctx) => (
          <span data-testid="typed-item">
            {ctx.group.label}:{ctx.item.route}
          </span>
        )}
      />
    ))

    await waitFor(() => {
      expect(body().getByTestId('typed-item').textContent).toBe('g:/docs/action')
    })
  })

  it('places the description by the resolved descriptionPosition, honoring theme defaults', async () => {
    const [descriptionPosition, setDescriptionPosition] = createSignal<
      'bottom' | 'trailing' | undefined
    >()
    render(() => (
      <MoraineProvider
        theme={defineTheme({
          commandPalette: { defaultVariants: { descriptionPosition: 'trailing' } },
        })}
      >
        <CommandPalette
          descriptionPosition={descriptionPosition()}
          items={[
            {
              type: 'group',
              children: [{ value: 'item', label: 'Item', description: 'Description' }],
            },
          ]}
        />
      </MoraineProvider>
    ))

    await waitFor(() => {
      expect(body().getByText('Item')).not.toBeNull()
    })

    const item = body().getByText('Item').closest('[data-slot="command-palette-item"]')!
    const wrapper = item.querySelector('[data-slot="command-palette-item-wrapper"]')!
    const label = item.querySelector('[data-slot="command-palette-item-label"]')!
    const description = item.querySelector('[data-slot="command-palette-item-description"]')!

    expect(description.parentElement).toBe(label)

    flush(() => setDescriptionPosition('bottom'))

    expect(
      item.querySelector('[data-slot="command-palette-item-description"]')?.parentElement,
    ).toBe(wrapper)
  })

  it('passes runtime state to leadingRender and trailingRender', async () => {
    render(() => (
      <CommandPalette
        searchValue="run"
        items={[
          {
            type: 'group',
            children: [
              {
                value: 'run',
                label: 'Run',
                leadingRender: (ctx) => (
                  <span data-testid="leading-state">
                    {ctx.highlighted ? 'highlighted' : 'idle'}:
                    {ctx.disabled ? 'disabled' : 'enabled'}
                  </span>
                ),
                trailingRender: (ctx) => (
                  <span data-testid="trailing-state">
                    {ctx.searchValue}:{ctx.highlighted ? 'highlighted' : 'idle'}
                  </span>
                ),
              },
            ],
          },
        ]}
      />
    ))

    await waitFor(() => {
      expect(body().getByTestId('leading-state').textContent).toBe('highlighted:enabled')
      expect(body().getByTestId('trailing-state').textContent).toBe('run:highlighted')
    })
  })

  it('renders item icon and kbds in the default item content', async () => {
    render(() => (
      <CommandPalette
        autoFocus={false}
        items={[
          {
            type: 'group',
            children: [
              {
                value: 'run',
                label: 'Run',
                icon: 'i-lucide:play',
                kbds: ['meta', 'r'],
              },
            ],
          },
        ]}
      />
    ))

    await waitFor(() => {
      const leading = document.body.querySelector('[data-slot="command-palette-item-leading"]')
      const trailing = document.body.querySelector('[data-slot="command-palette-item-trailing"]')
      expect(leading?.querySelector('span')?.className).toContain('i-lucide:play')
      expect(trailing?.querySelector('[data-slot="kbd-group"]')).not.toBeNull()
      expect(trailing?.querySelectorAll('[data-slot="kbd-group-item"]')).toHaveLength(2)
    })
  })

  it('prefers leadingRender and trailingRender over icon and kbds', async () => {
    render(() => (
      <CommandPalette
        autoFocus={false}
        items={[
          {
            type: 'group',
            children: [
              {
                value: 'run',
                label: 'Run',
                icon: 'i-lucide:play',
                kbds: ['meta', 'r'],
                leadingRender: () => <span data-testid="custom-leading" />,
                trailingRender: () => <span data-testid="custom-trailing" />,
              },
            ],
          },
        ]}
      />
    ))

    await waitFor(() => {
      const leading = document.body.querySelector('[data-slot="command-palette-item-leading"]')
      const trailing = document.body.querySelector('[data-slot="command-palette-item-trailing"]')
      expect(leading?.querySelector('[data-testid="custom-leading"]')).not.toBeNull()
      expect(leading?.querySelector('span')?.className).not.toContain('i-lucide:play')
      expect(trailing?.querySelector('[data-testid="custom-trailing"]')).not.toBeNull()
      expect(trailing?.querySelector('[data-slot="kbd-group"]')).toBeNull()
    })
  })

  it('applies combobox and active descendant accessibility attributes', async () => {
    render(() => <CommandPalette items={GROUPS} />)

    await waitFor(() => {
      const input = body().getByPlaceholderText('Search...')
      const listbox = document.body.querySelector('[data-slot="command-palette-listbox"]')
      const activeItem = document.body.querySelector(
        '[data-slot="command-palette-item"][data-highlighted]',
      )

      expect(input.getAttribute('role')).toBe('combobox')
      expect(input.getAttribute('aria-controls')).toBe(listbox?.id)
      expect(input.getAttribute('aria-expanded')).toBe('true')
      expect(input.getAttribute('aria-autocomplete')).toBe('list')
      expect(input.getAttribute('aria-activedescendant')).toBe(activeItem?.id)
      expect(activeItem?.getAttribute('aria-selected')).toBe('true')
    })
  })

  it('renders a virtual window while the input keeps active-descendant focus', async () => {
    const [entryIndex, setEntryIndex] = createSignal(1)
    const scrollToIndex = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <CommandPalette
        items={GROUPS}
        virtualizer={{
          scrollToIndex: (index) => {
            scrollToIndex(index)
            setEntryIndex(index)
          },
          virtualRender: (context) => (
            <For each={[context.entries[entryIndex()]!]}>
              {(entry) => (
                <>{context.render(entry, entryIndex(), { 'data-index': entryIndex() })}</>
              )}
            </For>
          ),
        }}
      />
    ))

    const input = body().getByPlaceholderText('Search...')
    input.focus()
    await waitFor(() => {
      expect(document.body.querySelectorAll('[role="option"]')).toHaveLength(1)
      expect(document.body.querySelector('[role="option"]')?.textContent).toContain('New File')
    })

    fireEvent.keyDown(input, { key: 'ArrowDown' })

    await waitFor(() => {
      const option = document.body.querySelector('[role="option"]')
      expect(option?.textContent).toContain('Open Folder')
      expect(option?.getAttribute('data-index')).toBe('2')
      expect(option?.getAttribute('aria-posinset')).toBe('2')
      expect(option?.getAttribute('aria-setsize')).toBe('5')
      expect(input.getAttribute('aria-activedescendant')).toBe(option?.id)
    })
    expect(document.activeElement).toBe(input)
    expect(scrollToIndex).toHaveBeenLastCalledWith(2)
  })

  it('renders virtual group labels with virtual row props', async () => {
    render(() => (
      <CommandPalette
        items={GROUPS}
        virtualizer={{
          scrollToIndex: () => {},
          virtualRender: (context) => {
            const firstEntry = context.entries[0]
            return (
              <For each={firstEntry ? [firstEntry] : []}>
                {(entry) => context.render(entry, 0, { 'data-index': 'virtual-label' })}
              </For>
            )
          },
        }}
      />
    ))

    await waitFor(() => {
      const group = document.body.querySelector('[data-slot="command-palette-group"]')

      expect(group?.getAttribute('role')).toBe('presentation')
      expect(group?.getAttribute('data-index')).toBe('virtual-label')
      expect(group?.querySelector('[data-slot="command-palette-group-label"]')?.textContent).toBe(
        'Actions',
      )
    })
  })

  it('matches item keywords in built-in search', async () => {
    render(() => (
      <CommandPalette
        searchValue="alias"
        items={[
          {
            type: 'group',
            children: [
              { value: 'run', label: 'Run', description: 'Visible by description' },
              { value: 'docs', label: 'Docs', keywords: ['alias'] },
            ],
          },
        ]}
      />
    ))

    await waitFor(() => {
      expect(body().getByText('Docs')).toBeTruthy()
      expect(body().queryByText('Run')).toBeNull()
    })
  })

  it('matches item descriptions in built-in search', async () => {
    render(() => (
      <CommandPalette
        searchValue="description"
        items={[
          {
            type: 'group',
            children: [
              { value: 'run', label: 'Run', description: 'Visible by description' },
              { value: 'docs', label: 'Docs' },
            ],
          },
        ]}
      />
    ))

    await waitFor(() => {
      expect(body().getByText('Run')).toBeTruthy()
      expect(body().queryByText('Docs')).toBeNull()
    })
  })

  it('supports getItemSearchText override', async () => {
    render(() => (
      <CommandPalette
        searchValue="custom-hit"
        getItemSearchText={(item) => (item.value === 'second' ? 'custom-hit' : item.value)}
        items={[
          {
            type: 'group',
            children: [
              { value: 'first', label: 'First' },
              { value: 'second', label: 'Second' },
            ],
          },
        ]}
      />
    ))

    await waitFor(() => {
      expect(body().getByText('Second')).toBeTruthy()
      expect(body().queryByText('First')).toBeNull()
    })
  })

  it('supports a filterMethod predicate', async () => {
    render(() => (
      <CommandPalette
        searchValue="nav"
        items={GROUPS}
        filterMethod={(query, item) => item.value === 'go-dashboard' && query === 'nav'}
        footerRender={(ctx) => <span>Visible {ctx.visibleGroups.length}</span>}
      />
    ))

    await waitFor(() => {
      expect(body().getByText('Go to Dashboard')).toBeTruthy()
      expect(body().queryByText('New File')).toBeNull()
    })
  })

  it.each([
    ['startsWith', 'Alpha', 'Beta'],
    ['endsWith', 'Beta', 'Alpha'],
  ] as const)('filters with filterMethod %s', async (method, visible, hidden) => {
    render(() => (
      <CommandPalette
        searchValue={method === 'startsWith' ? 'alp' : 'ta'}
        filterMethod={method}
        getItemSearchText={(item) => item.label ?? item.value}
        items={[
          {
            type: 'group',
            children: [
              { value: 'a', label: 'Alpha' },
              { value: 'b', label: 'Beta' },
            ],
          },
        ]}
      />
    ))

    await waitFor(() => {
      expect(body().getByText(visible)).toBeTruthy()
      expect(body().queryByText(hidden)).toBeNull()
    })
  })

  it('skips filtering when filterMethod is false', async () => {
    render(() => <CommandPalette items={GROUPS} searchValue="missing" filterMethod={false} />)

    await waitFor(() => {
      expect(body().getByText('New File')).toBeTruthy()
      expect(body().getByText('Go to Dashboard')).toBeTruthy()
    })
  })
  it('forwards input, listbox, and item props', async () => {
    const listboxRef = vi.fn<(...args: Array<any>) => void>()
    const itemRef = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <CommandPalette
        items={GROUPS}
        inputProps={{
          name: 'command-search',
          'aria-label': 'Command Search',
          'data-track': 'command-input',
        }}
        listboxProps={{
          ref: listboxRef,
          'data-track': 'command-list',
          class: 'listbox-prop',
          style: { height: '200px' },
        }}
        itemProps={(context) => ({
          ref: context.item.value === 'new-file' ? itemRef : undefined,
          'data-value': context.item.value,
          class: 'item-prop',
          style: { height: '40px' },
        })}
      />
    ))

    await waitFor(() => {
      const input = body().getByLabelText<HTMLInputElement>('Command Search')

      expect(input.name).toBe('command-search')
      expect(input.getAttribute('data-track')).toBe('command-input')
    })

    const listbox = document.body.querySelector(
      '[data-slot="command-palette-listbox"]',
    ) as HTMLElement
    const item = document.body.querySelector('[data-value="new-file"]') as HTMLElement

    expect(listboxRef).toHaveBeenCalledWith(listbox)
    expect(itemRef).toHaveBeenCalledWith(item)
    expect(listbox.getAttribute('data-track')).toBe('command-list')
    expect(listbox.className).toContain('listbox-prop')
    expect(listbox.style.height).toBe('200px')
    expect(item.className).toContain('item-prop')
    expect(item.style.height).toBe('40px')
  })
})

describe('commandPalette right-to-left', () => {
  it('keeps vertical navigation and leaves horizontal arrows to the text caret', () => {
    render(() => (
      <MoraineProvider dir="rtl">
        <CommandPalette items={GROUPS} autoFocus={false} />
      </MoraineProvider>
    ))
    const input = body().getByRole('combobox')
    const active = () => document.getElementById(input.getAttribute('aria-activedescendant')!)
    expect(active()?.textContent).toContain('New File')
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(active()?.textContent).toContain('Open Folder')
    for (const key of ['ArrowLeft', 'ArrowRight']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      input.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(false)
      expect(active()?.textContent).toContain('Open Folder')
    }
  })
})
