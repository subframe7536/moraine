import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import type { JSX } from '@solidjs/web'
import { Show, createComponent, createSignal, flush, onCleanup } from 'solid-js'
import { afterEach, beforeEach, describe, expect, vi, it } from 'vitest'

import { finishExitMotion } from '../../test-util/overlay-test'

import { Sidebar } from './sidebar'
const originalMatchMedia = window.matchMedia

it.each(['Header', 'Content', 'Footer', 'Inset', 'Group', 'Menu'] as const)(
  'preserves %s child ownership and reactive updates',
  (part) => {
    const [value, setValue] = createSignal('Before')
    let mounts = 0
    let cleanups = 0
    const Child = () => {
      mounts += 1
      onCleanup(() => {
        cleanups += 1
      })
      return <span data-testid="persistent-child">{value()}</span>
    }
    const screen = render(() => (
      <Sidebar mobile={false}>
        {createComponent(Sidebar[part], {
          get children() {
            return <Child />
          },
        })}
      </Sidebar>
    ))
    const child = screen.getByTestId('persistent-child')
    flush(() => setValue('After'))
    expect(screen.getByTestId('persistent-child')).toBe(child)
    expect(child.textContent).toBe('After')
    expect([mounts, cleanups]).toEqual([1, 0])
    screen.unmount()
    expect(cleanups).toBe(1)
  },
)

function createMatchMediaMock(matches = false) {
  return vi.fn<(query: string) => MediaQueryList>().mockImplementation(() => ({
    matches,
    media: '',
    onchange: null,
    addEventListener: vi.fn<(...args: Array<any>) => void>(),
    removeEventListener: vi.fn<(...args: Array<any>) => void>(),
    dispatchEvent: vi.fn<(event: Event) => boolean>().mockReturnValue(true),
    addListener: vi.fn<(...args: Array<any>) => void>(),
    removeListener: vi.fn<(...args: Array<any>) => void>(),
  }))
}

function FrameContent() {
  return (
    <>
      <Sidebar.Panel>
        <Sidebar.Header>Header</Sidebar.Header>
        <Sidebar.Content>Navigation</Sidebar.Content>
        <Sidebar.Footer>Footer</Sidebar.Footer>
      </Sidebar.Panel>
      <Sidebar.Inset>
        <Sidebar.Trigger>Toggle</Sidebar.Trigger>
      </Sidebar.Inset>
    </>
  )
}

beforeEach(() => {
  window.matchMedia = createMatchMediaMock(false)
})

afterEach(() => {
  window.matchMedia = originalMatchMedia
})

