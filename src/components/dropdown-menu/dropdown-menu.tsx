import type { JSX } from '@solidjs/web'
import { Menu as UiMenu } from '@subf/ui/menu'
import { createEffect, untrack } from 'solid-js'

import { DropdownMenuContent } from './dropdown-menu-content'
import { DropdownMenuProvider, createDropdownMenu } from './dropdown-menu-context'
import { DropdownMenuTrigger } from './dropdown-menu-trigger'
import type { DropdownMenuProps } from './dropdown-menu.types'

/**
 * Menu state and interaction context for a compact set of actions opened from a visible trigger;
 * it renders no DOM element of its own. Compose it from `DropdownMenu.Trigger` and
 * `DropdownMenu.Content`. Use `Select` for choosing a form value, `ContextMenu` for actions at a
 * pointer location, and `Popover` when the content is not a list of commands. Pair `open` with
 * `onOpenChange` for controlled state or use `defaultOpen`.
 */
export function DropdownMenu(props: DropdownMenuProps): JSX.Element {
  const context = createDropdownMenu(props)
  const isControlled = () => props.open !== undefined
  let menuActions: UiMenu.Root.Actions | undefined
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
    <UiMenu.Root
      open={props.open}
      defaultOpen={context.disabled() ? false : props.defaultOpen}
      disabled={context.disabled()}
      modal={props.preventScroll ?? true}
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
      <DropdownMenuProvider value={context}>{props.children}</DropdownMenuProvider>
    </UiMenu.Root>
  )
}

DropdownMenu.Trigger = DropdownMenuTrigger
DropdownMenu.Content = DropdownMenuContent
