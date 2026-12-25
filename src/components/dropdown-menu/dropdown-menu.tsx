import type { JSX } from '@solidjs/web'
import { Menu as UiMenu } from 'brace-ui/menu'
import { createEffect, createMemo, createSignal, untrack } from 'solid-js'

import {
  createDismissGuard,
  emitOpenChange,
  programmaticOpenChange,
} from '../shared/overlay/dismiss-guard'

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
  const guardDismiss = createDismissGuard({
    closeOnEscape: () => props.closeOnEscape,
    closeOnOutsideClick: () => props.closeOnOutsideClick,
    onClosePrevented: () => props.onClosePrevented?.(),
  })
  let menuActions: UiMenu.Root.Actions | undefined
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
        menuActions?.close()
      }
    },
  )

  return (
    <UiMenu.Root
      open={props.open}
      defaultOpen={context.disabled() ? false : props.defaultOpen}
      disabled={context.disabled()}
      // Non-modal: no internal backdrop swallows the first outside press, matching ContextMenu.
      modal={false}
      preventScroll={preventScroll()}
      actionsRef={(actions) => {
        menuActions = actions
      }}
      onOpenChange={(nextOpen, eventDetails) => {
        if (!nextOpen && guardDismiss(eventDetails)) {
          return
        }
        if (!emitOpenChange(nextOpen, eventDetails, props.onOpenChange, props.onClosePrevented)) {
          return
        }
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
      <DropdownMenuProvider value={context}>{props.children}</DropdownMenuProvider>
    </UiMenu.Root>
  )
}

DropdownMenu.Trigger = DropdownMenuTrigger
DropdownMenu.Content = DropdownMenuContent
