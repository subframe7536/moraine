import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { PreviewCard } from 'brace-ui/preview-card'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'

import { useHoverCardContext } from './hover-card-context'
import { hoverCardRecipe } from './hover-card.recipe'
import type { HoverCardT } from './hover-card.types'
const TRIGGER_HANDLER_KEYS = [
  'onPointerEnter',
  'onPointerDown',
  'onMouseEnter',
  'onMouseMove',
  'onMouseLeave',
  'onFocus',
  'onBlur',
] as const

/**
 * Element that opens its `HoverCard` on pointer hover or keyboard focus and anchors the card to
 * itself; place it inside `HoverCard`. It renders an `a` by default, so give it an `href` and
 * compose it in prose; use `as` to render another element. Set `value` to tell `HoverCard.Content`
 * which trigger anchored the card when several triggers share one card.
 *
 * @example
 * ```tsx
 * import { HoverCard } from 'moraine'
 *
 * <HoverCard>
 *   <HoverCard.Trigger href="/u/alex.morgan" value="alex">
 *     @alex.morgan
 *   </HoverCard.Trigger>
 *   <HoverCard.Content>Author profile preview</HoverCard.Content>
 * </HoverCard>
 * ```
 */
export function HoverCardTrigger<T extends ValidComponent = 'a'>(
  props: HoverCardT.TriggerProps<T>,
): JSX.Element {
  const context = useHoverCardContext()
  if (!context) {
    throw new Error('HoverCard.Trigger must be used within HoverCard')
  }
  const local = props as HoverCardT.TriggerProps
  const rest = omit(local, ...STYLE_OMIT_KEYS, 'as', 'value', 'disabled', 'ref')
  const disabled = () => Boolean(local.disabled) || context.disabled()
  const {
    slots: { trigger: triggerSlot },
  } = useRecipe(hoverCardRecipe, local, {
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

  const Root = dynamic<ValidComponent>(() => local.as ?? 'a')
  const domRest = omit(rest, ...TRIGGER_HANDLER_KEYS)

  // brace-ui's trigger owns hover, focus, touch and delay handling. User handlers go through it so
  // brace-ui composes them with its own.
  return (
    <PreviewCard.Trigger<string>
      payload={local.value}
      delay={context.options.openDelay ?? 600}
      closeDelay={context.options.closeDelay ?? 300}
      disabled={disabled()}
      onPointerEnter={rest.onPointerEnter}
      onPointerDown={rest.onPointerDown}
      onMouseEnter={rest.onMouseEnter}
      onMouseMove={rest.onMouseMove}
      onMouseLeave={rest.onMouseLeave}
      onFocus={rest.onFocus}
      onBlur={rest.onBlur}
      render={(uiProps) => {
        const uiRest = omit(uiProps, 'ref', 'data-popup-open')
        const uiRefs = Array.isArray(uiProps.ref) ? uiProps.ref : uiProps.ref ? [uiProps.ref] : []
        return (
          <Root
            data-slot="hover-card-trigger"
            {...uiRest}
            {...triggerSlot}
            {...domRest}
            ref={[...uiRefs, local.ref]}
          />
        )
      }}
    />
  )
}
