import type { JSX } from '@solidjs/web'
import { ContextMenu as UiContextMenu } from 'brace-ui/context-menu'
import { createEffect, createMemo, createSignal, untrack } from 'solid-js'

import {
  createDismissGuard,
  emitOpenChange,
  programmaticOpenChange,
} from '../shared/overlay/dismiss-guard'

import { ContextMenuContent } from './context-menu-content'
import { ContextMenuProvider, createContextMenu } from './context-menu-context'
import { ContextMenuTrigger } from './context-menu-trigger'
import type { ContextMenuProps } from './context-menu.types'

/**
 * Menu state and interaction context for actions tied to a specific surface or item at the
 * pointer location; it renders no DOM element of its own. Compose it from `ContextMenu.Trigger`
 * and `ContextMenu.Content`. Use `DropdownMenu` when the same actions open from a visible trigger,
 * `Popover` when the content is not a list of commands, and keep essential actions discoverable
 * through another visible path.
 */
export function ContextMenu(props: ContextMenuProps): JSX.Element {
  const context = createContextMenu(props)
  const isControlled = () => props.open !== undefined
  const guardDismiss = createDismissGuard({
    closeOnEscape: () => props.closeOnEscape,
    closeOnOutsideClick: () => props.closeOnOutsideClick,
    onClosePrevented: () => props.onClosePrevented?.(),
  })
  const [uncontrolledOpen, setUncontrolledOpen] = createSignal(
    untrack(() => Boolean(props.defaultOpen) && !context.disabled()),
  )
  const isOpen = () => (isControlled() ? Boolean(props.open) : uncontrolledOpen())
  // `preventScroll` is read when the menu opens; changing it while open applies to the next open.
  const preventScroll = createMemo(() => {
    isOpen()
    return untrack(() => props.preventScroll ?? true)
  })

  createEffect(
    () => context.disabled(),
    (isDisabled) => {
      if (!isDisabled) {
        return
      }
      if (isControlled()) {
        if (props.open) {
          props.onOpenChange?.(false, programmaticOpenChange('disabled'))
        }
        return
      }
      if (untrack(uncontrolledOpen)) {
        context.close()
      }
    },
  )

  return (
    <UiContextMenu.Root
      open={props.open}
      defaultOpen={context.disabled() ? false : props.defaultOpen}
      disabled={context.disabled()}
      preventScroll={preventScroll()}
      actionsRef={context.setActions}
      onOpenChange={(nextOpen, eventDetails) => {
        if (!nextOpen && guardDismiss(eventDetails)) {
          return
        }
        if (!emitOpenChange(nextOpen, eventDetails, props.onOpenChange, props.onClosePrevented)) {
          return
        }
        context.setCloseReason(nextOpen ? undefined : eventDetails.reason)
        if (!isControlled()) {
          setUncontrolledOpen(nextOpen)
        }
      }}
      onOpenChangeComplete={(open) => {
        if (!open) {
          props.onExitComplete?.()
        }
      }}
    >
      <ContextMenuProvider value={context}>{props.children}</ContextMenuProvider>
    </UiContextMenu.Root>
  )
}

ContextMenu.Trigger = ContextMenuTrigger
ContextMenu.Content = ContextMenuContent
