import type { ContextMenu as UiContextMenu } from 'brace-ui/context-menu'

import { createContextProvider } from '../../shared/create-context-provider'
import { createId } from '../../shared/utils'

import type { ContextMenuProps } from './context-menu.types'

export function createContextMenu(props: ContextMenuProps) {
  const resolvedId = createId(() => props.id, 'contextmenu')
  const contentId = () => `${resolvedId()}-content`
  let menuActions: UiContextMenu.Root.Actions | undefined
  let triggerElement: HTMLElement | undefined
  let lastCloseReason: string | undefined

  return {
    id: resolvedId,
    contentId,
    get slotOverrides() {
      return { classes: props.classes, styles: props.styles }
    },
    size: () => props.size,
    disabled: () => Boolean(props.disabled),
    mount: () => props.mount ?? undefined,
    placement: () => props.placement ?? 'right',
    align: () => props.align ?? 'start',
    gutter: () => props.gutter ?? 4,
    shift: () => props.shift ?? 4,
    overflowPadding: () => props.overflowPadding ?? 4,
    flip: () => props.flip ?? true,
    slide: () => props.slide ?? true,
    setActions: (actions: UiContextMenu.Root.Actions) => {
      menuActions = actions
    },
    /** Closes the menu through brace-ui so dismissal reasons and exit motion stay consistent. */
    close: () => menuActions?.close(),
    setTriggerElement: (element: HTMLElement | undefined) => {
      triggerElement = element
    },
    setCloseReason: (reason: string | undefined) => {
      lastCloseReason = reason
    },
    /**
     * Focus target after close. brace-ui opens a context menu from a point, so it has no trigger
     * to restore; return the surface unless the close came from a press or focus outside it.
     */
    finalFocus: (): HTMLElement | undefined =>
      lastCloseReason === 'outside-press' || lastCloseReason === 'focus-out'
        ? undefined
        : triggerElement?.isConnected
          ? triggerElement
          : undefined,
  }
}

export type ContextMenuContextValue = ReturnType<typeof createContextMenu>

export const [ContextMenuProvider, useContextMenuContext] =
  /* @__PURE__ */ createContextProvider<ContextMenuContextValue>('ContextMenu')
