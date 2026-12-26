import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Tooltip as UITooltip } from 'brace-ui/tooltip'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'

import { useTooltipContext } from './tooltip-context'
import { tooltipRecipe } from './tooltip.recipe'
import type { TooltipT } from './tooltip.types'

const TRIGGER_HANDLER_KEYS = [
  'aria-describedby',
  'onPointerEnter',
  'onPointerDown',
  'onMouseOver',
  'onMouseEnter',
  'onMouseMove',
  'onMouseLeave',
  'onClick',
  'onFocus',
  'onBlur',
] as const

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

  // brace-ui's trigger owns hover, focus, press dismissal, delays and aria-describedby. User
  // handlers go through it so brace-ui composes them with its own.
  const domRest = omit(rest, ...TRIGGER_HANDLER_KEYS)

  return (
    <UITooltip.Trigger
      disabled={disabled()}
      delay={context.options.openDelay}
      closeDelay={context.options.closeDelay}
      aria-describedby={rest['aria-describedby']}
      onPointerEnter={rest.onPointerEnter}
      onPointerDown={rest.onPointerDown}
      onMouseOver={rest.onMouseOver}
      onMouseEnter={rest.onMouseEnter}
      onMouseMove={rest.onMouseMove}
      onMouseLeave={rest.onMouseLeave}
      onClick={rest.onClick}
      onFocus={rest.onFocus}
      onBlur={rest.onBlur}
      render={(uiProps) => {
        const uiRefs = Array.isArray(uiProps.ref) ? uiProps.ref : uiProps.ref ? [uiProps.ref] : []
        const uiRest = omit(uiProps, 'ref', 'type')
        return (
          <Root
            data-slot="tooltip-trigger"
            {...uiRest}
            {...triggerSlot}
            {...domRest}
            type={isNativeButton() ? ((rest.type as string | undefined) ?? 'button') : rest.type}
            ref={[
              ...uiRefs,
              (el: HTMLElement) => {
                context.setTriggerElement(el)
              },
              local.ref,
            ]}
          />
        )
      }}
    />
  )
}
