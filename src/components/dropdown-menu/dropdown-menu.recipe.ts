import { defineRecipe } from '../../theme/recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'
import { overlayMenuBase, overlayMenuRecipeOptions } from '../shared/overlay/menu/menu.recipe'
import type { OverlayMenuDataAttributes } from '../shared/overlay/menu/menu.recipe'
import { OVERLAY_TRIGGER_CLASS } from '../shared/overlay/trigger.recipe'
import type { OverlayTriggerDataAttributes } from '../shared/overlay/trigger.recipe'

import type { DropdownMenuStyleSlot, DropdownMenuStyleVariants } from './dropdown-menu.style-types'
export type DropdownMenuDataAttributes = DefineDataAttributes<
  keyof DropdownMenuStyleSlot,
  {
    trigger: OverlayTriggerDataAttributes
    content: OverlayMenuDataAttributes['content']
    item: OverlayMenuDataAttributes['item']
  }
>

export const dropdownMenuRecipe = /* @__PURE__ */ defineRecipe<
  DropdownMenuStyleSlot,
  DropdownMenuStyleVariants,
  DropdownMenuDataAttributes
>('dropdownMenu', {
  ...overlayMenuRecipeOptions,
  base: {
    ...overlayMenuBase,
    trigger: OVERLAY_TRIGGER_CLASS,
  },
})
