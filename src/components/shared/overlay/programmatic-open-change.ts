import type { OverlayOpenChangeDetails, OverlayOpenChangeReason } from './types'

/** Details for a change that has nothing to cancel, such as an overlay closing because it got disabled. */
export function programmaticOpenChange(reason: OverlayOpenChangeReason): OverlayOpenChangeDetails {
  return { reason, cancel: () => {} }
}
