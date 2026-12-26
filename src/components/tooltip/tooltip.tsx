import type { JSX } from '@solidjs/web'
import { Tooltip as UITooltip } from 'brace-ui/tooltip'
import { createEffect, createSignal, onSettled, untrack } from 'solid-js'

import { createControllableValue } from '../../shared/controllable-value'
import { attachEventListener } from '../../shared/event-listener'
import { createTransitionPresence } from '../../shared/transition-presence'
import { createId } from '../../shared/utils'
import type { OverlayOpenChangeDetails, OverlayOpenChangeReason } from '../shared/overlay/types'

import { TooltipContent } from './tooltip-content'
import type { useTooltipContext } from './tooltip-context'
import { TooltipProvider } from './tooltip-context'
import { TooltipTrigger } from './tooltip-trigger'
import type { TooltipProps } from './tooltip.types'

interface TooltipTimers {
  close?: ReturnType<typeof setTimeout>
  open?: ReturnType<typeof setTimeout>
}

interface ActiveTooltip {
  close: () => boolean
  /** Whether the content is currently shown, so a replacing tooltip can skip its enter motion. */
  isVisible: () => boolean
  id: string
}

interface TooltipSkipDelay {
  id: string
  timer: number
}

interface TooltipScope {
  activeTooltip?: ActiveTooltip
  skipDelay?: TooltipSkipDelay
}

const tooltipScopes = new WeakMap<Document, TooltipScope>()

function getTooltipScope(ownerDocument: Document): TooltipScope {
  let scope = tooltipScopes.get(ownerDocument)
  if (!scope) {
    scope = {}
    tooltipScopes.set(ownerDocument, scope)
  }
  return scope
}

function clearSkipDelay(ownerDocument: Document, id?: string): void {
  const scope = getTooltipScope(ownerDocument)
  if (id && scope.skipDelay?.id !== id) {
    return
  }

  ownerDocument.defaultView?.clearTimeout(scope.skipDelay?.timer)
  scope.skipDelay = undefined
}

function startSkipDelay(ownerDocument: Document, id: string, duration: number): void {
  clearSkipDelay(ownerDocument)

  const ownerWindow = ownerDocument.defaultView
  if (duration <= 0 || !ownerWindow) {
    return
  }

  getTooltipScope(ownerDocument).skipDelay = {
    id,
    timer: ownerWindow.setTimeout(() => {
      clearSkipDelay(ownerDocument, id)
    }, duration),
  }
}

/** Makes `tooltip` the active one and returns whether it replaced a visible tooltip. */
function setActiveTooltip(ownerDocument: Document, tooltip: ActiveTooltip): boolean {
  const scope = getTooltipScope(ownerDocument)
  let replacedVisible = false
  if (scope.activeTooltip?.id !== tooltip.id) {
    const previous = scope.activeTooltip
    if (previous !== undefined) {
      replacedVisible = previous.isVisible()
      previous.close()
    }
  }

  scope.activeTooltip = tooltip
  clearSkipDelay(ownerDocument)
  return replacedVisible
}

function clearActiveTooltip(ownerDocument: Document, id: string): void {
  const scope = getTooltipScope(ownerDocument)
  if (scope.activeTooltip?.id === id) {
    scope.activeTooltip = undefined
  }
}

