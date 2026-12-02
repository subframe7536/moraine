import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Show, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { hasContent } from '../../shared/jsx-content'
import { POLYMORPHIC_CONTENT_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import { resolvePropsChildren } from '../../shared/utils'

import { requireTreeItemContext, useTreeContext } from './tree-context'
import { treeRecipe } from './tree.recipe'
import type { TreeT } from './tree.types'
/**
 * Text of the surrounding `tree.Item`: its `label` from `getItemLabel`, or `children` instead.
 * Renders a `span`; pass `as` for another element.
 *
 * @example
 * ```tsx
 * import { createTree } from 'moraine'
 *
 * const tree = createTree<string>({ items: () => ['Docs', 'Src'], getKey: (name) => name })
 *
 * <tree.Tree
 *   aria-label="Folders"
 *   itemRender={(item) => (
 *     <tree.Item item={item}>
 *       <tree.ItemLabel>{item.label.toUpperCase()}</tree.ItemLabel>
 *     </tree.Item>
 *   )}
 * />
 * ```
 */
export function TreeItemLabel<T extends ValidComponent = 'span'>(
  props: TreeT.ItemLabelProps<T>,
): JSX.Element {
  const local = props as TreeT.ItemLabelProps
  const rest = omit(props as TreeT.ItemLabelProps, ...POLYMORPHIC_CONTENT_OMIT_KEYS)
  const itemContext = requireTreeItemContext()
  const context = useTreeContext()
  const {
    slots: { label: labelSlot },
  } = useRecipe(treeRecipe, local, {
    slot: 'label',
    context: () => ({ variants: context.variants, ...context.slotOverrides }),
  })

  const resolvedChildren = resolvePropsChildren(local)
  const Root = dynamic<ValidComponent>(() => local.as ?? 'span')

  return (
    <Root data-slot="tree-label" {...labelSlot} {...rest}>
      <Show when={hasContent(resolvedChildren())} fallback={itemContext.item.label}>
        {resolvedChildren()}
      </Show>
    </Root>
  )
}
