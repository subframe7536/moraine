import { render, waitFor } from '@solidjs/testing-library'
import { describe, expect, it } from 'vitest'

import { MoraineProvider } from '../../../provider'
import { Dialog } from '../../dialog'
import { Drawer } from '../../drawer'
import { Sheet } from '../../sheet'
import { Toast } from '../../toast'

/** Edge placement uses logical utilities, so it follows `dir` instead of a fixed physical side. */
describe('logical sides in overlays', () => {
  it.each([
    [
      'dialog',
      () => (
        <Dialog open>
          <Dialog.Content title="Title">Body</Dialog.Content>
        </Dialog>
      ),
    ],
    [
      'sheet',
      () => (
        <Sheet open>
          <Sheet.Content title="Title">Body</Sheet.Content>
        </Sheet>
      ),
    ],
    [
      'drawer',
      () => (
        <Drawer open>
          <Drawer.Content title="Title">Body</Drawer.Content>
        </Drawer>
      ),
    ],
  ])('places the %s close button at the inline end', async (name, view) => {
    render(() => <MoraineProvider dir="rtl">{view()}</MoraineProvider>)
    const close = await waitFor(() => {
      const element = document.body.querySelector(`[data-slot="${name}-content-close"]`)
      expect(element).not.toBeNull()
      return element!
    })
    expect(close.classList.contains('end-4')).toBe(true)
    expect(close.classList.contains('right-4')).toBe(false)
    expect(close.closest('[dir]')?.getAttribute('dir')).toBe('rtl')
  })

  it.each([
    ['start', 'start-4'],
    ['end', 'end-4'],
  ] as const)('aligns the toast viewport to the inline %s', (align, expected) => {
    render(() => <Toast id={`align-${align}`} align={align} />)
    const viewport = document.body.querySelector('[data-slot="toast"]')!
    expect(viewport.classList.contains(expected)).toBe(true)
    expect(viewport.className).not.toMatch(/\b(left|right)-4\b/)
  })
})
