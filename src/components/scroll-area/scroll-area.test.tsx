import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { insert } from '@solidjs/web'
import { createRoot, createSignal, flush } from 'solid-js'
import { afterEach, describe, expect, onTestFinished, vi, it } from 'vitest'

import { MoraineProvider } from '../../provider'
import { collectSolidDiagnostics } from '../../test-util/solid-diagnostics'
import { defineTheme } from '../../theme'

import { ScrollArea } from './scroll-area'
import type { ScrollAreaT } from './scroll-area.types'
type Dimension = 'clientHeight' | 'scrollHeight' | 'clientWidth' | 'scrollWidth'

function define(element: HTMLElement, values: Record<string, unknown>): void {
  for (const [name, value] of Object.entries(values)) {
    Object.defineProperty(element, name, { configurable: true, value })
  }
}

function setDimensions(element: HTMLElement, dimensions: Partial<Record<Dimension, number>>): void {
  define(element, dimensions)
}

function parts(container: HTMLElement) {
  const root = container.querySelector<HTMLElement>('[data-slot="scroll-area"]')!
  return {
    root,
    viewport: root.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')!,
    content: root.querySelector<HTMLElement>('[data-slot="scroll-area-content"]')!,
    scrollbar: (orientation: 'vertical' | 'horizontal') =>
      root.querySelector<HTMLElement>(
        `[data-slot="scroll-area-scrollbar"][data-orientation="${orientation}"]`,
      ),
  }
}

function edges(element: HTMLElement, axis: 'x' | 'y'): [boolean, boolean] {
  return [
    element.hasAttribute(`data-overflow-${axis}-start`),
    element.hasAttribute(`data-overflow-${axis}-end`),
  ]
}

