import type { JSX } from '@solidjs/web'
import { Resizable as UiResizable } from 'brace-ui/resizable'
import { createMemo, createSignal, omit, untrack } from 'solid-js'

import { useRecipe } from '../../provider'
import { ROOT_CONTENT_OMIT_KEYS } from '../../shared/omit-keys'

import { ResizableStyleContext } from './resizable-context'
import { ResizableHandle } from './resizable-handle'
import { ResizablePanel } from './resizable-panel'
import { resizableRecipe } from './resizable.recipe'
import type { ResizableProps, ResizableT } from './resizable.types'

const LAYOUT_EPSILON = 1e-6

/**
 * Gives panels without a layout entry a size when the keyed entries leave no remainder: each
 * missing panel starts at `100 / panelCount` and the record is normalized back to 100%. When a
 * remainder is left, brace already splits it equally between the missing panels.
 */
function fillMissingPanelSizes(
  layout: ResizableT.Layout | undefined,
  panelIds: ReadonlyArray<string>,
): ResizableT.Layout | undefined {
  if (!layout || panelIds.length === 0) {
    return layout
  }
  let keyedSum = 0
  const missing: Array<string> = []
  for (const id of panelIds) {
    const size = layout[id]
    if (size === undefined) {
      missing.push(id)
    } else if (Number.isFinite(size)) {
      keyedSum += Math.max(0, size)
    }
  }
  if (missing.length === 0 || 100 - keyedSum > LAYOUT_EPSILON) {
    return layout
  }
  const share = 100 / panelIds.length
  const filled = { ...layout }
  for (const id of missing) {
    filled[id] = share
  }
  return filled
}

function ResizableRoot(props: ResizableProps): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_CONTENT_OMIT_KEYS,
    'id',
    'value',
    'defaultValue',
    'onValueChange',
    'onValueCommit',
    'step',
    'disabled',
    'orientation',
  )

  const {
    slots: { root: rootSlot },
    variants,
    slotWith,
  } = useRecipe(resizableRecipe, props)

  // The layout is kept here and passed to brace as `value`, so a panel mounted without an entry
  // can be given a size (see `fillMissingPanelSizes`).
  const [uncontrolledLayout, setUncontrolledLayout] = createSignal<ResizableT.Layout | undefined>(
    untrack(() => (props.defaultValue ? { ...props.defaultValue } : undefined)),
  )
  const [panelIds, setPanelIds] = createSignal<ReadonlyArray<() => string>>([])
  const layout = createMemo(() =>
    fillMissingPanelSizes(
      props.value ?? uncontrolledLayout(),
      panelIds().map((id) => id()),
    ),
  )

  function registerPanel(id: () => string): () => void {
    setPanelIds((previous) => [...previous, id])
    return () => setPanelIds((previous) => previous.filter((entry) => entry !== id))
  }

  return (
    <ResizableStyleContext value={{ slotWith, registerPanel }}>
      <UiResizable.Root
        id={props.id}
        value={layout()}
        onValueChange={(nextLayout) => {
          if (props.value === undefined) {
            setUncontrolledLayout(nextLayout)
          }
          props.onValueChange?.(nextLayout)
        }}
        onValueCommitted={(nextLayout) => props.onValueCommit?.(nextLayout)}
        orientation={variants.orientation ?? 'horizontal'}
        step={props.step}
        disabled={props.disabled}
        data-slot="resizable"
        {...rootSlot}
        {...rest}
      >
        {props.children}
      </UiResizable.Root>
    </ResizableStyleContext>
  )
}

/**
 * Resizable split-pane container built on `brace-ui/resizable`. Compose with `Resizable.Panel`,
 * `Resizable.Handle`, and `Resizable.usePanel()` inside panel content for imperative control.
 */
export const Resizable: ((props: ResizableProps) => JSX.Element) & {
  Panel: typeof ResizablePanel
  Handle: typeof ResizableHandle
  usePanel: () => ResizableT.PanelContext
} = Object.assign(ResizableRoot, {
  Panel: ResizablePanel,
  Handle: ResizableHandle,
  usePanel: UiResizable.usePanel,
})
