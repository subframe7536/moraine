import { render, waitFor } from '@solidjs/testing-library'
import type { JSX } from '@solidjs/web'
import { createSignal, flush } from 'solid-js'
import { describe, expect, it, vi } from 'vitest'

import { ContextMenu } from '../../context-menu'
import { DropdownMenu } from '../../dropdown-menu'
import { HoverCard } from '../../hover-card'
import { Popover } from '../../popover'
import { Tooltip } from '../../tooltip'

import type { OverlayOpenChangeDetails } from './types'

interface Case {
  open?: boolean
  defaultOpen?: boolean
  disabled: boolean
  onOpenChange: (open: boolean, details: OverlayOpenChangeDetails) => void
}

const cases: Array<[string, string, (props: Case) => JSX.Element]> = [
  [
    'Popover',
    '[data-slot="popover-content"]',
    (props) => (
      <Popover {...props}>
        <Popover.Trigger>Trigger</Popover.Trigger>
        <Popover.Content>Content</Popover.Content>
      </Popover>
    ),
  ],
  [
    'Tooltip',
    '[data-slot="tooltip-content"]',
    (props) => (
      <Tooltip {...props}>
        <Tooltip.Trigger>Trigger</Tooltip.Trigger>
        <Tooltip.Content>Content</Tooltip.Content>
      </Tooltip>
    ),
  ],
  [
    'HoverCard',
    '[data-slot="hover-card-content"]',
    (props) => (
      <HoverCard {...props}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Content</HoverCard.Content>
      </HoverCard>
    ),
  ],
  [
    'DropdownMenu',
    '[data-slot="dropdown-menu-content"]',
    (props) => (
      <DropdownMenu {...props}>
        <DropdownMenu.Trigger>Trigger</DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Item' }]} />
      </DropdownMenu>
    ),
  ],
  [
    'ContextMenu',
    '[data-slot="context-menu-content"]',
    (props) => (
      <ContextMenu {...props}>
        <ContextMenu.Trigger>Trigger</ContextMenu.Trigger>
        <ContextMenu.Content items={[{ label: 'Item' }]} />
      </ContextMenu>
    ),
  ],
]

const visible = (selector: string) => {
  const element = document.body.querySelector(selector)
  return element !== null && !element.hasAttribute('data-closed') && !element.closest('[hidden]')
}

/** One `disabled` contract for every anchored overlay and menu. */
describe('disabled overlays', () => {
  it.each(cases)(
    '%s closes once with reason disabled when uncontrolled',
    async (_name, selector, View) => {
      const [disabled, setDisabled] = createSignal(false)
      const onOpenChange = vi.fn<(open: boolean, details: OverlayOpenChangeDetails) => void>()
      render(() => <View defaultOpen disabled={disabled()} onOpenChange={onOpenChange} />)
      await waitFor(() => expect(visible(selector)).toBe(true))

      flush(() => setDisabled(true))
      await waitFor(() => expect(visible(selector)).toBe(false))
      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(
        false,
        expect.objectContaining({ reason: 'disabled' }),
      )

      flush(() => setDisabled(false))
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 20)
      })
      expect(visible(selector)).toBe(false)
    },
  )

  it.each(cases)(
    '%s hides a controlled open while disabled and reports it once',
    async (_name, selector, View) => {
      const [disabled, setDisabled] = createSignal(false)
      const onOpenChange = vi.fn<(open: boolean, details: OverlayOpenChangeDetails) => void>()
      render(() => <View open disabled={disabled()} onOpenChange={onOpenChange} />)
      await waitFor(() => expect(visible(selector)).toBe(true))

      flush(() => setDisabled(true))
      await waitFor(() => expect(visible(selector)).toBe(false))
      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(
        false,
        expect.objectContaining({ reason: 'disabled' }),
      )

      // The app kept `open`, so the content comes back once enabled.
      flush(() => setDisabled(false))
      await waitFor(() => expect(visible(selector)).toBe(true))
      expect(onOpenChange).toHaveBeenCalledTimes(1)
    },
  )

  it.each(cases)(
    '%s ignores defaultOpen while disabled at mount',
    async (_name, selector, View) => {
      const [disabled, setDisabled] = createSignal(true)
      const onOpenChange = vi.fn<(open: boolean, details: OverlayOpenChangeDetails) => void>()
      render(() => <View defaultOpen disabled={disabled()} onOpenChange={onOpenChange} />)
      await Promise.resolve()
      expect(visible(selector)).toBe(false)
      flush(() => setDisabled(false))
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 20)
      })
      expect(visible(selector)).toBe(false)
      expect(onOpenChange).not.toHaveBeenCalled()
    },
  )
})
