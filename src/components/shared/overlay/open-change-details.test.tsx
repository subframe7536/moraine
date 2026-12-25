import { fireEvent, render, waitFor, within } from '@solidjs/testing-library'
import { describe, expect, it, vi } from 'vitest'

import { ContextMenu } from '../../context-menu/context-menu'
import { Dialog } from '../../dialog/dialog'
import { Drawer } from '../../drawer/drawer'
import { DropdownMenu } from '../../dropdown-menu/dropdown-menu'
import { Popover } from '../../popover/popover'
import { Select } from '../../select/select'

import type { OverlayOpenChangeDetails } from './types'

type OpenChangeSpy = (open: boolean, details: OverlayOpenChangeDetails) => void

function spy() {
  return vi.fn<OpenChangeSpy>()
}

function clickPrimaryMouse(target: Element) {
  target.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      button: 0,
      pointerId: 1,
      pointerType: 'mouse',
    }),
  )
  target.dispatchEvent(
    new PointerEvent('pointerup', {
      bubbles: true,
      cancelable: true,
      button: 0,
      pointerId: 1,
      pointerType: 'mouse',
    }),
  )
  target.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, detail: 1 }),
  )
}

const SELECT_ITEMS = [
  { label: 'Apple', value: 'apple' },
  { label: 'Banana', value: 'banana' },
]

