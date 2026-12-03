import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { OnThisPageEntry } from '../../../hooks/use-table-of-contents'

import { CompactOnThisPage, OnThisPagePopover } from './compact-on-this-page'
import { OnThisPage } from './on-this-page'
import { TocProgressCircle } from './toc-progress-circle'

const originalMatchMedia = window.matchMedia
const originalResizeObserver = globalThis.ResizeObserver

class MockResizeObserver {
  observe = vi.fn<() => void>()
  unobserve = vi.fn<() => void>()
  disconnect = vi.fn<() => void>()
}

function createMatchMediaMock(initialMatches: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>()
  let matches = initialMatches

  const media = {
    get matches() {
      return matches
    },
    media: '(max-width: 1023.98px)',
    onchange: null,
    addEventListener: vi.fn<
      (_type: string, listener: (event: MediaQueryListEvent) => void) => void
    >((_type, listener) => {
      listeners.add(listener)
    }),
    removeEventListener: vi.fn<
      (_type: string, listener: (event: MediaQueryListEvent) => void) => void
    >((_type, listener) => {
      listeners.delete(listener)
    }),
    dispatchEvent: vi.fn<() => boolean>(() => true),
    addListener: vi.fn<() => void>(),
    removeListener: vi.fn<() => void>(),
  }

  return {
    matchMedia: vi.fn<() => MediaQueryList>(() => media as unknown as MediaQueryList),
    setMatches(next: boolean) {
      matches = next
      for (const listener of listeners) {
        listener({ matches: next } as MediaQueryListEvent)
      }
    },
  }
}

const sampleEntries: Array<OnThisPageEntry> = [
  { id: 'overview', label: 'Overview', level: 1 },
  { id: 'usage', label: 'Usage', level: 1 },
  { id: 'api', label: 'API', level: 2 },
]

beforeAll(() => {
  globalThis.ResizeObserver = MockResizeObserver
})

afterEach(() => {
  window.matchMedia = originalMatchMedia
})

afterAll(() => {
  globalThis.ResizeObserver = originalResizeObserver
})

describe('tocProgressCircle', () => {
  it('clamps progress and exposes aria progressbar values', () => {
    const [progress, setProgress] = createSignal(0.5)
    const screen = render(() => <TocProgressCircle progress={progress()} />)
    const bar = screen.getByRole('progressbar')

    expect(bar.getAttribute('aria-valuenow')).toBe('50')

    flush(() => setProgress(1.5))
    expect(bar.getAttribute('aria-valuenow')).toBe('100')

    flush(() => setProgress(-0.2))
    expect(bar.getAttribute('aria-valuenow')).toBe('0')
  })
})

