import { fireEvent, waitFor } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import { describe, expect, it } from 'vitest'

import { hydrateFixture } from '../../test-util/ssr-test'

import { ScrollArea } from './scroll-area'
describe('scrollArea SSR hydration', () => {
  it('retains server nodes and reactive children, and measures after hydration', async () => {
    const [fade, setFade] = createSignal(true)
    const [text, setText] = createSignal('Server content')
    const { container } = hydrateFixture(
      '/src/components/scroll-area/scroll-area.ssr.fixture.tsx',
      'renderScrollAreaFixture',
      () => (
        <ScrollArea fade={fade()} orientation="both" scrollbarMode="always" aria-label="Activity">
          <span>{text()}</span>
        </ScrollArea>
      ),
    )
    const root = container.querySelector<HTMLElement>('[data-slot="scroll-area"]')!
    const viewport = root.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')!
    const child = root.querySelector('span')!
    // brace-ui renders scrollbars only while an axis overflows, so none exist before measuring.
    expect(root.querySelector('[data-slot="scroll-area-scrollbar"]')).toBeNull()
    expect(viewport.tabIndex).toBe(-1)
    expect(child.textContent).toBe('Server content')

    Object.defineProperty(viewport, 'clientHeight', { configurable: true, value: 100 })
    Object.defineProperty(viewport, 'scrollHeight', { configurable: true, value: 300 })
    fireEvent.scroll(viewport)
    await waitFor(() => expect(root.hasAttribute('data-overflow-y-end')).toBe(true))
    expect(viewport.tabIndex).toBe(0)
    expect(
      root.querySelector('[data-slot="scroll-area-scrollbar"][data-orientation="vertical"]'),
    ).not.toBeNull()

    flush(() => setText('Updated content'))
    flush(() => setFade(false))
    expect(root.querySelector('span')).toBe(child)
    expect(child.textContent).toBe('Updated content')
    expect(container.firstElementChild).toBe(root)
  })
})
