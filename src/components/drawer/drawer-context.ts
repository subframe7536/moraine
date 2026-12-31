import type { Accessor } from 'solid-js'
import { createSignal } from 'solid-js'

import { createContextProvider } from '../../shared/create-context-provider'
import { createContentAnatomy } from '../shared/overlay/content-anatomy'
import type { ResolvedOverlayInitialFocus } from '../shared/overlay/owner-mount'

import type { DrawerT } from './drawer.types'

export interface DrawerContextValue {
  readonly slotOverrides: { classes?: DrawerT.Classes; styles?: DrawerT.Styles }
  readonly open: Accessor<boolean>
  readonly close: () => void
  /** Reports whether content is mounted, so the root skips `onExitComplete` for a never-opened surface. */
  readonly setContentElement?: (element: HTMLElement | undefined) => void
  readonly setTriggerElement?: (element: HTMLElement | undefined) => void
  readonly clearTriggerElement?: (element: HTMLElement) => void
  /**
   * Registers the content's theme-resolved `side`, so swipe direction and snap points follow a
   * theme default side and not only the root `side` prop.
   */
  readonly setContentSide?: (side: Accessor<DrawerT.Variants['side']> | undefined) => void
  id?: string
  side?: DrawerT.Variants['side'] | null
  overlay?: boolean
  closable?: boolean
  closeIcon?: DrawerT.Base['closeIcon']
  handle?: boolean
  translations?: DrawerT.Translations
  transition?: boolean
  mount?: Node
  readonly isSettled?: Accessor<boolean>
  initialFocus?: ResolvedOverlayInitialFocus
  finalFocus?: DrawerT.Base['finalFocus']
  readonly content?: DrawerContentContext
}

export const [DrawerProvider, useOptionalDrawerContext] =
  /* @__PURE__ */ createContextProvider<DrawerContextValue | null>('Drawer', null)

export function useDrawerContext(): DrawerContextValue {
  const context = useOptionalDrawerContext()
  if (!context) {
    throw new TypeError('useDrawerContext must be used within <DrawerProvider />')
  }
  return context
}

export function createDrawerContentRegistration() {
  const registration = createContentAnatomy()
  const [bodyCount, setBodyCount] = createSignal(0)
  const [footerCount, setFooterCount] = createSignal(0)
  return {
    ...registration,
    registerBody: () => {
      setBodyCount((count) => count + 1)
      return () => setBodyCount((count) => count - 1)
    },
    registerFooter: () => {
      setFooterCount((count) => count + 1)
      return () => setFooterCount((count) => count - 1)
    },
    hasBody: () => bodyCount() > 0,
    hasFooter: () => footerCount() > 0,
  }
}

interface DrawerContentContext extends ReturnType<typeof createDrawerContentRegistration> {
  readonly variants: Required<DrawerT.Variants>
}

export function useDrawerContent(): DrawerContentContext {
  const content = useDrawerContext().content
  if (!content) {
    throw new TypeError('useDrawerContent must be used within <Drawer.Content />')
  }
  return content
}
