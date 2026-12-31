import type { JSX } from '@solidjs/web'
import type { Component } from 'solid-js'

import type { ElementProps } from '../../../../shared/types'
import type { OverlayAlign, OverlayPlacement } from '../../../../theme/style-types'
import type { ListVirtualizer } from '../../../../virtualizer/virtualizer.types'
import type { IconT } from '../../../icon/index'
import type {
  OverlayDisclosureProps,
  OverlayOpenChangeDetails,
  OverlayPositionProps,
} from '../../overlay/types'

import type { SelectControlStyleVariants, SelectItemStyleSlot } from './style-types'

export type SelectValue = string | number

export interface SelectBaseItem<TValue extends SelectValue = SelectValue> {
  /** Unique selection key for this item. */
  value: TValue
  /** Visual label rendered for the item. */
  label: JSX.Element
  /** Prevents selecting or highlighting this item. */
  disabled?: boolean
}

export interface SelectItemRenderProps<TItem extends SelectBaseItem = SelectBaseItem> {
  /** Normalized item data. */
  item: TItem
  /** Whether this item is currently selected. */
  selected: boolean
  /** Whether this item is currently highlighted. */
  highlighted: boolean
  /** Whether this item is disabled. */
  disabled: boolean
}

export interface SelectDisclosureProps extends OverlayDisclosureProps {
  /**
   * Controlled popup state. `undefined` keeps it uncontrolled. In controlled mode the popup
   * opens or closes only when you update this prop in `onOpenChange`. By default page scrolling
   * is locked while the popup is open (see `preventScroll`).
   */
  open?: boolean
  /**
   * Initial popup state when `open` is not set.
   * @default false
   */
  defaultOpen?: boolean
  /**
   * Called with the next state whenever the popup should open or close (typing, arrow keys,
   * selecting an item, `Escape`, `Tab`, or an outside press). Not called when the state would not
   * change. A disabled select never opens. The second argument names the cause, such as
   * `escape-key`, `outside-press`, `item-press`, or `focus-out`.
   */
  onOpenChange?: (open: boolean, details: OverlayOpenChangeDetails) => void
}

export interface SelectPopupProps extends OverlayPositionProps {
  /**
   * Locks body scroll while the popup is open. Set `false` to keep the page scrollable.
   * @default true
   */
  preventScroll?: boolean
  /**
   * Preferred side of the anchor (the control) on which the popup opens. Combined with `align`;
   * see `flip` for when the side can change.
   * @default 'bottom'
   */
  placement?: OverlayPlacement
  /**
   * Alignment of the popup along the anchor's edge: `'start'`, `'center'`, or `'end'`.
   * @default 'start'
   */
  align?: OverlayAlign
  /**
   * Gap in pixels between anchor and popup.
   * @default 4
   */
  gutter?: number
  /**
   * Cross-axis offset in pixels from the resolved placement.
   * @default 0
   */
  shift?: number
  /**
   * Whether the popup may slide along its main axis to remain visible.
   * @default true
   */
  slide?: boolean
  /**
   * Viewport collision padding in pixels.
   * @default 4
   */
  overflowPadding?: number
}

export interface SelectItemBehaviorProps<TItem extends SelectBaseItem> {
  /**
   * Plain-text label of an item, used for typeahead, filtering, form values, and plain-text
   * displays such as an input value or tag title; does not change rendered labels.
   * Defaults to the string `label`, otherwise `String(value)`. In `Select` and `Combobox`,
   * string items arrive as `{ value, label }`.
   */
  getItemLabel?: (item: TItem) => string
  /**
   * Extra disabled rule, evaluated for every item together with the current selected values;
   * return `true` to disable the item in addition to `item.disabled`. Disabled items cannot be
   * selected, highlighted, or reached by typeahead. In `MultiSelect`, a selected disabled item
   * keeps its tag (it cannot be removed) and survives clearing. In `Select` and `Combobox`,
   * string items arrive as `{ value, label }`.
   */
  isItemDisabled?: (item: TItem, values: ReadonlyArray<TItem['value']>) => boolean
}