describe('sidebar', () => {
  it('keeps one sidebar identity and preserves child state across mobile changes', async () => {
    const [mobile, setMobile] = createSignal(false)
    const ref = vi.fn<(...args: Array<any>) => void>()
    let mounts = 0
    let cleanups = 0
    const Child = () => {
      mounts += 1
      onCleanup(() => {
        cleanups += 1
      })
      return <span data-testid="sidebar-child">Navigation</span>
    }
    const screen = render(() => (
      <Sidebar mobile={mobile()}>
        <Sidebar.Panel id="unique-sidebar" ref={ref}>
          <Child />
        </Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))
    const child = screen.getByTestId('sidebar-child')
    const assertUnique = () => {
      expect(document.querySelectorAll('#unique-sidebar')).toHaveLength(1)
      expect(document.querySelectorAll('[data-slot="sidebar-panel"]')).toHaveLength(1)
    }
    assertUnique()
    flush(() => setMobile(true))
    await waitFor(() =>
      expect(
        screen.container
          .querySelector('[data-slot="sidebar-trigger"]')
          ?.getAttribute('aria-expanded'),
      ).toBe('false'),
    )
    fireEvent.click(screen.container.querySelector('[data-slot="sidebar-trigger"]')!)
    await waitFor(assertUnique)
    expect(document.querySelector('[data-testid="sidebar-child"]')).toBe(child)
    flush(() => setMobile(false))
    await finishExitMotion()
    await waitFor(assertUnique)
    expect(document.querySelector('[data-testid="sidebar-child"]')).toBe(child)
    expect([mounts, cleanups]).toEqual([1, 0])
    expect(ref.mock.calls.every(([element]) => element?.id === 'unique-sidebar')).toBe(true)
  })

  it('shows header, navigation, and footer inside the desktop panel', () => {
    const screen = render(() => (
      <Sidebar mobile={false}>
        <FrameContent />
      </Sidebar>
    ))

    expect(screen.getByText('Header')).toBeTruthy()
    expect(screen.getByText('Navigation')).toBeTruthy()
    expect(screen.getByText('Footer')).toBeTruthy()
    expect(screen.container.querySelector('[data-slot="sidebar"]')).not.toBeNull()
    expect(
      screen.container.querySelector('[data-slot="sidebar-panel"]')?.getAttribute('data-expanded'),
    ).toBe('')
    expect(screen.getByRole('main').contains(screen.getByRole('button', { name: 'Toggle' }))).toBe(
      true,
    )
    for (const element of screen.container.querySelectorAll<HTMLElement>('[data-slot]')) {
      expect(element.style.getPropertyValue('--sidebar-width')).toBe('')
    }
    for (const element of screen.container.querySelectorAll<HTMLElement>(
      '[data-slot]:not([data-slot="sidebar"])',
    )) {
      expect(element.style.getPropertyValue('--mo-sidebar-width')).toBe('')
    }
  })

  it('preserves the main subtree when switching between desktop and mobile', () => {
    const [mobile, setMobile] = createSignal(false)
    let input: HTMLInputElement | undefined
    const screen = render(() => (
      <Sidebar mobile={mobile()}>
        <Sidebar.Panel>Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <input ref={(element) => (input = element)} aria-label="Persistent input" />
        </Sidebar.Inset>
      </Sidebar>
    ))
    const initialInput = screen.getByLabelText('Persistent input')

    flush(() => setMobile(true))
    expect(screen.getByLabelText('Persistent input')).toBe(initialInput)
    flush(() => setMobile(false))
    expect(screen.getByLabelText('Persistent input')).toBe(initialInput)
    expect(input).toBe(initialInput)
  })

  it.each([
    ['falls back to the localized default', {}, 'Sidebar navigation'],
    ['uses the Panel aria-label', { 'aria-label': 'Project navigation' }, 'Project navigation'],
    [
      'prefers the Panel aria-label over title',
      { 'aria-label': 'Workspace navigation', title: 'Billing navigation' },
      'Workspace navigation',
    ],
    [
      'uses the Panel title when no aria-label is set',
      { title: 'Billing navigation' },
      'Billing navigation',
    ],
  ] as const)(
    'names the mobile drawer by the panel label when it %s',
    async (_case, props, name) => {
      const screen = render(() => (
        <Sidebar mobile>
          <Sidebar.Panel {...props}>Navigation</Sidebar.Panel>
          <Sidebar.Inset>
            <Sidebar.Trigger>Toggle</Sidebar.Trigger>
          </Sidebar.Inset>
        </Sidebar>
      ))

      expect(document.body.querySelector('[role="dialog"]')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
      await waitFor(() =>
        expect(document.body.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe(
          name,
        ),
      )
    },
  )

  it('switches to drawer mode from the media query when mobile is omitted', async () => {
    window.matchMedia = createMatchMediaMock(true)
    const screen = render(() => (
      <Sidebar>
        <FrameContent />
      </Sidebar>
    ))

    await waitFor(() =>
      expect(screen.container.querySelector('[data-slot="sidebar-panel"]')).toBeNull(),
    )
    expect(document.body.querySelectorAll('[data-slot="sidebar-panel"]')).toHaveLength(0)
    fireEvent.click(screen.getByText('Toggle'))
    await waitFor(() =>
      expect(document.body.querySelectorAll('[data-slot="sidebar-panel"]')).toHaveLength(1),
    )
  })

  it('uses the breakpoint prop in the media query', async () => {
    const matchMedia = createMatchMediaMock(false)
    window.matchMedia = matchMedia
    render(() => (
      <Sidebar breakpoint={1024}>
        <FrameContent />
      </Sidebar>
    ))

    await waitFor(() => expect(matchMedia).toHaveBeenCalledWith('(max-width: 1024px)'))
  })

  it('ignores matchMedia updates when mobile is controlled', async () => {
    window.matchMedia = createMatchMediaMock(true)
    const screen = render(() => (
      <Sidebar mobile={false}>
        <FrameContent />
      </Sidebar>
    ))

    expect(screen.container.querySelector('[data-slot="sidebar-panel"]')).not.toBeNull()
    expect(screen.getByText('Navigation')).toBeTruthy()
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it('closes the drawer when the sidebar returns to desktop', async () => {
    const [mobile, setMobile] = createSignal(false)
    const screen = render(() => (
      <Sidebar mobile={mobile()}>
        <Sidebar.Panel aria-label="Account navigation">Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    flush(() => setMobile(true))
    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
    await waitFor(() =>
      expect(document.body.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe(
        'Account navigation',
      ),
    )

    flush(() => setMobile(false))
    await finishExitMotion()
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).toBeNull())
  })

  it('hides and inerts the desktop panel while collapsed', () => {
    const screen = render(() => (
      <Sidebar mobile={false}>
        <FrameContent />
      </Sidebar>
    ))
    const sidebar = screen.container.querySelector('[data-slot="sidebar-panel"]') as HTMLElement

    expect(sidebar.getAttribute('data-expanded')).toBe('')
    fireEvent.click(screen.getByText('Toggle'))
    expect(sidebar.getAttribute('data-closed')).toBe('')
    expect(sidebar.hasAttribute('data-expanded')).toBe(false)
    expect(sidebar.getAttribute('aria-hidden')).toBe('true')
    expect((sidebar as HTMLElement & { inert: boolean }).inert).toBe(true)
  })

  it('applies the width prop as the panel width variable', () => {
    const screen = render(() => (
      <Sidebar mobile={false} width={288}>
        <FrameContent />
      </Sidebar>
    ))
    expect(
      screen.container
        .querySelector<HTMLElement>('[data-slot="sidebar"]')
        ?.style.getPropertyValue('--mo-sidebar-width'),
    ).toBe('288px')
  })

  it('offsets the collapsed floating panel by its outer gap', () => {
    const screen = render(() => (
      <Sidebar mobile={false} variant="floating">
        <FrameContent />
      </Sidebar>
    ))
    expect(
      screen.container
        .querySelector<HTMLElement>('[data-slot="sidebar"]')
        ?.style.getPropertyValue('--mo-sidebar-offset'),
    ).toBe('calc(-1 * var(--mo-sidebar-width) - 0.5rem)')
  })

  it('forwards region attributes, classes, styles, refs, and events', () => {
    const onScroll = vi.fn<(...args: Array<any>) => void>()
    let mainRef: HTMLElement | undefined
    const screen = render(() => (
      <Sidebar mobile={false}>
        <Sidebar.Panel data-testid="sidebar" class="custom-sidebar w-48" />
        <Sidebar.Inset
          ref={(element) => (mainRef = element)}
          data-testid="main"
          class="custom-main"
          style={{ color: 'red' }}
          onScroll={onScroll}
        />
      </Sidebar>
    ))

    fireEvent.scroll(screen.getByTestId('main'))
    expect(screen.getByTestId('sidebar').classList.contains('custom-sidebar')).toBe(true)
    expect(screen.getByTestId('sidebar').getAttribute('data-slot')).toBe('sidebar-panel')
    expect(screen.getByTestId('main').classList.contains('custom-main')).toBe(true)
    expect(screen.getByTestId('main').style.color).toBe('red')
    expect(mainRef).toBe(screen.getByTestId('main'))
    expect(onScroll).toHaveBeenCalledOnce()
  })
})

describe('sidebar.Trigger', () => {
  it('is a button that reports its expanded state', () => {
    const screen = render(() => (
      <Sidebar mobile={false}>
        <Sidebar.Panel>Sidebar</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    const trigger = screen.getByRole('button', { name: 'Toggle' })
    expect(trigger.tagName).toBe('BUTTON')
    expect(trigger.getAttribute('type')).toBe('button')
    expect(trigger.getAttribute('data-slot')).toBe('sidebar-trigger')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(trigger.getAttribute('data-open')).toBe('')
    expect(trigger.hasAttribute('data-closed')).toBe(false)
    expect(trigger.getAttribute('aria-controls')).toBeTruthy()
  })

  it('reflects initial closed state when mobile', () => {
    const screen = render(() => (
      <Sidebar mobile>
        <Sidebar.Panel>Sidebar</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    const trigger = screen.getByRole('button', { name: 'Toggle' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(trigger.getAttribute('data-closed')).toBe('')
    expect(trigger.hasAttribute('data-open')).toBe(false)
  })

  it('toggles desktop visibility, aria-expanded, and state attributes on click', () => {
    const screen = render(() => (
      <Sidebar mobile={false}>
        <Sidebar.Panel>Sidebar</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    const trigger = screen.getByRole('button', { name: 'Toggle' })
    const sidebar = screen.container.querySelector('[data-slot="sidebar-panel"]') as HTMLDivElement

    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(sidebar.hasAttribute('data-closed')).toBe(false)

    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(trigger.getAttribute('data-closed')).toBe('')
    expect(trigger.hasAttribute('data-open')).toBe(false)
    expect(sidebar.getAttribute('data-closed')).toBe('')

    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(trigger.getAttribute('data-open')).toBe('')
    expect(trigger.hasAttribute('data-closed')).toBe(false)
    expect(sidebar.hasAttribute('data-closed')).toBe(false)
  })

  it('opens mobile drawer on trigger click', async () => {
    const screen = render(() => (
      <Sidebar mobile>
        <Sidebar.Panel>Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    const trigger = screen.getByRole('button', { name: 'Toggle' })
    expect(document.body.querySelector('[data-slot="drawer-content"]')).toBeNull()

    fireEvent.click(trigger)
    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="drawer-content"]')).not.toBeNull()
      expect(trigger.getAttribute('aria-expanded')).toBe('true')
    })
  })

  it.each([
    ['prevents default', true, 'true'],
    ['leaves the default in place', false, 'false'],
  ] as const)(
    'runs the consumer onClick, then toggles unless it %s',
    (_case, preventDefault, expanded) => {
      const onClick = vi.fn<(event: MouseEvent) => any>((event) => {
        if (preventDefault) {
          event.preventDefault()
        }
      })
      const screen = render(() => (
        <Sidebar mobile={false}>
          <Sidebar.Panel>Sidebar</Sidebar.Panel>
          <Sidebar.Inset>
            <Sidebar.Trigger onClick={onClick}>Toggle</Sidebar.Trigger>
          </Sidebar.Inset>
        </Sidebar>
      ))

      const trigger = screen.getByRole('button', { name: 'Toggle' })
      fireEvent.click(trigger)

      expect(onClick).toHaveBeenCalledOnce()
      expect(trigger.getAttribute('aria-expanded')).toBe(expanded)
    },
  )

  it('does not toggle when disabled and exposes data-disabled', () => {
    const screen = render(() => (
      <Sidebar mobile={false}>
        <Sidebar.Panel>Sidebar</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger disabled>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    const trigger = screen.getByRole('button', { name: 'Toggle' })
    expect(trigger.hasAttribute('disabled')).toBe(true)
    expect(trigger.getAttribute('data-disabled')).toBe('')

    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
  })

  it('toggles a non-button trigger with Enter and Space', () => {
    const screen = render(() => (
      <Sidebar mobile={false}>
        <Sidebar.Panel>Sidebar</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger as="div">Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    const trigger = screen.getByRole('button', { name: 'Toggle' })
    expect(trigger.tagName).toBe('DIV')
    expect(trigger.getAttribute('tabindex')).toBe('0')
    expect(trigger.getAttribute('role')).toBe('button')

    fireEvent.keyDown(trigger, { key: 'Enter' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    fireEvent.keyDown(trigger, { key: ' ' })
    fireEvent.keyUp(trigger, { key: ' ' })
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
  })

  it('ignores Enter on a disabled non-button trigger', () => {
    const screen = render(() => (
      <Sidebar mobile={false}>
        <Sidebar.Panel>Sidebar</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger as="div" disabled>
            Toggle
          </Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    const trigger = screen.getByText('Toggle')
    expect(trigger.getAttribute('aria-disabled')).toBe('true')
    expect(trigger.getAttribute('data-disabled')).toBe('')
    expect(trigger.getAttribute('tabindex')).toBe('-1')

    fireEvent.keyDown(trigger, { key: 'Enter' })
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
  })
})

describe('sidebar.GroupLabel', () => {
  it('renders the group label as a div inside its group by default', () => {
    const screen = render(() => (
      <Sidebar>
        <Sidebar.Group>
          <Sidebar.GroupLabel>Section Title</Sidebar.GroupLabel>
        </Sidebar.Group>
      </Sidebar>
    ))
    const menu = screen.container.querySelector('[data-slot="sidebar-group"]')
    expect(menu).not.toBeNull()
    const label = screen.container.querySelector('[data-slot="sidebar-group-label"]')
    expect(label).not.toBeNull()
    expect(label?.tagName).toBe('DIV')
    expect(label?.textContent).toBe('Section Title')
  })

  it('groupLabel as="h2" renders h2', () => {
    const screen = render(() => (
      <Sidebar>
        <Sidebar.Group>
          <Sidebar.GroupLabel as="h2">Section Heading</Sidebar.GroupLabel>
        </Sidebar.Group>
      </Sidebar>
    ))
    const heading = screen.getByRole('heading', { level: 2, name: 'Section Heading' })
    expect(heading.tagName).toBe('H2')
    expect(heading.getAttribute('data-slot')).toBe('sidebar-group-label')
  })
})

describe('sidebar.Group', () => {
  it('renders group container without list role', () => {
    const screen = render(() => (
      <Sidebar>
        <Sidebar.Group>
          <span>Content</span>
        </Sidebar.Group>
      </Sidebar>
    ))
    const menu = screen.container.querySelector('[data-slot="sidebar-group"]')
    expect(menu).not.toBeNull()
    expect(menu?.tagName).toBe('DIV')
    expect(menu?.getAttribute('role')).toBeNull()
  })

  it('group as="nav" renders nav element', () => {
    const screen = render(() => (
      <Sidebar>
        <Sidebar.Group as="nav">
          <span>Content</span>
        </Sidebar.Group>
      </Sidebar>
    ))
    const menu = screen.container.querySelector('[data-slot="sidebar-group"]')
    expect(menu?.tagName).toBe('NAV')
  })

  it('renders polymorphic regions and submenu content', () => {
    const screen = render(() => (
      <Sidebar>
        <Sidebar.Panel>
          <Sidebar.Header as="header" data-testid="header">
            Header
          </Sidebar.Header>
          <Sidebar.Content as="section" data-testid="body">
            Body
          </Sidebar.Content>
          <Sidebar.Footer as="footer" data-testid="footer">
            Footer
          </Sidebar.Footer>
          <Sidebar.MenuSub defaultOpen>
            <Sidebar.MenuSubTrigger>Sub</Sidebar.MenuSubTrigger>
            <Sidebar.MenuSubContent as="ol" data-testid="submenu-content">
              <li>Item</li>
            </Sidebar.MenuSubContent>
          </Sidebar.MenuSub>
        </Sidebar.Panel>
      </Sidebar>
    ))
    expect(screen.getByTestId('header').tagName).toBe('HEADER')
    expect(screen.getByTestId('body').tagName).toBe('SECTION')
    expect(screen.getByTestId('footer').tagName).toBe('FOOTER')
    expect(screen.getByTestId('submenu-content').tagName).toBe('OL')
  })
})

describe('sidebar.Menu', () => {
  it('renders a list of menu items inside a group', () => {
    const screen = render(() => (
      <Sidebar>
        <Sidebar.Group>
          <Sidebar.GroupLabel>Platform</Sidebar.GroupLabel>
          <Sidebar.Menu>
            <Sidebar.MenuItem>
              <Sidebar.MenuButton href="/home">Home</Sidebar.MenuButton>
            </Sidebar.MenuItem>
            <Sidebar.MenuItem>
              <Sidebar.MenuButton href="/inbox">Inbox</Sidebar.MenuButton>
            </Sidebar.MenuItem>
          </Sidebar.Menu>
        </Sidebar.Group>
      </Sidebar>
    ))
    const menu = screen.getByRole('list')
    expect(menu.tagName).toBe('UL')
    expect(menu.getAttribute('data-slot')).toBe('sidebar-menu')
    expect(menu.parentElement?.getAttribute('data-slot')).toBe('sidebar-group')
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]?.getAttribute('data-slot')).toBe('sidebar-menu-item')
    expect(items[0]?.querySelector('[data-slot="sidebar-menu-button"]')?.textContent).toBe('Home')
  })

  it('forwards as, attributes, classes, and styles', () => {
    const screen = render(() => (
      <Sidebar classes={{ menu: 'theme-menu' }}>
        <Sidebar.Menu
          as="ol"
          aria-label="Projects"
          class="custom-menu"
          style={{ color: 'red' }}
          data-testid="menu"
        />
      </Sidebar>
    ))
    const menu = screen.getByTestId('menu')
    expect(menu.tagName).toBe('OL')
    expect(menu.getAttribute('aria-label')).toBe('Projects')
    expect(menu.getAttribute('data-slot')).toBe('sidebar-menu')
    expect(menu.classList.contains('theme-menu')).toBe(true)
    expect(menu.classList.contains('custom-menu')).toBe(true)
    expect(menu.style.color).toBe('red')
  })
})

describe('sidebar.MenuButton', () => {
  it('renders a link when href is set', () => {
    const screen = render(() => (
      <Sidebar>
        <Sidebar.MenuButton href="/docs">Overview</Sidebar.MenuButton>
      </Sidebar>
    ))
    const link = screen.getByRole('link', { name: 'Overview' })
    expect(link.tagName).toBe('A')
    expect(link.getAttribute('href')).toBe('/docs')
    expect(link.getAttribute('data-slot')).toBe('sidebar-menu-button')
  })

  it('renders the as element instead of a link when both as and href are set', () => {
    const screen = render(() => (
      <Sidebar>
        <Sidebar.MenuButton as="button" href="/docs">
          Overview
        </Sidebar.MenuButton>
      </Sidebar>
    ))
    const button = screen.getByRole('button', { name: 'Overview' })
    expect(button.tagName).toBe('BUTTON')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('renders a button that fires onClick and ignores clicks when disabled', () => {
    const handleClick = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Sidebar>
        <Sidebar.MenuButton onClick={handleClick}>Action</Sidebar.MenuButton>
        <Sidebar.MenuButton disabled onClick={handleClick}>
          Disabled Action
        </Sidebar.MenuButton>
      </Sidebar>
    ))
    const button = screen.getByRole('button', { name: 'Action' })
    expect(button.tagName).toBe('BUTTON')
    expect(button.getAttribute('type')).toBe('button')

    fireEvent.click(button)
    expect(handleClick).toHaveBeenCalledTimes(1)

    const disabledBtn = screen.getByRole('button', { name: 'Disabled Action' })
    expect((disabledBtn as HTMLButtonElement).disabled).toBe(true)
    expect(disabledBtn.getAttribute('data-disabled')).toBe('')

    fireEvent.click(disabledBtn)
    expect(handleClick).toHaveBeenCalledTimes(1)
  })

  it('keeps a disabled link as an inert anchor without href', () => {
    const handleClick = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Sidebar>
        <Sidebar.MenuButton href="/docs" disabled onClick={handleClick}>
          Disabled Link
        </Sidebar.MenuButton>
      </Sidebar>
    ))
    const anchor = screen.getByText('Disabled Link').closest('a')!
    expect(anchor).not.toBeNull()
    expect(anchor.tagName).toBe('A')
    expect(anchor.getAttribute('href')).toBeNull()
    expect(anchor.getAttribute('aria-disabled')).toBe('true')
    expect(anchor.getAttribute('data-disabled')).toBe('')

    const event = new MouseEvent('click', { bubbles: true, cancelable: true })
    const defaultPrevented = !anchor.dispatchEvent(event)
    expect(defaultPrevented).toBe(true)
    expect(handleClick).not.toHaveBeenCalled()
  })

  it('marks active links and buttons with data-active, and only links with aria-current="page"', () => {
    const screen = render(() => (
      <Sidebar>
        <Sidebar.MenuButton href="/docs" active>
          Link
        </Sidebar.MenuButton>
        <Sidebar.MenuButton active>Button</Sidebar.MenuButton>
      </Sidebar>
    ))
    const link = screen.getByRole('link', { name: 'Link' })
    const button = screen.getByRole('button', { name: 'Button' })
    expect(link.getAttribute('data-active')).toBe('')
    expect(button.getAttribute('data-active')).toBe('')
    expect(link.getAttribute('aria-current')).toBe('page')
    expect(button.getAttribute('aria-current')).toBeNull()
    expect(button.getAttribute('aria-pressed')).toBeNull()
  })

  it('menuItem with leading and trailing renders icons with respective data slots', () => {
    const screen = render(() => (
      <Sidebar>
        <Sidebar.MenuButton leading="i-lucide:house" trailing="i-lucide:chevron-right">
          Home
        </Sidebar.MenuButton>
      </Sidebar>
    ))
    const leading = screen.container.querySelector('[data-slot="sidebar-menu-button-leading"]')
    const trailing = screen.container.querySelector('[data-slot="sidebar-menu-button-trailing"]')
    const label = screen.container.querySelector('[data-slot="sidebar-menu-button-label"]')
    expect(leading).not.toBeNull()
    expect(trailing).not.toBeNull()
    expect(label).not.toBeNull()
    expect(label?.textContent).toBe('Home')
  })

  it('marks menu buttons with data-mobile on mobile', () => {
    const screen = render(() => (
      <Sidebar mobile={true}>
        <Sidebar.MenuButton>Mobile Item</Sidebar.MenuButton>
      </Sidebar>
    ))
    const button = screen.getByRole('button', { name: 'Mobile Item' })
    expect(button.getAttribute('data-mobile')).toBe('')
  })

  it('keeps the menu action beside the item button, so each click reaches only its own target', () => {
    const handleItemClick = vi.fn<(...args: Array<any>) => void>()
    const handleActionClick = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <Sidebar>
        <Sidebar.MenuItem class="group/menu-item">
          <Sidebar.MenuButton onClick={handleItemClick}>Project</Sidebar.MenuButton>
          <Sidebar.MenuAction>
            <button type="button" onClick={handleActionClick} aria-label="More options">
              More
            </button>
          </Sidebar.MenuAction>
        </Sidebar.MenuItem>
      </Sidebar>
    ))

    const item = screen.container.querySelector('[data-slot="sidebar-menu-item"]')!
    expect(item.tagName).toBe('LI')
    expect(item.classList.contains('group/menu-item')).toBe(true)

    const button = screen.getByRole('button', { name: 'Project' })
    expect(button.getAttribute('data-slot')).toBe('sidebar-menu-button')
    expect(button.parentElement).toBe(item)

    const action = screen.container.querySelector('[data-slot="sidebar-menu-action"]')!
    expect(action.parentElement).toBe(item)

    const actionButton = screen.getByRole('button', { name: 'More options' })
    expect(button.contains(actionButton)).toBe(false)

    fireEvent.click(actionButton)
    expect(handleActionClick).toHaveBeenCalledTimes(1)
    expect(handleItemClick).not.toHaveBeenCalled()

    fireEvent.click(button)
    expect(handleItemClick).toHaveBeenCalledTimes(1)
  })
})

describe('sidebar.MenuSub', () => {
  it('menuSub hides its items until the trigger opens them', async () => {
    const screen = render(() => (
      <Sidebar>
        <Sidebar.MenuItem>
          <Sidebar.MenuSub>
            <Sidebar.MenuSubTrigger>Submenu</Sidebar.MenuSubTrigger>
            <Sidebar.MenuSubContent>
              <Sidebar.MenuItem>
                <Sidebar.MenuButton>Sub Item</Sidebar.MenuButton>
              </Sidebar.MenuItem>
            </Sidebar.MenuSubContent>
          </Sidebar.MenuSub>
        </Sidebar.MenuItem>
      </Sidebar>
    ))
    const trigger = screen.getByRole('button', { name: 'Submenu' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('button', { name: 'Sub Item' })).toBeNull()

    fireEvent.click(trigger)
    await waitFor(() => {
      expect(trigger.getAttribute('aria-expanded')).toBe('true')
    })
    expect(screen.getByRole('button', { name: 'Sub Item' })).not.toBeNull()
  })

  it('menuSub with disabled marks the trigger disabled and prevents toggling', () => {
    const screen = render(() => (
      <Sidebar>
        <Sidebar.MenuItem>
          <Sidebar.MenuSub disabled>
            <Sidebar.MenuSubTrigger>Submenu</Sidebar.MenuSubTrigger>
            <Sidebar.MenuSubContent>
              <Sidebar.MenuItem>
                <Sidebar.MenuButton>Sub Item</Sidebar.MenuButton>
              </Sidebar.MenuItem>
            </Sidebar.MenuSubContent>
          </Sidebar.MenuSub>
        </Sidebar.MenuItem>
      </Sidebar>
    ))
    const trigger = screen.getByRole('button', { name: 'Submenu' })
    expect((trigger as HTMLButtonElement).disabled).toBe(true)
    expect(trigger.getAttribute('data-disabled')).toBe('')

    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('nests submenu items in a list under a trigger that toggles them', async () => {
    const onClick = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Sidebar>
        <Sidebar.Menu>
          <Sidebar.MenuItem data-testid="parent-item">
            <Sidebar.MenuSub defaultOpen>
              <Sidebar.MenuSubTrigger leading="i-lucide:folder" onClick={onClick}>
                Projects
              </Sidebar.MenuSubTrigger>
              <Sidebar.MenuSubContent>
                <Sidebar.MenuItem>
                  <Sidebar.MenuButton href="/alpha">Alpha</Sidebar.MenuButton>
                </Sidebar.MenuItem>
              </Sidebar.MenuSubContent>
            </Sidebar.MenuSub>
          </Sidebar.MenuItem>
        </Sidebar.Menu>
      </Sidebar>
    ))
    const parent = screen.getByTestId('parent-item')
    const sub = parent.querySelector('[data-slot="sidebar-menu-sub"]')
    expect(sub?.parentElement).toBe(parent)

    const trigger = screen.getByRole('button', { name: 'Projects' })
    expect(trigger.getAttribute('data-slot')).toBe('sidebar-menu-sub-trigger')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(trigger.querySelector('[data-slot="sidebar-menu-button-leading"]')).not.toBeNull()
    expect(trigger.querySelector('[data-slot="sidebar-menu-button-trailing"]')).not.toBeNull()

    const content = screen.container.querySelector('[data-slot="sidebar-menu-sub-content"]')
    expect(content?.tagName).toBe('UL')
    expect(content?.querySelector('li [data-slot="sidebar-menu-button"]')?.textContent).toBe(
      'Alpha',
    )

    fireEvent.click(trigger)
    expect(onClick).toHaveBeenCalledOnce()
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'))
  })

  it('applies Sidebar and user classes to a sub-trigger with a custom expand icon', () => {
    const screen = render(() => (
      <Sidebar classes={{ menuSubTrigger: 'theme-sub-trigger' }}>
        <Sidebar.MenuItem>
          <Sidebar.MenuSub>
            <Sidebar.MenuSubTrigger expandIcon="i-lucide:chevron-down" class="custom-trigger">
              Submenu
            </Sidebar.MenuSubTrigger>
          </Sidebar.MenuSub>
        </Sidebar.MenuItem>
      </Sidebar>
    ))
    const trigger = screen.getByRole('button', { name: 'Submenu' })
    expect(trigger.classList.contains('theme-sub-trigger')).toBe(true)
    expect(trigger.classList.contains('custom-trigger')).toBe(true)
    expect(trigger.querySelector('[data-slot="sidebar-menu-button-trailing"]')).not.toBeNull()
  })

  it('sets data-expanded on the trigger while its content is open', async () => {
    const screen = render(() => (
      <Sidebar>
        <Sidebar.MenuItem>
          <Sidebar.MenuSub>
            <Sidebar.MenuSubTrigger>Submenu</Sidebar.MenuSubTrigger>
            <Sidebar.MenuSubContent>
              <Sidebar.MenuItem>
                <Sidebar.MenuButton>Sub Item</Sidebar.MenuButton>
              </Sidebar.MenuItem>
            </Sidebar.MenuSubContent>
          </Sidebar.MenuSub>
        </Sidebar.MenuItem>
      </Sidebar>
    ))
    const trigger = screen.getByRole('button', { name: 'Submenu' })
    const trailing = trigger.querySelector('[data-slot="sidebar-menu-button-trailing"]')
    expect(trailing?.parentElement).toBe(trigger)
    expect(trigger.hasAttribute('data-expanded')).toBe(false)

    fireEvent.click(trigger)
    await waitFor(() => {
      expect(trigger.getAttribute('data-expanded')).toBe('')
    })
  })
})

describe('sidebar open state', () => {
  it('preserves desktop open state across mobile breakpoint changes', async () => {
    const [mobile, setMobile] = createSignal(false)
    const screen = render(() => (
      <Sidebar mobile={mobile()}>
        <Sidebar.Panel>Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
    expect(
      screen.container.querySelector('[data-slot="sidebar-panel"]')?.getAttribute('data-closed'),
    ).toBe('')

    flush(() => setMobile(true))
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Toggle' }).getAttribute('aria-expanded')).toBe(
        'false',
      ),
    )

    flush(() => setMobile(false))
    await finishExitMotion()
    await waitFor(() => {
      expect(
        screen.container.querySelector('[data-slot="sidebar-panel"]')?.getAttribute('data-closed'),
      ).toBe('')
      expect(screen.getByRole('button', { name: 'Toggle' }).getAttribute('aria-expanded')).toBe(
        'false',
      )
    })
  })

  it('reports desktop toggles through controlled open and onOpenChange', () => {
    const [open, setOpen] = createSignal(true)
    const onOpenChange = vi.fn<(next: boolean) => any>((next) => setOpen(next))
    const screen = render(() => (
      <Sidebar mobile={false} open={open()} onOpenChange={onOpenChange}>
        <Sidebar.Panel>Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
    expect(
      screen.container.querySelector('[data-slot="sidebar-panel"]')?.getAttribute('data-closed'),
    ).toBe('')
  })

  it('uncontrolled desktop starts from defaultOpen and reports each toggle', () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Sidebar mobile={false} defaultOpen={false} onOpenChange={onOpenChange}>
        <FrameContent />
      </Sidebar>
    ))
    const trigger = screen.getByRole('button', { name: 'Toggle' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true)
  })

  it('uncontrolled mobile drawer starts closed and reports trigger and Escape dismissal', async () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const onMobileOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Sidebar mobile onOpenChange={onOpenChange} onMobileOpenChange={onMobileOpenChange}>
        <Sidebar.Panel aria-label="Navigation">Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))
    const trigger = screen.getByRole('button', { name: 'Toggle' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(trigger)
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).not.toBeNull())
    expect(onMobileOpenChange).toHaveBeenLastCalledWith(true)

    fireEvent.keyDown(document, { key: 'Escape' })
    await finishExitMotion()
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).toBeNull())
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(onMobileOpenChange.mock.calls).toEqual([[true], [false]])
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('defaultMobileOpen opens the uncontrolled mobile drawer on mount', async () => {
    const screen = render(() => (
      <Sidebar mobile defaultMobileOpen>
        <Sidebar.Panel aria-label="Navigation">Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).not.toBeNull())
    expect(
      screen.container
        .querySelector('[data-slot="sidebar-trigger"]')
        ?.getAttribute('aria-expanded'),
    ).toBe('true')
  })

  it('defaultOpen seeds only the desktop panel', async () => {
    const [mobile, setMobile] = createSignal(true)
    const screen = render(() => (
      <Sidebar mobile={mobile()} defaultOpen>
        <Sidebar.Panel aria-label="Navigation">Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))
    await finishExitMotion()
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(
      screen.container
        .querySelector('[data-slot="sidebar-trigger"]')
        ?.getAttribute('aria-expanded'),
    ).toBe('false')

    flush(() => setMobile(false))
    await waitFor(() =>
      expect(
        screen.container
          .querySelector('[data-slot="sidebar-panel"]')
          ?.getAttribute('data-expanded'),
      ).toBe(''),
    )
  })

  it('controlled mobileOpen drives the drawer and onMobileOpenChange only requests changes', async () => {
    const [open, setOpen] = createSignal(false)
    const onMobileOpenChange = vi.fn<(next: boolean) => any>((next) => setOpen(next))
    const screen = render(() => (
      <Sidebar mobile mobileOpen={open()} onMobileOpenChange={onMobileOpenChange}>
        <Sidebar.Panel aria-label="Navigation">Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))
    const trigger = screen.getByRole('button', { name: 'Toggle' })

    fireEvent.click(trigger)
    expect(onMobileOpenChange).toHaveBeenCalledExactlyOnceWith(true)
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).not.toBeNull())
    expect(trigger.getAttribute('aria-expanded')).toBe('true')

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onMobileOpenChange).toHaveBeenLastCalledWith(false)
    await finishExitMotion()
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).toBeNull())
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('controlled mobileOpen that the consumer ignores keeps the drawer closed', async () => {
    const onMobileOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Sidebar mobile mobileOpen={false} onMobileOpenChange={onMobileOpenChange}>
        <Sidebar.Panel aria-label="Navigation">Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
    expect(onMobileOpenChange).toHaveBeenCalledExactlyOnceWith(true)
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Toggle' }).getAttribute('aria-expanded')).toBe(
      'false',
    )
  })

  it('a controlled desktop open does not open the drawer when switching to mobile', async () => {
    const [mobile, setMobile] = createSignal(false)
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const onMobileOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Sidebar
        mobile={mobile()}
        open
        onOpenChange={onOpenChange}
        onMobileOpenChange={onMobileOpenChange}
      >
        <Sidebar.Panel aria-label="Navigation">Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))
    expect(
      screen.container.querySelector('[data-slot="sidebar-panel"]')?.hasAttribute('data-closed'),
    ).toBe(false)

    flush(() => setMobile(true))
    await waitFor(() =>
      expect(
        screen.container
          .querySelector('[data-slot="sidebar-trigger"]')
          ?.getAttribute('aria-expanded'),
      ).toBe('false'),
    )
    await finishExitMotion()
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
    expect(onMobileOpenChange).toHaveBeenCalledExactlyOnceWith(true)
    expect(onOpenChange).not.toHaveBeenCalled()

    flush(() => setMobile(false))
    await waitFor(() =>
      expect(
        screen.container.querySelector('[data-slot="sidebar-panel"]')?.hasAttribute('data-closed'),
      ).toBe(false),
    )
  })

  it('a controlled mobileOpen stays as written after leaving mobile', async () => {
    const [mobile, setMobile] = createSignal(true)
    const onMobileOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Sidebar mobile={mobile()} mobileOpen onMobileOpenChange={onMobileOpenChange}>
        <Sidebar.Panel aria-label="Navigation">Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).not.toBeNull())

    flush(() => setMobile(false))
    await finishExitMotion()
    expect(
      screen.container.querySelector('[data-slot="sidebar-panel"]')?.hasAttribute('data-closed'),
    ).toBe(false)

    flush(() => setMobile(true))
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).not.toBeNull())
    expect(onMobileOpenChange).not.toHaveBeenCalled()
  })

  it('uncontrolled layouts keep their own state and leaving mobile closes the drawer silently', async () => {
    const [mobile, setMobile] = createSignal(false)
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const onMobileOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Sidebar
        mobile={mobile()}
        onOpenChange={onOpenChange}
        onMobileOpenChange={onMobileOpenChange}
      >
        <Sidebar.Panel aria-label="Navigation">Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))
    const trigger = screen.getByRole('button', { name: 'Toggle' })

    flush(() => setMobile(true))
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'))
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()

    fireEvent.click(trigger)
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).not.toBeNull())
    expect(onMobileOpenChange).toHaveBeenCalledExactlyOnceWith(true)

    flush(() => setMobile(false))
    await finishExitMotion()
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).toBeNull())
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(onMobileOpenChange).toHaveBeenCalledOnce()
    expect(onOpenChange).not.toHaveBeenCalled()

    flush(() => setMobile(true))
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'))
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it('an expanded desktop panel does not open the drawer when entering mobile', async () => {
    const [mobile, setMobile] = createSignal(false)
    const screen = render(() => (
      <Sidebar mobile={mobile()}>
        <Sidebar.Panel aria-label="Navigation">Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    flush(() => setMobile(true))
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Toggle' }).getAttribute('aria-expanded')).toBe(
        'false',
      ),
    )
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it('exposes side and variant as root data attributes', () => {
    const screen = render(() => (
      <Sidebar mobile={false} side="end" variant="inset">
        <Sidebar.Panel>Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))
    const root = screen.container.querySelector('[data-slot="sidebar"]')
    expect(root?.getAttribute('data-side')).toBe('end')
    expect(root?.getAttribute('data-variant')).toBe('inset')
    expect(root?.hasAttribute('data-mobile')).toBe(false)
  })

  it.each([
    ['start', 'ltr', 'left-0'],
    ['end', 'ltr', 'right-0'],
    ['start', 'rtl', 'right-0'],
    ['end', 'rtl', 'left-0'],
  ] as const)(
    'opens the mobile drawer of side %s in %s content from the physical %s edge',
    async (side, dir, edge) => {
      const screen = render(() => (
        <Sidebar mobile side={side} dir={dir} defaultMobileOpen>
          <Sidebar.Panel aria-label="Navigation">Navigation</Sidebar.Panel>
          <Sidebar.Inset>Content</Sidebar.Inset>
        </Sidebar>
      ))
      await waitFor(() => {
        const content = document.body.querySelector('[data-slot="drawer-content"]')
        expect(content?.classList.contains(edge)).toBe(true)
      })
      screen.unmount()
    },
  )
})

