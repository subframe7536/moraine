import { fireEvent, waitFor } from '@solidjs/testing-library'
import { describe, expect, it } from 'vitest'

import { hydrateFixture } from '../../test-util/ssr-test'

import { NavigationMenuFixture } from './navigation-menu.ssr.fixture'

describe('navigationMenu SSR hydration', () => {
  it.each([false, true])(
    'reuses server navigation and mounts portaled content in a shared panel (initiallyOpen=%s)',
    async (initiallyOpen) => {
      const { container } = hydrateFixture(
        '/src/components/navigation-menu/navigation-menu.ssr.fixture.tsx',
        initiallyOpen ? 'renderOpenNavigationMenuFixture' : 'renderClosedNavigationMenuFixture',
        () => <NavigationMenuFixture initiallyOpen={initiallyOpen} />,
      )
      const nav = container.querySelector('nav')!
      const trigger = container.querySelector<HTMLButtonElement>('button')!
      expect(nav.getAttribute('aria-label')).toBe('Server navigation')
      expect(container.querySelector('[data-slot="navigation-menu-content"]')).toBeNull()
      expect(document.querySelector('[data-slot="navigation-menu-positioner"]') === null).toBe(
        !initiallyOpen,
      )
      if (!initiallyOpen) {
        fireEvent.keyDown(trigger, { key: 'ArrowDown' })
      }
      await waitFor(() =>
        expect(document.querySelector('[data-slot="navigation-menu-content"]')?.textContent).toBe(
          'Server link',
        ),
      )
      expect(trigger.getAttribute('aria-expanded')).toBe('true')
      expect(container.querySelector('nav')).toBe(nav)
      expect(container.querySelector('button')).toBe(trigger)
      const firstContent = document.querySelector('[data-slot="navigation-menu-content"]')!
      const panel = firstContent.closest('[data-slot="navigation-menu-panel"]')
      expect(panel).not.toBeNull()
      fireEvent.click(container.querySelectorAll('button')[1]!)
      await waitFor(() => {
        const guide = document.querySelector(
          '[data-slot="navigation-menu-content"][data-expanded]',
        )!
        expect(guide.textContent).toBe('Server guide')
        expect(guide.closest('[data-slot="navigation-menu-panel"]')).toBe(panel)
      })
      expect(container.querySelector('nav')).toBe(nav)
    },
  )
})
