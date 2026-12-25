import type { JSX } from '@solidjs/web'
import type { ClassValue } from 'cn'

import type { SlotBinding as ComponentSlotBinding } from '../../../../theme/use-recipe'
import type { IconT } from '../../../icon'
import type { KbdT } from '../../../kbd/kbd.types'
import type { OverlayOpenChangeDetails } from '../types'

import type { OverlayMenuStyleSlot } from './style-types'

export interface OverlayMenuContentSlotProps {
  /** `true` when the content is rendered inside a submenu, `false` for the root menu. */
  sub: boolean
}

export type OverlayMenuItemType =
  | 'item'
  | 'separator'
  | 'checkbox'
  | 'radio-group'
  | 'radio'
  | 'group'

export interface OverlayMenuBaseItem {
  /**
   * Text or element shown as the item's primary text. A string `label` is also what typeahead
   * matches; otherwise the item's rendered text is used. When the menu content has an `itemRender`,
   * it replaces the default rendering of `label`, `icon` and `kbds`.
   */
  label?: JSX.Element

  /**
   * Name of the icon shown at the start of the item.
   */
  icon?: IconT.Name

  /**
   * Keys shown as keycaps at the end of the item, for example `['ctrl', 's']`. Each key is resolved
   * like `Kbd` `value`, so names such as `meta` or `shift` render as symbols. Display only: it does
   * not register a keyboard shortcut. Not shown on items that open a submenu.
   */
  kbds?: Array<KbdT.Key>

  /**
   * Custom CSS class applied to the item element.
   */
  class?: ClassValue

  /**
   * Custom inline styles applied to the item element.
   */
  style?: JSX.CSSProperties

  /**
   * Whether the item is a destructive action. `danger` items use the danger text color and set
   * `data-danger` on the item.
   * @default false
   */
  danger?: boolean

  /**
   * Whether the item is non-interactive: it ignores activation (no `onSelect`, no closing) and
   * exposes `aria-disabled`.
   * @default false
   */
  disabled?: boolean
}

export interface OverlayMenuActionItem extends OverlayMenuBaseItem {
  type?: 'item'

  /**
   * Controlled open state of the submenu. Only applies to items with `children`; leave it
   * `undefined` to let the item manage its own state (see `defaultOpen`).
   */
  open?: boolean

  /**
   * Initial open state of the submenu when `open` is not set.
   * @default false
   */
  defaultOpen?: boolean

  /**
   * Called with the next open state when the submenu opens (pointer hover delay, click or arrow
   * key) or closes, with `{ reason, event }` naming the cause. Not called when `open` is changed
   * from outside.
   */
  onOpenChange?: (open: boolean, details: OverlayOpenChangeDetails) => void

  /**
   * Items of the submenu, in the same shape as the menu `items` (flat items and `group` objects).
   * A non-empty list makes the item open a submenu instead of calling `onSelect`, and shows the
   * menu's `expandIcon` in place of `kbds`. Only items without a `type` (or with `type: 'item'`)
   * open submenus; on `group` and `radio-group` items `children` holds the group's entries.
   */
  children?: Array<OverlayMenuItem>

  /**
   * Called when the item is activated by click, Enter or Space, before the whole menu closes and
   * focus returns to the trigger. Not called for disabled items or items that open a submenu.
   */
  onSelect?: () => void
}

export interface OverlayMenuCheckboxItem extends OverlayMenuBaseItem {
  type: 'checkbox'

  /**
   * Controlled checked state. Leave it `undefined` to let the item manage its own state (see
   * `defaultChecked`); when set, update it from `onCheckedChange`.
   */
  checked?: boolean

  /**
   * Initial checked state when `checked` is not set.
   * @default false
   */
  defaultChecked?: boolean

  /**
   * Called with the next checked state each time the user toggles the item. The menu stays open.
   */
  onCheckedChange?: (checked: boolean) => void

  /**
   * Called after `onCheckedChange` each time the item is toggled. The menu stays open.
   */
  onSelect?: () => void
}

export interface OverlayMenuRadioItem extends OverlayMenuBaseItem {
  type: 'radio'

  /**
   * Value this item selects in its parent radio group; the item shows as checked while the
   * group's selected value equals it.
   */
  value: string

  /**
   * Called after the group's `onValueChange` each time the item is chosen. The menu stays open.
   */
  onSelect?: () => void
}

export interface OverlayMenuRadioGroupItem extends OverlayMenuBaseItem {
  type: 'radio-group'

  /**
   * Child items in this group, each a radio item (`type: 'radio'`). Selecting one unchecks the
   * others. The group's `label`, when set, is rendered as its heading.
   */
  children?: Array<OverlayMenuRadioItem>

  /**
   * Controlled selected value, matched against each radio item's `value`. Leave it `undefined`
   * to let the group manage its own state (see `defaultValue`).
   */
  value?: string

  /**
   * Initial selected value when `value` is not set.
   */
  defaultValue?: string

  /**
   * Called with the `value` of the radio item the user chose. The menu stays open.
   */
  onValueChange?: (value: string) => void
}

export interface OverlayMenuGroupItem extends OverlayMenuBaseItem {
  type: 'group'

  /**
   * Child items in this group. The group's `label`, when set, is rendered as a non-interactive
   * heading above the items.
   */
  children?: Array<OverlayMenuItem>
}

/** Divider line between items. It takes no content or presentation options. */
export interface OverlayMenuSeparatorItem {
  type: 'separator'
}

export type OverlayMenuItem =
  | OverlayMenuActionItem
  | OverlayMenuCheckboxItem
  | OverlayMenuRadioGroupItem
  | OverlayMenuGroupItem
  | OverlayMenuSeparatorItem

export type OverlayMenuSharedSlots<T = unknown> = OverlayMenuStyleSlot<T>
export type OverlayMenuSlotBinding = (slot: keyof OverlayMenuSharedSlots) => ComponentSlotBinding

/**
 * Props provided to custom menu item render components.
 */
export interface OverlayMenuItemRenderProps<TItem = OverlayMenuItem> {
  /** The item being rendered; a radio item (`type: 'radio'`) for entries of a radio group. */
  item: Exclude<TItem, OverlayMenuSeparatorItem> | OverlayMenuRadioItem
  /** Nesting level of the menu that holds the item: `0` for the root menu, plus one per submenu level. */
  depth: number
  /** Whether the item opens a submenu. */
  hasChildren: boolean
}
