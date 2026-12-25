import type { JSX } from '@solidjs/web'
import { dynamic, isServer } from '@solidjs/web'
import { Dialog as UiDialog } from 'brace-ui/dialog'
import type { DialogRootChangeEventDetails } from 'brace-ui/dialog'
import type { Accessor } from 'solid-js'
import { createMemo, createSignal, merge, onCleanup, onSettled, omit, untrack } from 'solid-js'

import { createControllableValue } from '../../../shared/controllable-value'
import { createContextProvider } from '../../../shared/create-context-provider'
import { createPolymorphicRoot } from '../../../shared/create-polymorphic-root'
import type { ValidComponent } from '../../../shared/types'
import { useButtonInteraction } from '../../../shared/use-button-interaction'
import { createId, invokeRef } from '../../../shared/utils'
import { toDataAttributes } from '../../../theme/style-contract'

import type { DialogShellBase, DialogShellCloseProps } from './dialog-types'
import { createDismissGuard, emitOpenChange } from './dismiss-guard'
import type { OpenChangeRequest } from './dismiss-guard'
import {
  createOverlayOwner,
  OverlayOwnerProvider,
  resolveOverlayInitialFocus,
  useOverlayScrollLock,
} from './owner-mount'
import type { ResolvedOverlayInitialFocus } from './owner-mount'
import type { OverlayTriggerComponentProps } from './trigger'
import { validateOverlayTrigger } from './trigger'
import type { OverlayTriggerDataAttributes } from './trigger.recipe'

export interface DialogShellContext {
  open: Accessor<boolean>
  updateOpen: (open: boolean, details?: OpenChangeRequest) => void
  contentId: Accessor<string>
  contentElement: Accessor<HTMLElement | undefined>
  setContentElement: (element: HTMLElement | undefined) => void
  setOverlayElement: (element: HTMLElement | undefined) => void
  /**
   * Registers whether the mounted content scrolls inside its overlay, resolved from the content's
   * theme-aware variants. The scroll lock then anchors on the overlay so the overlay itself is
   * not locked.
   */
  setOverlayScroll: (overlayScroll: Accessor<boolean> | undefined) => void
  setTriggerElement: (element: HTMLElement | undefined) => void
  clearTriggerElement: (element: HTMLElement) => void
  isModal: Accessor<boolean>
  mount: Accessor<Element | ShadowRoot | undefined>
  isSettled: Accessor<boolean>
  transition: Accessor<boolean>
  initialFocus: Accessor<ResolvedOverlayInitialFocus>
  finalFocus: Accessor<DialogShellBase['finalFocus']>
}

export const [DialogShellProvider, useDialogShellContext] =
  /* @__PURE__ */ createContextProvider<DialogShellContext>('DialogShell')

export type DialogShellRootProps = DialogShellBase

