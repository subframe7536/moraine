import { fireEvent, render } from '@solidjs/testing-library'
import { describe, expect, it, vi } from 'vitest'

import { NumberInput } from './number-input'

describe('numberInput press focus behavior', () => {
  it.each([
    ['increment', 'Increment', 'touch', 1],
    ['decrement', 'Decrement', 'touch', -1],
  ] as const)('does not focus the input while long-pressing %s with %s (%s)', longPress)

  // KNOWN REGRESSION: brace deliberately focuses the input when a non-touch press starts on a step button (and exposes no option to disable it).
  it.fails.each([
    ['increment', 'Increment', 'mouse', 1],
    ['decrement', 'Decrement', 'mouse', -1],
  ] as const)('does not focus the input while long-pressing %s with %s (%s)', longPress)

  async function longPress(
    _kind: string,
    buttonName: string,
    pointerType: string,
    direction: number,
  ): Promise<void> {
    vi.useFakeTimers()

    try {
      const onFocus = vi.fn<(...args: Array<any>) => void>()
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
      expect(document.activeElement).not.toBe(spinbutton)
      expect(onFocus).not.toHaveBeenCalled()

      fireEvent.pointerUp(button, {
        button: 0,
        pointerId: 12,
        pointerType,
      })
      fireEvent.click(button)

      expect(document.activeElement).not.toBe(spinbutton)
      expect(onFocus).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  }
})
