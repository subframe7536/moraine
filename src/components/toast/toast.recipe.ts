import { defineRecipe } from '../../theme/recipe'
import { FOCUS_VISIBLE_CLASS } from '../../theme/recipe-common.recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'

import type { ToastStyleSlot, ToastStyleVariants } from './toast.style-types'
export const TOAST_PROGRESS_CLASS =
  'bg-primary size-full origin-left animate-toast-progress rtl:origin-right [[data-expanded]_&]:[animation-play-state:paused] motion-reduce:animate-none'

/** Wraps the toast content so brace-ui can watch it for height changes without adding a box. */
export const TOAST_CONTENT_CLASS = 'contents'

export type ToastDataAttributes = DefineDataAttributes<
  keyof ToastStyleSlot,
  {
    item: 'front' | 'behind' | 'bump'
  }
>

export const toastRecipe = /* @__PURE__ */ defineRecipe<
  ToastStyleSlot,
  ToastStyleVariants,
  ToastDataAttributes
>('toast', {
  base: {
    root: 'outline-none max-w-[calc(100vw-2rem)] w-sm pointer-events-none fixed z-floating',
    item: `text-popover-foreground p-4 outline-none will-change-transform border border-border rounded-xl bg-popover flex gap-3 w-full pointer-events-auto select-none shadow-overlay left-0 absolute overflow-hidden touch-none ${FOCUS_VISIBLE_CLASS} duration-400 [height:var(--toast-height,auto)] [scale:max(0.85,calc(1_-_var(--toast-index,0)*0.05))] [transition-property:translate,scale,transform,opacity,height,box-shadow] [translate:0_calc(var(--toast-lift)*var(--toast-index,0)*var(--toast-gap))] z-[calc(100_-_var(--toast-index,0))] data-ending-style:(opacity-0 [translate:0_calc(var(--toast-lift)*-100%)]) data-limited:(opacity-0 pointer-events-none) data-starting-style:(opacity-0 [translate:0_calc(var(--toast-lift)*-100%)]) after:h-[calc(var(--toast-gap)+1px)] after:w-full after:content-[''] motion-reduce:transition-none data-expanded:([scale:1] [translate:0_calc(var(--toast-lift)*(var(--toast-offset-y,0px)_+_var(--toast-index,0)*var(--toast-gap)))]) after:left-0 after:absolute data-bump:animate-toast-bump motion-reduce:animate-none data-[swipe-direction=down]:data-ending-style:([transform:translateY(calc(var(--toast-swipe-movement-y)_+_150%))] [translate:none]) data-[swipe-direction=left]:data-ending-style:([transform:translateX(calc(var(--toast-swipe-movement-x)_-_150%))] [translate:none]) data-[swipe-direction=right]:data-ending-style:([transform:translateX(calc(var(--toast-swipe-movement-x)_+_150%))] [translate:none]) data-[swipe-direction=up]:data-ending-style:([transform:translateY(calc(var(--toast-swipe-movement-y)_-_150%))] [translate:none])`,
    wrapper: 'flex flex-1 flex-col gap-1 min-w-0 overflow-hidden',
    title: 'text-sm text-foreground leading-5 font-medium',
    description: 'text-sm text-muted-foreground leading-normal',
    icon: 'text-base flex shrink-0 size-5 items-center justify-center',
    actions: 'flex shrink-0 gap-2 items-center',
    close: 'text-muted-foreground shrink-0 transition-colors hover:text-foreground',
    action: 'shrink-0',
    cancel: 'shrink-0',
    progress: 'bg-muted h-1 bottom-0 left-0 right-0 absolute overflow-hidden',
  },
  variants: {
    type: {
      success: {
        icon: 'text-success',
      },
      error: {
        icon: 'text-danger',
      },
      warning: {
        icon: 'text-warning',
      },
      info: {
        icon: 'text-info',
      },
      loading: {
        icon: 'text-muted-foreground animate-spin motion-reduce:animate-none',
      },
    },
    size: {
      lg: {
        item: 'flex-wrap items-start',
        actions: 'mt-1 w-full justify-end',
        close: 'end-3.5 top-3.5 absolute',
      },
      md: {
        item: 'items-center',
      },
    },
    variant: {
      invert: {
        item: 'text-background border-transparent bg-foreground',
      },
      default: {
        item: 'text-popover-foreground border-border bg-popover',
      },
    },
    placement: {
      top: {
        root: 'top-4',
        item: 'top-0 after:top-full',
      },
      bottom: {
        root: 'bottom-4',
        item: 'bottom-0 after:bottom-full',
      },
    },
    align: {
      start: {
        root: 'start-4',
      },
      center: {
        root: 'left-1/2 -translate-x-1/2',
      },
      end: {
        root: 'end-4',
      },
    },
  },
  defaultVariants: {
    type: 'default',
    size: 'md',
    variant: 'default',
    placement: 'bottom',
    align: 'end',
  },
})