export interface SelectResetProps {
  /**
   * Called after a native `<form>` reset has restored the initial selection (and, in `Combobox`
   * and `MultiSelect`, cleared the search text). It runs in a microtask after the `reset` event
   * and is skipped when the event was default-prevented. In controlled mode the selection stays
   * at `value`, so use this callback to reset your own state.
   */
  onReset?: () => void
  /**
   * The `id` of a `<form>` the hidden inputs belong to, for a control rendered outside that form.
   */
  form?: string
}

export interface SelectItem<V extends SelectValue = SelectValue> extends SelectBaseItem<V> {
  /** Icon rendered before the label in the default item content. Ignored when `itemRender` is set. */
  icon?: IconT.Name
  /** Secondary text rendered under the label in the default item content. Ignored when `itemRender` is set. */
  description?: JSX.Element
}

/** Shared visual variants for the Select-family field controls. */
export type SelectControlVariants = SelectControlStyleVariants
/** Shared item-content slots for collection-backed Select-family controls. */
export type SelectItemSlot<T = unknown> = SelectItemStyleSlot<T>
/** Item passed to callbacks and render props; a string item arrives as `{ value, label }`. */
export type NormalizedSelectItem<T extends string | SelectBaseItem> = T extends string
  ? { value: T; label: T }
  : T

export interface SelectGroup<T extends string | SelectBaseItem> {
  /** Structural group discriminator. */
  type: 'group'
  value?: never
  /** Heading rendered above the group's items. Not selectable. */
  label: JSX.Element
  /**
   * Items in the group. Item values must be unique across the whole collection, not just the
   * group: a repeated value is ignored (the first occurrence wins). A group with no remaining
   * items, or none matching the current search, renders nothing.
   */
  children: Array<T>
}

export interface SelectSeparator {
  /** Structural separator discriminator. */
  type: 'separator'
  value?: never
}

export type SelectEntry<T extends string | SelectBaseItem> = T | SelectGroup<T> | SelectSeparator
export type SelectRow<T extends SelectBaseItem> =
  | { type: 'label'; key: string; label: JSX.Element; values: Array<T['value']> }
  | { type: 'item'; key: string; item: T }
  | { type: 'separator'; key: string }

export interface SelectView<T extends SelectBaseItem> {
  items: Array<T>
  rows: Array<SelectRow<T>>
  byValue?: ReadonlyMap<T['value'], T>
}

export type SelectVirtualizer<T extends SelectBaseItem> = ListVirtualizer<SelectRow<T>>

export interface SearchProps<T extends SelectBaseItem> {
  /**
   * Controlled search text. `undefined` keeps the text uncontrolled. The component also resets
   * the text to `''` when the popup finishes closing, after a native form reset, and (in
   * `MultiSelect`) after the selection changes; in controlled mode these resets are reported
   * through `onSearchValueChange('')` and you decide whether to apply them.
   */
  searchValue?: string
  /**
   * Initial search text when `searchValue` is not set.
   * @default ''
   */
  defaultSearchValue?: string
  /**
   * Called with the new search text when it changes, including the component's own resets to
   * `''`. The text is already truncated to `searchMaxLength`. During IME composition it fires
   * once the composition ends.
   */
  onSearchValueChange?: (value: string) => void
  /**
   * Maximum number of characters in the search text. Applied as the input's `maxLength` and by
   * truncating text the user commits; a controlled `searchValue` is not truncated. Unlimited when
   * omitted.
   */
  searchMaxLength?: number
  /**
   * Native `autocomplete` attribute of the search input. In `MultiSelect` the input exists only
   * when `searchable` or `createItem` is set.
   * @default 'off'
   */
  autoComplete?: JSX.InputHTMLAttributes<HTMLInputElement>['autocomplete']
  /**
   * How items are matched against the search text; filtering runs only while the text is not
   * empty. The named strategies compare the item's plain-text label (see `getItemLabel`)
   * ignoring case and accents using the active locale. A predicate receives the search text and
   * the item (string items arrive as `{ value, label }`) and returns whether the item stays
   * visible; it replaces the built-in matching. `false` always shows every item (use it when you
   * filter on the server). Groups with no visible items are hidden. In `MultiSelect`, filtering
   * applies only when `searchable` or `createItem` is set.
   * @default 'contains'
   * @example
   * ```tsx
   * import { Combobox } from 'moraine'
   *
   * <Combobox
   *   items={[
   *     { label: 'Apple', value: 'apple', description: 'Red fruit' },
   *     { label: 'Lime', value: 'lime', description: 'Green fruit' },
   *   ]}
   *   filterMethod={(query, item) =>
   *     `${item.value} ${item.description}`.toLowerCase().includes(query.toLowerCase())
   *   }
   * />
   * ```
   */
  filterMethod?:
    | false
    | 'contains'
    | 'startsWith'
    | 'endsWith'
    | ((query: string, item: T) => boolean)
}

