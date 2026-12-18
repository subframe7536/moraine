import type { JSX } from '@solidjs/web'
import { createEffect, onCleanup } from 'solid-js'

import { callHandler } from '../../shared/utils'

import type { NumberInputT } from './number-input.types'

export type TouchRepeatControlKind = 'increment' | 'decrement'

export interface TouchRepeatConfig {
  delay: number
  interval: number
  throttle: number
  pointerTypes: 'all' | NumberInputT.PointerType
}

export interface CreateTouchRepeatControllerOptions {
  repeat: () => TouchRepeatConfig | false
  isDisabled: (kind: TouchRepeatControlKind) => boolean
}

const SUPPRESSED_CLICK_TIMEOUT = 400
const TOUCH_MOVE_TOLERANCE_SQ = 64

interface SuppressedClickToken {
  targetEl: HTMLButtonElement
  pointerId: number | null
  pointerType: string | undefined
  expectTrusted: boolean
}

interface ControlHoldState {
  gestureActive: boolean
  repeating: boolean
  pointerId: number | null
  pointerType: string | undefined
  downX: number
  downY: number
  delayTimer: ReturnType<typeof setTimeout> | undefined
  repeatTimer: ReturnType<typeof setInterval> | undefined
  repeatStarted: boolean
  lastTriggeredAt: number
  pendingSuppression: SuppressedClickToken | null
  suppressedClick: SuppressedClickToken | null
  suppressClickTimer: ReturnType<typeof setTimeout> | undefined
  attachedWindow: Window | undefined
  targetEl: HTMLButtonElement | null
  stepHandler: JSX.EventHandlerUnion<HTMLButtonElement, MouseEvent> | undefined
  shiftKey: boolean
  altKey: boolean
  releaseCaptureListener: ((event: PointerEvent) => void) | undefined
  releaseBubbleListener: ((event: PointerEvent) => void) | undefined
  blurListener: (() => void) | undefined
}

function createHoldState(): ControlHoldState {
  return {
    gestureActive: false,
    repeating: false,
    pointerId: null,
    pointerType: undefined,
    downX: 0,
    downY: 0,
    delayTimer: undefined,
    repeatTimer: undefined,
    repeatStarted: false,
    lastTriggeredAt: Number.NEGATIVE_INFINITY,
    pendingSuppression: null,
    suppressedClick: null,
    suppressClickTimer: undefined,
    attachedWindow: undefined,
    targetEl: null,
    stepHandler: undefined,
    shiftKey: false,
    altKey: false,
    releaseCaptureListener: undefined,
    releaseBubbleListener: undefined,
    blurListener: undefined,
  }
}

function isTouchLikePointer(pointerType: string): boolean {
  return pointerType === 'touch' || pointerType === 'pen'
}

function matchesPointer(state: ControlHoldState, event: PointerEvent): boolean {
  if (state.pointerId !== null && event.pointerId !== undefined) {
    return event.pointerId === state.pointerId
  }
  if (state.pointerType !== undefined && event.pointerType !== undefined) {
    return event.pointerType === state.pointerType
  }
  return true
}

function matchesSuppressedClick(
  token: SuppressedClickToken,
  event: MouseEvent & { currentTarget: HTMLButtonElement },
): boolean {
  if (event.currentTarget !== token.targetEl) {
    return false
  }
  if (token.expectTrusted && !event.isTrusted) {
    return false
  }

  const pointerEvent = event as MouseEvent & {
    pointerType?: string
    pointerId?: number
  }
  if (typeof pointerEvent.pointerType === 'string') {
    if (pointerEvent.pointerType === '') {
      return false
    }
    if (token.pointerType && pointerEvent.pointerType !== token.pointerType) {
      return false
    }
  } else if (token.expectTrusted && event.detail === 0) {
    return false
  }

  if (
    token.pointerId !== null &&
    typeof pointerEvent.pointerId === 'number' &&
    pointerEvent.pointerId > 0 &&
    pointerEvent.pointerId !== token.pointerId
  ) {
    return false
  }

  return true
}

/**
 * Handles touch and pen press-and-hold auto-repeat for `NumberInput` stepper buttons.
 *
 * Unlike mouse holds, touch/pen holds wait for the full configured `delay` before taking
 * the first repeated step so a `pointercancel` or drag-away before `delay` leaves the
 * value and callbacks untouched, while a short tap steps once through the real `click`.
 *
 * Repeat timer scheduling is decoupled from pointer-gesture lifetime: once a hold has
 * taken at least one repeated step, moving away or toggling `repeat`/`disabled` stops
 * further auto-repeat immediately while keeping the gesture tracked until its `pointerup`
 * so a trailing click from the same pointer sequence is still deduplicated once.
 */
