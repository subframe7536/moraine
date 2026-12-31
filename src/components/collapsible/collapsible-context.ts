import type { Accessor } from 'solid-js'

import { createContextProvider } from '../../shared/create-context-provider'

import type { CollapsibleT } from './collapsible.types'
export interface CollapsibleContext {
  slotOverrides: { readonly classes?: CollapsibleT.Classes; readonly styles?: CollapsibleT.Styles }
  triggerId: Accessor<string>
  contentId: Accessor<string>
  open: Accessor<boolean>
  disabled: Accessor<boolean>
  transition: Accessor<boolean>
  forceMount: Accessor<boolean>
}

export const [CollapsibleProvider, useCollapsibleContext] =
  /* @__PURE__ */ createContextProvider<CollapsibleContext | null>('Collapsible', null)
