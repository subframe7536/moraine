import type { JSX } from '@solidjs/web'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { uiDataAttrs } from '../../shared/merge-ui-slot-props'
import { CONTENT_STYLE_OMIT_KEYS } from '../../shared/omit-keys'

import { useTreeContext } from './tree-context'
import { treeRecipe } from './tree.recipe'
import type { TreeT } from './tree.types'

export function TreeItemAction(props: TreeT.ItemActionProps): JSX.Element {
  const rest = omit(props, ...CONTENT_STYLE_OMIT_KEYS)
  const context = useTreeContext()
  const {
    slots: { action: actionSlot },
  } = useRecipe(treeRecipe, props, {
    slot: 'action',
    context: () => ({ variants: context.variants, ...context.slotOverrides }),
  })

  return (
    <div
      data-slot="tree-action"
      {...uiDataAttrs({ 'tree-action': () => '' })}
      {...actionSlot}
      {...rest}
    >
      {props.children}
    </div>
  )
}