export function createTouchRepeatController(options: CreateTouchRepeatControllerOptions) {
  const states: Record<TouchRepeatControlKind, ControlHoldState> = {
    increment: createHoldState(),
    decrement: createHoldState(),
  }

  function clearTimers(state: ControlHoldState): void {
    if (state.delayTimer !== undefined) {
      clearTimeout(state.delayTimer)
      state.delayTimer = undefined
    }
    if (state.repeatTimer !== undefined) {
      clearInterval(state.repeatTimer)
      state.repeatTimer = undefined
    }
  }

  function clearSuppressedClick(state: ControlHoldState): void {
    state.pendingSuppression = null
    state.suppressedClick = null
    if (state.suppressClickTimer !== undefined) {
      clearTimeout(state.suppressClickTimer)
      state.suppressClickTimer = undefined
    }
  }

  function detachReleaseListeners(state: ControlHoldState): void {
    const win = state.attachedWindow
    if (!win) {
      return
    }
    if (state.releaseCaptureListener) {
      win.removeEventListener('pointerup', state.releaseCaptureListener, true)
      win.removeEventListener('pointercancel', state.releaseCaptureListener, true)
    }
    if (state.releaseBubbleListener) {
      win.removeEventListener('pointerup', state.releaseBubbleListener, false)
    }
    if (state.blurListener) {
      win.removeEventListener('blur', state.blurListener)
    }
    state.attachedWindow = undefined
    state.releaseCaptureListener = undefined
    state.releaseBubbleListener = undefined
    state.blurListener = undefined
  }

  function endGesture(kind: TouchRepeatControlKind): void {
    const state = states[kind]
    clearTimers(state)
    detachReleaseListeners(state)
    state.repeating = false
    state.gestureActive = false
    state.pointerId = null
    state.pointerType = undefined
    state.targetEl = null
    state.stepHandler = undefined
    state.repeatStarted = false
  }

  function stopRepeating(kind: TouchRepeatControlKind): void {
    const state = states[kind]
    clearTimers(state)
    state.repeating = false
    if (!state.repeatStarted) {
      endGesture(kind)
    }
  }

  function scheduleSuppressedClick(state: ControlHoldState, token: SuppressedClickToken): void {
    clearSuppressedClick(state)
    state.suppressedClick = token
    state.suppressClickTimer = setTimeout(() => {
      if (state.suppressedClick === token) {
        state.suppressedClick = null
      }
      state.suppressClickTimer = undefined
    }, SUPPRESSED_CLICK_TIMEOUT)
  }

  function finalizePendingSuppression(
    kind: TouchRepeatControlKind,
    token: SuppressedClickToken | null,
  ): void {
    const state = states[kind]
    if (!token || state.pendingSuppression !== token) {
      return
    }
    state.pendingSuppression = null
    endGesture(kind)
    scheduleSuppressedClick(state, token)
  }

  function isTouchRepeatAllowed(pointerType: string): TouchRepeatConfig | null {
    if (!isTouchLikePointer(pointerType)) {
      return null
    }
    const cfg = options.repeat()
    if (!cfg) {
      return null
    }
    if (cfg.pointerTypes === 'all' || cfg.pointerTypes === pointerType) {
      return cfg
    }
    return null
  }

  function isControlDisabled(kind: TouchRepeatControlKind, state: ControlHoldState): boolean {
    return options.isDisabled(kind) || Boolean(state.targetEl?.disabled)
  }

  function triggerStep(kind: TouchRepeatControlKind): void {
    const state = states[kind]
    if (!state.repeating || !state.gestureActive || isControlDisabled(kind, state)) {
      stopRepeating(kind)
      return
    }

    const cfg = options.repeat()
    if (!cfg) {
      stopRepeating(kind)
      return
    }

    const throttleMs = Math.max(0, cfg.throttle)
    const now = Date.now()
    if (throttleMs > 0 && now - state.lastTriggeredAt < throttleMs) {
      return
    }

    state.lastTriggeredAt = now
    state.repeatStarted = true

    const stepEvent = new MouseEvent('click', {
      bubbles: false,
      cancelable: false,
      shiftKey: state.shiftKey,
      altKey: state.altKey,
    })
    callHandler(stepEvent, state.stepHandler)

    if (isControlDisabled(kind, state)) {
      stopRepeating(kind)
    }
  }

  createEffect(
    () =>
      [options.isDisabled('increment'), options.isDisabled('decrement'), options.repeat()] as const,
    ([incDisabled, decDisabled, repeat]) => {
      if (incDisabled || !repeat) {
        stopRepeating('increment')
      }
      if (decDisabled || !repeat) {
        stopRepeating('decrement')
      }
    },
  )

  onCleanup(() => {
    endGesture('increment')
    endGesture('decrement')
    clearSuppressedClick(states.increment)
    clearSuppressedClick(states.decrement)
  })

  function handlePointerDown(
    kind: TouchRepeatControlKind,
    event: PointerEvent & { currentTarget: HTMLButtonElement },
    uiOnClick: JSX.EventHandlerUnion<HTMLButtonElement, MouseEvent> | undefined,
  ): void {
    const state = states[kind]
    clearSuppressedClick(state)

    if (event.defaultPrevented || event.button !== 0) {
      return
    }

    const cfg = isTouchRepeatAllowed(event.pointerType)
    if (!cfg || options.isDisabled(kind) || event.currentTarget.disabled) {
      return
    }

    if (state.gestureActive) {
      endGesture(kind)
    }

    state.gestureActive = true
    state.repeating = true
    state.pointerId = event.pointerId ?? null
    state.pointerType = event.pointerType
    state.downX = event.clientX
    state.downY = event.clientY
    state.repeatStarted = false
    state.lastTriggeredAt = Number.NEGATIVE_INFINITY
    state.targetEl = event.currentTarget
    state.stepHandler = uiOnClick
    state.shiftKey = event.shiftKey
    state.altKey = event.altKey

    const win = event.currentTarget.ownerDocument.defaultView ?? window
    const onReleaseCapture = (nativeEvent: PointerEvent): void => {
      if (!state.gestureActive || !matchesPointer(state, nativeEvent)) {
        return
      }
      clearTimers(state)
      state.repeating = false

      if (nativeEvent.type !== 'pointerup' || !state.repeatStarted || !state.targetEl) {
        clearSuppressedClick(state)
        endGesture(kind)
        return
      }

      const token: SuppressedClickToken = {
        targetEl: state.targetEl,
        pointerId: state.pointerId,
        pointerType: state.pointerType,
        expectTrusted: nativeEvent.isTrusted,
      }
      state.pendingSuppression = token
      queueMicrotask(() => {
        finalizePendingSuppression(kind, token)
      })
    }
    const onReleaseBubble = (nativeEvent: PointerEvent): void => {
      if (!state.pendingSuppression || !matchesPointer(state, nativeEvent)) {
        return
      }
      finalizePendingSuppression(kind, state.pendingSuppression)
    }
    const onBlur = (): void => {
      if (state.gestureActive || state.pendingSuppression || state.suppressedClick) {
        endGesture(kind)
        clearSuppressedClick(state)
      }
    }

    state.attachedWindow = win
    state.releaseCaptureListener = onReleaseCapture
    state.releaseBubbleListener = onReleaseBubble
    state.blurListener = onBlur
    win.addEventListener('pointerup', onReleaseCapture, true)
    win.addEventListener('pointerup', onReleaseBubble, false)
    win.addEventListener('pointercancel', onReleaseCapture, true)
    win.addEventListener('blur', onBlur)

    state.delayTimer = setTimeout(() => {
      state.delayTimer = undefined
      if (!state.repeating || !state.gestureActive || isControlDisabled(kind, state)) {
        stopRepeating(kind)
        return
      }

      triggerStep(kind)

      if (!state.repeating || !state.gestureActive || isControlDisabled(kind, state)) {
        return
      }

      state.repeatTimer = setInterval(() => {
        if (!state.repeating || !state.gestureActive || isControlDisabled(kind, state)) {
          stopRepeating(kind)
          return
        }
        triggerStep(kind)
      }, cfg.interval)
    }, cfg.delay)
  }

  function handlePointerMove(kind: TouchRepeatControlKind, event: PointerEvent): void {
    const state = states[kind]
    if (!state.repeating || !state.gestureActive || !matchesPointer(state, event)) {
      return
    }
    const dx = state.downX - event.clientX
    const dy = state.downY - event.clientY
    if (dx * dx + dy * dy > TOUCH_MOVE_TOLERANCE_SQ) {
      stopRepeating(kind)
    }
  }

  function handlePointerCancel(kind: TouchRepeatControlKind, event: PointerEvent): void {
    const state = states[kind]
    if (!state.gestureActive || !matchesPointer(state, event)) {
      return
    }
    clearSuppressedClick(state)
    endGesture(kind)
  }

  function handlePointerLeave(kind: TouchRepeatControlKind, event: PointerEvent): void {
    const state = states[kind]
    if (!state.repeating || !state.gestureActive || !matchesPointer(state, event)) {
      return
    }
    stopRepeating(kind)
  }

  function handleContextMenu(kind: TouchRepeatControlKind, event: MouseEvent): void {
    const state = states[kind]
    if (state.gestureActive && isTouchLikePointer(state.pointerType ?? '') && event.cancelable) {
      event.preventDefault()
    }
  }

  function handleKeyDown(kind: TouchRepeatControlKind): void {
    clearSuppressedClick(states[kind])
  }

  function handleClick(
    kind: TouchRepeatControlKind,
    event: MouseEvent & { currentTarget: HTMLButtonElement; target: Element },
    uiOnClick: JSX.EventHandlerUnion<HTMLButtonElement, MouseEvent> | undefined,
  ): void {
    const state = states[kind]
    const token = state.suppressedClick
    if (token && matchesSuppressedClick(token, event)) {
      clearSuppressedClick(state)
      if (event.cancelable) {
        event.preventDefault()
      }
      return
    }
    callHandler(event, uiOnClick)
  }

  return {
    handlePointerDown,
    handlePointerMove,
    handlePointerCancel,
    handlePointerLeave,
    handleContextMenu,
    handleKeyDown,
    handleClick,
  }
}
