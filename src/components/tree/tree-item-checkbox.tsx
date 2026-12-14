import type { JSX } from '@solidjs/web'
import { Show, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { uiDataAttrs } from '../../shared/merge-ui-slot-props'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { CheckControl } from '../shared/check-control/check-control'

import { requireTreeItemContext, useTreeContext } from './tree-context'
import { treeRecipe } from './tree.recipe'
import type { TreeT } from './tree.types'

export function TreeItemCheckbox(props: TreeT.ItemCheckboxProps = {}): JSX.Element {
  const rest = omit(props, ...STYLE_OMIT_KEYS, 'checkedIcon', 'indeterminateIcon')
  const context = useTreeContext()
  const itemContext = requireTreeItemContext()
  const {
    slots: { checkbox: checkboxSlot },
  } = useRecipe(treeRecipe, props, {
    slot: 'checkbox',
    context: () => ({ variants: context.variants, ...context.slotOverrides }),
  })

  return (
    <Show when={context.options.checkable}>
      <CheckControl
        slotName="tree-checkbox"
        {...uiDataAttrs({ 'tree-checkbox': () => '' })}
        aria-hidden={'true'}
        tabindex={-1}
        {...checkboxSlot}
        {...rest}
        checked={
          itemContext.item.checkedState === 'indeterminate'
            ? 'indeterminate'
            : itemContext.item.checkedState === 'checked'
        }
        disabled={itemContext.item.disabled}
        checkedIcon={props.checkedIcon}
        indeterminateIcon={props.indeterminateIcon}
        onCheckedChange={(checked) => {
          if (checked) {
            context.actions()?.check(itemContext.item.key)
          } else {
            context.actions()?.uncheck(itemContext.item.key)
          }
        }}
      />
    </Show>
  )
}
