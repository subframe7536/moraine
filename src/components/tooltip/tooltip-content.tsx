import type { JSX } from '@solidjs/web'
import { Tooltip as UITooltip } from '@subf/ui/tooltip'
import { Show, createEffect, createSignal, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { CONTENT_STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { callHandler } from '../../shared/utils'
import { KbdGroup } from '../kbd-group'

import { useTooltipContext } from './tooltip-context'
import {
  TOOLTIP_INSTANT_POSITIONER_CLASS,
  TOOLTIP_POSITIONER_CLASS,
  tooltipRecipe,
} from './tooltip.recipe'
import type { TooltipT } from './tooltip.types'

function syncPopperCssVars(node: HTMLElement): void {
  const availH = node.style.getPropertyValue('--available-height')
  if (availH) {
    node.style.setProperty('--mo-popper-content-available-height', availH)
  }
  const availW = node.style.getPropertyValue('--available-width')
  if (availW) {
    node.style.setProperty('--mo-popper-content-available-width', availW)
  }
  const origin = node.style.getPropertyValue('--transform-origin')
  if (origin) {
    node.style.setProperty('--mo-popper-content-transform-origin', origin)
  }
}

/**
 * Floating panel of the surrounding `Tooltip`; renders a `div` with `role="tooltip"` in a
 * portaled positioner. Place it inside `Tooltip`, next to `Tooltip.Trigger`. String children
 * are rendered as text, other children render as given. `kbds` only displays shortcut keycaps
 * and does not register the shortcut; their style follows `kbdVariant` on the `Tooltip` root.
 *
 * @example
 * ```tsx
 * import { Button, Tooltip } from 'moraine'
 *
 * <Tooltip kbdVariant="outline">
 *   <Tooltip.Trigger as={Button}>Save</Tooltip.Trigger>
 *   <Tooltip.Content kbds={['command', 's']}>Save changes</Tooltip.Content>
 * </Tooltip>
 * ```
 */
export function TooltipContent(props: TooltipT.ContentProps): JSX.Element {
  const rest = omit(props, ...CONTENT_STYLE_OMIT_KEYS, 'kbds', 'ref', 'children')
  const behavior = useTooltipContext()

  const [positionerElement, setPositionerElement] = createSignal<HTMLDivElement>()
  const [popupElement, setPopupElement] = createSignal<HTMLDivElement>()

  createEffect(popupElement, (node) => {
    behavior.setContentElement(node)
    if (!node) {
      return
    }
    return behavior.presence.registerElement(node)
  })

  createEffect(positionerElement, (node) => {
    if (!node) {
      return
    }
    syncPopperCssVars(node)
    const Observer = node.ownerDocument.defaultView?.MutationObserver ?? globalThis.MutationObserver
    if (!Observer) {
      return
    }
    const observer = new Observer(() => {
      syncPopperCssVars(node)
    })
    observer.observe(node, { attributes: true, attributeFilter: ['style'] })
    return () => {
      observer.disconnect()
    }
  })

  const {
    slots: { text: textSlot, kbds: kbdsSlot },
    slotWith,
    variants,
  } = useRecipe(tooltipRecipe, props, {
    slot: 'content',
    context: () => ({ variants: { variant: behavior.options.variant }, ...behavior.slotOverrides }),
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
  const container = () =>
    behavior.options.mount ?? behavior.ownerDocument()?.body ?? globalThis.document?.body

  return (
    <Show when={container()} keyed>
      {(mountEl) => (
        <UITooltip.Portal container={mountEl} keepMounted={keepMounted()}>
          <UITooltip.Positioner
            anchor={behavior.triggerElement}
            side={behavior.options.placement ?? 'top'}
            align={behavior.options.align ?? 'center'}
            sideOffset={behavior.options.gutter ?? 4}
            alignOffset={behavior.options.shift ?? 0}
            collisionPadding={behavior.options.overflowPadding ?? 4}
            collisionAvoidance={collisionAvoidance()}
            hidden={isHidden()}
            class={
              behavior.instantMotion() ? TOOLTIP_INSTANT_POSITIONER_CLASS : TOOLTIP_POSITIONER_CLASS
            }
            ref={setPositionerElement}
          >
            <UITooltip.Popup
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
                  'onMouseEnter',
                  'onMouseLeave',
                )
                const uiRefs = Array.isArray(uiProps.ref)
                  ? uiProps.ref
                  : uiProps.ref
                    ? [uiProps.ref]
                    : []
                const kbds = () => props.kbds
                return (
                  <div
                    data-slot="tooltip-content"
                    role="tooltip"
                    id={behavior.contentId()}
                    {...uiRest}
                    {...contentSlot}
                    {...rest}
                    ref={[...uiRefs, setPopupElement, props.ref]}
                    onPointerEnter={(event: PointerEvent) => {
                      callHandler(event, rest.onPointerEnter)
                      if (event.pointerType === 'mouse' || !event.pointerType) {
                        behavior.keepOpen()
                      }
                    }}
                    onPointerLeave={(event: PointerEvent) => {
                      const { defaultPrevented } = callHandler(event, rest.onPointerLeave)
                      if (
                        !defaultPrevented &&
                        (event.pointerType === 'mouse' || !event.pointerType)
                      ) {
                        behavior.scheduleClose()
                      }
                    }}
                  >
                    <Show when={typeof props.children === 'string'} fallback={props.children}>
                      <span data-slot="tooltip-text" {...textSlot}>
                        {props.children}
                      </span>
                    </Show>
                    <Show when={kbds()?.length ? kbds() : undefined}>
                      {(keys) => (
                        <KbdGroup
                          data-slot="tooltip-kbds"
                          variant={
                            behavior.options.kbdVariant ??
                            (variants.variant === 'invert' ? 'invert' : undefined)
                          }
                          size="sm"
                          items={keys()}
                          {...kbdsSlot}
                        />
                      )}
                    </Show>
                  </div>
                )
              }}
            />
          </UITooltip.Positioner>
        </UITooltip.Portal>
      )}
    </Show>
  )
}
