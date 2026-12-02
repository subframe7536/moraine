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
  it('renders ghost OnThisPagePopover on lg-to-xl and floating CompactOnThisPage collapsible on mobile', async () => {
    const mock = createMatchMediaMock(false)
    window.matchMedia = mock.matchMedia

    const screen = render(() => (
      <>
        <CompactOnThisPage
          pageTitle="Button"
          entries={sampleEntries}
          activeIds={() => ['usage']}
          primaryActiveId={() => 'usage'}
          progress={() => 2 / 3}
          scrollRoot={() => undefined}
        />
        <OnThisPagePopover
          entries={sampleEntries}
          activeIds={() => ['usage']}
          primaryActiveId={() => 'usage'}
          progress={() => 2 / 3}
          scrollRoot={() => undefined}
        />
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
      expect(collapsible?.parentElement?.className).not.toContain('undefined')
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
      expect(nav.parentElement?.parentElement?.className).toContain('absolute')
    })
  })
})

describe('onThisPage', () => {
  it('renders a prefix icon without a progressbar and smoothly scrolls the TOC container with padding', () => {
    const [activeId, setActiveId] = createSignal('overview')
    const scrollTo = vi.fn<(options?: ScrollToOptions) => void>()

    const screen = render(() => (
      <OnThisPage
        class="overflow-y-auto"
        entries={sampleEntries}
        activeIds={() => [activeId()]}
        primaryActiveId={activeId}
      />
    ))

    const nav = screen.getByRole('navigation', { name: 'On This Page' })
    nav.style.overflowY = 'auto'
    nav.scrollTo = scrollTo as unknown as typeof nav.scrollTo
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

    const apiLink = screen.container.querySelector<HTMLAnchorElement>('a[data-toc-id="api"]')!
    vi.spyOn(apiLink, 'getBoundingClientRect').mockReturnValue({
      top: 90,
      bottom: 120,
      height: 30,
      left: 0,
      right: 200,
      width: 200,
      x: 0,
      y: 90,
      toJSON: () => ({}),
    })

    flush(() => setActiveId('api'))

    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.container.querySelector('p span[aria-hidden="true"]')).not.toBeNull()
    expect(screen.getByText('On This Page')).toBeTruthy()
    expect(scrollTo).toHaveBeenCalledWith({ top: 28, behavior: 'smooth' })
  })
})
