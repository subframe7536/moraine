import type { JSX } from '@solidjs/web'
import { Resizable as UiResizable } from 'brace-ui/resizable'
import { Show, children, createEffect, createMemo, omit } from 'solid-js'

import { useCn } from '../../provider/cn-context'
import { mergeUiSlotProps } from '../../shared/merge-ui-slot-props'
import { renderWithProps } from '../../shared/render-with-props'

import { useResizableStyleContext } from './resizable-context'
import type { ResizableT } from './resizable.types'

const INTERSECTION_STYLE_KEYS = new WeakMap<HTMLElement, ReadonlyArray<string>>()

function isIntersectionTarget(node: unknown): node is HTMLElement {
  return (
    node instanceof HTMLElement &&
    (node.hasAttribute('data-resizable-start-target') ||
      node.hasAttribute('data-resizable-end-target'))
  )
}

function applyIntersectionSlot(
  node: HTMLElement,
  className: string | undefined,
  style: JSX.CSSProperties,
): void {
  node.setAttribute('data-slot', 'resizable-intersection')
  node.className = className ?? ''
  const keys = Object.keys(style)
  for (const key of INTERSECTION_STYLE_KEYS.get(node) ?? []) {
    if (!keys.includes(key)) {
      node.style.removeProperty(key)
    }
  }
  for (const key of keys) {
    const value = (style as Record<string, string | number | undefined | null>)[key]
    if (value === undefined || value === null) {
      node.style.removeProperty(key)
    } else {
      node.style.setProperty(key, typeof value === 'number' ? `${value}` : value)
    }
  }
  INTERSECTION_STYLE_KEYS.set(node, keys)
}

export function ResizableHandle(props: ResizableT.HandleProps): JSX.Element {
  const rest = omit(props, 'children', 'class', 'style', 'intersection')
  const cn = useCn()
  const { slotWith } = useResizableStyleContext()
  const handleSlot = slotWith('handle', {
    own: () => ({ class: props.class, style: props.style }),
  })
  const gripSlot = slotWith('grip')
  const intersectionSlot = slotWith('intersection')

  return (
    <UiResizable.Handle
      intersection={props.intersection}
      render={(handleProps, uiState) => {
        // brace renders the intersection targets as bare `<div>`s inside the handle, so the
        // `intersection` slot is applied to them once they mount.
        const handleChildren = children(() => handleProps.children)
        createEffect(
          () => ({
            nodes: handleChildren.toArray(),
            class: intersectionSlot.class,
            style: intersectionSlot.style,
          }),
          ({ nodes, class: className, style }) => {
            for (const node of nodes) {
              if (isIntersectionTarget(node)) {
                applyIntersectionSlot(node, className, style)
              }
            }
          },
        )
        const resolvedChildren = createMemo(() => {
          const children = props.children
          if (typeof children === 'function' && children.length > 0) {
            return (
              <div data-slot="resizable-grip" {...gripSlot}>
                {renderWithProps<ResizableT.HandleRenderProps>(children, {
                  get orientation() {
                    return uiState.orientation
                  },
                  get disabled() {
                    return uiState.disabled
                  },
                  get active() {
                    return uiState.active
                  },
                  get dragging() {
                    return uiState.dragging
                  },
                  get canCollapse() {
                    return uiState.canCollapse
                  },
                  get collapsed() {
                    return uiState.collapsed
                  },
                })}
              </div>
            )
          }
          if (children === false) {
            return null
          }
          return (
            <div data-slot="resizable-grip" {...gripSlot}>
              <Show when={children !== undefined}>{children as JSX.Element}</Show>
            </div>
          )
        })

        return (
          <div
            {...handleProps}
            data-slot="resizable-handle"
            {...handleSlot}
            {...rest}
            {...mergeUiSlotProps(handleProps, handleSlot, cn)}
          >
            {handleChildren()}
            {resolvedChildren()}
          </div>
        )
      }}
    />
  )
}
