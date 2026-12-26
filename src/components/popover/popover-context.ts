import type { Accessor } from 'solid-js'

import { createContextProvider } from '../../shared/create-context-provider'
import type { createTransitionPresence } from '../../shared/transition-presence'

import type { PopoverProps, PopoverT } from './popover.types'

export interface PopoverContextValue {
  options: PopoverProps
  open: Accessor<boolean>
  presence: ReturnType<typeof createTransitionPresence>
  triggerElement: Accessor<HTMLElement | undefined>
  setTriggerElement: (el: HTMLElement | undefined) => void
  contentElement: Accessor<HTMLElement | undefined>
  setContentElement: (el: HTMLElement | undefined) => void
  ownerDocument: Accessor<Document | undefined>
  shouldRestoreFocus: () => boolean
  slotOverrides: { classes?: PopoverT.Classes; styles?: PopoverT.Styles }
}

export const [PopoverProvider, usePopoverContext] =
  /* @__PURE__ */ createContextProvider<PopoverContextValue>('Popover')