describe('compactOnThisPage and OnThisPagePopover', () => {
  it('renders ghost OnThisPagePopover on lg-to-xl and in-flow CompactOnThisPage collapsible on mobile', async () => {
    const mock = createMatchMediaMock(false)
    window.matchMedia = mock.matchMedia
    const [activeIds, setActiveIds] = createSignal<Array<string>>(['usage'])

    const screen = render(() => (
      <>
        <CompactOnThisPage
          pageTitle="Button"
          entries={sampleEntries}
          activeIds={activeIds}
          primaryActiveId={() => activeIds()[0] ?? ''}
          progress={() => 2 / 3}
          scrollRoot={() => undefined}
        />
        <OnThisPagePopover
          entries={sampleEntries}
          activeIds={activeIds}
          primaryActiveId={() => activeIds()[0] ?? ''}
          progress={() => 2 / 3}
          scrollRoot={() => undefined}
        />
        <div data-testid="outside">Outside page content</div>
      </>
    ))

    await Promise.resolve()
    await Promise.resolve()

    const popoverTrigger = screen.container.querySelector('[data-slot="popover-trigger"]')
    expect(popoverTrigger).not.toBeNull()
    expect(popoverTrigger?.className).toContain('xl:hidden')
    expect(popoverTrigger?.className).toContain('max-w-56')
    expect(popoverTrigger?.textContent?.trim()).toBe('Usage')
    expect(screen.container.querySelector('[data-slot="collapsible"]')).toBeNull()
    expect(screen.getByRole('progressbar', { hidden: true }).getAttribute('aria-valuenow')).toBe(
      '67',
    )

    mock.setMatches(true)
    await waitFor(() => {
      const collapsible = screen.container.querySelector('[data-slot="collapsible"]')
      expect(collapsible).not.toBeNull()
      expect(collapsible?.className).toContain('sticky')
      expect(collapsible?.className).toContain('z-overlay')
      expect(collapsible?.className).not.toContain('h-10')
      expect(collapsible?.className).not.toContain('undefined')
      expect(screen.container.querySelector('[data-slot="popover-trigger"]')).toBeNull()
    })

    const trigger = screen.container.querySelector<HTMLButtonElement>(
      '[data-slot="collapsible-trigger"]',
    )
    expect(trigger).not.toBeNull()
    expect(trigger?.textContent).toContain('Button')
    expect(trigger?.textContent).toContain('Usage')
    fireEvent.click(trigger!)

    await waitFor(() => {
      const nav = screen.getByRole('navigation', { name: 'On This Page' })
      expect(nav.className).toContain('max-h-[33dvh]')
      expect(nav.className).toContain('overflow-x-hidden')
      expect(trigger?.getAttribute('aria-expanded')).toBe('true')
    })

    // Active section stays frozen during the expand transition, then resumes live tracking while open.
    flush(() => setActiveIds(['api']))
    expect(trigger?.textContent).toContain('Usage')
    await waitFor(() => {
      expect(trigger?.textContent).toContain('API')
      expect(trigger?.getAttribute('aria-expanded')).toBe('true')
    })

    // Clicking inside the collapsible content keeps it open.
    fireEvent.click(screen.getByRole('navigation', { name: 'On This Page' }))
    expect(trigger?.getAttribute('aria-expanded')).toBe('true')

    // Clicking outside closes the collapsible content.
    fireEvent.click(screen.getByTestId('outside'))
    await waitFor(() => {
      expect(trigger?.getAttribute('aria-expanded')).toBe('false')
    })

    // Re-open and verify Escape closes it too.
    fireEvent.click(trigger!)
    await waitFor(() => {
      expect(trigger?.getAttribute('aria-expanded')).toBe('true')
    })
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => {
      expect(trigger?.getAttribute('aria-expanded')).toBe('false')
    })
  })
})

describe('onThisPage', () => {
  it('jumps immediately on initial position and smoothly scrolls to keep the full active range visible', () => {
    const [activeIds, setActiveIds] = createSignal<Array<string>>(['overview'])
    const scrollTo = vi.fn<(options?: ScrollToOptions) => void>()

    const screen = render(() => (
      <OnThisPage
        class="overflow-y-auto"
        entries={sampleEntries}
        activeIds={activeIds}
        primaryActiveId={() => activeIds()[0] ?? ''}
      />
    ))

    const nav = screen.getByRole('navigation', { name: 'On This Page' })
    nav.style.overflowY = 'auto'
    nav.scrollTo = scrollTo as unknown as typeof nav.scrollTo
    Object.defineProperty(nav, 'scrollHeight', { value: 300, configurable: true })
    Object.defineProperty(nav, 'clientHeight', { value: 100, configurable: true })
    vi.spyOn(nav, 'getBoundingClientRect').mockReturnValue({
      top: 0,
      bottom: 100,
      height: 100,
      left: 0,
      right: 200,
      width: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })

    const usageLink = screen.container.querySelector<HTMLAnchorElement>('a[data-toc-id="usage"]')!
    vi.spyOn(usageLink, 'getBoundingClientRect').mockReturnValue({
      top: 120,
      bottom: 150,
      height: 30,
      left: 0,
      right: 200,
      width: 200,
      x: 0,
      y: 120,
      toJSON: () => ({}),
    })

    const apiLink = screen.container.querySelector<HTMLAnchorElement>('a[data-toc-id="api"]')!
    vi.spyOn(apiLink, 'getBoundingClientRect').mockReturnValue({
      top: 150,
      bottom: 180,
      height: 30,
      left: 0,
      right: 200,
      width: 200,
      x: 0,
      y: 150,
      toJSON: () => ({}),
    })

    // First measurable position jumps directly to center the active item without smooth scroll.
    flush(() => setActiveIds(['usage']))
    expect(scrollTo).not.toHaveBeenCalled()
    expect(nav.scrollTop).toBe(85)

    // Subsequent multi-entry active range smoothly scrolls using the last active item's bottom.
    nav.scrollTop = 50
    flush(() => setActiveIds(['usage', 'api']))
    expect(scrollTo).toHaveBeenCalledWith({ top: 138, behavior: 'smooth' })

    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.container.querySelector('p span[aria-hidden="true"]')).not.toBeNull()
    expect(screen.getByText('On This Page')).toBeTruthy()
  })
})
