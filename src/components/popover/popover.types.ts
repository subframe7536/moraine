import type { JSX } from '@solidjs/web'

import type { BaseProps, ValidComponent } from '../../shared/types'
import type { SlotClassValue, SlotStyleValue } from '../../theme/style-types'
import type { PopperContentOptions, PopperProps } from '../shared/overlay/popper.types'
import type {
  OverlayCloseBase,
  OverlayCloseComponentProps,
  OverlayTriggerBase,
  OverlayTriggerComponentProps,
} from '../shared/overlay/trigger'
import type { OverlayOpenChangeDetails } from '../shared/overlay/types'

import type { PopoverStyleSlot, PopoverStyleVariants } from './popover.style-types'
export namespace PopoverT {
  export type Kind = 'composite'

  /** Second argument of `onOpenChange`: `{ reason, event, cancel }`. */
  export type OpenChangeDetails = OverlayOpenChangeDetails

  export type Slot<T = unknown> = PopoverStyleSlot<T>

  export type Variants = PopoverStyleVariants
  export type Classes = Slot<SlotClassValue>
  export type Styles = Slot<SlotStyleValue>

  /**
   * Base props for the Popover component.
   */
  export interface Base extends Pick<
    PopperProps & PopperContentOptions,
    | 'id'
    | 'open'
    | 'defaultOpen'
    | 'onExitComplete'
    | 'mount'
    | 'disabled'
    | 'placement'
    | 'align'
    | 'shift'
    | 'flip'
    | 'slide'
    | 'overflowPadding'
    | 'forceMount'
    | 'preventScroll'
    | 'closeOnEscape'
    | 'closeOnOutsideClick'
    | 'onClosePrevented'
    | 'finalFocus'
  > {
    /**
     * Gap in pixels between the trigger and the content.
     * @default 4
     */
    gutter?: number

    /**
     * Called with the next open state when an interaction (trigger press, hover or focus delay,
     * Escape, outside press) requests a change, and with `{ reason, event }` naming the cause. It
     * is not called when `open` is changed from outside, and it does not apply the change itself
     * when `open` is controlled: update `open` in the handler.
     * @example
     * ```tsx
     * import { Button, Popover } from 'moraine'
     * import { createSignal } from 'solid-js'
     *
     * const [open, setOpen] = createSignal(false)
     *
     * <Popover open={open()} onOpenChange={(next, { reason }) => reason !== 'outside-press' && setOpen(next)}>
     *   <Popover.Trigger as={Button}>Details</Popover.Trigger>
     *   <Popover.Content>More information</Popover.Content>
     * </Popover>
     * ```
     */
    onOpenChange?: (open: boolean, details: OverlayOpenChangeDetails) => void

    /**
     * Opens the popover when a mouse pointer enters the trigger or the trigger receives keyboard
     * focus, and closes it `closeDelay` ms after the pointer or focus leaves the trigger and content.
     * Clicking the trigger then only opens it instead of toggling. Touch hover is ignored. Outside
     * focus no longer dismisses the content, and focus is not restored to the trigger on close
     * unless `finalFocus` is set.
     * @default false
     */
    openOnHover?: boolean

    /**
     * Delay in milliseconds between pointer enter or trigger focus and opening. Only used with
     * `openOnHover`.
     * @default 100
     */
    openDelay?: number

    /**
     * Delay in milliseconds between the pointer or focus leaving the trigger and content and
     * closing; re-entering within the delay keeps it open. Only used with `openOnHover`.
     * @default 100
     */
    closeDelay?: number

    /** Composed trigger and content primitives. */
    children?: JSX.Element
  }
  export type Props = BaseProps<never, Base, Variants, Classes, Styles, never>

  export type TriggerBase<T extends ValidComponent = 'button'> = OverlayTriggerBase<T>
  export type TriggerProps<T extends ValidComponent = 'button'> = OverlayTriggerComponentProps<T>

  export interface ContentBase {
    /** Body content. */
    children?: JSX.Element
  }

  /** Props for `Popover.Content`. */
  export type ContentProps = BaseProps<'div', ContentBase, never, never, never>

  export type CloseBase<T extends ValidComponent = 'button'> = OverlayCloseBase<T>
  export type CloseProps<T extends ValidComponent = 'button'> = OverlayCloseComponentProps<T>
}

/**
 * Props for the Popover component.
 */
export type PopoverProps = PopoverT.Props
