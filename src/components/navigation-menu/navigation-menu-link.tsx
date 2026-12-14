import type { JSX } from '@solidjs/web'
import { NavigationMenu as UiNavigationMenu } from '@subf/ui/navigation-menu'
import { Show, merge, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { callHandler } from '../../shared/utils'

import { useNavigationMenuContext, useNavigationMenuItemContext } from './navigation-menu-context'
import { navigationMenuRecipe } from './navigation-menu.recipe'
import type { NavigationMenuT } from './navigation-menu.types'

/**
 * Navigation destination, rendered as an `a`. Place it inside `NavigationMenu.Content` or
 * directly inside a `NavigationMenu.Item`. `active` marks the current page with
 * `aria-current="page"`, clicking it closes the open panel unless `closeOnSelect` is `false`, and
 * `linkRender` swaps in a router link component.
 *
 * @example
 * ```tsx
 * import { NavigationMenu } from 'moraine'
 *
 * <NavigationMenu aria-label="Main navigation">
 *   <NavigationMenu.List>
 *     <NavigationMenu.Item>
 *       <NavigationMenu.Link href="/docs" active>
 *         Documentation
 *       </NavigationMenu.Link>
 *     </NavigationMenu.Item>
 *   </NavigationMenu.List>
 * </NavigationMenu>
 * ```
 */
export function NavigationMenuLink(props: NavigationMenuT.LinkProps): JSX.Element {
  const context = useNavigationMenuContext()
  const item = useNavigationMenuItemContext()
  const rest = omit(
    props,
    ...STYLE_OMIT_KEYS,
    'id',
    'active',
    'disabled',
    'closeOnSelect',
    'linkRender',
    'href',
  )
  const disabled = () => Boolean(context.disabled() || item?.disabled() || props.disabled)
  const {
    slots: { link: linkSlot },
  } = useRecipe(navigationMenuRecipe, props, {
    slot: 'link',
    data: {
      link: {
        active: () => props.active,
        disabled,
      },
    },
    context: () => ({ classes: context.options.classes, styles: context.options.styles }),
  })

  const disabledLinkProps = merge(
    rest,
    {
      get id() {
        return props.id
      },
      href: undefined,
      tabindex: -1,
      role: 'link',
      'aria-disabled': 'true' as const,
      get 'aria-current'() {
        return props.active ? ('page' as const) : rest['aria-current']
      },
      'data-slot': 'navigation-menu-link',
      get ref() {
        return props.ref
      },
      onClick: (event: MouseEvent) => {
        event.preventDefault()
      },
    },
    linkSlot,
  ) as NavigationMenuT.LinkRenderProps

  const RenderAnchor = (anchorProps: { linkProps: NavigationMenuT.LinkRenderProps }) => (
    <Show
      when={props.linkRender}
      keyed
      fallback={<a {...anchorProps.linkProps}>{props.children}</a>}
    >
      {(LinkRender) => <LinkRender {...anchorProps.linkProps}>{props.children}</LinkRender>}
    </Show>
  )

  return (
    <Show when={!disabled()} fallback={<RenderAnchor linkProps={disabledLinkProps} />}>
      <UiNavigationMenu.Link
        active={props.active}
        closeOnClick={false}
        render={(uiProps) => {
          const uiRest = omit(
            uiProps,
            'children',
            'class',
            'style',
            'ref',
            'data-active',
            'aria-current',
            'onClick',
            'onFocus',
            'onBlur',
          )
          const linkProps = merge(
            uiRest,
            rest,
            {
              get id() {
                return props.id
              },
              get href() {
                return props.href
              },
              get 'aria-current'() {
                return props.active ? ('page' as const) : rest['aria-current']
              },
              'data-slot': 'navigation-menu-link',
              ref: [uiProps.ref, props.ref],
              onClick: (event: MouseEvent) => {
                callHandler(event, rest.onClick)
                if (!event.defaultPrevented && props.closeOnSelect !== false) {
                  context.close()
                }
              },
              onFocus: (event: FocusEvent) => {
                callHandler(event, rest.onFocus)
                callHandler(event, uiProps.onFocus)
              },
              onBlur: (event: FocusEvent) => {
                callHandler(event, rest.onBlur)
                callHandler(event, uiProps.onBlur)
              },
            },
            linkSlot,
          ) as NavigationMenuT.LinkRenderProps
          return <RenderAnchor linkProps={linkProps} />
        }}
      />
    </Show>
  )
}
