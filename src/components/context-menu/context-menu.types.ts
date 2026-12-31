import type { JSX } from '@solidjs/web'
import type { Component } from 'solid-js'

import type { BaseProps, ValidComponent } from '../../shared/types'
import type {
  SlotClassValue,
  SlotStyleValue,
  OverlayAlign,
  OverlayPlacement,
} from '../../theme/style-types'
import type { IconT } from '../icon'
import type {
  OverlayMenuContentSlotProps,
  OverlayMenuItem,
  OverlayMenuItemRenderProps,
} from '../shared/overlay/menu'
import type { OverlayTriggerBase } from '../shared/overlay/trigger'
import type {
  OverlayDisclosureProps,
  OverlayPortalProps,
  OverlayPositionProps,
  OverlayOpenChangeDetails,
} from '../shared/overlay/types'

import type { ContextMenuStyleSlot, ContextMenuStyleVariants } from './context-menu.style-types'

export namespace ContextMenuT {
  export type Kind = 'composite'

  /** Second argument of `onOpenChange`: `{ reason, event, cancel }`. */
  export type OpenChangeDetails = OverlayOpenChangeDetails

  export type Slot<T = unknown> = ContextMenuStyleSlot<T>
  export type Variants = ContextMenuStyleVariants

  export type Classes = Slot<SlotClassValue>
  export type Styles = Slot<SlotStyleValue>

  export type Item = OverlayMenuItem
  export type ItemRenderProps = OverlayMenuItemRenderProps
  export type HeaderRenderProps = OverlayMenuContentSlotProps
  export type FooterRenderProps = OverlayMenuContentSlotProps

  /**
   * Base props for the ContextMenu root component.
   */
  export interface Base extends OverlayDisclosureProps, OverlayPortalProps, OverlayPositionProps {
    /**
     * Base for the generated trigger and content ids; the content id is `<id>-content`. Generated
     * when omitted.
     */
    id?: string
    /**
     * Disables the context menu: right-click, long press and keyboard opening no longer open it,
     * and the native browser menu shows instead. While `true`, the content stays hidden even when `open` or `defaultOpen` asks for it. When an open overlay becomes disabled, `onOpenChange(false, details)` is called once with `details.reason` set to `disabled` (it cannot be canceled), and uncontrolled state closes, so re-enabling does not reopen it.
     * @default false
     */
    disabled?: boolean
    /**
     * Preferred side of the pointer position (or the center of the trigger when opened from the keyboard) the content opens on (`'top'`, `'right'`, `'bottom'` or `'left'`).
     * The content may move to another side when `flip` is enabled and the preferred side lacks space.
     * @default 'right'
     */
    placement?: OverlayPlacement
    /**
     * Alignment of the content along the cross axis relative to the anchor: `'start'`, `'center'` or `'end'`.
     * @default 'start'
     */
    align?: OverlayAlign
    /**
     * Offset in pixels along the cross axis, applied on top of `align`.
     * @default 4
     */
    shift?: number
    /**
     * Locks body scroll while the menu is open. Set `false` to keep the page scrollable. brace-ui
     * reads the value live, so changing it while open applies at once. It only controls scrolling: the menu is always modal, so an
     * outside press closes it without reaching the element below.
     * @default true
     */
    preventScroll?: boolean
    /** Composed trigger and content primitives. */
    children?: JSX.Element
  }
  export type Props = BaseProps<never, Base, Variants, Classes, Styles, never>

  export type TriggerBase<T extends ValidComponent = 'div'> = Omit<
    OverlayTriggerBase<T>,
    'disabled'
  >
  export type TriggerProps<T extends ValidComponent = 'div'> = BaseProps<
    T,
    TriggerBase<T>,
    never,
    never,
    never,
    'div'
  >

