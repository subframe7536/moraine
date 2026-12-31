import type { JSX } from '@solidjs/web'

import type { ValidComponent } from '../../shared/types'
import { DialogShellClose } from '../shared/overlay/dialog-shell'

import type { DialogT } from './dialog.types'

/**
 * Explicit control that closes the surrounding `Dialog`. Place it anywhere inside the `Dialog`
 * root, typically in `Dialog.Footer`; it is separate from the corner close button that
 * `Dialog.Content` renders automatically (see `closable`). Renders a `button`; pass `as` to render
 * another component such as `Button`.
 */
export function DialogClose<T extends ValidComponent = 'button'>(
  props: DialogT.CloseProps<T>,
): JSX.Element {
  return <DialogShellClose data-slot="dialog-close" {...props} />
}
