import type { JSX } from '@solidjs/web'
import { PreviewCard } from '@subf/ui/preview-card'
import { createEffect, createSignal, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { CONTENT_STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { renderWithProps } from '../../shared/render-with-props'
import { callHandler } from '../../shared/utils'

import { useHoverCardContext } from './hover-card-context'
import { hoverCardRecipe } from './hover-card.recipe'
import type { HoverCardT } from './hover-card.types'
/**
 * Floating `div` shown next to the trigger while a `HoverCard` is open; place it inside
 * `HoverCard`. It stays open while the pointer moves from the trigger into it. Children may be a
 * function that receives `{ value }`, the accessor for the `value` of the `HoverCard.Trigger` that
 * anchored the card, so several triggers can share one card.
 *
 * @example
 * ```tsx
 * import { HoverCard } from 'moraine'
 *
 * <HoverCard>
 *   <HoverCard.Trigger href="/u/alex" value="alex">
 *     @alex
 *   </HoverCard.Trigger>
 *   <HoverCard.Trigger href="/u/sam" value="sam">
 *     @sam
 *   </HoverCard.Trigger>
 *   <HoverCard.Content>{({ value }) => <p>Profile of {value()}</p>}</HoverCard.Content>
 * </HoverCard>
 * ```
 */
export function HoverCardContent(props: HoverCardT.ContentProps): JSX.Element {
  const rest = omit(props, ...CONTENT_STYLE_OMIT_KEYS, 'ref', 'children')
  const behavior = useHoverCardContext()
  if (!behavior) {
    throw new Error('HoverCard.Content must be used within HoverCard')
  }

  const [popupElement, setPopupElement] = createSignal<HTMLDivElement>()
  createEffect(popupElement, (node) => {
    if (!node) {
      return
    }
    return behavior.presence.registerElement(node)
  })

  const { slotWith } = useRecipe(hoverCardRecipe, props, {
    slot: 'content',
    context: () => behavior.slotOverrides,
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

  let posMouseEnter: unknown
  let posMouseLeave: unknown

  return (
    <PreviewCard.Portal container={behavior.options.mount} keepMounted={keepMounted()}>
      <PreviewCard.Positioner
        side={behavior.options.placement ?? 'bottom'}
        align={behavior.options.align ?? 'center'}
        sideOffset={behavior.options.gutter ?? 4}
        alignOffset={behavior.options.shift ?? 0}
        collisionPadding={behavior.options.overflowPadding ?? 4}
        collisionAvoidance={collisionAvoidance()}
        hidden={isHidden()}
        render={(posProps) => {
          const posRest = omit(posProps, 'onMouseEnter', 'onMouseLeave', 'ref')
          const posRefs = Array.isArray(posProps.ref)
            ? posProps.ref
            : posProps.ref
              ? [posProps.ref]
              : []
          posMouseEnter = posProps.onMouseEnter
          posMouseLeave = posProps.onMouseLeave
          return (
            <div
              {...posRest}
              ref={posRefs}
              onMouseEnter={posProps.onMouseEnter}
              onMouseLeave={posProps.onMouseLeave}
              onPointerEnter={(event: PointerEvent) => {
                if (event.pointerType === 'mouse' || !event.pointerType) {
                  callHandler(event, posProps.onMouseEnter)
                }
              }}
              onPointerLeave={(event: PointerEvent) => {
                if (event.pointerType === 'mouse' || !event.pointerType) {
                  callHandler(event, posProps.onMouseLeave)
                }
              }}
            />
          )
        }}
      >
        <PreviewCard.Popup
          hidden={isHidden()}
          render={(uiProps, state) => {
            const contentSlot = slotWith('content', {
              data: {
                expanded: behavior.open,
                closed: () => !behavior.open(),
                side: () => state.side,
                align: () => state.align,
                instantMotion: behavior.instantMotion,
              },
            })
            const uiRest = omit(
              uiProps,
              'ref',
              'data-open',
              'data-closed',
              'data-side',
              'data-align',
              'data-instant',
              'data-starting-style',
              'data-ending-style',
            )
            const uiRefs = Array.isArray(uiProps.ref)
              ? uiProps.ref
              : uiProps.ref
                ? [uiProps.ref]
                : []
            return (
              <div
                data-slot="hover-card-content"
                {...uiRest}
                {...contentSlot}
                {...rest}
                ref={[...uiRefs, setPopupElement, props.ref]}
                onPointerEnter={(event: PointerEvent) => {
                  callHandler(event, rest.onPointerEnter)
                  if (event.pointerType === 'mouse' || !event.pointerType) {
                    callHandler(event, posMouseEnter)
                  }
                }}
                onPointerLeave={(event: PointerEvent) => {
                  callHandler(event, rest.onPointerLeave)
                  if (event.pointerType === 'mouse' || !event.pointerType) {
                    callHandler(event, posMouseLeave)
                  }
                }}
              >
                {renderWithProps(props.children, { value: behavior.activeValue })}
              </div>
            )
          }}
        />
      </PreviewCard.Positioner>
    </PreviewCard.Portal>
  )
}
