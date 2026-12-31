import { defineRecipe } from '../../theme/recipe'
import {
  DATA_DISABLED_CLASS,
  DISABLED_CLASS,
  FOCUS_VISIBLE_CLASS,
} from '../../theme/recipe-common.recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'

import type { AccordionStyleSlot } from './accordion.style-types'
export type AccordionDataAttributes = DefineDataAttributes<
  keyof AccordionStyleSlot,
  {
    root: 'disabled'
    item: 'closed' | 'disabled' | 'expanded'
    trigger: 'closed' | 'disabled' | 'expanded'
    trailing: 'expanded'
    content: 'closed' | 'expanded'
  }
>

export const accordionRecipe = /* @__PURE__ */ defineRecipe<
  AccordionStyleSlot,
  never,
  AccordionDataAttributes
>('accordion', {
  base: {
    '--mo-collapsible-content-height': 'var(--accordion-panel-height)',
    root: `flex flex-col w-full divide-border divide-y ${DATA_DISABLED_CLASS}`,
    item: DATA_DISABLED_CLASS,
    header: 'flex',
    trigger: `text-sm font-medium py-3 text-left outline-none border border-transparent rounded-md flex flex-1 min-w-0 w-full items-center justify-between relative ${FOCUS_VISIBLE_CLASS}  ${DISABLED_CLASS} cursor-pointer hover:underline`,
    leading: 'mr-1.5 shrink-0',
    label: 'text-start break-words',
    trailing:
      'text-muted-foreground ml-auto shrink-0 size-4 pointer-events-none transition-transform data-expanded:rotate-180',
    content:
      'text-sm data-closed:h-0 data-closed:overflow-hidden data-closed:animate-accordion-up data-expanded:animate-accordion-down motion-reduce:animate-none',
    body: 'pb-4 pt-0',
  },
})
