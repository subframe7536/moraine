import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { OnThisPageEntry } from '../../../hooks/use-table-of-contents'

import { CompactOnThisPage, OnThisPagePopover } from './compact-on-this-page'
import { OnThisPage } from './on-this-page'
import { TocProgressCircle } from './toc-progress-circle'

const originalMatchMedia = window.matchMedia
const originalResizeObserver = globalThis.ResizeObserver
const originalScrollIntoView = Element.prototype.scrollIntoView
const scrollIntoViewMock = vi.fn<(arg?: boolean | ScrollIntoViewOptions) => void>()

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
  Element.prototype.scrollIntoView = scrollIntoViewMock
})

afterEach(() => {
  window.matchMedia = originalMatchMedia
  scrollIntoViewMock.mockClear()
})

afterAll(() => {
  globalThis.ResizeObserver = originalResizeObserver
  Element.prototype.scrollIntoView = originalScrollIntoView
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
  it('renders ghost OnThisPagePopover on lg-to-xl and page-titled CompactOnThisPage collapsible on mobile', async () => {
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
    expect(popoverTrigger?.className).toContain('shadow-none')
    expect(popoverTrigger?.textContent?.trim()).toBe('Usage')
    expect(screen.container.querySelector('[data-slot="collapsible"]')).toBeNull()
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('67')

    mock.setMatches(true)
    await waitFor(() => {
      expect(screen.container.querySelector('[data-slot="collapsible"]')).not.toBeNull()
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
    })
  })
})

describe('onThisPage', () => {
  it('renders a prefix icon without a progressbar and smoothly scrolls active entries', () => {
    const screen = render(() => (
      <OnThisPage
        entries={sampleEntries}
        activeIds={() => ['overview']}
        primaryActiveId={() => 'overview'}
      />
    ))

    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.container.querySelector('p span[aria-hidden="true"]')).not.toBeNull()
    expect(screen.getByText('On This Page')).toBeTruthy()
    expect(scrollIntoViewMock).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' })
  })
})
