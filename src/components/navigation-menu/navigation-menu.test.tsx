import { fireEvent, render, waitFor, within } from '@solidjs/testing-library'
import { Show, createSignal, flush } from 'solid-js'
import { afterEach, describe, expect, vi, it } from 'vitest'

import { MoraineProvider } from '../../provider'
import { defineTheme } from '../../theme'

import { NavigationMenu } from './navigation-menu'
import type { NavigationMenuProps, NavigationMenuT } from './navigation-menu.types'

function TestMenu(props: NavigationMenuProps) {
  return (
    <>
      <NavigationMenu {...props} aria-label="Main">
        <NavigationMenu.List>
          <NavigationMenu.Item value="products">
            <NavigationMenu.Trigger>Products</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#overview" active>
                Overview
              </NavigationMenu.Link>
              <NavigationMenu.Link href="#disabled" disabled>
                Unavailable link
              </NavigationMenu.Link>
              <NavigationMenu.Link href="#pricing">Pricing</NavigationMenu.Link>
              <input aria-label="Search products" />
            </NavigationMenu.Content>
          </NavigationMenu.Item>
          <NavigationMenu.Item value="unavailable" disabled>
            <NavigationMenu.Trigger>Unavailable</NavigationMenu.Trigger>
            <NavigationMenu.Content>Unavailable panel</NavigationMenu.Content>
          </NavigationMenu.Item>
          <NavigationMenu.Item value="guides">
            <NavigationMenu.Trigger>Guides</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#guide">Guide</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
          <NavigationMenu.Item>
            <NavigationMenu.Link href="#docs">Docs</NavigationMenu.Link>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu>
      <button>After navigation</button>
    </>
  )
}

function pointer(
  element: Element,
  type: string,
  init: { pointerType?: string; clientX?: number; clientY?: number } = {},
) {
  const event = new Event(type, { bubbles: type === 'pointermove' || type === 'pointerdown' })
  Object.assign(event, { pointerType: 'mouse', clientX: 0, clientY: 0 }, init)
  fireEvent(element, event)
}

