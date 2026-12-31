import { fireEvent, render } from '@solidjs/testing-library'
import type { JSX } from '@solidjs/web'
import { describe, expect, it, vi } from 'vitest'

import { Dialog } from '../../dialog'
import { Drawer } from '../../drawer'
import { DropdownMenu } from '../../dropdown-menu'
import { Popover } from '../../popover'
import { Sheet } from '../../sheet'
import { Tooltip } from '../../tooltip'

type Handler = (event: MouseEvent & { preventBaseUIHandler?: () => void }) => void
type View = (onClick: Handler, onOpenChange: (open: boolean) => void) => JSX.Element

const views: Array<[string, View]> = [
  [
    'Dialog',
    (onClick, onOpenChange) => (
      <Dialog onOpenChange={onOpenChange}>
        <Dialog.Trigger onClick={onClick}>Trigger</Dialog.Trigger>
        <Dialog.Content title="Title">Body</Dialog.Content>
      </Dialog>
    ),
  ],
  [
    'Sheet',
    (onClick, onOpenChange) => (
      <Sheet onOpenChange={onOpenChange}>
        <Sheet.Trigger onClick={onClick}>Trigger</Sheet.Trigger>
        <Sheet.Content title="Title">Body</Sheet.Content>
      </Sheet>
    ),
  ],
  [
    'Drawer',
    (onClick, onOpenChange) => (
      <Drawer onOpenChange={onOpenChange}>
        <Drawer.Trigger onClick={onClick}>Trigger</Drawer.Trigger>
        <Drawer.Content title="Title">Body</Drawer.Content>
      </Drawer>
    ),
  ],
  [
    'Popover',
    (onClick, onOpenChange) => (
      <Popover onOpenChange={onOpenChange}>
        <Popover.Trigger onClick={onClick}>Trigger</Popover.Trigger>
        <Popover.Content>Body</Popover.Content>
      </Popover>
    ),
  ],
  [
    'DropdownMenu',
    (onClick, onOpenChange) => (
      <DropdownMenu onOpenChange={onOpenChange}>
        <DropdownMenu.Trigger onClick={onClick}>Trigger</DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Item' }]} />
      </DropdownMenu>
    ),
  ],
]

/** Overlay triggers hand `onClick` to brace-ui, which skips its toggle after `preventBaseUIHandler()`. */
describe('overlay trigger veto', () => {
  it.each(views)('%s: preventBaseUIHandler() cancels the toggle', (_name, view) => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const screen = render(() => view((event) => event.preventBaseUIHandler?.(), onOpenChange))
    fireEvent.click(screen.getByText('Trigger'))
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it.each(views)('%s: preventDefault() alone does not cancel the toggle', (_name, view) => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const onClick = vi.fn<Handler>((event) => event.preventDefault())
    const screen = render(() => view(onClick, onOpenChange))
    fireEvent.click(screen.getByText('Trigger'))
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything())
  })
  it.each([
    ['preventBaseUIHandler()', true],
    ['preventDefault()', false],
  ] as const)('tooltip: %s on a trigger press', (_label, vetoes) => {
    const onOpenChange = vi.fn<(open: boolean, details: { reason: string }) => void>()
    const screen = render(() => (
      <Tooltip defaultOpen onOpenChange={onOpenChange}>
        <Tooltip.Trigger
          onClick={(event: MouseEvent & { preventBaseUIHandler?: () => void }) => {
            event.preventDefault()
            if (vetoes) {
              event.preventBaseUIHandler?.()
            }
          }}
        >
          Trigger
        </Tooltip.Trigger>
        <Tooltip.Content>Tip</Tooltip.Content>
      </Tooltip>
    ))
    fireEvent.click(screen.getByText('Trigger'))
    const pressCloses = onOpenChange.mock.calls.filter(
      ([open, details]) => !open && details.reason === 'trigger-press',
    )
    expect(pressCloses).toHaveLength(vetoes ? 0 : 1)
  })
})
