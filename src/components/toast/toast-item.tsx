import type { JSX } from '@solidjs/web'
import { Toast as UiToast } from 'brace-ui/toast'
import type { Component } from 'solid-js'
import { createEffect, createMemo, createSignal, onSettled, Show, untrack } from 'solid-js'

import { useRecipe } from '../../provider'
import { useMessages } from '../../provider/locale/locale-context'
import { hasContent } from '../../shared/jsx-content'
import { renderWithProps } from '../../shared/render-with-props'
import { Button } from '../button'
import { Icon } from '../icon'
import { createActionRunner } from '../shared/overlay/feedback/action-runner'
import { FeedbackActionButton } from '../shared/overlay/feedback/feedback-action'
import { resolveFeedbackIcon } from '../shared/overlay/feedback/feedback-icons'
import type { FeedbackAction } from '../shared/overlay/feedback/feedback.types'

import { resolveToastOptions } from './toast-store'
import type { ToastHostDefaults, ToastRecord, ToastStore } from './toast-store'
import { createToastTimer } from './toast-timer'
import { defaultToastMessages } from './toast.messages'
import { toastRecipe, TOAST_PROGRESS_CLASS } from './toast.recipe'
import type { ToastT } from './toast.types'

/** Matches recipe `duration-400`. Swipe-out uses `duration-200`. */
const TOAST_EXIT_MS = 400
const TOAST_SWIPE_EXIT_MS = 200

type SwipeDirection = 'up' | 'down' | 'left' | 'right'

export interface ToastItemProps {
  toast: ToastRecord
  index: number
  toastsCount: number
  maxVisible: number
  offsetY: number
  expanded: boolean
  paused?: boolean
  host: ToastHostDefaults
  store: ToastStore
  toastManager: ReturnType<typeof UiToast.createToastManager>
  itemRender?: Component<ToastT.ItemRenderProps>
  gap: number
  onHeight: (id: ToastT.Id, height: number) => void
}

interface ToastRestPose {
  front: boolean
  expanded: boolean
  scale: number
  y: number
  z: number
}

function cancelAction(value: ToastT.Options['cancel']): FeedbackAction | undefined {
  if (!value || typeof value === 'boolean') {
    return undefined
  }
  return value
}

function showsCancel(value: ToastT.Options['cancel']): boolean {
  return value !== undefined && value !== false
}

function isSwipeDirection(value: string | null | undefined): value is SwipeDirection {
  return value === 'left' || value === 'right' || value === 'up' || value === 'down'
}

