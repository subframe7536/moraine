import { isServer } from '@solidjs/web'
import type { Accessor } from 'solid-js'
import { createEffect, createMemo, createSignal, onCleanup, onSettled, untrack } from 'solid-js'

import { createContextProvider } from '../../../shared/create-context-provider'

import { acquireBodyScrollLock } from './scroll-lock'

export interface OverlayOwnerContextValue {
  readonly ownerDocument: Accessor<Document | undefined>
  readonly isSettled: Accessor<boolean>
  readonly registerOpenDescendant: () => () => void
}

export const [OverlayOwnerProvider, useOptionalOverlayOwner] =
  /* @__PURE__ */ createContextProvider<OverlayOwnerContextValue | null>('OverlayOwner', null)

function getNodeDocument(node: Node | undefined): Document | undefined {
  if (!node) {
    return undefined
  }
  if (node.nodeType === 9) {
    return node as Document
  }
  return node.ownerDocument ?? undefined
}

export interface OverlayOwnerOptions<TMount extends Node = Element | ShadowRoot> {
  open: Accessor<boolean>
  takesInitialFocus?: Accessor<boolean>
  explicitMount: Accessor<TMount | undefined>
  triggerElement: Accessor<HTMLElement | undefined>
}

export interface OverlayOwnerState<TMount extends Node = Element | ShadowRoot> {
  readonly mount: Accessor<TMount | HTMLElement | undefined>
  readonly ownerDocument: Accessor<Document | undefined>
  readonly isSettled: Accessor<boolean>
  readonly hasOpenDescendant: Accessor<boolean>
  readonly context: OverlayOwnerContextValue
}

/**
 * Tracks reactive owner-document adoption and nested open overlays across
 * `DialogShell` (`Dialog`, `AlertDialog`, `Sheet`) and `Drawer` so portals
 * mount into the adopted document without touching the parent document and
 * lower layers do not steal initial focus from an already-open descendant.
 */
export function createOverlayOwner<TMount extends Node = Element | ShadowRoot>(
  options: OverlayOwnerOptions<TMount>,
): OverlayOwnerState<TMount> {
  const parentOwner = useOptionalOverlayOwner()
  const [triggerDocument, setTriggerDocument] = createSignal<Document | undefined>(undefined)
  const [triggerSettled, setTriggerSettled] = createSignal(false)
  let openDescendantCount = 0

  const syncTrigger = (
    trigger: HTMLElement | undefined,
    parentDoc: Document | undefined,
    allowUnconnectedSettle: boolean,
  ) => {
    if (isServer || !trigger) {
      setTriggerDocument(undefined)
      setTriggerSettled(true)
      return
    }
    if (trigger.isConnected) {
      if (parentDoc && trigger.ownerDocument !== parentDoc && !allowUnconnectedSettle) {
        setTriggerDocument(undefined)
        setTriggerSettled(false)
        return
      }
      setTriggerDocument(trigger.ownerDocument)
      setTriggerSettled(true)
    } else {
      setTriggerDocument(undefined)
      setTriggerSettled(allowUnconnectedSettle)
    }
  }

  createEffect(
    () => ({
      trigger: options.triggerElement(),
      parentDoc: parentOwner?.ownerDocument(),
    }),
    ({ trigger, parentDoc }) => {
      if (isServer || !trigger) {
        setTriggerDocument(undefined)
        setTriggerSettled(true)
        return
      }

      syncTrigger(trigger, parentDoc, false)
      let cancelled = false
      queueMicrotask(() => {
        if (!cancelled) {
          syncTrigger(
            trigger,
            untrack(() => parentOwner?.ownerDocument()),
            true,
          )
        }
      })

      return () => {
        cancelled = true
      }
    },
  )

  onSettled(() => {
    if (isServer) {
      return
    }
    const trigger = untrack(options.triggerElement)
    if (!trigger) {
      return
    }
    syncTrigger(
      trigger,
      untrack(() => parentOwner?.ownerDocument()),
      false,
    )
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) {
        syncTrigger(
          untrack(options.triggerElement),
          untrack(() => parentOwner?.ownerDocument()),
          true,
        )
      }
    })
    return () => {
      cancelled = true
    }
  })

  const isSettled = createMemo(() => {
    if (isServer) {
      return true
    }
    if (parentOwner && !parentOwner.isSettled()) {
      return false
    }
    if (options.explicitMount()) {
      return true
    }
    if (!options.triggerElement()) {
      return true
    }
    return triggerSettled()
  })

  const ownerDocument = createMemo<Document | undefined>(() => {
    const explicitDoc = getNodeDocument(options.explicitMount())
    if (explicitDoc) {
      return explicitDoc
    }
    if (parentOwner && !parentOwner.isSettled()) {
      return parentOwner.ownerDocument()
    }
    const trigger = options.triggerElement()
    const liveTriggerDoc = trigger?.isConnected ? trigger.ownerDocument : undefined
    return triggerDocument() ?? liveTriggerDoc ?? parentOwner?.ownerDocument()
  })

  const mount = createMemo<TMount | HTMLElement | undefined>(() => {
    const explicit = options.explicitMount()
    if (explicit) {
      return explicit
    }
    const targetDoc = ownerDocument()
    const targetBody = targetDoc?.body
    if (!targetBody || (typeof document !== 'undefined' && targetBody === document.body)) {
      return undefined
    }
    return targetBody
  })

  const claimsInitialFocus = () => options.open() && (options.takesInitialFocus?.() ?? true)

  let registeredWithParent = false
  let releaseParentDescendant: (() => void) | undefined

  const syncParentDescendant = (claimsFocus: boolean) => {
    if (!parentOwner) {
      return
    }
    if (claimsFocus && !registeredWithParent) {
      registeredWithParent = true
      releaseParentDescendant = parentOwner.registerOpenDescendant()
    } else if (!claimsFocus && registeredWithParent) {
      registeredWithParent = false
      releaseParentDescendant?.()
      releaseParentDescendant = undefined
    }
  }

  if (!isServer && untrack(claimsInitialFocus)) {
    syncParentDescendant(true)
  }

  createEffect(claimsInitialFocus, (claimsFocus) => {
    syncParentDescendant(claimsFocus)
  })

  onCleanup(() => {
    syncParentDescendant(false)
  })

  const registerOpenDescendant = (): (() => void) => {
    openDescendantCount += 1
    const releaseParent = parentOwner?.registerOpenDescendant()
    let released = false
    return () => {
      if (released) {
        return
      }
      released = true
      openDescendantCount = Math.max(0, openDescendantCount - 1)
      releaseParent?.()
    }
  }

  return {
    mount,
    ownerDocument,
    isSettled,
    hasOpenDescendant: () => openDescendantCount > 0,
    context: {
      ownerDocument,
      isSettled,
      registerOpenDescendant,
    },
  }
}

