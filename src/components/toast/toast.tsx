import type { JSX } from '@solidjs/web'
import { isServer } from '@solidjs/web'
import { Toast as UiToast } from 'brace-ui/toast'
import type { Component } from 'solid-js'
import { createEffect, createMemo, For, omit, onCleanup, untrack } from 'solid-js'

import { useRecipe } from '../../provider'
import { useLocale, useMessages } from '../../provider/locale/locale-context'
import { ROOT_STYLE_OMIT_KEYS, VARIANT_SIZE_OMIT_KEYS } from '../../shared/omit-keys'
import { inertFeedbackHandle } from '../shared/overlay/feedback/handle'

import { ToastItem } from './toast-item'
import { getDefaultToastStore } from './toast-store'
import type { ToastData, ToastHost, ToastHostDefaults, ToastStore } from './toast-store'
import { defaultToastMessages } from './toast.messages'
import { toastRecipe } from './toast.recipe'
import { DEFAULT_TOAST_DURATION, DEFAULT_TOAST_GAP } from './toast.types'
import type { ToastProps, ToastT } from './toast.types'

function showToast(
  options: ToastT.Options,
  render?: JSX.Element | Component<ToastT.ItemRenderProps>,
): ToastT.Handle {
  if (isServer) {
    return inertFeedbackHandle(options.id)
  }
  return getDefaultToastStore().add(options, render)
}

function withType(type: ToastT.Variants['type'], options: ToastT.Options): ToastT.Options {
  return { ...options, type }
}

function RenderViewport(vpProps: JSX.HTMLAttributes<HTMLElement>): JSX.Element {
  return <section {...vpProps} />
}

function ToastStack(stackProps: {
  host: ToastHostDefaults
  owner: ToastHost
  store: ToastStore
  itemRender?: Component<ToastT.ItemRenderProps>
}): JSX.Element {
  const toastManager = UiToast.useToastManager<ToastData>()
  const activeToasts = createMemo(() =>
    toastManager.toasts.filter((toast) => toast.transitionStatus !== 'ending'),
  )
  return (
    <For each={toastManager.toasts}>
      {(toast) => (
        <ToastItem
          toast={toast}
          index={activeToasts().indexOf(toast)}
          host={stackProps.host}
          owner={stackProps.owner}
          store={stackProps.store}
          itemRender={stackProps.itemRender}
        />
      )}
    </For>
  )
}

/**
 * Notification host. Trigger toasts with `Toast.show`, `Toast.success`, and the other static
 * methods.
 */
function ToastRoot(props: ToastProps): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    ...VARIANT_SIZE_OMIT_KEYS,
    'id',
    'placement',
    'align',
    'type',
    'itemRender',
    'maxVisible',
    'duration',
    'closable',
    'progress',
    'preventDuplicate',
    'gap',
    'aria-label',
    'translations',
    'ref',
  )
  const messages = useMessages('toast', defaultToastMessages, () => props.translations)
  const { dir } = useLocale()
  const store = getDefaultToastStore()
  const toastManager = UiToast.createToastManager<ToastData>()

  const hostDefaults = createMemo<ToastHostDefaults>(() => ({
    type: props.type,
    size: props.size,
    variant: props.variant,
    placement: props.placement,
    align: props.align,
    duration: props.duration,
    closable: props.closable,
    progress: props.progress,
    preventDuplicate: props.preventDuplicate,
    classes: props.classes,
    styles: props.styles,
    translations: props.translations,
  }))
  const controller: ToastHost = {
    id: () => props.id,
    get defaults() {
      return hostDefaults()
    },
    manager: toastManager,
  }

  const {
    slots: { root: rootSlot },
  } = useRecipe(toastRecipe, props, {
    own: {
      root: () => ({
        style: {
          '--toast-gap': `${props.gap ?? DEFAULT_TOAST_GAP}px`,
          '--toast-lift': props.placement === 'top' ? 1 : -1,
        },
      }),
    },
  })

  // The registry matches hosts by their current id, so an id change only re-registers. Toasts
  // belong to this host (and its manager), so only disposing the host abandons them.
  createEffect(
    () => props.id,
    // The duplicate-id check reads the new id; it does not need to track it here.
    () => untrack(() => store.registry.register(controller)),
  )
  onCleanup(() => store.abandonHost(controller))

  return (
    <UiToast.Provider
      timeout={props.duration ?? DEFAULT_TOAST_DURATION}
      limit={props.maxVisible ?? 3}
      toastManager={toastManager}
    >
      <UiToast.Portal>
        <UiToast.Viewport
          render={RenderViewport}
          ref={props.ref as JSX.Ref<HTMLDivElement>}
          data-slot="toast"
          {...rootSlot}
          dir={dir()}
          {...rest}
          aria-label={props['aria-label'] ?? messages().label}
        >
          <ToastStack
            host={hostDefaults()}
            owner={controller}
            store={store}
            itemRender={props.itemRender}
          />
        </UiToast.Viewport>
      </UiToast.Portal>
    </UiToast.Provider>
  )
}