function shouldOpenImmediately(ownerDocument: Document | undefined): boolean {
  const scope = ownerDocument && tooltipScopes.get(ownerDocument)
  return Boolean(scope?.activeTooltip || scope?.skipDelay)
}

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
  const tooltipId = createId(() => props.id, 'tooltip')
  const contentId = () => `${tooltipId()}-content`
  const disabled = () => Boolean(props.disabled)
  const [open, setOpen] = createControllableValue<boolean>({
    value: () => props.open,
    defaultValue: () => props.defaultOpen ?? false,
  })
  const resolvedOpen = () => open() && !disabled()
  const presence = createTransitionPresence({
    open: resolvedOpen,
    onExitComplete: () => props.onExitComplete?.(),
  })

  const [triggerElement, setTriggerElement] = createSignal<HTMLElement>()
  const [contentElement, setContentElement] = createSignal<HTMLElement>()
  const [ownerDocument, setOwnerDocument] = createSignal<Document>()

  createEffect(triggerElement, (el) => {
    setOwnerDocument(el?.ownerDocument)
  })

  const timers: TooltipTimers = {}
  const [shouldUseInstantMotion, setShouldUseInstantMotion] = createSignal(false)
  let ownerAlive = true
  let timerVersion = 0
  let activeDocument: Document | undefined
  const skipDelayDocuments = new Set<Document>()
  let dismissedByPress = false
  let ignoreNextFocusAfterWindowBlur = false

  onSettled(() => () => {
    ownerAlive = false
    invalidateTimers()
    if (activeDocument) {
      clearActiveTooltip(activeDocument, tooltipId())
    }
    for (const doc of skipDelayDocuments) {
      clearSkipDelay(doc, tooltipId())
    }
  })

  function clearOpenTimer(): void {
    clearTimeout(timers.open)
    timers.open = undefined
  }

  function clearCloseTimer(): void {
    clearTimeout(timers.close)
    timers.close = undefined
  }

  function invalidateTimers(): void {
    timerVersion += 1
    clearOpenTimer()
    clearCloseTimer()
  }

  // `braceDetails` is brace-ui's own event details when it asked for the change (Escape, outside
  // press); changes moraine starts itself (timers, press dismissal) build their own.
  function requestOpen(
    nextOpen: boolean,
    reason: OverlayOpenChangeReason,
    braceDetails?: OverlayOpenChangeDetails & { readonly isCanceled?: boolean },
  ): boolean {
    if (nextOpen && disabled()) {
      return false
    }
    if (nextOpen === untrack(open)) {
      return false
    }
    let canceled = false
    props.onOpenChange?.(
      nextOpen,
      braceDetails ?? {
        reason,
        cancel: () => {
          canceled = true
        },
      },
    )
    if (canceled || braceDetails?.isCanceled) {
      return false
    }
    setOpen(nextOpen)
    return true
  }

  function closeImmediately(
    reason: OverlayOpenChangeReason = 'imperative-action',
    braceDetails?: OverlayOpenChangeDetails & { readonly isCanceled?: boolean },
  ): boolean {
    return closeImmediatelyInner(reason, braceDetails)
  }

  function closeImmediatelyInner(
    reason: OverlayOpenChangeReason = 'imperative-action',
    braceDetails?: OverlayOpenChangeDetails & { readonly isCanceled?: boolean },
  ): boolean {
    invalidateTimers()
    setShouldUseInstantMotion(true)
    let accepted = true
    if (open()) {
      accepted = requestOpen(false, reason, braceDetails)
    }

    const closed = accepted && (props.open === undefined || !open())
    if (!closed) {
      setShouldUseInstantMotion(false)
    }
    return closed
  }

  function requestTooltipOpen(instantMotion: boolean, fromFocus: boolean): void {
    clearOpenTimer()
    setShouldUseInstantMotion(instantMotion)
    requestOpen(true, fromFocus ? 'trigger-focus' : 'trigger-hover')
  }

  function scheduleOpen(fromFocus = false): void {
    scheduleOpenInner(fromFocus)
  }

  function scheduleOpenInner(fromFocus = false): void {
    if (fromFocus && ignoreNextFocusAfterWindowBlur) {
      ignoreNextFocusAfterWindowBlur = false
      return
    }

    if (!fromFocus) {
      ignoreNextFocusAfterWindowBlur = false
    }

    if (props.disabled || dismissedByPress) {
      return
    }

    clearCloseTimer()
    clearOpenTimer()

    if (resolvedOpen()) {
      return
    }

    if (shouldOpenImmediately(ownerDocument())) {
      requestTooltipOpen(true, fromFocus)
      return
    }

    if ((props.openDelay ?? 600) <= 0) {
      requestTooltipOpen(false, fromFocus)
      return
    }

    setShouldUseInstantMotion(false)
    const version = ++timerVersion
    timers.open = setTimeout(() => {
      if (!ownerAlive || version !== timerVersion || props.disabled) {
        return
      }

      requestTooltipOpen(false, fromFocus)
    }, props.openDelay ?? 600)
  }

  function scheduleClose(): void {
    scheduleCloseInner()
  }

  function scheduleCloseInner(): void {
    clearOpenTimer()

    if (!resolvedOpen()) {
      setShouldUseInstantMotion(false)
      return
    }

    clearCloseTimer()

    if ((props.closeDelay ?? 200) <= 0) {
      setShouldUseInstantMotion(false)
      requestOpen(false, 'trigger-hover')
      return
    }

    const version = ++timerVersion
    timers.close = setTimeout(() => {
      if (!ownerAlive || version !== timerVersion || props.disabled) {
        return
      }

      setShouldUseInstantMotion(false)
      requestOpen(false, 'trigger-hover')
      clearCloseTimer()
    }, props.closeDelay ?? 200)
  }

  createEffect(
    disabled,
    (isDisabled) => {
      if (isDisabled) {
        invalidateTimers()
        setShouldUseInstantMotion(false)

        if (untrack(open)) {
          requestOpen(false, 'disabled')
        }
      }
    },
    { defer: true },
  )

  createEffect(ownerDocument, (currentDocument) => {
    const ownerWindow = currentDocument?.defaultView
    if (!ownerWindow) {
      return
    }
    return attachEventListener(ownerWindow, 'blur', () => {
      ignoreNextFocusAfterWindowBlur = true
      clearOpenTimer()
    })
  })

  createEffect(
    () => [resolvedOpen(), ownerDocument(), tooltipId(), props.skipDelay ?? 300] as const,
    ([isResolvedOpen, currentDocument, id, skipDelay]) => {
      if (activeDocument && (activeDocument !== currentDocument || !isResolvedOpen)) {
        clearActiveTooltip(activeDocument, id)
        startSkipDelay(activeDocument, id, skipDelay)
        skipDelayDocuments.add(activeDocument)
        activeDocument = undefined
      }

      if (isResolvedOpen && currentDocument) {
        if (!activeDocument) {
          // brace-ui positions a newly opened tooltip without a transition and exposes no
          // starting position, so switching between adjacent tooltips swaps them instantly
          // (no enter or exit motion) instead of sliding from the previous position.
          const replacedVisible = untrack(() =>
            setActiveTooltip(currentDocument, {
              id,
              close: closeImmediatelyInner,
              isVisible: () => {
                const positioner = contentElement()?.parentElement
                if (!positioner?.isConnected) {
                  return false
                }
                const style = currentDocument.defaultView?.getComputedStyle(positioner)
                return style?.visibility === 'visible' && style.display !== 'none'
              },
            }),
          )
          if (replacedVisible) {
            setShouldUseInstantMotion(true)
          }
          activeDocument = currentDocument
        }
      }
    },
  )

  const handleUiOpenChange: UITooltip.Root.Props['onOpenChange'] = (nextOpen, eventDetails) => {
    if (!nextOpen && untrack(resolvedOpen)) {
      if (eventDetails.reason === 'escape-key' || eventDetails.reason === 'outside-press') {
        closeImmediately(eventDetails.reason, eventDetails)
      }
    }
  }

  const behavior: ReturnType<typeof useTooltipContext> = {
    options: props,
    id: tooltipId,
    contentId,
    open: resolvedOpen,
    disabled,
    presence,
    ownerDocument,
    triggerElement,
    setTriggerElement,
    contentElement,
    setContentElement,
    instantMotion: shouldUseInstantMotion,
    scheduleOpen,
    scheduleClose,
    dismiss: () => {
      dismissedByPress = true
      closeImmediately('trigger-press')
    },
    resetPress: () => {
      dismissedByPress = false
    },
    keepOpen: () => {
      clearCloseTimer()
      const currentDocument = ownerDocument()
      if (currentDocument) {
        clearSkipDelay(currentDocument, tooltipId())
      }
    },
    get slotOverrides() {
      return { classes: props.classes, styles: props.styles }
    },
  }

  return (
    <UITooltip.Root open={resolvedOpen()} disabled={disabled()} onOpenChange={handleUiOpenChange}>
      {() => <TooltipProvider value={behavior}>{props.children}</TooltipProvider>}
    </UITooltip.Root>
  )
}

Tooltip.Trigger = TooltipTrigger
Tooltip.Content = TooltipContent
