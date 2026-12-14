import type { JSX } from '@solidjs/web'
import { NavigationMenu as UiNavigationMenu } from '@subf/ui/navigation-menu'
import type { Ref } from 'solid-js'
import { onCleanup, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { callHandler } from '../../shared/utils'

import { useNavigationMenuContext, useNavigationMenuItemContext } from './navigation-menu-context'
import { navigationMenuRecipe } from './navigation-menu.recipe'
import type { NavigationMenuT } from './navigation-menu.types'

/**
 * Panel of links that opens when the sibling `NavigationMenu.Trigger` of the same
 * `NavigationMenu.Item` is active. It must be placed inside `NavigationMenu.Item`; its content is
 * shown in the menu's shared, animated panel. Renders a `div` with `role="region"`, and arrow
 * keys move focus between its `NavigationMenu.Link` children.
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
 *         <NavigationMenu.Link href="/overview" closeOnSelect>
 *           Overview
 *         </NavigationMenu.Link>
 *         <NavigationMenu.Link href="/pricing" closeOnSelect>
 *           Pricing
 *         </NavigationMenu.Link>
 *       </NavigationMenu.Content>
 *     </NavigationMenu.Item>
 *   </NavigationMenu.List>
 * </NavigationMenu>
 * ```
 */
export function NavigationMenuContent(props: NavigationMenuT.ContentProps): JSX.Element {
  const context = useNavigationMenuContext()
  const item = useNavigationMenuItemContext()
  if (!item) {
    throw new Error('NavigationMenu.Content must be used within NavigationMenu.Item')
  }
  onCleanup(() => {
    queueMicrotask(() => {
      if (item.expanded()) {
        context.close()
      }
    })
  })
  const rest = omit(props, ...STYLE_OMIT_KEYS)
  const { slotWith } = useRecipe(navigationMenuRecipe, props, {
    slot: 'content',
    varsSlot: 'content',
    context: () => ({
      variants: { orientation: context.orientation() },
      classes: context.options.classes,
      styles: context.options.styles,
    }),
  })

  return (
    <UiNavigationMenu.Content
      render={(uiProps, state) => {
        const contentSlot = slotWith('content', {
          data: {
            expanded: () => state.open,
            closed: () => !state.open,
            orientation: context.orientation,
          },
        })
        const uiRest = omit(
          uiProps,
          'children',
          'class',
          'style',
          'ref',
          'data-open',
          'data-closed',
          'data-starting-style',
          'data-ending-style',
          'data-activation-direction',
        )
        return (
          <div
            data-slot="navigation-menu-content"
            {...uiRest}
            {...contentSlot}
            {...rest}
            id={item.contentId()}
            role={rest.role ?? 'region'}
            aria-labelledby={item.triggerId() || undefined}
            aria-hidden={!state.open ? 'true' : undefined}
            tabindex={-1}
            ref={[uiProps.ref as Ref<HTMLDivElement>, props.ref as Ref<HTMLDivElement>]}
            onKeyDown={(event) => {
              callHandler(event, rest.onKeyDown)
              if (!event.defaultPrevented) {
                callHandler(event, uiProps.onKeyDown)
              }
            }}
            onFocus={(event) => {
              callHandler(event, rest.onFocus)
              callHandler(event, uiProps.onFocus)
            }}
            onBlur={(event) => {
              callHandler(event, rest.onBlur)
              callHandler(event, uiProps.onBlur)
            }}
          >
            {props.children}
          </div>
        )
      }}
    />
  )
}
