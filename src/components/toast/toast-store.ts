import { isServer } from '@solidjs/web'
import type { JSX } from '@solidjs/web'
import type { Toast as UiToast } from 'brace-ui/toast'
import type { Component } from 'solid-js'
import { createRoot, runWithOwner, untrack } from 'solid-js'

import type { FeedbackCloseReason } from '../shared/overlay/feedback/feedback.types'
import { createCloseResult } from '../shared/overlay/feedback/handle'
import { createHostRegistry } from '../shared/overlay/feedback/host-registry'
import type { FeedbackHost, HostRegistry } from '../shared/overlay/feedback/host-registry'
import {
  assignDefined,
  mergeDefinedOptional,
  pickDefined,
} from '../shared/overlay/feedback/merge-defined'

import type { ToastT } from './toast.types'
import { DEFAULT_TOAST_DURATION } from './toast.types'

export type ToastManager = ReturnType<typeof UiToast.createToastManager>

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
  /** brace-ui manager that owns this host's toast list, timers, and pause state. */
  readonly manager: ToastManager
}

/** Custom data carried on each brace-ui toast object. */
export interface ToastData {
  options: ToastT.Options
  render?: JSX.Element | Component<ToastT.ItemRenderProps>
  /** Increments when `preventDuplicate` matches this toast. */
  bump?: number
}

