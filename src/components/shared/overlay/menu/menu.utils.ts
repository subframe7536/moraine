import type { Placement, VirtualElement } from '@floating-ui/dom'
import type { JSX } from '@solidjs/web'
import type { Accessor } from 'solid-js'
import { createSignal, onCleanup, untrack, createProjection } from 'solid-js'

import type { KeyBindingOptions } from '../../../../shared/keyboard'
import { createKeyDownHandler } from '../../../../shared/keyboard'
import { createSelectableCollectionNavigation } from '../../../../shared/selectable-collection-navigation'
import { createTypeahead } from '../../../../shared/typeahead'
import { focusWithoutScrolling } from '../focus'

import type { OverlayMenuItem, OverlayMenuRadioGroupItem } from './types'
export function getOverlayMenuTextValue(item: { label?: JSX.Element }): string | undefined {
  return typeof item.label === 'string' ? item.label : undefined
}

/** Whether an item opens a submenu: an untyped (or `'item'`) entry with at least one non-empty child. */
export function hasOverlayMenuChildren(item: {
  type?: string
  children?: Array<unknown>
}): boolean {
  if ((item.type !== undefined && item.type !== 'item') || !item.children?.length) {
    return false
  }

  return item.children.some(
    (child) =>
      (child as { type?: string }).type !== 'group' ||
      Boolean((child as { children?: Array<unknown> }).children?.length),
  )
}

export interface OverlayMenuGroup<TItem = OverlayMenuItem> {
  label?: JSX.Element
  items: Array<TItem>
  separator?: boolean
  radioGroup?: OverlayMenuRadioGroupItem
}

export function resolveMenuGroups<TItem extends OverlayMenuItem = OverlayMenuItem>(
  items?: Array<TItem | Array<TItem>>,
): Array<OverlayMenuGroup<TItem>> {
  if (!items || items.length === 0) {
    return []
  }

  const groups: Array<OverlayMenuGroup<TItem>> = []
  let defaultGroup: Array<TItem> = []

  const flushDefaultGroup = (): void => {
    if (defaultGroup.length > 0) {
      groups.push({ items: defaultGroup, separator: groups.length > 0 })
      defaultGroup = []
    }
  }

  const pushNestedItems = (
    list: Array<TItem>,
    label?: JSX.Element,
    withSeparator = false,
  ): void => {
    let chunk: Array<TItem> = []
    let first = true
    const push = (entry: OverlayMenuGroup<TItem>): void => {
      if (first && withSeparator) {
        entry.separator = groups.length > 0
      }
      groups.push(entry)
      first = false
    }
    const flush = (): void => {
      if (chunk.length === 0) {
        return
      }
      push({ label: first ? label : undefined, items: chunk })
      chunk = []
    }

    for (const child of list) {
      if (child.type === 'radio-group') {
        flush()
        if (child.children?.length) {
          push({
            label: first ? (label ?? child.label) : child.label,
            items: [],
            radioGroup: child,
          })
        }
        continue
      }
      chunk.push(child)
    }
    flush()
  }

  for (const item of items) {
    if (Array.isArray(item)) {
      flushDefaultGroup()
      pushNestedItems(item, undefined, true)
      continue
    }

    if (item.type === 'radio-group') {
      flushDefaultGroup()

      if (item.children?.length) {
        groups.push({ label: item.label, items: [], radioGroup: item })
      }

      continue
    }

    if (item.type === 'group') {
      flushDefaultGroup()

      const groupItems = item.children as Array<TItem> | undefined
      if (groupItems?.length) {
        pushNestedItems(groupItems, item.label)
      }

      continue
    }

    defaultGroup.push(item)
  }

  flushDefaultGroup()

  return groups
}

export type OverlayMenuFocusStrategy = 'content' | 'first' | 'last' | 'none'

export interface OverlayMenuAnchorRect {
  height: number
  width: number
  x: number
  y: number
}

export interface OverlayMenuRegisteredItem {
  disabled: Accessor<boolean>
  element: Accessor<HTMLElement | undefined>
  hasSubmenu: boolean
  id: string
  textValue: Accessor<string | undefined>
}

