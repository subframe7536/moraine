import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import { describe, expect, vi, it } from 'vitest'

import { finishMenuExitMotion } from '../../test-util/overlay-test'

import { ContextMenu } from './context-menu'
describe('contextMenu', () => {
  it('keeps ordinary Enter and Space inert while supporting the ContextMenu key', () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <ContextMenu onOpenChange={onOpenChange}>
        <ContextMenu.Trigger>Target</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Action' }]} />
      </ContextMenu>
    ))
    const trigger = screen.getByText('Target')
    expect(trigger.hasAttribute('role')).toBe(false)
    for (const key of ['Enter', ' ']) {
      fireEvent.keyDown(trigger, { key })
      fireEvent.keyUp(trigger, { key })
    }
    expect(onOpenChange).not.toHaveBeenCalled()
    fireEvent.keyDown(trigger, { key: 'ContextMenu' })
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())
  })

  it('does not put aria-expanded on the generic default trigger', () => {
    const screen = render(() => (
      <>
        <ContextMenu>
          <ContextMenu.Trigger>Generic</ContextMenu.Trigger>
          <ContextMenu.Content items={[]} />
        </ContextMenu>
        <ContextMenu>
          <ContextMenu.Trigger as="button" type="button">
            Native
          </ContextMenu.Trigger>
          <ContextMenu.Content items={[]} />
        </ContextMenu>
      </>
    ))
    expect(screen.getByText('Generic').hasAttribute('aria-expanded')).toBe(false)
    expect(screen.getByText('Native').getAttribute('aria-expanded')).toBe('false')
  })

  it('keeps brace-ui menu keyboard handling when content gets a user onKeyDown', async () => {
    const onKeyDown = vi.fn<(event: KeyboardEvent) => void>()
    const onContextMenu = vi.fn<(event: MouseEvent) => void>()
    render(() => (
      <ContextMenu defaultOpen>
        <ContextMenu.Trigger>Target</ContextMenu.Trigger>
        <ContextMenu.Content
          id="ctx-content"
          onKeyDown={onKeyDown}
          onContextMenu={onContextMenu}
          items={[{ label: 'First' }, { label: 'Second' }]}
        />
      </ContextMenu>
    ))
    const menu = await waitFor(() => {
      const element = document.body.querySelector<HTMLElement>('[role="menu"]')
      expect(element).not.toBeNull()
      return element!
    })
    expect(menu.id).toBe('ctx-content')
    const highlighted = () =>
      document.body.querySelector('[data-slot="context-menu-item"][data-highlighted]')?.textContent
    const items = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    items[0]!.focus()
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(onKeyDown).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(highlighted()).toBe('First'))
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    await waitFor(() => expect(highlighted()).toBe('Second'))
    fireEvent.contextMenu(menu)
    expect(onContextMenu).toHaveBeenCalledTimes(1)
  })

  it('renders a div trigger root by default', () => {
    render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Open item' }]} />
      </ContextMenu>
    ))

    const trigger = document.body.querySelector('[data-slot="context-menu-trigger"]') as HTMLElement
    expect(trigger.tagName).toBe('DIV')
    expect(trigger.getAttribute('tabindex')).toBe('0')
    expect(trigger.querySelector('button')).toBeNull()
  })

  it('uses explicit id as id base', async () => {
    const screen = render(() => (
      <ContextMenu id="custom-menu">
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Open item' }]} />
      </ContextMenu>
    ))

    fireEvent.contextMenu(screen.getByText('Row Item'), { clientX: 12, clientY: 18 })

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()
    })

    const ids = Array.from(document.querySelectorAll('[id]')).map((element) => element.id)
    expect(ids.some((id) => id.startsWith('custom-menu'))).toBe(true)
  })

  it('updates the content side when placement flips without remounting it', async () => {
    const [placement, setPlacement] = createSignal<'right' | 'left'>('right')

    render(() => (
      <ContextMenu placement={placement()} defaultOpen>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Open item' }]} />
      </ContextMenu>
    ))

    const initialContent = await waitFor(() => {
      const content = document.body.querySelector<HTMLElement>('[data-slot="context-menu-content"]')
      expect(content?.getAttribute('data-side')).toBe('right')
      return content!
    })
    expect(initialContent.getAttribute('data-align')).toBe('start')

    flush(() => setPlacement('left'))

    await waitFor(() => {
      expect(initialContent.getAttribute('data-side')).toBe('left')
    })
    expect(document.body.querySelector('[data-slot="context-menu-content"]')).toBe(initialContent)
    expect(initialContent.getAttribute('data-align')).toBe('start')
  })

  it('generates contextmenu-prefixed id when id prop is missing', async () => {
    const screen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Open item' }]} />
      </ContextMenu>
    ))

    fireEvent.contextMenu(screen.getByText('Row Item'), { clientX: 12, clientY: 18 })

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()
    })

    const ids = Array.from(document.querySelectorAll('[id]')).map((element) => element.id)
    expect(ids.some((id) => id.startsWith('contextmenu-'))).toBe(true)
  })

  it('opens on context menu event and supports keyboard selection', async () => {
    const onSelect = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content
          items={[
            { label: 'Rename', onSelect },
            { label: 'Delete', danger: true },
          ]}
        />
      </ContextMenu>
    ))

    fireEvent.contextMenu(screen.getByText('Row Item'), { clientX: 12, clientY: 18 })

    await waitFor(() => {
      expect(
        document.body.querySelectorAll('[data-slot="context-menu-item"]').length,
      ).toBeGreaterThan(0)
    })

    const content = document.body.querySelector('[data-slot="context-menu-content"]') as HTMLElement
    fireEvent.keyDown(content, { key: 'ArrowDown' })

    const highlighted = document.body.querySelector(
      '[data-slot="context-menu-item"][data-highlighted]',
    )
    expect(highlighted).not.toBeNull()

    fireEvent.keyDown(highlighted!, { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledTimes(1)
  })

  it('opens from keyboard context menu shortcut at trigger center', async () => {
    const screen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="button" type="button">
          Row Item
        </ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Keyboard action' }, { label: 'Second action' }]} />
      </ContextMenu>
    ))

    const trigger = screen
      .getByText('Row Item')
      .closest('[data-slot="context-menu-trigger"]') as HTMLElement
    trigger.getBoundingClientRect = () => ({
      bottom: 40,
      height: 20,
      left: 10,
      right: 110,
      top: 20,
      width: 100,
      x: 10,
      y: 20,
      toJSON: () => ({}),
    })

    fireEvent.keyDown(screen.getByText('Row Item'), { key: 'F10', shiftKey: true })

    await waitFor(() => {
      const highlighted = document.body.querySelector(
        '[data-slot="context-menu-item"][data-highlighted]',
      )
      expect(highlighted?.textContent).toContain('Keyboard action')
      expect(document.activeElement).toBe(highlighted)
    })
  })

  it('exposes trigger data state while opened, closed, and disabled', async () => {
    const screen = render(() => (
      <ContextMenu disabled>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Disabled action' }]} />
      </ContextMenu>
    ))

    const trigger = screen
      .getByText('Row Item')
      .closest('[data-slot="context-menu-trigger"]') as HTMLElement

    expect(trigger.getAttribute('data-disabled')).toBe('')
    expect(trigger.getAttribute('data-closed')).toBe('')
    expect(trigger.hasAttribute('data-expanded')).toBe(false)

    screen.unmount()

    const enabledScreen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Enabled Row</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Open item' }]} />
      </ContextMenu>
    ))

    const enabledTrigger = enabledScreen
      .getByText('Enabled Row')
      .closest('[data-slot="context-menu-trigger"]') as HTMLElement

    expect(enabledTrigger.hasAttribute('data-disabled')).toBe(false)
    expect(enabledTrigger.getAttribute('data-closed')).toBe('')
    expect(enabledTrigger.hasAttribute('data-expanded')).toBe(false)

    fireEvent.contextMenu(enabledScreen.getByText('Enabled Row'), {
      clientX: 12,
      clientY: 18,
    })

    await waitFor(() => {
      expect(enabledTrigger.getAttribute('data-expanded')).toBe('')
      expect(enabledTrigger.hasAttribute('data-closed')).toBe(false)
    })
  })

  it('allows callers to override generated trigger ARIA attributes', () => {
    const screen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger
          as="div"
          aria-controls="caller-content"
          aria-expanded={'false'}
          aria-haspopup="dialog"
        >
          Row Item
        </ContextMenu.Trigger>
        <ContextMenu.Content items={[]} />
      </ContextMenu>
    ))
    const trigger = screen.getByText('Row Item').closest('[data-slot="context-menu-trigger"]')

    expect(trigger?.getAttribute('aria-controls')).toBe('caller-content')
    expect(trigger?.getAttribute('aria-expanded')).toBe('false')
    expect(trigger?.getAttribute('aria-haspopup')).toBe('dialog')
  })

  it('exposes disabled semantics for native and non-native triggers with caller overrides', () => {
    render(() => (
      <>
        <ContextMenu disabled>
          <ContextMenu.Trigger as="div">Disabled div</ContextMenu.Trigger>
          <ContextMenu.Content items={[]} />
        </ContextMenu>
        <ContextMenu disabled>
          <ContextMenu.Trigger as="button" type="button">
            Disabled button
          </ContextMenu.Trigger>
          <ContextMenu.Content items={[]} />
        </ContextMenu>
        <ContextMenu disabled>
          <ContextMenu.Trigger as="div" aria-disabled="false" tabindex={2}>
            Overridden div
          </ContextMenu.Trigger>
          <ContextMenu.Content items={[]} />
        </ContextMenu>
      </>
    ))

    const disabledDiv = document.body.querySelectorAll(
      '[data-slot="context-menu-trigger"]',
    )[0] as HTMLElement
    const button = document.body.querySelector('button') as HTMLButtonElement
    const overriddenDiv = document.body.querySelectorAll(
      '[data-slot="context-menu-trigger"]',
    )[2] as HTMLElement

    expect(disabledDiv.hasAttribute('disabled')).toBe(false)
    expect(disabledDiv.getAttribute('aria-disabled')).toBe('true')
    expect(disabledDiv.tabIndex).toBe(-1)
    expect(button.disabled).toBe(true)
    expect(button.hasAttribute('aria-disabled')).toBe(false)
    expect(button.hasAttribute('tabindex')).toBe(false)
    expect(overriddenDiv.getAttribute('aria-disabled')).toBe('false')
    expect(overriddenDiv.tabIndex).toBe(2)
  })

  it('skips opening when the trigger contextmenu handler calls preventBaseUIHandler', async () => {
    const onContextMenu = vi.fn<(event: MouseEvent & { preventBaseUIHandler?: () => void }) => any>(
      (event) => event.preventBaseUIHandler?.(),
    )
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <ContextMenu onOpenChange={onOpenChange}>
        <ContextMenu.Trigger as="div" onContextMenu={onContextMenu}>
          Row Item
        </ContextMenu.Trigger>
        <ContextMenu.Content items={[]} />
      </ContextMenu>
    ))

    fireEvent.contextMenu(screen.getByText('Row Item'))

    expect(onContextMenu).toHaveBeenCalledTimes(1)
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('does not open on left click', async () => {
    const screen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Open by right click only' }]} />
      </ContextMenu>
    ))

    fireEvent.click(screen.getByText('Row Item'))

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).toBeNull()
    })
  })

  it('fires onOpenChange when opened and blocks opening when disabled', async () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()

    const enabledScreen = render(() => (
      <ContextMenu onOpenChange={onOpenChange}>
        <ContextMenu.Trigger as="div" data-testid="enabled-row">
          Enabled Row
        </ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Enabled action' }]} />
      </ContextMenu>
    ))

    fireEvent.contextMenu(enabledScreen.getByTestId('enabled-row'), {
      clientX: 12,
      clientY: 18,
    })

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything())
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()
    })

    enabledScreen.unmount()

    const disabledOnOpenChange = vi.fn<(...args: Array<any>) => void>()
    const disabledScreen = render(() => (
      <ContextMenu disabled onOpenChange={disabledOnOpenChange}>
        <ContextMenu.Trigger as="div" data-testid="disabled-row">
          Disabled Row
        </ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Disabled action' }]} />
      </ContextMenu>
    ))

    fireEvent.contextMenu(disabledScreen.getByTestId('disabled-row'), {
      clientX: 24,
      clientY: 32,
    })

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).toBeNull()
    })

    expect(disabledOnOpenChange).not.toHaveBeenCalled()
    disabledScreen.unmount()
  })

  it('supports controlled open state and reports right-click open attempts', async () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <ContextMenu open={false} onOpenChange={onOpenChange}>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Controlled item' }]} />
      </ContextMenu>
    ))

    fireEvent.contextMenu(screen.getByText('Row Item'), { clientX: 12, clientY: 18 })

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything())
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).toBeNull()
    })
  })

  it('opens with defaultOpen and no anchor coordinates', async () => {
    render(() => (
      <ContextMenu defaultOpen>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Default open item' }]} />
      </ContextMenu>
    ))

    const content = await waitFor(() => {
      const element = document.body.querySelector<HTMLElement>('[data-slot="context-menu-content"]')
      expect(element).not.toBeNull()
      expect(element!.textContent).toContain('Default open item')
      expect(element!.getAttribute('data-expanded')).toBe('')
      return element!
    })

    expect(content.getAttribute('data-side')).toBe('right')
    expect(content.getAttribute('data-align')).toBe('start')
  })

  it('uses a centered origin without a placement alignment', async () => {
    render(() => (
      <ContextMenu placement="bottom" align="center" defaultOpen>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Centered item' }]} />
      </ContextMenu>
    ))

    const content = await waitFor(() => {
      const element = document.body.querySelector('[data-slot="context-menu-content"]')
      expect(element).not.toBeNull()
      return element!
    })

    expect(content.getAttribute('data-side')).toBe('bottom')
    expect(content.getAttribute('data-align')).toBe('center')
  })

  it.each(['touch', 'pen'] as const)('opens after a 500ms %s long press', async (pointerType) => {
    vi.useFakeTimers()

    try {
      const onOpenChange = vi.fn<(...args: Array<any>) => void>()
      const onContextMenu = vi.fn<(event: MouseEvent) => void>()
      const screen = render(() => (
        <ContextMenu onOpenChange={onOpenChange}>
          <ContextMenu.Trigger as="div" onContextMenu={onContextMenu}>
            Row Item
          </ContextMenu.Trigger>
          <ContextMenu.Content items={[{ label: 'Touch action' }]} />
        </ContextMenu>
      ))

      fireEvent.pointerDown(screen.getByText('Row Item'), {
        isPrimary: true,
        pointerType,
        clientX: 21,
        clientY: 34,
      })

      await vi.advanceTimersByTimeAsync(499)
      expect(onOpenChange).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(1)
      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())
      expect(onContextMenu).not.toHaveBeenCalled()
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('long presses from touch events alone but not from a mouse press', async () => {
    vi.useFakeTimers()

    try {
      const onOpenChange = vi.fn<(...args: Array<any>) => void>()
      const onTouchStart = vi.fn<(event: TouchEvent) => void>()
      const screen = render(() => (
        <ContextMenu onOpenChange={onOpenChange}>
          <ContextMenu.Trigger as="div" onTouchStart={onTouchStart}>
            Row Item
          </ContextMenu.Trigger>
          <ContextMenu.Content items={[{ label: 'Touch action' }]} />
        </ContextMenu>
      ))
      const row = screen.getByText('Row Item')

      fireEvent.pointerDown(row, { pointerType: 'mouse', clientX: 21, clientY: 34 })
      await vi.advanceTimersByTimeAsync(1000)
      expect(onOpenChange).not.toHaveBeenCalled()

      fireEvent.touchStart(row, { touches: [{ clientX: 21, clientY: 34 }] })
      await vi.advanceTimersByTimeAsync(500)

      expect(onTouchStart).toHaveBeenCalledTimes(1)
      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())
    } finally {
      vi.useRealTimers()
    }
  })

  it('cancels a pending long press when a second pointer joins the gesture', async () => {
    vi.useFakeTimers()

    try {
      const onOpenChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <ContextMenu onOpenChange={onOpenChange}>
          <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
          <ContextMenu.Content items={[{ label: 'Touch action' }]} />
        </ContextMenu>
      ))
      const row = screen.getByText('Row Item')

      fireEvent.pointerDown(row, {
        isPrimary: true,
        pointerId: 1,
        pointerType: 'touch',
        clientX: 21,
        clientY: 34,
      })
      fireEvent.pointerDown(row, {
        isPrimary: false,
        pointerId: 2,
        pointerType: 'touch',
        clientX: 31,
        clientY: 34,
      })
      await vi.advanceTimersByTimeAsync(500)

      expect(onOpenChange).not.toHaveBeenCalled()
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('uses live controlled state and open handler when the long press completes', async () => {
    vi.useFakeTimers()

    try {
      const firstHandler = vi.fn<(...args: Array<any>) => void>()
      const secondHandler = vi.fn<(...args: Array<any>) => void>()
      const [controlledOpen, setControlledOpen] = createSignal<boolean | undefined>(undefined)
      const [onOpenChange, setOnOpenChange] = createSignal(() => firstHandler)
      const screen = render(() => (
        <ContextMenu open={controlledOpen()} onOpenChange={onOpenChange()}>
          <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
          <ContextMenu.Content items={[{ label: 'Touch action' }]} />
        </ContextMenu>
      ))

      fireEvent.pointerDown(screen.getByText('Row Item'), {
        isPrimary: true,
        pointerId: 5,
        pointerType: 'touch',
        clientX: 21,
        clientY: 34,
      })
      flush(() => setControlledOpen(false))
      flush(() => setOnOpenChange(() => secondHandler))
      await vi.advanceTimersByTimeAsync(500)

      expect(firstHandler).not.toHaveBeenCalled()
      expect(secondHandler).toHaveBeenCalledExactlyOnceWith(true, expect.anything())
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('swallows the follow-up contextmenu once and expires stale suppression', async () => {
    vi.useFakeTimers()

    try {
      const onOpenChange = vi.fn<(...args: Array<any>) => void>()
      const onContextMenu = vi.fn<(event: MouseEvent) => void>()
      const screen = render(() => (
        <ContextMenu onOpenChange={onOpenChange}>
          <ContextMenu.Trigger as="div" onContextMenu={onContextMenu}>
            Row Item
          </ContextMenu.Trigger>
          <ContextMenu.Content items={[{ label: 'Touch action' }]} />
        </ContextMenu>
      ))
      const row = screen.getByText('Row Item')

      fireEvent.pointerDown(row, {
        isPrimary: true,
        pointerId: 9,
        pointerType: 'touch',
        clientX: 21,
        clientY: 34,
      })
      await vi.advanceTimersByTimeAsync(500)
      const followUp = new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 21,
        clientY: 34,
      })
      row.dispatchEvent(followUp)
      expect(followUp.defaultPrevented).toBe(true)
      // The caller's handler still observes the native event brace-ui swallows.
      expect(onContextMenu).toHaveBeenCalledTimes(1)
      expect(onOpenChange).toHaveBeenCalledTimes(1)
      fireEvent.pointerUp(row, { pointerId: 9, pointerType: 'touch' })
      expect(
        document.body.querySelector('[data-slot="context-menu-content"][data-expanded]'),
      ).not.toBeNull()

      fireEvent.contextMenu(row, { clientX: 21, clientY: 34 })
      expect(onContextMenu).toHaveBeenCalledTimes(2)

      fireEvent.pointerDown(row, {
        isPrimary: true,
        pointerId: 11,
        pointerType: 'touch',
        clientX: 40,
        clientY: 50,
      })
      await vi.advanceTimersByTimeAsync(500)
      fireEvent.pointerUp(row, { pointerId: 11, pointerType: 'touch' })
      await vi.advanceTimersByTimeAsync(1000)
      fireEvent.contextMenu(row, { clientX: 40, clientY: 50 })
      expect(onContextMenu).toHaveBeenCalledTimes(3)
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not open when disabled during a touch long press', async () => {
    vi.useFakeTimers()

    try {
      const [disabled, setDisabled] = createSignal(false)
      const onOpenChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <ContextMenu disabled={disabled()} onOpenChange={onOpenChange}>
          <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
          <ContextMenu.Content items={[{ label: 'Touch action' }]} />
        </ContextMenu>
      ))

      const row = screen.getByText('Row Item')
      fireEvent.pointerDown(row, {
        isPrimary: true,
        pointerType: 'touch',
        clientX: 21,
        clientY: 34,
      })

      flush(() => setDisabled(true))
      await vi.advanceTimersByTimeAsync(500)

      expect(onOpenChange).not.toHaveBeenCalled()
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('vetoes a long press when the user onPointerDown calls preventBaseUIHandler', async () => {
    vi.useFakeTimers()

    try {
      const onOpenChange = vi.fn<(...args: Array<any>) => void>()
      const onPointerDown = vi.fn<
        (event: PointerEvent & { preventBaseUIHandler?: () => void }) => void
      >((event) => {
        event.preventBaseUIHandler?.()
      })
      const screen = render(() => (
        <ContextMenu onOpenChange={onOpenChange}>
          <ContextMenu.Trigger as="div" onPointerDown={onPointerDown}>
            Row Item
          </ContextMenu.Trigger>
          <ContextMenu.Content items={[{ label: 'Touch action' }]} />
        </ContextMenu>
      ))

      fireEvent.pointerDown(screen.getByText('Row Item'), {
        isPrimary: true,
        cancelable: true,
        pointerType: 'touch',
        clientX: 21,
        clientY: 34,
      })
      await vi.advanceTimersByTimeAsync(500)

      expect(onPointerDown).toHaveBeenCalledTimes(1)
      expect(onOpenChange).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it.each(['pointerup', 'pointercancel'] as const)(
    'runs the user handler and still clears a pending long press on a prevented %s',
    async (eventType) => {
      vi.useFakeTimers()

      try {
        const onOpenChange = vi.fn<(...args: Array<any>) => void>()
        const onUserPointer = vi.fn<(event: PointerEvent) => void>((event) => {
          event.preventDefault()
        })
        const screen = render(() => (
          <ContextMenu onOpenChange={onOpenChange}>
            <ContextMenu.Trigger
              as="div"
              onPointerUp={eventType === 'pointerup' ? onUserPointer : undefined}
              onPointerCancel={eventType === 'pointercancel' ? onUserPointer : undefined}
            >
              Row Item
            </ContextMenu.Trigger>
            <ContextMenu.Content items={[{ label: 'Touch action' }]} />
          </ContextMenu>
        ))

        const row = screen.getByText('Row Item')
        fireEvent.pointerDown(row, {
          isPrimary: true,
          pointerType: 'touch',
          clientX: 21,
          clientY: 34,
        })
        if (eventType === 'pointerup') {
          fireEvent.pointerUp(row, { pointerType: 'touch', cancelable: true })
        } else {
          fireEvent.pointerCancel(row, { pointerType: 'touch', cancelable: true })
        }
        await vi.advanceTimersByTimeAsync(500)

        expect(onUserPointer).toHaveBeenCalledTimes(1)
        expect(onOpenChange).not.toHaveBeenCalled()
      } finally {
        vi.useRealTimers()
      }
    },
  )

  it.each([
    ['keeps the long press through a small touch movement', { x: 26, y: 37 }, true],
    ['cancels the long press when touch movement exceeds tolerance', { x: 40, y: 34 }, false],
  ])('%s', async (_name, move, opens) => {
    vi.useFakeTimers()

    try {
      const onOpenChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <ContextMenu onOpenChange={onOpenChange}>
          <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
          <ContextMenu.Content items={[{ label: 'Touch action' }]} />
        </ContextMenu>
      ))

      const row = screen.getByText('Row Item')
      fireEvent.pointerDown(row, {
        isPrimary: true,
        pointerType: 'touch',
        clientX: 21,
        clientY: 34,
      })
      fireEvent.pointerMove(row, { pointerType: 'touch', clientX: move.x, clientY: move.y })

      await vi.advanceTimersByTimeAsync(500)

      expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual(opens ? [true] : [])
      expect(document.body.querySelector('[data-slot="context-menu-content"]') !== null).toBe(opens)
    } finally {
      vi.useRealTimers()
    }
  })

  it('locks body scroll without rendering an overlay layer by default while open', async () => {
    const screen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Pinned action' }]} />
      </ContextMenu>
    ))

    fireEvent.contextMenu(screen.getByText('Row Item'), { clientX: 12, clientY: 18 })

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()
    })

    expect(document.body.querySelector('[data-slot="context-menu-overlay"]')).toBeNull()
    expect(document.body.style.overflow).toBe('hidden')

    fireEvent.pointerDown(document.body, { pointerType: 'mouse' })
    await finishMenuExitMotion()

    expect(document.body.querySelector('[data-slot="context-menu-content"]')).toBeNull()
    expect(document.body.style.overflow).toBe('')
  })

  it('renders item matrix, nested submenu, and content slots', async () => {
    const contentTop = vi.fn<(props: { sub: boolean }) => any>((props) => (
      <div data-testid={props.sub ? 'content-top-sub' : 'content-top-root'}>
        {props.sub ? 'Top Sub' : 'Top Root'}
      </div>
    ))
    const contentBottom = vi.fn<(props: { sub: boolean }) => any>((props) => (
      <div data-testid={props.sub ? 'content-bottom-sub' : 'content-bottom-root'}>
        {props.sub ? 'Bottom Sub' : 'Bottom Root'}
      </div>
    ))

    const screen = render(() => (
      <ContextMenu
        placement="bottom"
        align="start"
        classes={{
          content: 'content-class',
        }}
      >
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content
          headerRender={contentTop}
          footerRender={contentBottom}
          items={[
            {
              type: 'group',
              label: 'Account',
              children: [
                { type: 'separator' },
                {
                  label: 'Profile',
                  icon: 'icon-user',
                  kbds: ['meta', 'p'],
                },
                {
                  label: 'Avatar row',
                  icon: <span data-testid="avatar-node">A</span>,
                },
                {
                  type: 'checkbox',
                  label: 'Pinned',
                  checked: true,
                },
                {
                  label: 'More',
                  defaultOpen: true,
                  children: [{ label: 'Nested action' }],
                },
              ],
            },
          ]}
        />
      </ContextMenu>
    ))

    fireEvent.contextMenu(screen.getByText('Row Item'), { clientX: 12, clientY: 18 })

    await waitFor(() => {
      expect(document.body.textContent).toContain('Nested action')
    })

    const rootContent = document.body.querySelector<HTMLElement>(
      '[data-slot="context-menu-content"]',
    )

    expect(document.body.textContent).toContain('Account')
    expect(document.body.querySelector('[data-slot="context-menu-separator"]')).not.toBeNull()
    expect(document.body.textContent).toContain('Profile')
    expect(
      document.body.querySelectorAll('[data-slot="context-menu-item"]').length,
    ).toBeGreaterThanOrEqual(2)
    expect(document.body.querySelector('[data-testid="avatar-node"]')).not.toBeNull()
    expect(document.body.querySelector('[data-slot="context-menu-item-indicator"]')).not.toBeNull()

    expect(rootContent?.getAttribute('data-side')).toBe('bottom')
    expect(rootContent?.getAttribute('data-align')).toBe('start')
    expect(rootContent?.className).toContain('content-class')

    expect(document.body.querySelector('[data-testid="content-top-root"]')).not.toBeNull()
    expect(document.body.querySelector('[data-testid="content-bottom-root"]')).not.toBeNull()
    expect(document.body.querySelector('[data-testid="content-top-sub"]')).not.toBeNull()
    expect(document.body.querySelector('[data-testid="content-bottom-sub"]')).not.toBeNull()

    expect(contentTop).toHaveBeenCalledWith({ sub: false })
    expect(contentTop).toHaveBeenCalledWith({ sub: true })
    expect(contentBottom).toHaveBeenCalledWith({ sub: false })
    expect(contentBottom).toHaveBeenCalledWith({ sub: true })
  })

  it('passes itemRender context for root and nested items', async () => {
    const itemRender = vi.fn<(props: any) => any>((props) => (
      <span data-testid={`custom-${String(props.item.label)}-${props.depth}`}>
        {String(props.item.label)}:{props.depth}:{String(props.hasChildren)}:
        {String(props.item.type === 'checkbox')}
      </span>
    ))

    const screen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content
          itemRender={itemRender}
          items={[
            {
              label: 'Parent',
              defaultOpen: true,
              children: [{ label: 'Child' }],
            },
            {
              type: 'checkbox',
              label: 'Checkbox',
            },
          ]}
        />
      </ContextMenu>
    ))

    fireEvent.contextMenu(screen.getByText('Row Item'), { clientX: 12, clientY: 18 })

    await waitFor(() => {
      expect(document.body.querySelector('[data-testid="custom-Child-1"]')).not.toBeNull()
    })

    expect(document.body.querySelector('[data-testid="custom-Parent-0"]')?.textContent).toContain(
      'Parent:0:true:false',
    )
    expect(document.body.querySelector('[data-testid="custom-Child-1"]')?.textContent).toContain(
      'Child:1:false:false',
    )
    expect(document.body.querySelector('[data-testid="custom-Checkbox-0"]')?.textContent).toContain(
      'Checkbox:0:false:true',
    )

    expect(itemRender).toHaveBeenCalled()
  })

  it('renders into portal by default', async () => {
    const screen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Default portal' }]} />
      </ContextMenu>
    ))

    fireEvent.contextMenu(screen.getByText('Row Item'), { clientX: 10, clientY: 10 })

    await waitFor(() => {
      expect(screen.container.querySelector('[data-slot="context-menu-content"]')).toBeNull()
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()
    })
  })

  it('renders controlled overlay without a trigger', async () => {
    render(() => (
      <ContextMenu open>
        <ContextMenu.Content items={[{ label: 'Open item' }]} />
      </ContextMenu>
    ))

    await waitFor(() => {
      expect(
        document.body.querySelector('[data-slot="context-menu-content"]')?.textContent,
      ).toContain('Open item')
    })
  })

  it('does not open when context menu trigger is disabled', async () => {
    vi.useFakeTimers()

    try {
      const screen = render(() => (
        <ContextMenu disabled>
          <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
          <ContextMenu.Content items={[{ label: 'Disabled entry' }]} />
        </ContextMenu>
      ))

      const row = screen.getByText('Row Item')
      fireEvent.contextMenu(row, { clientX: 24, clientY: 32 })

      await waitFor(() => {
        expect(document.body.querySelector('[data-slot="context-menu-content"]')).toBeNull()
      })

      fireEvent.touchStart(row, {
        touches: [{ clientX: 30, clientY: 42 }],
      })
      await vi.advanceTimersByTimeAsync(500)

      expect(document.body.querySelector('[data-slot="context-menu-content"]')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('supports checkbox toggle and keeps disabled item from selecting', async () => {
    const onCheckedChange = vi.fn<(...args: Array<any>) => void>()
    const onDisabledSelect = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content
          items={[
            {
              type: 'checkbox',
              label: 'Pin',
              onCheckedChange,
            },
            {
              label: 'Disabled action',
              disabled: true,
              onSelect: onDisabledSelect,
            },
          ]}
        />
      </ContextMenu>
    ))

    fireEvent.contextMenu(screen.getByText('Row Item'), { clientX: 24, clientY: 32 })

    const checkboxItem = document.body.querySelector(
      '[data-slot="context-menu-item"]',
    ) as HTMLElement
    checkboxItem.focus()
    fireEvent.keyDown(checkboxItem, { key: 'Enter' })

    const disabledItem = Array.from(
      document.body.querySelectorAll('[data-slot="context-menu-item"]'),
    ).find((el) => el.textContent?.includes('Disabled action')) as HTMLElement

    fireEvent.pointerDown(disabledItem)
    fireEvent.click(disabledItem)

    expect(onCheckedChange).toHaveBeenCalledWith(true)
    expect(onDisabledSelect).not.toHaveBeenCalled()
    expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()
  })

  it('keeps context menu open when clicking or pressing on a disabled item', async () => {
    const onSelect = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content
          items={[
            {
              label: 'Manage access',
              disabled: true,
              onSelect,
            },
            {
              label: 'Move to trash',
              danger: true,
            },
          ]}
        />
      </ContextMenu>
    ))

    fireEvent.contextMenu(screen.getByText('Row Item'), { clientX: 24, clientY: 32 })

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()
    })

    const items = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="context-menu-item"]'),
    )
    const disabledItem = items[0]!
    const dangerItem = items[1]!

    expect(disabledItem.getAttribute('data-disabled')).toBe('')
    expect(dangerItem.getAttribute('data-danger')).toBe('')

    fireEvent.pointerDown(disabledItem)
    expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()

    fireEvent.click(disabledItem)
    expect(onSelect).not.toHaveBeenCalled()
    expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()
  })

  it('supports radio items with grouped keyboard selection and disabled prevention', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const onDisabledSelect = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content
          items={[
            {
              type: 'radio-group',
              defaultValue: 'name',
              onValueChange,
              children: [
                { type: 'radio', value: 'name', label: 'Name' },
                { type: 'radio', value: 'date', label: 'Date' },
                {
                  type: 'radio',
                  value: 'size',
                  label: 'Size',
                  disabled: true,
                  onSelect: onDisabledSelect,
                },
              ],
            },
          ]}
        />
      </ContextMenu>
    ))

    fireEvent.contextMenu(screen.getByText('Row Item'), { clientX: 24, clientY: 32 })

    const radioItems = Array.from(document.body.querySelectorAll('[role="menuitemradio"]'))
    const [nameItem, dateItem, disabledItem] = radioItems as [HTMLElement, HTMLElement, HTMLElement]

    expect(nameItem.getAttribute('aria-checked')).toBe('true')
    expect(dateItem.getAttribute('aria-checked')).toBe('false')

    dateItem.focus()
    fireEvent.keyDown(dateItem, { key: 'Enter' })

    expect(nameItem.getAttribute('aria-checked')).toBe('false')
    expect(dateItem.getAttribute('aria-checked')).toBe('true')
    expect(onValueChange).toHaveBeenCalledWith('date')

    disabledItem.focus()
    fireEvent.keyDown(disabledItem, { key: 'Enter' })

    expect(disabledItem.getAttribute('aria-checked')).toBe('false')
    expect(dateItem.getAttribute('aria-checked')).toBe('true')
    expect(onDisabledSelect).not.toHaveBeenCalled()
  })

  it('keeps submenu open while pointer moves through the submenu grace area', async () => {
    const screen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content
          items={[
            {
              label: 'More',
              defaultOpen: true,
              children: [{ label: 'Nested action' }],
            },
            { label: 'Sibling action' },
          ]}
        />
      </ContextMenu>
    ))

    fireEvent.contextMenu(screen.getByText('Row Item'), { clientX: 16, clientY: 16 })

    await waitFor(() => {
      expect(
        document.body.querySelectorAll('[data-slot="context-menu-content"]').length,
      ).toBeGreaterThanOrEqual(2)
    })

    const items = Array.from(document.body.querySelectorAll('[data-slot="context-menu-item"]'))
    const subTrigger = items.find((item) => item.textContent?.includes('More')) as HTMLElement
    const sibling = items.find((item) =>
      item.textContent?.includes('Sibling action'),
    ) as HTMLElement
    const subContent = Array.from(
      document.body.querySelectorAll('[data-slot="context-menu-content"]'),
    ).find((content) => content.textContent?.includes('Nested action')) as HTMLElement

    subContent.getBoundingClientRect = () => ({
      bottom: 120,
      height: 80,
      left: 60,
      right: 140,
      top: 40,
      width: 80,
      x: 60,
      y: 40,
      toJSON: () => ({}),
    })

    fireEvent.pointerLeave(subTrigger, { clientX: 50, clientY: 80, pointerType: 'mouse' })
    fireEvent.pointerEnter(sibling, { clientX: 80, clientY: 80, pointerType: 'mouse' })

    expect(sibling.hasAttribute('data-highlighted')).toBe(false)
    expect(subTrigger.getAttribute('data-expanded')).toBe('')
    expect(document.body.textContent).toContain('Nested action')
  })

  it('applies styles override to content', async () => {
    const screen = render(() => (
      <ContextMenu
        styles={{
          content: {
            '--mo-enter-translate-x': '1rem',
            '--mo-enter-translate-y': '2rem',
            '--mo-exit-translate-x': '3rem',
            '--mo-exit-translate-y': '4rem',
            width: '200px',
          },
        }}
      >
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Open item' }]} />
      </ContextMenu>
    ))

    fireEvent.contextMenu(screen.getByText('Row Item'), { clientX: 12, clientY: 18 })

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()
    })

    const content = document.body.querySelector<HTMLElement>('[data-slot="context-menu-content"]')
    expect(content?.style.width).toBe('200px')
    expect(content?.style.getPropertyValue('--mo-enter-translate-x')).toBe('1rem')
    expect(content?.style.getPropertyValue('--mo-enter-translate-y')).toBe('2rem')
    expect(content?.style.getPropertyValue('--mo-exit-translate-x')).toBe('3rem')
    expect(content?.style.getPropertyValue('--mo-exit-translate-y')).toBe('4rem')
  })

  it('exposes disabled a11y state and data attributes on trigger when the root is disabled', () => {
    const screen = render(() => (
      <ContextMenu disabled>
        <ContextMenu.Trigger data-testid="trigger-disabled">Trigger disabled</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Action' }]} />
      </ContextMenu>
    ))
    const trigger = screen.getByTestId('trigger-disabled')
    expect(trigger.getAttribute('aria-disabled')).toBe('true')
    expect(trigger.getAttribute('tabindex')).toBe('-1')
    expect(trigger.hasAttribute('data-disabled')).toBe(true)
  })

  it('locks scroll by default and unlocks only scroll when preventScroll is false', async () => {
    const defaultView = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Default surface</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Copy' }]} />
      </ContextMenu>
    ))

    fireEvent.contextMenu(defaultView.getByText('Default surface'), { clientX: 20, clientY: 20 })
    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()
    })
    expect(document.body.style.overflow).toBe('hidden')
    defaultView.unmount()
    expect(document.body.style.overflow).toBe('')

    const onOpenChange = vi.fn<(open: boolean) => void>()
    const unlockedView = render(() => (
      <div>
        <button type="button">Outside button</button>
        <ContextMenu preventScroll={false} onOpenChange={onOpenChange}>
          <ContextMenu.Trigger as="div">Unlocked surface</ContextMenu.Trigger>
          <ContextMenu.Content items={[{ label: 'Paste' }]} />
        </ContextMenu>
      </div>
    ))

    fireEvent.contextMenu(unlockedView.getByText('Unlocked surface'), { clientX: 24, clientY: 24 })
    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()
    })
    expect(document.body.style.overflow).toBe('')

    const content = document.body.querySelector<HTMLElement>('[data-slot="context-menu-content"]')!
    await waitFor(() => {
      expect(content.contains(document.activeElement)).toBe(true)
    })

    const outside = unlockedView.getByRole('button', { name: 'Outside button' })
    fireEvent.pointerDown(outside)
    fireEvent.click(outside)
    await waitFor(() => {
      expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything())
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).toBeNull()
    })
    unlockedView.unmount()
  })

  it('forwards ordered flip fallback placements with per-entry alignment', async () => {
    const origWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth')
    const origHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight')
    const origClientWidth = Object.getOwnPropertyDescriptor(document.documentElement, 'clientWidth')
    const origClientHeight = Object.getOwnPropertyDescriptor(
      document.documentElement,
      'clientHeight',
    )
    const origOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
    const origOffsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get() {
        return this.getAttribute('data-slot') === 'context-menu-positioner' ? 120 : 0
      },
    })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get() {
        return this.getAttribute('data-slot') === 'context-menu-positioner' ? 80 : 0
      },
    })
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (this.getAttribute('data-slot') === 'context-menu-positioner') {
          return new DOMRect(0, 0, 120, 80)
        }
        return new DOMRect(0, 0, 0, 0)
      })

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 300 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 220 })
    Object.defineProperty(document.documentElement, 'clientWidth', {
      configurable: true,
      value: 300,
    })
    Object.defineProperty(document.documentElement, 'clientHeight', {
      configurable: true,
      value: 220,
    })

    try {
      const view = render(() => (
        <ContextMenu placement="right" flip={['top-end', 'left-start']}>
          <ContextMenu.Trigger as="div">Near right edge</ContextMenu.Trigger>
          <ContextMenu.Content items={[{ label: 'Inspect' }]} />
        </ContextMenu>
      ))

      fireEvent.contextMenu(view.getByText('Near right edge'), { clientX: 250, clientY: 160 })

      await waitFor(() => {
        const content = document.body.querySelector('[data-slot="context-menu-content"]')
        expect(content?.getAttribute('data-side')).toBe('top')
        expect(content?.getAttribute('data-align')).toBe('end')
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

  it('closes on an outside press through the modal backdrop without activating the page', async () => {
    const onOutsideClick = vi.fn<() => void>()
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const screen = render(() => (
      <>
        <button type="button" onClick={onOutsideClick}>
          Outside
        </button>
        <ContextMenu onOpenChange={onOpenChange}>
          <ContextMenu.Trigger as="div">Surface</ContextMenu.Trigger>
          <ContextMenu.Content items={[{ label: 'Copy' }]} />
        </ContextMenu>
      </>
    ))
    try {
      fireEvent.contextMenu(screen.getByText('Surface'), { clientX: 20, clientY: 20 })
      await waitFor(() => {
        expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()
      })
      expect(document.body.style.overflow).toBe('hidden')
      // brace-ui keeps context menus modal: the backdrop takes the outside press, so it closes
      // the menu and does not activate what lies beneath.
      const backdrop = document.body.querySelector<HTMLElement>('[data-base-ui-inert]')
      expect(backdrop).not.toBeNull()

      fireEvent.pointerDown(backdrop!, { pointerType: 'mouse' })
      fireEvent.click(backdrop!)
      expect(onOutsideClick).not.toHaveBeenCalled()
      expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything())
      await finishMenuExitMotion()
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).toBeNull()
      expect(document.body.style.overflow).toBe('')
    } finally {
      screen.unmount()
    }
  })

  it('follows preventScroll live through brace-ui while the menu is open', async () => {
    const [open, setOpen] = createSignal(true)
    const [preventScroll, setPreventScroll] = createSignal(true)
    const screen = render(() => (
      <ContextMenu open={open()} preventScroll={preventScroll()}>
        <ContextMenu.Trigger>Surface</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Item' }]} />
      </ContextMenu>
    ))
    try {
      await waitFor(() => expect(document.body.style.overflow).toBe('hidden'))
      flush(() => setPreventScroll(false))
      await waitFor(() => expect(document.body.style.overflow).toBe(''))
      flush(() => setPreventScroll(true))
      await waitFor(() => expect(document.body.style.overflow).toBe('hidden'))
      flush(() => setOpen(false))
      await finishMenuExitMotion()
      await waitFor(() => expect(document.body.style.overflow).toBe(''))
      flush(() => setOpen(true))
      await waitFor(() => expect(document.body.style.overflow).toBe('hidden'))
    } finally {
      screen.unmount()
    }
  })

  it('focuses content on open, supports typeahead, and restores trigger focus on escape', async () => {
    const screen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content
          items={[{ label: 'Archive' }, { label: 'Duplicate' }, { label: 'Delete' }]}
        />
      </ContextMenu>
    ))
    const row = screen.getByText('Row Item')
    fireEvent.contextMenu(row, { clientX: 12, clientY: 18 })

    const content = await waitFor(() => {
      const element = document.body.querySelector<HTMLElement>('[data-slot="context-menu-content"]')
      expect(element).not.toBeNull()
      expect(element!.contains(document.activeElement)).toBe(true)
      return element!
    })

    fireEvent.keyDown(document.activeElement ?? content, { key: 'd' })
    await waitFor(() => {
      expect(
        document.body.querySelector('[data-slot="context-menu-item"][data-highlighted]')
          ?.textContent,
      ).toContain('Duplicate')
    })

    fireEvent.keyDown(document.activeElement ?? content, { key: 'Escape' })
    await finishMenuExitMotion()
    await waitFor(() => {
      expect(document.activeElement).toBe(row.closest('[data-slot="context-menu-trigger"]'))
    })
  })

  it('opens a submenu on the trailing side from the keyboard', async () => {
    render(() => (
      <ContextMenu defaultOpen>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'More', children: [{ label: 'Nested action' }] }]} />
      </ContextMenu>
    ))
    const content = await waitFor(() => {
      const element = document.body.querySelector<HTMLElement>('[data-slot="context-menu-content"]')
      expect(element?.querySelector('[data-slot="context-menu-item"]')).not.toBeNull()
      return element!
    })
    fireEvent.keyDown(content, { key: 'ArrowDown' })
    const subTrigger = await waitFor(() => {
      const element = document.body.querySelector<HTMLElement>(
        '[data-slot="context-menu-item"][data-highlighted]',
      )
      expect(element).not.toBeNull()
      return element!
    })
    fireEvent.keyDown(subTrigger, { key: 'ArrowRight' })

    const submenuContent = await waitFor(() => {
      const element = Array.from(
        document.body.querySelectorAll<HTMLElement>('[data-slot="context-menu-content"]'),
      ).find((candidate) => candidate.textContent?.includes('Nested action'))
      expect(element).toBeDefined()
      return element!
    })
    await waitFor(() => expect(submenuContent.hasAttribute('data-expanded')).toBe(true))
    // brace-ui reports the logical submenu side (main reported the physical `right`).
    expect(submenuContent.getAttribute('data-side')).toBe('inline-end')
    expect(submenuContent.getAttribute('data-align')).toBe('start')
  })

  it('dismisses the menu when right-clicking opened menu content', async () => {
    const screen = render(() => (
      <ContextMenu>
        <ContextMenu.Trigger as="div">Row Item</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Pinned action' }]} />
      </ContextMenu>
    ))
    fireEvent.contextMenu(screen.getByText('Row Item'), { clientX: 12, clientY: 18 })
    const content = await waitFor(() => {
      const element = document.body.querySelector<HTMLElement>('[data-slot="context-menu-content"]')
      expect(element).not.toBeNull()
      return element!
    })

    const event = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 18,
      clientY: 24,
    })
    content.dispatchEvent(event)
    flush()
    expect(event.defaultPrevented).toBe(true)
    await finishMenuExitMotion()
    expect(document.body.querySelector('[data-slot="context-menu-content"]')).toBeNull()
  })
})
