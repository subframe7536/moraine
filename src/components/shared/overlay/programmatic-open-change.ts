import type { OverlayOpenChangeDetails, OverlayOpenChangeReason } from './types'

/** The part of a brace-ui open-change event that the dismiss guard reads and cancels. */
export interface DismissGuardDetails {
  reason: string
  event?: Event
  cancel: () => void
}

export interface DismissGuardOptions {
  /** Returns `false` to block dismissal by the escape reasons. */
  closeOnEscape: () => boolean | undefined
  /** Returns `false` to block dismissal by the outside reasons. */
  closeOnOutsideClick: () => boolean | undefined
  /** Called after a blocked attempt has been cancelled. */
  onClosePrevented: () => void
  /**
   * Reasons treated as an escape dismissal.
   * @default ['escape-key']
   */
  escapeReasons?: ReadonlyArray<string>
  /**
   * Whether a close request counts as an outside dismissal.
   * @default (details) => details.reason === 'outside-press'
   */
  isOutside?: (details: DismissGuardDetails) => boolean
  /** Runs after a blocked outside attempt is cancelled and before `onClosePrevented`. */
  onOutsideBlocked?: () => void
}

const DEFAULT_ESCAPE_REASONS = ['escape-key'] as const

/**
 * Creates the check shared by overlay roots for a close request from brace-ui `onOpenChange`.
 * The returned function cancels the request and calls `onClosePrevented` when `closeOnEscape` or
 * `closeOnOutsideClick` is `false` for that request, and returns `true` when it did so. Call it
 * only for close requests (`open === false`).
 */
export function createDismissGuard(
  options: DismissGuardOptions,
): (details: DismissGuardDetails) => boolean {
  const escapeReasons = options.escapeReasons ?? DEFAULT_ESCAPE_REASONS
  const isOutside =
    options.isOutside ?? ((details: DismissGuardDetails) => details.reason === 'outside-press')

  return (details) => {
    if (escapeReasons.includes(details.reason) && options.closeOnEscape() === false) {
      details.cancel()
      options.onClosePrevented()
      return true
    }
    if (isOutside(details) && options.closeOnOutsideClick() === false) {
      details.cancel()
      options.onOutsideBlocked?.()
      options.onClosePrevented()
      return true
    }
    return false
  }
}

/** A change request as it reaches `emitOpenChange`: brace-ui's details, or moraine's own. */
export interface OpenChangeRequest {
  reason: string
  event?: Event
  /** Cancels the underlying brace-ui request. Absent for changes moraine starts itself. */
  cancel?: () => void
}

/**
 * Calls the user's `onOpenChange` before the change is committed, with a `cancel` that withdraws
 * it, and returns whether the change should go ahead. A cancelled close also calls
 * `onClosePrevented`, as a close blocked by `closeOnEscape` or `closeOnOutsideClick` does.
 */
export function emitOpenChange(
  open: boolean,
  request: OpenChangeRequest,
  onOpenChange: ((open: boolean, details: OverlayOpenChangeDetails) => void) | undefined,
  onClosePrevented: (() => void) | undefined,
): boolean {
  let cancelled = false
  onOpenChange?.(open, {
    reason: request.reason as OverlayOpenChangeReason,
    event: request.event,
    cancel: () => {
      cancelled = true
      request.cancel?.()
    },
  })
  if (cancelled && !open) {
    onClosePrevented?.()
  }
  return !cancelled
}

/** Details for a change that has nothing to cancel, such as an overlay closing because it got disabled. */
export function programmaticOpenChange(reason: OverlayOpenChangeReason): OverlayOpenChangeDetails {
  return { reason, cancel: () => {} }
}
