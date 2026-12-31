import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { describe, expect, it } from 'vitest'

import { MoraineProvider } from '../../../provider'
import { ContextMenu } from '../../context-menu'
import { DropdownMenu } from '../../dropdown-menu'
import { HoverCard } from '../../hover-card'
import { NavigationMenu } from '../../navigation-menu'
import { Tooltip } from '../../tooltip'

/** Locale direction reaches the portaled positioner, and the portal follows the trigger document. */
describe('anchored overlay portals', () => {
  it.each([
    [
      'Tooltip',
      '[data-slot="tooltip-content"]',
      () => (
        <Tooltip defaultOpen>
          <Tooltip.Trigger>Trigger</Tooltip.Trigger>
          <Tooltip.Content>Tip</Tooltip.Content>
        </Tooltip>
      ),
    ],
    [
      'HoverCard',
      '[data-slot="hover-card-content"]',
      () => (
        <HoverCard defaultOpen>
          <HoverCard.Trigger>Trigger</HoverCard.Trigger>
          <HoverCard.Content>Card</HoverCard.Content>
        </HoverCard>
      ),
    ],
    [
      'DropdownMenu',
      '[data-slot="dropdown-menu-content"]',
      () => (
        <DropdownMenu defaultOpen>
          <DropdownMenu.Trigger>Trigger</DropdownMenu.Trigger>
          <DropdownMenu.Content items={[{ label: 'Item' }]} />
        </DropdownMenu>
      ),
    ],
    [
      'ContextMenu',
      '[data-slot="context-menu-content"]',
      () => (
        <ContextMenu defaultOpen>
          <ContextMenu.Trigger>Trigger</ContextMenu.Trigger>
          <ContextMenu.Content items={[{ label: 'Item' }]} />
        </ContextMenu>
      ),
    ],
  ])('sets the locale direction on the %s portal', async (_name, selector, view) => {
    render(() => <MoraineProvider dir="rtl">{view()}</MoraineProvider>)
    const content = await waitFor(() => {
      const element = document.body.querySelector<HTMLElement>(selector)
      expect(element).not.toBeNull()
      return element!
    })
    expect(content.closest('[dir]')?.getAttribute('dir')).toBe('rtl')
    expect(content.parentElement?.getAttribute('dir')).toBe('rtl')
  })

  it('sets the direction on a submenu portal', async () => {
    render(() => (
      <MoraineProvider dir="rtl">
        <DropdownMenu defaultOpen>
          <DropdownMenu.Trigger>Trigger</DropdownMenu.Trigger>
          <DropdownMenu.Content items={[{ label: 'More', children: [{ label: 'Nested' }] }]} />
        </DropdownMenu>
      </MoraineProvider>
    ))
    fireEvent.click(
      await waitFor(() => {
        const item = document.body.querySelector<HTMLElement>('[data-slot="dropdown-menu-item"]')
        expect(item).not.toBeNull()
        return item!
      }),
    )
    await waitFor(() => expect(document.body.textContent).toContain('Nested'))
    const positioners = document.body.querySelectorAll('[data-slot="dropdown-menu-positioner"]')
    expect(positioners).toHaveLength(2)
    for (const positioner of positioners) {
      expect(positioner.getAttribute('dir')).toBe('rtl')
    }
  })

  it('sets the direction of the NavigationMenu root on its panel', async () => {
    render(() => (
      <NavigationMenu dir="rtl" defaultValue="products" aria-label="Main">
        <NavigationMenu.List>
          <NavigationMenu.Item value="products">
            <NavigationMenu.Trigger>Products</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#a">A</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu>
    ))
    const positioner = await waitFor(() => {
      const element = document.body.querySelector<HTMLElement>(
        '[data-slot="navigation-menu-positioner"]',
      )
      expect(element).not.toBeNull()
      return element!
    })
    expect(positioner.getAttribute('dir')).toBe('rtl')
  })

  it('opens a HoverCard in the document of an iframe trigger', async () => {
    const iframe = document.createElement('iframe')
    document.body.append(iframe)
    const ownerDocument = iframe.contentDocument!
    const host = ownerDocument.createElement('div')
    ownerDocument.body.append(host)
    const screen = render(
      () => (
        <HoverCard defaultOpen>
          <HoverCard.Trigger>Foreign trigger</HoverCard.Trigger>
          <HoverCard.Content>Foreign card</HoverCard.Content>
        </HoverCard>
      ),
      { container: host },
    )
    try {
      await waitFor(() =>
        expect(ownerDocument.body.querySelector('[data-slot="hover-card-content"]')).not.toBeNull(),
      )
      expect(document.body.querySelector('[data-slot="hover-card-content"]')).toBeNull()
    } finally {
      screen.unmount()
      iframe.remove()
    }
  })

  it('opens the NavigationMenu panel in the document of an iframe root', async () => {
    const iframe = document.createElement('iframe')
    document.body.append(iframe)
    const ownerDocument = iframe.contentDocument!
    const host = ownerDocument.createElement('div')
    ownerDocument.body.append(host)
    const screen = render(
      () => (
        <NavigationMenu aria-label="Main">
          <NavigationMenu.List>
            <NavigationMenu.Item value="products">
              <NavigationMenu.Trigger>Products</NavigationMenu.Trigger>
              <NavigationMenu.Content>
                <NavigationMenu.Link href="#a">A</NavigationMenu.Link>
              </NavigationMenu.Content>
            </NavigationMenu.Item>
          </NavigationMenu.List>
        </NavigationMenu>
      ),
      { container: host },
    )
    try {
      fireEvent.click(host.querySelector('[data-slot="navigation-menu-trigger"]')!)
      await waitFor(() =>
        expect(
          ownerDocument.body.querySelector('[data-slot="navigation-menu-panel"]'),
        ).not.toBeNull(),
      )
      expect(document.body.querySelector('[data-slot="navigation-menu-panel"]')).toBeNull()
    } finally {
      screen.unmount()
      iframe.remove()
    }
  })
})
