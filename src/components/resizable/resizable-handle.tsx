import type { JSX } from '@solidjs/web'
import { Resizable as UiResizable } from '@subf/ui/resizable'
import type { Ref } from 'solid-js'
import { Show, createMemo, createSignal, onCleanup, omit, untrack } from 'solid-js'

import { CONTENT_STYLE_OMIT_KEYS, FOCUS_EVENT_OMIT_KEYS } from '../../shared/omit-keys'
import { renderWithProps } from '../../shared/render-with-props'
import { callHandler, resolvePropsChildren } from '../../shared/utils'
import { useRecipe } from '../../theme/use-recipe'
import { resolveDirection } from '../shared/overlay/direction'
import { createSplitterHandle } from '../shared/splitter'

import { fixToPrecision } from './hook'
import { useResizableContext } from './resizable-context'
import type {
  ResizableHandleRegistration,
  ResizableItem,
  ResizablePanelRegistration,
} from './resizable-context'
import { resizableRecipe } from './resizable.recipe'
import type { ResizableT } from './resizable.types'
function callHandleEvent<E extends Event>(
  event: E,
  handler: unknown,
  internal: (event: E) => void,
): void {
  const result = callHandler(event, handler)
  if (!result.defaultPrevented) {
    internal(event)
  }
}

/**
 * Draggable divider between two `Resizable.Panel` siblings inside `Resizable`. It supports pointer
 * dragging, arrow-key resizing, and `Enter` to toggle a collapsible neighbor, and renders a
 * focusable `div` with `role="separator"` and a decorative grip. Its children can be a render
 * function that receives the handle state (such as `collapsed` and `dragging`).
 *
 * @example
 * ```tsx
 * import { Resizable } from 'moraine'

 *
 * <Resizable defaultValue={{ nav: 25, main: 75 }}>
 *   <Resizable.Panel id="nav" collapsible min={15}>
 *     Navigation
 *   </Resizable.Panel>
 *   <Resizable.Handle />
 *   <Resizable.Panel id="main">Main</Resizable.Panel>
 * </Resizable>
 * ```
 */
