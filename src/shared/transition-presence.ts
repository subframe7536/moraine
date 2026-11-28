import type { Accessor } from 'solid-js'
import { createEffect, createSignal, onCleanup, onFlush, untrack } from 'solid-js'

import { attachEventListener } from './event-listener'
export interface CreateTransitionPresenceOptions {
  open: Accessor<boolean>
  onExitComplete?: () => void
}

export interface TransitionPresenceState {
  dataAttrs: {
    readonly 'data-closed'?: string
    readonly 'data-expanded'?: string
  }
  present: Accessor<boolean>
  /** Tracks an element until its exit animation settles; call the returned function to release it. */
  registerElement: (element: HTMLElement) => () => void
}

interface AnimationEntry {
  duration: number | undefined
  name: string
}

interface TrackedElement {
  count: number
  cleanup: () => void
}

function parseTime(value: string | undefined): number | undefined {
  const trimmed = value?.trim()

  if (!trimmed || trimmed === 'auto') {
    return undefined
  }

  if (trimmed.endsWith('ms')) {
    return Number.parseFloat(trimmed) || 0
  }

  if (trimmed.endsWith('s')) {
    return (Number.parseFloat(trimmed) || 0) * 1000
  }

  return 0
}

function getAnimationEntries(element: HTMLElement): Array<AnimationEntry> {
  const style = getComputedStyle(element)

  if (style.display === 'none') {
    return []
  }

  // JSDOM cannot resolve stylesheet animations and reports `0s` here; `auto` covers
  // engines that report it instead. Keep the element mounted until an animation event.
  if (style.animationDuration === 'auto') {
    return [{ name: '*', duration: undefined }]
  }

  const names = style.animationName
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name && name !== 'none')
  const durations = style.animationDuration.split(',').map(parseTime)
  const delays = style.animationDelay.split(',').map(parseTime)

  return names.map((name, index) => {
    const duration = durations[index % durations.length]
    const delay = delays[index % delays.length]

    return {
      name,
      duration:
        duration === undefined || delay === undefined ? undefined : Math.max(0, duration + delay),
    }
  })
}

function getChangedAnimationEntries(
  entries: Array<AnimationEntry>,
  previousNames: Array<string>,
): Array<AnimationEntry> {
  const remainingPreviousNames = new Map<string, number>()

  for (const name of previousNames) {
    remainingPreviousNames.set(name, (remainingPreviousNames.get(name) ?? 0) + 1)
  }

  return entries.filter((entry) => {
    const count = remainingPreviousNames.get(entry.name) ?? 0
    if (count === 0) {
      return true
    }

    remainingPreviousNames.set(entry.name, count - 1)
    return false
  })
}

/**
 * Keeps registered elements mounted until their CSS exit animations settle.
 */
