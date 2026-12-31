import type { JSX } from '@solidjs/web'
import { Popover as UIPopover } from 'brace-ui/popover'
import type { PopoverRootChangeEventDetails } from 'brace-ui/popover'
import { createEffect, createMemo, createSignal, flush, untrack } from 'solid-js'

import { createDisabledClose } from '../shared/overlay/disabled-close'

import { PopoverClose } from './popover-close'
import { PopoverContent } from './popover-content'
import type { PopoverContextValue } from './popover-context'
import { PopoverProvider } from './popover-context'
import { PopoverTrigger } from './popover-trigger'
import type { PopoverProps } from './popover.types'

/**
 * Floating panel of interactive content anchored to a trigger. Use it for anchored content that
 * does not need a labeled modal surface; use `Tooltip` for a brief non-interactive hint,
 * `DropdownMenu` for a compact action list, and `Dialog` or `Sheet` when the task should take over
 * the page. It is headless (renders no element of its own) and opens on click by default, with
 * `openOnHover` as an alternative; open state is uncontrolled with `defaultOpen` or controlled
 * through `open` and `onOpenChange`.
 *
 * @example
 * ```tsx
 * import { Button, Popover } from 'moraine'
 *
 * <Popover>
 *   <Popover.Trigger as={Button}>Details</Popover.Trigger>
 *   <Popover.Content>More information</Popover.Content>
 * </Popover>
 * ```
 */
export function Popover(props: PopoverProps): JSX.Element {
  const [uncontrolledOpen, setUncontrolledOpen] = createSignal(
    untrack(() => Boolean(props.defaultOpen) && !props.disabled),
  )
  const requestedOpen = () => props.open ?? uncontrolledOpen()
  // Commits an accepted change: brace-ui is always given the resolved `open`, so moraine mirrors
  // uncontrolled state itself.
  function commitOpen(next: boolean): void {
    if (props.open === undefined) {
      setUncontrolledOpen(next)
    }
  }
  // `disabled` hides the content even when `open` asks for it.
  const open = createMemo(() => requestedOpen() && !props.disabled)
  createDisabledClose({
    disabled: () => Boolean(props.disabled),
    requestedOpen,
    onOpenChange: () => props.onOpenChange,
    closeUncontrolled: () => setUncontrolledOpen(false),
    isControlled: () => props.open !== undefined,
  })

  const [triggerElement, setTriggerElement] = createSignal<HTMLElement | undefined>()
  const [contentElement, setContentElement] = createSignal<HTMLElement | undefined>()
  const [ownerDocument, setOwnerDocument] = createSignal<Document | undefined>()

  createEffect(triggerElement, (el) => {
    setOwnerDocument(el?.ownerDocument)
  })

  let lastCloseReason: string | undefined

  function handleOpenChange(nextOpen: boolean, details: PopoverRootChangeEventDetails) {
    if (nextOpen) {
      if (props.disabled) {
        details.cancel()
        return
      }
      lastCloseReason = undefined
      props.onOpenChange?.(true, details)
      if (!details.isCanceled) {
        commitOpen(true)
      }
      return
    }

    lastCloseReason = details.reason
    props.onOpenChange?.(false, details)
    if (!details.isCanceled) {
      flush(() => commitOpen(false))
    }
  }

  function shouldRestoreFocus(): boolean {
    if (lastCloseReason === 'outside-press' || lastCloseReason === 'focus-out') {
      return false
    }
    const content = untrack(contentElement)
    const trigger = untrack(triggerElement)
    const doc = (content ?? trigger)?.ownerDocument
    const active = doc?.activeElement
    if (
      active &&
      active !== doc.body &&
      active !== doc.documentElement &&
      content &&
      !content.contains(active) &&
      trigger !== active
    ) {
      return false
    }
    return true
  }

  const behavior: PopoverContextValue = {
    options: props,
    open,
    triggerElement,
    setTriggerElement,
    contentElement,
    setContentElement,
    ownerDocument,
    shouldRestoreFocus,
    get slotOverrides() {
      return { classes: props.classes, styles: props.styles }
    },
  }

  return (
    <UIPopover.Root
      open={open()}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) {
          props.onExitComplete?.()
        }
      }}
      modal={false}
      preventScroll={props.preventScroll}
    >
      {() => untrack(() => <PopoverProvider value={behavior}>{props.children}</PopoverProvider>)}
    </UIPopover.Root>
  )
}

Popover.Trigger = PopoverTrigger
Popover.Content = PopoverContent
Popover.Close = PopoverClose
