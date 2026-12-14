import type { JSX } from '@solidjs/web'
import { Resizable as UiResizable } from '@subf/ui/resizable'
import { Show, createMemo, omit } from 'solid-js'

import { useCn } from '../../provider/cn-context'
import { mergeUiSlotProps } from '../../shared/merge-ui-slot-props'
import { renderWithProps } from '../../shared/render-with-props'

import { useResizableStyleContext } from './resizable-context'
import type { ResizableT } from './resizable.types'

export function ResizableHandle(props: ResizableT.HandleProps): JSX.Element {
  const rest = omit(props, 'children', 'class', 'style', 'intersection')
  const cn = useCn()
  const { slotWith } = useResizableStyleContext()
  const handleSlot = slotWith('handle', {
    own: () => ({ class: props.class, style: props.style }),
  })
  const gripSlot = slotWith('grip')

  return (
    <UiResizable.Handle
      intersection={props.intersection}
      render={(handleProps, uiState) => {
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
            {handleProps.children}
            {resolvedChildren()}
          </div>
        )
      }}
    />
  )
}
