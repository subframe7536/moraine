import type { JSX } from '@solidjs/web'
import { Resizable as UiResizable } from 'brace-ui/resizable'
import { omit, onSettled } from 'solid-js'

import { useCn } from '../../provider/cn-context'
import { mergeUiSlotProps } from '../../shared/merge-ui-slot-props'

import { useResizableStyleContext } from './resizable-context'
import type { ResizableT } from './resizable.types'

export function ResizablePanel(props: ResizableT.PanelProps): JSX.Element {
  const rest = omit(
    props,
    'children',
    'class',
    'style',
    'id',
    'min',
    'max',
    'resizable',
    'collapsible',
    'collapsedSize',
    'onCollapse',
    'onExpand',
  )
  const cn = useCn()
  const { slotWith, registerPanel } = useResizableStyleContext()
  const panelSlot = slotWith('panel', {
    own: () => ({ class: props.class, style: props.style }),
  })

  return (
    <UiResizable.Panel
      id={props.id}
      min={props.min}
      max={props.max}
      resizable={props.resizable}
      collapsible={props.collapsible}
      collapsedSize={props.collapsedSize}
      onCollapse={props.onCollapse}
      onExpand={props.onExpand}
      render={(panelProps) => {
        onSettled(() => registerPanel(() => panelProps.id as string))
        return (
          <div
            {...panelProps}
            data-slot="resizable-panel"
            {...panelSlot}
            {...rest}
            {...mergeUiSlotProps(panelProps, panelSlot, cn)}
          >
            {panelProps.children}
          </div>
        )
      }}
    >
      {props.children}
    </UiResizable.Panel>
  )
}
