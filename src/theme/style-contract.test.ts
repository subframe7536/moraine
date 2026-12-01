import { createSignal, flush } from 'solid-js'
import { describe, expect, expectTypeOf, it } from 'vitest'

import { toDataAttributes } from './style-contract'
import type { DefineDataAttributes } from './style-contract'
describe('style contract helpers', () => {
  it('normalizes static data attribute values and prefixes their names', () => {
    const attributes = toDataAttributes<'truthy' | 'falsy' | 'nil' | 'missing' | 'text' | 'count'>({
      truthy: true,
      falsy: false,
      nil: null,
      missing: undefined,
      text: 'value',
      count: 2,
    })

    expect({ ...attributes }).toEqual({
      'data-truthy': '',
      'data-falsy': undefined,
      'data-nil': undefined,
      'data-missing': undefined,
      'data-text': 'value',
      'data-count': 2,
    })
  })

  it('reads accessor state lazily on every attribute read', () => {
    const [open, setOpen] = createSignal(false)
    const attributes = toDataAttributes<'expanded'>({ expanded: () => open() })

    expect(attributes['data-expanded']).toBeUndefined()
    flush(() => setOpen(true))
    expect(attributes['data-expanded']).toBe('')
  })

  it('forwards getter properties lazily without evaluating during definition', () => {
    const [open, setOpen] = createSignal(false)
    let reads = 0
    const attributes = toDataAttributes<'expanded'>({
      get expanded() {
        reads += 1
        return open()
      },
    })

    expect(reads).toBe(0)
    expect(attributes['data-expanded']).toBeUndefined()
    expect(reads).toBe(1)

    flush(() => setOpen(true))
    expect(attributes['data-expanded']).toBe('')
    expect(reads).toBe(2)
  })

  it('infers camel-case state and exact data attribute keys', () => {
    type OverlayDataAttributes = 'closed' | 'overlay-scroll'
    const attributes = toDataAttributes<OverlayDataAttributes>({
      closed: true,
      overlayScroll: 'auto',
    })

    expectTypeOf(attributes).toHaveProperty('data-closed')
    expectTypeOf(attributes).toHaveProperty('data-overlay-scroll')
    expect(attributes['data-overlay-scroll']).toBe('auto')

    // @ts-expect-error State properties are camel-case rather than kebab-case.
    toDataAttributes<OverlayDataAttributes>({ 'overlay-scroll': true })
    // @ts-expect-error Attribute names must omit the data- prefix.
    toDataAttributes<'data-expanded'>({ dataExpanded: true })
  })

  it('constrains contract targets without erasing attribute unions', () => {
    type ValidContract = DefineDataAttributes<'root' | 'trigger', { root: 'disabled' }>
    const attributes = toDataAttributes<ValidContract['root']>({ disabled: true })
    expect(attributes['data-disabled']).toBe('')

    type InvalidContract = DefineDataAttributes<
      'root',
      // @ts-expect-error Contract keys must be declared slots.
      { content: 'expanded' }
    >
    expectTypeOf<InvalidContract>().toHaveProperty('content')
  })
})