describe('onOpenChange details', () => {
  describe('dialog', () => {
    it('reports escape-key with the keyboard event', async () => {
      const onOpenChange = spy()
      render(() => (
        <Dialog defaultOpen onOpenChange={onOpenChange}>
          <Dialog.Content>
            <Dialog.Body>Body</Dialog.Body>
          </Dialog.Content>
        </Dialog>
      ))
      const content = document.body.querySelector('[data-slot="dialog-content"]') as HTMLElement
      content.focus()
      fireEvent.keyDown(content, { key: 'Escape' })

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledTimes(1))
      const [open, details] = onOpenChange.mock.calls[0]!
      expect(open).toBe(false)
      expect(details.reason).toBe('escape-key')
      expect(details.event).toBeInstanceOf(Event)
      expect(details.cancel).toBeTypeOf('function')
    })

    it('reports trigger-press when opening', async () => {
      const onOpenChange = spy()
      const screen = render(() => (
        <Dialog onOpenChange={onOpenChange}>
          <Dialog.Trigger as="button" type="button">
            Open
          </Dialog.Trigger>
          <Dialog.Content>
            <Dialog.Body>Body</Dialog.Body>
          </Dialog.Content>
        </Dialog>
      ))
      fireEvent.click(screen.getByRole('button', { name: 'Open' }))

      await waitFor(() => expect(onOpenChange).toHaveBeenCalled())
      expect(onOpenChange.mock.calls[0]![0]).toBe(true)
      expect(onOpenChange.mock.calls[0]![1].reason).toBe('trigger-press')
    })

    it('fires onClosePrevented and not onOpenChange for a blocked escape', async () => {
      const onOpenChange = spy()
      const onClosePrevented = vi.fn<() => void>()
      render(() => (
        <Dialog
          defaultOpen
          closeOnEscape={false}
          onOpenChange={onOpenChange}
          onClosePrevented={onClosePrevented}
        >
          <Dialog.Content>
            <Dialog.Body>Body</Dialog.Body>
          </Dialog.Content>
        </Dialog>
      ))
      const content = document.body.querySelector('[data-slot="dialog-content"]') as HTMLElement
      content.focus()
      fireEvent.keyDown(content, { key: 'Escape' })

      await waitFor(() => expect(onClosePrevented).toHaveBeenCalledTimes(1))
      expect(onOpenChange).not.toHaveBeenCalled()
    })
  })

  describe('popover', () => {
    it('reports escape-key with the keyboard event', async () => {
      const onOpenChange = spy()
      render(() => (
        <Popover defaultOpen onOpenChange={onOpenChange}>
          <Popover.Trigger as="button" type="button">
            Trigger
          </Popover.Trigger>
          <Popover.Content>Content</Popover.Content>
        </Popover>
      ))
      const content = document.body.querySelector('[data-slot="popover-content"]') as HTMLElement
      content.focus()
      fireEvent.keyDown(content, { key: 'Escape' })

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledTimes(1))
      const [open, details] = onOpenChange.mock.calls[0]!
      expect(open).toBe(false)
      expect(details.reason).toBe('escape-key')
      expect(details.event).toBeInstanceOf(Event)
    })

    it('reports outside-press for a pointer press outside', async () => {
      const onOpenChange = spy()
      const screen = render(() => (
        <>
          <button type="button" data-testid="outside">
            Outside
          </button>
          <Popover defaultOpen onOpenChange={onOpenChange}>
            <Popover.Trigger as="button" type="button">
              Trigger
            </Popover.Trigger>
            <Popover.Content>Content</Popover.Content>
          </Popover>
        </>
      ))
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0)
      })
      clickPrimaryMouse(screen.getByTestId('outside'))

      await waitFor(() => expect(onOpenChange).toHaveBeenCalled())
      expect(onOpenChange.mock.calls[0]![0]).toBe(false)
      expect(onOpenChange.mock.calls[0]![1].reason).toBe('outside-press')
    })

    it('fires onClosePrevented and not onOpenChange for a blocked outside press', async () => {
      const onOpenChange = spy()
      const onClosePrevented = vi.fn<() => void>()
      const screen = render(() => (
        <>
          <button type="button" data-testid="outside">
            Outside
          </button>
          <Popover
            defaultOpen
            closeOnOutsideClick={false}
            onOpenChange={onOpenChange}
            onClosePrevented={onClosePrevented}
          >
            <Popover.Trigger as="button" type="button">
              Trigger
            </Popover.Trigger>
            <Popover.Content>Content</Popover.Content>
          </Popover>
        </>
      ))
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0)
      })
      clickPrimaryMouse(screen.getByTestId('outside'))

      await waitFor(() => expect(onClosePrevented).toHaveBeenCalledTimes(1))
      expect(onOpenChange).not.toHaveBeenCalled()
    })
  })

  describe('dropdown-menu', () => {
    it('reports escape-key with the keyboard event', async () => {
      const onOpenChange = spy()
      render(() => (
        <DropdownMenu defaultOpen preventScroll={false} onOpenChange={onOpenChange}>
          <DropdownMenu.Trigger as="button" type="button">
            Actions
          </DropdownMenu.Trigger>
          <DropdownMenu.Content items={[{ label: 'Open' }]} />
        </DropdownMenu>
      ))
      const content = document.body.querySelector(
        '[data-slot="dropdown-menu-content"]',
      ) as HTMLElement
      fireEvent.keyDown(content, { key: 'Escape' })

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledTimes(1))
      const [open, details] = onOpenChange.mock.calls[0]!
      expect(open).toBe(false)
      expect(details.reason).toBe('escape-key')
      expect(details.event).toBeInstanceOf(Event)
    })

    it('reports outside-press for a pointer press outside', async () => {
      const onOpenChange = spy()
      render(() => (
        <DropdownMenu defaultOpen preventScroll={false} onOpenChange={onOpenChange}>
          <DropdownMenu.Trigger as="button" type="button">
            Actions
          </DropdownMenu.Trigger>
          <DropdownMenu.Content items={[{ label: 'Open' }]} />
        </DropdownMenu>
      ))
      fireEvent.pointerDown(document.body, { pointerType: 'mouse' })

      await waitFor(() => expect(onOpenChange).toHaveBeenCalled())
      expect(onOpenChange.mock.calls[0]![0]).toBe(false)
      expect(onOpenChange.mock.calls[0]![1].reason).toBe('outside-press')
    })

    it('fires onClosePrevented and not onOpenChange for a blocked escape', () => {
      const onOpenChange = spy()
      const onClosePrevented = vi.fn<() => void>()
      render(() => (
        <DropdownMenu
          defaultOpen
          preventScroll={false}
          closeOnEscape={false}
          onOpenChange={onOpenChange}
          onClosePrevented={onClosePrevented}
        >
          <DropdownMenu.Trigger as="button" type="button">
            Actions
          </DropdownMenu.Trigger>
          <DropdownMenu.Content items={[{ label: 'Open' }]} />
        </DropdownMenu>
      ))
      const content = document.body.querySelector(
        '[data-slot="dropdown-menu-content"]',
      ) as HTMLElement
      fireEvent.keyDown(content, { key: 'Escape' })

      expect(onClosePrevented).toHaveBeenCalledTimes(1)
      expect(onOpenChange).not.toHaveBeenCalled()
    })
  })

  describe('select', () => {
    it('reports escape-key with the keyboard event', async () => {
      const onOpenChange = spy()
      const screen = render(() => (
        <Select items={SELECT_ITEMS} defaultOpen onOpenChange={onOpenChange} />
      ))
      const trigger = screen.getByRole('combobox')
      await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'))
      const listbox = within(document.body).getByRole('listbox', { hidden: true })
      fireEvent.keyDown(listbox, { key: 'Escape' })

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledTimes(1))
      const [open, details] = onOpenChange.mock.calls[0]!
      expect(open).toBe(false)
      expect(details.reason).toBe('escape-key')
      expect(details.event).toBeInstanceOf(Event)
    })

    it('reports item-press when an option is chosen', async () => {
      const onOpenChange = spy()
      const screen = render(() => (
        <Select items={SELECT_ITEMS} defaultOpen onOpenChange={onOpenChange} />
      ))
      const trigger = screen.getByRole('combobox')
      await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'))
      const option = within(document.body).getByRole('option', { name: 'Banana', hidden: true })
      fireEvent.click(option)

      await waitFor(() => expect(onOpenChange).toHaveBeenCalled())
      expect(onOpenChange.mock.calls[0]![0]).toBe(false)
      expect(onOpenChange.mock.calls[0]![1].reason).toBe('item-press')
    })

    it('fires onClosePrevented and not onOpenChange for a blocked escape', async () => {
      const onOpenChange = spy()
      const onClosePrevented = vi.fn<() => void>()
      const screen = render(() => (
        <Select
          items={SELECT_ITEMS}
          defaultOpen
          closeOnEscape={false}
          onOpenChange={onOpenChange}
          onClosePrevented={onClosePrevented}
        />
      ))
      const trigger = screen.getByRole('combobox')
      await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'))
      const listbox = within(document.body).getByRole('listbox', { hidden: true })
      fireEvent.keyDown(listbox, { key: 'Escape' })

      await waitFor(() => expect(onClosePrevented).toHaveBeenCalledTimes(1))
      expect(onOpenChange).not.toHaveBeenCalled()
    })
  })

  describe('cancel()', () => {
    it('dialog: cancelling escape keeps it open, fires onClosePrevented, and keeps the reason', async () => {
      const onOpenChange = vi.fn<OpenChangeSpy>((_open, details) => details.cancel())
      const onClosePrevented = vi.fn<() => void>()
      render(() => (
        <Dialog defaultOpen onOpenChange={onOpenChange} onClosePrevented={onClosePrevented}>
          <Dialog.Content>
            <Dialog.Body>Body</Dialog.Body>
          </Dialog.Content>
        </Dialog>
      ))
      const content = document.body.querySelector('[data-slot="dialog-content"]') as HTMLElement
      content.focus()
      fireEvent.keyDown(content, { key: 'Escape' })

      await waitFor(() => expect(onClosePrevented).toHaveBeenCalledTimes(1))
      expect(onOpenChange).toHaveBeenCalledTimes(1)
      expect(onOpenChange.mock.calls[0]![0]).toBe(false)
      expect(onOpenChange.mock.calls[0]![1].reason).toBe('escape-key')
      expect(onClosePrevented).toHaveBeenCalledWith()
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 20)
      })
      expect(document.body.querySelector('[data-slot="dialog-content"]')).not.toBeNull()
      expect(
        document.body.querySelector('[data-slot="dialog-content"]')?.hasAttribute('data-closed'),
      ).toBe(false)
    })

    it('dialog: without cancel the same escape closes and does not fire onClosePrevented', async () => {
      const onOpenChange = spy()
      const onClosePrevented = vi.fn<() => void>()
      render(() => (
        <Dialog defaultOpen onOpenChange={onOpenChange} onClosePrevented={onClosePrevented}>
          <Dialog.Content>
            <Dialog.Body>Body</Dialog.Body>
          </Dialog.Content>
        </Dialog>
      ))
      const content = document.body.querySelector('[data-slot="dialog-content"]') as HTMLElement
      content.focus()
      fireEvent.keyDown(content, { key: 'Escape' })

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledTimes(1))
      expect(onClosePrevented).not.toHaveBeenCalled()
    })

    it('dialog: cancelling an open request keeps it closed without onClosePrevented', async () => {
      const onOpenChange = vi.fn<OpenChangeSpy>((_open, details) => details.cancel())
      const onClosePrevented = vi.fn<() => void>()
      const screen = render(() => (
        <Dialog onOpenChange={onOpenChange} onClosePrevented={onClosePrevented}>
          <Dialog.Trigger as="button" type="button">
            Open
          </Dialog.Trigger>
          <Dialog.Content>
            <Dialog.Body>Body</Dialog.Body>
          </Dialog.Content>
        </Dialog>
      ))
      fireEvent.click(screen.getByRole('button', { name: 'Open' }))

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledTimes(1))
      expect(onOpenChange.mock.calls[0]![0]).toBe(true)
      expect(onClosePrevented).not.toHaveBeenCalled()
      expect(document.body.querySelector('[data-slot="dialog-content"]')).toBeNull()
    })

    it('dialog: a moraine prop block still fires onClosePrevented without onOpenChange', async () => {
      const onOpenChange = vi.fn<OpenChangeSpy>((_open, details) => details.cancel())
      const onClosePrevented = vi.fn<() => void>()
      render(() => (
        <Dialog
          defaultOpen
          closeOnEscape={false}
          onOpenChange={onOpenChange}
          onClosePrevented={onClosePrevented}
        >
          <Dialog.Content>
            <Dialog.Body>Body</Dialog.Body>
          </Dialog.Content>
        </Dialog>
      ))
      const content = document.body.querySelector('[data-slot="dialog-content"]') as HTMLElement
      content.focus()
      fireEvent.keyDown(content, { key: 'Escape' })

      await waitFor(() => expect(onClosePrevented).toHaveBeenCalledTimes(1))
      expect(onOpenChange).not.toHaveBeenCalled()
    })

    it('popover: cancelling an outside press keeps it open and fires onClosePrevented', async () => {
      const onOpenChange = vi.fn<OpenChangeSpy>((_open, details) => details.cancel())
      const onClosePrevented = vi.fn<() => void>()
      const screen = render(() => (
        <>
          <button type="button" data-testid="outside">
            Outside
          </button>
          <Popover defaultOpen onOpenChange={onOpenChange} onClosePrevented={onClosePrevented}>
            <Popover.Trigger as="button" type="button">
              Trigger
            </Popover.Trigger>
            <Popover.Content>Content</Popover.Content>
          </Popover>
        </>
      ))
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0)
      })
      clickPrimaryMouse(screen.getByTestId('outside'))

      await waitFor(() => expect(onClosePrevented).toHaveBeenCalledTimes(1))
      expect(onOpenChange).toHaveBeenCalledTimes(1)
      expect(onOpenChange.mock.calls[0]![1].reason).toBe('outside-press')
      expect(screen.getByRole('button', { name: 'Trigger' }).getAttribute('aria-expanded')).toBe(
        'true',
      )
    })

    it('popover: cancelling escape keeps it open', async () => {
      const onOpenChange = vi.fn<OpenChangeSpy>((_open, details) => details.cancel())
      const onClosePrevented = vi.fn<() => void>()
      const screen = render(() => (
        <Popover defaultOpen onOpenChange={onOpenChange} onClosePrevented={onClosePrevented}>
          <Popover.Trigger as="button" type="button">
            Trigger
          </Popover.Trigger>
          <Popover.Content>Content</Popover.Content>
        </Popover>
      ))
      const content = document.body.querySelector('[data-slot="popover-content"]') as HTMLElement
      content.focus()
      fireEvent.keyDown(content, { key: 'Escape' })

      await waitFor(() => expect(onClosePrevented).toHaveBeenCalledTimes(1))
      expect(onOpenChange.mock.calls[0]![1].reason).toBe('escape-key')
      expect(screen.getByRole('button', { name: 'Trigger' }).getAttribute('aria-expanded')).toBe(
        'true',
      )
    })

    it('dropdown-menu: cancelling escape keeps it open and fires onClosePrevented', async () => {
      const onOpenChange = vi.fn<OpenChangeSpy>((_open, details) => details.cancel())
      const onClosePrevented = vi.fn<() => void>()
      const screen = render(() => (
        <DropdownMenu
          defaultOpen
          preventScroll={false}
          onOpenChange={onOpenChange}
          onClosePrevented={onClosePrevented}
        >
          <DropdownMenu.Trigger as="button" type="button">
            Actions
          </DropdownMenu.Trigger>
          <DropdownMenu.Content items={[{ label: 'Open' }]} />
        </DropdownMenu>
      ))
      const content = document.body.querySelector(
        '[data-slot="dropdown-menu-content"]',
      ) as HTMLElement
      fireEvent.keyDown(content, { key: 'Escape' })

      await waitFor(() => expect(onClosePrevented).toHaveBeenCalledTimes(1))
      expect(onOpenChange.mock.calls[0]![1].reason).toBe('escape-key')
      expect(screen.getByRole('button', { name: 'Actions' }).getAttribute('aria-expanded')).toBe(
        'true',
      )
    })

    it('dropdown-menu: a cancelled uncontrolled close does not reach onOpenChange twice', async () => {
      const onOpenChange = vi.fn<OpenChangeSpy>((_open, details) => details.cancel())
      render(() => (
        <DropdownMenu defaultOpen preventScroll={false} onOpenChange={onOpenChange}>
          <DropdownMenu.Trigger as="button" type="button">
            Actions
          </DropdownMenu.Trigger>
          <DropdownMenu.Content items={[{ label: 'Open' }]} />
        </DropdownMenu>
      ))
      fireEvent.pointerDown(document.body, { pointerType: 'mouse' })

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledTimes(1))
      expect(onOpenChange.mock.calls[0]![1].reason).toBe('outside-press')
    })

    it('context-menu: cancelling escape keeps it open and fires onClosePrevented', async () => {
      const onOpenChange = vi.fn<OpenChangeSpy>((open, details) => {
        if (!open) {
          details.cancel()
        }
      })
      const onClosePrevented = vi.fn<() => void>()
      const screen = render(() => (
        <ContextMenu
          preventScroll={false}
          onOpenChange={onOpenChange}
          onClosePrevented={onClosePrevented}
        >
          <ContextMenu.Trigger as="div">Row</ContextMenu.Trigger>
          <ContextMenu.Content items={[{ label: 'Open' }]} />
        </ContextMenu>
      ))
      fireEvent.contextMenu(screen.getByText('Row'), { clientX: 12, clientY: 18 })
      const content = await waitFor(() => {
        const element = document.body.querySelector('[data-slot="context-menu-content"]')
        expect(element).not.toBeNull()
        return element as HTMLElement
      })
      fireEvent.keyDown(content, { key: 'Escape' })

      await waitFor(() => expect(onClosePrevented).toHaveBeenCalledTimes(1))
      expect(onOpenChange.mock.calls.at(-1)![1].reason).toBe('escape-key')
      expect(document.body.querySelector('[data-slot="context-menu-content"]')).not.toBeNull()
    })

    it('select: cancelling escape keeps it open and fires onClosePrevented', async () => {
      const onOpenChange = vi.fn<OpenChangeSpy>((_open, details) => details.cancel())
      const onClosePrevented = vi.fn<() => void>()
      const screen = render(() => (
        <Select
          items={SELECT_ITEMS}
          defaultOpen
          onOpenChange={onOpenChange}
          onClosePrevented={onClosePrevented}
        />
      ))
      const trigger = screen.getByRole('combobox')
      await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'))
      const listbox = within(document.body).getByRole('listbox', { hidden: true })
      fireEvent.keyDown(listbox, { key: 'Escape' })

      await waitFor(() => expect(onClosePrevented).toHaveBeenCalledTimes(1))
      expect(onOpenChange.mock.calls[0]![1].reason).toBe('escape-key')
      expect(trigger.getAttribute('aria-expanded')).toBe('true')
    })

    it('select: cancelling an item press keeps the popup open and the value unchanged', async () => {
      const onOpenChange = vi.fn<OpenChangeSpy>((_open, details) => details.cancel())
      const onClosePrevented = vi.fn<() => void>()
      const screen = render(() => (
        <Select
          items={SELECT_ITEMS}
          defaultOpen
          onOpenChange={onOpenChange}
          onClosePrevented={onClosePrevented}
        />
      ))
      const trigger = screen.getByRole('combobox')
      await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'))
      fireEvent.click(within(document.body).getByRole('option', { name: 'Banana', hidden: true }))

      await waitFor(() => expect(onClosePrevented).toHaveBeenCalledTimes(1))
      expect(onOpenChange.mock.calls[0]![1].reason).toBe('item-press')
      expect(trigger.getAttribute('aria-expanded')).toBe('true')
    })

    it('drawer: cancelling escape keeps it open and fires onClosePrevented', async () => {
      const onOpenChange = vi.fn<OpenChangeSpy>((_open, details) => details.cancel())
      const onClosePrevented = vi.fn<() => void>()
      render(() => (
        <Drawer defaultOpen onOpenChange={onOpenChange} onClosePrevented={onClosePrevented}>
          <Drawer.Content title="Kept">
            <Drawer.Body>Body</Drawer.Body>
          </Drawer.Content>
        </Drawer>
      ))
      const dialog = within(document.body).getByRole('dialog')
      fireEvent.keyDown(dialog, { key: 'Escape' })

      await waitFor(() => expect(onClosePrevented).toHaveBeenCalledTimes(1))
      expect(onOpenChange.mock.calls[0]![1].reason).toBe('escape-key')
      expect(within(document.body).queryByRole('dialog')).not.toBeNull()
    })
  })
})
