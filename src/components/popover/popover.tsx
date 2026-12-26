import type { JSX } from '@solidjs/web'
import { Popover as UIPopover } from 'brace-ui/popover'
import type { PopoverRootChangeEventDetails } from 'brace-ui/popover'
import { createEffect, createMemo, createSignal, flush, untrack } from 'solid-js'

import { createTransitionPresence } from '../../shared/transition-presence'
import { createHoverDelay } from '../shared/overlay/hover-delay'
import { acquireBodyScrollLock } from '../shared/overlay/scroll-lock'
import type { OverlayOpenChangeDetails, OverlayOpenChangeReason } from '../shared/overlay/types'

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
  const [uncontrolledOpen, setUncontrolledOpen] = createSignal(Boolean(props.defaultOpen))
  const requestedOpen = () => props.open ?? uncontrolledOpen()
  // Commits an accepted change: brace-ui is always given the resolved `open`, so moraine mirrors
  // uncontrolled state itself.
  function commitOpen(next: boolean): void {
    if (props.open === undefined) {
      setUncontrolledOpen(next)
    }
  }
  // `disabled` hides the content even when `open` or `defaultOpen` asks for it.
  const open = createMemo(() => requestedOpen() && !props.disabled)

  const [triggerElement, setTriggerElement] = createSignal<HTMLElement | undefined>()
  const [contentElement, setContentElement] = createSignal<HTMLElement | undefined>()
  const [ownerDocument, setOwnerDocument] = createSignal<Document | undefined>()

  createEffect(triggerElement, (el) => {
    setOwnerDocument(el?.ownerDocument)
  })

  const presence = createTransitionPresence({
    open,
    onExitComplete: () => props.onExitComplete?.(),
  })

  // `preventScroll` is read when the popover opens and kept through its exit motion.
  const preventScroll = createMemo<boolean>((previous) =>
    open() ? untrack(() => Boolean(props.preventScroll)) : (previous ?? false),
  )

  // The lock lives with the mounted content, so conditional content releases it on unmount.
  createEffect(
    () => ({
      locked: preventScroll() && presence.present(),
      refEl: contentElement(),
    }),
    ({ locked, refEl }) => {
      if (!locked || !refEl) {
        return
      }
      return acquireBodyScrollLock(refEl)
    },
  )

  let lastCloseReason: string | undefined

  // Changes moraine starts itself (hover timers, `openOnHover` trigger presses) have no brace-ui
  // event details, so this builds them. Pending removal with the hover logic.
  function setOpen(next: boolean, reason: OverlayOpenChangeReason = 'trigger-press') {
    if (next && props.disabled) {
      return
    }
    let canceled = false
    const details: OverlayOpenChangeDetails = {
      reason,
      cancel: () => {
        canceled = true
      },
    }
    props.onOpenChange?.(next, details)
    if (canceled) {
      return
    }
    lastCloseReason = next ? undefined : 'imperative'
    flush(() => commitOpen(next))
  }

  const hoverDelay = createHoverDelay({
    openDelay: () => props.openDelay ?? 100,
    closeDelay: () => props.closeDelay ?? 100,
    enabled: () => Boolean(props.openOnHover) && !props.disabled,
    setOpen: (next) => setOpen(next, 'trigger-hover'),
  })

  createEffect(
    () => (props.openOnHover ? 1 : 0) | (props.disabled ? 2 : 0),
    () => {
      hoverDelay.invalidate()
    },
    { defer: true },
  )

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

    if (details.reason === 'focus-out' && props.openOnHover) {
      details.cancel()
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
    setOpen,
    presence,
    triggerElement,
    setTriggerElement,
    contentElement,
    setContentElement,
    ownerDocument,
    shouldRestoreFocus,
    scheduleOpen: hoverDelay.scheduleOpen,
    scheduleClose: hoverDelay.scheduleClose,
    clearCloseTimer: hoverDelay.cancelClose,
    invalidateHoverTimers: hoverDelay.invalidate,
    get slotOverrides() {
      return { classes: props.classes, styles: props.styles }
    },
  }

  return (
    <UIPopover.Root open={open()} onOpenChange={handleOpenChange} modal={false}>
      {() => untrack(() => <PopoverProvider value={behavior}>{props.children}</PopoverProvider>)}
    </UIPopover.Root>
  )
}

Popover.Trigger = PopoverTrigger
Popover.Content = PopoverContent
Popover.Close = PopoverClose
