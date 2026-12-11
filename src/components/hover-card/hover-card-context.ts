import type { Accessor } from 'solid-js'
import { createContext, useContext } from 'solid-js'

import type { TransitionPresenceState } from '../../shared/transition-presence'

import type { HoverCardProps, HoverCardT } from './hover-card.types'

export interface HoverCardContextValue {
  options: HoverCardProps
  id: Accessor<string>
  open: Accessor<boolean>
  disabled: Accessor<boolean>
  presence: TransitionPresenceState
  instantMotion: Accessor<boolean>
  activeValue: Accessor<string | undefined>
  closeFromChild?: () => void
  readonly slotOverrides: { classes?: HoverCardT.Classes; styles?: HoverCardT.Styles }
}

const HoverCardContext = createContext<HoverCardContextValue | null>(null)

export const HoverCardProvider = HoverCardContext

export function useHoverCardContext(): HoverCardContextValue | undefined {
  return useContext(HoverCardContext) ?? undefined
}
