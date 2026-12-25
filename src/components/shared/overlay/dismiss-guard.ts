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

/** Copies the public `{ reason, event }` out of a brace-ui open-change event, leaving `cancel` internal. */
export function toOpenChangeDetails(details: {
  reason: string
  event?: Event
}): OverlayOpenChangeDetails {
  return { reason: details.reason as OverlayOpenChangeReason, event: details.event }
}
