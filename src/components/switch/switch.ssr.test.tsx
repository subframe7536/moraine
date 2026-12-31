import { createSignal, flush } from 'solid-js'
import { describe, expect, it } from 'vitest'

import { hydrateFixture } from '../../test-util/ssr-test'

import { Switch } from './switch'
function expectSwitchChecked(element: Element, checked: boolean): void {
  expect(element.getAttribute('aria-checked')).toBe(String(checked))
}

describe('switch SSR Hydration', () => {
  it('hydrates checked conditional content without replacing server nodes', () => {
    const [checked, setChecked] = createSignal(true)

    const { container } = hydrateFixture(
      '/src/components/switch/switch.ssr.fixture.tsx',
      'renderSwitchFixture',
      () => (
        <Switch
          id="ssr-switch"
          checked={checked()}
          label={0}
          description="Server description"
          checkedIcon={<span data-testid="checked-icon">Checked</span>}
        />
      ),
    )

    const serverRoot = container.querySelector('[data-slot="switch"]') as HTMLElement
    const serverTrack = container.querySelector('[data-slot="switch-track"]') as HTMLElement
    const serverInput = container.querySelector('[data-slot="switch-input"]') as HTMLInputElement

    const hydrated = container.querySelectorAll<HTMLInputElement>('[data-slot="switch-input"]')
    expect(hydrated).toHaveLength(1)
    for (const input of hydrated) {
      expect(input.id).toMatch(/-input$/)
      expect(input.classList.contains('peer')).toBe(true)
    }
    expect(serverRoot).not.toBeNull()
    expect(serverTrack).not.toBeNull()
    expect(serverInput).not.toBeNull()
    expectSwitchChecked(serverTrack, true)
    expect(container.querySelector('[data-testid="checked-icon"]')).not.toBeNull()

    flush(() => setChecked(false))
    expectSwitchChecked(serverTrack, false)
    expect(container.querySelector('[data-testid="checked-icon"]')).toBeNull()
  })
})
