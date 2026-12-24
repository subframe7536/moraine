import type { JSX } from '@solidjs/web'
import { Dynamic } from '@solidjs/web'
import { ContextMenu as UiContextMenu } from 'brace-ui/context-menu'
import type { Ref } from 'solid-js'
import { omit, onCleanup } from 'solid-js'

import { useRecipe } from '../../provider'
import { useCn } from '../../provider/cn-context'
import { mergeUiSlotProps } from '../../shared/merge-ui-slot-props'
import { POLYMORPHIC_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import { callHandler } from '../../shared/utils'

import { useContextMenuContext } from './context-menu-context'
import { CONTEXT_MENU_TRIGGER_CLASS, contextMenuRecipe } from './context-menu.recipe'
import type { ContextMenuT } from './context-menu.types'

/** Hold time before a touch or pen press opens the menu, in milliseconds. */
const LONG_PRESS_DELAY = 700
/** Movement in pixels that turns a pending long press into a scroll or drag. */
const LONG_PRESS_MOVE_TOLERANCE = 10
/** How long the native `contextmenu` that follows a completed long press is swallowed. */
const LONG_PRESS_SUPPRESSION_DELAY = 1000
const MENU_ITEM_SELECTOR = '[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"]'

function isTouchOrPen(pointerType: string): boolean {
  return pointerType === 'touch' || pointerType === 'pen'
}

/** Focuses (and so highlights) the first enabled item of a just-opened menu popup. */
function focusFirstItem(doc: Document, contentId: string): void {
  const popup = doc.getElementById(contentId)
  const items = popup ? Array.from(popup.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)) : []
  const first = items.find(
    (item) => item.getAttribute('aria-disabled') !== 'true' && !item.hasAttribute('data-disabled'),
  )
  first?.focus({ preventScroll: true })
}

/**
 * Surface that opens the surrounding `ContextMenu` from a context-menu gesture, the keyboard
 * context-menu keys (`ContextMenu` or `Shift+F10`, which also highlight the first item), or a
 * 700ms touch or pen long press. Place it inside `ContextMenu`; it renders a `div` by default, so
 * pass `as` to use another element, and `disabled` prevents opening.
 */
