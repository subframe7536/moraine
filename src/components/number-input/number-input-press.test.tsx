import { fireEvent, render } from '@solidjs/testing-library'
import { describe, expect, it, vi } from 'vitest'

import { NumberInput } from './number-input'

describe('numberInput press focus behavior', () => {
  it.each([
    ['Increment', 'touch', 1],
    ['Decrement', 'touch', -1],
    ['Increment', 'mouse', 1],
    ['Decrement', 'mouse', -1],
  ] as const)('handles focus during a long press on %s with %s', longPress)

  async function longPress(
    buttonName: string,
    pointerType: string,
    direction: number,
  ): Promise<void> {
    vi.useFakeTimers()

    try {
      const onFocus = vi.fn<() => void>()
      const screen = render(() => (
        <NumberInput defaultValue={5} onFocus={onFocus} repeat={{ pointerTypes: 'all' }} />
      ))
      const spinbutton = screen.getByRole<HTMLInputElement>('spinbutton')
      const button = screen.getByRole<HTMLButtonElement>('button', { name: buttonName })

      fireEvent.pointerDown(button, {
        button: 0,
        pointerId: 12,
        pointerType,
      })
      await vi.advanceTimersByTimeAsync(620)

      expect(Number(spinbutton.value) * direction).toBeGreaterThan(5 * direction)
      expect(document.activeElement === spinbutton).toBe(pointerType === 'mouse')
      expect(onFocus).toHaveBeenCalledTimes(pointerType === 'mouse' ? 1 : 0)

      fireEvent.pointerUp(button, {
        button: 0,
        pointerId: 12,
        pointerType,
      })
      fireEvent.click(button, { detail: 1, pointerId: 12, pointerType })

      expect(document.activeElement === spinbutton).toBe(pointerType === 'mouse')
      expect(onFocus).toHaveBeenCalledTimes(pointerType === 'mouse' ? 1 : 0)
    } finally {
      vi.useRealTimers()
    }
  }
})
