import type { JSX } from '@solidjs/web'
import { Tree as UiTree } from 'brace-ui/tree'
import { Show, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { CHECKBOX_ICON_CLASS } from '../checkbox/checkbox.recipe'
import { Icon } from '../icon'

import { requireTreeItemContext, useTreeContext } from './tree-context'
import { treeRecipe } from './tree.recipe'
import type { TreeT } from './tree.types'

/**
 * Checkbox bound to the check state of the surrounding `tree.Item`. It renders nothing unless
 * `createTree` has `checkable: true`. The `treeitem` announces the state through `aria-checked`
 * and toggles it with Space, so the control is hidden and out of the tab order.
 *
 * @example
 * ```tsx
 * import { createTree } from 'moraine'
 *
 * const tree = createTree<string>({
 *   items: () => ['Read', 'Write'],
 *   getKey: (name) => name,
 *   checkable: true,
 * })
 *
 * <tree.Tree
 *   aria-label="Permissions"
 *   itemRender={(item) => (
 *     <tree.Item item={item}>
 *       <tree.ItemCheckbox />
 *       <tree.ItemLabel />
 *     </tree.Item>
 *   )}
 * />
 * ```
 */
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

  // brace-ui renders the decorative `aria-hidden` button, its checked data attributes, and
  // toggles the item's check state on click.
  return (
    <UiTree.ItemCheckbox data-slot="tree-checkbox" {...checkboxSlot} {...rest}>
      <Show when={itemContext.item.checkedState !== 'unchecked'}>
        <Icon
          name={
            itemContext.item.checkedState === 'indeterminate'
              ? (props.indeterminateIcon ?? 'icon-minus')
              : (props.checkedIcon ?? 'icon-check')
          }
          data-slot="tree-checkbox-icon"
          class={CHECKBOX_ICON_CLASS}
        />
      </Show>
    </UiTree.ItemCheckbox>
  )
}
