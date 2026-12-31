import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import type { JSX } from '@solidjs/web'
import { Menu as UiMenu } from 'brace-ui/menu'
import { Show, createSignal, flush } from 'solid-js'
import { describe, expect, vi, it } from 'vitest'

import { finishMenuExitMotion } from '../../test-util/overlay-test'
import { Button } from '../button'

import { DropdownMenu } from './dropdown-menu'
describe('dropdownMenu', () => {
  it.each([
    ['ArrowDown', 'First'],
    ['ArrowUp', 'Last'],
  ])('opens a nested Button with %s and focuses %s', async (key, label) => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <DropdownMenu onOpenChange={onOpenChange}>
        <DropdownMenu.Trigger as={Button}>Actions</DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'First' }, { label: 'Last' }]} />
      </DropdownMenu>
    ))
    const trigger = screen.getByRole('button', { name: 'Actions' })
    fireEvent.keyDown(trigger, { key })
    if (key === ' ') {
      fireEvent.keyUp(trigger, { key })
    }
    await waitFor(() => expect(document.activeElement?.textContent).toBe(label))
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())
    fireEvent.keyDown(trigger, { key: 'Escape' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('lets nested Button consumers cancel click and keyboard activation', () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const cancel = (event: Event & { preventBaseUIHandler?: () => void }) => {
      event.preventBaseUIHandler?.()
      event.preventDefault()
    }
    const screen = render(() => (
      <DropdownMenu onOpenChange={onOpenChange}>
        <DropdownMenu.Trigger as={Button} onClick={cancel} onKeyDown={cancel}>
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Action' }]} />
      </DropdownMenu>
    ))
    const trigger = screen.getByRole('button', { name: 'Actions' })
    fireEvent.click(trigger)
    for (const key of ['ArrowDown', 'ArrowUp', 'Enter', ' ']) {
      fireEvent.keyDown(trigger, { key })
      fireEvent.keyUp(trigger, { key })
    }
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it.each([
    ['default trigger', undefined],
    ['Button trigger', Button],
  ] as const)('runs user onClick and still opens for %s', (_label, asComponent) => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const onClick = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <DropdownMenu onOpenChange={onOpenChange}>
        <Show
          when={asComponent}
          fallback={<DropdownMenu.Trigger onClick={onClick}>Actions</DropdownMenu.Trigger>}
        >
          <DropdownMenu.Trigger as={asComponent} onClick={onClick}>
            Actions
          </DropdownMenu.Trigger>
        </Show>
        <DropdownMenu.Content items={[{ label: 'Action' }]} />
      </DropdownMenu>
    ))

    const trigger = screen.getByRole('button', { name: 'Actions' })
    fireEvent.click(trigger)

    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
  })

  it.each([
    ['default trigger', undefined],
    ['Button trigger', Button],
  ] as const)('vetoes opening on click with preventBaseUIHandler for %s', (_label, asComponent) => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const onClick = vi.fn<(event: MouseEvent & { preventBaseUIHandler?: () => void }) => void>(
      (event) => {
        event.preventBaseUIHandler?.()
      },
    )
    const screen = render(() => (
      <DropdownMenu onOpenChange={onOpenChange}>
        <Show
          when={asComponent}
          fallback={<DropdownMenu.Trigger onClick={onClick}>Actions</DropdownMenu.Trigger>}
        >
          <DropdownMenu.Trigger as={asComponent} onClick={onClick}>
            Actions
          </DropdownMenu.Trigger>
        </Show>
        <DropdownMenu.Content items={[{ label: 'Action' }]} />
      </DropdownMenu>
    ))

    const trigger = screen.getByRole('button', { name: 'Actions' })
    fireEvent.click(trigger)

    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('opens once from a custom trigger', () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const CustomButton = (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
      <button {...props} />
    )
    const screen = render(() => (
      <DropdownMenu onOpenChange={onOpenChange}>
        <DropdownMenu.Trigger as={CustomButton}>Actions</DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Action' }]} />
      </DropdownMenu>
    ))

    fireEvent.click(screen.getByText('Actions'))
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())
  })

  it('opens and restores focus in a foreign Document', async () => {
    const iframe = document.createElement('iframe')
    document.body.append(iframe)
    const ownerDocument = iframe.contentDocument!
    const host = ownerDocument.createElement('div')
    ownerDocument.body.append(host)
    const screen = render(
      () => (
        <DropdownMenu>
          <DropdownMenu.Trigger>Foreign trigger</DropdownMenu.Trigger>
          <DropdownMenu.Content items={[{ label: 'Foreign action' }]} />
        </DropdownMenu>
      ),
      { container: host },
    )
    try {
      const trigger = host.querySelector<HTMLButtonElement>('[data-slot="dropdown-menu-trigger"]')!
      fireEvent.click(trigger)
      await waitFor(() => expect(ownerDocument.body.querySelector('[role="menu"]')).not.toBeNull())
      expect(document.body.querySelector('[role="menu"]')).toBeNull()
      fireEvent.keyDown(ownerDocument.body.querySelector('[role="menu"]')!, { key: 'Escape' })
      await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'))
      await waitFor(() => expect(ownerDocument.activeElement).toBe(trigger))
      fireEvent.click(trigger)
      await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'))
      fireEvent.click(ownerDocument.body.querySelector('[role="menuitem"]')!)
      await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'))
    } finally {
      screen.unmount()
      iframe.remove()
    }
  })

  it('shows the indicator of a checkbox item only while it is checked', async () => {
    const [checked, setChecked] = createSignal(false)
    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger>Preferences</DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              type: 'checkbox',
              label: 'Show bookmarks bar',
              checked: checked(),
              kbds: ['Ctrl', 'B'],
            },
          ]}
        />
      </DropdownMenu>
    ))
    const item = await waitFor(() => {
      const element = document.body.querySelector('[role="menuitemcheckbox"]')
      expect(element).not.toBeNull()
      return element!
    })
    const indicator = item.querySelector('[data-slot="dropdown-menu-item-indicator"]')!
    expect(indicator.childElementCount).toBe(0)
    flush(() => setChecked(true))
    await waitFor(() => {
      expect(
        document.body.querySelector('[data-slot="dropdown-menu-item-indicator"]')
          ?.childElementCount,
      ).toBeGreaterThan(0)
    })
  })

  it('shows the indicator of a radio item only while its group selects it', async () => {
    const [value, setValue] = createSignal<string | undefined>(undefined)
    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger>Preferences</DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              type: 'radio-group',
              value: value(),
              onValueChange: setValue,
              children: [
                {
                  type: 'radio',
                  label: 'Show bookmarks bar',
                  value: 'bookmarks',
                  kbds: ['Ctrl', 'B'],
                },
              ],
            },
          ]}
        />
      </DropdownMenu>
    ))
    const item = await waitFor(() => {
      const element = document.body.querySelector('[role="menuitemradio"]')
      expect(element).not.toBeNull()
      return element!
    })
    const indicator = item.querySelector('[data-slot="dropdown-menu-item-indicator"]')!
    expect(indicator.childElementCount).toBe(0)
    fireEvent.click(item)
    await waitFor(() => {
      expect(
        document.body.querySelector('[data-slot="dropdown-menu-item-indicator"]')
          ?.childElementCount,
      ).toBeGreaterThan(0)
    })
  })
  it('applies top-level class and style to trigger', () => {
    render(() => (
      <DropdownMenu>
        <DropdownMenu.Trigger
          as="button"
          class="trigger-class"
          style={{ width: '200px' }}
          type="button"
        >
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Archive' }]} />
      </DropdownMenu>
    ))

    const trigger = document.body.querySelector<HTMLElement>('[data-slot="dropdown-menu-trigger"]')

    expect(trigger?.className).toContain('trigger-class')
    expect(trigger?.style.width).toBe('200px')
  })

  it('opens by keyboard and supports keyboard selection', async () => {
    const onSelect = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <DropdownMenu>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Open file', onSelect }, { label: 'Close file' }]} />
      </DropdownMenu>
    ))

    fireEvent.keyDown(screen.getByText('Actions'), { key: 'ArrowDown' })

    await waitFor(() => {
      const highlighted = document.body.querySelector(
        '[data-slot="dropdown-menu-item"][data-highlighted]',
      )
      expect(highlighted).not.toBeNull()
    })

    const highlighted = document.body.querySelector(
      '[data-slot="dropdown-menu-item"][data-highlighted]',
    )
    fireEvent.keyDown(highlighted!, { key: 'Enter' })

    expect(onSelect).toHaveBeenCalledTimes(1)
  })

  it('focuses content on click open, supports typeahead, and restores trigger focus on escape', async () => {
    const triggerRef = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <DropdownMenu>
        <DropdownMenu.Trigger
          as="button"
          ref={(element) => {
            triggerRef(element)
          }}
          type="button"
        >
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[{ label: 'Archive' }, { label: 'Duplicate' }, { label: 'Delete' }]}
        />
      </DropdownMenu>
    ))

    expect(triggerRef).toHaveBeenCalledWith(screen.getByText('Actions'))

    const trigger = screen.getByText('Actions')
    fireEvent.click(trigger)

    await waitFor(() => {
      const content = document.body.querySelector('[data-slot="dropdown-menu-content"]')
      expect(content).not.toBeNull()
      expect(document.activeElement).toBe(content)
    })

    const content = document.body.querySelector(
      '[data-slot="dropdown-menu-content"]',
    ) as HTMLElement
    fireEvent.keyDown(content, { key: 'd' })

    await waitFor(() => {
      expect(
        document.body.querySelector('[data-slot="dropdown-menu-item"][data-highlighted]')
          ?.textContent,
      ).toContain('Duplicate')
    })

    fireEvent.keyDown(content, { key: 'Escape' })
    await finishMenuExitMotion()

    await waitFor(() => {
      expect(document.activeElement).toBe(trigger)
    })
  })

  it('opens and closes submenus with arrow keys', async () => {
    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              label: 'More',
              children: [{ label: 'Nested action' }],
            },
          ]}
        />
      </DropdownMenu>
    ))

    const content = document.body.querySelector(
      '[data-slot="dropdown-menu-content"]',
    ) as HTMLElement

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="dropdown-menu-item"]')).not.toBeNull()
    })

    fireEvent.keyDown(content, { key: 'ArrowDown' })

    const subTrigger = await waitFor(() => {
      const highlighted = document.body.querySelector(
        '[data-slot="dropdown-menu-item"][data-highlighted]',
      )
      expect(highlighted).not.toBeNull()
      return highlighted as HTMLElement
    })
    fireEvent.keyDown(subTrigger, { key: 'ArrowRight' })

    await waitFor(() => {
      expect(document.body.textContent).toContain('Nested action')
      expect(document.body.querySelectorAll('[data-slot="dropdown-menu-content"]')).toHaveLength(2)
    })

    const submenuContent = Array.from(
      document.body.querySelectorAll('[data-slot="dropdown-menu-content"]'),
    ).find((element) => element.textContent?.includes('Nested action')) as HTMLElement

    fireEvent.keyDown(submenuContent, { key: 'ArrowLeft' })

    await waitFor(() => {
      expect(document.body.querySelectorAll('[data-slot="dropdown-menu-content"]')).toHaveLength(1)
    })

    expect(document.activeElement).toBe(subTrigger)
  })

  it('keeps a controlled submenu closed until its open prop changes', async () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              label: 'More',
              open: false,
              onOpenChange,
              children: [{ label: 'Nested action' }],
            },
          ]}
        />
      </DropdownMenu>
    ))

    const content = document.body.querySelector(
      '[data-slot="dropdown-menu-content"]',
    ) as HTMLElement
    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="dropdown-menu-item"]')).not.toBeNull()
    })
    fireEvent.keyDown(content, { key: 'ArrowDown' })
    const subTrigger = await waitFor(() => {
      const highlighted = document.body.querySelector(
        '[data-slot="dropdown-menu-item"][data-highlighted]',
      )
      expect(highlighted).not.toBeNull()
      return highlighted as HTMLElement
    })
    fireEvent.keyDown(subTrigger, { key: 'ArrowRight' })

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())
    })
    expect(subTrigger.getAttribute('aria-expanded')).toBe('false')
    expect(document.body.textContent).not.toContain('Nested action')
  })

  it('applies itemSubIndicator presentation inside submenu layers', async () => {
    render(() => (
      <DropdownMenu defaultOpen classes={{ itemSubIndicator: 'custom-sub-indicator' }}>
        <DropdownMenu.Trigger>Actions</DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              label: 'More',
              children: [
                {
                  label: 'Deeper',
                  children: [{ label: 'Nested action' }],
                },
              ],
            },
          ]}
        />
      </DropdownMenu>
    ))

    const content = document.body.querySelector<HTMLElement>('[data-slot="dropdown-menu-content"]')!
    fireEvent.keyDown(content, { key: 'ArrowDown' })
    const subTrigger = await waitFor(() => {
      const highlighted = document.body.querySelector<HTMLElement>(
        '[data-slot="dropdown-menu-item"][data-highlighted]',
      )
      expect(highlighted).not.toBeNull()
      return highlighted!
    })
    fireEvent.keyDown(subTrigger, { key: 'ArrowRight' })

    await waitFor(() => {
      const indicators = document.body.querySelectorAll(
        '[data-slot="dropdown-menu-item-sub-indicator"]',
      )
      expect(indicators).toHaveLength(2)
      for (const indicator of indicators) {
        expect(indicator.classList).toContain('custom-sub-indicator')
      }
    })
  })

  it('moves focus into submenu when submenu opens by click', async () => {
    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              label: 'More',
              children: [{ label: 'Nested action' }],
            },
          ]}
        />
      </DropdownMenu>
    ))

    const subTrigger = await waitFor(() => {
      const item = document.body.querySelector('[data-slot="dropdown-menu-item"]')
      expect(item).not.toBeNull()
      return item as HTMLElement
    })

    fireEvent.click(subTrigger)

    const submenuContent = await waitFor(() => {
      const content = Array.from(
        document.body.querySelectorAll('[data-slot="dropdown-menu-content"]'),
      ).find((element) => element.textContent?.includes('Nested action')) as HTMLElement | undefined

      expect(content).not.toBeNull()
      return content!
    })

    await waitFor(() => {
      const activeElement = document.activeElement
      expect(activeElement === submenuContent || submenuContent.contains(activeElement)).toBe(true)
    })
  })

  it('supports controlled open state and reports close attempts', async () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()

    render(() => (
      <DropdownMenu open onOpenChange={onOpenChange}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Controlled item' }]} />
      </DropdownMenu>
    ))

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).not.toBeNull()
    })

    const content = document.body.querySelector(
      '[data-slot="dropdown-menu-content"]',
    ) as HTMLElement
    fireEvent.keyDown(content, { key: 'Escape' })

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
    })

    expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).not.toBeNull()
  })

  it('reports bottom side and start alignment for the default placement', async () => {
    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Default animation item' }]} />
      </DropdownMenu>
    ))

    const rootContent = await waitFor(() => {
      const content = document.body.querySelector<HTMLElement>(
        '[data-slot="dropdown-menu-content"]',
      )
      expect(content).not.toBeNull()
      return content!
    })

    expect(rootContent.getAttribute('data-side')).toBe('bottom')
    expect(rootContent.getAttribute('data-align')).toBe('start')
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

    render(() => (
      <DropdownMenu
        defaultOpen
        placement="left"
        align="start"
        classes={{
          content: 'content-class',
        }}
      >
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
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
      </DropdownMenu>
    ))

    await waitFor(() => {
      expect(document.body.textContent).toContain('Nested action')
    })

    const rootContent = document.body.querySelector('[data-slot="dropdown-menu-content"]')

    expect(document.body.textContent).toContain('Account')
    expect(document.body.querySelector('[data-slot="dropdown-menu-separator"]')).not.toBeNull()
    expect(document.body.textContent).toContain('Profile')
    expect(
      document.body.querySelectorAll('[data-slot="dropdown-menu-item"]').length,
    ).toBeGreaterThanOrEqual(2)
    expect(document.body.querySelector('[data-testid="avatar-node"]')).not.toBeNull()
    expect(document.body.querySelector('[data-slot="dropdown-menu-item-indicator"]')).not.toBeNull()

    expect(rootContent?.getAttribute('data-side')).toBe('left')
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

    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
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
      </DropdownMenu>
    ))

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

  it('renders into portal by default', () => {
    const screen = render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Default portal' }]} />
      </DropdownMenu>
    ))

    expect(screen.container.querySelector('[data-slot="dropdown-menu-content"]')).toBeNull()
    expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).not.toBeNull()
  })

  it('renders the trigger content as a native button root', () => {
    render(() => (
      <DropdownMenu>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Open item' }]} />
      </DropdownMenu>
    ))

    const trigger = document.body.querySelector('[data-slot="dropdown-menu-trigger"]')

    expect(trigger?.tagName).toBe('BUTTON')
    expect(trigger?.getAttribute('type')).toBe('button')
  })

  it('renders an anchor trigger root', () => {
    render(() => (
      <DropdownMenu>
        <DropdownMenu.Trigger as="a" href="#menu">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Open item' }]} />
      </DropdownMenu>
    ))

    const trigger = document.body.querySelector(
      '[data-slot="dropdown-menu-trigger"]',
    ) as HTMLAnchorElement
    expect(trigger.tagName).toBe('A')
    expect(trigger.getAttribute('href')).toBe('#menu')
  })

  it('uses native and non-native disabled trigger semantics', () => {
    render(() => (
      <>
        <DropdownMenu disabled>
          <DropdownMenu.Trigger as="button" type="button">
            Button trigger
          </DropdownMenu.Trigger>
          <DropdownMenu.Content items={[]} />
        </DropdownMenu>
        <DropdownMenu disabled>
          <DropdownMenu.Trigger as="a" href="#menu">
            Anchor trigger
          </DropdownMenu.Trigger>
          <DropdownMenu.Content items={[]} />
        </DropdownMenu>
        <DropdownMenu disabled>
          <DropdownMenu.Trigger as="span">Span trigger</DropdownMenu.Trigger>
          <DropdownMenu.Content items={[]} />
        </DropdownMenu>
      </>
    ))

    const button = document.body.querySelector('button') as HTMLButtonElement
    const anchor = document.body.querySelector('a') as HTMLAnchorElement
    const span = document.body.querySelector('span') as HTMLSpanElement

    expect(button.disabled).toBe(true)
    expect(button.hasAttribute('aria-disabled')).toBe(false)
    expect(button.hasAttribute('tabindex')).toBe(false)
    expect(anchor.hasAttribute('disabled')).toBe(false)
    expect(anchor.getAttribute('aria-disabled')).toBe('true')
    expect(anchor.tabIndex).toBe(-1)
    expect(span.hasAttribute('disabled')).toBe(false)
    expect(span.getAttribute('aria-disabled')).toBe('true')
    expect(span.tabIndex).toBe(-1)
  })

  it('keeps non-native triggers tabbable when enabled and allows caller overrides', () => {
    render(() => (
      <>
        <DropdownMenu>
          <DropdownMenu.Trigger as="span">Enabled span</DropdownMenu.Trigger>
          <DropdownMenu.Content items={[]} />
        </DropdownMenu>
        <DropdownMenu disabled>
          <DropdownMenu.Trigger as="button" disabled={false} type="button">
            Overridden button
          </DropdownMenu.Trigger>
          <DropdownMenu.Content items={[]} />
        </DropdownMenu>
        <DropdownMenu disabled>
          <DropdownMenu.Trigger as="a" aria-disabled="false" href="#override" tabindex={3}>
            Overridden anchor
          </DropdownMenu.Trigger>
          <DropdownMenu.Content items={[]} />
        </DropdownMenu>
      </>
    ))

    expect((document.body.querySelector('span') as HTMLSpanElement).tabIndex).toBe(0)
    expect((document.body.querySelector('button') as HTMLButtonElement).disabled).toBe(false)
    const anchor = document.body.querySelector('a') as HTMLAnchorElement
    expect(anchor.getAttribute('aria-disabled')).toBe('false')
    expect(anchor.tabIndex).toBe(3)
  })

  it('renders controlled overlay without a trigger', async () => {
    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Content items={[{ label: 'Open item' }]} />
      </DropdownMenu>
    ))

    await waitFor(() => {
      expect(
        document.body.querySelector('[data-slot="dropdown-menu-content"]')?.textContent,
      ).toContain('Open item')
    })
  })

  it('does not open when menu trigger is disabled', async () => {
    const screen = render(() => (
      <DropdownMenu disabled>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Disabled entry' }]} />
      </DropdownMenu>
    ))

    const trigger = screen.getByText('Actions')
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).toBeNull()
    })
  })

  it('closes an uncontrolled open menu when it becomes disabled', async () => {
    const [disabled, setDisabled] = createSignal(false)
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <DropdownMenu defaultOpen disabled={disabled()} onOpenChange={onOpenChange}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Open item' }]} />
      </DropdownMenu>
    ))

    flush(() => setDisabled(true))

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).toBeNull()
    })
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: 'disabled' }),
    )
  })

  it('reports one controlled close attempt when an open menu becomes disabled', async () => {
    const [disabled, setDisabled] = createSignal(false)
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <DropdownMenu open disabled={disabled()} onOpenChange={onOpenChange}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Open item' }]} />
      </DropdownMenu>
    ))

    flush(() => setDisabled(true))

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledTimes(1)
    })
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: 'disabled' }),
    )
    // `disabled` hides the menu even though the app keeps `open`.
    await waitFor(() => {
      expect(
        document.body.querySelector('[data-slot="dropdown-menu-content"][data-expanded]'),
      ).toBeNull()
    })

    await Promise.resolve()
    expect(onOpenChange).toHaveBeenCalledTimes(1)
  })

  it('does not restore focus to a trigger removed while open', async () => {
    const [showTrigger, setShowTrigger] = createSignal(true)
    const screen = render(() => (
      <DropdownMenu>
        <Show when={showTrigger()}>
          <DropdownMenu.Trigger>Removable trigger</DropdownMenu.Trigger>
        </Show>
        <DropdownMenu.Content items={[{ label: 'Open item' }]} />
      </DropdownMenu>
    ))

    const trigger = screen.getByText('Removable trigger')
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    const content = await waitFor(() => {
      const element = document.body.querySelector('[data-slot="dropdown-menu-content"]')
      expect(element).not.toBeNull()
      return element!
    })

    flush(() => setShowTrigger(false))
    await waitFor(() => {
      expect(trigger.isConnected).toBe(false)
    })
    fireEvent.keyDown(content, { key: 'Escape' })
    await finishMenuExitMotion()

    expect(document.activeElement).not.toBe(trigger)
  })

  it('supports checkbox toggle and keeps disabled item from selecting', async () => {
    const onCheckedChange = vi.fn<(...args: Array<any>) => void>()
    const onDisabledSelect = vi.fn<(...args: Array<any>) => void>()

    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              type: 'checkbox',
              label: 'Show hidden files',
              onCheckedChange,
            },
            {
              label: 'Disabled action',
              disabled: true,
              onSelect: onDisabledSelect,
            },
          ]}
        />
      </DropdownMenu>
    ))

    const checkboxItem = document.body.querySelector(
      '[data-slot="dropdown-menu-item"]',
    ) as HTMLElement
    expect(checkboxItem.hasAttribute('data-selected')).toBe(false)
    checkboxItem.focus()
    fireEvent.keyDown(checkboxItem, { key: 'Enter' })
    expect(checkboxItem.hasAttribute('data-selected')).toBe(true)

    const disabledItem = Array.from(
      document.body.querySelectorAll('[data-slot="dropdown-menu-item"]'),
    ).find((el) => el.textContent?.includes('Disabled action')) as HTMLElement

    fireEvent.pointerDown(disabledItem)
    fireEvent.click(disabledItem)

    expect(onCheckedChange).toHaveBeenCalledWith(true)
    expect(onDisabledSelect).not.toHaveBeenCalled()
    expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).not.toBeNull()
  })

  it('keeps dropdown menu open when clicking or pressing on a disabled item', async () => {
    const onSelect = vi.fn<(...args: Array<any>) => void>()

    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Options
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              label: 'Manage access',
              disabled: true,
              onSelect,
            },
            {
              label: 'Delete',
              danger: true,
            },
          ]}
        />
      </DropdownMenu>
    ))

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).not.toBeNull()
    })

    const items = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="dropdown-menu-item"]'),
    )
    const disabledItem = items[0]!
    const dangerItem = items[1]!

    expect(disabledItem.getAttribute('data-disabled')).toBe('')
    expect(dangerItem.getAttribute('data-danger')).toBe('')

    fireEvent.pointerDown(disabledItem)
    expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).not.toBeNull()

    fireEvent.click(disabledItem)
    expect(onSelect).not.toHaveBeenCalled()
    expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).not.toBeNull()
  })

  it('labels a radio group through its group label element', async () => {
    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              type: 'radio-group',
              label: 'Density',
              defaultValue: 'compact',
              children: [{ type: 'radio', value: 'compact', label: 'Compact' }],
            },
          ]}
        />
      </DropdownMenu>
    ))

    await waitFor(() => {
      const group = document.body.querySelector('[role="group"]') as HTMLElement
      const labelId = group.getAttribute('aria-labelledby')
      expect(labelId).toBeTruthy()
      const label = document.getElementById(labelId!)
      expect(label?.textContent).toBe('Density')
      expect(label?.getAttribute('data-slot')).toContain('group-label')
    })
  })

  it('supports uncontrolled radio groups with pointer and keyboard selection and disabled prevention', async () => {
    const onCompactSelect = vi.fn<(...args: Array<any>) => void>()
    const onDensityChange = vi.fn<(...args: Array<any>) => void>()
    const onDisabledSelect = vi.fn<(...args: Array<any>) => void>()

    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              type: 'radio-group',
              defaultValue: 'compact',
              onValueChange: onDensityChange,
              children: [
                { type: 'radio', value: 'compact', label: 'Compact', onSelect: onCompactSelect },
                { type: 'radio', value: 'comfortable', label: 'Comfortable' },
                {
                  type: 'radio',
                  value: 'spacious',
                  label: 'Spacious',
                  disabled: true,
                  onSelect: onDisabledSelect,
                },
              ],
            },
          ]}
        />
      </DropdownMenu>
    ))

    const radioItems = Array.from(document.body.querySelectorAll('[role="menuitemradio"]'))
    const [compactItem, comfortableItem, disabledItem] = radioItems as [
      HTMLElement,
      HTMLElement,
      HTMLElement,
    ]

    expect(compactItem.getAttribute('aria-checked')).toBe('true')
    expect(compactItem.hasAttribute('data-selected')).toBe(true)
    expect(comfortableItem.getAttribute('aria-checked')).toBe('false')
    expect(comfortableItem.hasAttribute('data-selected')).toBe(false)
    expect(disabledItem.getAttribute('aria-disabled')).toBe('true')

    fireEvent.click(comfortableItem)

    expect(compactItem.getAttribute('aria-checked')).toBe('false')
    expect(compactItem.hasAttribute('data-selected')).toBe(false)
    expect(comfortableItem.getAttribute('aria-checked')).toBe('true')
    expect(comfortableItem.hasAttribute('data-selected')).toBe(true)
    expect(onDensityChange).toHaveBeenCalledExactlyOnceWith('comfortable')

    comfortableItem.focus()
    flush()
    fireEvent.keyDown(comfortableItem, { key: 'ArrowUp' })
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' })

    expect(compactItem.getAttribute('aria-checked')).toBe('true')
    expect(comfortableItem.getAttribute('aria-checked')).toBe('false')
    expect(onCompactSelect).toHaveBeenCalledOnce()
    expect(onDensityChange).toHaveBeenLastCalledWith('compact')

    fireEvent.click(disabledItem)

    expect(disabledItem.getAttribute('aria-checked')).toBe('false')
    expect(compactItem.getAttribute('aria-checked')).toBe('true')
    expect(onDisabledSelect).not.toHaveBeenCalled()
    expect(onDensityChange).toHaveBeenCalledTimes(2)
  })

  it('lifts radio groups nested in group items into sibling groups without nested group roles', () => {
    const onDensityChange = vi.fn<(...args: Array<any>) => void>()

    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              type: 'group',
              label: 'Account',
              children: [
                { label: 'Profile' },
                {
                  type: 'radio-group',
                  label: 'Density',
                  defaultValue: 'compact',
                  onValueChange: onDensityChange,
                  children: [
                    { type: 'radio', value: 'compact', label: 'Compact' },
                    { type: 'radio', value: 'comfortable', label: 'Comfortable' },
                  ],
                },
                { label: 'Sign out' },
              ],
            },
          ]}
        />
      </DropdownMenu>
    ))

    const menuGroups = document.body.querySelectorAll('[role="menu"] [role="group"]')
    expect(menuGroups).toHaveLength(3)
    for (const group of menuGroups) {
      expect(group.querySelector('[role="group"]')).toBeNull()
    }
    expect(menuGroups[0]!.textContent).toContain('Account')

    const comfortableItem = document.body.querySelectorAll('[role="menuitemradio"]')[1]!
    fireEvent.click(comfortableItem)

    expect(comfortableItem.getAttribute('aria-checked')).toBe('true')
    expect(onDensityChange).toHaveBeenCalledExactlyOnceWith('comfortable')
  })

  it('applies itemLeading classes to every leading icon host and renders component icons inside', async () => {
    const Glyph = () => <svg data-testid="glyph" />
    render(() => (
      <DropdownMenu defaultOpen classes={{ itemLeading: 'user-leading' }}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          expandIcon={Glyph}
          items={[
            { label: 'Search', icon: 'icon-search' },
            { label: 'Share', icon: Glyph, children: [{ label: 'Email' }] },
          ]}
        />
      </DropdownMenu>
    ))

    await waitFor(() => {
      expect(
        document.body.querySelectorAll('[data-slot="dropdown-menu-item-leading"]'),
      ).toHaveLength(2)
    })

    const leadings = document.body.querySelectorAll<HTMLElement>(
      '[data-slot="dropdown-menu-item-leading"]',
    )
    for (const leading of leadings) {
      expect(leading.classList.contains('user-leading')).toBe(true)
    }
    expect(leadings[1]!.querySelector('[data-testid="glyph"]')).not.toBeNull()
    const subIndicator = document.body.querySelector<HTMLElement>(
      '[data-slot="dropdown-menu-item-sub-indicator"]',
    )!
    expect(subIndicator.querySelector('[data-testid="glyph"]')).not.toBeNull()
  })

  it('exposes danger state without annotating default items', async () => {
    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            { label: 'Default' },
            { label: 'Leaf', danger: true },
            { label: 'Checkbox', type: 'checkbox', danger: true },
            {
              type: 'radio-group',
              defaultValue: 'radio',
              children: [{ label: 'Radio', type: 'radio', value: 'radio', danger: true }],
            },
            {
              label: 'Submenu',
              danger: true,
              children: [{ label: 'Nested action' }],
            },
          ]}
        />
      </DropdownMenu>
    ))

    await waitFor(() => {
      expect(document.body.querySelectorAll('[data-slot="dropdown-menu-item"]')).toHaveLength(5)
    })

    const items = Array.from(document.body.querySelectorAll('[data-slot="dropdown-menu-item"]'))
    expect(items[0]?.hasAttribute('data-danger')).toBe(false)
    for (const item of items.slice(1)) {
      expect(item.getAttribute('data-danger')).toBe('')
      expect(item.hasAttribute('data-variant')).toBe(false)
    }
  })

  it('renders submenu content through portal instead of nesting inside root content', async () => {
    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              label: 'More',
              defaultOpen: true,
              children: [{ label: 'Nested action' }],
            },
          ]}
        />
      </DropdownMenu>
    ))

    await waitFor(() => {
      expect(
        document.body.querySelectorAll('[data-slot="dropdown-menu-content"]').length,
      ).toBeGreaterThanOrEqual(2)
    })

    const contents = Array.from(
      document.body.querySelectorAll('[data-slot="dropdown-menu-content"]'),
    )
    const root = contents[0] as HTMLElement
    const sub = contents[1] as HTMLElement

    expect(root.contains(sub)).toBe(false)
  })

  it('keeps submenu open while pointer moves through the submenu grace area', async () => {
    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              label: 'More',
              defaultOpen: true,
              children: [{ label: 'Nested action' }],
            },
            { label: 'Sibling action' },
          ]}
        />
      </DropdownMenu>
    ))

    await waitFor(() => {
      expect(
        document.body.querySelectorAll('[data-slot="dropdown-menu-content"]').length,
      ).toBeGreaterThanOrEqual(2)
    })

    const items = Array.from(document.body.querySelectorAll('[data-slot="dropdown-menu-item"]'))
    const subTrigger = items.find((item) => item.textContent?.includes('More')) as HTMLElement
    const sibling = items.find((item) =>
      item.textContent?.includes('Sibling action'),
    ) as HTMLElement
    const subContent = Array.from(
      document.body.querySelectorAll('[data-slot="dropdown-menu-content"]'),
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
    render(() => (
      <DropdownMenu defaultOpen styles={{ content: { width: '200px' } }}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Open file' }]} />
      </DropdownMenu>
    ))

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).not.toBeNull()
    })

    const content = document.body.querySelector<HTMLElement>('[data-slot="dropdown-menu-content"]')
    expect(content?.style.width).toBe('200px')
  })

  it('keeps brace-ui menu keyboard handling when content gets a user onKeyDown', async () => {
    const onKeyDown = vi.fn<(event: KeyboardEvent) => void>()
    const onPointerEnter = vi.fn<(event: PointerEvent) => void>()
    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger>Actions</DropdownMenu.Trigger>
        <DropdownMenu.Content
          id="menu-content"
          onKeyDown={onKeyDown}
          onPointerEnter={onPointerEnter}
          items={[{ label: 'First' }, { label: 'Second' }]}
        />
      </DropdownMenu>
    ))
    const menu = await waitFor(() => {
      const element = document.body.querySelector<HTMLElement>('[role="menu"]')
      expect(element).not.toBeNull()
      return element!
    })
    expect(menu.id).toBe('menu-content')
    const highlighted = () =>
      document.body.querySelector('[data-slot="dropdown-menu-item"][data-highlighted]')?.textContent
    const items = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    items[0]!.focus()
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(onKeyDown).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(highlighted()).toBe('First'))
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    await waitFor(() => expect(highlighted()).toBe('Second'))
    fireEvent.pointerEnter(menu)
    expect(onPointerEnter).toHaveBeenCalled()
  })

  it('runs user pointer, mouse, and focus handlers on the trigger and still opens', async () => {
    const onMouseDown = vi.fn<(event: MouseEvent) => void>()
    const onPointerDown = vi.fn<(event: PointerEvent) => void>()
    const onFocus = vi.fn<(event: FocusEvent) => void>()
    const onPointerEnter = vi.fn<(event: PointerEvent) => void>()
    const screen = render(() => (
      <DropdownMenu>
        <DropdownMenu.Trigger
          onMouseDown={onMouseDown}
          onPointerDown={onPointerDown}
          onFocus={onFocus}
          onPointerEnter={onPointerEnter}
        >
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Only' }]} />
      </DropdownMenu>
    ))
    const trigger = screen.getByRole('button', { name: 'Actions' })
    fireEvent.pointerEnter(trigger)
    fireEvent.pointerDown(trigger, { pointerType: 'mouse', button: 0 })
    fireEvent.mouseDown(trigger, { button: 0 })
    trigger.focus()
    expect(onPointerEnter).toHaveBeenCalledTimes(1)
    expect(onPointerDown).toHaveBeenCalledTimes(1)
    expect(onMouseDown).toHaveBeenCalledTimes(1)
    expect(onFocus).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'))
  })

  it('forwards content props and applies item class and style directly', async () => {
    const contentRef = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[{ label: 'Archive', class: 'item-prop', style: { height: '40px' } }]}
          ref={contentRef}
          data-track="actions-menu"
          class="content-prop"
          style={{ width: '240px', opacity: '0.8', 'z-index': '9999' }}
        />
      </DropdownMenu>
    ))

    await waitFor(() => {
      expect(document.body.querySelector('[data-track="actions-menu"]')).not.toBeNull()
    })

    const content = document.body.querySelector('[data-track="actions-menu"]') as HTMLElement
    const item = document.body.querySelector('[data-slot="dropdown-menu-item"]') as HTMLElement

    expect(contentRef).toHaveBeenCalledWith(content)
    expect(content.className).toContain('content-prop')
    expect(content.style.width).toBe('240px')
    expect(content.style.opacity).toBe('0.8')
    expect(content.style.zIndex).toBe('9999')
    expect(item.className).toContain('item-prop')
    expect(item.style.height).toBe('40px')
  })

  it('locks body scroll without rendering an overlay layer by default while open', async () => {
    render(() => (
      <DropdownMenu defaultOpen>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Archive' }]} />
      </DropdownMenu>
    ))

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).not.toBeNull()
    })

    expect(document.body.querySelector('[data-slot="dropdown-menu-overlay"]')).toBeNull()
    expect(document.body.style.overflow).toBe('hidden')

    fireEvent.pointerDown(document.body, { pointerType: 'mouse' })
    await finishMenuExitMotion()

    expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).toBeNull()
    expect(document.body.style.overflow).toBe('')
  })

  it('keeps the menu open when onOpenChange cancels Escape and outside presses', async () => {
    const onOpenChange = vi.fn<(open: boolean, details: { cancel: () => void }) => void>(
      (_open, details) => {
        details.cancel()
      },
    )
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
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: 'escape-key' }),
    )
    expect(document.body.querySelector('[role="menu"]')).not.toBeNull()
  })

  it('does not activate checkbox or submenu items when Space continues typeahead', async () => {
    const onCheckedChange = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <DropdownMenu defaultOpen preventScroll={false}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            { label: 'Show hidden', type: 'checkbox', checked: false, onCheckedChange },
            { label: 'Open options', children: [{ label: 'Nested action' }] },
          ]}
        />
      </DropdownMenu>
    ))

    const content = document.body.querySelector(
      '[data-slot="dropdown-menu-content"]',
    ) as HTMLElement
    fireEvent.keyDown(content, { key: 's' })
    fireEvent.keyDown(document.activeElement!, { key: ' ' })

    expect(onCheckedChange).not.toHaveBeenCalled()

    fireEvent.keyDown(document.activeElement!, { key: 'x' })
    fireEvent.keyDown(document.activeElement!, { key: 'o' })
    fireEvent.keyDown(document.activeElement!, { key: ' ' })

    expect(document.body.textContent).not.toContain('Nested action')
  })

  it('uses rendered label text for typeahead when label is a JSX element', async () => {
    render(() => (
      <DropdownMenu defaultOpen preventScroll={false}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: <span>Archive</span> }]} />
      </DropdownMenu>
    ))

    const content = document.body.querySelector(
      '[data-slot="dropdown-menu-content"]',
    ) as HTMLElement
    fireEvent.keyDown(content, { key: 'a' })

    expect(
      document.body.querySelector('[data-slot="dropdown-menu-item"][data-highlighted]')
        ?.textContent,
    ).toContain('Archive')
  })

  it.each(['touch'])('does not highlight items from %s pointer movement', async (pointerType) => {
    render(() => (
      <DropdownMenu defaultOpen preventScroll={false}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Archive' }]} />
      </DropdownMenu>
    ))

    const content = document.body.querySelector(
      '[data-slot="dropdown-menu-content"]',
    ) as HTMLElement
    const item = document.body.querySelector('[data-slot="dropdown-menu-item"]') as HTMLElement
    content.focus()
    fireEvent.pointerMove(item, { pointerType })

    expect(document.activeElement).toBe(content)
    expect(item.hasAttribute('data-highlighted')).toBe(false)
  })

  it('closes on Tab and moves focus in document order', async () => {
    const screen = render(() => (
      <>
        <button type="button" data-testid="before">
          Before
        </button>
        <DropdownMenu defaultOpen preventScroll={false}>
          <DropdownMenu.Trigger as="button" type="button">
            Actions
          </DropdownMenu.Trigger>
          <DropdownMenu.Content items={[{ label: 'Archive' }]} />
        </DropdownMenu>
        <button type="button" data-testid="after">
          After
        </button>
      </>
    ))

    const item = document.body.querySelector('[data-slot="dropdown-menu-item"]') as HTMLElement
    item.focus()
    fireEvent.keyDown(item, { key: 'Tab' })

    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByTestId('after'))
      expect(
        document.body.querySelector('[data-slot="dropdown-menu-content"][data-expanded]'),
      ).toBeNull()
    })
  })

  it('closes on Shift+Tab and restores the trigger', async () => {
    const screen = render(() => (
      <DropdownMenu defaultOpen preventScroll={false}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Archive' }]} />
      </DropdownMenu>
    ))

    const item = document.body.querySelector('[data-slot="dropdown-menu-item"]') as HTMLElement
    item.focus()
    fireEvent.keyDown(item, { key: 'Tab', shiftKey: true })

    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByText('Actions'))
      expect(
        document.body.querySelector('[data-slot="dropdown-menu-content"][data-expanded]'),
      ).toBeNull()
    })
  })

  it('follows a controlled radio group value and reports selections without updating it', async () => {
    const [value, setValue] = createSignal('compact')
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <DropdownMenu defaultOpen preventScroll={false}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              type: 'radio-group',
              value: value(),
              onValueChange,
              children: [
                { type: 'radio', value: 'compact', label: 'Compact' },
                { type: 'radio', value: 'comfortable', label: 'Comfortable' },
              ],
            },
          ]}
        />
      </DropdownMenu>
    ))

    const checkedStates = () =>
      Array.from(document.body.querySelectorAll('[role="menuitemradio"]')).map((item) =>
        item.getAttribute('aria-checked'),
      )

    expect(checkedStates()).toEqual(['true', 'false'])

    fireEvent.click(document.body.querySelectorAll('[role="menuitemradio"]')[1]!)

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('comfortable')
    expect(checkedStates()).toEqual(['true', 'false'])

    flush(() => setValue('comfortable'))

    await waitFor(() => expect(checkedStates()).toEqual(['false', 'true']))
  })

  it('keeps independent radio groups in one menu and stays open after selecting a radio item', async () => {
    const onLayoutChange = vi.fn<(...args: Array<any>) => void>()
    const onSortChange = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <DropdownMenu defaultOpen preventScroll={false}>
        <DropdownMenu.Trigger as="button" type="button">
          View
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              type: 'radio-group',
              defaultValue: 'grid',
              onValueChange: onLayoutChange,
              children: [
                { type: 'radio', value: 'grid', label: 'Grid' },
                { type: 'radio', value: 'list', label: 'List' },
              ],
            },
            {
              type: 'radio-group',
              defaultValue: 'name',
              onValueChange: onSortChange,
              children: [
                { type: 'radio', value: 'name', label: 'Name' },
                { type: 'radio', value: 'date', label: 'Date' },
              ],
            },
          ]}
        />
      </DropdownMenu>
    ))

    const radios = () =>
      Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitemradio"]'))
    const [grid, list, name, date] = radios()

    fireEvent.click(list!)

    expect(onLayoutChange).toHaveBeenCalledExactlyOnceWith('list')
    expect(onSortChange).not.toHaveBeenCalled()
    expect(radios().map((item) => item.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
      'true',
      'false',
    ])

    fireEvent.click(date!)

    expect(onSortChange).toHaveBeenCalledExactlyOnceWith('date')
    expect(grid!.getAttribute('aria-checked')).toBe('false')
    expect(name!.getAttribute('aria-checked')).toBe('false')
    expect(date!.getAttribute('aria-checked')).toBe('true')
    expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).not.toBeNull()
  })

  it('selects a radio group nested inside an array section', () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <DropdownMenu defaultOpen preventScroll={false}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            [{ label: 'Cut' }, { label: 'Copy' }],
            [
              {
                type: 'radio-group',
                defaultValue: 'grid',
                onValueChange,
                children: [
                  { type: 'radio', value: 'grid', label: 'Grid' },
                  { type: 'radio', value: 'list', label: 'List' },
                ],
              },
            ],
          ]}
        />
      </DropdownMenu>
    ))

    const radios = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitemradio"]'))
    expect(radios).toHaveLength(2)
    expect(radios[0]!.getAttribute('aria-checked')).toBe('true')
    expect(radios[1]!.getAttribute('aria-checked')).toBe('false')

    fireEvent.click(radios[1]!)

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('list')
    expect(radios[0]!.getAttribute('aria-checked')).toBe('false')
    expect(radios[1]!.getAttribute('aria-checked')).toBe('true')
  })

  it('selects a radio group nested inside a group item', () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <DropdownMenu defaultOpen preventScroll={false}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              type: 'group',
              label: 'Density',
              children: [
                { label: 'Reset' },
                {
                  type: 'radio-group',
                  defaultValue: 'compact',
                  onValueChange,
                  children: [
                    { type: 'radio', value: 'compact', label: 'Compact' },
                    { type: 'radio', value: 'comfortable', label: 'Comfortable' },
                  ],
                },
              ],
            },
          ]}
        />
      </DropdownMenu>
    ))

    expect(
      document.body.querySelector('[data-slot="dropdown-menu-group-label"]')?.textContent,
    ).toBe('Density')

    const radios = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitemradio"]'))
    expect(radios).toHaveLength(2)
    expect(radios[0]!.getAttribute('aria-checked')).toBe('true')

    fireEvent.click(radios[1]!)

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('comfortable')
    expect(radios[0]!.getAttribute('aria-checked')).toBe('false')
    expect(radios[1]!.getAttribute('aria-checked')).toBe('true')
  })

  it('links nested radio groups to distinct label elements', () => {
    render(() => (
      <DropdownMenu defaultOpen preventScroll={false}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            [
              {
                type: 'radio-group',
                label: 'Layout',
                defaultValue: 'grid',
                children: [
                  { type: 'radio', value: 'grid', label: 'Grid' },
                  { type: 'radio', value: 'list', label: 'List' },
                ],
              },
              {
                type: 'radio-group',
                label: 'Sort',
                defaultValue: 'name',
                children: [
                  { type: 'radio', value: 'name', label: 'Name' },
                  { type: 'radio', value: 'date', label: 'Date' },
                ],
              },
            ],
          ]}
        />
      </DropdownMenu>
    ))

    const groups = Array.from(
      document.body.querySelectorAll<HTMLElement>('[role="group"][aria-labelledby]'),
    )
    expect(groups).toHaveLength(2)

    const labelIds = groups.map((group) => group.getAttribute('aria-labelledby'))
    expect(labelIds[0]).not.toBe(labelIds[1])

    const labels = labelIds.map((id) => document.getElementById(id!))
    expect(labels.map((label) => label?.textContent)).toEqual(['Layout', 'Sort'])
  })

  it('links menu groups to their labels and gives interactive items stable ids', async () => {
    render(() => (
      <DropdownMenu defaultOpen preventScroll={false}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[
            {
              type: 'group',
              label: 'File actions',
              children: [{ label: 'Archive' }],
            },
          ]}
        />
      </DropdownMenu>
    ))

    const group = document.body.querySelector('[role="group"]') as HTMLElement
    const label = document.body.querySelector(
      '[data-slot="dropdown-menu-group-label"]',
    ) as HTMLElement
    const item = document.body.querySelector('[role="menuitem"]') as HTMLElement

    expect(label.id).not.toBe('')
    expect(group.getAttribute('aria-labelledby')).toBe(label.id)
    expect(label.getAttribute('aria-hidden')).toBe('true')
    expect(item.id).not.toBe('')
  })

  it('renders a group label supplied through a getter', () => {
    const group = {
      type: 'group' as const,
      get label() {
        return 'File actions'
      },
      children: [{ label: 'Archive' }],
    }

    render(() => (
      <DropdownMenu defaultOpen preventScroll={false}>
        <DropdownMenu.Trigger as="button" type="button">
          Actions
        </DropdownMenu.Trigger>
        <DropdownMenu.Content items={[group]} />
      </DropdownMenu>
    ))

    expect(
      document.body.querySelector('[data-slot="dropdown-menu-group-label"]')?.textContent,
    ).toBe('File actions')
  })

  it('cancels a pending submenu hover when the root closes', async () => {
    vi.useFakeTimers()

    try {
      render(() => (
        <DropdownMenu defaultOpen preventScroll={false}>
          <DropdownMenu.Trigger as="button" type="button">
            Actions
          </DropdownMenu.Trigger>
          <DropdownMenu.Content
            items={[{ label: 'More', children: [{ label: 'Nested action' }] }]}
          />
        </DropdownMenu>
      ))

      const content = document.body.querySelector(
        '[data-slot="dropdown-menu-content"]',
      ) as HTMLElement
      const submenuTrigger = document.body.querySelector('[aria-haspopup="menu"][role="menuitem"]')!
      fireEvent.pointerMove(submenuTrigger, { pointerType: 'mouse' })
      fireEvent.keyDown(content, { key: 'Escape' })
      await vi.advanceTimersByTimeAsync(100)

      expect(document.body.textContent).not.toContain('Nested action')
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not finish a pending submenu hover after its trigger becomes disabled', async () => {
    vi.useFakeTimers()
    const [disabled, setDisabled] = createSignal(false)

    try {
      render(() => (
        <DropdownMenu defaultOpen preventScroll={false}>
          <DropdownMenu.Trigger as="button" type="button">
            Actions
          </DropdownMenu.Trigger>
          <DropdownMenu.Content
            items={[
              {
                label: 'More',
                disabled: disabled(),
                children: [{ label: 'Nested action' }],
              },
            ]}
          />
        </DropdownMenu>
      ))

      const submenuTrigger = document.body.querySelector('[aria-haspopup="menu"][role="menuitem"]')!
      fireEvent.pointerMove(submenuTrigger, { pointerType: 'mouse' })
      flush(() => setDisabled(true))
      await vi.advanceTimersByTimeAsync(100)

      expect(document.body.textContent).not.toContain('Nested action')
    } finally {
      vi.useRealTimers()
    }
  })

  it('stays expanded after reopening and scrolling the window', async () => {
    const [open, setOpen] = createSignal(true)
    const screen = render(() => (
      <DropdownMenu open={open()} preventScroll={false}>
        <DropdownMenu.Trigger>Open</DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Item' }]} />
      </DropdownMenu>
    ))
    try {
      const menu = document.body.querySelector('[role="menu"]')!
      await waitFor(() => expect(menu.hasAttribute('data-expanded')).toBe(true))
      flush(() => setOpen(false))
      flush(() => setOpen(true))
      fireEvent.scroll(window)
      await waitFor(() => expect(menu.hasAttribute('data-expanded')).toBe(true))
    } finally {
      screen.unmount()
    }
  })

  it('toggles open and closed on repeated trigger clicks', () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <DropdownMenu onOpenChange={onOpenChange}>
        <DropdownMenu.Trigger>Open</DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Item' }]} />
      </DropdownMenu>
    ))
    const trigger = screen.getByRole('button', { name: 'Open' })
    fireEvent.click(trigger)
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything())

    fireEvent.click(trigger)
    expect(onOpenChange).toHaveBeenCalledTimes(2)
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
  })

  it('gives submenus the root flip, slide, and overflow padding', async () => {
    const original = UiMenu.Positioner
    const seen: Array<Record<string, unknown>> = []
    const spy = vi.spyOn(UiMenu, 'Positioner').mockImplementation(((
      positionerProps: Record<string, unknown>,
    ) => {
      seen.push(positionerProps)
      return (original as (p: unknown) => unknown)(positionerProps)
    }) as unknown as typeof UiMenu.Positioner)
    try {
      render(() => (
        <DropdownMenu defaultOpen flip={false} slide={false} overflowPadding={18}>
          <DropdownMenu.Trigger>Actions</DropdownMenu.Trigger>
          <DropdownMenu.Content items={[{ label: 'More', children: [{ label: 'Nested' }] }]} />
        </DropdownMenu>
      ))
      await waitFor(() =>
        expect(
          document.body.querySelector('[data-slot="dropdown-menu-positioner"]'),
        ).not.toBeNull(),
      )
      fireEvent.click(document.body.querySelector('[data-slot="dropdown-menu-item"]')!)
      await waitFor(() => expect(document.body.textContent).toContain('Nested'))
      const submenu = seen.find(
        (item) => item['data-slot'] === 'dropdown-menu-positioner' && item.alignOffset === -4,
      )
      expect(submenu).toBeDefined()
      expect(submenu!.collisionPadding).toBe(18)
      expect(submenu!.collisionAvoidance).toEqual({ side: 'none', align: 'none' })
    } finally {
      spy.mockRestore()
    }
  })

  it('forwards flip fallback placements with alignment and respects flip=false', async () => {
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
        return this.getAttribute('data-slot') === 'dropdown-menu-positioner' ? 100 : 0
      },
    })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get() {
        return this.getAttribute('data-slot') === 'dropdown-menu-positioner' ? 80 : 0
      },
    })
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (this.getAttribute('data-slot') === 'dropdown-menu-trigger') {
          return new DOMRect(120, 170, 80, 24)
        }
        if (this.getAttribute('data-slot') === 'dropdown-menu-positioner') {
          return new DOMRect(0, 0, 100, 80)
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
      const view = render(() => (
        <DropdownMenu open placement="bottom" flip={flipProp()}>
          <DropdownMenu.Trigger>Actions</DropdownMenu.Trigger>
          <DropdownMenu.Content items={[{ label: 'Edit' }]} />
        </DropdownMenu>
      ))

      await waitFor(() => {
        const content = document.body.querySelector('[data-slot="dropdown-menu-content"]')
        expect(content?.getAttribute('data-side')).toBe('top')
        expect(content?.getAttribute('data-align')).toBe('end')
      })

      flush(() => setFlipProp(false))
      await waitFor(() => {
        const content = document.body.querySelector('[data-slot="dropdown-menu-content"]')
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

  it.each([true, false])(
    'lets outside presses reach the page without a backdrop when preventScroll is %s',
    async (preventScroll) => {
      const onOutsideClick = vi.fn<() => void>()
      const onOpenChange = vi.fn<(open: boolean) => void>()
      const screen = render(() => (
        <>
          <button type="button" onClick={onOutsideClick}>
            Outside
          </button>
          <DropdownMenu defaultOpen preventScroll={preventScroll} onOpenChange={onOpenChange}>
            <DropdownMenu.Trigger as="button" type="button">
              Actions
            </DropdownMenu.Trigger>
            <DropdownMenu.Content items={[{ label: 'Archive' }]} />
          </DropdownMenu>
        </>
      ))
      try {
        await waitFor(() => {
          expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).not.toBeNull()
        })
        expect(document.body.querySelector('[data-base-ui-inert]')).toBeNull()
        expect(document.body.style.overflow).toBe(preventScroll ? 'hidden' : '')

        const outside = screen.getByRole('button', { name: 'Outside' })
        fireEvent.pointerDown(outside, { pointerType: 'mouse' })
        fireEvent.click(outside)
        expect(onOutsideClick).toHaveBeenCalledTimes(1)
        expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false, expect.anything())
        await finishMenuExitMotion()
        expect(document.body.querySelector('[data-slot="dropdown-menu-content"]')).toBeNull()
        expect(document.body.style.overflow).toBe('')
      } finally {
        screen.unmount()
      }
    },
  )

  it('follows preventScroll live through brace-ui while the menu is open', async () => {
    const [open, setOpen] = createSignal(true)
    const [preventScroll, setPreventScroll] = createSignal(true)
    const screen = render(() => (
      <DropdownMenu open={open()} preventScroll={preventScroll()}>
        <DropdownMenu.Trigger>Open</DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'Item' }]} />
      </DropdownMenu>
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
})
