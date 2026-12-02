import { fireEvent } from '@solidjs/testing-library'
import { describe, expect, it } from 'vitest'

import { hydrateFixture, renderSsrFixture } from '../../test-util/ssr-test'

import { Collapsible } from './collapsible'
describe('collapsible SSR Hydration', () => {
  it('hydrates public content state and retains it through animated toggles', async () => {
    const fixture = '/src/components/collapsible/collapsible.ssr.fixture.tsx'
    const server = document.createElement('div')
    server.innerHTML = renderSsrFixture(fixture, 'renderOpenCollapsibleFixture')
    expect(
      server.querySelector(
        '[data-slot="collapsible-content-wrapper"][data-expanded][data-transition]',
      ),
    ).not.toBeNull()
    expect(server.querySelector('[data-slot="collapsible-content"][data-transition]')).toBeNull()

    const { container } = hydrateFixture(fixture, 'renderOpenCollapsibleFixture', () => (
      <Collapsible defaultOpen transition forceMount>
        <Collapsible.Trigger>Details</Collapsible.Trigger>
        <Collapsible.Content as="section">Content</Collapsible.Content>
      </Collapsible>
    ))
    const trigger = container.querySelector('[data-slot="collapsible-trigger"]')!
    const content = container.querySelector('section[data-slot="collapsible-content"]')!
    const wrapper = content.parentElement!
    expect(content.hasAttribute('data-expanded')).toBe(true)
    expect(content.hasAttribute('data-transition')).toBe(false)
    expect(wrapper.hasAttribute('data-transition')).toBe(true)
    expect(wrapper.hasAttribute('data-expanded')).toBe(true)
    fireEvent.click(trigger)
    expect(content.hasAttribute('data-expanded')).toBe(false)
    expect(content.hasAttribute('data-closed')).toBe(true)
    expect(wrapper.hasAttribute('data-closed')).toBe(true)
    expect(wrapper.hidden).toBe(false)
    await Promise.resolve()
    fireEvent.animationEnd(wrapper, { animationName: 'accordion-up' })
    await Promise.resolve()
    expect(wrapper.hidden).toBe(true)
    fireEvent.click(trigger)
    expect(container.querySelector('[data-slot="collapsible-content"]')).toBe(content)
    expect(content.hasAttribute('data-expanded')).toBe(true)
    expect(content.hasAttribute('data-closed')).toBe(false)
    expect(wrapper.hidden).toBe(false)
  })

  it('hydrates closed composable markup without content and supports open, close, and reopen', async () => {
    let contentMounts = 0
    const Content = () => {
      contentMounts += 1
      return <span data-testid="hydrated-content">Content</span>
    }

    const { container } = hydrateFixture(
      '/src/components/collapsible/collapsible.ssr.fixture.tsx',
      'renderCollapsibleFixture',
      () => (
        <Collapsible>
          <Collapsible.Trigger>Details</Collapsible.Trigger>
          <Collapsible.Content>
            <Content />
          </Collapsible.Content>
        </Collapsible>
      ),
    )

    const trigger = container.querySelector('[data-slot="collapsible-trigger"]')!
    expect(trigger).not.toBeNull()
    expect(contentMounts).toBe(0)
    const stableWrapper = container.querySelector('[data-slot="collapsible-content-wrapper"]')!
    expect(stableWrapper).not.toBeNull()
    expect(stableWrapper.hasAttribute('inert')).toBe(true)

    fireEvent.click(trigger)
    const wrapper = container.querySelector('[data-slot="collapsible-content-wrapper"]')!
    expect(contentMounts).toBe(1)
    expect(wrapper.hasAttribute('inert')).toBe(false)
    expect(trigger.getAttribute('aria-controls')).toBe(wrapper.id)
    expect(wrapper.getAttribute('aria-labelledby')).toBe(trigger.id)

    fireEvent.click(trigger)
    await Promise.resolve()
    fireEvent.animationEnd(stableWrapper, { animationName: 'accordion-up' })
    await Promise.resolve()
    expect(container.querySelector('[data-slot="collapsible-content-wrapper"]')).toBe(stableWrapper)
    fireEvent.click(trigger)
    expect(contentMounts).toBe(2)
  })
})
