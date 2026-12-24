import { defineRecipe } from '../../theme/recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'
import { overlayMenuRecipeOptions } from '../shared/overlay/menu/menu.recipe'
import type { OverlayMenuDataAttributes } from '../shared/overlay/menu/menu.recipe'
import type { OverlayTriggerDataAttributes } from '../shared/overlay/trigger.recipe'

import type { ContextMenuStyleSlot, ContextMenuStyleVariants } from './context-menu.style-types'
export const CONTEXT_MENU_TRIGGER_CLASS = '[-webkit-touch-callout:none]'
/**
 * brace-ui always renders a full-viewport modal backdrop next to a context menu positioner. Make it
 * transparent to pointers so an outside press reaches the page below, like `DropdownMenu`.
 */
export const CONTEXT_MENU_PORTAL_CLASS = '[&>[data-base-ui-inert]]:pointer-events-none'

export type ContextMenuDataAttributes = DefineDataAttributes<
  keyof ContextMenuStyleSlot,
  {
    trigger: OverlayTriggerDataAttributes
    content: OverlayMenuDataAttributes['content']
    item: OverlayMenuDataAttributes['item']
  }
>

export const contextMenuRecipe = /* @__PURE__ */ defineRecipe<
  ContextMenuStyleSlot,
  ContextMenuStyleVariants,
  ContextMenuDataAttributes
>('contextMenu', {
  ...overlayMenuRecipeOptions,
})
