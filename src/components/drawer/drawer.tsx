import { isServer } from '@solidjs/web'
import type { JSX } from '@solidjs/web'
import { Drawer as UiDrawer } from 'brace-ui/drawer'
import type { DrawerRootActions, DrawerRootChangeEventDetails } from 'brace-ui/drawer'
import type { Accessor } from 'solid-js'
import { createEffect, createMemo, createSignal, untrack } from 'solid-js'

import { pickSlotOverrides } from '../../provider'
import { attachEventListenerMap } from '../../shared/event-listener'
import {
  createDismissGuard,
  emitOpenChange,
  programmaticOpenChange,
} from '../shared/overlay/dismiss-guard'
import {
  createOverlayOwner,
  OverlayOwnerProvider,
  resolveOverlayInitialFocus,
  useOverlayScrollLock,
} from '../shared/overlay/owner-mount'

import { DrawerBody } from './drawer-body'
import { DrawerClose } from './drawer-close'
import { DrawerContent } from './drawer-content'
import type { DrawerContextValue } from './drawer-context'
import { DrawerProvider } from './drawer-context'
import { DrawerDescription } from './drawer-description'
import { DrawerFooter } from './drawer-footer'
import { DrawerHeader } from './drawer-header'
import { DrawerTitle } from './drawer-title'
import { DrawerTrigger } from './drawer-trigger'
import type { DrawerProps, DrawerT } from './drawer.types'

interface CloseWatcherLike extends EventTarget {
  destroy: () => void
}

function isAndroidUserAgent(): boolean {
  return typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)
}

function toSwipeDirection(
  side: DrawerT.Variants['side'] | null | undefined,
): 'down' | 'up' | 'left' | 'right' {
  switch (side) {
    case 'top':
      return 'up'

    case 'left':
      return 'left'

    case 'right':
      return 'right'

    default:
      return 'down'
  }
}

/**
 * Edge surface the user dismisses with a swipe along its edge, optionally resting at snap points.
 * Use `Sheet` for an edge panel without gestures and `Dialog` for a centered labeled task. Open state is controlled with `open`/`onOpenChange` or
 * uncontrolled with `defaultOpen`, and `side` defaults to `bottom`.
 *
 * @example
 * ```tsx
 * import { Button, Drawer } from 'moraine'
 *
 * <Drawer>
 *   <Drawer.Trigger as={Button}>Open</Drawer.Trigger>
 *   <Drawer.Content title="Details">
 *     <Drawer.Body>Drawer content</Drawer.Body>
 *     <Drawer.Footer>
 *       <Drawer.Close as={Button}>Done</Drawer.Close>
 *     </Drawer.Footer>
 *   </Drawer.Content>
 * </Drawer>
 * ```
 */