export function DialogShellRoot(props: DialogShellRootProps): JSX.Element {
  const rootId = createId(() => props.id, 'dialog')
  const contentId = () => `${rootId()}-content`
  const [open, setOpenValue] = createControllableValue<boolean, OpenChangeRequest>({
    value: () => props.open,
    defaultValue: () => props.defaultOpen ?? false,
    beforeChange: (nextOpen, details) =>
      emitOpenChange(
        nextOpen,
        details ?? { reason: 'imperative-action' },
        props.onOpenChange,
        props.onClosePrevented,
      ),
  })
  // Opens come from a trigger press and closes from a close press unless the caller says otherwise.
  function updateOpen(nextOpen: boolean, details?: OpenChangeRequest): void {
    setOpenValue(nextOpen, details ?? { reason: nextOpen ? 'trigger-press' : 'close-press' })
  }
  const [contentElement, setContentElement] = createSignal<HTMLElement | undefined>()
  const [overlayElement, setOverlayElement] = createSignal<HTMLElement | undefined>()
  const [triggerElement, setTriggerElement] = createSignal<HTMLElement | undefined>()
  const isModal = () => props.modal !== false
  const transition = () => props.transition !== false
  const closeOnOutsideClick = () => props.closeOnOutsideClick !== false
  const closeOnEscape = () => props.closeOnEscape !== false
  const shouldPreventScroll = createMemo(() => props.preventScroll ?? isModal())
  const [overlayScroll, setOverlayScroll] = createSignal<Accessor<boolean> | undefined>(undefined, {
    ownedWrite: true,
  })
  const isOverlayScroll = createMemo(() => Boolean(overlayScroll()?.()))
  let hadOpen = false

  const owner = createOverlayOwner({
    open,
    takesInitialFocus: () => isModal() && props.initialFocus !== false,
    explicitMount: () => props.mount,
    triggerElement,
  })

  useOverlayScrollLock({
    // Hold the lock through exit motion: the content unmounts once the close animation ends.
    enabled: () => shouldPreventScroll() && (open() || contentElement() !== undefined),
    element: () => (isOverlayScroll() ? overlayElement() : contentElement()),
    ownerDocument: owner.ownerDocument,
    isSettled: owner.isSettled,
  })

  const guardDismiss = createDismissGuard({
    closeOnEscape,
    closeOnOutsideClick,
    onClosePrevented: () => props.onClosePrevented?.(),
  })

  function handleUiOpenChange(nextOpen: boolean, details: DialogRootChangeEventDetails): void {
    if (nextOpen) {
      hadOpen = true
    } else {
      if (guardDismiss(details)) {
        return
      }
      if (details.reason === 'focus-out') {
        details.cancel()
        return
      }
      if (details.reason === 'trigger-press' && isModal()) {
        details.cancel()
        return
      }
    }
    updateOpen(nextOpen, details)
  }

  const context: DialogShellContext = {
    open,
    updateOpen,
    contentId,
    contentElement,
    setContentElement: (element) => {
      if (!isServer) {
        setContentElement(element)
      }
    },
    setOverlayElement: (element) => {
      if (!isServer) {
        setOverlayElement(element)
      }
    },
    setOverlayScroll: (accessor) => {
      if (!isServer) {
        setOverlayScroll(() => accessor)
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
    isModal,
    mount: owner.mount,
    isSettled: owner.isSettled,
    transition,
    initialFocus: () => resolveOverlayInitialFocus(props.initialFocus, owner.hasOpenDescendant),
    finalFocus: () => props.finalFocus,
  }

  return (
    <UiDialog.Root
      open={open()}
      modal={isModal()}
      preventScroll={false}
      trapFocus={isModal()}
      disablePointerDismissal={false}
      onOpenChange={handleUiOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (isOpen) {
          hadOpen = true
        } else if (hadOpen || untrack(contentElement) === undefined) {
          hadOpen = false
          props.onExitComplete?.()
        }
      }}
    >
      <OverlayOwnerProvider value={owner.context}>
        <DialogShellProvider value={context}>{props.children}</DialogShellProvider>
      </OverlayOwnerProvider>
    </UiDialog.Root>
  )
}

export function DialogShellTrigger<T extends ValidComponent = 'button'>(
  props: OverlayTriggerComponentProps<T> & { 'data-slot'?: string; componentName: string },
): JSX.Element {
  const local = props as OverlayTriggerComponentProps & {
    'data-slot'?: string
    componentName: string
  }
  const rest = omit(local, 'as', 'disabled', 'ref', 'data-slot', 'componentName')
  const context = useDialogShellContext()
  const tag = () => local.as ?? 'button'
  let uiRefTarget: unknown
  let currentTrigger: HTMLElement | undefined
  const root = createPolymorphicRoot({
    tag,
    bridgeClick: true,
    ref: () => (el: HTMLElement) => {
      currentTrigger = el
      context.setTriggerElement(el)
      invokeRef(uiRefTarget, el)
      invokeRef(local.ref, el)
    },
  })
  onCleanup(() => {
    if (currentTrigger) {
      context.clearTriggerElement(currentTrigger)
      currentTrigger = undefined
    }
  })
  const disabled = () => Boolean(local.disabled)
  const interactionProps = useButtonInteraction(
    {
      disabled,
      disabledForComponent: true,
      element: root.element,
      onPress: () => {
        if (!context.isModal()) {
          context.updateOpen(!context.open(), { reason: 'trigger-press' })
        } else {
          context.updateOpen(true)
        }
      },
      tag,
    },
    rest,
  )
  const binding = root.bind(interactionProps)

  onSettled(() => {
    let active = true
    queueMicrotask(() => {
      if (active) {
        validateOverlayTrigger(root.element(), local.componentName)
      }
    })
    return () => {
      active = false
    }
  })

  const Root = dynamic<ValidComponent>(tag)

  return (
    <UiDialog.Trigger
      nativeButton={tag() === 'button'}
      disabled={disabled()}
      render={(uiProps) => {
        uiRefTarget = uiProps.ref
        const uiRest = omit(
          uiProps,
          'children',
          'ref',
          'id',
          'type',
          'role',
          'tabindex',
          'disabled',
          'aria-disabled',
          'aria-controls',
          'data-popup-open',
          'data-disabled',
          'onClick',
          'onKeyDown',
          'onKeyUp',
        )
        const mergedProps = merge(uiRest, binding)
        return (
          <Root
            data-slot={local['data-slot']}
            aria-controls={
              context.contentElement()
                ? context.contentElement()?.id || context.contentId()
                : undefined
            }
            // oxlint-disable-next-line moraine/data-attributes-in-slot-binding -- Trigger slot carries its own data attributes when bound via useRecipe.
            {...toDataAttributes<OverlayTriggerDataAttributes>({
              expanded: context.open,
              closed: () => !context.open(),
              disabled,
            })}
            {...mergedProps}
          />
        )
      }}
    />
  )
}

export function DialogShellClose<T extends ValidComponent = 'button'>(
  props: DialogShellCloseProps<T> & { 'data-slot'?: string },
): JSX.Element {
  const local = props as DialogShellCloseProps & { 'data-slot'?: string }
  const rest = omit(local, 'as', 'disabled', 'ref', 'data-slot')
  const context = useDialogShellContext()
  const tag: Accessor<ValidComponent> = () => local.as ?? 'button'
  const disabled = () => Boolean(local.disabled)
  const root = createPolymorphicRoot({ tag, ref: () => local.ref })
  const interaction = useButtonInteraction(
    {
      disabled,
      disabledForComponent: true,
      element: root.element,
      onPress: () => context.updateOpen(false),
      tag,
    },
    rest,
  )
  const binding = root.bind(interaction)
  const Root = dynamic(tag)

  return (
    <UiDialog.Close
      nativeButton={tag() === 'button'}
      disabled={disabled()}
      render={(uiProps) => {
        const uiRest = omit(
          uiProps,
          'children',
          'ref',
          'type',
          'role',
          'tabindex',
          'disabled',
          'aria-disabled',
          'data-disabled',
          'onClick',
          'onKeyDown',
          'onKeyUp',
        )
        const mergedProps = merge(uiRest, binding)
        return <Root data-slot={local['data-slot']} {...mergedProps} />
      }}
    />
  )
}
