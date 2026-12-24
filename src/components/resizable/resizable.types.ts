import type { JSX } from '@solidjs/web'
import type { Accessor, Component } from 'solid-js'

import type { BaseProps } from '../../shared/types'
import type { Orientation, SlotClassValue, SlotStyleValue } from '../../theme/style-types'

import type { ResizableStyleSlot, ResizableStyleVariants } from './resizable.style-types'

export namespace ResizableT {
  export type Kind = 'composite'
  export type Slot<T = unknown> = ResizableStyleSlot<T>
  export type Variants = ResizableStyleVariants
  export type Classes = Slot<SlotClassValue>
  export type Styles = Slot<SlotStyleValue>

  /**
   * Panel layout record: panel id -> size as a percentage of the group (0-100).
   */
  export type Layout = Record<string, number>

  /**
   * State provided to `Resizable.Handle` render-function children.
   */
  export interface HandleRenderProps {
    /** Layout axis of the group; a `horizontal` group places panels side by side. */
    orientation: Orientation
    /** Whether this handle cannot be used, because the group is `disabled` or a neighboring panel has `resizable={false}`. */
    disabled: boolean
    /** Whether the handle is hovered, focused, or being dragged. */
    active: boolean
    /** Whether a pointer drag on this handle is in progress. */
    dragging: boolean
    /** Whether a neighboring panel is `collapsible`, so `Enter` can toggle it. */
    canCollapse: boolean
    /** Whether the collapsible neighbor that `Enter` would toggle is currently collapsed. */
    collapsed: boolean
  }

  /**
   * Imperative panel API returned by `Resizable.usePanel()` inside panel content.
   */
  export interface PanelContext {
    /** Panel id, the key of this panel in layout records. */
    id: string
    /** Current size of the panel as a percentage of the group (0-100). */
    size: Accessor<number>
    /** Whether the panel is `collapsible` and currently at its `collapsedSize`. */
    collapsed: Accessor<boolean>
    /** Collapses the panel to `collapsedSize`. */
    collapse: () => void
    /** Expands the panel to its last expanded size, or `min`. */
    expand: () => void
    /** Resizes the panel to a percentage of the group (0-100). */
    resize: (size: number) => void
  }

  export interface Base {
    /** DOM `id` of the group's root element. */
    id?: string
    children?: JSX.Element
    /**
     * Controlled layout keyed by panel id (percent 0-100).
     * When provided the component is fully controlled: user resizing only calls `onValueChange`
     * and the panels follow whatever `value` you pass back. Panels without an entry share the
     * remaining space; when the entries already add up to 100, each of those panels starts at
     * `100 / panelCount` and the whole layout is scaled back to 100. Sizes are clamped to each
     * panel's `min` and `max`.
     */
    value?: Layout
    /**
     * Initial layout keyed by panel id (percent 0-100) for uncontrolled usage.
     * Panels without an entry, including panels mounted later, share the remaining space; when the
     * entries already add up to 100, each of those panels starts at `100 / panelCount` and the
     * whole layout is scaled back to 100.
     */
    defaultValue?: Layout
    /**
     * Called with the full layout record for the current panel ids on every
     * layout change, including each step while a drag is in progress. Use
     * `onValueCommit` to react only once an interaction finishes.
     */
    onValueChange?: (layout: Layout) => void
    /**
     * Called once per completed interaction with the final layout record:
     * at drag end (only when the layout changed), on each keyboard step that
     * changed the layout, on collapse toggles, and on each
     * `Resizable.usePanel()` collapse/expand/resize call.
     */
    onValueCommit?: (layout: Layout) => void
    /**
     * Percent of the group a handle moves per `Arrow` key press. `Shift` + `Arrow` moves the handle
     * as far as the panels' `min` and `max` allow, as do `Home` and `End`.
     * @default 10
     */
    step?: number
    /**
     * Whether pointer and keyboard resizing are disabled for every handle in the group. Panel
     * sizes can still change through `value` or `Resizable.usePanel()`.
     * @default false
     */
    disabled?: boolean
  }

  /** Props for the Resizable component. */
  export type Props = BaseProps<'div', Base, Variants, Classes, Styles>

  export interface PanelBase {
    /**
     * Panel id. Used as the key in layout records and as the DOM id.
     * Generated when omitted.
     */
    id?: string
    /** Minimum size as a percentage of the group (0-100). Handles cannot shrink the panel below it, except by collapsing a `collapsible` panel. @default 0 */
    min?: number
    /** Maximum size as a percentage of the group (0-100). It is never smaller than `min`. @default 100 */
    max?: number
    /** Whether the panel can be resized by handle interactions. When `false`, the handles next to it are disabled. @default true */
    resizable?: boolean
    /**
     * Whether the panel can collapse to `collapsedSize`. Dragging a handle past the midpoint between
     * `min` and `collapsedSize` collapses it, and `Enter` on a neighboring handle toggles it.
     * @default false
     */
    collapsible?: boolean
    /**
     * Size in percent applied when the panel is collapsed. It is clamped between `0` and `min`, and
     * only matters for `collapsible` panels; a panel counts as collapsed once it is at this size.
     * @default 0
     */
    collapsedSize?: number
    /** Called when the panel transitions to collapsed, from a drag, key press, `Resizable.usePanel()` call, or a `value` change. Not called for the initial layout. */
    onCollapse?: () => void
    /** Called when the panel transitions out of collapsed, from any source that can collapse it. Not called for the initial layout. */
    onExpand?: () => void
    children?: JSX.Element
  }

  export type PanelProps = BaseProps<'div', PanelBase, never, never, never>

  export interface HandleBase {
    /**
     * Extends the hit target to the crossing handles of nested resizable
     * groups so the junction drags on both axes at once.
     * @default false
     */
    intersection?: boolean
    /**
     * Handle content. `false` hides the decorative grip; a function receives
     * `HandleRenderProps` and mounts as a component, so it must declare its parameter.
     */
    children?: JSX.Element | Component<HandleRenderProps>
  }

  export type HandleProps = BaseProps<'div', HandleBase, never, never, never>
}

/** Props for the Resizable component. */
export type ResizableProps = ResizableT.Props
