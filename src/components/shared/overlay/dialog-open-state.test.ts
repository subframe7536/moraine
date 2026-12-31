import { createRoot, flush } from 'solid-js'
import { describe, expect, it, vi } from 'vitest'

import { createDialogOpenState } from './dialog-open-state'
import type { OverlayOpenChangeReason } from './types'

interface Details {
  reason: OverlayOpenChangeReason
  cancel: () => void
  readonly isCanceled: boolean
}

function details(reason: OverlayOpenChangeReason): Details {
  let canceled = false
  return {
    reason,
    cancel: () => {
      canceled = true
    },
    get isCanceled() {
      return canceled
    },
  }
}

function setup(
  overrides: {
    open?: boolean
    onOpenChange?: (open: boolean, details: Details) => void
    hasContent?: boolean
    modal?: boolean
  } = {},
) {
  const onExitComplete = vi.fn<() => void>()
  const state = createRoot(() =>
    createDialogOpenState<Details>({
      open: () => overrides.open,
      defaultOpen: () => false,
      onOpenChange: () => overrides.onOpenChange,
      onExitComplete: () => onExitComplete,
      isModal: () => overrides.modal !== false,
      hasContent: () => overrides.hasContent ?? false,
    }),
  )
  return { state, onExitComplete }
}

describe('createDialogOpenState', () => {
  it('applies an uncontrolled change unless onOpenChange cancels it', () => {
    const { state } = setup({
      onOpenChange: (_open, info) => info.reason === 'escape-key' && info.cancel(),
    })
    state.handleOpenChange(true, details('trigger-press'))
    flush()
    expect(state.open()).toBe(true)
    state.handleOpenChange(false, details('escape-key'))
    flush()
    expect(state.open()).toBe(true)
    state.handleOpenChange(false, details('close-press'))
    flush()
    expect(state.open()).toBe(false)
  })

  it('cancels focus-out closes and modal trigger-press closes without notifying', () => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const modal = setup({ onOpenChange })
    modal.state.handleOpenChange(true, details('trigger-press'))
    flush()
    const focusOut = details('focus-out')
    modal.state.handleOpenChange(false, focusOut)
    const press = details('trigger-press')
    modal.state.handleOpenChange(false, press)
    expect(focusOut.isCanceled).toBe(true)
    expect(press.isCanceled).toBe(true)
    expect(onOpenChange).toHaveBeenCalledTimes(1)

    const nonModal = setup({ modal: false, onOpenChange })
    nonModal.state.handleOpenChange(true, details('trigger-press'))
    flush()
    nonModal.state.handleOpenChange(false, details('trigger-press'))
    flush()
    expect(nonModal.state.open()).toBe(false)
  })

  it('reports an exit only for a surface that opened or has no content', () => {
    const forced = setup({ hasContent: true })
    forced.state.handleOpenChangeComplete(false)
    expect(forced.onExitComplete).not.toHaveBeenCalled()
    forced.state.handleOpenChange(true, details('trigger-press'))
    flush()
    forced.state.handleOpenChangeComplete(false)
    expect(forced.onExitComplete).toHaveBeenCalledTimes(1)
    forced.state.handleOpenChangeComplete(false)
    expect(forced.onExitComplete).toHaveBeenCalledTimes(1)

    const unmounted = setup({ hasContent: false })
    unmounted.state.handleOpenChangeComplete(false)
    expect(unmounted.onExitComplete).toHaveBeenCalledTimes(1)
  })

  it('lets onOpenChange veto a close made without brace-ui actions', () => {
    const { state } = setup({ onOpenChange: (open, info) => !open && info.cancel() })
    state.handleOpenChange(true, details('trigger-press'))
    flush()
    state.closeWithoutActions('close-press')
    flush()
    expect(state.open()).toBe(true)

    const free = setup()
    free.state.handleOpenChange(true, details('trigger-press'))
    flush()
    free.state.closeWithoutActions('close-press')
    flush()
    expect(free.state.open()).toBe(false)
  })
})