export function ContextMenuTrigger<T extends ValidComponent = 'div'>(
  props: ContextMenuT.TriggerProps<T>,
): JSX.Element {
  const cn = useCn()
  const local = props as ContextMenuT.TriggerProps
  const rest = omit(
    props as ContextMenuT.TriggerProps,
    ...POLYMORPHIC_OMIT_KEYS,
    'disabled',
    'ref',
    'onKeyDown',
    'onContextMenu',
    'onTouchStart',
    'onTouchMove',
    'onTouchEnd',
    'onTouchCancel',
    'onPointerDown',
    'onPointerMove',
    'onPointerUp',
    'onPointerCancel',
  )
  const context = useContextMenuContext()
  const disabled = () => local.disabled ?? context.disabled()
  const isNativeButton = () => (local.as as ValidComponent | undefined) === 'button'

  const {
    slots: { trigger: triggerSlot },
  } = useRecipe(contextMenuRecipe, local, {
    slot: 'trigger',
    context: () => context.slotOverrides,
    own: { trigger: () => ({ class: CONTEXT_MENU_TRIGGER_CLASS }) },
  })

  // brace-ui opens the menu at a point only from a `contextmenu` event, so keyboard and pointer
  // long-press entry points dispatch one. It is internal: user `onContextMenu` does not see it.
  let syntheticContextMenu: MouseEvent | undefined
  function openAtPoint(target: HTMLElement, x: number, y: number): boolean {
    const event = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
    })
    syntheticContextMenu = event
    try {
      target.dispatchEvent(event)
    } finally {
      syntheticContextMenu = undefined
    }
    return event.defaultPrevented
  }

  function handleKeyDown(event: KeyboardEvent & { currentTarget: HTMLElement }): void {
    if (disabled()) {
      return
    }
    const isContextKey = event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')
    if (!isContextKey) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    if (event.currentTarget.getAttribute('aria-expanded') === 'true') {
      context.close()
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    const doc = event.currentTarget.ownerDocument
    if (openAtPoint(event.currentTarget, rect.left + rect.width / 2, rect.top + rect.height / 2)) {
      // Match the keyboard entry of `DropdownMenu`: brace-ui mounts the popup in the flush
      // queued by the open, so highlight its first item right after.
      queueMicrotask(() => focusFirstItem(doc, context.contentId()))
    }
  }

  // Touch and pen long press, using pointer events so pens (which fire no touch events) work.
  let longPressTimer: ReturnType<typeof setTimeout> | undefined
  let longPressPointerId: number | undefined
  let longPressStart: { x: number; y: number } | undefined
  let longPressBlocked = false
  const activePointers = new Set<number>()
  let suppression: { x: number; y: number; timer: ReturnType<typeof setTimeout> } | undefined

  function clearLongPress(): void {
    clearTimeout(longPressTimer)
    longPressTimer = undefined
    longPressPointerId = undefined
    longPressStart = undefined
  }

  function clearSuppression(): void {
    if (suppression) {
      clearTimeout(suppression.timer)
      suppression = undefined
    }
  }

  onCleanup(() => {
    clearLongPress()
    clearSuppression()
  })

  function handlePointerDown(event: PointerEvent & { currentTarget: HTMLElement }): void {
    clearLongPress()
    if (!isTouchOrPen(event.pointerType) || disabled()) {
      return
    }
    activePointers.add(event.pointerId)
    if (activePointers.size > 1) {
      // A second finger turns the gesture into a pinch or multi-touch scroll.
      longPressBlocked = true
      return
    }
    if (longPressBlocked) {
      return
    }
    const target = event.currentTarget
    const point = { x: event.clientX, y: event.clientY }
    longPressPointerId = event.pointerId
    longPressStart = point
    longPressTimer = setTimeout(() => {
      longPressTimer = undefined
      longPressPointerId = undefined
      longPressStart = undefined
      if (disabled() || !target.isConnected) {
        return
      }
      if (openAtPoint(target, point.x, point.y)) {
        // Android follows a long press with its own `contextmenu` at the same point.
        clearSuppression()
        suppression = {
          ...point,
          timer: setTimeout(() => {
            suppression = undefined
          }, LONG_PRESS_SUPPRESSION_DELAY),
        }
      }
    }, LONG_PRESS_DELAY)
  }

  function handlePointerMove(event: PointerEvent): void {
    if (!isTouchOrPen(event.pointerType) || longPressPointerId !== event.pointerId) {
      return
    }
    const start = longPressStart
    if (
      disabled() ||
      (start &&
        (event.clientX - start.x) ** 2 + (event.clientY - start.y) ** 2 >
          LONG_PRESS_MOVE_TOLERANCE ** 2)
    ) {
      clearLongPress()
    }
  }

  function handlePointerEnd(event: PointerEvent): void {
    if (!isTouchOrPen(event.pointerType)) {
      return
    }
    activePointers.delete(event.pointerId)
    if (longPressPointerId === event.pointerId) {
      clearLongPress()
    }
    if (activePointers.size === 0) {
      longPressBlocked = false
    }
  }

  /** Swallows the native `contextmenu` that repeats a completed long press. */
  function consumeSuppressedContextMenu(event: MouseEvent): boolean {
    if (
      !suppression ||
      Math.abs(event.clientX - suppression.x) > 1 ||
      Math.abs(event.clientY - suppression.y) > 1
    ) {
      return false
    }
    clearSuppression()
    event.preventDefault()
    event.stopPropagation()
    return true
  }

  return (
    <UiContextMenu.Trigger
      render={(uiProps, state) => {
        const uiRest = omit(
          uiProps,
          'ref',
          'class',
          'style',
          'id',
          'onContextMenu',
          'onTouchStart',
          'onTouchMove',
          'onTouchEnd',
          'onTouchCancel',
          'onPointerDown',
          'onPointerMove',
          'onPointerUp',
          'onPointerCancel',
        )
        return (
          <Dynamic
            component={(local.as ?? 'div') as ValidComponent}
            data-slot="context-menu-trigger"
            {...uiRest}
            id={context.id()}
            aria-expanded={state.open ? 'true' : 'false'}
            aria-controls={state.open ? context.contentId() : undefined}
            aria-disabled={!isNativeButton() && disabled() ? 'true' : undefined}
            tabindex={!isNativeButton() ? (disabled() ? -1 : 0) : undefined}
            {...rest}
            {...mergeUiSlotProps(uiProps, triggerSlot, cn, {
              expanded: () => state.open,
              closed: () => !state.open,
              disabled,
            })}
            disabled={isNativeButton() ? disabled() : undefined}
            onContextMenu={(event: MouseEvent & { currentTarget: HTMLElement }) => {
              if (event === syntheticContextMenu) {
                if (!disabled()) {
                  callHandler(event, uiProps.onContextMenu)
                }
                return
              }
              if (consumeSuppressedContextMenu(event)) {
                return
              }
              callHandler(event, local.onContextMenu)
              if (event.defaultPrevented) {
                clearLongPress()
                return
              }
              if (!disabled()) {
                callHandler(event, uiProps.onContextMenu)
              }
            }}
            // brace-ui's own touch long press (500ms, touch events only) is replaced by the
            // pointer-based one above; touch handlers only reach the caller.
            onTouchStart={(event: TouchEvent) => callHandler(event, local.onTouchStart)}
            onTouchMove={(event: TouchEvent) => callHandler(event, local.onTouchMove)}
            onTouchEnd={(event: TouchEvent) => callHandler(event, local.onTouchEnd)}
            onTouchCancel={(event: TouchEvent) => callHandler(event, local.onTouchCancel)}
            onPointerDown={(event: PointerEvent & { currentTarget: HTMLElement }) => {
              callHandler(event, local.onPointerDown)
              callHandler(event, uiProps.onPointerDown)
              if (!event.defaultPrevented) {
                handlePointerDown(event)
              }
            }}
            onPointerMove={(event: PointerEvent) => {
              callHandler(event, local.onPointerMove)
              callHandler(event, uiProps.onPointerMove)
              handlePointerMove(event)
            }}
            onPointerUp={(event: PointerEvent) => {
              callHandler(event, local.onPointerUp)
              callHandler(event, uiProps.onPointerUp)
              // Pointer-up cleanup must run even when a caller prevents the native event.
              handlePointerEnd(event)
            }}
            onPointerCancel={(event: PointerEvent) => {
              callHandler(event, local.onPointerCancel)
              callHandler(event, uiProps.onPointerCancel)
              handlePointerEnd(event)
            }}
            onKeyDown={(event: KeyboardEvent & { currentTarget: HTMLElement }) => {
              callHandler(event, local.onKeyDown)
              if (!event.defaultPrevented) {
                handleKeyDown(event)
              }
            }}
            ref={[uiProps.ref as Ref<HTMLDivElement>, context.setTriggerElement, local.ref]}
          >
            {local.children}
          </Dynamic>
        )
      }}
    />
  )
}