interface ToastSession {
  key: string
  id: ToastT.Id
  host: ToastHost
  options: ToastT.Options
  render?: JSX.Element | Component<ToastT.ItemRenderProps>
  bump: number
  closed: boolean
  /** False until brace-ui has committed the toast, so same-tick calls are replayed in order. */
  ready: boolean
  queue: Array<() => void>
  reason?: FeedbackCloseReason
  handle: ToastT.Handle
  settle: (reason: FeedbackCloseReason) => boolean
  onClose?: (reason: FeedbackCloseReason) => void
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
    duration: pickDefined(call.duration, host.duration),
    closable: pickDefined(call.closable, host.closable),
    progress: pickDefined(call.progress, host.progress),
    preventDuplicate: pickDefined(call.preventDuplicate, host.preventDuplicate),
    class: pickDefined(call.class, host.class),
    classes: mergeDefinedOptional(host.classes, call.classes),
    style: pickDefined(call.style, host.style),
    styles: mergeDefinedOptional(host.styles, call.styles),
    translations: mergeDefinedOptional(host.translations, call.translations),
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

/** brace-ui reads a `timeout` of `0` as "never auto-dismiss". */
function resolveTimeout(options: ToastT.Options): number {
  const duration = options.duration ?? DEFAULT_TOAST_DURATION
  return Number.isFinite(duration) && duration > 0 ? duration : 0
}

export interface ToastStore {
  registry: HostRegistry<ToastHost>
  add: (
    options: ToastT.Options,
    render?: JSX.Element | Component<ToastT.ItemRenderProps>,
  ) => ToastT.Handle
  /** Without `host`, every host that holds a toast with this id is updated. */
  update: (id: ToastT.Id, options: ToastT.UpdateOptions, host?: ToastHost) => void
  /** Without `host`, every host that holds a toast with this id (or every toast) is closed. */
  close: (id: ToastT.Id | undefined, reason?: FeedbackCloseReason, host?: ToastHost) => void
  /** Records why the toast is about to close when brace-ui closes it (swipe, Escape key). */
  markReason: (id: ToastT.Id, reason: FeedbackCloseReason, host: ToastHost) => void
  /** Stops or restarts the auto-close timer through brace-ui's `update` with `timeout`. */
  setTimerPaused: (id: ToastT.Id, paused: boolean, host: ToastHost) => void
  /** Closes every toast of a host that is being disposed. */
  abandonHost: (host: ToastHost) => void
}

// brace-ui commits `add` to its store on the next flush, and `update`/`close` ignore ids it has
// not committed yet. `ready` flips in a microtask queued right after `add`, which runs after that
// flush, and earlier calls are replayed in order.

export function createToastStore(): ToastStore {
  const registry = createHostRegistry<ToastHost>('Toast')
  // Sessions are scoped to the host that shows them, so the same explicit id can be live on two
  // hosts. A host's sessions are keyed by the id string it also gives brace-ui's manager.
  const sessions = new Map<ToastHost, Map<string, ToastSession>>()
  let counter = 1

  const hostSessions = (host: ToastHost): Map<string, ToastSession> => {
    let map = sessions.get(host)
    if (!map) {
      map = new Map()
      sessions.set(host, map)
    }
    return map
  }

  const allSessions = (): Array<ToastSession> =>
    Array.from(sessions.values()).flatMap((map) => Array.from(map.values()))

  /** The sessions an id refers to: one host's when `host` is given, otherwise every host's. */
  const find = (id: ToastT.Id, host?: ToastHost): Array<ToastSession> => {
    const key = String(id)
    if (host) {
      const session = sessions.get(host)?.get(key)
      return session ? [session] : []
    }
    return allSessions().filter((session) => session.key === key)
  }

  const nextId = (host: ToastHost): number => {
    const map = hostSessions(host)
    let id = counter
    while (map.has(String(id))) {
      id += 1
    }
    counter = id + 1
    return id
  }

  const send = (session: ToastSession, operation: () => void): void => {
    if (session.ready) {
      operation()
    } else {
      session.queue.push(operation)
    }
  }

  const resolve = (session: ToastSession): ToastT.Options =>
    resolveToastOptions(session.options, session.host.defaults)

  const payload = (session: ToastSession) => {
    const resolved = untrack(() => resolve(session))
    return {
      type: resolved.type ?? 'default',
      timeout: resolveTimeout(resolved),
      data: {
        options: { ...session.options },
        render: session.render,
        bump: session.bump,
      } satisfies ToastData,
    }
  }

  const finish = (session: ToastSession, reason: FeedbackCloseReason): void => {
    if (session.closed) {
      return
    }
    session.closed = true
    if (session.settle(reason)) {
      session.onClose?.(reason)
    }
  }

  const updateSession = (session: ToastSession, options: ToastT.UpdateOptions): void => {
    if (session.closed) {
      return
    }
    assignDefined(session.options, options)
    if (options.onClose) {
      session.onClose = options.onClose
    }
    // Passing `timeout` makes brace-ui restart the timer.
    send(session, () => session.host.manager.update(session.key, payload(session)))
  }

  const update = (id: ToastT.Id, options: ToastT.UpdateOptions, host?: ToastHost): void => {
    for (const session of find(id, host)) {
      updateSession(session, options)
    }
  }

  const closeSession = (session: ToastSession, reason: FeedbackCloseReason): void => {
    if (session.closed) {
      return
    }
    finish(session, session.reason ?? reason)
    send(session, () => session.host.manager.close(session.key))
  }

  const close = (
    id: ToastT.Id | undefined,
    reason: FeedbackCloseReason = 'api',
    host?: ToastHost,
  ): void => {
    const targets = id === undefined ? allSessions() : find(id, host)
    for (const session of targets) {
      closeSession(session, reason)
    }
  }

  const markReason = (id: ToastT.Id, reason: FeedbackCloseReason, host: ToastHost): void => {
    const session = sessions.get(host)?.get(String(id))
    if (session && !session.closed && session.reason === undefined) {
      session.reason = reason
      // brace-ui closes synchronously after the event; do not leak the reason to a later timeout.
      queueMicrotask(() => {
        if (session.reason === reason) {
          session.reason = undefined
        }
      })
    }
  }

  const setTimerPaused = (id: ToastT.Id, paused: boolean, host: ToastHost): void => {
    const session = sessions.get(host)?.get(String(id))
    if (!session || session.closed) {
      return
    }
    send(session, () =>
      session.host.manager.update(session.key, {
        timeout: paused ? 0 : resolveTimeout(untrack(() => resolve(session))),
      }),
    )
  }

  const abandonHost = (host: ToastHost): void => {
    for (const session of Array.from(sessions.get(host)?.values() ?? [])) {
      finish(session, 'api')
    }
    sessions.delete(host)
  }

  const add = (
    options: ToastT.Options,
    render?: JSX.Element | Component<ToastT.ItemRenderProps>,
  ): ToastT.Handle => {
    const host = registry.require(options.hostId)
    const defaults = untrack(() => host.defaults)
    const id = options.id !== undefined ? options.id : nextId(host)
    const key = String(id)
    const hostMap = hostSessions(host)

    if (options.id !== undefined) {
      const existing = hostMap.get(key)
      if (existing) {
        if (!existing.closed) {
          updateSession(existing, options)
          return existing.handle
        }
        hostMap.delete(key)
      }
    }

    const prevent = options.preventDuplicate ?? defaults.preventDuplicate ?? false
    if (prevent && options.id === undefined) {
      const candidate = resolveToastOptions(options, defaults)
      const front = Array.from(hostMap.values())
        .toReversed()
        .find((session) => !session.closed)
      if (front && isSameToastContent(resolveToastOptions(front.options, defaults), candidate)) {
        front.bump += 1
        send(front, () => front.host.manager.update(front.key, payload(front)))
        return front.handle
      }
    }

    const result = createCloseResult()
    const session: ToastSession = {
      key,
      id,
      host,
      options: { ...options, id },
      render,
      bump: 0,
      closed: false,
      ready: false,
      queue: [],
      handle: {
        id,
        update: (next) => updateSession(session, next),
        close: () => closeSession(session, 'api'),
        result: result.result,
      },
      settle: result.settle,
      onClose: options.onClose,
    }
    hostMap.set(key, session)
    host.manager.add({
      id: key,
      ...payload(session),
      onClose: () => finish(session, session.reason ?? 'timeout'),
      onRemove: () => {
        if (hostMap.get(key) === session) {
          hostMap.delete(key)
        }
      },
    })
    queueMicrotask(() => {
      session.ready = true
      const pending = session.queue.splice(0)
      for (const operation of pending) {
        operation()
      }
    })
    return session.handle
  }

  return { registry, add, update, close, markReason, setTimerPaused, abandonHost }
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
