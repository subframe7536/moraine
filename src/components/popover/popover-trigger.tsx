import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Popover as UIPopover } from 'brace-ui/popover'
import type { Accessor } from 'solid-js'
import { createEffect, merge, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { createPolymorphicRoot } from '../../shared/create-polymorphic-root'
import type { ValidComponent } from '../../shared/types'
import { callHandler, invokeRef } from '../../shared/utils'

import { usePopoverContext } from './popover-context'
import { popoverRecipe } from './popover.recipe'
import type { PopoverT } from './popover.types'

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

  const Root = dynamic(tag)

  const userHandlers = rest as JSX.HTMLAttributes<HTMLElement>
  const domRest = omit(userHandlers, 'onClick', 'onKeyDown', 'onMouseEnter', 'onMouseLeave')

  return (
    <UIPopover.Trigger
      disabled={disabled()}
      openOnHover={context.options.openOnHover}
      delay={context.options.openDelay}
      closeDelay={context.options.closeDelay}
      nativeButton={tag() === 'button'}
      // brace-ui composes these with its own handlers: the user handler runs first, and
      // `event.preventBaseUIHandler()` skips the toggle, as on the other overlay triggers.
      onClick={(event) => {
        callHandler(event, userHandlers.onClick)
        // A handler between the click target and the trigger can remove the trigger from the
        // document mid-dispatch. The click still reaches it, but it must not toggle the popover.
        const el = root.element()
        if (el && !el.isConnected) {
          event.preventBaseUIHandler?.()
        }
      }}
      onKeyDown={userHandlers.onKeyDown}
      onMouseEnter={userHandlers.onMouseEnter}
      onMouseLeave={userHandlers.onMouseLeave}
      render={(uiProps) => {
        uiRefTarget = uiProps.ref
        const uiRest = omit(uiProps, 'ref', 'data-popup-open', 'data-pressed', 'data-disabled')
        const triggerSlot = slotWith('trigger', {
          data: {
            expanded: context.open,
            closed: () => !context.open(),
            disabled,
          },
        })
        const binding = root.bind(merge(uiRest, triggerSlot, domRest))
        return <Root data-slot="popover-trigger" {...binding} />
      }}
    />
  )
}
