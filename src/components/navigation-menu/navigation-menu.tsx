import type { JSX } from '@solidjs/web'
import { DirectionProvider } from '@subf/ui/direction-provider'
import { NavigationMenu as UiNavigationMenu } from '@subf/ui/navigation-menu'
import type { Ref } from 'solid-js'
import { createEffect, createSignal, onCleanup, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { useLocale } from '../../provider/locale/locale-context'
import { CONTROLLABLE_VALUE_OMIT_KEYS, ROOT_CONTENT_OMIT_KEYS } from '../../shared/omit-keys'
import { createId } from '../../shared/utils'

import { NavigationMenuContent } from './navigation-menu-content'
import { NavigationMenuProvider } from './navigation-menu-context'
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
  const localeDir = useLocale().dir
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
  const id = createId(() => props.id as string | undefined, 'navigation-menu')
  const [uncontrolledValue, setUncontrolledValue] = createSignal<string | null>(
    props.defaultValue ?? null,
  )
  const isControlled = () => props.value !== undefined
  const activeValue = () => (isControlled() ? (props.value ?? null) : uncontrolledValue())
  const disabled = () => Boolean(props.disabled)
  const open = () => !disabled() && activeValue() !== null
  const direction = (): 'ltr' | 'rtl' => {
    const dir = props.dir
    if (dir === 'rtl' || dir === 'ltr') {
      return dir
    }
    return localeDir() ?? 'ltr'
  }

  let actions: UiNavigationMenu.Root.Actions | undefined
  let alive = true
  onCleanup(() => {
    alive = false
  })

  const orientation = () => props.orientation ?? 'horizontal'
  const {
    slots: { root: rootSlot },
    variants,
  } = useRecipe(navigationMenuRecipe, props, {
    data: {
      root: {
        disabled,
        orientation,
      },
    },
  })

  createEffect(disabled, (isDisabled) => {
    if (isDisabled && activeValue() !== null) {
      actions?.close()
    }
  })

  const context = {
    options: props,
    orientation: () => variants.orientation,
    open,
    activeValue,
    disabled,
    close: () => {
      if (alive) {
        actions?.close()
      }
    },
  }

  return (
    <DirectionProvider direction={direction()}>
      <NavigationMenuProvider value={context}>
        <UiNavigationMenu.Root
          value={isControlled() ? (disabled() ? null : props.value) : undefined}
          defaultValue={disabled() ? null : (props.defaultValue ?? null)}
          onValueChange={(nextValue, eventDetails) => {
            const normalized = (nextValue ?? null) as string | null
            if (disabled() && normalized !== null) {
              eventDetails.cancel()
              return
            }
            if (!isControlled()) {
              setUncontrolledValue(normalized)
            }
            props.onValueChange?.(normalized)
          }}
          orientation={variants.orientation}
          delay={props.openDelay ?? 50}
          closeDelay={props.closeDelay ?? 50}
          actionsRef={(nextActions) => {
            actions = nextActions
          }}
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
              <nav
                data-slot="navigation-menu"
                {...rootSlot}
                {...uiRootRest}
                {...rest}
                ref={[uiRootProps.ref as Ref<HTMLElement>, props.ref as Ref<HTMLElement>]}
                id={id()}
              >
                {props.children}
                <NavigationMenuPanel />
              </nav>
            )
          }}
        />
      </NavigationMenuProvider>
    </DirectionProvider>
  )
}

NavigationMenu.List = NavigationMenuList
NavigationMenu.Item = NavigationMenuItem
NavigationMenu.Trigger = NavigationMenuTrigger
NavigationMenu.Content = NavigationMenuContent
NavigationMenu.Link = NavigationMenuLink
