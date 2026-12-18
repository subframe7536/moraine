import { createContextProvider } from '../../shared/create-context-provider'
import { createId } from '../../shared/utils'

import type { DropdownMenuProps } from './dropdown-menu.types'

export function createDropdownMenu(props: DropdownMenuProps) {
  const resolvedId = createId(() => props.id, 'dropdownmenu')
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
    placement: () => props.placement ?? 'bottom',
    align: () => props.align ?? 'start',
    gutter: () => props.gutter ?? 4,
    shift: () => props.shift ?? 0,
    overflowPadding: () => props.overflowPadding ?? 4,
    flip: () => props.flip ?? true,
    slide: () => props.slide ?? true,
  }
}

export type DropdownMenuContextValue = ReturnType<typeof createDropdownMenu>

export const [DropdownMenuProvider, useDropdownMenuContext] =
  /* @__PURE__ */ createContextProvider<DropdownMenuContextValue>('DropdownMenu')
