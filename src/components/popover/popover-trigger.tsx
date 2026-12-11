import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Popover as UIPopover } from '@subf/ui/popover'
import type { Accessor } from 'solid-js'
import { createEffect, merge, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { createPolymorphicRoot } from '../../shared/create-polymorphic-root'
import { createKeyDownHandler } from '../../shared/keyboard'
import type { ValidComponent } from '../../shared/types'
import { callHandler } from '../../shared/utils'
import { focusContent, getFocusableElements } from '../shared/overlay/focus'

import { usePopoverContext } from './popover-context'
import { popoverRecipe } from './popover.recipe'
import type { PopoverT } from './popover.types'

function invokeRef(ref: unknown, el: HTMLElement | undefined): void {
  if (!el) {
    return
  }
  if (Array.isArray(ref)) {
    for (const item of ref) {
      invokeRef(item, el)
    }
  } else if (typeof ref === 'function') {
    ;(ref as (node: HTMLElement) => void)(el)
  }
}

/**
 * Element that toggles the surrounding `Popover` and anchors its content. It must be placed
 * inside `Popover`. Renders a `button`; pass `as` to render another component such as `Button`.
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
export function PopoverTrigger<T extends ValidComponent = 'button'>(
  props: PopoverT.TriggerProps<T>,
): JSX.Element {
  const context = usePopoverContext()
  const refKey = 'ref' as keyof PopoverT.TriggerProps<T>
  const rest = omit(props, 'as', 'disabled', refKey)
  const tag: Accessor<ValidComponent> = () => props.as ?? 'button'
  const disabled = () => Boolean(props.disabled || context.options.disabled)

  const { slotWith } = useRecipe(popoverRecipe, props, {
    slot: 'trigger',
    context: () => context.slotOverrides,
  })

  let uiRefTarget: unknown

  const root = createPolymorphicRoot({
    tag,
    ref: () => (el: HTMLElement) => {
      invokeRef(uiRefTarget, el)
      invokeRef((props as { ref?: (node: HTMLElement) => void }).ref, el)
    },
  })

  createEffect(root.element, (el) => {
    context.setTriggerElement(el)
    if (el) {
      invokeRef(uiRefTarget, el)
    }
  })

  const handleTabKeyDown = createKeyDownHandler({
    keys: {
      Tab: {
        when: (event) => {
          if (!context.options.openOnHover || event.shiftKey || !context.open()) {
            return false
          }
          const content = context.contentElement()
          return Boolean(content && getFocusableElements(content).length > 0)
        },
        handle: () => {
          const content = context.contentElement()
          if (content) {
            focusContent(content)
            context.clearCloseTimer()
          }
        },
      },
    },
  })

  const Root = dynamic(tag)

  return (
    <UIPopover.Trigger
      disabled={disabled()}
      nativeButton={tag() === 'button'}
      render={(uiProps) => {
        uiRefTarget = uiProps.ref
        const uiRest = omit(
          uiProps,
          'ref',
          'onClick',
          'onKeyDown',
          'onMouseEnter',
          'onMouseLeave',
          'data-popup-open',
          'data-pressed',
          'data-disabled',
        )
        const triggerSlot = slotWith('trigger', {
          data: {
            expanded: context.open,
            closed: () => !context.open(),
            disabled,
          },
        })
        const merged = merge(uiRest, triggerSlot, rest, {
          'aria-haspopup': 'dialog' as const,
          get 'aria-expanded'() {
            return context.open() ? ('true' as const) : ('false' as const)
          },
          get 'aria-controls'() {
            return context.presence.present()
              ? (context.contentElement()?.id ?? uiProps['aria-controls'])
              : undefined
          },
          onClick: (event: MouseEvent) => {
            callHandler(event, (rest as JSX.HTMLAttributes<HTMLElement>).onClick)
            if (event.defaultPrevented || disabled()) {
              return
            }
            const el = root.element()
            if (el && !el.isConnected) {
              return
            }
            if (context.options.openOnHover) {
              context.invalidateHoverTimers()
              if (!context.open()) {
                context.setOpen(true)
              }
              return
            }
            callHandler(event, uiProps.onClick)
          },
          onKeyDown: (event: KeyboardEvent) => {
            callHandler(event, (rest as JSX.HTMLAttributes<HTMLElement>).onKeyDown)
            if (event.defaultPrevented) {
              return
            }
            handleTabKeyDown(event)
            if (event.defaultPrevented || disabled()) {
              return
            }
            if (tag() !== 'button' && (event.key === 'Enter' || event.key === ' ')) {
              event.preventDefault()
              if (context.options.openOnHover) {
                context.invalidateHoverTimers()
                if (!context.open()) {
                  context.setOpen(true)
                }
              } else {
                context.setOpen(!context.open())
              }
              return
            }
            callHandler(event, uiProps.onKeyDown)
          },
          onFocus: (event: FocusEvent) => {
            callHandler(event, (rest as JSX.HTMLAttributes<HTMLElement>).onFocus)
            if (!disabled()) {
              context.scheduleOpen()
            }
          },
          onBlur: (event: FocusEvent) => {
            callHandler(event, (rest as JSX.HTMLAttributes<HTMLElement>).onBlur)
            context.scheduleClose()
          },
          onPointerEnter: (event: PointerEvent) => {
            callHandler(event, (rest as JSX.HTMLAttributes<HTMLElement>).onPointerEnter)
            if (event.pointerType === 'mouse' && !disabled()) {
              context.scheduleOpen()
            }
          },
          onPointerLeave: (event: PointerEvent) => {
            callHandler(event, (rest as JSX.HTMLAttributes<HTMLElement>).onPointerLeave)
            if (event.pointerType === 'mouse') {
              context.scheduleClose()
            }
          },
        })
        const binding = root.bind(merged)
        return <Root data-slot="popover-trigger" {...binding} />
      }}
    />
  )
}