describe('sidebar closeOnSelect', () => {
  it('closes the mobile drawer after activating an item with href', async () => {
    const screen = render(() => (
      <Sidebar mobile>
        <Sidebar.Panel>
          <Sidebar.MenuButton href="/docs">Docs</Sidebar.MenuButton>
        </Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).not.toBeNull())

    fireEvent.click(document.body.querySelector('a[href="/docs"]')!)
    await finishExitMotion()
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).toBeNull())
  })

  it('does not close the mobile drawer for items without href', async () => {
    const screen = render(() => (
      <Sidebar mobile>
        <Sidebar.Panel>
          <Sidebar.MenuButton>Action</Sidebar.MenuButton>
        </Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).not.toBeNull())

    fireEvent.click(
      document.body.querySelector('[data-slot="sidebar-menu-button"]') as HTMLButtonElement,
    )
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it('keeps the mobile drawer open when closeOnSelect is false', async () => {
    const screen = render(() => (
      <Sidebar mobile>
        <Sidebar.Panel>
          <Sidebar.MenuButton href="/docs" closeOnSelect={false}>
            Docs
          </Sidebar.MenuButton>
        </Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }))
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).not.toBeNull())

    fireEvent.click(document.body.querySelector('a[href="/docs"]')!)
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull()
  })
})

