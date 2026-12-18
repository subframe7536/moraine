import { describe, expect, it } from 'vitest'

import { resolveCollisionAvoidance } from './placement'

describe('resolveCollisionAvoidance', () => {
  it('defaults to flipping on the main axis and shifting on the cross axis', () => {
    expect(resolveCollisionAvoidance({})).toEqual({
      side: 'flip',
      align: 'shift',
    })
    expect(resolveCollisionAvoidance({ flip: true, slide: true })).toEqual({
      side: 'flip',
      align: 'shift',
    })
  })

  it('disables main-axis flip and cross-axis shift independently for booleans', () => {
    expect(resolveCollisionAvoidance({ flip: false })).toEqual({
      side: 'none',
      align: 'shift',
    })
    expect(resolveCollisionAvoidance({ slide: false })).toEqual({
      side: 'flip',
      align: 'none',
    })
    expect(resolveCollisionAvoidance({ flip: false, slide: false })).toEqual({
      side: 'none',
      align: 'none',
    })
  })

  it('preserves fallback placement order, per-entry alignment, and slide=false', () => {
    const fallbacks = ['right-end', 'top-start', 'left'] as const
    const resolved = resolveCollisionAvoidance({ flip: fallbacks, slide: false })

    expect(resolved).toEqual({
      side: 'flip',
      align: 'none',
      fallbackPlacements: ['right-end', 'top-start', 'left'],
    })
    expect(resolved.fallbackPlacements).not.toBe(fallbacks)
  })

  it('preserves an empty fallbackPlacements array for flip=[]', () => {
    expect(resolveCollisionAvoidance({ flip: [] })).toEqual({
      side: 'flip',
      align: 'shift',
      fallbackPlacements: [],
    })
  })
})