export interface ContentProps<T extends SelectBaseItem> extends SelectPopupProps {
  /**
   * Replaces the default content of every item row (icon, label, description, and selected
   * check). The row element itself (`role="option"`, click and hover handling) stays owned by the
   * component. Receives `{ item, selected, highlighted, disabled }`; for `Select` and `Combobox`
   * string items arrive as `{ value, label }`. Declare the parameter even when unused: a
   * zero-argument function is called as an accessor, not mounted as a component.
   * @example
   * ```tsx
   * import { Select } from 'moraine'
   *
   * <Select
   *   items={[
   *     { label: 'Free', value: 'free' },
   *     { label: 'Pro', value: 'pro' },
   *   ]}
   *   itemRender={(state) => (
   *     <span>
   *       {state.item.label}
   *       {state.selected ? ' ✓' : ''}
   *     </span>
   *   )}
   * />
   * ```
   */
  itemRender?: Component<SelectItemRenderProps<T>>
  /**
   * Returns extra attributes spread on each item row, computed per item from the same state as
   * `itemRender`. `class`, `style`, `ref`, and the `onClick`, `onPointerMove`, and `onPointerDown`
   * handlers are merged with the component's own; calling `event.preventDefault()` in `onClick`
   * stops the selection. `id`, `tabindex`, `aria-selected`, and `aria-disabled` stay
   * component-owned.
   * @example
   * ```tsx
   * import { Select } from 'moraine'
   *
   * <Select
   *   items={['Apple', 'Pear']}
   *   itemProps={(state) => ({ 'data-testid': `option-${state.item.value}` })}
   * />
   * ```
   */
  itemProps?: (state: SelectItemRenderProps<T>) => ElementProps<HTMLDivElement> | undefined
  /**
   * Extra attributes spread on the listbox `div` inside the popup, such as `aria-label`, `data-*`
   * or an `onScroll` handler (calling `event.preventDefault()` there skips `onBottomReached`).
   * `id` and `tabindex` stay component-owned.
   */
  listboxProps?: ElementProps<HTMLDivElement>
  /**
   * Renders only the visible rows, such as `createListVirtualizer()` from `moraine/virtualizer`
   * typed over `ComboboxT.Row`. Rows include group labels and separators. The listbox is the
   * scroll container, items get `aria-posinset` and `aria-setsize`, and keyboard highlight scrolls
   * through the virtualizer. Not available on `Select`.
   * @example
   * ```tsx
   * import { Combobox } from 'moraine'
   * import type { ComboboxT } from 'moraine'
   * import { createListVirtualizer } from 'moraine/virtualizer'
   *
   * const items = Array.from({ length: 5000 }, (_, index) => `Item ${index}`)
   * const virtualizer = createListVirtualizer<ComboboxT.Row<string>>({ estimateSize: () => 32 })
   *
   * <Combobox items={items} virtualizer={virtualizer} />
   * ```
   */
  virtualizer?: SelectVirtualizer<T>
  /**
   * Called once each time scrolling brings the listbox within `scrollThreshold` of its end,
   * for example to load the next page. It fires again only after the user scrolls away from the
   * bottom and back.
   */
  onBottomReached?: () => void
  /**
   * Distance from the end of the listbox, in pixels, within which `onBottomReached` fires.
   * @default 20
   */
  scrollThreshold?: number
}