describe('sidebar landmarks', () => {
  it('panel defaults to aside and Inset defaults to main', () => {
    const screen = render(() => (
      <Sidebar mobile={false}>
        <Sidebar.Panel>Navigation</Sidebar.Panel>
        <Sidebar.Inset>Content</Sidebar.Inset>
      </Sidebar>
    ))
    expect(screen.container.querySelector('[data-slot="sidebar-panel"]')?.tagName).toBe('ASIDE')
    expect(screen.container.querySelector('[data-slot="sidebar-inset"]')?.tagName).toBe('MAIN')
  })

  it('trigger aria-controls matches the panel id', () => {
    const screen = render(() => (
      <Sidebar mobile={false}>
        <Sidebar.Panel id="app-sidebar">Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))
    expect(screen.getByRole('button', { name: 'Toggle' }).getAttribute('aria-controls')).toBe(
      'app-sidebar',
    )
    expect(screen.container.querySelector('#app-sidebar')).not.toBeNull()
  })

  it('trigger aria-controls resolves to a generated id when the panel sets none', () => {
    const screen = render(() => (
      <Sidebar mobile={false}>
        <Sidebar.Panel>Navigation</Sidebar.Panel>
        <Sidebar.Inset>
          <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        </Sidebar.Inset>
      </Sidebar>
    ))
    const controlled = screen.getByRole('button', { name: 'Toggle' }).getAttribute('aria-controls')
    expect(controlled).toBeTruthy()
    expect(screen.container.querySelector(`[id="${controlled}"]`)).toBe(panelOf(screen.container))
  })
})