export interface OverlayMenuRegisteredSubmenu {
  close: (syncFlush?: boolean) => void
  id: string
}

export interface OverlayMenuPointerGraceIntent {
  area: Array<[number, number]>
  trough: {
    bottom: number
    left: number
    right: number
    top: number
  }
}

const POINTER_GRACE_SHADOW_PADDING = 12

export interface OverlayMenuLayerState {
  clearQueuedPointerEnter: (element?: HTMLElement) => void
  closeSubmenus: (
    exceptId?: string,
    registeredSubmenus?: Array<OverlayMenuRegisteredSubmenu>,
    syncFlush?: boolean,
  ) => void
  submenus: Accessor<Array<OverlayMenuRegisteredSubmenu>>
  /** Whether `node` sits inside this layer's positioner or a descendant submenu positioner. */
  containsTarget: (node: Node) => boolean
  contentElement: Accessor<HTMLDivElement | undefined>
  currentPlacement: Accessor<Placement>
  focusContent: () => void
  focusFirstItem: () => void
  focusItemByOffset: (delta: number) => void
  focusLastItem: () => void
  handleTypeaheadKeyDown: (event: KeyboardEvent) => boolean
  highlightedItemId: Accessor<string | undefined>
  /** Per-item highlight read that only notifies the previous and next highlighted items. */
  isHighlighted: (id: string) => boolean
  queuePointerEnter: (element: HTMLElement, callback: () => void) => void
  registerItem: (item: OverlayMenuRegisteredItem) => () => void
  registerSubmenu: (submenu: OverlayMenuRegisteredSubmenu) => () => void
  resetTypeahead: () => void
  setContentElement: (element: HTMLDivElement | undefined) => void
  setCurrentPlacement: (placement: Placement) => void
  setHighlightedItemId: (id?: string) => void
  setPointerGraceIntent: (
    intent: OverlayMenuPointerGraceIntent | null,
    point?: [number, number],
  ) => void
  shouldBlockPointerEnter: (event: PointerEvent) => boolean
}
const POINTER_GRACE_TIMEOUT = 300
const TYPEAHEAD_RESET_TIMEOUT = 500

export interface OverlayMenuCloseOptions {
  restoreFocus?: boolean
}

function isPointInPolygon(point: [number, number], polygon: Array<[number, number]>): boolean {
  let inside = false

  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const currentVertex = polygon[index]
    const previousVertex = polygon[previous]
    if (!currentVertex || !previousVertex) {
      continue
    }
    const [xi, yi] = currentVertex
    const [xj, yj] = previousVertex
    const intersect =
      yi > point[1] !== yj > point[1] &&
      point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi || 1) + xi

    if (intersect) {
      inside = !inside
    }
  }

  return inside
}

function isPointInRect(
  point: [number, number],
  rect: OverlayMenuPointerGraceIntent['trough'],
): boolean {
  return (
    point[0] >= Math.min(rect.left, rect.right) &&
    point[0] <= Math.max(rect.left, rect.right) &&
    point[1] >= Math.min(rect.top, rect.bottom) &&
    point[1] <= Math.max(rect.top, rect.bottom)
  )
}

