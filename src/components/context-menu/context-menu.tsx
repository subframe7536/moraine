import type { JSX } from '@solidjs/web'
import { ContextMenu as UiContextMenu } from 'brace-ui/context-menu'
import { createEffect, untrack } from 'solid-js'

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
  let menuActions: UiContextMenu.Root.Actions | undefined
  let openState = untrack(() => Boolean(props.open ?? props.defaultOpen))

  createEffect(
    () => context.disabled(),
    (isDisabled) => {
      if (!isDisabled) {
        return
      }
      if (isControlled()) {
        if (props.open) {
          props.onOpenChange?.(false)
        }
        return
      }
      if (openState) {
        menuActions?.close()
      }
    },
  )

  return (
    <UiContextMenu.Root
      open={props.open}
      defaultOpen={context.disabled() ? false : props.defaultOpen}
      disabled={context.disabled()}
      preventScroll={props.preventScroll}
      actionsRef={(actions) => {
        menuActions = actions
      }}
      onOpenChange={(nextOpen, eventDetails) => {
        if (!nextOpen) {
          if (eventDetails.reason === 'escape-key' && props.closeOnEscape === false) {
            eventDetails.cancel()
            props.onClosePrevented?.()
            return
          }
          if (eventDetails.reason === 'outside-press' && props.closeOnOutsideClick === false) {
            eventDetails.cancel()
            props.onClosePrevented?.()
            return
          }
        }
        openState = nextOpen
        props.onOpenChange?.(nextOpen)
      }}
      onOpenChangeComplete={(open) => {
        openState = open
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
