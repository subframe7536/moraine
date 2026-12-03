import type { JSX } from '@solidjs/web'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { mergeDefinedProps } from '../../shared/utils'
import { OverlayMenu } from '../shared/overlay/menu'

import { useDropdownMenuContext } from './dropdown-menu-context'
import { dropdownMenuRecipe } from './dropdown-menu.recipe'
import type { DropdownMenuT } from './dropdown-menu.types'
/**
 * Popup list of actions for the surrounding `DropdownMenu`, described by the `items` model: items,
 * groups, separators, checkbox and radio items, and nested submenus. Place it inside
 * `DropdownMenu`; it renders in an overlay when open. Use `headerRender`, `footerRender`, and
 * `itemRender` for custom headers, footers, and item presentation.
 *
 * @example
 * ```tsx
 * import { Button, DropdownMenu } from 'moraine'
 *
 * <DropdownMenu>
 *   <DropdownMenu.Trigger as={Button}>Actions</DropdownMenu.Trigger>
 *   <DropdownMenu.Content
 *     items={[
 *       { label: 'Edit profile' },
 *       { label: 'Billing details' },
 *       { type: 'separator' },
 *       { label: 'Sign out' },
 *     ]}
 *   />
 * </DropdownMenu>
 * ```
 */
export function DropdownMenuContent(props: DropdownMenuT.ContentProps): JSX.Element {
  const rest = omit(
    props,
    ...STYLE_OMIT_KEYS,
    'items',
    'itemRender',
    'headerRender',
    'footerRender',
    'checkedIcon',
    'expandIcon',
  )
  const context = useDropdownMenuContext()

  const merged = mergeDefinedProps(
    { checkedIcon: 'icon-check', expandIcon: 'icon-chevron-right' },
    props,
  )
  const { slots } = useRecipe(dropdownMenuRecipe, props, {
    slot: 'content',
    context: () => ({ variants: { size: context.size?.() }, ...context.slotOverrides }),
  })
  return (
    <OverlayMenu
      elementAttrs={rest}
      {...context.menuProps}
      owner="dropdown-menu"
      slotBinding={(slot) => slots[slot]}
      items={merged.items}
      checkedIcon={merged.checkedIcon}
      expandIcon={merged.expandIcon}
      itemRender={merged.itemRender}
      headerRender={merged.headerRender}
      footerRender={merged.footerRender}
    />
  )
}
