import { fireEvent, render, waitFor, within } from '@solidjs/testing-library'
import { describe, expect, it, vi } from 'vitest'

import { Dialog } from '../../dialog/dialog'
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
      expect('cancel' in details).toBe(false)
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
})
