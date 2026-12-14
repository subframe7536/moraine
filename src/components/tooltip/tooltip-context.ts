import type { Accessor } from 'solid-js'

import { createContextProvider } from '../../shared/create-context-provider'
import type { TransitionPresenceState } from '../../shared/transition-presence'
import type { Coords } from '../shared/overlay/types'

import type { TooltipProps, TooltipT } from './tooltip.types'

export interface TooltipContextValue {
  options: TooltipProps
  id: Accessor<string>
  contentId: Accessor<string>
  open: Accessor<boolean>
  disabled: Accessor<boolean>
  presence: TransitionPresenceState
  ownerDocument: Accessor<Document | undefined>
  triggerElement: Accessor<HTMLElement | undefined>
  setTriggerElement: (element: HTMLElement | undefined) => void
  contentElement: Accessor<HTMLElement | undefined>
  setContentElement: (element: HTMLElement | undefined) => void
  instantMotion: Accessor<boolean>
  initialPosition: Accessor<Coords | undefined>
  scheduleOpen: (fromFocus?: boolean) => void
  scheduleClose: () => void
  dismiss: () => void
  resetPress: () => void
  keepOpen: () => void
  slotOverrides: { classes?: TooltipT.Classes; styles?: TooltipT.Styles }
}

export const [TooltipProvider, useTooltipContext] =
  /* @__PURE__ */ createContextProvider<TooltipContextValue>('Tooltip')
