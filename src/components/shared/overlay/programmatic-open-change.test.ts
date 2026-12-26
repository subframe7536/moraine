import { describe, expect, it } from 'vitest'

import { programmaticOpenChange } from './programmatic-open-change'

describe('programmaticOpenChange', () => {
  it('carries the reason and a cancel that does nothing', () => {
    const details = programmaticOpenChange('disabled')
    expect(details.reason).toBe('disabled')
    expect(details.event).toBeUndefined()
    expect(() => details.cancel()).not.toThrow()
  })
})