/** Replaces ResizeObserver; the returned function notifies every observer. */
function stubResizeObserver() {
  const callbacks = new Set<ResizeObserverCallback>()
  const observe = vi.fn<(...args: Array<any>) => void>()
  const disconnect = vi.fn<(...args: Array<any>) => void>()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: ResizeObserverCallback) {
        callbacks.add(callback)
      }
      observe = observe
      disconnect = disconnect
    },
  )
  return {
    observe,
    disconnect,
    resize: () => {
      for (const callback of callbacks) {
        callback([], {} as ResizeObserver)
      }
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('scrollArea', () => {
  it('renders a focusable viewport inside the root and forwards refs and scroll events', async () => {
    const onScroll = vi.fn<(...args: Array<any>) => void>()
    const ref = vi.fn<(...args: Array<any>) => void>()
    const viewportRef = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <ScrollArea
        ref={ref}
        viewportRef={viewportRef}
        onScroll={onScroll}
        role="region"
        aria-label="Activity"
      >
        <button>Open activity</button>
      </ScrollArea>
    ))
    const root = screen.getByRole('region', { name: 'Activity' })
    const { viewport, content, scrollbar } = parts(screen.container)
    expect(ref).toHaveBeenCalledWith(root)
    expect(viewportRef).toHaveBeenCalledWith(viewport)
    expect(content.contains(screen.getByRole('button'))).toBe(true)
    expect(scrollbar('horizontal')).toBeNull()

    flush(() => setDimensions(viewport, { clientHeight: 100, scrollHeight: 300 }))
    viewport.scrollTop = 50
    fireEvent.scroll(viewport)
    expect(onScroll).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(root.hasAttribute('data-has-overflow-y')).toBe(true))
    expect(scrollbar('vertical')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('leaves the tab order when content fits and restores it when content overflows', async () => {
    const { resize } = stubResizeObserver()
    const screen = render(() => <ScrollArea>Content</ScrollArea>)
    const { viewport } = parts(screen.container)
    flush(() => setDimensions(viewport, { clientHeight: 100, scrollHeight: 100 }))
    fireEvent.scroll(viewport)
    await waitFor(() => expect(viewport.tabIndex).toBe(-1))

    flush(() => setDimensions(viewport, { scrollHeight: 300 }))
    resize()
    fireEvent.scroll(viewport)
    await waitFor(() => expect(viewport.tabIndex).toBe(0))
  })

  it('measures a viewport that binds before it joins the document', async () => {
    const host = document.createElement('div')
    createRoot((dispose) => {
      onTestFinished(dispose)
      insert(host, () => <ScrollArea />)
    })
    document.body.append(host)
    onTestFinished(() => host.remove())
    const { root, viewport } = parts(document.body)
    flush(() => setDimensions(viewport, { clientHeight: 100, scrollHeight: 300 }))
    fireEvent.scroll(viewport)
    await waitFor(() => expect(edges(root, 'y')).toEqual([false, true]))
    viewport.scrollTop = 200
    fireEvent.scroll(viewport)
    await waitFor(() => expect(edges(root, 'y')).toEqual([true, false]))
  })

  it('reports overflow details and derives vertical reached edges from them', async () => {
    const onOverflowChange = vi.fn<(...args: Array<any>) => void>()
    const onTopReached = vi.fn<(...args: Array<any>) => void>()
    const onBottomReached = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <ScrollArea
        scrollThreshold={10}
        onOverflowChange={onOverflowChange}
        onTopReached={onTopReached}
        onBottomReached={onBottomReached}
      />
    ))
    const { root, viewport } = parts(screen.container)
    flush(() => setDimensions(viewport, { clientHeight: 100, scrollHeight: 300 }))
    fireEvent.scroll(viewport)
    await waitFor(() => expect(edges(root, 'y')).toEqual([false, true]))
    expect(onOverflowChange).toHaveBeenLastCalledWith({
      hasOverflowX: false,
      hasOverflowY: true,
      overflowXStart: false,
      overflowXEnd: false,
      overflowYStart: false,
      overflowYEnd: true,
    })
    expect(viewport.style.getPropertyValue('--scroll-area-overflow-y-end')).toBe('200px')
    expect(onTopReached).not.toHaveBeenCalled()
    expect(onBottomReached).not.toHaveBeenCalled()

    viewport.scrollTop = 50
    fireEvent.scroll(viewport)
    await waitFor(() => expect(edges(root, 'y')).toEqual([true, true]))

    viewport.scrollTop = 195
    fireEvent.scroll(viewport)
    await waitFor(() => expect(edges(root, 'y')).toEqual([true, false]))
    expect(onBottomReached).toHaveBeenCalledTimes(1)

    viewport.scrollTop = 0
    fireEvent.scroll(viewport)
    await waitFor(() => expect(edges(root, 'y')).toEqual([false, true]))
    expect(onTopReached).toHaveBeenCalledTimes(1)
  })

  it('exposes logical horizontal edges and the fade direction in RTL content', async () => {
    const onOverflowChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <ScrollArea
        orientation="horizontal"
        fade
        styles={{ viewport: { direction: 'rtl' } }}
        onOverflowChange={onOverflowChange}
      />
    ))
    const { root, viewport } = parts(screen.container)
    flush(() => setDimensions(viewport, { clientWidth: 100, scrollWidth: 300 }))
    fireEvent.scroll(viewport)
    await waitFor(() => expect(edges(root, 'x')).toEqual([false, true]))
    expect(viewport.className).toContain('rtl:[--scroll-area-shadow-x-direction:to_left]')
    expect(viewport.getAttribute('style')).toContain('--scroll-area-shadow-x')

    viewport.scrollLeft = -250
    fireEvent.scroll(viewport)
    await waitFor(() => expect(edges(root, 'x')).toEqual([true, false]))
    expect(onOverflowChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ overflowXStart: true, overflowXEnd: false }),
    )
  })

  it('reports physical left and right reached edges in LTR and RTL content', async () => {
    for (const direction of ['ltr', 'rtl'] as const) {
      const onLeftReached = vi.fn<(...args: Array<any>) => void>()
      const onRightReached = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <ScrollArea
          orientation="horizontal"
          styles={{ viewport: { direction } }}
          onLeftReached={onLeftReached}
          onRightReached={onRightReached}
        />
      ))
      const { root, viewport } = parts(screen.container)
      flush(() => setDimensions(viewport, { clientWidth: 100, scrollWidth: 300 }))
      fireEvent.scroll(viewport)
      await waitFor(() => expect(edges(root, 'x')).toEqual([false, true]))
      expect(onLeftReached).not.toHaveBeenCalled()
      expect(onRightReached).not.toHaveBeenCalled()

      viewport.scrollLeft = direction === 'rtl' ? -100 : 100
      fireEvent.scroll(viewport)
      await waitFor(() => expect(edges(root, 'x')).toEqual([true, true]))

      viewport.scrollLeft = direction === 'rtl' ? -200 : 200
      fireEvent.scroll(viewport)
      await waitFor(() => expect(edges(root, 'x')).toEqual([true, false]))
      // The end edge is the right edge in LTR and the left edge in RTL.
      expect(direction === 'rtl' ? onLeftReached : onRightReached).toHaveBeenCalledTimes(1)
      expect(direction === 'rtl' ? onRightReached : onLeftReached).not.toHaveBeenCalled()

      viewport.scrollLeft = 0
      fireEvent.scroll(viewport)
      await waitFor(() => expect(edges(root, 'x')).toEqual([false, true]))
      expect(direction === 'rtl' ? onRightReached : onLeftReached).toHaveBeenCalledTimes(1)
      screen.unmount()
    }
  })

  it('takes the horizontal reached direction from the provider when the viewport has no CSS direction', async () => {
    const onLeftReached = vi.fn<(...args: Array<any>) => void>()
    const onRightReached = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <MoraineProvider dir="rtl">
        <ScrollArea
          orientation="horizontal"
          onLeftReached={onLeftReached}
          onRightReached={onRightReached}
        />
      </MoraineProvider>
    ))
    const { root, viewport } = parts(screen.container)
    flush(() => setDimensions(viewport, { clientWidth: 100, scrollWidth: 300 }))
    fireEvent.scroll(viewport)
    await waitFor(() => expect(edges(root, 'x')).toEqual([false, true]))

    viewport.scrollLeft = -100
    fireEvent.scroll(viewport)
    await waitFor(() => expect(edges(root, 'x')).toEqual([true, true]))
    viewport.scrollLeft = -200
    fireEvent.scroll(viewport)
    await waitFor(() => expect(edges(root, 'x')).toEqual([true, false]))
    // The end edge is the left edge in RTL.
    expect(onLeftReached).toHaveBeenCalledTimes(1)
    expect(onRightReached).not.toHaveBeenCalled()
  })

  it('reads the provider direction untracked when a horizontal edge is reached', async () => {
    const diagnostics = collectSolidDiagnostics()
    try {
      const screen = render(() => (
        <MoraineProvider dir="rtl">
          <ScrollArea orientation="horizontal" onLeftReached={() => undefined} />
        </MoraineProvider>
      ))
      const { root, viewport } = parts(screen.container)
      flush(() => setDimensions(viewport, { clientWidth: 100, scrollWidth: 300 }))
      fireEvent.scroll(viewport)
      await waitFor(() => expect(edges(root, 'x')).toEqual([false, true]))
      viewport.scrollLeft = -100
      fireEvent.scroll(viewport)
      await waitFor(() => expect(edges(root, 'x')).toEqual([true, true]))
      viewport.scrollLeft = -200
      fireEvent.scroll(viewport)
      await waitFor(() => expect(edges(root, 'x')).toEqual([true, false]))
      expect(diagnostics.codes()).not.toContain('STRICT_READ_UNTRACKED')
    } finally {
      diagnostics.restore()
    }
  })

  it('renders two scrollbars and a corner while both axes overflow', async () => {
    const screen = render(() => <ScrollArea orientation="both" scrollbarMode="always" />)
    const { root, viewport, scrollbar } = parts(screen.container)
    setDimensions(viewport, {
      clientHeight: 100,
      scrollHeight: 400,
      clientWidth: 100,
      scrollWidth: 200,
    })
    fireEvent.scroll(viewport)
    await waitFor(() => expect(scrollbar('horizontal')).not.toBeNull())
    expect(scrollbar('vertical')).not.toBeNull()
    expect(root.querySelector('[data-slot="scroll-area-corner"]')).not.toBeNull()
    expect(scrollbar('vertical')?.querySelector('[data-slot="scroll-area-thumb"]')).not.toBeNull()

    flush(() => setDimensions(viewport, { scrollWidth: 100 }))
    fireEvent.scroll(viewport)
    await waitFor(() => expect(scrollbar('horizontal')).toBeNull())
    expect(root.querySelector('[data-slot="scroll-area-corner"]')).toBeNull()
  })

  it('applies the thin scrollbar width variant', async () => {
    const screen = render(() => <ScrollArea scrollbarWidth="thin" />)
    flush(() =>
      setDimensions(parts(screen.container).viewport, { clientHeight: 100, scrollHeight: 300 }),
    )
    fireEvent.scroll(parts(screen.container).viewport)
    await waitFor(() => expect(parts(screen.container).scrollbar('vertical')).not.toBeNull())
    const track = parts(screen.container).scrollbar('vertical')!
    expect(track.classList.contains('w-2')).toBe(true)
    expect(track.classList.contains('w-2.5')).toBe(false)
    expect(
      screen.container.querySelector('[data-slot="scroll-area"]')!.hasAttribute('scrollbarWidth'),
    ).toBe(false)
  })

  it('renders scrollbars and visibility classes according to the scrollbar mode', async () => {
    const [mode, setMode] = createSignal<ScrollAreaT.Variants['scrollbarMode']>('hover')
    const screen = render(() => <ScrollArea scrollbarMode={mode()} scrollHideDelay={300} />)
    const { root, viewport, scrollbar } = parts(screen.container)
    flush(() => setDimensions(viewport, { clientHeight: 100, scrollHeight: 300 }))
    fireEvent.scroll(viewport)
    await waitFor(() => expect(scrollbar('vertical')).not.toBeNull())
    vi.useFakeTimers()
    const track = () => scrollbar('vertical')!
    expect(track().className).toContain('data-hovering:opacity-100')
    expect(track().className).toContain('opacity-0')

    // brace-ui owns hover and scroll state; the recipe only reacts to its data attributes.
    fireEvent.pointerEnter(root)
    expect(root.hasAttribute('data-hovering')).toBe(true)
    expect(track().hasAttribute('data-hovering')).toBe(true)
    fireEvent.pointerLeave(root)
    expect(root.hasAttribute('data-hovering')).toBe(false)

    flush(() => setMode('scroll'))
    expect(track().className).not.toContain('data-hovering:')
    expect(track().className).toContain('data-scrolling:opacity-100')
    // brace-ui ignores programmatic scrolls; a wheel input marks the next scroll as the user's.
    fireEvent.wheel(viewport)
    viewport.scrollTop = 10
    fireEvent.scroll(viewport)
    expect(root.hasAttribute('data-scrolling')).toBe(true)
    vi.advanceTimersByTime(300)
    flush()
    expect(root.hasAttribute('data-scrolling')).toBe(false)

    flush(() => setMode('always'))
    expect(track().className).not.toContain('opacity-0')

    flush(() => setMode('native'))
    expect(scrollbar('vertical')).toBeNull()
    flush(() => setMode('hidden'))
    expect(scrollbar('vertical')).toBeNull()
  })

  it('forwards pointer handlers to the root', () => {
    const onPointerEnter = vi.fn<(...args: Array<any>) => void>()
    const onPointerLeave = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <ScrollArea onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave} />
    ))
    const { root } = parts(screen.container)
    fireEvent.pointerEnter(root)
    fireEvent.pointerLeave(root)
    expect(onPointerEnter).toHaveBeenCalledTimes(1)
    expect(onPointerLeave).toHaveBeenCalledTimes(1)
  })

  it('releases observers and listeners on unmount', () => {
    const { observe, disconnect, resize } = stubResizeObserver()
    const onOverflowChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <ScrollArea onOverflowChange={onOverflowChange}>
        <p>Content</p>
      </ScrollArea>
    ))
    const { viewport, content } = parts(screen.container)
    expect(observe).toHaveBeenCalledWith(viewport)
    expect(observe).toHaveBeenCalledWith(content)

    screen.unmount()
    onOverflowChange.mockClear()
    flush(() => setDimensions(viewport, { clientHeight: 100, scrollHeight: 300 }))
    resize()
    fireEvent.scroll(viewport)
    expect(onOverflowChange).not.toHaveBeenCalled()
    expect(disconnect).toHaveBeenCalled()
  })

  it('uses theme defaults and resolves the shadow size from theme, prop, and overrides', () => {
    const theme = defineTheme({
      scrollArea: {
        defaultVariants: { fade: true, scrollbarMode: 'native' },
        base: { root: 'theme-scroll-root', '--scroll-area-shadow-size': '18px' },
      },
    })
    const [fadeSize, setFadeSize] = createSignal<number>()
    const [styles, setStyles] = createSignal<ScrollAreaT.Styles>({ root: { height: '100px' } })
    const [style, setStyle] = createSignal<ScrollAreaT.Props['style']>({ width: '200px' })
    const screen = render(() => (
      <MoraineProvider theme={theme}>
        <ScrollArea
          fadeSize={fadeSize()}
          tabindex={-1}
          class="custom-root"
          classes={{ viewport: 'custom-viewport' }}
          styles={styles()}
          style={style()}
        />
      </MoraineProvider>
    ))
    const { root, viewport, scrollbar } = parts(screen.container)
    const size = () => root.style.getPropertyValue('--scroll-area-shadow-size')
    expect(scrollbar('vertical')).toBeNull()
    expect(viewport.tabIndex).toBe(-1)
    expect(viewport.className).toContain('custom-viewport')
    expect(viewport.getAttribute('style')).toContain('mask-image')
    expect(root.className).toContain('theme-scroll-root')
    expect(root.className).toContain('custom-root')
    expect(root.style.height).toBe('100px')
    expect(root.style.width).toBe('200px')
    expect(size()).toBe('18px')

    flush(() => setFadeSize(24))
    expect(size()).toBe('24px')
    flush(() => setStyles({ root: { height: '100px', '--scroll-area-shadow-size': '30px' } }))
    expect(size()).toBe('30px')
    flush(() => setStyle({ width: '200px', '--scroll-area-shadow-size': '36px' }))
    expect(size()).toBe('36px')
    flush(() => setStyle({ width: '200px' }))
    flush(() => setStyles({ root: { height: '100px' } }))
    expect(size()).toBe('24px')
    flush(() => setFadeSize(undefined))
    expect(size()).toBe('18px')
  })
})
