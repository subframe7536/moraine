import type { JSX } from '@solidjs/web'
import { Tooltip as UITooltip } from 'brace-ui/tooltip'
import { createEffect, createMemo, createSignal, flush } from 'solid-js'

import { createTransitionPresence } from '../../shared/transition-presence'

import { TooltipContent } from './tooltip-content'
import type { useTooltipContext } from './tooltip-context'
import { TooltipProvider } from './tooltip-context'
import { TooltipTrigger } from './tooltip-trigger'
import type { TooltipProps } from './tooltip.types'

/**
 * Hover- and focus-triggered informational overlay anchored to a trigger element. Compose
 * `Tooltip.Trigger` and `Tooltip.Content` inside it; the root renders no DOM element itself. Use
 * it for supplemental, non-interactive hints, `Popover` when the content is interactive, and
 * `Dialog` or `Sheet` for a task that should take over the page. Do not rely on tooltip text as
 * the only accessible name of a control. Uncontrolled by default; use `open`, `defaultOpen`, and
 * `onOpenChange` to control it.
 *
 * @example
 * ```tsx
 * import { Button, Tooltip } from 'moraine'
 *
 * <Tooltip placement="bottom">
 *   <Tooltip.Trigger as={Button} leading="i-lucide:save">
 *     Save
 *   </Tooltip.Trigger>
 *   <Tooltip.Content kbds={['command', 's']}>Save changes</Tooltip.Content>
 * </Tooltip>
 * ```
 */
export function Tooltip(props: TooltipProps): JSX.Element {
  const disabled = () => Boolean(props.disabled)
  const [uncontrolledOpen, setUncontrolledOpen] = createSignal(Boolean(props.defaultOpen))
  // `disabled` hides the content even when `open` or `defaultOpen` asks for it.
  const open = createMemo(() => (props.open ?? uncontrolledOpen()) && !disabled())
  const presence = createTransitionPresence({
    open,
    onExitComplete: () => props.onExitComplete?.(),
  })

  const [triggerElement, setTriggerElement] = createSignal<HTMLElement>()
  const [contentElement, setContentElement] = createSignal<HTMLElement>()
  const [ownerDocument, setOwnerDocument] = createSignal<Document>()

  createEffect(triggerElement, (el) => {
    setOwnerDocument(el?.ownerDocument)
  })

  // brace-ui is always given the resolved `open`, so moraine mirrors uncontrolled state itself.
  const handleUiOpenChange: UITooltip.Root.Props['onOpenChange'] = (nextOpen, eventDetails) => {
    if (nextOpen && disabled()) {
      eventDetails.cancel()
      return
    }
    props.onOpenChange?.(nextOpen, eventDetails)
    if (!eventDetails.isCanceled && props.open === undefined) {
      flush(() => setUncontrolledOpen(nextOpen))
    }
  }

  const behavior: ReturnType<typeof useTooltipContext> = {
    options: props,
    open,
    disabled,
    presence,
    ownerDocument,
    triggerElement,
    setTriggerElement,
    contentElement,
    setContentElement,
    get slotOverrides() {
      return { classes: props.classes, styles: props.styles }
    },
  }

  return (
    <UITooltip.Root open={open()} disabled={disabled()} onOpenChange={handleUiOpenChange}>
      {() => <TooltipProvider value={behavior}>{props.children}</TooltipProvider>}
    </UITooltip.Root>
  )
}

Tooltip.Trigger = TooltipTrigger
Tooltip.Content = TooltipContent
