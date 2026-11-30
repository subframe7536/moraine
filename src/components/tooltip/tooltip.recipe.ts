import { defineRecipe } from '../../theme/recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'
import { POPPER_SIDE_CLASS } from '../shared/overlay/popper.recipe'
import type { OverlayTriggerDataAttributes } from '../shared/overlay/trigger.recipe'

import type { TooltipStyleSlot, TooltipStyleVariants } from './tooltip.style-types'
export const TOOLTIP_POSITIONER_CLASS = 'motion-reduce:transition-none'
/** Slides the positioner from the previous tooltip while instant motion is active. */
export const TOOLTIP_INSTANT_POSITIONER_CLASS = `${TOOLTIP_POSITIONER_CLASS} motion-safe:data-positioned:transition-transform`

export type TooltipDataAttributes = DefineDataAttributes<
  keyof TooltipStyleSlot,
  {
    trigger: OverlayTriggerDataAttributes
    content: 'closed' | 'expanded' | 'instant-motion' | 'side' | 'align'
  }
>

export const tooltipRecipe = /* @__PURE__ */ defineRecipe<
  TooltipStyleSlot,
  TooltipStyleVariants,
  TooltipDataAttributes
>('tooltip', {
  base: {
    trigger: '',
    content: `text-xs px-1.5 py-0.5 outline-none rounded-md flex gap-1 max-w-xs w-fit origin-(--mo-popper-content-transform-origin) items-center z-floating ${POPPER_SIDE_CLASS} data-closed:(animate-mo-exit exit-opacity-0 exit-scale-95) data-expanded:(animate-mo-enter enter-opacity-0 enter-scale-95) motion-reduce:animate-none data-instant-motion:data-closed:animate-none data-instant-motion:data-expanded:animate-none`,
    text: 'leading-4 text-pretty',
    kbds: 'rounded-sm relative z-floating isolate',
  },
  defaultVariants: {
    variant: 'default',
  },
  variants: {
    variant: {
      invert: { content: 'text-background bg-foreground' },
      default: {
        content: 'text-foreground border border-border bg-background shadow-overlay',
      },
    },
  },
})
