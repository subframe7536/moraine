import type { JSX } from '@solidjs/web'
import { Menu as UiMenu } from 'brace-ui/menu'
import { createSignal, untrack } from 'solid-js'

import { createDisabledClose } from '../shared/overlay/disabled-close'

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
        menuActions?.close()
      } finally {
        closingForDisabled = false
      }
    },
  })

  return (
    <UiMenu.Root
      // `disabled` hides a controlled open menu too.
      open={isControlled() ? Boolean(props.open) && !context.disabled() : undefined}
      defaultOpen={context.disabled() ? false : props.defaultOpen}
      disabled={context.disabled()}
      // Non-modal: no internal backdrop swallows the first outside press, matching ContextMenu.
      modal={false}
      preventScroll={props.preventScroll ?? true}
      actionsRef={(actions) => {
        menuActions = actions
      }}
      onOpenChange={(nextOpen, eventDetails) => {
        if (!closingForDisabled) {
          props.onOpenChange?.(nextOpen, eventDetails)
        }
        if (eventDetails.isCanceled) {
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
