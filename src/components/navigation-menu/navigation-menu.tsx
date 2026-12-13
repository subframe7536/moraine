import type { JSX } from '@solidjs/web'
import { NavigationMenu as UiNavigationMenu } from '@subf/ui/navigation-menu'
import type { Ref } from 'solid-js'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { CONTROLLABLE_VALUE_OMIT_KEYS, ROOT_CONTENT_OMIT_KEYS } from '../../shared/omit-keys'
import { mergePopperElementProps } from '../shared/overlay/popper'

import { NavigationMenuContent } from './navigation-menu-content'
import {
  NavigationMenuProvider,
  createNavigationMenuState,
  isMousePointer,
} from './navigation-menu-context'
import { NavigationMenuItem } from './navigation-menu-item'
import { NavigationMenuLink } from './navigation-menu-link'
import { NavigationMenuList } from './navigation-menu-list'
import { NavigationMenuPanel } from './navigation-menu-panel'
import { NavigationMenuTrigger } from './navigation-menu-trigger'
import { navigationMenuRecipe } from './navigation-menu.recipe'
import type { NavigationMenuProps } from './navigation-menu.types'
/**
 * Website navigation with direct links and expandable link panels that share one animated
 * surface. Use it for site destinations; use `DropdownMenu` for a menu of actions and `Tabs` for
 * peer panels that stay on the same page. Renders a `nav` landmark (give it an `aria-label` when
 * the page has several) and supports one level of panels. The open item is uncontrolled by
 * default or controlled through `value` and `onValueChange`.
 *
 * @example
 * ```tsx
 * import { NavigationMenu } from 'moraine'

 *
 * <NavigationMenu aria-label="Main navigation">
 *   <NavigationMenu.List>
 *     <NavigationMenu.Item value="products">
 *       <NavigationMenu.Trigger>Products</NavigationMenu.Trigger>
 *       <NavigationMenu.Content>
 *         <NavigationMenu.Link href="/overview">Overview</NavigationMenu.Link>
 *       </NavigationMenu.Content>
 *     </NavigationMenu.Item>
 *     <NavigationMenu.Item>
 *       <NavigationMenu.Link href="/docs">Documentation</NavigationMenu.Link>
 *     </NavigationMenu.Item>
 *   </NavigationMenu.List>
 * </NavigationMenu>
 * ```
 */
export function NavigationMenu(props: NavigationMenuProps): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_CONTENT_OMIT_KEYS,
    ...CONTROLLABLE_VALUE_OMIT_KEYS,
    'id',
    'disabled',
    'orientation',
    'openDelay',
    'closeDelay',
    'placement',
    'align',
    'gutter',
    'shift',
    'overflowPadding',
    'flip',
    'slide',
  )
  const {
    slots: { root: rootSlot },
    variants,
  } = useRecipe(navigationMenuRecipe, props, {
    data: {
      root: {
        disabled: () => props.disabled,
        orientation: () => context.orientation(),
      },
    },
  })
  const context = createNavigationMenuState(props, () => variants.orientation)
  const attributes = mergePopperElementProps<HTMLElement>(
    {
      ref: context.setRootElement,
      onPointerEnter: (event) => {
        if (isMousePointer(event)) {
          context.keepOpen()
        }
      },
      onPointerLeave: (event) => {
        if (isMousePointer(event)) {
          context.scheduleClose(event)
        }
      },
    },
    rest,
  )
  return (
    <UiNavigationMenu.Root
      value={context.activeItem()?.value() ?? null}
      orientation={context.orientation()}
      delay={props.openDelay}
      closeDelay={props.closeDelay}
      render={(uiRootProps) => {
        const uiRootRest = omit(
          uiRootProps,
          'children',
          'class',
          'style',
          'ref',
          'data-open',
          'data-closed',
          'data-nested',
          'data-orientation',
        )
        return (
          <NavigationMenuProvider value={context}>
            <nav
              data-slot="navigation-menu"
              {...rootSlot}
              {...uiRootRest}
              {...attributes}
              ref={[uiRootProps.ref as Ref<HTMLElement>, attributes.ref]}
              id={context.id()}
            >
              {props.children}
              <NavigationMenuPanel />
            </nav>
          </NavigationMenuProvider>
        )
      }}
    />
  )
}

NavigationMenu.List = NavigationMenuList
NavigationMenu.Item = NavigationMenuItem
NavigationMenu.Trigger = NavigationMenuTrigger
NavigationMenu.Content = NavigationMenuContent
NavigationMenu.Link = NavigationMenuLink
