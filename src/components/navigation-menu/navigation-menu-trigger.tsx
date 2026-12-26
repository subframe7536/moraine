import { Dynamic } from '@solidjs/web'
import type { JSX } from '@solidjs/web'
import { NavigationMenu as UiNavigationMenu } from 'brace-ui/navigation-menu'
import { createEffect, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { POLYMORPHIC_CONTENT_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import { createId } from '../../shared/utils'
import { Icon } from '../icon'

import { useNavigationMenuContext, useNavigationMenuItemContext } from './navigation-menu-context'
import { navigationMenuRecipe } from './navigation-menu.recipe'
import type { NavigationMenuT } from './navigation-menu.types'

const TRIGGER_HANDLER_KEYS = [
  'onClick',
  'onKeyDown',
  'onKeyUp',
  'onPointerEnter',
  'onPointerDown',
  'onMouseEnter',
  'onMouseLeave',
  'onMouseMove',
  'onFocus',
  'onBlur',
] as const

/**
 * Button that opens the `NavigationMenu.Content` panel of the surrounding `NavigationMenu.Item`
 * on hover, click, or keyboard, and shows a chevron icon after its children. It must be placed
 * inside `NavigationMenu.Item`. Renders a `button`; pass `as` to render another component.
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
export function NavigationMenuTrigger<T extends ValidComponent = 'button'>(
  props: NavigationMenuT.TriggerProps<T>,
): JSX.Element {
  const context = useNavigationMenuContext()
  const item = useNavigationMenuItemContext()
  if (!item) {
    throw new Error('NavigationMenu.Trigger must be used within NavigationMenu.Item')
  }
  const local = props as NavigationMenuT.TriggerProps & { id?: string }
  const rest = omit(
    local,
    ...POLYMORPHIC_CONTENT_OMIT_KEYS,
    'id',
    'disabled',
    ...TRIGGER_HANDLER_KEYS,
  )
  const triggerId = createId(() => local.id, 'navigation-menu-trigger')
  createEffect(triggerId, (id) => {
    item.setTriggerId(id)
  })
  const disabled = () => Boolean(item.disabled() || local.disabled)
  const isNativeButton = () => !local.as || local.as === 'button'

  createEffect(
    () => disabled() && item.expanded(),
    (shouldClose) => {
      if (shouldClose) {
        context.close()
      }
    },
  )

  const { slotWith } = useRecipe(navigationMenuRecipe, local, {
    slot: 'trigger',
    context: () => ({
      variants: { orientation: context.orientation() },
      classes: context.options.classes,
      styles: context.options.styles,
    }),
  })

  return (
    <UiNavigationMenu.Trigger
      disabled={disabled()}
      onClick={local.onClick}
      onKeyDown={local.onKeyDown}
      onKeyUp={local.onKeyUp}
      onPointerEnter={local.onPointerEnter}
      onPointerDown={local.onPointerDown}
      onMouseEnter={local.onMouseEnter}
      onMouseLeave={local.onMouseLeave}
      onMouseMove={local.onMouseMove}
      onFocus={local.onFocus}
      onBlur={local.onBlur}
      nativeButton={isNativeButton()}
      render={(uiProps, state) => {
        const triggerSlot = slotWith('trigger', {
          data: {
            disabled,
            expanded: () => state.open,
          },
        })
        const triggerIconSlot = slotWith('triggerIcon', {
          data: {
            expanded: () => state.open,
          },
        })
        const uiRest = omit(
          uiProps,
          'children',
          'class',
          'style',
          'ref',
          'data-popup-open',
          'data-pressed',
          'data-disabled',
          'aria-controls',
        )
        return (
          <Dynamic
            component={local.as ?? 'button'}
            data-slot="navigation-menu-trigger"
            {...uiRest}
            {...triggerSlot}
            {...(rest as Record<string, unknown>)}
            id={triggerId()}
            disabled={isNativeButton() ? disabled() : undefined}
            aria-haspopup="false"
            aria-controls={state.open ? item.contentId() : undefined}
            ref={[uiProps.ref, local.ref]}
          >
            {local.children}
            <Icon
              name="icon-chevron-down"
              data-slot="navigation-menu-trigger-icon"
              {...triggerIconSlot}
            />
          </Dynamic>
        )
      }}
    />
  )
}
