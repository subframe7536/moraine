import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { POLYMORPHIC_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'

import { useDialogContent, useDialogContext } from './dialog-context'
import { dialogRecipe } from './dialog.recipe'
import type { DialogT } from './dialog.types'
/**
 * Main content region of a `Dialog`. Place it inside `Dialog.Content`, between the header and
 * `Dialog.Footer`. Renders a `div`; pass `as` to render another element or component.
 *
 * @example
 * ```tsx
 * import { Button, Dialog } from 'moraine'

 *
 * <Dialog>
 *   <Dialog.Trigger as={Button}>Open</Dialog.Trigger>
 *   <Dialog.Content title="Settings">
 *     <Dialog.Body>Preferences</Dialog.Body>
 *   </Dialog.Content>
 * </Dialog>
 * ```
 */
export function DialogBody<T extends ValidComponent = 'div'>(
  props: DialogT.BodyProps<T>,
): JSX.Element {
  const rest = omit(props, ...POLYMORPHIC_OMIT_KEYS)
  const dialog = useDialogContext()
  const content = useDialogContent()
  const {
    slots: { body: bodySlot },
  } = useRecipe(dialogRecipe, props, {
    slot: 'body',
    data: {
      body: {
        header: content.hasHeader,
        footer: content.hasFooter,
        scroll: () => !content.overlayScroll(),
      },
    },
    context: () => ({ variants: content.variants, ...dialog.slotOverrides }),
  })
  const Root = dynamic<ValidComponent>(() => props.as ?? 'div')
  return <Root data-slot="dialog-body" {...bodySlot} {...(rest as Record<string, unknown>)} />
}