export function ResizableHandle(props: ResizableT.HandleProps): JSX.Element {
  const ctx = useResizableContext()
  const rest = omit(
    props,
    ...CONTENT_STYLE_OMIT_KEYS,
    ...FOCUS_EVENT_OMIT_KEYS,
    'intersection',
    'ref',
    'onMouseEnter',
    'onMouseLeave',
    'onKeyDown',
    'onPointerDown',
  )

  const [element, setElement] = createSignal<HTMLElement>()
  const content = resolvePropsChildren(props as { children?: JSX.Element })

  const registration: ResizableHandleRegistration = { element }
  const item: ResizableItem = { kind: 'handle', seq: 0, handle: registration }
  onCleanup(ctx.registerItem(item))

  const neighbors = createMemo<{
    preceding: ResizablePanelRegistration | undefined
    following: ResizablePanelRegistration | undefined
    precedingIndex: number
  }>(() => {
    const list = ctx.orderedItems()
    const index = list.indexOf(item)
    let preceding: ResizablePanelRegistration | undefined
    let following: ResizablePanelRegistration | undefined

    if (index >= 0) {
      for (let i = index - 1; i >= 0; i -= 1) {
        const entry = list[i]
        if (entry?.kind === 'panel') {
          preceding = entry.panel
          break
        }
      }
      for (let i = index + 1; i < list.length; i += 1) {
        const entry = list[i]
        if (entry?.kind === 'panel') {
          following = entry.panel
          break
        }
      }
    }

    return {
      preceding,
      following,
      precedingIndex: preceding ? ctx.panelIndex(preceding) : -1,
    }
  })

  const preceding = () => neighbors().preceding
  const following = () => neighbors().following
  const precedingIndex = () => neighbors().precedingIndex

  const handleDisabled = createMemo(() => {
    if (ctx.disabled()) {
      return true
    }
    const before = preceding()
    const after = following()
    if (!before || !after) {
      // Before settle a missing neighbor may simply not be registered yet.
      return ctx.settled()
    }
    return !before.resizable() || !after.resizable()
  })

  const bindings = createSplitterHandle({
    orientation: ctx.orientation,
    disabled: handleDisabled,
    intersection: () => props.intersection,
    onDrag: (deltaPx, altKey) => {
      const rtl = ctx.orientation() === 'horizontal' && resolveDirection(element()) === 'rtl'
      ctx.dragHandle(precedingIndex(), rtl ? -deltaPx : deltaPx, altKey)
    },
    onDragEnd: ctx.endHandleDrag,
    onKeyDown: (event) => ctx.handleKeyDown(precedingIndex(), event),
  })

  /** Collapse target for Enter toggles and `canCollapse`: preceding collapsible first. */
  const collapseTarget = createMemo(() => {
    const before = preceding()
    if (before?.collapsible()) {
      return before
    }
    const after = following()
    return after?.collapsible() ? after : undefined
  })

  const aria = createMemo(() => {
    const panel = preceding()
    if (!panel) {
      return {
        controls: undefined as string | undefined,
        valueNow: undefined as number | undefined,
        valueMin: undefined as number | undefined,
        valueMax: undefined as number | undefined,
      }
    }

    return {
      controls: panel.id(),
      valueNow: fixToPrecision(ctx.panelSize(panel) ?? 0),
      valueMin: fixToPrecision(panel.collapsible() ? panel.collapsedSize() : panel.min()),
      valueMax: fixToPrecision(panel.max()),
    }
  })

  const handleRenderProps: ResizableT.HandleRenderProps = {
    get orientation() {
      return ctx.orientation()
    },
    get disabled() {
      return handleDisabled()
    },
    get active() {
      return bindings.active()
    },
    get dragging() {
      return bindings.dragging()
    },
    get canCollapse() {
      return collapseTarget() !== undefined
    },
    get collapsed() {
      const target = collapseTarget()
      return target !== undefined && ctx.panelCollapsed(target)
    },
  }

  const {
    slots: { handle: handleSlot, grip: gripSlot },
    slotWith,
  } = useRecipe(resizableRecipe, props, {
    slot: 'handle',
    context: () => ({ variants: { orientation: ctx.orientation() }, ...ctx.slotOverrides }),
    data: {
      handle: {
        active: bindings.active,
        cross: bindings.crossHovered,
        dragging: bindings.dragging,
      },
    },
  })

  const startIntersectionSlot = slotWith('intersection', {
    data: {
      splitterStartTarget: true,
      splitterEndTarget: undefined,
    },
  })
  const endIntersectionSlot = slotWith('intersection', {
    data: {
      splitterStartTarget: undefined,
      splitterEndTarget: true,
    },
  })

  return (
    <UiResizable.Handle
      intersection={props.intersection}
      disabled={handleDisabled()}
      render={(uiHandleProps) => {
        const uiHandleRest = omit(
          uiHandleProps,
          'children',
          'class',
          'style',
          'ref',
          'role',
          'tabindex',
          'aria-orientation',
          'aria-controls',
          'aria-valuenow',
          'aria-valuemin',
          'aria-valuemax',
          'aria-disabled',
          'data-orientation',
          'data-disabled',
          'data-active',
          'data-dragging',
          'data-cross-hovered',
          'data-can-collapse',
          'data-collapsed',
          'onMouseEnter',
          'onMouseLeave',
          'onFocus',
          'onBlur',
          'onKeyDown',
          'onPointerDown',
        )
        return (
          <div
            data-slot="resizable-handle"
            {...handleSlot}
            {...uiHandleRest}
            {...rest}
            role="separator"
            aria-orientation={ctx.orientation() === 'horizontal' ? 'vertical' : 'horizontal'}
            aria-controls={aria().controls}
            aria-valuenow={aria().valueNow}
            aria-valuemin={aria().valueMin}
            aria-valuemax={aria().valueMax}
            aria-disabled={handleDisabled() ? 'true' : undefined}
            tabindex={handleDisabled() ? -1 : 0}
            ref={[
              uiHandleProps.ref as Ref<HTMLDivElement>,
              setElement,
              bindings.setElement,
              (node) => {
                const ref = untrack(() => Reflect.get(props, 'ref'))
                if (typeof ref === 'function') {
                  ref(node)
                }
              },
            ]}
            onMouseEnter={(event) =>
              callHandleEvent(event, props.onMouseEnter, bindings.onMouseEnter)
            }
            onMouseLeave={(event) =>
              callHandleEvent(event, props.onMouseLeave, bindings.onMouseLeave)
            }
            onFocus={(event) => callHandleEvent(event, props.onFocus, bindings.onFocus)}
            onBlur={(event) => callHandleEvent(event, props.onBlur, bindings.onBlur)}
            onKeyDown={(event) => callHandleEvent(event, props.onKeyDown, bindings.onKeyDown)}
            onPointerDown={(event) =>
              callHandleEvent(event, props.onPointerDown, bindings.onPointerDown)
            }
          >
            <Show when={bindings.startIntersectionVisible()}>
              <div
                data-slot="resizable-intersection"
                {...startIntersectionSlot}
                onMouseEnter={() => bindings.onIntersectionMouseEnter('start')}
                onMouseLeave={bindings.onIntersectionMouseLeave}
              />
            </Show>
            <Show when={content() !== false}>
              <div data-slot="resizable-grip" aria-hidden="true" {...gripSlot}>
                <Show when={content() !== undefined}>
                  {renderWithProps(content(), handleRenderProps)}
                </Show>
              </div>
            </Show>
            <Show when={bindings.endIntersectionVisible()}>
              <div
                data-slot="resizable-intersection"
                {...endIntersectionSlot}
                onMouseEnter={() => bindings.onIntersectionMouseEnter('end')}
                onMouseLeave={bindings.onIntersectionMouseLeave}
              />
            </Show>
          </div>
        )
      }}
    />
  )
}
