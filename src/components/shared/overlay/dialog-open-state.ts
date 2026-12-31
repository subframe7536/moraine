import { createEffect, createSignal, untrack } from 'solid-js'

import type { OverlayOpenChangeDetails, OverlayOpenChangeReason } from './types'

/** The part of brace-ui's `onOpenChange` details that Dialog and Drawer share. */
interface OpenChangeDetails extends OverlayOpenChangeDetails {
  readonly isCanceled: boolean
}

export interface DialogOpenStateOptions {
  open: () => boolean | undefined
  defaultOpen: () => boolean | undefined
  onOpenChange: () => ((open: boolean, details: OpenChangeDetails) => void) | undefined
  onExitComplete: () => (() => void) | undefined
  isModal: () => boolean
  /** Whether content has mounted, so a never-opened surface does not report an exit. */
  hasContent: () => boolean
}

/**
 * Open-state bookkeeping shared by Dialog, Sheet, AlertDialog and Drawer. brace-ui owns the open
 * state, and this mirror only feeds moraine's data attributes and the controlled/uncontrolled
 * split. Every close routes through `onOpenChange(open, details)`.
 */
export function createDialogOpenState<Details extends OpenChangeDetails>(
  options: DialogOpenStateOptions,
) {
  const [uncontrolledOpen, setUncontrolledOpen] = createSignal(
    untrack(() => options.defaultOpen() ?? false),
  )
  const open = () => options.open() ?? uncontrolledOpen()
  let hadOpen = false
  // A surface that opened without a brace-ui change event (`defaultOpen`, a controlled `open`)
  // still owes an exit report.
  createEffect(open, (isOpen) => {
    if (isOpen) {
      hadOpen = true
    }
  })

  function apply(nextOpen: boolean, details: OpenChangeDetails): void {
    options.onOpenChange()?.(nextOpen, details)
    if (!details.isCanceled && options.open() === undefined) {
      setUncontrolledOpen(nextOpen)
    }
  }

  function handleOpenChange(nextOpen: boolean, details: Details): void {
    if (nextOpen) {
      hadOpen = true
    } else {
      // Focus leaving a modal surface never dismisses it. A trigger press on a modal is already
      // handled by the outside press.
      if (details.reason === 'focus-out') {
        details.cancel()
        return
      }
      if (details.reason === 'trigger-press' && options.isModal()) {
        details.cancel()
        return
      }
    }
    apply(nextOpen, details)
  }

  function handleOpenChangeComplete(isOpen: boolean): void {
    if (isOpen) {
      hadOpen = true
    } else if (hadOpen || !untrack(options.hasContent)) {
      hadOpen = false
      options.onExitComplete()?.()
    }
  }

  /**
   * Closes without brace-ui's actions, for a call that arrives before the root has mounted.
   * `details.cancel()` still vetoes the change.
   */
  function closeWithoutActions(reason: OverlayOpenChangeReason): void {
    let canceled = false
    apply(false, {
      reason,
      cancel: () => {
        canceled = true
      },
      get isCanceled() {
        return canceled
      },
    })
  }

  return { open, handleOpenChange, handleOpenChangeComplete, closeWithoutActions }
}
