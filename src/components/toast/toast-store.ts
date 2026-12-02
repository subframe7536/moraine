import { isServer } from '@solidjs/web'
import type { JSX } from '@solidjs/web'
import type { Component } from 'solid-js'
import { createRoot, createStore, runWithOwner, untrack } from 'solid-js'

import type { FeedbackCloseReason } from '../shared/overlay/feedback/feedback.types'
import { createCloseResult } from '../shared/overlay/feedback/handle'
import { createHostRegistry } from '../shared/overlay/feedback/host-registry'
import type { FeedbackHost, HostRegistry } from '../shared/overlay/feedback/host-registry'
import { assignDefined, mergeDefined, pickDefined } from '../shared/overlay/feedback/merge-defined'

import type { ToastT } from './toast.types'
export interface ToastHostDefaults {
  type?: ToastT.Variants['type'] | null
  size?: ToastT.Variants['size'] | null
  variant?: ToastT.Variants['variant'] | null
  placement?: ToastT.Variants['placement'] | null
  align?: ToastT.Variants['align'] | null
  duration?: number
  closable?: boolean
  progress?: boolean
  preventDuplicate?: boolean
  class?: ToastT.Options['class']
  classes?: ToastT.Classes
  style?: ToastT.Options['style']
  styles?: ToastT.Styles
  translations?: ToastT.Translations
}

export interface ToastHost extends FeedbackHost {
  readonly defaults: ToastHostDefaults
}

export interface ToastRecord {
  id: ToastT.Id
  hostId: string | undefined
  options: ToastT.Options
  render?: JSX.Element | Component<ToastT.ItemRenderProps>
  closed?: boolean
  bump?: number
}

interface ToastSession {
  id: ToastT.Id
  hostId: string | undefined
  options: ToastT.Options
  closed: boolean
  handle: ToastT.Handle
  settle: (reason: FeedbackCloseReason) => boolean
  onClose?: (reason: FeedbackCloseReason) => void
}

function mergeSlots<T extends object>(
  fallback: T | undefined,
  override: T | undefined,
): T | undefined {
  if (fallback === undefined) {
    return override
  }
  if (override === undefined) {
    return fallback
  }
  return mergeDefined(fallback, override)
}

export function resolveToastOptions(call: ToastT.Options, host: ToastHostDefaults): ToastT.Options {
  return {
    id: call.id,
    hostId: call.hostId,
    get title() {
      return call.title
    },
    get description() {
      return call.description
    },
    get icon() {
      return call.icon
    },
    get action() {
      return call.action
    },
    get cancel() {
      return call.cancel
    },
    onClose: call.onClose,
    type: call.type ?? host.type ?? 'default',
    size: call.size ?? host.size ?? undefined,
    variant: call.variant ?? host.variant ?? undefined,
    placement: call.placement ?? host.placement ?? 'bottom',
    align: call.align ?? host.align ?? 'end',
    duration: pickDefined(call.duration, host.duration),
    closable: pickDefined(call.closable, host.closable),
    progress: pickDefined(call.progress, host.progress),
    preventDuplicate: pickDefined(call.preventDuplicate, host.preventDuplicate),
    class: pickDefined(call.class, host.class),
    classes: mergeSlots(host.classes, call.classes),
    style: pickDefined(call.style, host.style),
    styles: mergeSlots(host.styles, call.styles),
    translations: mergeSlots(host.translations, call.translations),
  }
}

function isSameToastValue(first: unknown, second: unknown): boolean {
  if (typeof first === 'string' || typeof first === 'number') {
    if (typeof second === 'string' || typeof second === 'number') {
      return String(first) === String(second)
    }
    return false
  }
  return Object.is(first, second)
}

function isSameAction(
  first: ToastT.Action | boolean | undefined,
  second: ToastT.Action | boolean | undefined,
): boolean {
  if (first === second) {
    return true
  }
  if (!first || !second || typeof first === 'boolean' || typeof second === 'boolean') {
    return first === second
  }
  return (
    isSameToastValue(first.label, second.label) &&
    isSameToastValue(first.variant, second.variant) &&
    isSameToastValue(first.leading, second.leading)
  )
}

function isSameToastContent(first: ToastT.Options, second: ToastT.Options): boolean {
  return (
    isSameToastValue(first.title, second.title) &&
    isSameToastValue(first.description, second.description) &&
    (first.type ?? 'default') === (second.type ?? 'default') &&
    isSameAction(first.action, second.action) &&
    isSameAction(first.cancel, second.cancel)
  )
}

export interface ToastStore {
  readonly toasts: Array<ToastRecord>
  registry: HostRegistry<ToastHost>
  add: (
    options: ToastT.Options,
    render?: JSX.Element | Component<ToastT.ItemRenderProps>,
  ) => ToastT.Handle
  update: (id: ToastT.Id, options: ToastT.UpdateOptions) => void
  close: (id: ToastT.Id | undefined, reason?: FeedbackCloseReason) => void
  remove: (id: ToastT.Id) => void
  abandonHost: (hostId: string | undefined) => void
}