export interface OverlayScrollLockOptions {
  enabled: Accessor<boolean>
  element: Accessor<HTMLElement | undefined>
  ownerDocument?: Accessor<Document | undefined>
  isSettled?: Accessor<boolean>
}

/**
 * Acquires the shared body/ancestor scroll lock only once the overlay element
 * is connected in its settled owner document, rebinding cleanly if adoption or
 * reactive portal remounting moves it to another document.
 */
export function useOverlayScrollLock(options: OverlayScrollLockOptions): void {
  // Memoized so a flip that keeps the lock enabled (open -> exiting) does not re-acquire it.
  const enabled = createMemo(() => options.enabled())
  createEffect(
    () => {
      if (isServer || !enabled()) {
        return undefined
      }
      if (options.isSettled && !options.isSettled()) {
        return undefined
      }
      return {
        element: options.element(),
        expectedDocument: options.ownerDocument?.(),
      }
    },
    (state) => {
      const element = state?.element
      if (!element) {
        return
      }

      let cancelled = false
      let lockedDocument: Document | undefined
      let release: (() => void) | undefined

      const syncLock = () => {
        if (cancelled || !element.isConnected) {
          return
        }
        const expectedDocument = state.expectedDocument
        if (expectedDocument && element.ownerDocument !== expectedDocument) {
          return
        }
        const nextDocument = element.ownerDocument
        if (release && lockedDocument === nextDocument) {
          return
        }
        release?.()
        lockedDocument = nextDocument
        release = acquireBodyScrollLock(element)
      }

      syncLock()
      queueMicrotask(syncLock)

      return () => {
        cancelled = true
        release?.()
        release = undefined
        lockedDocument = undefined
      }
    },
  )
}

export type OverlayInitialFocusInput =
  | HTMLElement
  | (() => HTMLElement | undefined)
  | false
  | undefined

export type ResolvedOverlayInitialFocus =
  | HTMLElement
  | (() => HTMLElement | false | undefined)
  | false
  | undefined

/**
 * Resolves the `initialFocus` target passed to an underlying Brace popup when
 * an eligible open descendant may already own focus. Preserves caller callback
 * invocation while returning `false` so lower layers do not steal focus from
 * the topmost modal.
 */
export function resolveOverlayInitialFocus(
  target: OverlayInitialFocusInput,
  hasOpenDescendant: () => boolean,
): ResolvedOverlayInitialFocus {
  if (typeof target === 'function') {
    return () => {
      const resolved = target()
      return hasOpenDescendant() ? false : resolved
    }
  }
  return hasOpenDescendant() ? false : target
}