export function createPointerGraceIntent(
  placement: Placement,
  exitPoint: [number, number],
  triggerElement: Element,
  contentElement: Element,
): OverlayMenuPointerGraceIntent {
  const basePlacement = placement.split('-')[0] as Placement extends `${infer T}-${string}`
    ? T
    : string
  const triggerRect = triggerElement.getBoundingClientRect()
  const rect = contentElement.getBoundingClientRect()
  const [exitX, exitY] = exitPoint

  switch (basePlacement) {
    case 'top':
      return {
        area: [
          [exitX, exitY + 5],
          [rect.left, rect.bottom + POINTER_GRACE_SHADOW_PADDING],
          [rect.left, rect.top],
          [rect.right, rect.top],
          [rect.right, rect.bottom + POINTER_GRACE_SHADOW_PADDING],
        ],
        trough: {
          bottom: Math.max(triggerRect.top, rect.bottom + POINTER_GRACE_SHADOW_PADDING),
          left: Math.min(triggerRect.left, rect.left),
          right: Math.max(triggerRect.right, rect.right),
          top: Math.min(triggerRect.top, rect.bottom + POINTER_GRACE_SHADOW_PADDING),
        },
      }
    case 'left':
      return {
        area: [
          [exitX + 5, exitY],
          [rect.right + POINTER_GRACE_SHADOW_PADDING, rect.bottom],
          [rect.left, rect.bottom],
          [rect.left, rect.top],
          [rect.right + POINTER_GRACE_SHADOW_PADDING, rect.top],
        ],
        trough: {
          bottom: Math.max(triggerRect.bottom, rect.bottom),
          left: Math.min(rect.right, triggerRect.left),
          right: Math.max(rect.right + POINTER_GRACE_SHADOW_PADDING, triggerRect.left),
          top: Math.min(triggerRect.top, rect.top),
        },
      }
    case 'bottom':
      return {
        area: [
          [exitX, exitY - 5],
          [rect.right, rect.top - POINTER_GRACE_SHADOW_PADDING],
          [rect.right, rect.bottom],
          [rect.left, rect.bottom],
          [rect.left, rect.top - POINTER_GRACE_SHADOW_PADDING],
        ],
        trough: {
          bottom: Math.max(rect.bottom, triggerRect.bottom),
          left: Math.min(triggerRect.left, rect.left),
          right: Math.max(triggerRect.right, rect.right),
          top: Math.min(rect.top - POINTER_GRACE_SHADOW_PADDING, triggerRect.bottom),
        },
      }
    default:
      return {
        area: [
          [exitX - 5, exitY],
          [rect.left - POINTER_GRACE_SHADOW_PADDING, rect.top],
          [rect.right, rect.top],
          [rect.right, rect.bottom],
          [rect.left - POINTER_GRACE_SHADOW_PADDING, rect.bottom],
        ],
        trough: {
          bottom: Math.max(triggerRect.bottom, rect.bottom),
          left: Math.min(triggerRect.right, rect.left - POINTER_GRACE_SHADOW_PADDING),
          right: Math.max(triggerRect.right, rect.left),
          top: Math.min(triggerRect.top, rect.top),
        },
      }
  }
}

export function isPointInPointerGraceIntent(
  point: [number, number],
  intent: OverlayMenuPointerGraceIntent,
): boolean {
  return isPointInRect(point, intent.trough) || isPointInPolygon(point, intent.area)
}

function toDomRect(rect: OverlayMenuAnchorRect): DOMRect {
  return {
    bottom: rect.y + rect.height,
    height: rect.height,
    left: rect.x,
    right: rect.x + rect.width,
    top: rect.y,
    width: rect.width,
    x: rect.x,
    y: rect.y,
    toJSON: () => ({}),
  }
}

export function createVirtualReference(
  rect: OverlayMenuAnchorRect,
  contextElement?: HTMLElement,
): VirtualElement & { contextElement?: HTMLElement } {
  return {
    contextElement,
    getBoundingClientRect: () => toDomRect(rect),
  }
}

export function focusElement(element: HTMLElement | undefined): void {
  if (!element) {
    return
  }

  const isAlreadyFocused = element.ownerDocument.activeElement === element
  focusWithoutScrolling(element)
  if (!isAlreadyFocused) {
    element.scrollIntoView?.({ block: 'nearest' })
  }
}

