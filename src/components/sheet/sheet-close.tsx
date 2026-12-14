import type { JSX } from '@solidjs/web'

import type { ValidComponent } from '../../shared/types'
import { DialogShellClose } from '../shared/overlay/dialog-shell'

import type { SheetT } from './sheet.types'

/**
 * Control that closes the surrounding `Sheet`. Place it inside `Sheet.Content` (or anywhere under
 * the `Sheet` root). Renders a `button`; pass `as` to render another component such as `Button`.
 */
export function SheetClose<T extends ValidComponent = 'button'>(
  props: SheetT.CloseProps<T>,
): JSX.Element {
  return <DialogShellClose data-slot="sheet-close" {...props} />
}
