import type { Accessor } from 'solid-js'

import { createContextProvider } from '../../shared/create-context-provider'
import type { Orientation } from '../../theme/style-types'

import type { NavigationMenuProps } from './navigation-menu.types'

export interface NavigationMenuContextValue {
  options: NavigationMenuProps
  orientation: Accessor<Orientation>
  open: Accessor<boolean>
  activeValue: Accessor<string | null>
  disabled: Accessor<boolean>
  /** Resolved text direction, for the portaled panel that sits outside the root's subtree. */
  direction: Accessor<'ltr' | 'rtl'>
  /** Body of the root's document when it differs from the page's, otherwise `undefined`. */
  portalContainer: Accessor<HTMLElement | undefined>
  close: () => void
}

export interface NavigationMenuItemContextValue {
  value: Accessor<string>
  disabled: Accessor<boolean>
  expanded: Accessor<boolean>
  triggerId: Accessor<string>
  setTriggerId: (id: string) => void
  contentId: Accessor<string>
}

export const [NavigationMenuProvider, useNavigationMenuContext] =
  /* @__PURE__ */ createContextProvider<NavigationMenuContextValue>('NavigationMenu')

export const [NavigationMenuItemProvider, useNavigationMenuItemContext] =
  /* @__PURE__ */ createContextProvider<NavigationMenuItemContextValue | null>(
    'NavigationMenuItem',
    null,
  )
