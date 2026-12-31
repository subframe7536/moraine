import { createEffect, untrack } from 'solid-js'

import { programmaticOpenChange } from './programmatic-open-change'
import type { OverlayOpenChangeDetails } from './types'

/**
 * The `disabled` contract shared by Popover, Tooltip, HoverCard, DropdownMenu and ContextMenu.
 * While disabled, the content is hidden even when `open` asks for it. When an open overlay
 * becomes disabled, `onOpenChange(false, { reason: 'disabled' })` is called once in both modes
 * and uncontrolled state closes, so re-enabling does not reopen it. The change cannot be canceled.
 */
export function createDisabledClose(options: {
  disabled: () => boolean
  /** The open state the consumer asked for, before `disabled` hides it. */
  requestedOpen: () => boolean
  onOpenChange: () => ((open: boolean, details: OverlayOpenChangeDetails) => void) | undefined
  /** Closes uncontrolled state. Not called for a controlled `open`. */
  closeUncontrolled: () => void
  isControlled: () => boolean
}): void {
  createEffect(
    options.disabled,
    (isDisabled) => {
      if (!isDisabled || !untrack(options.requestedOpen)) {
        return
      }
      untrack(options.onOpenChange)?.(false, programmaticOpenChange('disabled'))
      if (!untrack(options.isControlled)) {
        options.closeUncontrolled()
      }
    },
    { defer: true },
  )
}
