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

interface ControlHoldState {
  active: boolean
  pointerId: number | null
  pointerType: string | undefined
  downX: number
  downY: number
  delayTimer: ReturnType<typeof setTimeout> | undefined
  repeatTimer: ReturnType<typeof setInterval> | undefined
  repeatStarted: boolean
  lastTriggeredAt: number
  suppressNextClick: boolean
  suppressClickTimer: ReturnType<typeof setTimeout> | undefined
  attachedWindow: Window | undefined
  targetEl: HTMLButtonElement | null
  stepHandler: JSX.EventHandlerUnion<HTMLButtonElement, MouseEvent> | undefined
  shiftKey: boolean
  altKey: boolean
  releaseListener: ((event: PointerEvent) => void) | undefined
  blurListener: (() => void) | undefined
}

function createHoldState(): ControlHoldState {
  return {
    active: false,
    pointerId: null,
    pointerType: undefined,
    downX: 0,
    downY: 0,
    delayTimer: undefined,
    repeatTimer: undefined,
    repeatStarted: false,
    lastTriggeredAt: Number.NEGATIVE_INFINITY,
    suppressNextClick: false,
    suppressClickTimer: undefined,
    attachedWindow: undefined,
    targetEl: null,
    stepHandler: undefined,
    shiftKey: false,
    altKey: false,
    releaseListener: undefined,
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

/**
 * Handles touch and pen press-and-hold auto-repeat for `NumberInput` stepper buttons.
 *
 * Unlike mouse holds, touch/pen holds wait for the full configured `delay` before taking
 * the first repeated step so a `pointercancel` or drag-away before `delay` leaves the
 * value and callbacks untouched, while a short tap steps once through the real `click`.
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
    state.suppressNextClick = false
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
    if (state.releaseListener) {
      win.removeEventListener('pointerup', state.releaseListener, true)
      win.removeEventListener('pointercancel', state.releaseListener, true)
    }
    if (state.blurListener) {
      win.removeEventListener('blur', state.blurListener)
    }
    state.attachedWindow = undefined
    state.releaseListener = undefined
    state.blurListener = undefined
  }

  function stopHold(kind: TouchRepeatControlKind): void {
    const state = states[kind]
    clearTimers(state)
    detachReleaseListeners(state)
    state.active = false
    state.pointerId = null
    state.pointerType = undefined
    state.targetEl = null
    state.stepHandler = undefined
  }

  function scheduleSuppressedClick(state: ControlHoldState): void {
    clearSuppressedClick(state)
    state.suppressNextClick = true
    state.suppressClickTimer = setTimeout(() => {
      state.suppressNextClick = false
      state.suppressClickTimer = undefined
    }, SUPPRESSED_CLICK_TIMEOUT)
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
    if (!state.active || isControlDisabled(kind, state)) {
      stopHold(kind)
      return
    }

    const cfg = options.repeat()
    if (!cfg) {
      stopHold(kind)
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
      stopHold(kind)
      scheduleSuppressedClick(state)
    }
  }

  createEffect(
    () =>
      [options.isDisabled('increment'), options.isDisabled('decrement'), options.repeat()] as const,
    ([incDisabled, decDisabled, repeat]) => {
      if (incDisabled || !repeat) {
        stopHold('increment')
      }
      if (decDisabled || !repeat) {
        stopHold('decrement')
      }
    },
  )

  onCleanup(() => {
    stopHold('increment')
    stopHold('decrement')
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

    if (state.active) {
      stopHold(kind)
    }

    state.active = true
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
    const onRelease = (nativeEvent: PointerEvent): void => {
      if (!state.active || !matchesPointer(state, nativeEvent)) {
        return
      }
      const shouldSuppressClick = nativeEvent.type === 'pointerup' && state.repeatStarted
      stopHold(kind)
      if (shouldSuppressClick) {
        scheduleSuppressedClick(state)
      }
    }
    const onBlur = (): void => {
      if (state.active) {
        stopHold(kind)
      }
    }

    state.attachedWindow = win
    state.releaseListener = onRelease
    state.blurListener = onBlur
    win.addEventListener('pointerup', onRelease, true)
    win.addEventListener('pointercancel', onRelease, true)
    win.addEventListener('blur', onBlur)

    state.delayTimer = setTimeout(() => {
      state.delayTimer = undefined
      if (!state.active || isControlDisabled(kind, state)) {
        stopHold(kind)
        return
      }

      triggerStep(kind)

      if (!state.active || isControlDisabled(kind, state)) {
        return
      }

      state.repeatTimer = setInterval(() => {
        if (!state.active || isControlDisabled(kind, state)) {
          stopHold(kind)
          return
        }
        triggerStep(kind)
      }, cfg.interval)
    }, cfg.delay)
  }

  function handlePointerMove(kind: TouchRepeatControlKind, event: PointerEvent): void {
    const state = states[kind]
    if (!state.active || !matchesPointer(state, event)) {
      return
    }
    const dx = state.downX - event.clientX
    const dy = state.downY - event.clientY
    if (dx * dx + dy * dy > TOUCH_MOVE_TOLERANCE_SQ) {
      stopHold(kind)
    }
  }

  function handlePointerCancel(kind: TouchRepeatControlKind, event: PointerEvent): void {
    const state = states[kind]
    if (!state.active || !matchesPointer(state, event)) {
      return
    }
    stopHold(kind)
  }

  function handlePointerLeave(kind: TouchRepeatControlKind, event: PointerEvent): void {
    const state = states[kind]
    if (!state.active || !matchesPointer(state, event)) {
      return
    }
    stopHold(kind)
  }

  function handleContextMenu(kind: TouchRepeatControlKind, event: MouseEvent): void {
    const state = states[kind]
    if (state.active && isTouchLikePointer(state.pointerType ?? '') && event.cancelable) {
      event.preventDefault()
    }
  }

  function handleClick(
    kind: TouchRepeatControlKind,
    event: MouseEvent & { currentTarget: HTMLButtonElement; target: Element },
    uiOnClick: JSX.EventHandlerUnion<HTMLButtonElement, MouseEvent> | undefined,
  ): void {
    const state = states[kind]
    if (state.suppressNextClick) {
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
    handleClick,
  }
}
