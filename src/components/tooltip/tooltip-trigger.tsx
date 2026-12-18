import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import { callHandler, invokeRef } from '../../shared/utils'

import { useTooltipContext } from './tooltip-context'
import { tooltipRecipe } from './tooltip.recipe'
import type { TooltipT } from './tooltip.types'

/**
 * Element that the surrounding `Tooltip` is anchored to; it opens the tooltip on pointer hover
 * and keyboard focus, and pressing it dismisses the tooltip. Renders a `button`; pass `as` to
 * render another component such as `Button`. The trigger needs its own accessible name, for
 * example visible text or `aria-label`.
 *
 * @example
 * ```tsx
 * import { Button, Tooltip } from 'moraine'
 *
 * <Tooltip>
 *   <Tooltip.Trigger as={Button} variant="outline">
 *     Deploy History
 *   </Tooltip.Trigger>
 *   <Tooltip.Content>View project deployment history and logs</Tooltip.Content>
 * </Tooltip>
 * ```
 */
export function TooltipTrigger<T extends ValidComponent = 'button'>(
  props: TooltipT.TriggerProps<T>,
): JSX.Element {
  const context = useTooltipContext()
  const local = props as TooltipT.TriggerProps
  const rest = omit(local, ...STYLE_OMIT_KEYS, 'as', 'ref')
  const disabled = () => Boolean(local.disabled) || context.disabled()
  const {
    slots: { trigger: triggerSlot },
  } = useRecipe(tooltipRecipe, local, {
    slot: 'trigger',
    data: {
      trigger: {
        expanded: context.open,
        closed: () => !context.open(),
        disabled,
      },
    },
    context: () => context.slotOverrides,
  })

  const Root = dynamic<ValidComponent>(() => local.as ?? 'button')
  const isNativeButton = () => local.as === undefined || local.as === 'button'

  return (
    <Root
      data-slot="tooltip-trigger"
      {...triggerSlot}
      {...rest}
      type={isNativeButton() ? ((rest.type as string | undefined) ?? 'button') : rest.type}
      aria-describedby={
        context.open() ? context.contentId() : (rest['aria-describedby'] as string | undefined)
      }
      ref={(el: HTMLElement) => {
        context.setTriggerElement(el)
        invokeRef(local.ref, el)
      }}
      onPointerDown={(event: PointerEvent) => {
        callHandler(event, rest.onPointerDown)
        context.dismiss()
      }}
      onClick={(event: MouseEvent) => {
        callHandler(event, rest.onClick)
        context.dismiss()
      }}
      onFocus={(event: FocusEvent) => {
        callHandler(event, rest.onFocus)
        if (!disabled()) {
          context.scheduleOpen(true)
        }
      }}
      onBlur={(event: FocusEvent) => {
        callHandler(event, rest.onBlur)
        context.resetPress()
        context.scheduleClose()
      }}
      onPointerEnter={(event: PointerEvent) => {
        callHandler(event, rest.onPointerEnter)
        if ((event.pointerType === 'mouse' || !event.pointerType) && !disabled()) {
          context.resetPress()
          context.scheduleOpen()
        }
      }}
      onPointerLeave={(event: PointerEvent) => {
        callHandler(event, rest.onPointerLeave)
        if (event.pointerType === 'mouse' || !event.pointerType) {
          context.scheduleClose()
        }
      }}
    />
  )
}