describe('sidebar context validation', () => {
  it.each([
    ['Menu', () => <Sidebar.Group />],
    ['Label', () => <Sidebar.GroupLabel />],
    ['Item', () => <Sidebar.MenuButton />],
    [
      'Submenu',
      () => (
        <Sidebar.MenuSub>
          <Sidebar.MenuSubTrigger>Sub</Sidebar.MenuSubTrigger>
        </Sidebar.MenuSub>
      ),
    ],
  ])('%s throws when rendered outside Sidebar', (_name, component) => {
    expect(() => render(component)).toThrow(
      'useSidebarContext must be used within <SidebarProvider />',
    )
  })
})

function railOf(container: HTMLElement): HTMLElement {
  return container.querySelector<HTMLElement>('[data-slot="sidebar-rail"]')!
}

function panelOf(container: HTMLElement): HTMLElement {
  return container.querySelector<HTMLElement>('[data-slot="sidebar-panel"]')!
}

function sidebarWidth(container: HTMLElement): string {
  return container
    .querySelector<HTMLElement>('[data-slot="sidebar"]')!
    .style.getPropertyValue('--mo-sidebar-width')
}

interface RailFrameProps {
  width?: number
  defaultWidth?: number
  onOpenChange?: (open: boolean) => void
  side?: 'start' | 'end'
  railDisabled?: boolean
  railAs?: 'div'
  rail?: boolean
}

