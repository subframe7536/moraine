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

  it.each(FIXTURES)(
    '%s labels resolve to the native control before hydration',
    (name, path, fn) => {
      const root = document.createElement('div')
      root.innerHTML = renderSsrFixture(path, fn)
      const labels = root.querySelectorAll<HTMLLabelElement>('label[for]')
      expect(labels).toHaveLength(name === 'radio-group' ? 3 : 1)
      for (const label of labels) {
        const targets = [...root.querySelectorAll('[id]')].filter(
          (node) => node.id === label.htmlFor,
        )
        expect(targets).toHaveLength(1)
        expect(targets[0]?.matches(name === 'radio-group' ? 'input[type="radio"]' : 'button')).toBe(
          true,
        )
      }
    },
  )
})
