import { fireEvent } from '@solidjs/testing-library'
import { dynamic } from '@solidjs/web'
import { createSignal } from 'solid-js'
import { describe, expect, it } from 'vitest'

import { hydrateFixture, renderSsrFixture } from '../../test-util/ssr-test'

import { Tabs } from './tabs'
import { createTabItems } from './tabs.ssr.fixture'

const Paragraph = dynamic(() => 'p')

describe('tabs SSR Hydration', () => {
  it('hydrates the first panel and shows an inactive panel after keyboard selection', () => {
    const { container } = hydrateFixture(
      '/src/components/tabs/tabs.ssr.fixture.tsx',
      'renderLazyTabsFixture',
      () => (
        <Tabs
          id="lazy-tabs"
          items={[
            {
              label: 'First',
              value: 'first',
              get content() {
                return <Paragraph>First lazy panel</Paragraph>
              },
            },
            {
              label: 'Second',
              value: 'second',
              get content() {
                return <Paragraph>Second lazy panel</Paragraph>
              },
            },
          ]}
        />
      ),
    )
    expect(container.querySelector('[role="tabpanel"] p')?.textContent).toBe('First lazy panel')
    fireEvent.keyDown(container.querySelector('[role="tab"]')!, { key: 'ArrowRight' })
    expect(container.querySelector('[role="tabpanel"] p')?.textContent).toBe('Second lazy panel')
  })
  it('renders deterministic vertical SSR relationships and selected panel', () => {
    const markup = renderSsrFixture(
      '/src/components/tabs/tabs.ssr.fixture.tsx',
      'renderVerticalTabsFixture',
    )

    expect(markup).toContain('id="ssr-vertical-tabs"')
    expect(markup).toContain('aria-orientation="vertical"')
    expect(markup).toContain('id="ssr-vertical-tabs-other-0-trigger"')
    expect(markup).toContain('aria-controls="ssr-vertical-tabs-other-0-content"')
    expect(markup).toContain('aria-labelledby="ssr-vertical-tabs-other-0-trigger"')
    expect(markup).not.toContain('aria-controls="ssr-vertical-tabs--0-content"')
    expect(markup).toContain('Other panel')
    expect(markup).not.toContain('Empty panel')
  })

  it('hydrates empty-value JSX without replacing nodes and handles first keyboard activation', () => {
    const [value, setValue] = createSignal('')
    const { container } = hydrateFixture(
      '/src/components/tabs/tabs.ssr.fixture.tsx',
      'renderTabsFixture',
      () => (
        <Tabs id="ssr-tabs" value={value()} onValueChange={setValue} items={createTabItems()} />
      ),
    )

    const root = container.querySelector('[data-slot="tabs"]')
    const list = container.querySelector('[data-slot="tabs-list"]')
    const indicator = container.querySelector<HTMLElement>('[data-slot="tabs-indicator"]')
    const firstTrigger = container.querySelector<HTMLElement>('[role="tab"]')
    const panel = container.querySelector('[role="tabpanel"]')

    expect(root).not.toBeNull()
    expect(list).not.toBeNull()
    // brace-ui hides the indicator until it measures a selected tab with a size (none in jsdom).
    expect(indicator?.hasAttribute('hidden')).toBe(true)
    expect(firstTrigger).not.toBeNull()
    expect(panel).not.toBeNull()

    firstTrigger!.focus()
    fireEvent.keyDown(firstTrigger!, { key: 'ArrowRight' })
    expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toContain(
      'Other',
    )
    expect(container.querySelector('[data-testid="other-panel"]')?.textContent).toBe('Other panel')
  })
})
