import type { JSX } from '@solidjs/web'
import { merge, omit } from 'solid-js'

import { pickSlotOverrides } from '../../provider'
import { DialogShellRoot } from '../shared/overlay/dialog-shell'
import { DIALOG_SHELL_ROOT_KEYS } from '../shared/overlay/dialog-types'

import { SheetBody } from './sheet-body'
import { SheetClose } from './sheet-close'
import { SheetContent } from './sheet-content'
import type { SheetContextValue } from './sheet-context'
import { SheetProvider } from './sheet-context'
import { SheetDescription } from './sheet-description'
import { SheetFooter } from './sheet-footer'
import { SheetHeader } from './sheet-header'
import { SheetTitle } from './sheet-title'
import { SheetTrigger } from './sheet-trigger'
import type { SheetProps } from './sheet.types'

/**
 * Focused panel that slides in from a viewport edge, such as mobile navigation or an inspector. Use
 * `Drawer` when the surface needs swipe-to-dismiss gestures or snap points, `Dialog` for a centered
 * labeled task, and `Popover` for anchored content that should not take over the page.
 */
export function Sheet(props: SheetProps): JSX.Element {
  const sheetProps = omit(props, ...DIALOG_SHELL_ROOT_KEYS)
  const context: SheetContextValue = merge(sheetProps, {
    get slotOverrides() {
      return pickSlotOverrides(props)
    },
  })
  return (
    <SheetProvider value={context}>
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
      >
        {props.children}
      </DialogShellRoot>
    </SheetProvider>
  )
}

Sheet.Trigger = SheetTrigger
Sheet.Content = SheetContent
Sheet.Header = SheetHeader
Sheet.Title = SheetTitle
Sheet.Description = SheetDescription
Sheet.Body = SheetBody
Sheet.Footer = SheetFooter
Sheet.Close = SheetClose
