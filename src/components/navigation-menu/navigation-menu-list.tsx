import type { JSX } from '@solidjs/web'
import { NavigationMenu as UiNavigationMenu } from '@subf/ui/navigation-menu'
import type { Ref } from 'solid-js'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'

import { useNavigationMenuContext } from './navigation-menu-context'
import { navigationMenuRecipe } from './navigation-menu.recipe'
import type { NavigationMenuT } from './navigation-menu.types'

/**
 * Top-level list of `NavigationMenu.Item` entries, rendered as a `ul`. Place it directly inside
 * `NavigationMenu`.
 *
 * @example
 * ```tsx
 * import { NavigationMenu } from 'moraine'
 *
 * <NavigationMenu aria-label="Main navigation">
 *   <NavigationMenu.List>
 *     <NavigationMenu.Item>
 *       <NavigationMenu.Link href="/docs">Documentation</NavigationMenu.Link>
 *     </NavigationMenu.Item>
 *   </NavigationMenu.List>
 * </NavigationMenu>
 * ```
 */
export function NavigationMenuList(props: NavigationMenuT.ListProps): JSX.Element {
  const context = useNavigationMenuContext()
  const rest = omit(props, ...STYLE_OMIT_KEYS)
  const {
    slots: { list: listSlot },
  } = useRecipe(navigationMenuRecipe, props, {
    slot: 'list',
    data: { list: { orientation: context.orientation } },
    context: () => ({
      variants: { orientation: context.orientation() },
      classes: context.options.classes,
      styles: context.options.styles,
    }),
  })
  return (
    <UiNavigationMenu.List
      render={(uiProps) => {
        const uiRest = omit(uiProps, 'children', 'class', 'style', 'ref', 'data-open')
        return (
          <ul
            data-slot="navigation-menu-list"
            {...listSlot}
            {...uiRest}
            {...rest}
            ref={[uiProps.ref as Ref<HTMLUListElement>, props.ref as Ref<HTMLUListElement>]}
          >
            {props.children}
          </ul>
        )
      }}
    />
  )
}
