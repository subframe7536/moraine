import type { JSX } from '@solidjs/web'
import { Toast as UiToast } from 'brace-ui/toast'
import type { Component } from 'solid-js'
import { createEffect, createMemo, createSignal, Show } from 'solid-js'

import { useRecipe } from '../../provider'
import { useLocale, useMessages } from '../../provider/locale/locale-context'
import { renderWithProps } from '../../shared/render-with-props'
import { Button } from '../button'
import { Icon } from '../icon'
import { createActionRunner } from '../shared/overlay/feedback/action-runner'
import { FeedbackActionButton } from '../shared/overlay/feedback/feedback-action'
import { resolveFeedbackIcon } from '../shared/overlay/feedback/feedback-icons'
import type { FeedbackAction } from '../shared/overlay/feedback/feedback.types'

import { resolveToastOptions } from './toast-store'
import type { ToastData, ToastHost, ToastHostDefaults, ToastStore } from './toast-store'
import { defaultToastMessages } from './toast.messages'
import { toastRecipe, TOAST_CONTENT_CLASS, TOAST_PROGRESS_CLASS } from './toast.recipe'
import type { ToastT } from './toast.types'

type SwipeDirection = 'up' | 'down' | 'left' | 'right'

export interface ToastItemProps {
  toast: UiToast.Root.ToastObject<ToastData>
  /** Position among the toasts that are not closing; `0` is the front toast. */
  index: number
  host: ToastHostDefaults
  /** The host that shows this toast, so ids resolve within it. */
  owner: ToastHost
  store: ToastStore
  itemRender?: Component<ToastT.ItemRenderProps>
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

export function ToastItem(props: ToastItemProps): JSX.Element {
  const { dir } = useLocale()
  const data = () => props.toast.data as ToastData
  const options = createMemo(() => resolveToastOptions(data().options, props.host))
  const toastId = () => data().options.id as ToastT.Id
  const messages = useMessages('toast', defaultToastMessages, () => options().translations)
  const runner = createActionRunner({
    closed: () => props.toast.transitionStatus === 'ending',
    onFinish: (kind) => props.store.close(toastId(), kind, props.owner),
  })
  const [expanded, setExpanded] = createSignal(false)
  const [swiping, setSwiping] = createSignal(false)
  const [bumping, setBumping] = createSignal(false)
  const presentation: ToastT.ItemRenderProps = {
    get id() {
      return toastId()
    },
    get options() {
      return options()
    },
    pending: runner.pending,
    action: (event) => runner.run('action', event, options().action?.onClick),
    cancel: (event) => runner.run('cancel', event, cancelAction(options().cancel)?.onClick),
    close: (reason = 'dismiss') => props.store.close(toastId(), reason, props.owner),
    update: (next) => props.store.update(toastId(), next, props.owner),
    get index() {
      return props.index
    },
    get expanded() {
      return expanded()
    },
  }

  const isFront = () => props.index === 0
  const isLoading = () => options().type === 'loading'
  const isTop = () => props.host.placement === 'top'

  const swipeDirections = createMemo<Array<SwipeDirection>>(() => {
    if (isLoading()) {
      return []
    }
    const align = props.host.align ?? 'end'
    const vertical: SwipeDirection = isTop() ? 'up' : 'down'
    // The edge the toast sits against is the swipe-away direction, and it flips in right-to-left.
    const start: SwipeDirection = dir() === 'rtl' ? 'right' : 'left'
    const end: SwipeDirection = dir() === 'rtl' ? 'left' : 'right'
    if (align === 'start') {
      return [start, vertical]
    }
    if (align === 'end') {
      return [end, vertical]
    }
    return ['left', 'right', vertical]
  })

  // brace-ui pauses its own timers on hover, focus, window blur, and swipes. A pending action
  // promise is moraine's own state, so it stops the timer through `update` with `timeout`.
  createEffect(
    () => [toastId(), runner.pending() !== undefined] as const,
    ([id, pending]) => {
      props.store.setTimerPaused(id, pending, props.owner)
    },
    { defer: true },
  )

  createEffect(
    () => data().bump,
    (bump) => {
      if (!bump) {
        return
      }
      setBumping(true)
      const timerId = setTimeout(() => setBumping(false), 240)
      return () => clearTimeout(timerId)
    },
    { defer: true },
  )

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
        return props.host.placement
      },
      get align() {
        return props.host.align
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
          bump: () => bumping(),
        },
      },
    },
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
    rootProps: JSX.HTMLAttributes<HTMLDivElement>,
    state: UiToast.Root.State,
  ) => {
    createEffect(
      () => [state.expanded, state.swiping] as const,
      ([isExpanded, isSwiping]) => {
        setExpanded(isExpanded)
        setSwiping(isSwiping)
      },
    )
    return <div {...rootProps} />
  }

  return (
    <UiToast.Root
      toast={props.toast}
      swipeDirection={swipeDirections()}
      render={RenderToastItem}
      data-slot="toast-item"
      {...itemSlot}
      onPointerUp={() => {
        if (swiping()) {
          props.store.markReason(toastId(), 'dismiss', props.owner)
        }
      }}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          props.store.markReason(toastId(), 'dismiss', props.owner)
        }
      }}
    >
      <UiToast.Content class={TOAST_CONTENT_CLASS}>
        <Show
          when={data().render ?? props.itemRender}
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
                <UiToast.Title data-slot="toast-title" {...titleSlot}>
                  {title()}
                </UiToast.Title>
                <UiToast.Description data-slot="toast-description" {...descriptionSlot}>
                  {description()}
                </UiToast.Description>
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
              <Show when={options().progress && !isLoading() && props.toast.timeout}>
                <div data-slot="toast-progress" {...progressSlot}>
                  {/* brace-ui restarts the timer on every update, so the bar restarts with it. */}
                  <Show when={(props.toast.updateKey ?? 0) + 1} keyed>
                    {(_epoch) => (
                      <div
                        data-slot="toast-progress-indicator"
                        class={TOAST_PROGRESS_CLASS}
                        style={{ 'animation-duration': `${props.toast.timeout}ms` }}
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
      </UiToast.Content>
    </UiToast.Root>
  )
}
