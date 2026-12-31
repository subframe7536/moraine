import type { JSX } from '@solidjs/web'
import type { Ref } from 'solid-js'

import type { BaseProps } from '../../shared/types'
import type { SlotClassValue, SlotStyleValue } from '../../theme/style-types'

import type { ScrollAreaStyleSlot, ScrollAreaStyleVariants } from './scroll-area.style-types'
export namespace ScrollAreaT {
  export type Kind = 'single'
  export type Slot<T = unknown> = ScrollAreaStyleSlot<T>
  export type Variants = ScrollAreaStyleVariants
  export type Classes = Slot<SlotClassValue>
  export type Styles = Slot<SlotStyleValue>

  /** Overflow state reported by `onOverflowChange`; on `x`, start and end follow the text direction. */
  export interface OverflowDetails {
    readonly hasOverflowX: boolean
    readonly hasOverflowY: boolean
    readonly overflowXStart: boolean
    readonly overflowXEnd: boolean
    readonly overflowYStart: boolean
    readonly overflowYEnd: boolean
  }

  export type Base = {
    /** Content rendered inside the viewport. */
    children?: JSX.Element
    /** Length in pixels of the edge fade shadows while the `fade` variant is enabled. Negative values count as `0`. @default 40 */
    fadeSize?: number
    /** Distance in pixels from an edge within which it counts as reached. It decides the details passed to `onOverflowChange`, the `data-overflow-*` edge attributes, and when the reached callbacks fire; the `fade` mask ignores it. @default 0 */
    scrollThreshold?: number
    /** Milliseconds after scrolling stops before `data-scrolling` clears, which hides `scroll` and `hover` scrollbars. @default 500 */
    scrollHideDelay?: number
    /** Receives the native scrolling `<div>` that wraps the content, to read or set `scrollTop`, call `scrollTo`, and similar. */
    viewportRef?: Ref<HTMLDivElement>
    /** Called with the new overflow details whenever content starts or stops extending beyond an edge, for example while scrolling or after a resize. */
    onOverflowChange?: (details: OverflowDetails) => void
    /** Called once each time scrolling returns to the top edge (within `scrollThreshold`) of an overflowing vertical axis; not called for the initial position. */
    onTopReached?: () => void
    /** Called once each time scrolling reaches the bottom edge (within `scrollThreshold`) of an overflowing vertical axis, such as to load more items. */
    onBottomReached?: () => void
    /** Called once each time scrolling reaches the physical left edge (within `scrollThreshold`) of an overflowing horizontal axis, regardless of text direction; not called for the initial position. */
    onLeftReached?: () => void
    /** Called once each time scrolling reaches the physical right edge (within `scrollThreshold`) of an overflowing horizontal axis, regardless of text direction; not called for the initial position. */
    onRightReached?: () => void
  }

  /** Props for the ScrollArea component. */
  export type Props = BaseProps<'div', Base, Variants, Classes, Styles>
}

/** Props for the ScrollArea component. */
export type ScrollAreaProps = ScrollAreaT.Props