export function useOverlayMenuLayerState(
  subtreeBranches?: Set<HTMLElement>,
  placement?: Accessor<Placement>,
): OverlayMenuLayerState {
  const [contentElement, setContentElement] = createSignal<HTMLDivElement | undefined>(undefined)
  // Follows the requested placement and holds the flipped placement until the request changes.
  const [currentPlacement, setCurrentPlacement] = createSignal<Placement>(
    () => placement?.() ?? 'bottom-start',
  )
  const [highlightedItemId, setHighlightedItemId] = createSignal<string | undefined>(undefined)
  let previousHighlightedId: string | undefined
  const highlightedMap = createProjection<Record<string, boolean>>((draft) => {
    const next = highlightedItemId()
    if (previousHighlightedId !== undefined && previousHighlightedId !== next) {
      delete draft[previousHighlightedId]
    }
    if (next !== undefined) {
      draft[next] = true
    }
    previousHighlightedId = next
  }, {})
  const isHighlighted = (id: string): boolean => highlightedMap[id] === true
  const [items, setItems] = createSignal<Array<OverlayMenuRegisteredItem>>([])
  const [submenus, setSubmenus] = createSignal<Array<OverlayMenuRegisteredSubmenu>>([])
  let pointerGraceIntent: OverlayMenuPointerGraceIntent | null = null
  let pointerGraceTimeoutId = 0
  let pointerGraceWindow: Window | undefined
  let queuedPointerEnter:
    | {
        callback: () => void
        element: HTMLElement
      }
    | undefined

  const closeSubmenus = (
    exceptId?: string,
    registeredSubmenus = untrack(submenus),
    syncFlush = true,
  ): void => {
    for (const submenu of [...registeredSubmenus].reverse()) {
      if (submenu.id === exceptId) {
        continue
      }

      submenu.close(syncFlush)
    }
  }

  const focusItem = (item: OverlayMenuRegisteredItem | undefined): void => {
    if (!item) {
      setHighlightedItemId(undefined)
      return
    }

    setHighlightedItemId(item.id)
    focusElement(item.element())
  }

  const focusContent = (): void => {
    setHighlightedItemId(undefined)
    focusWithoutScrolling(contentElement())
  }

  const { focusBoundary, focusByOffset } = createSelectableCollectionNavigation<
    OverlayMenuRegisteredItem,
    string
  >({
    items,
    getValue: (item) => item.id,
    isDisabled: (item) => !item.element() || item.disabled(),
    loop: () => true,
    activationMode: () => 'manual',
    focusValue: (id) => {
      const item = items().find((candidate) => candidate.id === id)
      closeSubmenus(item?.hasSubmenu ? item.id : undefined)
      focusItem(item)
    },
    onSelect: () => undefined,
  })

  const focusItemByOffset = (delta: number): void => {
    focusByOffset(highlightedItemId(), delta)
  }

  const focusFirstItem = (): void => {
    focusBoundary('first')
  }

  const focusLastItem = (): void => {
    focusBoundary('last')
  }

  const typeahead = createTypeahead({
    getItems: items,
    getStartIndex: () => items().findIndex((item) => item.id === highlightedItemId()),
    getText: (item) => item.textValue(),
    isDisabled: (item) => !item.element()?.isConnected || item.disabled(),
    onMatch: (item) => {
      closeSubmenus(item?.hasSubmenu ? item.id : undefined)
      focusItem(item)
    },
    timeout: TYPEAHEAD_RESET_TIMEOUT,
  })
  const handleTypeaheadKeyDown = typeahead.handleKeyDown

  const registerItem = (item: OverlayMenuRegisteredItem): (() => void) => {
    setItems((currentItems) => [...currentItems, item])

    return () => {
      setItems((currentItems) => currentItems.filter((currentItem) => currentItem.id !== item.id))

      if (untrack(() => highlightedItemId() === item.id)) {
        setHighlightedItemId(undefined)
      }
    }
  }

  const registerSubmenu = (submenu: OverlayMenuRegisteredSubmenu): (() => void) => {
    setSubmenus((currentSubmenus) => [...currentSubmenus, submenu])

    return () => {
      setSubmenus((currentSubmenus) =>
        currentSubmenus.filter((currentSubmenu) => currentSubmenu.id !== submenu.id),
      )
    }
  }

  const queuePointerEnter = (element: HTMLElement, callback: () => void): void => {
    queuedPointerEnter = { callback, element }
  }

  const clearQueuedPointerEnter = (element?: HTMLElement): void => {
    if (!queuedPointerEnter) {
      return
    }

    if (element && queuedPointerEnter.element !== element) {
      return
    }

    queuedPointerEnter = undefined
  }

  const setPointerGraceIntent = (
    intent: OverlayMenuPointerGraceIntent | null,
    point?: [number, number],
  ): void => {
    const shouldPreserveDeadline =
      pointerGraceIntent !== null &&
      point !== undefined &&
      isPointInPointerGraceIntent(point, pointerGraceIntent)

    if (!intent) {
      if (shouldPreserveDeadline) {
        return
      }

      pointerGraceIntent = null
      pointerGraceWindow?.clearTimeout(pointerGraceTimeoutId)
      pointerGraceTimeoutId = 0
      pointerGraceWindow = undefined
      clearQueuedPointerEnter()
      return
    }

    pointerGraceIntent = intent

    if (shouldPreserveDeadline) {
      return
    }

    const ownerWindow = contentElement()?.ownerDocument.defaultView
    pointerGraceWindow?.clearTimeout(pointerGraceTimeoutId)
    if (!ownerWindow) {
      return
    }

    pointerGraceWindow = ownerWindow
    pointerGraceTimeoutId = ownerWindow.setTimeout(() => {
      pointerGraceIntent = null
      pointerGraceTimeoutId = 0
      pointerGraceWindow = undefined

      const pendingPointerEnter = queuedPointerEnter

      if (!pendingPointerEnter) {
        return
      }

      queuedPointerEnter = undefined
      pendingPointerEnter.callback()
    }, POINTER_GRACE_TIMEOUT)
  }

  onCleanup(() => {
    pointerGraceWindow?.clearTimeout(pointerGraceTimeoutId)
    queuedPointerEnter = undefined
  })

  return {
    clearQueuedPointerEnter,
    closeSubmenus,
    submenus,
    containsTarget: (node) =>
      subtreeBranches !== undefined && [...subtreeBranches].some((branch) => branch.contains(node)),
    contentElement,
    currentPlacement,
    focusContent,
    focusFirstItem,
    focusItemByOffset,
    focusLastItem,
    handleTypeaheadKeyDown,
    highlightedItemId,
    isHighlighted,
    queuePointerEnter,
    registerItem,
    registerSubmenu,
    resetTypeahead: typeahead.reset,
    setContentElement,
    setCurrentPlacement,
    setHighlightedItemId,
    setPointerGraceIntent,
    shouldBlockPointerEnter: (event) =>
      pointerGraceIntent !== null &&
      isPointInPointerGraceIntent([event.clientX, event.clientY], pointerGraceIntent),
  }
}

