import { fireEvent, waitFor } from '@solidjs/testing-library'
import { afterEach, expect, vi, it } from 'vitest'

import { hydrateFixture, renderSsrFixture } from '../../test-util/ssr-test'

import { Sidebar } from './sidebar'
import { useSidebarContext } from './sidebar-context'
function FixtureContent() {
  const frame = useSidebarContext()

  return (
    <>
      <Sidebar.Panel id="sidebar-fixture">
        <Sidebar.Header>
          <span>Header</span>
        </Sidebar.Header>
        <Sidebar.Content>
          <Sidebar.Group>
            <Sidebar.GroupLabel as="h2">Navigation</Sidebar.GroupLabel>
            <Sidebar.Menu>
              <Sidebar.MenuItem>
                <Sidebar.MenuButton leading="i-lucide:house" href="/home">
                  Home
                </Sidebar.MenuButton>
              </Sidebar.MenuItem>
              <Sidebar.MenuItem>
                <Sidebar.MenuButton href="/project">Project</Sidebar.MenuButton>
                <Sidebar.MenuAction>
                  <button type="button">Project options</button>
                </Sidebar.MenuAction>
              </Sidebar.MenuItem>
              <Sidebar.MenuItem>
                <Sidebar.MenuSub>
                  <Sidebar.MenuSubTrigger leading="i-lucide:folder">Submenu</Sidebar.MenuSubTrigger>
                  <Sidebar.MenuSubContent>
                    <Sidebar.MenuItem>
                      <Sidebar.MenuButton href="/sub-item">Sub Item</Sidebar.MenuButton>
                    </Sidebar.MenuItem>
                  </Sidebar.MenuSubContent>
                </Sidebar.MenuSub>
              </Sidebar.MenuItem>
            </Sidebar.Menu>
          </Sidebar.Group>
        </Sidebar.Content>
        <Sidebar.Footer>
          <span>Footer</span>
        </Sidebar.Footer>
      </Sidebar.Panel>
      <Sidebar.Inset data-open={frame.open() ? '' : undefined}>
        <Sidebar.Trigger>Toggle</Sidebar.Trigger>
        <h1>Main content</h1>
      </Sidebar.Inset>
    </>
  )
}

const originalMatchMedia = window.matchMedia
afterEach(() => {
  window.matchMedia = originalMatchMedia
})

it('turns the server desktop markup into one drawer trigger on a mobile client', async () => {
  window.matchMedia = vi.fn<(query: string) => MediaQueryList>().mockReturnValue({
    matches: true,
    addEventListener: vi.fn<(...args: Array<any>) => void>(),
    removeEventListener: vi.fn<(...args: Array<any>) => void>(),
  } as unknown as MediaQueryList)
  const { container } = hydrateFixture(
    '/src/components/sidebar/sidebar.ssr.fixture.tsx',
    'renderSidebarFixture',
    () => (
      <Sidebar>
        <FixtureContent />
      </Sidebar>
    ),
  )
  await waitFor(() => expect(container.querySelector('[data-slot="sidebar-panel"]')).toBeNull())
  expect(container.querySelectorAll('h1')).toHaveLength(1)
  expect(container.querySelector('[data-slot="sidebar-inset"] h1')?.textContent).toBe(
    'Main content',
  )
  expect(container.querySelectorAll('[data-slot="sidebar-trigger"]')).toHaveLength(1)
  expect(
    container.querySelector('[data-slot="sidebar-trigger"]')?.getAttribute('aria-expanded'),
  ).toBe('false')
  expect(
    container.querySelector('[data-slot="sidebar-trigger"]')?.getAttribute('aria-controls'),
  ).toBeNull()

  fireEvent.click(container.querySelector('[data-slot="sidebar-trigger"]')!)
  await waitFor(() =>
    expect(document.body.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe(
      'Sidebar navigation',
    ),
  )

  const dialog = document.body.querySelector('[role="dialog"]')!
  expect(dialog.querySelector('[data-slot="sidebar-group"]')).not.toBeNull()
  expect(dialog.querySelector('ul[data-slot="sidebar-menu"] > li')).not.toBeNull()
  expect(dialog.querySelector('h2')?.textContent).toBe('Navigation')
  expect(dialog.querySelector('a[href="/home"]')?.textContent).toBe('Home')
  expect(dialog.querySelector('[data-slot="sidebar-menu-button-leading"]')).not.toBeNull()
  expect(dialog.querySelector('[data-slot="sidebar-menu-sub"]')).not.toBeNull()
  expect(
    container.querySelector('[data-slot="sidebar-trigger"]')?.getAttribute('aria-controls'),
  ).toBe('sidebar-fixture')
})

it('renders the rail and pixel width custom property on the server', async () => {
  const markup = renderSsrFixture(
    '/src/components/sidebar/sidebar.ssr.fixture.tsx',
    'renderSidebarRailFixture',
  )
  expect(markup).toContain('--mo-sidebar-width:256px')
  expect(markup).toContain('aria-expanded="true"')

  window.matchMedia = vi.fn<(query: string) => MediaQueryList>().mockReturnValue({
    matches: false,
    addEventListener: vi.fn<(...args: Array<any>) => void>(),
    removeEventListener: vi.fn<(...args: Array<any>) => void>(),
  } as unknown as MediaQueryList)
  const { container } = hydrateFixture(
    '/src/components/sidebar/sidebar.ssr.fixture.tsx',
    'renderSidebarRailFixture',
    () => (
      <Sidebar defaultWidth={256}>
        <Sidebar.Panel>Navigation</Sidebar.Panel>
        <Sidebar.Rail />
        <Sidebar.Inset>Content</Sidebar.Inset>
      </Sidebar>
    ),
  )
  await waitFor(() => expect(container.querySelector('[data-slot="sidebar-rail"]')).not.toBeNull())
  const rail = container.querySelector<HTMLElement>('[data-slot="sidebar-rail"]')!
  expect(rail.tagName).toBe('BUTTON')
  expect(rail.getAttribute('type')).toBe('button')
  expect(rail.getAttribute('aria-expanded')).toBe('true')
  expect(rail.getAttribute('aria-controls')).toBe(
    container.querySelector('[data-slot="sidebar-panel"]')?.id,
  )
})