export function Drawer(props: DrawerProps): JSX.Element {
  const [uncontrolledOpen, setUncontrolledOpen] = createSignal(Boolean(props.defaultOpen))
  const isOpen = () => (props.open !== undefined ? props.open : uncontrolledOpen())
  const [contentElement, setContentElement] = createSignal<HTMLElement | undefined>()
  const [triggerElement, setTriggerElement] = createSignal<HTMLElement | undefined>()
  let actions: DrawerRootActions | undefined

  const isModal = () => props.modal !== false
  const shouldPreventScroll = createMemo(() => props.preventScroll ?? isModal())

  const owner = createOverlayOwner<Node>({
    open: isOpen,
    takesInitialFocus: () => isModal() && props.initialFocus !== false,
    explicitMount: () => props.mount,
    triggerElement,
  })

  useOverlayScrollLock({
    // Hold the lock through exit motion: the content unmounts once the close animation ends.
    enabled: () => shouldPreventScroll() && (isOpen() || contentElement() !== undefined),
    element: contentElement,
    ownerDocument: owner.ownerDocument,
    isSettled: owner.isSettled,
  })

  const [contentSide, setContentSide] = createSignal<
    Accessor<DrawerT.Variants['side']> | undefined
  >(undefined, { ownedWrite: true })
  // The content resolves `side` through the theme; before it mounts, use the root prop.
  const side = (): DrawerT.Variants['side'] => contentSide()?.() ?? props.side ?? 'bottom'
  const isVertical = () => {
    const current = side()
    return current === 'bottom' || current === 'top'
  }

  // brace-ui resets the snap point when closing starts; the documented contract resets it after the
  // close finishes, so moraine owns the active point and defers that reset to exit complete.
  const resolvedDefaultSnapPoint = (): DrawerT.SnapPoint | null =>
    props.defaultSnapPoint !== undefined ? props.defaultSnapPoint : (props.snapPoints?.[0] ?? null)
  const [uncontrolledSnapPoint, setUncontrolledSnapPoint] = createSignal<DrawerT.SnapPoint | null>(
    untrack(resolvedDefaultSnapPoint),
  )
  const activeSnapPoint = createMemo((): DrawerT.SnapPoint | null => {
    if (props.snapPoint !== undefined) {
      return props.snapPoint
    }
    const current = uncontrolledSnapPoint()
    const points = props.snapPoints
    if (!points || points.length === 0) {
      return current
    }
    return current !== null && points.some((point) => Object.is(point, current))
      ? current
      : resolvedDefaultSnapPoint()
  })
  // True only while brace-ui handles a close request: it reports its reset synchronously after
  // `onOpenChange`, so the window is too short to swallow a swipe snap change.
  let closeRequestActive = false

  const commitSnapPoint = (next: DrawerT.SnapPoint | null): void => {
    if (props.snapPoint === undefined) {
      setUncontrolledSnapPoint(() => next)
    }
    props.onSnapPointChange?.(next)
  }

  const handleSnapPointChange = (next: DrawerT.SnapPoint | null): void => {
    // Newer brace-ui defers its reset to exit complete, when the drawer is already closed. Moraine
    // commits that reset itself, so a change reported while closed is brace-ui's own reset.
    if (!closeRequestActive && untrack(isOpen)) {
      commitSnapPoint(next)
    }
  }

  const handleOpenChangeComplete = (nextOpen: boolean): void => {
    if (nextOpen) {
      return
    }
    // Covers both close requests and a controlled `open` prop set to `false`.
    if (isVertical() && (props.snapPoints?.length ?? 0) > 0) {
      const next = resolvedDefaultSnapPoint()
      if (!Object.is(next, untrack(activeSnapPoint))) {
        commitSnapPoint(next)
      }
    }
    props.onExitComplete?.()
  }

  const guardDismiss = createDismissGuard({
    closeOnEscape: () => props.closeOnEscape,
    closeOnOutsideClick: () => props.closeOnOutsideClick,
    onClosePrevented: () => props.onClosePrevented?.(),
    escapeReasons: ['escape-key', 'close-watcher'],
  })

  const handleOpenChange = (nextOpen: boolean, details: DrawerRootChangeEventDetails) => {
    if (!nextOpen) {
      if (guardDismiss(details)) {
        return
      }
      if (details.reason === 'focus-out') {
        details.cancel()
        return
      }
    }
    if (!emitOpenChange(nextOpen, details, props.onOpenChange, props.onClosePrevented)) {
      return
    }
    if (!nextOpen) {
      closeRequestActive = true
      queueMicrotask(() => {
        closeRequestActive = false
      })
    }
    if (props.open === undefined) {
      setUncontrolledOpen(nextOpen)
    }
  }

  // Android back gesture. brace-ui's CloseWatcher only handles `cancel`, which the browser skips
  // without recent user activation, firing `close` alone. This second watcher, created with
  // brace-ui's in the same close group, also handles `close`; a prevented `cancel` stops the group.
  createEffect(
    () => (isOpen() ? contentElement() : undefined),
    (element) => {
      const ownerWindow = element?.ownerDocument.defaultView as
        | (Window & { CloseWatcher?: new () => CloseWatcherLike })
        | null
        | undefined
      const CloseWatcherCtor = ownerWindow?.CloseWatcher
      if (!element || !CloseWatcherCtor || !isAndroidUserAgent()) {
        return
      }
      const watcher = new CloseWatcherCtor()
      const detach = attachEventListenerMap(watcher, {
        cancel: (event) => {
          if (props.closeOnEscape === false && event.cancelable) {
            // Keeps both watchers active for the next close request.
            event.preventDefault()
            props.onClosePrevented?.()
          }
        },
        close: () => {
          if (untrack(isOpen)) {
            context.close()
          }
        },
      })
      return () => {
        detach()
        watcher.destroy()
      }
    },
  )

  const context: DrawerContextValue = {
    open: isOpen,
    setContentElement: (element) => {
      if (!isServer) {
        setContentElement(element)
      }
    },
    setTriggerElement: (element) => {
      if (!isServer) {
        setTriggerElement(element)
      }
    },
    clearTriggerElement: (element) => {
      if (!isServer) {
        setTriggerElement((current) => (current === element ? undefined : current))
      }
    },
    setContentSide: (accessor) => {
      if (!isServer) {
        setContentSide(() => accessor)
      }
    },
    close: () => {
      if (actions) {
        actions.close()
      } else {
        if (props.open === undefined) {
          setUncontrolledOpen(false)
        }
        props.onOpenChange?.(false, programmaticOpenChange('close-press'))
      }
    },
    get id() {
      return props.id
    },
    get side() {
      return props.side
    },
    get overlay() {
      return props.overlay
    },
    get closable() {
      return props.closable
    },
    get closeIcon() {
      return props.closeIcon
    },
    get handle() {
      return props.handle
    },
    get translations() {
      return props.translations
    },
    get transition() {
      return props.transition
    },
    get mount() {
      return owner.mount()
    },
    isSettled: owner.isSettled,
    get initialFocus() {
      if (!isModal()) {
        return false
      }
      return resolveOverlayInitialFocus(props.initialFocus, owner.hasOpenDescendant)
    },
    get finalFocus() {
      return isModal() ? props.finalFocus : false
    },
    get slotOverrides() {
      return pickSlotOverrides(props)
    },
  }

  return (
    <OverlayOwnerProvider value={owner.context}>
      <DrawerProvider value={context}>
        <UiDrawer.Root
          open={props.open}
          defaultOpen={props.defaultOpen}
          modal={isModal()}
          preventScroll={false}
          disablePointerDismissal={false}
          swipeDirection={toSwipeDirection(side())}
          snapPoints={isVertical() ? props.snapPoints : undefined}
          snapPoint={isVertical() ? activeSnapPoint() : undefined}
          snapToSequentialPoints={props.snapToSequentialPoints}
          onSnapPointChange={(next) => handleSnapPointChange(next as DrawerT.SnapPoint | null)}
          onOpenChange={handleOpenChange}
          onOpenChangeComplete={handleOpenChangeComplete}
          actionsRef={(nextActions) => {
            actions = nextActions
          }}
        >
          {props.children}
        </UiDrawer.Root>
      </DrawerProvider>
    </OverlayOwnerProvider>
  )
}

Drawer.Trigger = DrawerTrigger
Drawer.Content = DrawerContent
Drawer.Header = DrawerHeader
Drawer.Title = DrawerTitle
Drawer.Description = DrawerDescription
Drawer.Body = DrawerBody
Drawer.Footer = DrawerFooter
Drawer.Close = DrawerClose
