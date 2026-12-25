import { describe, expect, it } from 'vitest'

import { isElement, isHTMLElement, isNode } from './dom'
import { validateOverlayTrigger } from './trigger'
describe('overlay DOM realm', () => {
  it('recognizes foreign HTML roots', () => {
    const iframe = document.createElement('iframe')
    document.body.append(iframe)
    const foreignDocument = iframe.contentDocument!
    try {
      const button = foreignDocument.createElement('button')
      const div = foreignDocument.createElement('div')
      expect(isNode(button)).toBe(true)
      expect(isElement(button)).toBe(true)
      expect(isHTMLElement(button)).toBe(true)
      expect(() => validateOverlayTrigger(button, 'Modal')).not.toThrow()
      expect(() => validateOverlayTrigger(div, 'ContextMenu')).not.toThrow()
    } finally {
      iframe.remove()
    }
  })
})
