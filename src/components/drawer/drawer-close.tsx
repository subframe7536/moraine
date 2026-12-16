import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Drawer as UiDrawer } from 'brace-ui/drawer'
import { omit } from 'solid-js'

import type { ValidComponent } from '../../shared/types'

import type { DrawerT } from './drawer.types'

/**
 * Control that closes the surrounding `Drawer`. Place it inside `Drawer.Content` (or anywhere under
 * the `Drawer` root). Renders a `button`; pass `as` to render another component such as `Button`.
 * It is separate from the automatic corner close button that `closable` on the root controls.
 *
 * @example
 * ```tsx
 * import { Button, Drawer } from 'moraine'
 *
 * <Drawer>
 *   <Drawer.Trigger as={Button}>Open</Drawer.Trigger>
 *   <Drawer.Content title="Details">
 *     <Drawer.Close as={Button}>Cancel</Drawer.Close>
 *   </Drawer.Content>
 * </Drawer>
 * ```
 */
export function DrawerClose<T extends ValidComponent = 'button'>(
  props: DrawerT.CloseProps<T>,
): JSX.Element {
  const local = props as DrawerT.CloseProps
  const rest = omit(props as DrawerT.CloseProps, 'as')
  const tag = () => local.as ?? 'button'
  const Root = dynamic<ValidComponent>(tag)

  return (
    <UiDrawer.Close
      data-slot="drawer-close"
      nativeButton={tag() === 'button'}
      {...(rest as Record<string, unknown>)}
      render={local.as ? (uiProps) => <Root {...uiProps} /> : undefined}
    />
  )
}
