import type { JSX } from '@solidjs/web'
import { ContextMenu as UiContextMenu } from 'brace-ui/context-menu'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { useCn } from '../../provider/cn-context'
import { useLocale } from '../../provider/locale/locale-context'
import { mergeUiSlotProps } from '../../shared/merge-ui-slot-props'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { callHandler, mergeDefinedProps } from '../../shared/utils'
import { OverlayMenuItems } from '../shared/overlay/menu'
import { resolveCollisionAvoidance } from '../shared/overlay/placement'

import { useContextMenuContext } from './context-menu-context'
import { contextMenuRecipe } from './context-menu.recipe'
import type { ContextMenuT } from './context-menu.types'

/**
 * Popup list of actions for the surrounding `ContextMenu`, described by the `items` model: items,
 * groups, separators, checkbox and radio items, and nested submenus. Place it inside `ContextMenu`;
 * it renders in an overlay when open. Use `headerRender`, `footerRender`, and `itemRender` for custom
 * headers, footers, and item presentation.
 */
export function ContextMenuContent(props: ContextMenuT.ContentProps): JSX.Element {
  const cn = useCn()
  const { dir } = useLocale()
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
  const collisionAvoidance = () =>
    resolveCollisionAvoidance({ flip: context.flip(), slide: context.slide() })

  return (
    <UiContextMenu.Portal container={context.mount()}>
      <UiContextMenu.Positioner
        data-slot="context-menu-positioner"
        dir={dir()}
        side={context.placement()}
        align={context.align()}
        sideOffset={context.gutter()}
        alignOffset={context.shift()}
        collisionPadding={context.overflowPadding()}
        collisionAvoidance={collisionAvoidance()}
        class="z-floating"
      >
        <UiContextMenu.Popup
          data-slot="context-menu-content"
          // User props go to brace-ui, not onto the rendered element, so its composed handlers
          // (`onKeyDown`, `onPointerEnter`, `onPointerLeave`), `id`, and `ref` merge with them.
          {...rest}
          // A 1-argument getter: `undefined` skips focus restoration.
          finalFocus={(_closeType: unknown) => context.finalFocus()}
          onContextMenu={(event: MouseEvent) => {
            callHandler(event, props.onContextMenu)
            // A secondary press on the open menu dismisses it instead of opening the native menu.
            event.preventDefault()
            event.stopPropagation()
            context.close()
          }}
          render={(popupProps, state) => (
            <div
              {...popupProps}
              {...mergeUiSlotProps(popupProps, slots.content, cn, { expanded: () => state.open })}
            >
              <OverlayMenuItems
                owner="context-menu"
                items={merged.items}
                slotBinding={(slot) => slots[slot]}
                mount={context.mount()}
                collisionAvoidance={collisionAvoidance()}
                collisionPadding={context.overflowPadding()}
                checkedIcon={merged.checkedIcon}
                expandIcon={merged.expandIcon}
                itemRender={merged.itemRender}
                headerRender={merged.headerRender}
                footerRender={merged.footerRender}
              />
            </div>
          )}
        />
      </UiContextMenu.Positioner>
    </UiContextMenu.Portal>
  )
}