export function createTransitionPresence(
  options: CreateTransitionPresenceOptions,
): TransitionPresenceState {
  // Whether any `registerElement` registration is live; nothing can hold an exit without one.
  const [hasRegistrations, setHasRegistrations] = createSignal(false)
  // Opening makes the content present immediately; closing keeps it present while registered
  // elements exist, until `endExit` clears it once their exit animations settle.
  const [present, setPresent] = createSignal<boolean>(
    (previous) => options.open() || ((previous ?? false) && hasRegistrations()),
  )
  const dataAttrs = {
    get 'data-closed'() {
      return options.open() ? undefined : ''
    },
    get 'data-expanded'() {
      return options.open() ? '' : undefined
    },
  }
  const registrations = new Map<number, HTMLElement>()
  const [revision, setRevision] = createSignal(0)
  const animationNames = new Map<HTMLElement, Array<string>>()
  const trackedElements = new Map<HTMLElement, TrackedElement>()
  const measuredElements = new Set<HTMLElement>()
  const pendingAnimations = new Map<HTMLElement, Array<string>>()
  let exitTimeout: ReturnType<typeof setTimeout> | undefined
  let nextRegistrationId = 0
  let disposed = false
  let exitFinished = false

  const clearPendingAnimations = (): void => {
    if (exitTimeout !== undefined) {
      clearTimeout(exitTimeout)
      exitTimeout = undefined
    }
    pendingAnimations.clear()
    measuredElements.clear()
  }

  const endExit = (): void => {
    exitFinished = true
    clearPendingAnimations()
    setPresent(false)
  }

  // Runs from animation events, microtasks, and timers, outside any reactive scope.
  const finishHiding = (): void => {
    if (
      exitFinished ||
      options.open() ||
      !present() ||
      pendingAnimations.size > 0 ||
      Array.from(trackedElements.keys()).some((element) => !measuredElements.has(element))
    ) {
      return
    }

    endExit()
    if (!disposed) {
      options.onExitComplete?.()
    }
  }

  const settleAnimation = (element: HTMLElement, animationName: string): void => {
    const pendingNames = pendingAnimations.get(element)
    if (!pendingNames) {
      return
    }

    const index = animationName
      ? pendingNames.findIndex((name) => name === animationName || name === '*')
      : pendingNames.length === 1
        ? 0
        : -1
    if (index < 0) {
      return
    }

    pendingNames.splice(index, 1)
    if (pendingNames.length === 0) {
      pendingAnimations.delete(element)
    }

    finishHiding()
  }

  const retainElement = (element: HTMLElement): void => {
    const tracked = trackedElements.get(element)
    if (tracked) {
      tracked.count += 1
      return
    }

    const entries = getAnimationEntries(element)
    measuredElements.delete(element)
    animationNames.set(
      element,
      untrack(options.open) && !entries.some((entry) => entry.name === '*')
        ? entries.map((entry) => entry.name)
        : [],
    )
    const onAnimationStart = (event: AnimationEvent): void => {
      if (event.target !== event.currentTarget || !options.open()) {
        return
      }

      const entries = getAnimationEntries(element)
      animationNames.set(
        element,
        entries.some((entry) => entry.name === '*') ? [] : entries.map((entry) => entry.name),
      )
    }
    const onAnimationSettled = (event: AnimationEvent): void => {
      if (event.target === event.currentTarget) {
        settleAnimation(element, event.animationName)
      }
    }
    const removeStartListener = attachEventListener(element, 'animationstart', onAnimationStart)
    const removeEndListener = attachEventListener(element, 'animationend', onAnimationSettled)
    const removeCancelListener = attachEventListener(element, 'animationcancel', onAnimationSettled)

    trackedElements.set(element, {
      count: 1,
      cleanup: () => {
        removeStartListener()
        removeEndListener()
        removeCancelListener()
      },
    })
  }

  const releaseElement = (element: HTMLElement): void => {
    const tracked = trackedElements.get(element)
    if (!tracked) {
      return
    }

    tracked.count -= 1
    if (tracked.count > 0) {
      return
    }

    tracked.cleanup()
    trackedElements.delete(element)
    measuredElements.delete(element)
    animationNames.delete(element)
    pendingAnimations.delete(element)
    queueMicrotask(() => {
      if (!disposed) {
        finishHiding()
      }
    })
  }

  const addRegistration = (element: HTMLElement): number => {
    const registrationId = nextRegistrationId++
    retainElement(element)
    registrations.set(registrationId, element)
    setRevision((current) => current + 1)
    setHasRegistrations(true)
    return registrationId
  }

  const removeRegistration = (registrationId: number): void => {
    const element = registrations.get(registrationId)
    registrations.delete(registrationId)
    setHasRegistrations(registrations.size > 0)

    if (element) {
      releaseElement(element)
    }
  }

  onCleanup(() => {
    disposed = true
    clearPendingAnimations()
    for (const tracked of trackedElements.values()) {
      tracked.cleanup()
    }
    trackedElements.clear()
    animationNames.clear()
  })

  createEffect(
    () => [options.open(), present(), !options.open() && present() ? revision() : 0] as const,
    ([open, isPresent]) => {
      const currentElements = Array.from(new Set(registrations.values()))

      if (open) {
        exitFinished = false
        clearPendingAnimations()
        return
      }

      if (!isPresent || exitFinished) {
        return
      }

      let cancelled = false

      onFlush(() => {
        if (cancelled || disposed) {
          return
        }

        pendingAnimations.clear()
        measuredElements.clear()
        let timeoutDuration = 0
        let hasUnknownDuration = false

        for (const element of currentElements) {
          measuredElements.add(element)
          if (!element.isConnected) {
            continue
          }

          const entries = getChangedAnimationEntries(
            getAnimationEntries(element),
            animationNames.get(element) ?? [],
          ).filter((entry) => entry.duration === undefined || entry.duration > 0)
          if (entries.length === 0) {
            continue
          }

          pendingAnimations.set(
            element,
            entries.map((entry) => entry.name),
          )
          for (const entry of entries) {
            if (entry.duration === undefined) {
              hasUnknownDuration = true
            } else {
              timeoutDuration = Math.max(timeoutDuration, entry.duration)
            }
          }
        }

        if (pendingAnimations.size === 0) {
          finishHiding()
          return
        }

        if (!hasUnknownDuration) {
          exitTimeout = setTimeout(() => {
            exitTimeout = undefined
            pendingAnimations.clear()
            finishHiding()
          }, timeoutDuration)
        }
      })

      return () => {
        cancelled = true
        if (exitTimeout !== undefined) {
          clearTimeout(exitTimeout)
          exitTimeout = undefined
        }
      }
    },
  )

  // An exit with no registered element ends through `present` itself rather than `endExit`.
  createEffect(present, (isPresent, wasPresent) => {
    if (!wasPresent || isPresent || exitFinished) {
      return
    }
    exitFinished = true
    clearPendingAnimations()
    if (!disposed) {
      untrack(() => options.onExitComplete?.())
    }
  })

  return {
    dataAttrs,
    present,
    registerElement(element) {
      const registrationId = addRegistration(element)
      let active = true

      return () => {
        if (!active) {
          return
        }

        active = false
        removeRegistration(registrationId)
      }
    },
  }
}
