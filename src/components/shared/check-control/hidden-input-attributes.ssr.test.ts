import { describe, expect, it } from 'vitest'

import { renderSsrFixture } from '../../../test-util/ssr-test'

const FIXTURES = [
  ['checkbox', '/src/components/checkbox/checkbox.ssr.fixture.tsx', 'renderCheckboxFixture'],
  ['switch', '/src/components/switch/switch.ssr.fixture.tsx', 'renderSwitchFixture'],
  [
    'radio-group',
    '/src/components/radio-group/radio-group.ssr.fixture.tsx',
    'renderRadioGroupFixture',
  ],
] as const

function serverInputs(markup: string): Array<string> {
  return markup.match(/<input\b[^>]*>/g) ?? []
}

describe('check control hidden input in server markup', () => {
  it.each(FIXTURES)('%s renders brace-ui hidden inputs that are aria-hidden', (_name, path, fn) => {
    const inputs = serverInputs(renderSsrFixture(path, fn))
    expect(inputs.length).toBeGreaterThan(0)
    for (const input of inputs) {
      expect(input).toContain('aria-hidden="true"')
      expect(input).toContain('tabindex="-1"')
    }
  })

  // brace-ui gap: the Checkbox, Switch and Radio roots render their hidden input with no prop
  // that forwards `id`, `class` or `data-*`, and refs do not run on the server. Moraine can only
  // add `id`, `data-slot` and `peer` after hydration (`useHiddenInputAttributes`). Repro:
  // `renderToString(() => <Switch />)` and read the `<input>`. Remove `.fails` once brace-ui
  // forwards input attributes.
  it.fails.each(FIXTURES)('%s server markup includes id, data-slot and peer', (_name, path, fn) => {
    for (const input of serverInputs(renderSsrFixture(path, fn))) {
      expect(input).toMatch(/\bid="/)
      expect(input).toMatch(/data-slot="[a-z-]+-input"/)
      expect(input).toMatch(/class="[^"]*\bpeer\b/)
    }
  })
})