function RailFrame(props: RailFrameProps): JSX.Element {
  return (
    <Sidebar
      mobile={false}
      side={props.side}
      width={props.width}
      defaultWidth={props.defaultWidth}
      onOpenChange={props.onOpenChange}
    >
      <Sidebar.Panel>Navigation</Sidebar.Panel>
      <Show when={props.rail !== false}>
        <Sidebar.Rail as={props.railAs} disabled={props.railDisabled} />
      </Show>
      <Sidebar.Inset>
        <Sidebar.Trigger>Toggle</Sidebar.Trigger>
      </Sidebar.Inset>
    </Sidebar>
  )
}

describe('sidebar.Rail', () => {
  it('takes the label from translations.toggle and lets aria-label win', () => {
    const screen = render(() => (
      <>
        <Sidebar mobile={false} translations={{ toggle: 'Alternar barra' }}>
          <Sidebar.Panel>Navigation</Sidebar.Panel>
          <Sidebar.Rail data-testid="localized" />
        </Sidebar>
        <Sidebar mobile={false} translations={{ toggle: 'Alternar barra' }}>
          <Sidebar.Panel>Navigation</Sidebar.Panel>
          <Sidebar.Rail data-testid="explicit" aria-label="Collapse" />
        </Sidebar>
      </>
    ))

    expect(screen.getByTestId('localized').getAttribute('aria-label')).toBe('Alternar barra')
    expect(screen.getByTestId('explicit').getAttribute('aria-label')).toBe('Collapse')
  })

  it('exposes toggle button ARIA attributes and a localized label', () => {
    const screen = render(() => <RailFrame defaultWidth={240} />)
    const rail = railOf(screen.container)
    expect(rail.tagName).toBe('BUTTON')
    expect(rail.getAttribute('type')).toBe('button')
    expect(rail.getAttribute('aria-expanded')).toBe('true')
    expect(rail.getAttribute('aria-label')).toBe('Toggle sidebar')
    expect(rail.getAttribute('aria-controls')).toBe(panelOf(screen.container).id)
    expect(rail.tabIndex).toBe(0)
  })

  it('renders a custom host without button attributes and toggles on click and keyboard', () => {
    const screen = render(() => <RailFrame defaultWidth={240} railAs="div" />)
    const rail = railOf(screen.container)
    const panel = panelOf(screen.container)
    expect(rail.tagName).toBe('DIV')
    expect(rail.getAttribute('type')).toBeNull()
    expect(rail.getAttribute('disabled')).toBeNull()
    expect(rail.getAttribute('role')).toBe('button')
    expect(rail.tabIndex).toBe(0)

    fireEvent.click(rail)
    expect(panel.hasAttribute('data-closed')).toBe(true)
    expect(rail.getAttribute('aria-expanded')).toBe('false')
    fireEvent.keyDown(rail, { key: 'Enter' })
    expect(panel.hasAttribute('data-closed')).toBe(false)
    expect(rail.getAttribute('aria-expanded')).toBe('true')
  })

  it('toggles on click and leaves Enter on a native rail to the browser', () => {
    const screen = render(() => <RailFrame defaultWidth={240} />)
    const rail = railOf(screen.container)
    const panel = panelOf(screen.container)

    fireEvent.click(rail)
    expect(panel.hasAttribute('data-closed')).toBe(true)
    expect(rail.hasAttribute('data-closed')).toBe(true)

    // brace-ui does not synthesize a click for Enter on a native button; the browser does.
    fireEvent.keyDown(rail, { key: 'Enter' })
    expect(panel.hasAttribute('data-closed')).toBe(true)

    fireEvent.click(rail)
    expect(panel.hasAttribute('data-closed')).toBe(false)
    expect(rail.hasAttribute('data-closed')).toBe(false)
  })

  it('renders nothing on mobile', () => {
    const screen = render(() => (
      <Sidebar mobile>
        <Sidebar.Panel>Nav</Sidebar.Panel>
        <Sidebar.Rail />
        <Sidebar.Inset>Main</Sidebar.Inset>
      </Sidebar>
    ))
    expect(screen.container.querySelector('[data-slot="sidebar-rail"]')).toBeNull()
  })

  it('trigger close and reopen keeps the width', () => {
    const screen = render(() => <RailFrame defaultWidth={240} />)
    const trigger = screen.getByRole('button', { name: 'Toggle' })

    fireEvent.click(trigger)
    expect(panelOf(screen.container).hasAttribute('data-closed')).toBe(true)
    fireEvent.click(trigger)
    expect(panelOf(screen.container).hasAttribute('data-closed')).toBe(false)
    expect(sidebarWidth(screen.container)).toBe('240px')
  })

  it('disabled rail ignores click and keys', () => {
    const screen = render(() => <RailFrame defaultWidth={240} railDisabled />)
    const rail = railOf(screen.container)
    const panel = panelOf(screen.container)

    // brace-ui disables a native rail with the `disabled` attribute.
    expect((rail as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(rail)
    fireEvent.keyDown(rail, { key: 'Enter' })
    expect(panel.hasAttribute('data-closed')).toBe(false)
  })
})

describe('sidebar.Trigger accessible name', () => {
  function Frame(props: { translations?: { toggle: string }; children: JSX.Element }) {
    return (
      <Sidebar mobile={false} translations={props.translations}>
        <Sidebar.Panel>Navigation</Sidebar.Panel>
        <Sidebar.Inset>{props.children}</Sidebar.Inset>
      </Sidebar>
    )
  }

  it('falls back to the toggle message when it has no children or label', () => {
    const screen = render(() => (
      <Frame>
        <Sidebar.Trigger data-testid="trigger" />
      </Frame>
    ))
    expect(screen.getByTestId('trigger').getAttribute('aria-label')).toBe('Toggle sidebar')
  })

  it('uses translations.toggle', () => {
    const screen = render(() => (
      <Frame translations={{ toggle: 'Alternar barra' }}>
        <Sidebar.Trigger data-testid="trigger" />
      </Frame>
    ))
    expect(screen.getByTestId('trigger').getAttribute('aria-label')).toBe('Alternar barra')
  })

  it('keeps an explicit aria-label, aria-labelledby, or children as the name', () => {
    const screen = render(() => (
      <Frame>
        <Sidebar.Trigger data-testid="label" aria-label="Menu" />
        <span id="heading">Navigation</span>
        <Sidebar.Trigger data-testid="labelledby" aria-labelledby="heading" />
        <Sidebar.Trigger data-testid="children">Open</Sidebar.Trigger>
      </Frame>
    ))
    expect(screen.getByTestId('label').getAttribute('aria-label')).toBe('Menu')
    expect(screen.getByTestId('labelledby').hasAttribute('aria-label')).toBe(false)
    expect(screen.getByTestId('children').hasAttribute('aria-label')).toBe(false)
  })
})
