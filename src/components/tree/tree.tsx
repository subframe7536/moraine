import type { JSX } from '@solidjs/web'
import { Tree as UiTree } from 'brace-ui/tree'
import type { TreeItemInstance as UiTreeItemInstance, TreeRoot as UiTreeRoot } from 'brace-ui/tree'
import { createMemo, createSignal, omit, untrack } from 'solid-js'

import { pickSlotOverrides, useRecipe } from '../../provider'
import { ROOT_STYLE_OMIT_KEYS, VARIANT_SIZE_OMIT_KEYS } from '../../shared/omit-keys'
import { renderWithProps } from '../../shared/render-with-props'
import { VirtualContent } from '../../virtualizer/virtual-content'

import { TreeItemProvider, TreeProvider, useTreeContext } from './tree-context'
import type { TreeContext, TreeItemContext } from './tree-context'
import { TreeDefaultItem, TreeItem } from './tree-item'
import { TreeItemAction } from './tree-item-action'
import { TreeItemCheckbox } from './tree-item-checkbox'
import { TreeItemIcon } from './tree-item-icon'
import { TreeItemLabel } from './tree-item-label'
import { TreeItemTrigger } from './tree-item-trigger'
import { treeRecipe } from './tree.recipe'
import type { TreeT } from './tree.types'

function toSelectedArray(next: string | ReadonlyArray<string> | null): Array<string> {
  if (next === null) {
    return []
  }
  return typeof next === 'string' ? [next] : [...next]
}

interface TreeAdapter<T> {
  adaptItem: (uiItem: UiTreeItemInstance<T>) => TreeT.ItemInstance<T>
  getUiItem: (item: TreeT.ItemInstance<T>) => UiTreeItemInstance<T> | undefined
}

function createTreeAdapter<T>(): TreeAdapter<T> {
  const toMoraine = new WeakMap<UiTreeItemInstance<T>, TreeT.ItemInstance<T>>()
  const toUi = new WeakMap<TreeT.ItemInstance<T>, UiTreeItemInstance<T>>()

  function adaptItem(uiItem: UiTreeItemInstance<T>): TreeT.ItemInstance<T> {
    const cached = toMoraine.get(uiItem)
    if (cached) {
      return cached
    }
    const adapted: TreeT.ItemInstance<T> = {
      get key() {
        return uiItem.value
      },
      get raw() {
        return uiItem.raw
      },
      get level() {
        return uiItem.level
      },
      get posInSet() {
        return uiItem.posInSet
      },
      get setSize() {
        return uiItem.setSize
      },
      get hasChildren() {
        return uiItem.hasChildren
      },
      get leaf() {
        return uiItem.leaf
      },
      get lastChild() {
        return uiItem.lastChild
      },
      get parentKey() {
        return uiItem.parentValue
      },
      get children() {
        return uiItem.children.map(adaptItem)
      },
      get label() {
        return uiItem.label
      },
      get expanded() {
        return uiItem.open
      },
      get selected() {
        return uiItem.selected
      },
      get loading() {
        return uiItem.loading
      },
      get focused() {
        return uiItem.focused
      },
      get disabled() {
        return uiItem.disabled
      },
      get checkedState() {
        return uiItem.checkedState
      },
      expand: () => uiItem.expand(),
      collapse: () => uiItem.collapse(),
      toggle: () => uiItem.toggle(),
      select: () => uiItem.select(),
      toggleSelect: () => uiItem.toggleSelect(),
      toggleCheck: () => uiItem.toggleCheck(),
      focus: () => uiItem.focus(),
    }
    toMoraine.set(uiItem, adapted)
    toUi.set(adapted, uiItem)
    return adapted
  }

  return {
    adaptItem,
    getUiItem: (item) => toUi.get(item),
  }
}

function TreeVirtualBody<T>(props: {
  virtualizer: TreeT.Virtualizer<T>
  scrollElement: HTMLElement | undefined
}): JSX.Element {
  const context = useTreeContext()
  const entries = createMemo(() =>
    UiTree.useFlattenedItems<T>().map((item) => context.adaptItem(item)),
  )
  return (
    <VirtualContent<TreeT.ItemInstance<T>>
      virtualizer={props.virtualizer}
      entries={entries()}
      scrollElement={props.scrollElement}
      render={(item, _index, rowProps) => <context.RenderItem item={item} row={rowProps} />}
      fallback={null}
    />
  )
}

interface TreeRootInternalProps<T> extends TreeT.Props<T> {
  options: TreeT.Options<T>
  adapter: TreeAdapter<T>
  actions: () => UiTreeRoot.Actions<T> | undefined
  onActions: (actions: UiTreeRoot.Actions<T>) => void
  loadChildren: ((item: T) => Promise<ReadonlyArray<T>>) | undefined
}

