import type { JSX } from '@solidjs/web'
import { Popover as UIPopover } from '@subf/ui/popover'
import { Show, createEffect, createMemo, createSignal, omit, untrack } from 'solid-js'

import { useRecipe } from '../../provider'
import { useLocale } from '../../provider/locale/locale-context'
import { hasContent } from '../../shared/jsx-content'
import { createKeyDownHandler } from '../../shared/keyboard'
import { CONTENT_STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { callHandler, resolvePropsChildren } from '../../shared/utils'
import { toDataAttributes } from '../../theme/style-contract'
import { getFocusableElements } from '../shared/overlay/focus'

import { usePopoverContext } from './popover-context'
import { popoverRecipe } from './popover.recipe'
import type { PopoverT } from './popover.types'

/**
 * Floating panel of the surrounding `Popover`, shown next to its `Popover.Trigger` while the
 * popover is open. It must be placed inside `Popover`. Renders a `div` with `role="dialog"`
 * wrapping its children.
 *
 * @example
 * ```tsx
 * import { Button, Popover } from 'moraine'
 *
 * <Popover>
 *   <Popover.Trigger as={Button}>Details</Popover.Trigger>
 *   <Popover.Content>More information</Popover.Content>
 * </Popover>
 * ```
 */
export function PopoverContent(props: PopoverT.ContentProps): JSX.Element {
  const rest = omit(props, ...CONTENT_STYLE_OMIT_KEYS, 'ref', 'children')
  const behavior = usePopoverContext()
  const { dir } = useLocale()

  const [popupElement, setPopupElement] = createSignal<HTMLDivElement>()
  const [positionerElement, setPositionerElement] = createSignal<HTMLDivElement>()
  const [positioned, setPositioned] = createSignal(false)

  createEffect(popupElement, (node) => {
    behavior.setContentElement(node)
    if (!node) {
      return
    }
    return behavior.presence.registerElement(node)
  })

  createEffect(
    () => ({ pos: positionerElement(), present: behavior.presence.present() }),
    ({ pos, present }) => {
      if (!pos || !present) {
        setPositioned(false)
        return
      }
      const syncVars = () => {
        const availW = pos.style.getPropertyValue('--available-width')
        const availH = pos.style.getPropertyValue('--available-height')
        const origin = pos.style.getPropertyValue('--transform-origin')
        if (availW) {
          pos.style.setProperty('--mo-popper-content-available-width', availW)
        }
        if (availH) {
          pos.style.setProperty('--mo-popper-content-available-height', availH)
        }
        if (origin) {
          pos.style.setProperty('--mo-popper-content-transform-origin', origin)
        }
        if (pos.style.transform || availW || availH) {
          setPositioned(true)
        }
      }
      syncVars()
      const observer = new MutationObserver(syncVars)
      observer.observe(pos, { attributes: true, attributeFilter: ['style'] })
      const timer = setTimeout(() => setPositioned(true), 0)
      return () => {
        clearTimeout(timer)
        observer.disconnect()
      }
    },
  )

  const handleHoverTab = createKeyDownHandler<HTMLDivElement>({
    disabled: () => !behavior.options.openOnHover,
    keys: {
      Tab: {
        preventDefault: false,
        handle: (event) => {
          const content = behavior.contentElement()
          const focusable = content ? getFocusableElements(content) : []
          const firstFocusable = focusable[0]
          const lastFocusable = focusable.at(-1)

          if (event.shiftKey) {
            if (event.target !== content && event.target !== firstFocusable) {
              return
            }

            event.preventDefault()
            behavior.triggerElement()?.focus()
            behavior.clearCloseTimer()
            return
          }

          if (event.target !== lastFocusable) {
            return
          }

          const trigger = behavior.triggerElement()
          if (!trigger) {
            return
          }
          const documentOrder = getFocusableElements(trigger.ownerDocument.body)
          const triggerIndex = documentOrder.indexOf(trigger)
          if (triggerIndex < 0) {
            return
          }
          const nextFocusable = documentOrder
            .slice(triggerIndex + 1)
            .find((element) => !content?.contains(element))
          if (!nextFocusable) {
            return
          }

          event.preventDefault()
          nextFocusable.focus()
          behavior.scheduleClose()
        },
      },
    },
  })

  const {
    slots: { body: bodySlot },
    slotWith,
  } = useRecipe(popoverRecipe, props, {
    slot: 'content',
    context: () => behavior.slotOverrides,
  })

  const contentSlot = slotWith('content', {
    data: {
      expanded: behavior.open,
      closed: () => !behavior.open(),
    },
  })

  const collisionAvoidance = () => {
    const flip = behavior.options.flip !== false
    const slide = behavior.options.slide !== false
    return {
      side: flip ? ('flip' as const) : ('none' as const),
      align: slide ? ('shift' as const) : ('none' as const),
    }
  }

  const keepMounted = () => Boolean(behavior.options.forceMount) || behavior.presence.present()
  const isHidden = () =>
    Boolean(behavior.options.forceMount) && !behavior.presence.present() ? true : undefined
  const portalContainer = createMemo(
    () =>
      behavior.options.mount ??
      behavior.ownerDocument()?.body ??
      (typeof document !== 'undefined' ? document.body : undefined),
  )

  const resolveFinalFocus = (): HTMLElement | boolean | undefined => {
    if (!behavior.shouldRestoreFocus()) {
      return false
    }
    const configured = behavior.options.finalFocus
    if (configured === false) {
      return false
    }
    if (configured === undefined) {
      return behavior.options.openOnHover ? false : (untrack(behavior.triggerElement) ?? true)
    }
    if (typeof configured === 'function') {
      const target = configured()
      return target ?? false
    }
    return configured
  }

  return (
    <UIPopover.Portal container={portalContainer()} keepMounted={keepMounted()}>
      <UIPopover.Positioner
        anchor={behavior.triggerElement()}
        dir={props.dir ?? dir()}
        data-slot="popover-positioner"
        // oxlint-disable-next-line moraine/data-attributes-in-slot-binding -- private positioner wrapper is not a recipe slot
        {...toDataAttributes<'positioned'>({ positioned })}
        side={behavior.options.placement ?? 'bottom'}
        align={behavior.options.align ?? 'center'}
        sideOffset={behavior.options.gutter ?? 4}
        alignOffset={behavior.options.shift ?? 0}
        collisionPadding={behavior.options.overflowPadding ?? 4}
        collisionAvoidance={collisionAvoidance()}
        hidden={isHidden()}
        ref={(node) => {
          setPositionerElement(node)
        }}
      >
        <UIPopover.Popup
          data-slot="popover-content"
          {...(behavior.options.id ? { id: behavior.options.id } : {})}
          hidden={isHidden()}
          initialFocus={!behavior.options.openOnHover}
          finalFocus={resolveFinalFocus}
          {...contentSlot}
          {...rest}
          ref={(node) => {
            setPopupElement(node)
            if (typeof props.ref === 'function') {
              props.ref(node)
            }
          }}
          onFocus={(event: FocusEvent) => {
            callHandler(event, rest.onFocus)
            if (behavior.options.openOnHover) {
              behavior.clearCloseTimer()
            }
          }}
          onBlur={(event: FocusEvent) => {
            callHandler(event, rest.onBlur)
            behavior.scheduleClose()
          }}
          onKeyDown={(event: KeyboardEvent) => {
            callHandler(event, rest.onKeyDown)
            handleHoverTab(event)
          }}
          onPointerEnter={(event: PointerEvent) => {
            callHandler(event, rest.onPointerEnter)
            if (behavior.options.openOnHover && event.pointerType === 'mouse') {
              behavior.clearCloseTimer()
            }
          }}
          onPointerLeave={(event: PointerEvent) => {
            callHandler(event, rest.onPointerLeave)
            if (event.pointerType === 'mouse') {
              behavior.scheduleClose()
            }
          }}
        >
          {(() => {
            const content = resolvePropsChildren(props)
            return (
              <Show when={hasContent(content())}>
                <div data-slot="popover-body" {...bodySlot}>
                  {content()}
                </div>
              </Show>
            )
          })()}
        </UIPopover.Popup>
      </UIPopover.Positioner>
    </UIPopover.Portal>
  )
}
