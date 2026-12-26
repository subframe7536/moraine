import { defineRecipe } from '../../theme/recipe'
import { DISABLED_CLASS, FOCUS_VISIBLE_CLASS } from '../../theme/recipe-common.recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'

import type { TabsStyleSlot, TabsStyleVariants } from './tabs.style-types'
export type TabsDataAttributes = DefineDataAttributes<
  keyof TabsStyleSlot,
  {
    root: 'disabled'
    trigger: 'disabled' | 'selected'
    content: 'selected'
  }
>

export const tabsRecipe = /* @__PURE__ */ defineRecipe<
  TabsStyleSlot,
  TabsStyleVariants,
  TabsDataAttributes
>('tabs', {
  base: {
    root: '',
    list: 'p-1 inline-flex items-center relative',
    indicator:
      'rounded-md transition-[left,top,width,height] absolute motion-reduce:transition-none',
    trigger: `text-muted-foreground font-medium px-2 py-1.5 outline-none rounded-md inline-flex gap-1.5 min-w-0 cursor-pointer transition-colors items-center justify-center relative hover:text-foreground ${FOCUS_VISIBLE_CLASS}  ${DISABLED_CLASS}`,
    leading: 'inline-flex shrink-0 items-center justify-center',
    label: 'truncate',
    content: 'text-sm outline-none w-full',
  },
  defaultVariants: {
    orientation: 'horizontal',
    variant: 'pill',
    size: 'md',
  },
  variants: {
    orientation: {
      horizontal: {
        root: 'flex-col w-full',
        list: 'w-full',
        indicator: 'w-(--active-tab-width) left-(--active-tab-left)',
        trigger: 'flex-1',
      },
      vertical: {
        root: 'flex-row',
        list: 'flex-col h-fit',
        indicator: 'h-(--active-tab-height) top-(--active-tab-top)',
        trigger: 'w-full justify-start',
      },
    },
    variant: {
      pill: {
        list: 'rounded-lg bg-muted',
        indicator: 'border border-border bg-background shadow-surface',
      },
      link: {
        list: 'rounded-none bg-transparent',
        indicator: 'bg-primary',
        trigger: 'data-selected:text-primary',
      },
    },
    size: {
      sm: {
        trigger: 'text-xs',
      },
      md: {
        trigger: 'text-sm',
      },
      lg: {
        trigger: 'text-base',
      },
    },
  },
  compoundVariants: [
    {
      variants: { variant: 'pill', orientation: 'horizontal' },
      indicator: 'inset-y-1',
    },
    {
      variants: { variant: 'pill', orientation: 'vertical' },
      indicator: 'inset-x-1',
    },
    {
      variants: { variant: 'link', orientation: 'horizontal' },
      indicator: 'bottom-0 h-px rounded-full',
    },
    {
      variants: { variant: 'link', orientation: 'vertical' },
      indicator: 'right-0 w-px rounded-full',
    },
  ],
})
