import type { Accessor } from 'solid-js'

import { createContextProvider } from '../../shared/create-context-provider'

import type { TooltipProps, TooltipT } from './tooltip.types'

export interface TooltipContextValue {
  options: TooltipProps
  open: Accessor<boolean>
  disabled: Accessor<boolean>
  ownerDocument: Accessor<Document | undefined>
  triggerElement: Accessor<HTMLElement | undefined>
  setTriggerElement: (element: HTMLElement | undefined) => void
  contentElement: Accessor<HTMLElement | undefined>
  setContentElement: (element: HTMLElement | undefined) => void
  slotOverrides: { classes?: TooltipT.Classes; styles?: TooltipT.Styles }
}

export const [TooltipProvider, useTooltipContext] =
  /* @__PURE__ */ createContextProvider<TooltipContextValue>('Tooltip')
