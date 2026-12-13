import type { JSX } from '@solidjs/web'
import { Tree as UiTree } from '@subf/ui/tree'
import { createEffect, createSignal, untrack, omit } from 'solid-js'

import { pickSlotOverrides, useRecipe } from '../../provider'
import { ROOT_STYLE_OMIT_KEYS, VARIANT_SIZE_OMIT_KEYS } from '../../shared/omit-keys'
import { renderWithProps } from '../../shared/render-with-props'
import { VirtualContent } from '../../virtualizer/virtual-content'

import { TreeItemProvider, TreeProvider } from './tree-context'
import type { TreeContext, TreeItemContext } from './tree-context'
import { TreeDefaultItem, TreeItem, TreeItemList } from './tree-item'
import { TreeItemAction } from './tree-item-action'
import { TreeItemCheckbox } from './tree-item-checkbox'
import { TreeItemIcon } from './tree-item-icon'
import { TreeItemLabel } from './tree-item-label'
import { TreeItemTrigger } from './tree-item-trigger'
import { createTreeState } from './tree-state'
import type { TreeState } from './tree-state'
import { treeRecipe } from './tree.recipe'
import type { TreeT } from './tree.types'

function TreeRoot<T>(props: TreeT.Props<T> & { state: TreeState<T> }): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    ...VARIANT_SIZE_OMIT_KEYS,
    'state',
    'itemRender',
    'actionRender',
    'virtualizer',
    'getItemIcon',
    'expandIcon',
    'loadingIcon',
    'transition',
    'forceMount',
    'indentGuide',
    'ref',
  )
  const {
    slots: { root: rootSlot },
    variants,
  } = useRecipe(treeRecipe, props)
  // `createTree` binds one state to `Tree`, so it is fixed for the component's lifetime.
  const state = untrack(() => props.state)
  const [scrollElement, setScrollElement] = createSignal<HTMLElement>()

  createEffect(
    () => props.virtualizer,
    (virtualizer) => {
      // Items outside the virtual window have no element to scroll into view.
      state.navigation.registerScroller(
        virtualizer
          ? (key) => {
              const index = state.flattenedKeys().indexOf(key)
              if (index >= 0) {
                virtualizer.scrollToIndex(index)
              }
            }
          : undefined,
      )
      return () => {
        state.navigation.registerScroller(undefined)
      }
    },
  )
  createEffect(scrollElement, (element) => {
    if (!element) {
      return
    }
    return state.navigation.registerRoot(element)
  })

  function RenderItem(itemProps: TreeItemContext): JSX.Element {
    return (
      <TreeItemProvider value={itemProps}>
        {renderWithProps(
          props.itemRender ?? TreeDefaultItem,
          itemProps.item as TreeT.ItemRenderProps<T>,
        )}
      </TreeItemProvider>
    )
  }

  const context: TreeContext = {
    state: state as unknown as TreeContext['state'],
    options: state.options as unknown as TreeContext['options'],
    props: props as unknown as TreeContext['props'],
    get variants() {
      return {
        size: variants.size,
        variant: variants.variant,
        indentGuide: variants.indentGuide,
        transition: variants.transition,
      }
    },
    slotOverrides: pickSlotOverrides(props),
    RenderItem,
  }

  return (
    <UiTree.Root
      items={state.options.items()}
      itemToStringValue={state.options.getKey}
      getItemChildren={state.options.getChildren}
      selectionMode={state.selectionMode()}
      checkable={Boolean(state.options.checkable)}
      expandedValue={state.expandedKeys()}
      checkedValue={state.checkedKeys()}
      render={(uiRootProps) => {
        const uiRootRest = omit(
          uiRootProps,
          'children',
          'class',
          'style',
          'ref',
          'role',
          'aria-multiselectable',
          'aria-disabled',
          'data-disabled',
          'data-selection-mode',
          'data-checkable',
        )
        return (
          <ul
            data-slot="tree"
            role="tree"
            aria-multiselectable={state.selectionMode() === 'multiple' ? 'true' : undefined}
            {...rootSlot}
            {...uiRootRest}
            {...rest}
            ref={[setScrollElement, props.ref]}
          >
            <TreeProvider value={context}>
              <VirtualContent<TreeT.ItemInstance<T>>
                virtualizer={props.virtualizer}
                entries={state.flattenedItems()}
                scrollElement={scrollElement()}
                render={(item, _index, rowProps) => <RenderItem item={item} row={rowProps} />}
                fallback={<TreeItemList items={state.rootItems()} />}
              />
            </TreeProvider>
          </ul>
        )
      }}
    />
  )
}

/**
 * Creates a headless tree instance that carries reactive state, imperative methods, and the
 * components bound to it. Behavior (expansion, selection, checking, lazy loading) is configured
 * here; presentation is configured on the bound `tree.Tree`. Call it inside a reactive owner, such
 * as a component body; each call creates an independent tree.
 *
 * @example
 * ```tsx
 * import { createTree } from 'moraine'
 *
 * interface Node {
 *   id: string
 *   children?: Node[]
 * }
 * const nodes: Node[] = [{ id: 'src', children: [{ id: 'index.ts' }] }, { id: 'README.md' }]
 * const tree = createTree<Node>({
 *   items: () => nodes,
 *   getKey: (node) => node.id,
 *   getChildren: (node) => node.children,
 *   defaultExpandedKeys: ['src'],
 * })
 *
 * <tree.Tree aria-label="Files" />
 * ```
 */
export function createTree<T>(options: TreeT.Options<T>): TreeT.Instance<T> {
  const state = createTreeState(options)

  return {
    get expandedKeys() {
      return state.expandedKeys()
    },
    get selectedKeys() {
      return state.selectedKeys()
    },
    get checkedKeys() {
      return state.checkedKeys()
    },
    get focusedKey() {
      return state.navigation.focusedKey()
    },
    get loadingKeys() {
      return state.loadingKeys()
    },
    get flattenedItems() {
      return state.flattenedItems()
    },
    expand: state.expand,
    collapse: state.collapse,
    toggle: state.toggle,
    expandAll: state.expandAll,
    collapseAll: state.collapseAll,
    expandTo: state.expandTo,
    select: state.select,
    deselect: state.deselect,
    toggleSelect: state.toggleSelect,
    selectAll: state.selectAll,
    clearSelection: state.clearSelection,
    check: state.check,
    uncheck: state.uncheck,
    toggleCheck: state.toggleCheck,
    focus: state.focus,
    getItem: state.getItem,
    isLoading: state.isLoading,
    Tree: (props: TreeT.Props<T>) => <TreeRoot<T> {...props} state={state} />,
    Item: TreeItem,
    ItemTrigger: TreeItemTrigger,
    ItemCheckbox: TreeItemCheckbox,
    ItemIcon: TreeItemIcon,
    ItemLabel: TreeItemLabel,
    ItemAction: TreeItemAction,
  }
}
