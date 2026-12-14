import type { JSX } from '@solidjs/web'
import { NavigationMenu as UiNavigationMenu } from '@subf/ui/navigation-menu'
import type { Ref } from 'solid-js'
import { createSignal, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { createId } from '../../shared/utils'

import { NavigationMenuItemProvider, useNavigationMenuContext } from './navigation-menu-context'
import type { NavigationMenuItemContextValue } from './navigation-menu-context'
import { navigationMenuRecipe } from './navigation-menu.recipe'
import type { NavigationMenuT } from './navigation-menu.types'

/**
 * One entry of a `NavigationMenu.List`, rendered as an `li`. It holds either a
 * `NavigationMenu.Trigger` with its `NavigationMenu.Content` panel, or a direct
 * `NavigationMenu.Link`. `value` identifies the item for controlled `NavigationMenu` state and is
 * generated when omitted.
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
 *   </NavigationMenu.List>
 * </NavigationMenu>
 * ```
 */
export function NavigationMenuItem(props: NavigationMenuT.ItemProps): JSX.Element {
  const context = useNavigationMenuContext()
  const rest = omit(props, ...STYLE_OMIT_KEYS, 'value', 'disabled')
  const value = createId(() => props.value, 'navigation-menu-item')
  const contentId = createId(undefined, 'navigation-menu-content')
  const [triggerId, setTriggerId] = createSignal('')
  const disabled = () => Boolean(context.disabled() || props.disabled)
  const expanded = () => context.open() && context.activeValue() === value()

  const {
    slots: { item: itemSlot },
  } = useRecipe(navigationMenuRecipe, props, {
    slot: 'item',
    data: {
      item: {
        disabled,
        expanded,
      },
    },
    context: () => ({ classes: context.options.classes, styles: context.options.styles }),
  })

  const item: NavigationMenuItemContextValue = {
    value,
    disabled,
    expanded,
    triggerId,
    setTriggerId,
    contentId,
  }

  return (
    <NavigationMenuItemProvider value={item}>
      <UiNavigationMenu.Item
        value={value()}
        render={(uiProps) => {
          const uiRest = omit(uiProps, 'children', 'class', 'style', 'ref')
          return (
            <li
              data-slot="navigation-menu-item"
              {...itemSlot}
              {...uiRest}
              {...rest}
              ref={[uiProps.ref as Ref<HTMLLIElement>, props.ref as Ref<HTMLLIElement>]}
            >
              {props.children}
            </li>
          )
        }}
      />
    </NavigationMenuItemProvider>
  )
}