  export interface ContentBase {
    /**
     * Items rendered in the menu body. Each entry is an item object or an array of items; consecutive
     * plain entries form one group, and every array starts a new group, with a separator drawn
     * between groups. An item's `type` is `'item'` (the default), `'checkbox'`, `'radio-group'`
     * (with radio `children`), `'group'` (with a `label` and `children`) or `'separator'`. An `'item'`
     * with `children` opens a submenu, `danger` marks a destructive item, and `onSelect` runs
     * when an item is activated.
     * @example
     * ```tsx
     * import { createSignal } from 'solid-js'
     * import { ContextMenu } from 'moraine'
     *
     * const [showHidden, setShowHidden] = createSignal(false)
     *
     * <ContextMenu>
     *   <ContextMenu.Trigger>Open</ContextMenu.Trigger>
     *   <ContextMenu.Content
     *     items={[
     *       [{ label: 'Rename', onSelect: () => console.log('rename') }, { label: 'Delete', danger: true }],
     *       [{ type: 'checkbox', label: 'Show hidden', checked: showHidden(), onCheckedChange: setShowHidden }],
     *       { label: 'Share', children: [{ label: 'Copy link' }] },
     *     ]}
     *   />
     * </ContextMenu>
     * ```
     */
    items?: Array<Item | Array<Item>>
    /**
     * Replaces the inner content of every item row (icon, label, shortcut keys, submenu
     * indicator and checkmark); the row keeps its role, keyboard handling and selection. It is
     * mounted as a component and receives `item`, `depth` (`0` in the root menu, `1` and up in
     * submenus) and `hasChildren`. Read `item.type` to tell checkbox and radio items apart.
     * @example
     * ```tsx
     * import { ContextMenu } from 'moraine'
     *
     * <ContextMenu>
     *   <ContextMenu.Trigger>Open</ContextMenu.Trigger>
     *   <ContextMenu.Content
     *     items={[{ label: 'Rename' }, { label: 'Share', children: [{ label: 'Copy link' }] }]}
     *     itemRender={(props) => (
     *       <span>
     *         {props.item.label}
     *         {props.hasChildren ? ' ›' : ''}
     *       </span>
     *     )}
     *   />
     * </ContextMenu>
     * ```
     */
    itemRender?: Component<ItemRenderProps>
    /**
     * Component mounted above the item groups, once in the root menu and once in every open
     * submenu. It receives `{ sub }`, which is `true` inside a submenu. A component rather than a
     * JSX element because each menu layer mounts its own instance.
     * @example
     * ```tsx
     * import { ContextMenu } from 'moraine'
     *
     * <ContextMenu>
     *   <ContextMenu.Trigger>Open</ContextMenu.Trigger>
     *   <ContextMenu.Content
     *     items={[{ label: 'Rename' }]}
     *     headerRender={(props) => <div>{props.sub ? 'More actions' : 'Actions'}</div>}
     *   />
     * </ContextMenu>
     * ```
     */
    headerRender?: Component<HeaderRenderProps>
    /**
     * Component mounted below the item groups, once in the root menu and once in every open
     * submenu. It receives `{ sub }`, which is `true` inside a submenu.
     * @example
     * ```tsx
     * import { ContextMenu } from 'moraine'
     *
     * <ContextMenu>
     *   <ContextMenu.Trigger>Open</ContextMenu.Trigger>
     *   <ContextMenu.Content
     *     items={[{ label: 'Rename' }]}
     *     footerRender={(props) => <small>{props.sub ? 'Submenu' : 'Signed in as Alex'}</small>}
     *   />
     * </ContextMenu>
     * ```
     */
    footerRender?: Component<FooterRenderProps>
    /**
     * Icon shown on checked checkbox and radio items.
     * @default 'icon-check'
     */
    checkedIcon?: IconT.Name
    /**
     * Icon shown at the end of items that open a submenu.
     * @default 'icon-chevron-right'
     */
    expandIcon?: IconT.Name
  }

  /**
   * Props for the ContextMenu content component.
   */
  export type ContentProps = BaseProps<'div', ContentBase, never, never, never>
}

/**
 * Props for the ContextMenu component.
 */
export type ContextMenuProps = ContextMenuT.Props
