import { describe, expect, it, vi } from 'vitest'

import { createDismissGuard, emitOpenChange } from './dismiss-guard'

function details(reason: string, event?: Event) {
  return { reason, event, cancel: vi.fn<() => void>() }
}

describe('createDismissGuard', () => {
  function setup(
    overrides: Partial<Parameters<typeof createDismissGuard>[0]> & {
      escape?: boolean
      outside?: boolean
    } = {},
  ) {
    const onClosePrevented = vi.fn<() => void>()
    const guard = createDismissGuard({
      closeOnEscape: () => overrides.escape,
      closeOnOutsideClick: () => overrides.outside,
      onClosePrevented,
      ...overrides,
    })
    return { guard, onClosePrevented }
  }

  it('lets every close through when nothing is disabled', () => {
    const { guard, onClosePrevented } = setup()
    const escape = details('escape-key')
    const outside = details('outside-press')
    expect(guard(escape)).toBe(false)
    expect(guard(outside)).toBe(false)
    expect(escape.cancel).not.toHaveBeenCalled()
    expect(outside.cancel).not.toHaveBeenCalled()
    expect(onClosePrevented).not.toHaveBeenCalled()
  })

  it('cancels and reports a blocked escape', () => {
    const { guard, onClosePrevented } = setup({ escape: false })
    const escape = details('escape-key')
    expect(guard(escape)).toBe(true)
    expect(escape.cancel).toHaveBeenCalledTimes(1)
    expect(onClosePrevented).toHaveBeenCalledTimes(1)
    expect(guard(details('outside-press'))).toBe(false)
  })

  it('cancels and reports a blocked outside press, running the hook first', () => {
    const calls: Array<string> = []
    const { guard } = setup({
      outside: false,
      onOutsideBlocked: () => calls.push('hook'),
      onClosePrevented: () => calls.push('prevented'),
    })
    const outside = details('outside-press')
    expect(guard(outside)).toBe(true)
    expect(outside.cancel).toHaveBeenCalledTimes(1)
    expect(calls).toEqual(['hook', 'prevented'])
    expect(guard(details('escape-key'))).toBe(false)
  })

  it('honors custom escape reasons and outside predicates', () => {
    const { guard, onClosePrevented } = setup({
      escape: false,
      outside: false,
      escapeReasons: ['escape-key', 'close-watcher'],
      isOutside: (d) => d.reason === 'focus-out',
    })
    expect(guard(details('close-watcher'))).toBe(true)
    expect(guard(details('focus-out'))).toBe(true)
    expect(guard(details('outside-press'))).toBe(false)
    expect(onClosePrevented).toHaveBeenCalledTimes(2)
  })
})

describe('emitOpenChange', () => {
  it('passes reason and event with a cancel that forwards to the request', () => {
    const event = new Event('keydown')
    const requestCancel = vi.fn<() => void>()
    const onOpenChange = vi.fn<(open: boolean, details: { cancel: () => void }) => void>()
    const proceed = emitOpenChange(
      false,
      { reason: 'escape-key', event, cancel: requestCancel },
      onOpenChange,
      undefined,
    )
    expect(proceed).toBe(true)
    expect(onOpenChange).toHaveBeenCalledWith(false, {
      reason: 'escape-key',
      event,
      cancel: expect.any(Function),
    })
    expect(requestCancel).not.toHaveBeenCalled()
  })

  it('cancels the request and reports a cancelled close', () => {
    const requestCancel = vi.fn<() => void>()
    const onClosePrevented = vi.fn<() => void>()
    const proceed = emitOpenChange(
      false,
      { reason: 'outside-press', cancel: requestCancel },
      (_open, details) => details.cancel(),
      onClosePrevented,
    )
    expect(proceed).toBe(false)
    expect(requestCancel).toHaveBeenCalledTimes(1)
    expect(onClosePrevented).toHaveBeenCalledTimes(1)
  })

  it('does not report a cancelled open as a prevented close', () => {
    const onClosePrevented = vi.fn<() => void>()
    const proceed = emitOpenChange(
      true,
      { reason: 'trigger-press' },
      (_open, details) => details.cancel(),
      onClosePrevented,
    )
    expect(proceed).toBe(false)
    expect(onClosePrevented).not.toHaveBeenCalled()
  })
})