const page = within(document.body)

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('navigationMenu', () => {
  it.each([
    [undefined, '450px'],
    ['start', '400px'],
    ['end', '500px'],
  ] as const)('centers the panel by default and respects %s alignment', async (align, left) => {
    render(() => <TestMenu align={align} />)
    const html = document.documentElement
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
      return this === html ? 1024 : 0
    })
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) {
      return this === html ? 768 : 0
    })
    const trigger = page.getByRole('button', { name: 'Products' })
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(new DOMRect(400, 10, 100, 30))
    fireEvent.click(trigger)
    await page.findByRole('link', { name: 'Overview' })
    const positioner = document.querySelector<HTMLElement>(
      '[data-slot="navigation-menu-positioner"]',
    )!
    await waitFor(() => expect(positioner.style.left).toBe(left))
  })

  it.each(['window', 'container'] as const)(
    'stays open while %s scrolls and still switches panels',
    async (target) => {
      let scroller!: HTMLDivElement
      const screen = render(() => (
        <div ref={(element) => (scroller = element)} style={{ overflow: 'auto' }}>
          <TestMenu />
        </div>
      ))
      const products = page.getByRole('button', { name: 'Products' })
      fireEvent.click(products)
      await page.findByRole('link', { name: 'Overview' })
      fireEvent.scroll(target === 'window' ? window : scroller)
      expect(products.getAttribute('aria-expanded')).toBe('true')
      expect(page.getByRole('link', { name: 'Overview' }).isConnected).toBe(true)
      fireEvent.click(page.getByRole('button', { name: 'Guides' }))
      expect(await page.findByRole('link', { name: 'Guide' })).toBeDefined()
      screen.unmount()
    },
  )

  it('lets caller data attributes overload the root slot attributes', () => {
    render(() => <TestMenu data-orientation="caller" />)

    expect(page.getByRole('navigation', { name: 'Main' }).getAttribute('data-orientation')).toBe(
      'caller',
    )
  })

  it('opens native navigation panels lazily and exposes accessible state', async () => {
    const _screen = render(() => <TestMenu />)
    expect(page.getByRole('navigation', { name: 'Main' })).toBeDefined()
    expect(document.querySelector('[data-slot="navigation-menu-positioner"] > div')).toBeNull()
    const products = page.getByRole('button', { name: 'Products' })
    fireEvent.click(products)
    const overview = await page.findByRole('link', { name: 'Overview' })
    const content = overview.closest<HTMLElement>('[data-slot="navigation-menu-content"]')!
    expect(products.getAttribute('aria-expanded')).toBe('true')
    expect(products.getAttribute('aria-haspopup')).toBe('false')
    expect(products.getAttribute('aria-controls')).toBe(content.id)
    expect(content.getAttribute('aria-labelledby')).toBe(products.id)
    expect(overview.getAttribute('aria-current')).toBe('page')
    expect(page.getByRole('link', { name: 'Unavailable link' }).getAttribute('href')).toBeNull()
    expect(page.getByRole('button', { name: 'Unavailable' }).hasAttribute('disabled')).toBe(true)
    expect(_screen.container.contains(content)).toBe(false)
    fireEvent.click(products)
    await waitFor(() =>
      expect(document.querySelector('[data-slot="navigation-menu-positioner"] > div')).toBeNull(),
    )
  })

  it('delays the first hover, cancels abandoned opens, and switches an open surface immediately', async () => {
    vi.useFakeTimers()
    const changes = vi.fn<(...args: Array<any>) => void>()
    render(() => <TestMenu openDelay={80} onValueChange={changes} />)
    const products = page.getByRole('button', { name: 'Products' })
    const guides = page.getByRole('button', { name: 'Guides' })
    fireEvent.mouseEnter(products)
    await vi.advanceTimersByTimeAsync(79)
    expect(products.getAttribute('aria-expanded')).toBe('false')
    fireEvent.mouseLeave(products)
    await vi.advanceTimersByTimeAsync(100)
    expect(changes).not.toHaveBeenCalled()
    fireEvent.mouseEnter(products)
    await vi.advanceTimersByTimeAsync(80)
    expect(products.getAttribute('aria-expanded')).toBe('true')
    const panel = document.querySelector('[data-slot="navigation-menu-panel"]')
    fireEvent.mouseEnter(guides)
    expect(guides.getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelector('[data-slot="navigation-menu-panel"]')).toBe(panel)
    expect(changes.mock.calls).toEqual([['products'], ['guides']])
  })

  it('ignores touch hover and cancels pending timers on unmount', async () => {
    vi.useFakeTimers()
    const changes = vi.fn<(...args: Array<any>) => void>()
    const _screen = render(() => <TestMenu onValueChange={changes} />)
    const trigger = page.getByRole('button', { name: 'Products' })
    pointer(trigger, 'pointerenter', { pointerType: 'touch' })
    fireEvent.mouseEnter(trigger)
    await vi.advanceTimersByTimeAsync(100)
    expect(changes).not.toHaveBeenCalled()
    fireEvent.click(trigger)
    await vi.advanceTimersByTimeAsync(0)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    fireEvent.mouseLeave(page.getByRole('button', { name: 'Guides' }))
    _screen.unmount()
    await vi.runAllTimersAsync()
    expect(changes.mock.calls).toEqual([['products']])
  })

  it('dismisses on an outside pointer press without redirecting focus', async () => {
    render(() => <TestMenu />)
    const trigger = page.getByRole('button', { name: 'Products' })
    trigger.focus()
    fireEvent.click(trigger)
    await page.findByRole('link', { name: 'Overview' })
    const outside = page.getByRole('button', { name: 'After navigation' })
    fireEvent.pointerDown(outside, { pointerType: 'mouse', button: 0 })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    outside.focus()
    expect(document.activeElement).toBe(outside)
  })

  it('requests controlled changes without changing the supplied value', async () => {
    const [value, setValue] = createSignal<string | null>(null)
    const changes = vi.fn<(...args: Array<any>) => void>()
    render(() => <TestMenu value={value()} onValueChange={changes} />)
    fireEvent.click(page.getByRole('button', { name: 'Products' }))
    expect(changes).toHaveBeenCalledWith('products')
    expect(document.querySelector('[data-slot="navigation-menu-positioner"] > div')).toBeNull()
    flush(() => setValue('products'))
    await page.findByRole('link', { name: 'Overview' })
    fireEvent.click(page.getByRole('button', { name: 'Guides' }))
    expect(changes).toHaveBeenLastCalledWith('guides')
    expect(page.getByRole('button', { name: 'Products' }).getAttribute('aria-expanded')).toBe(
      'true',
    )
    flush(() => setValue('guides'))
    await page.findByRole('link', { name: 'Guide' })
    flush(() => setValue(null))
    await waitFor(() =>
      expect(document.querySelector('[data-slot="navigation-menu-positioner"] > div')).toBeNull(),
    )
    expect(changes.mock.calls).toEqual([['products'], ['guides']])
  })

  it('stays controlled after a controlled close writes back null', async () => {
    const [value, setValue] = createSignal<string | null>('products')
    const changes = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <TestMenu
        value={value()}
        onValueChange={(next) => {
          changes(next)
          if (next === null) {
            flush(() => setValue(null))
          }
        }}
      />
    ))
    const products = page.getByRole('button', { name: 'Products' })
    await page.findByRole('link', { name: 'Overview' })
    fireEvent.click(products)
    expect(changes).toHaveBeenLastCalledWith(null)
    await waitFor(() =>
      expect(document.querySelector('[data-slot="navigation-menu-positioner"] > div')).toBeNull(),
    )
    fireEvent.click(page.getByRole('button', { name: 'Guides' }))
    expect(changes).toHaveBeenLastCalledWith('guides')
    await Promise.resolve()
    expect(page.getByRole('button', { name: 'Guides' }).getAttribute('aria-expanded')).toBe('false')
    expect(page.queryByRole('link', { name: 'Guide' })).toBeNull()
  })

  it.each([
    ['horizontal', 'ltr', 'ArrowRight', 'ArrowDown'],
    ['horizontal', 'rtl', 'ArrowLeft', 'ArrowDown'],
    ['vertical', 'ltr', 'ArrowDown', 'ArrowRight'],
    ['vertical', 'rtl', 'ArrowDown', 'ArrowLeft'],
  ] as const)(
    'navigates %s %s without wrapping or activating on focus',
    async (orientation, dir, nextKey, openKey) => {
      render(() => <TestMenu orientation={orientation} dir={dir} />)
      const products = page.getByRole('button', { name: 'Products' })
      const guides = page.getByRole('button', { name: 'Guides' })
      const docs = page.getByRole('link', { name: 'Docs' })
      products.focus()
      fireEvent.keyDown(products, { key: nextKey })
      expect(document.activeElement).toBe(guides)
      expect(document.querySelector('[data-slot="navigation-menu-positioner"] > div')).toBeNull()
      fireEvent.keyDown(guides, { key: 'End' })
      expect(document.activeElement).toBe(docs)
      fireEvent.keyDown(docs, { key: nextKey })
      expect(document.activeElement).toBe(docs)
      fireEvent.keyDown(docs, { key: 'Home' })
      expect(document.activeElement).toBe(products)
      fireEvent.keyDown(products, { key: openKey })
      const overview = await page.findByRole('link', { name: 'Overview' })
      expect(products.getAttribute('aria-expanded')).toBe('true')
      expect(
        overview.closest('[data-slot="navigation-menu-content"]')?.getAttribute('data-orientation'),
      ).toBe(orientation)
      overview.focus()
      fireEvent.keyDown(overview, { key: dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight' })
      expect(document.activeElement).toBe(page.getByRole('link', { name: 'Pricing' }))
      fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
      await waitFor(() => expect(products.getAttribute('aria-expanded')).toBe('false'))
      expect(document.activeElement).toBe(products)
    },
  )

  it('flips horizontal list arrows from the provider without a dir attribute', () => {
    const previousDirection = document.documentElement.getAttribute('dir')
    document.documentElement.removeAttribute('dir')
    try {
      render(() => (
        <MoraineProvider dir="rtl">
          <TestMenu />
        </MoraineProvider>
      ))
      const products = page.getByRole('button', { name: 'Products' })
      const guides = page.getByRole('button', { name: 'Guides' })
      products.focus()
      fireEvent.keyDown(products, { key: 'ArrowLeft' })
      expect(document.activeElement).toBe(guides)
      expect(products.closest('[dir]')).toBeNull()
    } finally {
      if (previousDirection === null) {
        document.documentElement.removeAttribute('dir')
      } else {
        document.documentElement.setAttribute('dir', previousDirection)
      }
    }
  })

  it('closes disabled or removed parts and supports reactivation', async () => {
    const [disabled, setDisabled] = createSignal(false)
    const [visible, setVisible] = createSignal(true)
    const [hasContent, setHasContent] = createSignal(true)
    const changes = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <NavigationMenu onValueChange={changes}>
        <NavigationMenu.List>
          <Show when={visible()}>
            <NavigationMenu.Item value="dynamic">
              <NavigationMenu.Trigger disabled={disabled()}>Dynamic</NavigationMenu.Trigger>
              <Show when={hasContent()}>
                <NavigationMenu.Content>
                  <NavigationMenu.Link href="#dynamic">Dynamic link</NavigationMenu.Link>
                </NavigationMenu.Content>
              </Show>
            </NavigationMenu.Item>
          </Show>
        </NavigationMenu.List>
      </NavigationMenu>
    ))
    const trigger = page.getByRole('button', { name: 'Dynamic' })
    fireEvent.click(trigger)
    await page.findByRole('link', { name: 'Dynamic link' })
    flush(() => setDisabled(true))
    await waitFor(() =>
      expect(document.querySelector('[data-slot="navigation-menu-positioner"] > div')).toBeNull(),
    )
    expect(changes).toHaveBeenLastCalledWith(null)
    flush(() => setDisabled(false))
    expect((trigger as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(trigger)
    await page.findByRole('link', { name: 'Dynamic link' })
    flush(() => setHasContent(false))
    await waitFor(() =>
      expect(document.querySelector('[data-slot="navigation-menu-positioner"] > div')).toBeNull(),
    )
    flush(() => setHasContent(true))
    fireEvent.click(trigger)
    await page.findByRole('link', { name: 'Dynamic link' })
    flush(() => setVisible(false))
    await waitFor(() =>
      expect(document.querySelector('[data-slot="navigation-menu-positioner"] > div')).toBeNull(),
    )
    expect(changes.mock.calls).toEqual([
      ['dynamic'],
      [null],
      ['dynamic'],
      [null],
      ['dynamic'],
      [null],
    ])
  })

  it('forwards custom link props and refs, respects cancelled handlers, and optionally closes on click', async () => {
    const [href, setHref] = createSignal('#first')
    const CustomLink = (props: NavigationMenuT.LinkRenderProps) => (
      <a {...props} data-router="custom" />
    )
    let forwarded: HTMLAnchorElement | undefined
    render(() => (
      <NavigationMenu>
        <NavigationMenu.List>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger>Links</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link
                linkRender={CustomLink}
                href={href()}
                target="_blank"
                rel="noreferrer"
                ref={(element) => (forwarded = element)}
                closeOnSelect
                onClick={(event) => event.preventDefault()}
              >
                Cancelled
              </NavigationMenu.Link>
              <NavigationMenu.Link href="#kept" closeOnSelect={false}>
                Keep open
              </NavigationMenu.Link>
              <NavigationMenu.Link href="#close" closeOnSelect>
                Close
              </NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu>
    ))
    const trigger = page.getByRole('button', { name: 'Links' })
    fireEvent.click(trigger)
    const cancelled = await page.findByRole('link', { name: 'Cancelled' })
    expect(cancelled).toBe(forwarded)
    expect(cancelled.getAttribute('data-router')).toBe('custom')
    expect(cancelled.getAttribute('target')).toBe('_blank')
    flush(() => setHref('#second'))
    expect(cancelled.getAttribute('href')).toBe('#second')
    fireEvent.click(cancelled)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(page.getByRole('link', { name: 'Keep open' }))
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(page.getByRole('link', { name: 'Close' }))
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('inherits family theme overrides while keeping part overrides local', async () => {
    const [styles, setStyles] = createSignal<NavigationMenuT.Styles>({})
    const theme = defineTheme({
      navigationMenu: {
        base: {
          trigger: 'custom-trigger',
          content: 'custom-content',
          link: 'custom-link',
        },
      },
    })
    render(() => (
      <MoraineProvider theme={theme}>
        <TestMenu classes={{ content: 'family-content' }} styles={styles()} />
      </MoraineProvider>
    ))
    const trigger = page.getByRole('button', { name: 'Products' })
    expect(trigger.classList.contains('custom-trigger')).toBe(true)
    fireEvent.click(trigger)
    const link = await page.findByRole('link', { name: 'Overview' })
    expect(link.classList.contains('custom-link')).toBe(true)
    expect(
      link.closest('[data-slot="navigation-menu-content"]')?.classList.contains('family-content'),
    ).toBe(true)
    expect(
      document
        .querySelector('[data-slot="navigation-menu-content"]')
        ?.classList.contains('custom-content'),
    ).toBe(true)
    const content = link.closest<HTMLElement>('[data-slot="navigation-menu-content"]')!
    flush(() => setStyles({ content: { width: '180px' } }))
    expect(content.style.width).toBe('180px')
    flush(() => setStyles({}))
    expect(content.style.width).toBe('')
  })

  it('supports polymorphic trigger element via as prop and opens with keyboard', async () => {
    render(() => (
      <NavigationMenu>
        <NavigationMenu.List>
          <NavigationMenu.Item value="test">
            <NavigationMenu.Trigger as="div" data-testid="poly-trigger">
              Custom Trigger
            </NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="/overview">Overview</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu>
    ))
    const trigger = page.getByTestId('poly-trigger')
    expect(trigger.tagName.toLowerCase()).toBe('div')
    expect(trigger.getAttribute('role')).toBe('button')
    expect(trigger.getAttribute('tabindex')).toBe('0')

    // Press Enter to open
    trigger.focus()
    fireEvent.keyDown(trigger, { key: 'Enter' })
    const link = await page.findByRole('link', { name: 'Overview' })
    expect(link.isConnected).toBe(true)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')

    // Press Enter to close
    fireEvent.keyDown(trigger, { key: 'Enter' })
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'))

    // Press Space to open (non-native button activates on keyup)
    fireEvent.keyDown(trigger, { key: ' ' })
    fireEvent.keyUp(trigger, { key: ' ' })
    expect(await page.findByRole('link', { name: 'Overview' })).toBeDefined()
    expect(trigger.getAttribute('aria-expanded')).toBe('true')

    // Press Space to close
    fireEvent.keyDown(trigger, { key: ' ' })
    fireEvent.keyUp(trigger, { key: ' ' })
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'))

    // Press ArrowDown to open
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(await page.findByRole('link', { name: 'Overview' })).toBeDefined()
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
  })

  it('does not open when a trigger click handler calls preventBaseUIHandler', () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <NavigationMenu aria-label="Main" onValueChange={onValueChange}>
        <NavigationMenu.List>
          <NavigationMenu.Item value="products">
            <NavigationMenu.Trigger
              onClick={(event) =>
                (
                  event as MouseEvent & { preventBaseUIHandler?: () => void }
                ).preventBaseUIHandler?.()
              }
            >
              Products
            </NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#overview">Overview</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu>
    ))
    const trigger = page.getByRole('button', { name: 'Products' })
    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(onValueChange).not.toHaveBeenCalled()
    expect(document.querySelector('[data-slot="navigation-menu-positioner"] > div')).toBeNull()
  })
})
