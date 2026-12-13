import type { JSX } from '@solidjs/web'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import { BaseDialog } from '../shared/overlay/dialog/base-dialog'

import { useSheetContext } from './sheet-context'
import { sheetRecipe } from './sheet.recipe'
import type { SheetT } from './sheet.types'
/**
 * Element that opens the surrounding `Sheet`. Renders a `button`; pass `as` to render another
 * component such as `Button`.
 *
 * @example
 * ```tsx
 * import { Button, Sheet } from 'moraine'
 *
 * <Sheet>
 *   <Sheet.Trigger as={Button}>Open</Sheet.Trigger>
 *   <Sheet.Content title="Details" />
 * </Sheet>
 * ```
 */
export function SheetTrigger<T extends ValidComponent = 'button'>(
  props: SheetT.TriggerProps<T>,
): JSX.Element {
  const sheet = useSheetContext()
  const local = props as SheetT.TriggerProps
  const rest = omit(props as SheetT.TriggerProps, ...STYLE_OMIT_KEYS)
  const {
    slots: { trigger: triggerSlot },
  } = useRecipe(sheetRecipe, local, {
    slot: 'trigger',
    context: () => sheet.slotOverrides,
  })
  return <BaseDialog.Trigger data-slot="sheet-trigger" {...triggerSlot} {...rest} />
}
