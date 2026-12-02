import type { JSX } from '@solidjs/web'
import type { Component } from 'solid-js'
import { createMemo, createSignal, createUniqueId } from 'solid-js'

import { createActionRunner } from '../shared/overlay/feedback/action-runner'
import type { FeedbackAction, FeedbackCloseReason } from '../shared/overlay/feedback/feedback.types'
import { createCloseResult } from '../shared/overlay/feedback/handle'
import { mergeDefined, pickDefined } from '../shared/overlay/feedback/merge-defined'

import type { AlertDialogT } from './alert-dialog.types'
export interface AlertDialogHostDefaults {
  closable?: boolean
  transition?: boolean
  closeOnEscape?: boolean
  closeOnOutsideClick?: boolean
  align?: AlertDialogT.Variants['align'] | null
  variant?: AlertDialogT.Variants['variant'] | null
  type?: AlertDialogT.Type
  maxWidth?: string | number
  class?: AlertDialogT.Options['class']
  classes?: AlertDialogT.Options['classes']
  style?: AlertDialogT.Options['style']
  styles?: AlertDialogT.Options['styles']
  translations?: AlertDialogT.Options['translations']
}

export interface AlertDialogRecord {
  id: AlertDialogT.Id
  mode: 'confirm' | 'standard'
  render?: JSX.Element | Component<AlertDialogT.DialogRenderProps>
  options: () => AlertDialogT.Options
  open: () => boolean
  isOpen: () => boolean
  pending: () => 'action' | 'cancel' | undefined
  presentation: AlertDialogT.DialogRenderProps
  handle: AlertDialogT.Handle
  /** Settles with `api` and calls `onClose` without playing an exit. Used when the host unmounts. */
  abandon: () => void
  remove: () => void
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

function actionOf(value: AlertDialogT.Options['action']): FeedbackAction | undefined {
  return value
}

function cancelActionOf(value: AlertDialogT.Options['cancel']): FeedbackAction | undefined {
  if (!value || typeof value === 'boolean') {
    return undefined
  }
  return value
}

export function createAlertDialogRecord(
  mode: 'confirm' | 'standard',
  initial: AlertDialogT.Options,
  host: () => AlertDialogHostDefaults,
  render?: JSX.Element | Component<AlertDialogT.DialogRenderProps>,
): AlertDialogRecord {
  const id = initial.id ?? `alert-dialog-${createUniqueId()}`
  const titleId = createUniqueId()
  const descriptionId = createUniqueId()
  let latestOptions = initial
  let closed = false
  const [current, setCurrent] = createSignal(initial)
  const [open, setOpen] = createSignal(true)
  const result = createCloseResult()
  const title = createMemo(() => current().title)
  const description = createMemo(() => current().description)
  const icon = createMemo(() => current().icon)
  const options = (): AlertDialogT.Options => {
    const call = current()
    const defaults = host()
    return {
      id,
      hostId: call.hostId,
      get title() {
        return title()
      },
      get description() {
        return description()
      },
      get icon() {
        return icon()
      },
      get action() {
        return current().action
      },
      get cancel() {
        return current().cancel
      },
      ariaLabel: call.ariaLabel,
      onClose: call.onClose,
      type: call.type ?? defaults.type ?? 'default',
      closable: pickDefined(call.closable, defaults.closable),
      transition: pickDefined(call.transition, defaults.transition),
      closeOnEscape: pickDefined(call.closeOnEscape, defaults.closeOnEscape),
      closeOnOutsideClick: pickDefined(call.closeOnOutsideClick, defaults.closeOnOutsideClick),
      align: pickDefined(call.align, defaults.align),
      variant: pickDefined(call.variant, defaults.variant),
      maxWidth: pickDefined(call.maxWidth, defaults.maxWidth),
      class: pickDefined(call.class, defaults.class),
      classes: mergeSlots(defaults.classes, call.classes),
      style: pickDefined(call.style, defaults.style),
      styles: mergeSlots(defaults.styles, call.styles),
      translations: mergeSlots(defaults.translations, call.translations),
    }
  }

  const finish = (reason: FeedbackCloseReason): boolean => {
    if (!result.settle(reason)) {
      return false
    }
    closed = true
    const notify = latestOptions.onClose
    setOpen(false)
    notify?.(reason)
    return true
  }

  const runner = createActionRunner({
    closed: () => closed,
    onFinish: (kind) => {
      finish(kind)
    },
  })

  const update = (next: AlertDialogT.UpdateOptions): void => {
    if (closed) {
      return
    }
    latestOptions = mergeDefined(latestOptions, next)
    setCurrent(latestOptions)
  }

  const presentation: AlertDialogT.DialogRenderProps = {
    id,
    get options() {
      return options()
    },
    pending: runner.pending,
    action: (event) => runner.run('action', event, actionOf(options().action)?.onClick),
    cancel: (event) => runner.run('cancel', event, cancelActionOf(options().cancel)?.onClick),
    close: (reason = 'dismiss') => {
      finish(reason)
    },
    update,
    titleId,
    descriptionId,
  }

  const record: AlertDialogRecord = {
    id,
    mode,
    render,
    options,
    open,
    isOpen: () => !closed,
    pending: runner.pending,
    presentation,
    handle: {
      id,
      update,
      close: () => {
        finish('api')
      },
      result: result.result,
    },
    abandon: () => {
      finish('api')
    },
    remove: () => undefined,
  }
  return record
}
