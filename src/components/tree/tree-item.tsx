import type { JSX } from '@solidjs/web'
import { Tree as UiTree } from 'brace-ui/tree'
import { For, Repeat, Show, createMemo, omit, untrack } from 'solid-js'

import { useRecipe } from '../../provider'
import { CONTENT_STYLE_OMIT_KEYS } from '../../shared/omit-keys'

import { TreeItemProvider, useTreeContext, useTreeItemContext } from './tree-context'
import { TreeItemAction } from './tree-item-action'
import { TreeItemCheckbox } from './tree-item-checkbox'
import { TreeItemIcon } from './tree-item-icon'
import { TreeItemLabel } from './tree-item-label'
import { TreeItemTrigger } from './tree-item-trigger'
import { TREE_GUIDES_CLASS, TREE_ROW_PADDING_STYLE, treeRecipe } from './tree.recipe'
import type { TreeT } from './tree.types'

function TreeItemGroup(props: { item: TreeT.ItemInstance<unknown> }): JSX.Element {
  const context = useTreeContext()
  const transition = () => Boolean(context.variants.transition)
  const {
    slots: { content: contentSlot },
  } = useRecipe(
    treeRecipe,
    {},
    {
      data: {
        content: {
          closed: () => !props.item.expanded,
          expanded: () => props.item.expanded,
          transition,
        },
      },
      context: () => ({ variants: context.variants, ...context.slotOverrides }),
    },
  )

  // brace-ui's group measures the list, writes `--tree-group-height` while it opens or closes
  // (`auto` at rest), and keeps it mounted until the transition ends.
  return (
    <UiTree.Group
      keepMounted={Boolean(context.props.forceMount)}
      data-slot="tree-content"
      {...contentSlot}
      render={(groupProps) => <ul {...groupProps} />}
    >
      <TreeItemList items={props.item.children} />
    </UiTree.Group>
  )
}

/** Renders the given items through the tree's item renderer. */
export function TreeItemList(props: {
  items: ReadonlyArray<TreeT.ItemInstance<unknown>>
}): JSX.Element {
  const context = useTreeContext()
  return <For each={props.items}>{(item) => <context.RenderItem item={item} />}</For>
}

/**
 * Host of one item: a `li` with `treeitem` semantics, keyboard and click handling, and the item's
 * row. Return it as the root of `itemRender` with the item instance `itemRender` receives; its
 * children render inside the row. Without a `virtualizer` it also renders the nested group of an
 * expanded branch, so do not render children items yourself.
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
 *       <tree.ItemTrigger />
 *       <tree.ItemLabel />
 *     </tree.Item>
 *   )}
 * />
 * ```
 */
export function TreeItem(props: TreeT.ItemProps): JSX.Element {
  const rest = omit(props, ...CONTENT_STYLE_OMIT_KEYS, 'item', 'ref')
  const context = useTreeContext()
  const itemContext = useTreeItemContext()
  const row = () => (itemContext?.item === props.item ? itemContext.row : undefined)
  const uiItem = () => context.getUiItem(props.item)
  const rowAttributes = createMemo(() => omit(row() ?? {}, 'ref', 'style'))

  const {
    slots: { item: itemSlot, row: rowSlot, guide: guideSlot },
    variants,
  } = useRecipe(treeRecipe, props, {
    slot: 'item',
    data: {
      item: {
        expanded: () => props.item.expanded,
      },
      row: {
        disabled: () => props.item.disabled,
        expanded: () => props.item.expanded,
        leaf: () => props.item.leaf,
        selected: () => props.item.selected,
      },
    },
    context: () => ({ variants: context.variants, ...context.slotOverrides }),
    own: {
      item: () => ({
        style: { '--mo-tree-level': props.item.level - 1 },
      }),
      row: () => ({
        style: TREE_ROW_PADDING_STYLE,
      }),
    },
    enforced: { item: () => ({ style: row()?.style }) },
  })

  return (
    <TreeItemProvider
      value={{
        get item() {
          return props.item
        },
        get row() {
          return row()
        },
      }}
    >
      <Show when={uiItem()}>
        {(resolvedUiItem) => (
          <UiTree.Item
            item={resolvedUiItem()}
            onKeyDown={(event) => {
              if (event.isComposing || event.keyCode === 229) {
                event.preventBaseUIHandler()
              }
            }}
            render={(uiItemProps) => (
              <li
                data-slot="tree-item"
                {...uiItemProps}
                {...itemSlot}
                {...rest}
                tabindex={uiItemProps.tabindex}
                aria-checked={uiItemProps['aria-checked']}
                {...rowAttributes()}
                ref={(el) => {
                  if (typeof uiItemProps.ref === 'function') {
                    uiItemProps.ref(el)
                  }
                  const rowRef = untrack(() => row()?.ref)
                  if (typeof rowRef === 'function') {
                    rowRef(el)
                  }
                  const userRef = untrack(() => props.ref)
                  if (typeof userRef === 'function') {
                    userRef(el)
                  }
                }}
              >
                <div data-slot="tree-row" {...rowSlot}>
                  <Show when={variants.indentGuide && props.item.level > 1}>
                    <span data-slot="tree-guides" aria-hidden="true" class={TREE_GUIDES_CLASS}>
                      <Repeat count={Math.max(0, props.item.level - 1)}>
                        {() => <span data-slot="tree-guide" {...guideSlot} />}
                      </Repeat>
                    </span>
                  </Show>
                  {props.children}
                </div>
                <Show when={!context.props.virtualizer && props.item.hasChildren}>
                  <TreeItemGroup item={props.item} />
                </Show>
              </li>
            )}
          />
        )}
      </Show>
    </TreeItemProvider>
  )
}

export function TreeDefaultItem(props: TreeT.ItemRenderProps<unknown>): JSX.Element {
  const context = useTreeContext()

  return (
    <TreeItem item={props}>
      <Show when={context.props.expandIcon !== false && context.props.expandIcon !== null}>
        <TreeItemTrigger />
      </Show>
      <TreeItemCheckbox />
      <Show when={context.props.getItemIcon?.(props)}>
        {(icon) => <TreeItemIcon icon={icon()} />}
      </Show>
      <TreeItemLabel />
      <Show when={context.props.actionRender} keyed>
        {(ActionRender) => (
          <TreeItemAction>
            <ActionRender {...props} />
          </TreeItemAction>
        )}
      </Show>
    </TreeItem>
  )
}