export function focusLayerFromStrategy(
  layer: OverlayMenuLayerState,
  strategy: OverlayMenuFocusStrategy,
): void {
  if (strategy === 'content') {
    layer.focusContent()
    return
  }

  if (strategy === 'first') {
    layer.focusFirstItem()
    return
  }

  if (strategy === 'last') {
    layer.focusLastItem()
  }
}

export function createLayerKeyDownHandler(
  layer: OverlayMenuLayerState,
  onClose: (options?: OverlayMenuCloseOptions) => void,
  closeParentKey: () => string | undefined,
  onTab?: (direction: 'forward' | 'backward') => void,
): (event: KeyboardEvent) => void {
  const closeToParent = (key: string): KeyBindingOptions => ({
    when: () => closeParentKey() === key,
    handle: () => onClose(),
  })
  return createKeyDownHandler({
    keys: {
      Tab: (event) => onTab?.(event.shiftKey ? 'backward' : 'forward'),
      ArrowDown: () => layer.focusItemByOffset(1),
      ArrowUp: () => layer.focusItemByOffset(-1),
      ArrowLeft: closeToParent('ArrowLeft'),
      ArrowRight: closeToParent('ArrowRight'),
      Home: () => layer.focusFirstItem(),
      End: () => layer.focusLastItem(),
      Escape: () => onClose({ restoreFocus: true }),
    },
  })
}
