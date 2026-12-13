import type { JSX } from '@solidjs/web'
import { Resizable as UiResizable } from '@subf/ui/resizable'
import type { Ref } from 'solid-js'
import { createSignal, onCleanup, omit, untrack } from 'solid-js'

import { CONTENT_STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { callHandler, clamp, createId } from '../../shared/utils'
import { useRecipe } from '../../theme/use-recipe'

import { fixToPrecision } from './hook'
import {
  ResizablePanelProvider,
  useResizableContext,
  useResizablePanelContext,
} from './resizable-context'
import type { ResizableItem, ResizablePanelRegistration } from './resizable-context'
import { resizableRecipe } from './resizable.recipe'
import type { ResizableT } from './resizable.types'
/**
 * Imperative panel API. Only valid inside `Resizable.Panel` content; throws
 * when called outside a panel.
 */
export function useResizablePanel(): ResizableT.PanelContext {
  return useResizablePanelContext()
}

/**
 * Content pane of a `Resizable` group whose size is a percentage of the group. It must be placed
 * inside `Resizable`, with a `Resizable.Handle` between adjacent panels. `id` keys the panel in
 * the group's layout record; `min`, `max`, and `collapsible` constrain how handles can resize it.
 * Renders a `div`.
 *
 * @example
 * ```tsx
 * import { Resizable } from 'moraine'

 *
 * <Resizable defaultValue={{ inspector: 32, viewport: 68 }}>
 *   <Resizable.Panel id="inspector" min={25} max={45}>
 *     Inspector
 *   </Resizable.Panel>
 *   <Resizable.Handle />
 *   <Resizable.Panel id="viewport" min={35}>
 *     Viewport
 *   </Resizable.Panel>
 * </Resizable>
 * ```
 */
export function ResizablePanel(props: ResizableT.PanelProps): JSX.Element {
  const ctx = useResizableContext()
  const rest = omit(
    props,
    ...CONTENT_STYLE_OMIT_KEYS,
    'id',
    'min',
    'max',
    'resizable',
    'collapsible',
    'collapsedSize',
    'onCollapse',
    'onExpand',
    'ref',
    'onTransitionEnd',
    'onTransitionCancel',
  )

  const [element, setElement] = createSignal<HTMLElement>()
  const panelId = createId(() => props.id, 'resizable-panel')
  const min = () => clamp(props.min ?? 0, 0, 100)
  const max = () => Math.max(min(), clamp(props.max ?? 100, 0, 100))
  const collapsedSize = () => clamp(props.collapsedSize ?? 0, 0, min())

  const registration: ResizablePanelRegistration = {
    id: panelId,
    element,
    min,
    max,
    resizable: () => props.resizable !== false,
    collapsible: () => props.collapsible === true,
    collapsedSize,
    onCollapse: () => untrack(() => props.onCollapse)?.(),
    onExpand: () => untrack(() => props.onExpand)?.(),
  }
  const item: ResizableItem = { kind: 'panel', seq: 0, panel: registration }
  onCleanup(ctx.registerItem(item))

  const size = () => ctx.panelSize(registration)
  const collapsed = () => ctx.panelCollapsed(registration)
  const expanded = () => registration.collapsible() && !collapsed()

  const flexStyle = (): JSX.CSSProperties => {
    if (!ctx.settled()) {
      const basis = ctx.panelPreSettleBasis(registration)
      return basis === undefined
        ? { 'flex-grow': 1, 'flex-shrink': 1, 'flex-basis': '0%' }
        : { 'flex-grow': 0, 'flex-shrink': 1, 'flex-basis': `${basis}%` }
    }

    return {
      'flex-grow': 0,
      'flex-shrink': 1,
      'flex-basis': `${fixToPrecision(size() ?? 0)}%`,
    }
  }

  const {
    slots: { panel: panelSlot },
  } = useRecipe(resizableRecipe, props, {
    slot: 'panel',
    context: () => ({ variants: { orientation: ctx.orientation() }, ...ctx.slotOverrides }),
    enforced: { panel: () => ({ style: flexStyle() }) },
    data: {
      panel: {
        collapsed,
        expanded,
        resizing: ctx.resizing,
        transitioning: () => ctx.panelTransitioning(registration),
      },
    },
  })

  const panelContext: ResizableT.PanelContext = {
    get id() {
      return panelId()
    },
    size: () => size() ?? 0,
    collapsed,
    collapse: () => ctx.collapsePanel(panelId()),
    expand: () => ctx.expandPanel(panelId()),
    resize: (nextSize) => ctx.resizePanel(panelId(), nextSize),
  }

  return (
    <UiResizable.Panel
      id={panelId()}
      min={min()}
      max={max()}
      resizable={props.resizable !== false}
      collapsible={props.collapsible === true}
      collapsedSize={collapsedSize()}
      render={(uiPanelProps) => {
        const uiPanelRest = omit(
          uiPanelProps,
          'children',
          'class',
          'style',
          'ref',
          'id',
          'data-orientation',
          'data-collapsed',
          'data-expanded',
          'data-resizing',
          'data-transitioning',
          'onTransitionEnd',
          'onTransitionCancel',
        )
        return (
          <div
            data-slot="resizable-panel"
            {...panelSlot}
            {...uiPanelRest}
            {...rest}
            ref={[
              uiPanelProps.ref as Ref<HTMLDivElement>,
              setElement,
              (node) => {
                const ref = untrack(() => props.ref)
                if (typeof ref === 'function') {
                  ref(node)
                }
              },
            ]}
            id={panelId()}
            onTransitionEnd={(event) => {
              const result = callHandler(event, props.onTransitionEnd)
              if (
                !result.defaultPrevented &&
                event.propertyName === 'flex-basis' &&
                event.target === event.currentTarget
              ) {
                ctx.clearPanelTransition(panelId())
              }
            }}
            onTransitionCancel={(event) => {
              const result = callHandler(event, props.onTransitionCancel)
              if (!result.defaultPrevented && event.target === event.currentTarget) {
                ctx.clearPanelTransition(panelId())
              }
            }}
          >
            <ResizablePanelProvider value={panelContext}>{props.children}</ResizablePanelProvider>
          </div>
        )
      }}
    />
  )
}
