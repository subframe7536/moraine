import { isServer } from '@solidjs/web'
import type { JSX } from '@solidjs/web'
import { Drawer as UiDrawer } from 'brace-ui/drawer'
import type { DrawerRootActions, DrawerRootChangeEventDetails } from 'brace-ui/drawer'
import { createMemo, createSignal } from 'solid-js'

import { pickSlotOverrides } from '../../provider'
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
    enabled: () => isOpen() && shouldPreventScroll(),
    element: contentElement,
    ownerDocument: owner.ownerDocument,
    isSettled: owner.isSettled,
  })

  const isVertical = () => {
    const side = props.side ?? 'bottom'
    return side === 'bottom' || side === 'top'
  }

  const handleOpenChange = (nextOpen: boolean, details: DrawerRootChangeEventDetails) => {
    if (!nextOpen) {
      if (
        (details.reason === 'escape-key' || details.reason === 'close-watcher') &&
        props.closeOnEscape === false
      ) {
        details.cancel()
        props.onClosePrevented?.()
        return
      }
      if (details.reason === 'focus-out') {
        details.cancel()
        return
      }
      if (details.reason === 'outside-press' && props.closeOnOutsideClick === false) {
        details.cancel()
        props.onClosePrevented?.()
        return
      }
    }
    if (props.open === undefined) {
      setUncontrolledOpen(nextOpen)
    }
    props.onOpenChange?.(nextOpen)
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
    close: () => {
      if (actions) {
        actions.close()
      } else {
        if (props.open === undefined) {
          setUncontrolledOpen(false)
        }
        props.onOpenChange?.(false)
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
          swipeDirection={toSwipeDirection(props.side)}
          snapPoints={isVertical() ? props.snapPoints : undefined}
          snapPoint={isVertical() ? props.snapPoint : undefined}
          defaultSnapPoint={isVertical() ? props.defaultSnapPoint : undefined}
          snapToSequentialPoints={props.snapToSequentialPoints}
          onSnapPointChange={(next) => props.onSnapPointChange?.(next as DrawerT.SnapPoint | null)}
          onOpenChange={handleOpenChange}
          onOpenChangeComplete={(nextOpen) => {
            if (!nextOpen) {
              props.onExitComplete?.()
            }
          }}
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
