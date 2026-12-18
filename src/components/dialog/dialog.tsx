import type { JSX } from '@solidjs/web'
import { merge, omit } from 'solid-js'

import { pickSlotOverrides } from '../../provider'
import { DialogShellRoot } from '../shared/overlay/dialog-shell'
import { DIALOG_SHELL_ROOT_KEYS } from '../shared/overlay/dialog-types'

import { DialogBody } from './dialog-body'
import { DialogClose } from './dialog-close'
import { DialogContent } from './dialog-content'
import type { DialogContextValue } from './dialog-context'
import { DialogProvider } from './dialog-context'
import { DialogDescription } from './dialog-description'
import { DialogFooter } from './dialog-footer'
import { DialogHeader } from './dialog-header'
import { DialogTitle } from './dialog-title'
import { DialogTrigger } from './dialog-trigger'
import type { DialogProps } from './dialog.types'

/**
 * Labeled modal task with an optional title, description, body, and footer. Pass `title` and
 * `description` to `Dialog.Content` for the default header, or compose `Dialog.Header`, `Dialog.Title`,
 * and `Dialog.Description` yourself. Use `AlertDialog` for confirmations, `Sheet` or `Drawer` for edge
 * panels.
 */
export function Dialog(props: DialogProps): JSX.Element {
  const dialogProps = omit(props, ...DIALOG_SHELL_ROOT_KEYS)
  const context: DialogContextValue = merge(dialogProps, {
    get slotOverrides() {
      return pickSlotOverrides(props)
    },
  })
  return (
    <DialogProvider value={context}>
      <DialogShellRoot
        id={props.id}
        open={props.open}
        defaultOpen={props.defaultOpen}
        onOpenChange={props.onOpenChange}
        onExitComplete={props.onExitComplete}
        transition={props.transition}
        closeOnOutsideClick={props.closeOnOutsideClick}
        closeOnEscape={props.closeOnEscape}
        onClosePrevented={props.onClosePrevented}
        preventScroll={props.preventScroll}
        modal={props.modal}
        mount={props.mount}
        initialFocus={props.initialFocus}
        finalFocus={props.finalFocus}
        overlayScroll={Boolean(props.scrollable) && props.overlay !== false && !props.fullscreen}
      >
        {props.children}
      </DialogShellRoot>
    </DialogProvider>
  )
}

Dialog.Trigger = DialogTrigger
Dialog.Content = DialogContent
Dialog.Header = DialogHeader
Dialog.Title = DialogTitle
Dialog.Description = DialogDescription
Dialog.Body = DialogBody
Dialog.Footer = DialogFooter
Dialog.Close = DialogClose
