import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { PreviewCard } from 'brace-ui/preview-card'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import { callHandler } from '../../shared/utils'

import { useHoverCardContext } from './hover-card-context'
import { hoverCardRecipe } from './hover-card.recipe'
import type { HoverCardT } from './hover-card.types'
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

  return (
    <PreviewCard.Trigger<string>
      payload={local.value}
      delay={context.options.openDelay ?? 600}
      closeDelay={context.options.closeDelay ?? 300}
      disabled={disabled()}
      render={(uiProps) => {
        const uiRest = omit(
          uiProps,
          'onPointerEnter',
          'onPointerDown',
          'onMouseEnter',
          'onMouseMove',
          'onMouseLeave',
          'ref',
          'data-popup-open',
        )
        const uiRefs = Array.isArray(uiProps.ref) ? uiProps.ref : uiProps.ref ? [uiProps.ref] : []
        // brace-ui gates touch pointers, :focus-visible, window blur and disabled itself. Only the
        // pen gate and the pointer-to-mouse bridge for synthetic pointer-only events stay here.
        let lastPointerType: string | undefined
        return (
          <Root
            data-slot="hover-card-trigger"
            {...uiRest}
            {...triggerSlot}
            {...rest}
            ref={[...uiRefs, local.ref]}
            onPointerEnter={(event: PointerEvent) => {
              callHandler(event, rest.onPointerEnter)
              lastPointerType = event.pointerType
              callHandler(event, uiProps.onPointerEnter)
              if ((event.pointerType === 'mouse' || !event.pointerType) && !disabled()) {
                callHandler(event, uiProps.onMouseEnter)
              }
            }}
            onPointerLeave={(event: PointerEvent) => {
              callHandler(event, rest.onPointerLeave)
              if (event.pointerType === 'mouse' || !event.pointerType) {
                callHandler(event, uiProps.onMouseLeave)
              }
            }}
            onPointerDown={(event: PointerEvent) => {
              callHandler(event, rest.onPointerDown)
              lastPointerType = event.pointerType
              callHandler(event, uiProps.onPointerDown)
            }}
            onMouseEnter={(event: MouseEvent) => {
              callHandler(event, rest.onMouseEnter)
              if (lastPointerType !== 'touch' && lastPointerType !== 'pen') {
                callHandler(event, uiProps.onMouseEnter)
              }
            }}
            onMouseMove={(event: MouseEvent) => {
              callHandler(event, rest.onMouseMove)
              callHandler(event, uiProps.onMouseMove)
            }}
            onMouseLeave={(event: MouseEvent) => {
              callHandler(event, rest.onMouseLeave)
              lastPointerType = undefined
              callHandler(event, uiProps.onMouseLeave)
            }}
          />
        )
      }}
    />
  )
}
