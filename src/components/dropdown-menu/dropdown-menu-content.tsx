import type { JSX } from '@solidjs/web'
import { Menu as UiMenu } from 'brace-ui/menu'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { useCn } from '../../provider/cn-context'
import { useLocale } from '../../provider/locale/locale-context'
import { mergeUiSlotProps } from '../../shared/merge-ui-slot-props'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { mergeDefinedProps } from '../../shared/utils'
import { OverlayMenuItems } from '../shared/overlay/menu'
import { resolveCollisionAvoidance } from '../shared/overlay/placement'

import { useDropdownMenuContext } from './dropdown-menu-context'
import { dropdownMenuRecipe } from './dropdown-menu.recipe'
import type { DropdownMenuT } from './dropdown-menu.types'

/**
 * Popup list of actions for the surrounding `DropdownMenu`, described by the `items` model: items,
 * groups, separators, checkbox and radio items, and nested submenus. Place it inside
 * `DropdownMenu`; it renders in an overlay when open. Use `headerRender`, `footerRender`, and
 * `itemRender` for custom headers, footers, and item presentation.
 */
export function DropdownMenuContent(props: DropdownMenuT.ContentProps): JSX.Element {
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
  const context = useDropdownMenuContext()

  const merged = mergeDefinedProps(
    { checkedIcon: 'icon-check', expandIcon: 'icon-chevron-right' },
    props,
  )
  const { slots } = useRecipe(dropdownMenuRecipe, props, {
    slot: 'content',
    context: () => ({ variants: { size: context.size?.() }, ...context.slotOverrides }),
  })
  const collisionAvoidance = () =>
    resolveCollisionAvoidance({ flip: context.flip(), slide: context.slide() })

  return (
    <UiMenu.Portal container={context.mount()}>
      <UiMenu.Positioner
        data-slot="dropdown-menu-positioner"
        dir={dir()}
        side={context.placement()}
        align={context.align()}
        sideOffset={context.gutter()}
        alignOffset={context.shift()}
        collisionPadding={context.overflowPadding()}
        collisionAvoidance={collisionAvoidance()}
        class="z-floating"
      >
        <UiMenu.Popup
          data-slot="dropdown-menu-content"
          // User props go to brace-ui, not onto the rendered element, so its composed handlers
          // (`onKeyDown`, `onPointerEnter`, `onPointerLeave`), `id`, and `ref` merge with them.
          {...rest}
          render={(popupProps, state) => (
            <div
              {...popupProps}
              {...mergeUiSlotProps(popupProps, slots.content, cn, { expanded: () => state.open })}
            >
              <OverlayMenuItems
                owner="dropdown-menu"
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
      </UiMenu.Positioner>
    </UiMenu.Portal>
  )
}
