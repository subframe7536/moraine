import { createContextProvider } from '../../shared/create-context-provider'
import { createId } from '../../shared/utils'

import type { ContextMenuProps } from './context-menu.types'

export function createContextMenu(props: ContextMenuProps) {
  const resolvedId = createId(() => props.id, 'contextmenu')
  const contentId = () => `${resolvedId()}-content`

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
  }
}

export type ContextMenuContextValue = ReturnType<typeof createContextMenu>

export const [ContextMenuProvider, useContextMenuContext] =
  /* @__PURE__ */ createContextProvider<ContextMenuContextValue>('ContextMenu')
