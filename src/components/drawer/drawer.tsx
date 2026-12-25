import { isServer } from '@solidjs/web'
import type { JSX } from '@solidjs/web'
import { Drawer as UiDrawer } from 'brace-ui/drawer'
import type { DrawerRootActions, DrawerRootChangeEventDetails } from 'brace-ui/drawer'
import type { Accessor } from 'solid-js'
import { createMemo, createSignal, untrack } from 'solid-js'

import { pickSlotOverrides } from '../../provider'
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

  // Moraine owns the active snap point so the reset to the default also runs when a controlled
  // `open` becomes `false`, which brace-ui's own exit-complete reset does not cover.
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
  const commitSnapPoint = (next: DrawerT.SnapPoint | null): void => {
    if (props.snapPoint === undefined) {
      setUncontrolledSnapPoint(() => next)
    }
    props.onSnapPointChange?.(next)
  }

  const handleSnapPointChange = (next: DrawerT.SnapPoint | null): void => {
    // brace-ui resets the snap point at exit complete, when the drawer is already closed. Moraine
    // commits that reset itself (it also covers a controlled `open` set to `false`), so a change
    // reported while closed is brace-ui's own reset.
    if (untrack(isOpen)) {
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
    if (props.open === undefined) {
      setUncontrolledOpen(nextOpen)
    }
  }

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
