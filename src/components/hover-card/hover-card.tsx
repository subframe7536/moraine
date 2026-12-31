import type { JSX } from '@solidjs/web'
import { PreviewCard } from 'brace-ui/preview-card'
import { createMemo, createSignal, untrack } from 'solid-js'

import { createControllableValue } from '../../shared/controllable-value'
import { createId } from '../../shared/utils'
import { createDisabledClose } from '../shared/overlay/disabled-close'

import { HoverCardContent } from './hover-card-content'
import type { HoverCardContextValue } from './hover-card-context'
import { HoverCardProvider, useHoverCardContext } from './hover-card-context'
import { HoverCardTrigger } from './hover-card-trigger'
import type { HoverCardProps } from './hover-card.types'
/**
 * Headless root for a preview card that opens on hover or keyboard focus of a link trigger. Use it
 * to preview the destination of a link, `Tooltip` for a brief non-interactive hint, and `Popover`
 * for content the user must reach and operate. The content is supplementary: it is not reachable
 * by keyboard or announced to screen readers, so the same information must exist at the link
 * destination. Open state can be controlled with `open` / `onOpenChange`, or left uncontrolled
 * with `defaultOpen`.
 *
 * @example
 * ```tsx
 * import { HoverCard } from 'moraine'
 *
 * <HoverCard placement="top" openDelay={300}>
 *   <HoverCard.Trigger href="/u/alex.morgan">@alex.morgan</HoverCard.Trigger>
 *   <HoverCard.Content>Author profile preview</HoverCard.Content>
 * </HoverCard>
 * ```
 */
export function HoverCard(props: HoverCardProps): JSX.Element {
  const parentContext = useHoverCardContext()
  const hoverCardId = createId(() => props.id, 'hover-card')
  const disabled = () => Boolean(props.disabled)
  const [requestedOpen, setOpen] = createControllableValue<boolean>({
    value: () => props.open,
    defaultValue: () => Boolean(props.defaultOpen) && !disabled(),
  })
  // `disabled` hides the content even when `open` asks for it.
  const open = createMemo(() => requestedOpen() && !disabled())
  createDisabledClose({
    disabled,
    requestedOpen,
    onOpenChange: () => props.onOpenChange,
    closeUncontrolled: () => setOpen(false),
    isControlled: () => props.open !== undefined,
  })
  const [instantMotion, setInstantMotion] = createSignal(false)

  const handleOpenChange: PreviewCard.Root.Props<string>['onOpenChange'] = (
    nextOpen,
    eventDetails,
  ) => {
    if (nextOpen && disabled()) {
      eventDetails.cancel()
      return
    }
    if (nextOpen) {
      setInstantMotion(eventDetails.reason === 'trigger-focus')
    } else {
      setInstantMotion(
        eventDetails.reason === 'escape-key' || eventDetails.reason === 'outside-press',
      )
    }
    const wasOpen = untrack(open)
    if (nextOpen !== wasOpen) {
      props.onOpenChange?.(nextOpen, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }
      setOpen(nextOpen)
      if (props.open !== undefined && untrack(requestedOpen) !== nextOpen) {
        eventDetails.cancel()
        return
      }
      if (!nextOpen && eventDetails.reason === 'trigger-hover') {
        parentContext?.closeFromChild?.()
      }
    }
  }

  return (
    <PreviewCard.Root<string>
      open={open()}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) {
          props.onExitComplete?.()
        }
      }}
    >
      {(rootProps) => {
        const behavior: HoverCardContextValue = {
          options: props,
          id: hoverCardId,
          open,
          disabled,
          instantMotion,
          activeValue: () => rootProps.payload,
          closeFromChild: () => {
            if (untrack(open)) {
              let canceled = false
              props.onOpenChange?.(false, {
                reason: 'trigger-hover',
                cancel: () => {
                  canceled = true
                },
              })
              if (canceled) {
                return
              }
              setOpen(false)
              parentContext?.closeFromChild?.()
            }
          },
          get slotOverrides() {
            return { classes: props.classes, styles: props.styles }
          },
        }
        return <HoverCardProvider value={behavior}>{props.children}</HoverCardProvider>
      }}
    </PreviewCard.Root>
  )
}

HoverCard.Trigger = HoverCardTrigger
HoverCard.Content = HoverCardContent
