import { defineRecipe } from '../../theme/recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'

import type { PaginationStyleSlot, PaginationStyleVariants } from './pagination.style-types'
export type PaginationDataAttributes = DefineDataAttributes<
  keyof PaginationStyleSlot,
  {
    prev: 'disabled' | 'loading' | 'text'
    item: 'current' | 'disabled' | 'loading'
    next: 'disabled' | 'loading' | 'text'
    listItem: 'ellipsis'
    ellipsis: 'ellipsis'
  }
>

export const paginationRecipe = /* @__PURE__ */ defineRecipe<
  PaginationStyleSlot,
  PaginationStyleVariants,
  PaginationDataAttributes
>('pagination', {
  base: {
    root: 'mx-auto flex w-full justify-center',
    list: 'flex gap-1 items-center justify-center',
    listItem: 'flex items-center justify-center',
    item: 'outline-none',
    prev: 'data-text:ps-2!',
    next: 'data-text:pe-2!',
    ellipsis: '',
    controlLabel: 'max-sm:sr-only',
  },
  defaultVariants: {
    size: 'md',
    variant: 'ghost',
    activeVariant: 'outline',
    controlVariant: 'ghost',
    tone: 'neutral',
  },
  variants: {
    size: {
      sm: {
        listItem: 'data-ellipsis:size-7',
        ellipsis: 'text-sm',
      },
      md: {
        listItem: 'data-ellipsis:size-8',
        ellipsis: 'text-sm',
      },
      lg: {
        listItem: 'data-ellipsis:size-9',
        ellipsis: 'text-base',
      },
    },
  },
})
