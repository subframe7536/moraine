import { defineRecipe } from '../../theme/recipe'
import type { DefineDataAttributes } from '../../theme/style-contract'
import type { AvatarDataAttributes } from '../avatar/avatar.recipe'

import type { AvatarGroupStyleSlot, AvatarGroupStyleVariants } from './avatar-group.style-types'
export type AvatarGroupDataAttributes = DefineDataAttributes<
  keyof AvatarGroupStyleSlot,
  {
    item: AvatarDataAttributes['root']
    image: AvatarDataAttributes['image']
    fallback: AvatarDataAttributes['fallback']
  }
>

export const avatarGroupRecipe = /* @__PURE__ */ defineRecipe<
  AvatarGroupStyleSlot,
  AvatarGroupStyleVariants,
  AvatarGroupDataAttributes
>('avatarGroup', {
  base: {
    root: 'inline-flex flex-row items-center',
    item: 'rounded-full ring-2 ring-background relative z-0 -ms-2 first:ms-0 focus-within:z-10 hover:z-10',
    count:
      'text-muted-foreground font-medium rounded-full bg-muted inline-flex shrink-0 ring-2 ring-background items-center justify-center relative z-0 -ms-2 first:ms-0',
    image: '',
    fallback: '',
    fallbackIcon: '',
    badge: '',
  },
  defaultVariants: { size: 'md' },
  variants: {
    size: {
      sm: { count: 'text-xs size-6' },
      md: { count: 'text-sm size-8' },
      lg: { count: 'text-base size-10' },
    },
  },
})
