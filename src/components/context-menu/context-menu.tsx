import type { JSX } from '@solidjs/web'
import { ContextMenu as UiContextMenu } from 'brace-ui/context-menu'
import { createSignal, untrack } from 'solid-js'

import { createDisabledClose } from '../shared/overlay/disabled-close'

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
  const [uncontrolledOpen, setUncontrolledOpen] = createSignal(
    untrack(() => Boolean(props.defaultOpen) && !context.disabled()),
  )

  // brace-ui's close reports its own reason; the disabled close already reported `disabled`.
  let closingForDisabled = false
  createDisabledClose({
    disabled: context.disabled,
    requestedOpen: () => props.open ?? uncontrolledOpen(),
    onOpenChange: () => props.onOpenChange,
    isControlled,
    closeUncontrolled: () => {
      closingForDisabled = true
      try {
        context.close()
      } finally {
        closingForDisabled = false
      }
    },
  })

  return (
    <UiContextMenu.Root
      // `disabled` hides a controlled open menu too.
      open={isControlled() ? Boolean(props.open) && !context.disabled() : undefined}
      defaultOpen={context.disabled() ? false : props.defaultOpen}
      disabled={context.disabled()}
      preventScroll={props.preventScroll ?? true}
      actionsRef={context.setActions}
      onOpenChange={(nextOpen, eventDetails) => {
        if (!closingForDisabled) {
          props.onOpenChange?.(nextOpen, eventDetails)
        }
        if (eventDetails.isCanceled) {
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
