import type { JSX } from '@solidjs/web'
import { Resizable as UiResizable } from '@subf/ui/resizable'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { ROOT_CONTENT_OMIT_KEYS } from '../../shared/omit-keys'

import { ResizableStyleContext } from './resizable-context'
import { ResizableHandle } from './resizable-handle'
import { ResizablePanel } from './resizable-panel'
import { resizableRecipe } from './resizable.recipe'
import type { ResizableProps, ResizableT } from './resizable.types'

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

  return (
    <ResizableStyleContext value={{ slotWith }}>
      <UiResizable.Root
        id={props.id}
        value={props.value}
        defaultValue={props.defaultValue}
        onValueChange={(layout) => props.onValueChange?.(layout)}
        onValueCommitted={(layout) => props.onValueCommit?.(layout)}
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
 * Resizable split-pane container built on `@subf/ui/resizable`. Compose with `Resizable.Panel`,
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
