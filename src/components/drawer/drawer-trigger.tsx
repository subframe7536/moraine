import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Drawer as UiDrawer } from '@subf/ui/drawer'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'

import { useDrawerContext } from './drawer-context'
import { drawerRecipe } from './drawer.recipe'
import type { DrawerT } from './drawer.types'

/**
 * Element that opens the surrounding `Drawer`. Renders a `button`; pass `as` to render another
 * component such as `Button`.
 *
 * @example
 * ```tsx
 * import { Button, Drawer } from 'moraine'
 *
 * <Drawer>
 *   <Drawer.Trigger as={Button}>Open</Drawer.Trigger>
 *   <Drawer.Content title="Details" />
 * </Drawer>
 * ```
 */
export function DrawerTrigger<T extends ValidComponent = 'button'>(
  props: DrawerT.TriggerProps<T>,
): JSX.Element {
  const drawer = useDrawerContext()
  const local = props as DrawerT.TriggerProps
  const rest = omit(props as DrawerT.TriggerProps, ...STYLE_OMIT_KEYS, 'as')
  const {
    slots: { trigger: triggerSlot },
  } = useRecipe(drawerRecipe, local, {
    slot: 'trigger',
    data: {
      trigger: {
        expanded: drawer.open,
        closed: () => !drawer.open(),
        disabled: () => Boolean(local.disabled),
      },
    },
    context: () => drawer.slotOverrides,
  })
  const tag = () => local.as ?? 'button'
  const Root = dynamic<ValidComponent>(tag)

  return (
    <UiDrawer.Trigger
      data-slot="drawer-trigger"
      nativeButton={tag() === 'button'}
      {...triggerSlot}
      {...rest}
      render={local.as ? (uiProps) => <Root {...uiProps} /> : undefined}
    />
  )
}