/**
 * Host for imperative notifications, not a composable toast: it has no trigger or content parts.
 * Mount `<Toast />` once; it holds no open state and renders a portaled `role="region"` live region. Open toasts from event handlers with the static
 * methods (`Toast.show`, `Toast.success`, `Toast.promise`, `Toast.update`, `Toast.close`), which
 * return a handle. Use `Toast` for temporary feedback that stays in the page and `AlertDialog`
 * when the next step should wait for an explicit choice. A call before the host is mounted
 * throws, and on the server it returns an inert handle.
 *
 * @example
 * ```tsx
 * import { Button, Toast } from 'moraine'
 *
 * <>
 *   <Button
 *     onClick={() =>
 *       Toast.success({
 *         title: 'Preferences saved',
 *         description: 'Your changes are now live.',
 *         action: {
 *           label: 'Undo',
 *           onClick: () => {
 *             Toast.info({ title: 'Reverted' })
 *           },
 *         },
 *       })
 *     }
 *   >
 *     Save
 *   </Button>
 *   <Toast placement="top" />
 * </>
 * ```
 */
export const Toast = ToastRoot as typeof ToastRoot & {
  show: (options: ToastT.Options) => ToastT.Handle
  info: (options: ToastT.Options) => ToastT.Handle
  success: (options: ToastT.Options) => ToastT.Handle
  warning: (options: ToastT.Options) => ToastT.Handle
  error: (options: ToastT.Options) => ToastT.Handle
  loading: (options: ToastT.Options) => ToastT.Handle
  promise: <T>(
    value: Promise<T> | (() => Promise<T>),
    options: ToastT.PromiseOptions<T>,
  ) => ToastT.Handle
  custom: {
    (render: Component<ToastT.ItemRenderProps>, options?: ToastT.Options): ToastT.Handle
    (render: JSX.Element, options?: ToastT.Options): ToastT.Handle
  }
  update: (id: ToastT.Id, options: ToastT.UpdateOptions) => void
  close: (id?: ToastT.Id) => void
}

Toast.show = (options) => showToast(options)
Toast.info = (options) => showToast(withType('info', options))
Toast.success = (options) => showToast(withType('success', options))
Toast.warning = (options) => showToast(withType('warning', options))
Toast.error = (options) => showToast(withType('error', options))
Toast.loading = (options) => showToast(withType('loading', options))
Toast.promise = <T,>(value: Promise<T> | (() => Promise<T>), options: ToastT.PromiseOptions<T>) => {
  const handle = Toast.loading(options.loading ?? {})
  const task = new Promise<T>((resolve) => {
    resolve(typeof value === 'function' ? value() : value)
  })
  void task.then(
    (data) => {
      const next = typeof options.success === 'function' ? options.success(data) : options.success
      if (next === undefined) {
        handle.close()
        return
      }
      handle.update({ type: 'success', ...next })
    },
    (error: unknown) => {
      const next = typeof options.error === 'function' ? options.error(error) : options.error
      if (next === undefined) {
        handle.close()
        return
      }
      handle.update({ type: 'error', ...next })
    },
  )
  return handle
}
Toast.custom = (render, options) => showToast(options ?? {}, render)
Toast.update = (id, options) => {
  if (isServer) {
    return
  }
  getDefaultToastStore().update(id, options)
}
Toast.close = (id) => {
  if (isServer) {
    return
  }
  getDefaultToastStore().close(id, 'api')
}
