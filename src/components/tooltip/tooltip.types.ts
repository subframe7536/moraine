import type { JSX } from '@solidjs/web'

import type { BaseProps, ValidComponent } from '../../shared/types'
import type { SlotClassValue, SlotStyleValue, OverlayPlacement } from '../../theme/style-types'
import type { KbdGroupT } from '../kbd-group/kbd-group.types'
import type { KbdT } from '../kbd/kbd.types'
import type { PopperContentOptions, PopperProps } from '../shared/overlay/popper.types'
import type { OverlayTriggerBase, OverlayTriggerComponentProps } from '../shared/overlay/trigger'

import type { TooltipStyleSlot, TooltipStyleVariants } from './tooltip.style-types'
export namespace TooltipT {
  export type Kind = 'composite'

  export type Slot<T = unknown> = TooltipStyleSlot<T>

  export type Variants = TooltipStyleVariants

  export type Classes = Slot<SlotClassValue>
  export type Styles = Slot<SlotStyleValue>

  /**
   * Base props for the Tooltip component.
   */
  export interface Base extends Pick<
    PopperProps & PopperContentOptions,
    | 'open'
    | 'defaultOpen'
    | 'onOpenChange'
    | 'onExitComplete'
    | 'mount'
    | 'disabled'
    | 'align'
    | 'shift'
    | 'flip'
    | 'slide'
    | 'overflowPadding'
    | 'forceMount'
  > {
    /**
     * Preferred side of the trigger the tooltip appears on (`'top'`, `'right'`, `'bottom'` or
     * `'left'`). It may move to another side when `flip` is enabled and the side lacks space.
     * @default 'top'
     */
    placement?: OverlayPlacement

    /**
     * Gap in pixels between the trigger and the content.
     * @default 4
     */
    gutter?: number

    /**
     * Delay in milliseconds between pointer hover on the trigger and opening; `0` opens
     * immediately. Passed to brace-ui's trigger, which skips it while another tooltip of the same
     * `MoraineProvider` is open or just closed (about 400 ms).
     * @default 600
     */
    openDelay?: number

    /**
     * Delay in milliseconds between the pointer leaving the trigger and closing. Moving onto the
     * content keeps the tooltip open. Passed to brace-ui's trigger.
     * @default 0
     */
    closeDelay?: number

    /**
     * Visual variant of the shortcut keycaps that `Tooltip.Content` shows from `kbds` (`'default'`,
     * `'outline'` or `'invert'`). When omitted, keycaps use `'invert'` if the tooltip itself has
     * `variant="invert"` and the default otherwise.
     */
    kbdVariant?: KbdGroupT.Variants['variant']

    /** Composed trigger and content primitives. */
    children?: JSX.Element
  }
  export type Props = BaseProps<never, Base, Variants, Classes, Styles, never>

  export type TriggerBase<T extends ValidComponent = 'button'> = OverlayTriggerBase<T>
  export type TriggerProps<T extends ValidComponent = 'button'> = OverlayTriggerComponentProps<T>

  export interface ContentBase {
    /**
     * Keys shown as keycaps after the text, for example `['command', 's']`. Names such as `meta`,
     * `ctrl`, `shift` and `command` render as symbols. This only displays the shortcut; it does not
     * register it. Set `kbdVariant` on the `Tooltip` root to change the keycap style.
     * @example
     * ```tsx
     * import { Button, Tooltip } from 'moraine'
     *
     * <Tooltip>
     *   <Tooltip.Trigger as={Button}>Search</Tooltip.Trigger>
     *   <Tooltip.Content kbds={['meta', 'k']}>Search the docs</Tooltip.Content>
     * </Tooltip>
     * ```
     */
    kbds?: Array<KbdT.Key>

    /**
     * Tooltip text or element. A string is wrapped in the `text` slot; other nodes render as given.
     */
    children?: JSX.Element
  }

  /** Props for `Tooltip.Content`. */
  export type ContentProps = BaseProps<'div', ContentBase, never, never, never>
}

/**
 * Props for the Tooltip component.
 */
export type TooltipProps = TooltipT.Props
