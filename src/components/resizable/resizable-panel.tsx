import type { JSX } from '@solidjs/web'
import { Resizable as UiResizable } from '@subf/ui/resizable'
import { omit } from 'solid-js'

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
  const { slotWith } = useResizableStyleContext()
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
      data-slot="resizable-panel"
      {...panelSlot}
      {...rest}
    >
      {props.children}
    </UiResizable.Panel>
  )
}
