import type { JSX } from '@solidjs/web'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { mergeDefinedProps } from '../../shared/utils'
import { OverlayMenu } from '../shared/overlay/menu'

import { useContextMenuContext } from './context-menu-context'
import { contextMenuRecipe } from './context-menu.recipe'
import type { ContextMenuT } from './context-menu.types'
/**
 * Popup list of actions for the surrounding `ContextMenu`, described by the `items` model: items,
 * groups, separators, checkbox and radio items, and nested submenus. Place it inside `ContextMenu`;
 * it renders in an overlay when open. Use `headerRender`, `footerRender`, and `itemRender` for custom
 * headers, footers, and item presentation.
 *
 * @example
 * ```tsx
 * import { ContextMenu } from 'moraine'
 *
 * <ContextMenu>
 *   <ContextMenu.Trigger>Right-click here</ContextMenu.Trigger>
 *   <ContextMenu.Content
 *     items={[
 *       { label: 'Back' },
 *       { label: 'Reload' },
 *       { type: 'separator' },
 *       { label: 'Forward', disabled: true },
 *     ]}
 *   />
 * </ContextMenu>
 * ```
 */
export function ContextMenuContent(props: ContextMenuT.ContentProps): JSX.Element {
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
  const context = useContextMenuContext()

  const merged = mergeDefinedProps(
    { checkedIcon: 'icon-check', expandIcon: 'icon-chevron-right' },
    props,
  )
  const { slots } = useRecipe(contextMenuRecipe, props, {
    slot: 'content',
    context: () => ({ variants: { size: context.size?.() }, ...context.slotOverrides }),
  })
  return (
    <OverlayMenu
      elementAttrs={rest}
      {...context.menuProps}
      owner="context-menu"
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
