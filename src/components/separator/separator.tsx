import type { JSX } from '@solidjs/web'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { ROOT_STYLE_OMIT_KEYS } from '../../shared/omit-keys'

import { separatorRecipe } from './separator.recipe'
import type { SeparatorProps } from './separator.types'
/**
 * Visible line that divides related regions, rendered as a `div` with `role="separator"`. It is
 * horizontal by default; set `orientation="vertical"` between items in a row. Inside a
 * `ButtonGroup`, use `ButtonGroup.Separator` so orientation follows the group.
 *
 * @example
 * ```tsx
 * import { Separator } from 'moraine'

 *
 * <div class="flex h-6 items-center gap-3">
 *   <span>Docs</span>
 *   <Separator orientation="vertical" />
 *   <span>Blog</span>
 * </div>
 * ```
 */
export function Separator(props: SeparatorProps): JSX.Element {
  const rest = omit(props, ...ROOT_STYLE_OMIT_KEYS, 'orientation')
  const {
    slots: { root: rootSlot },
    variants,
  } = useRecipe(separatorRecipe, props, {
    data: {
      root: {
        orientation: () => orientation(),
      },
    },
  })
  const orientation = (): 'horizontal' | 'vertical' => variants.orientation

  return (
    <div
      data-slot="separator"
      role="separator"
      aria-orientation={orientation()}
      {...rootSlot}
      {...rest}
    />
  )
}