export function ToastItem(props: ToastItemProps): JSX.Element {
  const options = createMemo(() => resolveToastOptions(props.toast.options, props.host))
  const messages = useMessages('toast', defaultToastMessages, () => options().translations)
  const runner = createActionRunner({
    closed: () => Boolean(props.toast.closed),
    onFinish: (kind) => props.store.close(props.toast.id, kind),
  })
  const presentation: ToastT.ItemRenderProps = {
    get id() {
      return props.toast.id
    },
    get options() {
      return options()
    },
    pending: runner.pending,
    action: (event) => runner.run('action', event, options().action?.onClick),
    cancel: (event) => runner.run('cancel', event, cancelAction(options().cancel)?.onClick),
    close: (reason = 'dismiss') => props.store.close(props.toast.id, reason),
    update: (next) => props.store.update(props.toast.id, next),
    get index() {
      return props.index
    },
    get expanded() {
      return props.expanded
    },
  }

  let itemRef: HTMLLIElement | undefined
  let exitTimerId: ReturnType<typeof setTimeout> | undefined
  let exitNotBefore = 0

  const [mounted, setMounted] = createSignal(false)
  const [measuredHeight, setMeasuredHeight] = createSignal(0)
  const [swiping, setSwiping] = createSignal(false)
  const [swipeOutDirection, setSwipeOutDirection] = createSignal<SwipeDirection | null>(null)
  const removed = () => Boolean(props.toast.closed)

  const isFront = () => props.index === 0
  const isVisible = () => props.index < props.maxVisible
  const isLoading = () => options().type === 'loading'
  const isTop = () => options().placement === 'top'
  const lift = () => (isTop() ? 1 : -1)

  const uiToastId = () => `moraine-toast-${String(props.toast.id)}`

  const swipeDirections = createMemo<Array<SwipeDirection>>(() => {
    if (isLoading()) {
      return []
    }
    const align = options().align ?? 'end'
    const vertical: SwipeDirection = isTop() ? 'up' : 'down'
    if (align === 'start') {
      return ['left', vertical]
    }
    if (align === 'end') {
      return ['right', vertical]
    }
    return ['left', 'right', vertical]
  })

  createEffect(uiToastId, (id) => {
    props.toastManager.add({
      id,
      timeout: 0,
      onClose: () => {
        const direction = itemRef?.getAttribute('data-swipe-direction')
        if (isSwipeDirection(direction)) {
          setSwipeOutDirection(direction)
        }
        props.store.close(props.toast.id, 'dismiss')
      },
    })
    return () => {
      props.toastManager.close(id)
    }
  })

  const uiToast = createMemo(() => ({
    id: uiToastId(),
    type: options().type ?? 'default',
    limited: !isVisible(),
    transitionStatus: removed()
      ? ('ending' as const)
      : mounted()
        ? undefined
        : ('starting' as const),
  }))

  const timer = createToastTimer({
    toast: () => props.toast,
    options,
    paused: () => Boolean(props.paused),
    swiping,
    running: () => runner.pending() !== undefined,
    isLoading,
    onTimeout: () => props.store.close(props.toast.id, 'timeout'),
  })

  // Snapshot the last open pose when closing so exit animations smoothly fade out in place.
  const restPose = createMemo<ToastRestPose | undefined>((previous) => {
    if (!removed()) {
      return undefined
    }
    return previous ?? untrack(snapshotRestPose)
  })

  function snapshotRestPose(): ToastRestPose {
    const index = props.index
    const liftValue = isTop() ? 1 : -1
    return {
      front: index === 0,
      expanded: props.expanded,
      scale: props.expanded || index === 0 ? 1 : Math.max(0.85, 1 - index * 0.05),
      y: props.expanded ? liftValue * props.offsetY : liftValue * index * props.gap,
      z: Math.max(0, props.toastsCount - index - 1),
    }
  }

  const scale = () => {
    const rest = restPose()
    if (rest) {
      return rest.scale
    }
    if (props.expanded || isFront()) {
      return 1
    }
    return Math.max(0.85, 1 - props.index * 0.05)
  }

  const currentYOffset = () => {
    const rest = restPose()
    if (rest) {
      return rest.y
    }
    if (props.expanded) {
      return lift() * props.offsetY
    }
    return lift() * (props.index * props.gap)
  }

  const finishDelete = () => {
    if (exitTimerId) {
      clearTimeout(exitTimerId)
      exitTimerId = undefined
    }
    props.store.remove(props.toast.id)
  }

  const handleEndTransition = (event: Event) => {
    if (!removed() || event.target !== itemRef || event.type === 'animationend') {
      return
    }
    const elapsed = event instanceof TransitionEvent ? event.elapsedTime : 0
    if (elapsed > 0 && performance.now() < exitNotBefore) {
      return
    }
    finishDelete()
  }

  createEffect(
    () => (removed() ? props.toast.id : undefined),
    (closedId) => {
      if (closedId === undefined) {
        return
      }
      untrack(() => props.onHeight(closedId, 0))
      const exitMs = untrack(swipeOutDirection) !== null ? TOAST_SWIPE_EXIT_MS : TOAST_EXIT_MS
      exitNotBefore = performance.now() + exitMs - 48
      exitTimerId = setTimeout(finishDelete, exitMs)
      return () => {
        if (exitTimerId) {
          clearTimeout(exitTimerId)
          exitTimerId = undefined
        }
      }
    },
  )

  const transform = createMemo(() => {
    const direction = swipeOutDirection()
    if (direction) {
      if (direction === 'left') {
        return `translate3d(-100%, ${currentYOffset()}px, 0) scale(${scale()})`
      }
      if (direction === 'right') {
        return `translate3d(100%, ${currentYOffset()}px, 0) scale(${scale()})`
      }
      if (direction === 'up') {
        return `translate3d(0, calc(${currentYOffset()}px - 100%), 0) scale(${scale()})`
      }
      return `translate3d(0, calc(${currentYOffset()}px + 100%), 0) scale(${scale()})`
    }
    const rest = restPose()
    if (rest) {
      if (rest.front) {
        return `translate3d(0, ${lift() * -100}%, 0) scale(1)`
      }
      if (rest.expanded) {
        const exitShift = lift() > 0 ? '-100%' : '100%'
        return `translate3d(0, calc(${rest.y}px + ${exitShift}), 0) scale(1)`
      }
      return `translate3d(0, ${rest.y}px, 0) scale(${rest.scale})`
    }
    if (!mounted()) {
      return `translate3d(0, ${lift() * -100}%, 0) scale(1)`
    }
    return `translate3d(0, ${currentYOffset()}px, 0) scale(${scale()})`
  })

  const {
    slots: {
      item: itemSlot,
      icon: iconSlot,
      wrapper: wrapperSlot,
      title: titleSlot,
      description: descriptionSlot,
      actions: actionsSlot,
      close: closeSlot,
      progress: progressSlot,
    },
    slotWith,
  } = useRecipe(
    toastRecipe,
    {
      get type() {
        return options().type
      },
      get size() {
        return options().size
      },
      get variant() {
        return options().variant
      },
      get placement() {
        return options().placement
      },
      get align() {
        return options().align
      },
      get class() {
        return options().class
      },
      get style() {
        return options().style
      },
      get classes() {
        return options().classes
      },
      get styles() {
        return options().styles
      },
    },
    {
      slot: 'item',
      data: {
        item: {
          front: () => isFront(),
          behind: () => !isFront(),
          expanded: () => props.expanded,
          limited: () => !isVisible(),
          bump: () => timer.isBumping(),
          swiping,
          swipeOut: () => swipeOutDirection() !== null,
          closed: () => removed(),
        },
      },
      enforced: {
        item: () => {
          const measured = measuredHeight()
          const rest = restPose()
          return {
            style: {
              ...(swiping() ? {} : { transform: transform() }),
              opacity: !mounted() || removed() || !isVisible() ? 0 : 1,
              height: measured > 0 ? `${measured}px` : 'auto',
              'z-index': rest
                ? rest.front
                  ? props.toastsCount + 10
                  : rest.z
                : Math.max(1, props.toastsCount - props.index),
            },
          }
        },
      },
    },
  )

  const measureHeight = () => {
    if (!itemRef) {
      return
    }
    const originalHeight = itemRef.style.height
    itemRef.style.height = 'auto'
    const next = itemRef.offsetHeight || itemRef.getBoundingClientRect().height
    itemRef.style.height = originalHeight
    if (next > 0) {
      setMeasuredHeight(next)
      props.onHeight(props.toast.id, next)
    }
  }

  onSettled(() => {
    measureHeight()
    const rafId = requestAnimationFrame(() => setMounted(true))
    return () => {
      cancelAnimationFrame(rafId)
      props.onHeight(props.toast.id, 0)
    }
  })

  createEffect(
    () => [
      options().title,
      options().description,
      options().action,
      options().cancel,
      options().size,
      props.toast.render,
    ],
    () => {
      let cancelled = false
      queueMicrotask(() => {
        if (!cancelled) {
          measureHeight()
        }
      })
      return () => {
        cancelled = true
      }
    },
    { defer: true },
  )

  const title = createMemo(() => options().title)
  const description = createMemo(() => options().description)
  const icon = createMemo(() => resolveFeedbackIcon({ type: options().type, icon: options().icon }))

  const cancelSlot = slotWith('cancel', {
    own: () => ({
      class: cancelAction(options().cancel)?.class,
      style: cancelAction(options().cancel)?.style,
    }),
  })
  const actionSlot = slotWith('action', {
    own: () => ({
      class: options().action?.class,
      style: options().action?.style,
    }),
  })

  const RenderToastItem = (
    rootProps: JSX.HTMLAttributes<HTMLLIElement>,
    state: UiToast.Root.State,
  ) => {
    createEffect(
      () => state.swiping,
      (value) => {
        setSwiping(value)
      },
    )
    return <li {...rootProps} />
  }

  return (
    <UiToast.Root
      toast={uiToast()}
      swipeDirection={swipeDirections()}
      render={RenderToastItem}
      ref={(element: HTMLElement | null) => {
        itemRef = (element as HTMLLIElement | null) ?? undefined
      }}
      data-slot="toast-item"
      role={options().type === 'error' ? 'alert' : 'status'}
      tabindex={0}
      {...itemSlot}
      onTransitionEnd={handleEndTransition}
      onAnimationEnd={handleEndTransition}
    >
      <Show
        when={props.toast.render ?? props.itemRender}
        keyed
        fallback={
          <>
            <Show when={icon()}>
              {(source) => (
                <div data-slot="toast-icon" {...iconSlot}>
                  <Icon name={source()} />
                </div>
              )}
            </Show>
            <div data-slot="toast-wrapper" {...wrapperSlot}>
              <Show when={hasContent(title())}>
                <div data-slot="toast-title" {...titleSlot}>
                  {title()}
                </div>
              </Show>
              <Show when={hasContent(description())}>
                <div data-slot="toast-description" {...descriptionSlot}>
                  {description()}
                </div>
              </Show>
            </div>
            <Show when={showsCancel(options().cancel) || options().action}>
              <div data-slot="toast-actions" {...actionsSlot}>
                <Show when={showsCancel(options().cancel)}>
                  <FeedbackActionButton
                    action={cancelAction(options().cancel)}
                    label={messages().cancel}
                    variant="soft"
                    tone="neutral"
                    size="sm"
                    loading={runner.pending() === 'cancel'}
                    disabled={runner.pending() === 'action'}
                    slotName="toast-cancel"
                    {...cancelSlot}
                    onClick={(event) => presentation.cancel(event)}
                  />
                </Show>
                <Show when={options().action}>
                  <FeedbackActionButton
                    action={options().action}
                    label={options().action?.label}
                    variant="solid"
                    tone="primary"
                    size="sm"
                    loading={runner.pending() === 'action'}
                    disabled={runner.pending() === 'cancel'}
                    slotName="toast-action"
                    {...actionSlot}
                    onClick={(event) => presentation.action(event)}
                  />
                </Show>
              </div>
            </Show>
            <Show when={options().closable && !isLoading()}>
              <Button
                data-slot="toast-close"
                size="icon-md"
                variant="ghost"
                tone="neutral"
                leading="icon-close"
                aria-label={messages().close}
                {...closeSlot}
                onClick={() => presentation.close('dismiss')}
              />
            </Show>
            <Show when={options().progress && !isLoading()}>
              <div data-slot="toast-progress" {...progressSlot}>
                <Show when={timer.progressEpoch()} keyed>
                  {(_epoch) => (
                    <div
                      data-slot="toast-progress-indicator"
                      class={TOAST_PROGRESS_CLASS}
                      style={{
                        'animation-duration': `${timer.initialDuration()}ms`,
                        'animation-play-state': timer.isPaused() ? 'paused' : 'running',
                      }}
                    />
                  )}
                </Show>
              </div>
            </Show>
          </>
        }
      >
        {(render) => renderWithProps(render, presentation)}
      </Show>
    </UiToast.Root>
  )
}
