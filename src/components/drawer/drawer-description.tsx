import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { POLYMORPHIC_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import { useRegisteredContentId } from '../shared/overlay/content-anatomy'

import { useDrawerContent, useDrawerContext } from './drawer-context'
import { drawerRecipe } from './drawer.recipe'
import type { DrawerT } from './drawer.types'
/**
 * Supporting text of the surrounding `Drawer.Content`; its `id` is wired to the surface's
 * `aria-describedby`. Place it inside `Drawer.Content`, usually within `Drawer.Header` below
 * `Drawer.Title`. Renders a `p` by default; pass `as` to change the element.
 *
 * @example
 * ```tsx
 * import { Button, Drawer } from 'moraine'
 *
 * <Drawer>
 *   <Drawer.Trigger as={Button}>Open</Drawer.Trigger>
 *   <Drawer.Content>
 *     <Drawer.Header>
 *       <Drawer.Title>Settings</Drawer.Title>
 *       <Drawer.Description>Update your account.</Drawer.Description>
 *     </Drawer.Header>
 *   </Drawer.Content>
 * </Drawer>
 * ```
 */
export function DrawerDescription<T extends ValidComponent = 'p'>(
  props: DrawerT.DescriptionProps<T>,
): JSX.Element {
  const rest = omit(props, ...POLYMORPHIC_OMIT_KEYS, 'id')
  const drawer = useDrawerContext()
  const content = useDrawerContent()
  const id = useRegisteredContentId(() => props.id, content.registerDescription)
  const {
    slots: { description: descriptionSlot },
  } = useRecipe(drawerRecipe, props, {
    slot: 'description',
    context: () => ({ variants: content.variants, ...drawer.slotOverrides }),
  })
  const Root = dynamic<ValidComponent>(() => props.as ?? 'p')
  return (
    <Root
      data-slot="drawer-description"
      {...descriptionSlot}
      {...(rest as Record<string, unknown>)}
      id={id()}
    />
  )
}
