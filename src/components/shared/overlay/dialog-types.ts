import type { JSX } from '@solidjs/web'

import type { ValidComponent } from '../../../shared/types'

import type { OverlayCloseBase, OverlayCloseComponentProps } from './trigger'
import type { OverlayDisclosureProps, OverlayOpenChangeDetails, OverlayPortalProps } from './types'

export interface DialogShellContentRenderProps {
  /** Closes the modal. */
  close: () => void
}

export interface DialogShellBase extends OverlayDisclosureProps, OverlayPortalProps {
  /**
   * Unique identifier used to derive the content id, which becomes `<id>-content`. Generated
   * when omitted.
   */
  id?: string

  /**
   * Called with the next open state when the trigger, a close part, Escape or an outside press
   * requests a change. It is not called when `open` is changed from outside, and it does not
   * apply the change itself when `open` is controlled: update `open` in the handler. The second
   * argument names the cause, such as `escape-key`, `outside-press`, `trigger-press`, or
   * `close-press`.
   */
  onOpenChange?: (open: boolean, details: OverlayOpenChangeDetails) => void

  /**
   * Whether a pointer press outside the content dismisses it. Maps to brace-ui's
   * `disablePointerDismissal` (inverted). Escape has no prop: call `details.cancel()` from
   * `onOpenChange` when `details.reason` is `escape-key`.
   * @default true
   */
  closeOnOutsideClick?: boolean

  /**
   * Called once after a close has finished: the exit motion is over and the content is
   * unmounted. With `transition` set to `false` there is no motion to wait for. It is not called
   * when the content is removed while still open.
   */
  onExitComplete?: () => void

  /**
   * Whether enter and exit transition animations play. When `false`, the content and overlay
   * mount and unmount without waiting for an animation to end. The value is read when content
   * registers, so changes take effect the next time content mounts.
   * @default true
   */
  transition?: boolean

  /**
   * Whether body scroll should be locked while the shell is present. Defaults to the value of
   * `modal`: modal shells lock scroll, non-modal shells do not unless set.
   */
  preventScroll?: boolean

  /**
   * Whether the surface contains focus, restores focus on close, hides outside content from
   * assistive technology, and prevents the native default action of outside pointer events.
   * Outside pointer dismissal is controlled by `closeOnOutsideClick`. When `false`, focus is neither trapped,
   * moved on open nor restored on close, so `initialFocus` and `finalFocus` have no effect.
   * @default true
   */
  modal?: boolean

  /**
   * DOM node that the content of `Dialog`, `Sheet`, and `Drawer` renders into,
   * for example a container element or a shadow root. Defaults to the `body` of the trigger's document.
   */
  mount?: Element | ShadowRoot

  /**
   * Element (or accessor resolving to one) that receives focus when the shell opens, or `false`
   * to skip the open-time focus move. Defaults to the first focusable element inside the
   * content, preferring an `[autofocus]` or `[data-autofocus]` descendant, and to the content
   * itself when opened by touch. An accessor that returns `undefined` falls back to the default.
   * Only applies while `modal` is `true`.
   */
  initialFocus?: HTMLElement | (() => HTMLElement | undefined) | false

  /**
   * Element (or accessor resolving to one) that receives focus after the shell closes, or
   * `false` to skip the close-time focus restore. Defaults to the trigger, then the element
   * focused when the shell opened. An accessor that returns `undefined` restores no focus. Only
   * applies while `modal` is `true`.
   */
  finalFocus?: HTMLElement | (() => HTMLElement | undefined) | false

  /** Composed trigger and content primitives. */
  children?: JSX.Element
}

export type DialogShellCloseBase<T extends ValidComponent = 'button'> = OverlayCloseBase<T>
export type DialogShellCloseProps<T extends ValidComponent = 'button'> =
  OverlayCloseComponentProps<T>

export const DIALOG_SHELL_ROOT_KEYS = [
  'id',
  'open',
  'defaultOpen',
  'onOpenChange',
  'onExitComplete',
  'transition',
  'closeOnOutsideClick',
  'preventScroll',
  'modal',
  'mount',
  'initialFocus',
  'finalFocus',
  'children',
] as const
