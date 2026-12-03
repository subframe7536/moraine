import { isServer } from '@solidjs/web'
import { createEffect, getOwner } from 'solid-js'
import type { Accessor } from 'solid-js'

type EventMapForTarget<TTarget extends EventTarget> = TTarget extends Window
  ? WindowEventMap
  : TTarget extends Document
    ? DocumentEventMap
    : TTarget extends MediaQueryList
      ? MediaQueryListEventMap
      : TTarget extends HTMLElement
        ? HTMLElementEventMap
        : TTarget extends SVGElement
          ? SVGElementEventMap
          : TTarget extends Element
            ? ElementEventMap
            : Record<string, Event>

type EventTypeForTarget<TTarget extends EventTarget> = Extract<
  keyof EventMapForTarget<TTarget>,
  string
>

export type EventTargetInput<TTarget extends EventTarget> =
  | TTarget
  | null
  | undefined
  | Accessor<TTarget | null | undefined>

export type EventListenerEntry<TEvent = Event> =
  | ((event: TEvent) => void)
  | readonly [listener: (event: TEvent) => void, options?: boolean | AddEventListenerOptions]

export type EventListenerMap<TTarget extends EventTarget> = Partial<{
  [TType in EventTypeForTarget<TTarget>]: EventListenerEntry<EventMapForTarget<TTarget>[TType]>
}>

function resolveTarget<TTarget extends EventTarget>(
  target: EventTargetInput<TTarget>,
): TTarget | null | undefined {
  return typeof target === 'function' ? target() : target
}

export function attachEventListener<
  TTarget extends EventTarget,
  TType extends EventTypeForTarget<TTarget>,
>(
  target: TTarget | null | undefined,
  type: TType,
  listener: (event: EventMapForTarget<TTarget>[TType]) => void,
  options?: boolean | AddEventListenerOptions,
): VoidFunction
export function attachEventListener(
  target: EventTarget | null | undefined,
  type: string,
  listener: (event: Event) => void,
  options?: boolean | AddEventListenerOptions,
): VoidFunction {
  if (!target) {
    return () => {}
  }

  target.addEventListener(type, listener, options)

  return () => {
    target.removeEventListener(type, listener, options)
  }
}

export function attachEventListenerMap<TTarget extends EventTarget>(
  target: TTarget | null | undefined,
  listeners: EventListenerMap<TTarget>,
  options?: boolean | AddEventListenerOptions,
): VoidFunction
export function attachEventListenerMap(
  target: EventTarget | null | undefined,
  listeners: Record<string, EventListenerEntry | undefined>,
  options?: boolean | AddEventListenerOptions,
): VoidFunction {
  if (!target) {
    return () => {}
  }

  const cleanups: Array<VoidFunction> = []

  for (const [type, entry] of Object.entries(listeners)) {
    if (!entry) {
      continue
    }
    const [listener, itemOptions] = Array.isArray(entry) ? entry : [entry, undefined]
    cleanups.push(
      attachEventListener(
        target,
        type,
        listener as (event: Event) => void,
        itemOptions !== undefined ? itemOptions : options,
      ),
    )
  }

  return () => {
    for (const cleanup of cleanups) {
      cleanup()
    }
  }
}

export function createEventListener<
  TTarget extends EventTarget,
  TType extends EventTypeForTarget<TTarget>,
>(
  target: EventTargetInput<TTarget>,
  type: TType,
  listener: (event: EventMapForTarget<TTarget>[TType]) => void,
  options?: boolean | AddEventListenerOptions,
): VoidFunction {
  let stopped = false
  let currentDetach: VoidFunction | undefined

  const detach: VoidFunction = () => {
    stopped = true
    currentDetach?.()
    currentDetach = undefined
  }

  // Effect callbacks and element binds run ownerless in Solid 2; attach once and let callers return `detach`.
  if (getOwner() === null) {
    if (!isServer) {
      currentDetach = attachEventListener(resolveTarget(target), type, listener, options)
    }
    return detach
  }

  createEffect(
    () => (isServer || stopped ? undefined : resolveTarget(target)),
    (resolvedTarget) => {
      if (stopped || !resolvedTarget) {
        return
      }
      const cleanup = attachEventListener(resolvedTarget, type, listener, options)
      currentDetach = cleanup
      return () => {
        if (currentDetach === cleanup) {
          currentDetach = undefined
        }
        cleanup()
      }
    },
  )

  return detach
}

export function createEventListenerMap<TTarget extends EventTarget>(
  target: EventTargetInput<TTarget>,
  listeners: EventListenerMap<TTarget>,
  options?: boolean | AddEventListenerOptions,
): VoidFunction {
  let stopped = false
  let currentDetach: VoidFunction | undefined

  const detach: VoidFunction = () => {
    stopped = true
    currentDetach?.()
    currentDetach = undefined
  }

  if (getOwner() === null) {
    if (!isServer) {
      currentDetach = attachEventListenerMap(resolveTarget(target), listeners, options)
    }
    return detach
  }

  createEffect(
    () => (isServer || stopped ? undefined : resolveTarget(target)),
    (resolvedTarget) => {
      if (stopped || !resolvedTarget) {
        return
      }
      const cleanup = attachEventListenerMap(resolvedTarget, listeners, options)
      currentDetach = cleanup
      return () => {
        if (currentDetach === cleanup) {
          currentDetach = undefined
        }
        cleanup()
      }
    },
  )

  return detach
}
