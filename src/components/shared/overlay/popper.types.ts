import type { OverlayAlign, OverlayPlacement } from '../../../theme/style-types'

import type {
  OverlayOpenChangeDetails,
  Placement,
  OverlayDisclosureProps,
  OverlayPortalProps,
  OverlayPositionProps,
} from './types'

export interface PopperProps extends OverlayDisclosureProps, OverlayPortalProps {
  /**
   * Initial open state when uncontrolled. Ignored while `open` is set.
   * @default false
   */
  defaultOpen?: boolean

  /**
   * Whether trigger interactions are disabled. While `true`, the content stays hidden even when `open` or `defaultOpen` asks for it. When an open overlay becomes disabled, `onOpenChange(false, details)` is called once with `details.reason` set to `disabled` (it cannot be canceled), and uncontrolled state closes, so re-enabling does not reopen it.
   * @default false
   */
  disabled?: boolean

  /**
   * Unique identifier used to derive the content id, which becomes `<id>-content`. Generated when
   * omitted.
   */
  id?: string

  /**
   * Called with the next open state when an interaction (trigger press, hover or focus delay,
   * Escape, outside press) requests a change, and with `{ reason, event, cancel }` naming the
   * cause. Call `details.cancel()` to keep the current state. It is not called when `open` is
   * changed from outside, and it does not apply the change itself when `open` is controlled:
   * update `open` in the handler.
   * @example
   * ```tsx
   * import { Button, Popover } from 'moraine'
   * import { createSignal } from 'solid-js'
   *
   * const [open, setOpen] = createSignal(false)
   *
   * <Popover open={open()} onOpenChange={setOpen}>
   *   <Popover.Trigger as={Button}>Details</Popover.Trigger>
   *   <Popover.Content>More information</Popover.Content>
   * </Popover>
   * ```
   */
  onOpenChange?: (open: boolean, details: OverlayOpenChangeDetails) => void

  /**
   * Controlled open state. Pair it with `onOpenChange`; leave it `undefined` to let the component
   * manage its own state (see `defaultOpen`). `disabled` forces the content closed regardless.
   */
  open?: boolean
}

export interface PopperContentOptions extends OverlayPortalProps, OverlayPositionProps {
  /**
   * Whether the content moves to another side when the preferred `placement` does not fit in the
   * viewport. `false` keeps the side fixed. An array is an ordered list of fallback `Placement`
   * values tried in order (each `top`, `right`, `bottom` or `left`, optionally suffixed with
   * `-start` or `-end`).
   * @default true
   * @example
   * ```tsx
   * import { Button, Popover } from 'moraine'
   *
   * <Popover placement="bottom" flip={['top', 'bottom-end']}>
   *   <Popover.Trigger as={Button}>Details</Popover.Trigger>
   *   <Popover.Content>More information</Popover.Content>
   * </Popover>
   * ```
   */
  flip?: boolean | Array<Placement>

  /**
   * Whether the content stays in the DOM while closed, hidden and marked with `data-closed`, for
   * example to measure it or keep its state. Has no effect while `disabled`.
   * @default false
   */
  forceMount?: boolean

  /**
   * Padding in pixels between positioned content and the viewport boundary.
   * @default 4
   */
  overflowPadding?: number

  /**
   * Side of the trigger the content opens on. The rendered side can differ when `flip` moves it to
   * fit the viewport; read it from `data-side` on the content.
   * @default 'bottom'
   */
  placement?: OverlayPlacement

  /**
   * Alignment of the content along the trigger edge: `'start'` and `'end'` line up the content
   * edge with the matching trigger edge, `'center'` centers it. Combines with `placement`.
   * @default 'center'
   */
  align?: OverlayAlign

  /**
   * Whether body scroll is locked while the content is mounted, using brace-ui's scroll lock. The
   * value is read live, so changing it while open takes effect at once.
   * @default false
   */
  preventScroll?: boolean

  /**
   * Element (or accessor resolving to one) that receives focus after the content closes, or
   * `false` to skip the close-time focus restore. Defaults to the trigger. An accessor that
   * returns `undefined` restores no focus. Focus is not restored when the content is dismissed by
   * an outside press or focus move, since focus already went elsewhere. Hover-opened popovers
   * (`openOnHover`) default to not restoring focus.
   * @example
   * ```tsx
   * import { Button, Popover } from 'moraine'
   *
   * <Popover finalFocus={() => document.getElementById('search') ?? undefined}>
   *   <Popover.Trigger as={Button}>Filters</Popover.Trigger>
   *   <Popover.Content>Filter options</Popover.Content>
   * </Popover>
   * ```
   */
  finalFocus?: HTMLElement | (() => HTMLElement | undefined) | false

  /**
   * Offset in pixels along the trigger edge (horizontal for `top` and `bottom` placements,
   * vertical for `left` and `right`), added to the position given by `align`.
   * @default 0
   */
  shift?: number

  /**
   * Whether the content slides along the trigger edge (horizontally for `top` and `bottom`
   * placements, vertically for `left` and `right`) to stay inside the viewport, keeping
   * `overflowPadding` from the edge, instead of overflowing.
   * @default true
   */
  slide?: boolean
}
