import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { OnThisPageEntry } from '../../../hooks/use-table-of-contents'

import { CompactOnThisPage } from './compact-on-this-page'
import { OnThisPage } from './on-this-page'
import { TocProgressCircle } from './toc-progress-circle'

const originalMatchMedia = window.matchMedia
const originalResizeObserver = globalThis.ResizeObserver
const originalScrollIntoView = Element.prototype.scrollIntoView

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
  Element.prototype.scrollIntoView = vi.fn<() => void>()
})

afterEach(() => {
  window.matchMedia = originalMatchMedia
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

describe('compactOnThisPage', () => {
  it('renders a popover on lg-to-xl viewports and switches to collapsible on mobile', async () => {
    const mock = createMatchMediaMock(false)
    window.matchMedia = mock.matchMedia

    const screen = render(() => (
      <CompactOnThisPage
        entries={sampleEntries}
        activeIds={() => ['usage']}
        primaryActiveId={() => 'usage'}
        progress={() => 2 / 3}
        scrollRoot={() => undefined}
      />
    ))

    await Promise.resolve()
    await Promise.resolve()

    expect(screen.container.querySelector('[data-slot="popover-trigger"]')).not.toBeNull()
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
    fireEvent.click(trigger!)

    await waitFor(() => {
      expect(screen.getByRole('navigation', { name: 'On This Page' })).toBeTruthy()
    })
  })
})

describe('onThisPage', () => {
  it('renders a prefix icon without a progressbar in the sidebar header', () => {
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
  })
})