function TreeRoot<T>(props: TreeRootInternalProps<T>): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    ...VARIANT_SIZE_OMIT_KEYS,
    'options',
    'adapter',
    'actions',
    'onActions',
    'loadChildren',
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
  const options = untrack(() => props.options)
  const adapter = untrack(() => props.adapter)
  const [scrollElement, setScrollElement] = createSignal<HTMLElement>()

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
    get actions() {
      return props.actions as TreeContext['actions']
    },
    options: options as unknown as TreeContext['options'],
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
    adaptItem: adapter.adaptItem as TreeContext['adaptItem'],
    getUiItem: adapter.getUiItem as TreeContext['getUiItem'],
  }

  const selectionMode = () => options.selectionMode ?? 'single'

  return (
    <TreeProvider value={context}>
      <UiTree.Root<T, TreeT.SelectionMode>
        items={options.items()}
        itemToStringValue={options.getKey}
        itemToStringLabel={options.getItemLabel}
        getItemChildren={options.getChildren}
        isItemDisabled={options.isItemDisabled}
        isItemLeaf={options.isLeaf}
        loadChildren={props.loadChildren}
        onLoadChildrenSuccess={options.onLoadChildrenSuccess}
        onLoadChildrenError={options.onLoadChildrenError}
        expandedValue={options.expandedKeys}
        defaultExpandedValue={options.defaultExpandedKeys}
        onExpandedValueChange={(keys) => options.onExpandedKeysChange?.(keys)}
        expandOnClick={options.expandOnClick}
        selectionMode={selectionMode()}
        value={options.selectedKeys}
        defaultValue={options.defaultSelectedKeys}
        onValueChange={(next) => {
          options.onSelectedKeysChange?.(toSelectedArray(next))
        }}
        checkable={Boolean(options.checkable)}
        checkCascade={options.checkCascade}
        checkedValue={options.checkedKeys}
        defaultCheckedValue={options.defaultCheckedKeys}
        onCheckedValueChange={(keys) => options.onCheckedKeysChange?.(keys)}
        typeahead={options.typeahead}
        onAction={
          options.onAction ? (uiItem) => options.onAction?.(adapter.adaptItem(uiItem)) : undefined
        }
        onItemFocused={(_item, details) => {
          if (props.virtualizer && details.index >= 0) {
            props.virtualizer.scrollToIndex(details.index)
          }
        }}
        virtualized={Boolean(props.virtualizer)}
        actionsRef={(nextActions) => props.onActions(nextActions)}
        render={(uiRootProps) => (
          <ul
            data-slot="tree"
            {...uiRootProps}
            {...rootSlot}
            {...rest}
            ref={(el) => {
              if (typeof uiRootProps.ref === 'function') {
                uiRootProps.ref(el)
              }
              setScrollElement(el)
              const userRef = untrack(() => props.ref)
              if (typeof userRef === 'function') {
                userRef(el)
              }
            }}
          />
        )}
        children={
          props.virtualizer ? (
            <TreeVirtualBody<T> virtualizer={props.virtualizer} scrollElement={scrollElement()} />
          ) : (
            (uiItem: UiTreeItemInstance<T>) => <RenderItem item={adapter.adaptItem(uiItem)} />
          )
        }
      />
    </TreeProvider>
  )
}

/**
 * Creates a headless tree instance that carries reactive state, imperative methods, and the
 * components bound to it. Behavior (expansion, selection, checking, lazy loading) is delegated
 * to `brace-ui/tree`.
 */
export function createTree<T>(options: TreeT.Options<T>): TreeT.Instance<T> {
  const adapter = createTreeAdapter<T>()
  const [actions, setActions] = createSignal<UiTreeRoot.Actions<T> | undefined>(undefined)
  const [loadingKeys, setLoadingKeys] = createSignal<Array<string>>([])

  const rawLoadChildren = options.loadChildren
  const wrappedLoadChildren = rawLoadChildren
    ? async (item: T): Promise<ReadonlyArray<T>> => {
        const key = options.getKey(item)
        setLoadingKeys((prev) => (prev.includes(key) ? prev : [...prev, key]))
        try {
          return await rawLoadChildren(item)
        } finally {
          setLoadingKeys((prev) => prev.filter((k) => k !== key))
        }
      }
    : undefined

  // brace-ui hands over its actions in an effect, so they are missing on the server and during
  // the first client render. Until then the key readers report what the options pass in, which
  // matches what that render shows.
  return {
    get expandedKeys() {
      return (
        actions()?.getExpandedValue() ?? options.expandedKeys ?? options.defaultExpandedKeys ?? []
      )
    },
    get selectedKeys() {
      return actions()?.getValue() ?? options.selectedKeys ?? options.defaultSelectedKeys ?? []
    },
    get checkedKeys() {
      return actions()?.getCheckedValue() ?? options.checkedKeys ?? options.defaultCheckedKeys ?? []
    },
    get focusedKey() {
      return actions()?.getFocusedValue()
    },
    get loadingKeys() {
      return loadingKeys()
    },
    get flattenedItems() {
      return (actions()?.getFlattenedItems() ?? []).map((item) => adapter.adaptItem(item))
    },
    expand: (key) => actions()?.expand(key),
    collapse: (key) => actions()?.collapse(key),
    toggle: (key) => actions()?.toggle(key),
    expandAll: () => actions()?.expandAll(),
    collapseAll: () => actions()?.collapseAll(),
    expandTo: (key) => actions()?.expandTo(key),
    select: (key) => actions()?.select(key),
    deselect: (key) => actions()?.deselect(key),
    toggleSelect: (key) => actions()?.toggleSelect(key),
    selectAll: () => actions()?.selectAll(),
    clearSelection: () => actions()?.clearSelection(),
    check: (key) => actions()?.check(key),
    uncheck: (key) => actions()?.uncheck(key),
    toggleCheck: (key) => actions()?.toggleCheck(key),
    focus: (key) => actions()?.focus(key),
    getItem: (key) => {
      const uiItem = actions()?.getItem(key)
      return uiItem ? adapter.adaptItem(uiItem) : undefined
    },
    isLoading: (key) => actions()?.isLoading(key) ?? false,
    Tree: (props: TreeT.Props<T>) => (
      <TreeRoot<T>
        {...props}
        options={options}
        adapter={adapter}
        actions={actions}
        onActions={setActions}
        loadChildren={wrappedLoadChildren}
      />
    ),
    Item: TreeItem,
    ItemTrigger: TreeItemTrigger,
    ItemCheckbox: TreeItemCheckbox,
    ItemIcon: TreeItemIcon,
    ItemLabel: TreeItemLabel,
    ItemAction: TreeItemAction,
  }
}
