import type { JSX } from '@solidjs/web'
import { NavigationMenu as UiNavigationMenu } from 'brace-ui/navigation-menu'
import { omit } from 'solid-js'

import { uiDataAttrs } from '../../shared/merge-ui-slot-props'
import { callHandler } from '../../shared/utils'
import { resolveCollisionAvoidance } from '../shared/overlay/placement'

import { useNavigationMenuContext } from './navigation-menu-context'
import {
  NAVIGATION_MENU_PANEL_CLASS,
  NAVIGATION_MENU_POSITIONER_CLASS,
} from './navigation-menu.recipe'

/** One persistent surface owns positioning and size transitions for every item. */
export function NavigationMenuPanel(): JSX.Element {
  const context = useNavigationMenuContext()
  const collisionAvoidance = () => resolveCollisionAvoidance(context.options)

  return (
    <UiNavigationMenu.Portal>
      <UiNavigationMenu.Positioner
        side={context.options.placement ?? 'bottom'}
        align={context.options.align ?? 'center'}
        sideOffset={context.options.gutter ?? 8}
        alignOffset={context.options.shift ?? 0}
        collisionPadding={context.options.overflowPadding ?? 4}
        collisionAvoidance={collisionAvoidance()}
        render={(posProps, state) => {
          const posRest = omit(posProps, 'data-open', 'data-closed')
          return (
            <div
              data-slot="navigation-menu-positioner"
              {...uiDataAttrs({ expanded: () => state.open, closed: () => !state.open })}
              {...posRest}
              class={NAVIGATION_MENU_POSITIONER_CLASS}
              onPointerEnter={(event: PointerEvent) => {
                if (!event.pointerType || event.pointerType === 'mouse') {
                  callHandler(event, posProps.onMouseEnter)
                }
              }}
              onPointerLeave={(event: PointerEvent) => {
                if (!event.pointerType || event.pointerType === 'mouse') {
                  callHandler(event, posProps.onMouseLeave)
                }
              }}
            />
          )
        }}
      >
        <UiNavigationMenu.Popup
          render={(popupProps, state) => {
            const popupRest = omit(popupProps, 'data-open', 'data-closed', 'children')
            return (
              <div
                data-slot="navigation-menu-panel"
                {...uiDataAttrs({ expanded: () => state.open, closed: () => !state.open })}
                {...popupRest}
                class={NAVIGATION_MENU_PANEL_CLASS}
              >
                <UiNavigationMenu.Viewport class="size-full relative overflow-hidden" />
              </div>
            )
          }}
        />
      </UiNavigationMenu.Positioner>
    </UiNavigationMenu.Portal>
  )
}
