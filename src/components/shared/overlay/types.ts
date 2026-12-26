import type { OverlayAlign, OverlayPlacement } from '../../../theme/style-types'

export type Placement = OverlayPlacement | `${OverlayPlacement}-${Exclude<OverlayAlign, 'center'>}`

export interface Coords {
  x: number
  y: number
}
/**
 * Why an overlay asked to open or close. Interaction reasons: `trigger-press`, `trigger-hover`,
 * `trigger-focus`, `outside-press`, `item-press`, `close-press`, `link-press`, `clear-press`,
 * `input-change`, `input-clear`, `input-blur`, `focus-out`, `escape-key`, `close-watcher`
 * (the platform back gesture), `list-navigation`, `keyboard`, `pointer`, `cancel-open`,
 * `sibling-open`, `window-resize`, `swipe` (Drawer gesture). Programmatic reasons: `disabled` (the overlay became disabled),
 * `imperative-action` (closed by a component API call), `reset`, `none`.
 */
export type OverlayOpenChangeReason =
  | 'none'
  | 'trigger-press'
  | 'trigger-hover'
  | 'trigger-focus'
  | 'outside-press'
  | 'item-press'
  | 'close-press'
  | 'link-press'
  | 'clear-press'
  | 'input-change'
  | 'input-clear'
  | 'input-blur'
  | 'focus-out'
  | 'escape-key'
  | 'close-watcher'
  | 'list-navigation'
  | 'keyboard'
  | 'pointer'
  | 'cancel-open'
  | 'sibling-open'
  | 'disabled'
  | 'imperative-action'
  | 'reset'
  | 'window-resize'
  | 'swipe'

/** Second argument of `onOpenChange`: what caused the change. */
export interface OverlayOpenChangeDetails {
  /** What requested the change. See {@link OverlayOpenChangeReason} for the values. */
  reason: OverlayOpenChangeReason
  /** The DOM event behind the request, when there is one. Absent for programmatic changes. */
  event?: Event
  /**
   * Cancels the change: the overlay keeps its current state. Call it synchronously inside
   * `onOpenChange`. This is brace-ui's own `details.cancel()`.
   */
  cancel: () => void
}

/** Shared open/close lifecycle props for interactive overlay roots. */
export interface OverlayDisclosureProps {
  /**
   * Controlled open state. Leave it `undefined` to manage state internally (see `defaultOpen`);
   * when set, update it from `onOpenChange`.
   */
  open?: boolean

  /**
   * Initial open state when `open` is not set.
   * @default false
   */
  defaultOpen?: boolean

  /**
   * Called with the next open state when the user opens or closes the overlay, and with
   * `{ reason, event, cancel }` describing the cause (for example `escape-key` or `outside-press`).
   * Call `details.cancel()` to keep the current state. Not called when `open` is changed from
   * outside.
   */
  onOpenChange?: (open: boolean, details: OverlayOpenChangeDetails) => void

  /**
   * Called once each time the overlay finishes its exit after closing. It is not called while the
   * overlay is open.
   */
  onExitComplete?: () => void
}

/** Shared dismissal props for interactive overlays. */
export interface OverlayDismissProps {
  /**
   * Whether pressing Escape dismisses the overlay. When `false`, Escape fires `onClosePrevented`
   * instead.
   * @default true
   */
  closeOnEscape?: boolean

  /**
   * Whether a pointer press outside the overlay and its trigger dismisses it. Menus also close
   * when focus moves outside; dialogs do not, since a modal dialog keeps focus inside and a
   * non-modal one stays open. When `false`, a blocked attempt fires `onClosePrevented` instead.
   * @default true
   */
  closeOnOutsideClick?: boolean

  /**
   * Called with no arguments when Escape (`closeOnEscape` is `false`) or an outside interaction
   * (`closeOnOutsideClick` is `false`) tried to close the overlay and was blocked.
   * @deprecated May be replaced in a future major version.
   */
  onClosePrevented?: () => void
}

/** Shared portal mount target prop for portalled overlays. */
export interface OverlayPortalProps {
  /**
   * DOM node the portal mounts into. Defaults to `document.body` (resolved from the trigger's
   * document when available).
   */
  mount?: Element | ShadowRoot
}

/** Shared floating positioning props for anchored overlays. */
export interface OverlayPositionProps {
  /**
   * Preferred side of the trigger the content appears on (`'top'`, `'right'`, `'bottom'` or
   * `'left'`). It may move to another side when `flip` is enabled and the side lacks space.
   * @default 'bottom'
   */
  placement?: OverlayPlacement

  /**
   * Alignment of the content along the side chosen by `placement`.
   * @default 'center'
   */
  align?: OverlayAlign

  /**
   * Gap in pixels between the trigger and the content.
   * @default 4
   */
  gutter?: number

  /**
   * Offset in pixels along the alignment axis.
   * @default 0
   */
  shift?: number

  /**
   * Whether the content flips to another side when it would overflow the viewport. Pass an array
   * of fallback placements to constrain which sides it tries.
   * @default true
   */
  flip?: boolean | Array<Placement>

  /**
   * Whether the content slides along the trigger edge to stay within the viewport.
   * @default true
   */
  slide?: boolean

  /**
   * Minimum padding in pixels kept between the content and the viewport edge when `flip` and
   * `slide` position it.
   * @default 4
   */
  overflowPadding?: number
}
