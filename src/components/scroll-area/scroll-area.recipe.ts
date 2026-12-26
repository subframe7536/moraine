import type { JSX } from '@solidjs/web'

import { defineRecipe } from '../../theme/recipe'
import { FOCUS_VISIBLE_RING_CLASS, SCROLLBAR_NONE_CLASS } from '../../theme/recipe-common.recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'

import type { ScrollAreaStyleSlot, ScrollAreaStyleVariants } from './scroll-area.style-types'
/**
 * Scrollbar geometry per axis and `scrollbarWidth`. brace-ui positions the track and sizes the
 * thumb; the padding is the thumb inset it measures, wider on the content side.
 */
export const SCROLL_AREA_SCROLLBAR_CLASS = {
  vertical: {
    normal: 'py-px pe-px ps-0.5 w-2.5',
    thin: 'py-px pe-px ps-0.5 w-2',
  },
  horizontal: {
    normal: 'px-px pb-px pt-0.5 flex-col h-2.5',
    thin: 'px-px pb-px pt-0.5 flex-col h-2',
  },
} as const

/**
 * Viewport mask for the `fade` variant. brace-ui writes the `--scroll-area-overflow-*` distances
 * on the viewport, so the gradients are declared there too.
 */
export const SCROLL_AREA_SHADOW_STYLE: JSX.CSSProperties = {
  'mask-composite': 'intersect',
  'mask-image': 'var(--scroll-area-shadow-y), var(--scroll-area-shadow-x)',
  '--scroll-area-shadow-y':
    'linear-gradient(to bottom, transparent, #000 min(var(--scroll-area-shadow-size), var(--scroll-area-overflow-y-start)), #000 calc(100% - min(var(--scroll-area-shadow-size), var(--scroll-area-overflow-y-end))), transparent)',
  '--scroll-area-shadow-x':
    'linear-gradient(var(--scroll-area-shadow-x-direction, to right), transparent, #000 min(var(--scroll-area-shadow-size), var(--scroll-area-overflow-x-start)), #000 calc(100% - min(var(--scroll-area-shadow-size), var(--scroll-area-overflow-x-end))), transparent)',
}

/** Flat classes that show a scrollbar while brace-ui sets the given state attribute. */
const showWhen = (...states: Array<string>) =>
  states.map((state) => `data-${state}:opacity-100 data-${state}:pointer-events-auto`).join(' ')

export type ScrollAreaDataAttributes = DefineDataAttributes<
  keyof ScrollAreaStyleSlot,
  {
    root: 'orientation'
  }
>

export const scrollAreaRecipe = /* @__PURE__ */ defineRecipe<
  ScrollAreaStyleSlot,
  ScrollAreaStyleVariants,
  ScrollAreaDataAttributes
>('scrollArea', {
  base: {
    root: 'flex flex-col min-h-0 min-w-0 relative',
    viewport: `rounded-[inherit] flex-auto min-h-0 min-w-0 ${FOCUS_VISIBLE_RING_CLASS}`,
    content: '',
    scrollbar: 'flex transition-opacity',
    thumb:
      'rounded-full bg-border flex-1 transition-colors active:bg-muted-foreground/50 hover:bg-muted-foreground/30',
    corner: '',
    '--scroll-area-shadow-size': '40px',
  },
  defaultVariants: {
    orientation: 'vertical',
    scrollbarMode: 'hover',
    scrollbarWidth: 'normal',
    fade: false,
  },
  variants: {
    orientation: {
      vertical: { viewport: 'overflow-x-hidden overflow-y-auto' },
      horizontal: { viewport: 'overflow-x-auto overflow-y-hidden', content: 'min-w-full w-max' },
      both: { viewport: 'overflow-auto', content: 'min-w-full w-max' },
    },
    scrollbarMode: {
      always: { viewport: SCROLLBAR_NONE_CLASS },
      hover: {
        viewport: SCROLLBAR_NONE_CLASS,
        scrollbar: `opacity-0 pointer-events-none ${showWhen('hovering', 'scrolling', 'dragging')}`,
      },
      scroll: {
        viewport: SCROLLBAR_NONE_CLASS,
        scrollbar: `opacity-0 pointer-events-none ${showWhen('scrolling', 'dragging')}`,
      },
      hidden: { viewport: SCROLLBAR_NONE_CLASS },
    },
    fade: {
      true: { viewport: 'rtl:[--scroll-area-shadow-x-direction:to_left]' },
    },
  },
  compoundVariants: [
    {
      variants: { scrollbarMode: 'native', scrollbarWidth: 'thin' },
      viewport: '[scrollbar-width:thin]',
    },
  ],
})