// `sessions` mirrors staged store writes synchronously so same-tick calls (e.g. `add` followed by
// `update`/`close` or `preventDuplicate`) stay consistent without forcing `flush()`, which would
// fail inside Solid 2 `action()` bodies or warn inside `createEffect` callbacks.

export function createToastStore(): ToastStore {
  const registry = createHostRegistry<ToastHost>('Toast')
  const [toasts, setToasts] = createStore<Array<ToastRecord>>([])
  const sessions = new Map<ToastT.Id, ToastSession>()
  let counter = 1

  const nextId = (): number => {
    let id = counter
    while (sessions.has(id)) {
      id += 1
    }
    counter = id + 1
    return id
  }

  const hostMounted = (hostId: string | undefined): boolean =>
    registry.entries().some((host) => host.id() === hostId)

  const update = (id: ToastT.Id, options: ToastT.UpdateOptions): void => {
    const session = sessions.get(id)
    if (!session || session.closed) {
      return
    }
    assignDefined(session.options, options)
    if (options.onClose) {
      session.onClose = options.onClose
    }
    setToasts((draft) => {
      const item = draft.find((entry) => entry.id === id)
      if (!item || item.closed) {
        return
      }
      assignDefined(item.options, options)
      item.bump = (item.bump ?? 0) + 1
    })
  }

  const remove = (id: ToastT.Id): void => {
    sessions.delete(id)
    setToasts((draft) => {
      const index = draft.findIndex((item) => item.id === id)
      if (index !== -1) {
        draft.splice(index, 1)
      }
    })
  }

  const close = (id: ToastT.Id | undefined, reason: FeedbackCloseReason = 'api'): void => {
    const matched = id === undefined ? undefined : sessions.get(id)
    const targets = id === undefined ? Array.from(sessions.values()) : matched ? [matched] : []
    for (const session of targets) {
      session.closed = true
      const didSettle = session.settle(reason)
      if (didSettle) {
        session.onClose?.(reason)
      }
      if (!hostMounted(session.hostId)) {
        remove(session.id)
        continue
      }
      setToasts((draft) => {
        const match = draft.find((entry) => entry.id === session.id)
        if (match && !match.closed) {
          match.closed = true
        }
      })
    }
  }

  const createHandle = (
    id: ToastT.Id,
    hostId: string | undefined,
    options: ToastT.Options,
  ): ToastT.Handle => {
    const result = createCloseResult()
    const handle: ToastT.Handle = {
      id,
      update: (next) => update(id, next),
      close: () => close(id, 'api'),
      result: result.result,
    }
    sessions.delete(id)
    sessions.set(id, {
      id,
      hostId,
      options: { ...options, id },
      closed: false,
      handle,
      settle: result.settle,
      onClose: options.onClose,
    })
    return handle
  }

  const abandonHost = (hostId: string | undefined): void => {
    if (registry.entries().some((host) => host.id() === hostId)) {
      return
    }
    const targets = Array.from(sessions.values()).filter((session) => session.hostId === hostId)
    for (const session of targets) {
      session.closed = true
      if (session.settle('api')) {
        session.onClose?.('api')
      }
      remove(session.id)
    }
  }

  const add = (
    options: ToastT.Options,
    render?: JSX.Element | Component<ToastT.ItemRenderProps>,
  ): ToastT.Handle => {
    const host = registry.require(options.hostId)
    const { hostId, defaults } = untrack(() => ({ hostId: host.id(), defaults: host.defaults }))
    const id = options.id !== undefined ? options.id : nextId()

    if (options.id !== undefined) {
      const session = sessions.get(id)
      if (session) {
        if (!session.closed) {
          update(id, options)
          return session.handle
        }
        remove(id)
      }
    }

    const prevent = options.preventDuplicate ?? defaults.preventDuplicate ?? false
    if (prevent && options.id === undefined) {
      const candidate = resolveToastOptions(options, defaults)
      let frontSession: ToastSession | undefined
      for (const session of Array.from(sessions.values()).toReversed()) {
        if (session.closed || session.hostId !== hostId) {
          continue
        }
        const resolved = resolveToastOptions(session.options, defaults)
        if (resolved.placement === candidate.placement && resolved.align === candidate.align) {
          frontSession = session
          break
        }
      }
      if (
        frontSession &&
        isSameToastContent(resolveToastOptions(frontSession.options, defaults), candidate)
      ) {
        const frontId = frontSession.id
        setToasts((draft) => {
          const item = draft.find((entry) => entry.id === frontId)
          if (item) {
            item.bump = (item.bump ?? 0) + 1
          }
        })
        return frontSession.handle
      }
    }

    const record: ToastRecord = {
      id,
      hostId,
      options: { ...options, id },
      render,
      closed: false,
    }
    const handle = createHandle(id, hostId, options)
    setToasts((draft) => {
      draft.unshift(record)
    })
    return handle
  }

  return {
    get toasts() {
      return toasts
    },
    registry,
    add,
    update,
    close,
    remove,
    abandonHost,
  }
}

let defaultStore: ToastStore | undefined

export function getDefaultToastStore(): ToastStore {
  if (isServer) {
    return createToastStore()
  }
  if (!defaultStore) {
    defaultStore = runWithOwner(null, () => createRoot(() => createToastStore()))
  }
  return defaultStore
}
