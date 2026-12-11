import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { PreviewCard } from '@subf/ui/preview-card'
import { createEffect, createSignal, omit } from 'solid-js'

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

  const [triggerEl, setTriggerEl] = createSignal<HTMLElement>()
  let isTriggerFocused = false
  let ignoreNextWindowFocus = false
  let uiBlurHandler: unknown

  createEffect(triggerEl, (node) => {
    const win = node?.ownerDocument.defaultView
    if (!node || !win) {
      return
    }
    const handleWindowBlur = (event: FocusEvent) => {
      if (isTriggerFocused || node.ownerDocument.activeElement === node) {
        ignoreNextWindowFocus = true
        callHandler(event, uiBlurHandler)
      }
    }
    win.addEventListener('blur', handleWindowBlur)
    return () => {
      win.removeEventListener('blur', handleWindowBlur)
    }
  })

  return (
    <PreviewCard.Trigger<string>
      payload={local.value}
      delay={context.options.openDelay ?? 600}
      closeDelay={context.options.closeDelay ?? 300}
      render={(uiProps) => {
        const uiRest = omit(
          uiProps,
          'onPointerEnter',
          'onPointerDown',
          'onMouseEnter',
          'onMouseMove',
          'onMouseLeave',
          'onFocus',
          'onBlur',
          'ref',
          'data-popup-open',
        )
        uiBlurHandler = uiProps.onBlur
        const uiRefs = Array.isArray(uiProps.ref) ? uiProps.ref : uiProps.ref ? [uiProps.ref] : []
        let lastPointerType: string | undefined
        return (
          <Root
            data-slot="hover-card-trigger"
            {...uiRest}
            {...triggerSlot}
            {...rest}
            ref={[...uiRefs, setTriggerEl, local.ref]}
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
              if (!disabled() && lastPointerType !== 'touch' && lastPointerType !== 'pen') {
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
            onFocus={(event: FocusEvent) => {
              isTriggerFocused = true
              callHandler(event, rest.onFocus)
              if (ignoreNextWindowFocus) {
                ignoreNextWindowFocus = false
                return
              }
              const trigger = event.currentTarget as HTMLElement | null
              let focusVisible = true
              if (trigger) {
                try {
                  focusVisible = trigger.matches(':focus-visible')
                } catch {
                  // Engines without :focus-visible support still open on keyboard focus.
                }
              }
              if (focusVisible && !disabled()) {
                callHandler(event, uiProps.onFocus)
              }
            }}
            onBlur={(event: FocusEvent) => {
              isTriggerFocused = false
              ignoreNextWindowFocus = false
              callHandler(event, rest.onBlur)
              callHandler(event, uiProps.onBlur)
            }}
          />
        )
      }}
    />
  )
}
