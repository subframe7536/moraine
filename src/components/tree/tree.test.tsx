import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { For, createSignal, flush, merge, untrack } from 'solid-js'
import { afterEach, beforeEach, describe, expect, vi, it } from 'vitest'

import { MoraineProvider } from '../../provider'
import { createListVirtualizer } from '../../virtualizer'

import { createTree } from './tree'
import type { TreeT } from './tree.types'
interface Node {
  id: string
  name: string
  children?: Array<Node>
  disabled?: boolean
}

const DATA: Array<Node> = [
  {
    id: 'src',
    name: 'src',
    children: [
      {
        id: 'components',
        name: 'components',
        children: [
          { id: 'button', name: 'button.tsx' },
          { id: 'checkbox', name: 'checkbox.tsx' },
        ],
      },
      { id: 'index', name: 'index.ts' },
    ],
  },
  { id: 'docs', name: 'docs', children: [{ id: 'guide', name: 'guide.md' }] },
  { id: 'readme', name: 'README.md' },
  { id: 'license', name: 'LICENSE', disabled: true },
]

interface HarnessProps {
  items?: () => ReadonlyArray<Node>
  options?: Partial<TreeT.Options<Node>>
  treeProps?: Partial<TreeT.Props<Node>>
  onTree?: (tree: TreeT.Instance<Node>) => void
}

function Harness(props: HarnessProps) {
  const options = merge(
    {
      items: () => props.items?.() ?? DATA,
      getKey: (node: Node) => node.id,
      getChildren: (node: Node) => node.children,
      getItemLabel: (node: Node) => node.name,
      isItemDisabled: (node: Node) => Boolean(node.disabled),
    },
    untrack(() => props.options),
  )
  const tree = createTree<Node>(options)
  untrack(() => props.onTree?.(tree))
  return <tree.Tree aria-label="Files" {...props.treeProps} />
}

function guideList(element: HTMLElement): HTMLElement | null {
  return element.querySelector<HTMLElement>(
    ':scope > [data-slot="tree-row"] > [data-slot="tree-guides"]',
  )
}

function guides(element: HTMLElement): Array<HTMLElement> {
  return [...(guideList(element)?.querySelectorAll<HTMLElement>('[data-slot="tree-guide"]') ?? [])]
}

function item(container: HTMLElement, label: string): HTMLElement {
  const element = container.querySelector<HTMLElement>(`[role="treeitem"][aria-label="${label}"]`)
  if (!element) {
    throw new Error(`No tree item labelled ${label}`)
  }
  return element
}

function labels(container: HTMLElement): Array<string> {
  return Array.from(container.querySelectorAll('[role="treeitem"]')).map(
    (element) => element.getAttribute('aria-label') ?? '',
  )
}

function press(element: HTMLElement, key: string, init: KeyboardEventInit = {}): void {
  fireEvent.keyDown(element, { key, ...init })
}

function triggerOf(element: HTMLElement): HTMLElement {
  const trigger = element.querySelector<HTMLElement>('[data-slot="tree-trigger"]')
  if (!trigger) {
    throw new Error(`No trigger in ${element.getAttribute('aria-label') ?? 'item'}`)
  }
  return trigger
}

function clickTrigger(element: HTMLElement): void {
  fireEvent.click(triggerOf(element))
}

describe('createTree', () => {
  describe('structure and aria', () => {
    it('renders a tree with levels, positions, and expansion state', () => {
      const { container, getByRole } = render(() => (
        <Harness options={{ defaultExpandedKeys: ['src'] }} />
      ))

      expect(getByRole('tree').getAttribute('aria-label')).toBe('Files')
      expect(getByRole('tree').hasAttribute('aria-multiselectable')).toBe(false)
      expect(labels(container)).toEqual([
        'src',
        'components',
        'index.ts',
        'docs',
        'README.md',
        'LICENSE',
      ])

      const src = item(container, 'src')
      expect(src.getAttribute('aria-level')).toBe('1')
      expect(src.getAttribute('aria-posinset')).toBe('1')
      expect(src.getAttribute('aria-setsize')).toBe('4')
      expect(src.getAttribute('aria-expanded')).toBe('true')
      expect(item(container, 'docs').getAttribute('aria-expanded')).toBe('false')
      expect(item(container, 'README.md').hasAttribute('aria-expanded')).toBe(false)

      const components = item(container, 'components')
      expect(components.getAttribute('aria-level')).toBe('2')
      expect(components.getAttribute('aria-posinset')).toBe('1')
      expect(components.getAttribute('aria-setsize')).toBe('2')
      expect(components.getAttribute('aria-expanded')).toBe('false')
      expect(components.parentElement?.closest('[role="group"]')).not.toBeNull()
    })

    it('exposes a flat list of visible items on the instance', () => {
      let tree!: TreeT.Instance<Node>
      render(() => (
        <Harness onTree={(value) => (tree = value)} options={{ defaultExpandedKeys: ['docs'] }} />
      ))

      expect(tree.flattenedItems.map((entry) => entry.key)).toEqual([
        'src',
        'docs',
        'guide',
        'readme',
        'license',
      ])
      expect(tree.getItem('guide')?.level).toBe(2)
      expect(tree.getItem('guide')?.parentKey).toBe('docs')
      expect(tree.getItem('docs')?.children.map((child) => child.key)).toEqual(['guide'])
    })

    it('marks multiselectable trees and disabled items', () => {
      const { container, getByRole } = render(() => (
        <Harness options={{ selectionMode: 'multiple' }} />
      ))

      expect(getByRole('tree').getAttribute('aria-multiselectable')).toBe('true')
      expect(item(container, 'LICENSE').getAttribute('aria-disabled')).toBe('true')
      expect(item(container, 'README.md').hasAttribute('aria-disabled')).toBe(false)
    })

    it('omits aria-selected when selection is disabled', () => {
      const { container } = render(() => <Harness options={{ selectionMode: 'none' }} />)
      expect(item(container, 'README.md').hasAttribute('aria-selected')).toBe(false)
    })

    it('reacts to item changes', () => {
      const [items, setItems] = createSignal<ReadonlyArray<Node>>(DATA)
      const { container } = render(() => <Harness items={items} />)

      flush(() => setItems([{ id: 'only', name: 'only.md' }]))
      expect(labels(container)).toEqual(['only.md'])
    })
  })

  describe('expansion', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('toggles on row click by default', () => {
      const { container } = render(() => <Harness treeProps={{ transition: false }} />)
      const src = item(container, 'src')

      fireEvent.click(src)
      expect(src.getAttribute('aria-expanded')).toBe('true')
      expect(src.getAttribute('aria-selected')).toBe('true')
      expect(labels(container)).toContain('components')

      fireEvent.click(src)
      expect(src.getAttribute('aria-expanded')).toBe('false')
      expect(labels(container)).not.toContain('components')
    })

    it('selects on row click and toggles only from the trigger when expandOnClick is false', () => {
      const { container } = render(() => (
        <Harness options={{ expandOnClick: false }} treeProps={{ transition: false }} />
      ))
      const src = item(container, 'src')

      fireEvent.click(src)
      expect(src.getAttribute('aria-expanded')).toBe('false')
      expect(src.getAttribute('aria-selected')).toBe('true')
      expect(labels(container)).not.toContain('components')

      clickTrigger(src)
      expect(src.getAttribute('aria-expanded')).toBe('true')
      expect(src.getAttribute('aria-selected')).toBe('true')
      expect(labels(container)).toContain('components')

      clickTrigger(src)
      expect(src.getAttribute('aria-expanded')).toBe('false')
      expect(labels(container)).not.toContain('components')
    })

    it('renders no trigger in the default item and still toggles on row click when expandIcon is false', () => {
      const { container } = render(() => <Harness treeProps={{ expandIcon: false }} />)
      const src = item(container, 'src')

      expect(src.querySelector('[data-slot="tree-trigger"]')).toBeNull()
      fireEvent.click(src)
      expect(src.getAttribute('aria-expanded')).toBe('true')
      expect(labels(container)).toContain('components')
      fireEvent.click(src)
      expect(src.getAttribute('aria-expanded')).toBe('false')
    })

    it('does not toggle on row click without a trigger when expandOnClick is false', () => {
      const { container } = render(() => (
        <Harness options={{ expandOnClick: false }} treeProps={{ expandIcon: null }} />
      ))
      const src = item(container, 'src')

      expect(src.querySelector('[data-slot="tree-trigger"]')).toBeNull()
      fireEvent.click(src)
      expect(src.getAttribute('aria-expanded')).toBe('false')
      expect(src.getAttribute('aria-selected')).toBe('true')
      expect(labels(container)).not.toContain('components')
    })

    it('an explicit ItemTrigger still renders the default chevron when expandIcon is false', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => (
        <Harness
          onTree={(value) => (tree = value)}
          treeProps={{
            expandIcon: false,
            transition: false,
            itemRender: (context) => (
              <tree.Item item={context}>
                <tree.ItemTrigger />
                <tree.ItemLabel />
              </tree.Item>
            ),
          }}
        />
      ))

      const src = item(container, 'src')
      const trigger = src.querySelector<HTMLElement>('[data-slot="tree-trigger"]')
      expect(trigger).not.toBeNull()
      expect(
        trigger!.querySelector('[data-slot="tree-trigger-icon"]')?.getAttribute('class'),
      ).toContain('icon-chevron-right')

      fireEvent.click(trigger!)
      expect(src.getAttribute('aria-expanded')).toBe('true')
      expect(labels(container)).toContain('components')
    })

    it('renders the getItemIcon icon in the default item', () => {
      const { container } = render(() => (
        <Harness
          treeProps={{
            getItemIcon: (item) => (item.hasChildren ? 'icon-folder' : 'icon-file'),
          }}
        />
      ))

      expect(item(container, 'src').querySelector('[data-slot="tree-icon"]')?.className).toContain(
        'icon-folder',
      )
      expect(
        item(container, 'README.md').querySelector('[data-slot="tree-icon"]')?.className,
      ).toContain('icon-file')
    })

    it('getItemIcon can react to expansion state', () => {
      const { container } = render(() => (
        <Harness
          treeProps={{
            transition: false,
            getItemIcon: (item) =>
              item.hasChildren ? (item.expanded ? 'icon-open' : 'icon-closed') : 'icon-file',
          }}
        />
      ))
      const src = item(container, 'src')
      const icon = () => src.querySelector('[data-slot="tree-icon"]')

      expect(icon()?.className).toContain('icon-closed')
      fireEvent.click(src)
      expect(icon()?.className).toContain('icon-open')
    })

    it('renders no icon without getItemIcon', () => {
      const { container } = render(() => <Harness />)

      expect(container.querySelector('[data-slot="tree-icon"]')).toBeNull()
    })

    it('nested trigger clicks do not toggle their ancestors', () => {
      const { container } = render(() => <Harness options={{ defaultExpandedKeys: ['src'] }} />)

      clickTrigger(item(container, 'components'))
      expect(item(container, 'components').getAttribute('aria-expanded')).toBe('true')
      expect(item(container, 'src').getAttribute('aria-expanded')).toBe('true')
    })

    it('keeps a child mounted and selected after a row click', () => {
      const { container } = render(() => <Harness options={{ defaultExpandedKeys: ['docs'] }} />)

      fireEvent.click(item(container, 'guide.md'))
      expect(item(container, 'docs').getAttribute('aria-expanded')).toBe('true')
      expect(item(container, 'guide.md').getAttribute('aria-selected')).toBe('true')
      expect(labels(container)).toContain('guide.md')
    })

    it('keeps the trigger visible while a branch expands', () => {
      const { container } = render(() => <Harness />)
      const src = item(container, 'src')
      const trigger = triggerOf(src)

      expect(trigger.hasAttribute('data-leaf')).toBe(false)
      clickTrigger(src)
      expect(trigger.isConnected).toBe(true)
      expect(trigger.hasAttribute('data-leaf')).toBe(false)
      expect(trigger.querySelector('[data-slot="tree-trigger-icon"]')).not.toBeNull()
    })

    it('supports controlled expanded keys and retains focus when a subtree collapses', () => {
      const [keys, setKeys] = createSignal<Array<string>>([])
      const onExpandedKeysChange = vi.fn<(next: Array<string>) => any>((next) => setKeys(next))
      const { container } = render(() => (
        <Harness
          options={{
            get expandedKeys() {
              return keys()
            },
            onExpandedKeysChange,
          }}
        />
      ))

      clickTrigger(item(container, 'docs'))
      expect(onExpandedKeysChange).toHaveBeenCalledWith(['docs'])
      expect(item(container, 'docs').getAttribute('aria-expanded')).toBe('true')

      flush(() => item(container, 'guide.md').focus())
      expect(document.activeElement).toBe(item(container, 'guide.md'))

      flush(() => setKeys([]))
      expect(item(container, 'docs').getAttribute('aria-expanded')).toBe('false')
      expect(document.activeElement).toBe(item(container, 'docs'))
    })

    it('focus expands collapsed ancestors before focusing the item', async () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => <Harness onTree={(value) => (tree = value)} />)

      flush(() => tree.focus('button'))
      flush()
      expect([...tree.expandedKeys].sort()).toEqual(['components', 'src'])
      await waitFor(() => expect(document.activeElement).toBe(item(container, 'button.tsx')))
      expect(tree.focusedKey).toBe('button')
    })

    it('expandAll, collapseAll, and expandTo update visible items', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => <Harness onTree={(value) => (tree = value)} />)

      flush(() => tree.expandTo('button'))
      expect([...tree.expandedKeys].sort()).toEqual(['components', 'src'])
      expect(labels(container)).toContain('button.tsx')

      flush(() => tree.collapseAll())
      expect(tree.expandedKeys).toEqual([])

      flush(() => tree.expandAll())
      expect(labels(container)).toEqual([
        'src',
        'components',
        'button.tsx',
        'checkbox.tsx',
        'index.ts',
        'docs',
        'guide.md',
        'README.md',
        'LICENSE',
      ])
    })

    it('marks the group as closed when collapsed but kept mounted', () => {
      const { container } = render(() => (
        <Harness
          options={{ defaultExpandedKeys: ['docs'] }}
          treeProps={{ forceMount: true, transition: false }}
        />
      ))

      clickTrigger(item(container, 'docs'))
      const group = item(container, 'docs').querySelector('[data-slot="tree-content"]')!
      expect(group.hasAttribute('hidden')).toBe(true)
      expect(group.getAttribute('data-closed')).not.toBeNull()
      expect(group.hasAttribute('data-transition')).toBe(false)
    })

    it('omits height transition styles when transition is false', () => {
      const { container } = render(() => (
        <Harness options={{ defaultExpandedKeys: ['docs'] }} treeProps={{ transition: false }} />
      ))
      const group = item(container, 'docs').querySelector('[data-slot="tree-content"]')!
      expect(group.hasAttribute('data-expanded')).toBe(true)
      expect(group.hasAttribute('data-transition')).toBe(false)
    })

    it('omits height transition styles on default-expanded nested content', async () => {
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(64)
      const { container } = render(() => <Harness options={{ defaultExpandedKeys: ['docs'] }} />)
      await Promise.resolve()
      const group = item(container, 'docs').querySelector<HTMLElement>(
        '[data-slot="tree-content"]',
      )!
      expect(group.hasAttribute('data-expanded')).toBe(true)
      expect(group.hasAttribute('data-transition')).toBe(false)
      expect(group.style.height).toBe('auto')
      expect(group.style.animation).toBe('none')
    })

    it('keeps sibling items mounted when a nested branch expands', async () => {
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(64)
      const { container } = render(() => <Harness options={{ defaultExpandedKeys: ['src'] }} />)
      await Promise.resolve()
      const index = item(container, 'index.ts')
      const srcGroup = item(container, 'src').querySelector<HTMLElement>(
        '[data-slot="tree-content"]',
      )!

      expect(labels(container)).toEqual([
        'src',
        'components',
        'index.ts',
        'docs',
        'README.md',
        'LICENSE',
      ])
      expect(srcGroup.hasAttribute('data-transition')).toBe(false)
      expect(srcGroup.style.height).toBe('auto')

      fireEvent.click(item(container, 'components'))
      await Promise.resolve()

      expect(item(container, 'components').getAttribute('aria-expanded')).toBe('true')
      expect(item(container, 'index.ts')).toBe(index)
      expect(index.isConnected).toBe(true)
      expect(labels(container)).toEqual([
        'src',
        'components',
        'button.tsx',
        'checkbox.tsx',
        'index.ts',
        'docs',
        'README.md',
        'LICENSE',
      ])
      expect(srcGroup.hasAttribute('data-transition')).toBe(false)
      expect(srcGroup.style.height).toBe('auto')
      const nestedGroup = item(container, 'components').querySelector<HTMLElement>(
        '[data-slot="tree-content"]',
      )!
      expect(nestedGroup.hasAttribute('data-transition')).toBe(true)
      expect(nestedGroup.hasAttribute('data-expanded')).toBe(true)
      expect(nestedGroup.style.height).not.toBe('auto')
    })

    it('keeps a collapsed group ready for height motion', () => {
      const { container } = render(() => <Harness options={{ defaultExpandedKeys: ['src'] }} />)
      const group = item(container, 'components').querySelector<HTMLElement>(
        '[data-slot="tree-content"]',
      )!

      expect(group.hasAttribute('data-transition')).toBe(true)
      expect(group.hasAttribute('data-expanded')).toBe(false)
      expect(group.hasAttribute('data-closed')).toBe(true)
      expect(group.hasAttribute('hidden')).toBe(false)
    })

    it('keeps the group visually closed until nested content has been measured', () => {
      const { container } = render(() => <Harness />)

      clickTrigger(item(container, 'src'))
      const group = item(container, 'src').querySelector<HTMLElement>('[data-slot="tree-content"]')!
      expect(group.hasAttribute('data-transition')).toBe(true)
      expect(group.hasAttribute('data-expanded')).toBe(false)
      expect(group.hasAttribute('data-closed')).toBe(true)
    })

    it('enables height motion after a collapsed branch is measured', async () => {
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(64)
      const { container } = render(() => <Harness />)

      clickTrigger(item(container, 'src'))
      await Promise.resolve()
      const group = item(container, 'src').querySelector<HTMLElement>('[data-slot="tree-content"]')!
      expect(group.hasAttribute('data-expanded')).toBe(true)
      expect(group.hasAttribute('data-transition')).toBe(true)
      expect(group.hasAttribute('data-closed')).toBe(false)
      expect(group.style.height).not.toBe('auto')
    })

    it('clips the expanded group only while its height animation runs', async () => {
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(64)
      const { container } = render(() => <Harness />)

      clickTrigger(item(container, 'src'))
      await Promise.resolve()
      const group = item(container, 'src').querySelector<HTMLElement>('[data-slot="tree-content"]')!
      expect(group.hasAttribute('data-transitioning')).toBe(true)

      fireEvent.animationEnd(group.querySelector('[role="treeitem"]')!)
      expect(group.hasAttribute('data-transitioning')).toBe(true)
      fireEvent.animationEnd(group)
      expect(group.hasAttribute('data-transitioning')).toBe(false)
    })

    it('keeps a settled group at rest when its content height changes', async () => {
      const resizeCallbacks: Array<() => void> = []
      vi.stubGlobal('ResizeObserver', function ResizeObserver(callback: () => void) {
        resizeCallbacks.push(callback)
        return { observe: () => {}, disconnect: () => {} }
      })
      let height = 64
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => height)
      try {
        const { container } = render(() => <Harness />)
        clickTrigger(item(container, 'src'))
        await Promise.resolve()
        const group = item(container, 'src').querySelector<HTMLElement>(
          '[data-slot="tree-content"]',
        )!
        fireEvent.animationEnd(group)
        expect(group.hasAttribute('data-transitioning')).toBe(false)

        // A nested toggle resizes the list, which only updates the measured height.
        height = 96
        for (const callback of resizeCallbacks) {
          callback()
        }
        flush()
        expect(group.style.getPropertyValue('--mo-collapsible-content-height')).toBe('96px')
        expect(group.hasAttribute('data-transitioning')).toBe(false)
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it('expandAll, *, and expandTo do not expand disabled branches and collapseAll preserves them', () => {
      let tree!: TreeT.Instance<Node>
      const nodes: Array<Node> = [
        {
          id: 'enabled-branch',
          name: 'enabled-branch',
          children: [{ id: 'e1', name: 'e1' }],
        },
        {
          id: 'disabled-branch',
          name: 'disabled-branch',
          disabled: true,
          children: [{ id: 'd1', name: 'd1' }],
        },
      ]
      const { container } = render(() => (
        <Harness
          items={() => nodes}
          onTree={(val) => (tree = val)}
          options={{ defaultExpandedKeys: ['disabled-branch'] }}
        />
      ))

      flush(() => tree.expandAll())
      expect(tree.expandedKeys).toEqual(['disabled-branch', 'enabled-branch'])

      flush(() => tree.collapseAll())
      expect(tree.expandedKeys).toEqual(['disabled-branch'])

      const eb = item(container, 'enabled-branch')
      flush(() => eb.focus())
      press(eb, '*')
      expect(tree.expandedKeys).toEqual(['disabled-branch', 'enabled-branch'])

      flush(() => tree.collapseAll())
      flush(() => tree.expandTo('d1'))
      expect(tree.expandedKeys).toEqual(['disabled-branch'])
    })

    it('trigger click prevents default and does not stop propagation', () => {
      let tree!: TreeT.Instance<Node>
      let parentClickReceived = false
      const { container } = render(() => (
        <div onClick={() => (parentClickReceived = true)}>
          <Harness
            onTree={(val) => (tree = val)}
            options={{ selectionMode: 'single', expandOnClick: false }}
          />
        </div>
      ))

      const src = item(container, 'src')
      const srcTrigger = triggerOf(src)
      fireEvent.click(srcTrigger)

      expect(tree.expandedKeys).toContain('src')
      expect(tree.selectedKeys).toEqual([])
      expect(parentClickReceived).toBe(true)
    })
  })

  describe('keyboard', () => {
    function setup(options: Partial<TreeT.Options<Node>> = {}) {
      const screen = render(() => (
        <Harness options={{ defaultExpandedKeys: ['src', 'components'], ...options }} />
      ))
      return screen
    }

    it('uses a roving tab stop that starts at the first item', () => {
      const { container } = setup()

      const tabbable = Array.from(container.querySelectorAll('[role="treeitem"]')).filter(
        (element) => element.getAttribute('tabindex') === '0',
      )
      expect(tabbable.map((element) => element.getAttribute('aria-label'))).toEqual(['src'])

      flush(() => item(container, 'button.tsx').focus())
      expect(item(container, 'button.tsx').getAttribute('tabindex')).toBe('0')
      expect(item(container, 'src').getAttribute('tabindex')).toBe('-1')
    })

    it('moves focus with arrow keys, Home, and End while skipping disabled items', () => {
      const { container } = setup()
      const src = item(container, 'src')
      flush(() => src.focus())

      press(src, 'ArrowDown')
      expect(document.activeElement).toBe(item(container, 'components'))

      press(item(container, 'components'), 'ArrowDown')
      expect(document.activeElement).toBe(item(container, 'button.tsx'))

      press(item(container, 'button.tsx'), 'ArrowUp')
      expect(document.activeElement).toBe(item(container, 'components'))

      press(item(container, 'components'), 'End')
      expect(document.activeElement).toBe(item(container, 'README.md'))

      press(item(container, 'README.md'), 'Home')
      expect(document.activeElement).toBe(item(container, 'src'))
    })

    it('expands with ArrowRight, enters children, and collapses with ArrowLeft', () => {
      const { container } = render(() => <Harness />)
      const src = item(container, 'src')
      flush(() => src.focus())

      press(src, 'ArrowRight')
      expect(src.getAttribute('aria-expanded')).toBe('true')
      expect(document.activeElement).toBe(src)

      press(src, 'ArrowRight')
      expect(document.activeElement).toBe(item(container, 'components'))

      press(item(container, 'components'), 'ArrowLeft')
      expect(document.activeElement).toBe(item(container, 'src'))

      press(item(container, 'src'), 'ArrowLeft')
      expect(item(container, 'src').getAttribute('aria-expanded')).toBe('false')
    })

    it('swaps horizontal arrows in right-to-left locales', () => {
      const { container } = render(() => (
        <MoraineProvider dir="rtl">
          <Harness />
        </MoraineProvider>
      ))
      const src = item(container, 'src')
      flush(() => src.focus())

      press(src, 'ArrowRight')
      expect(src.getAttribute('aria-expanded')).toBe('false')
      press(src, 'ArrowLeft')
      expect(src.getAttribute('aria-expanded')).toBe('true')
    })

    it('keeps focus on the nearest visible ancestor when its subtree collapses', () => {
      const { container } = setup()
      flush(() => item(container, 'button.tsx').focus())

      clickTrigger(item(container, 'src'))
      expect(document.activeElement).toBe(item(container, 'src'))
      expect(item(container, 'src').getAttribute('tabindex')).toBe('0')
    })

    it('expands every sibling with *', () => {
      const { container } = render(() => <Harness />)
      const src = item(container, 'src')
      flush(() => src.focus())

      press(src, '*')
      expect(item(container, 'src').getAttribute('aria-expanded')).toBe('true')
      expect(item(container, 'docs').getAttribute('aria-expanded')).toBe('true')
    })

    it('moves to the next match while typing', () => {
      const { container } = setup()
      const src = item(container, 'src')
      flush(() => src.focus())

      press(src, 'r')
      expect(document.activeElement).toBe(item(container, 'README.md'))
    })

    it('does not run typeahead when disabled', () => {
      const { container } = setup({ typeahead: false })
      const src = item(container, 'src')
      flush(() => src.focus())

      press(src, 'r')
      expect(document.activeElement).toBe(src)
    })

    it('selects with Enter and also calls onAction when provided', () => {
      const onAction = vi.fn<(...args: Array<any>) => void>()
      const { container, unmount } = setup()
      const readme = item(container, 'README.md')
      flush(() => readme.focus())
      press(readme, 'Enter')
      expect(item(container, 'README.md').getAttribute('aria-selected')).toBe('true')
      unmount()

      const second = setup({ onAction })
      const index = item(second.container, 'index.ts')
      flush(() => index.focus())
      press(index, 'Enter')
      expect(onAction).toHaveBeenCalledTimes(1)
      expect(onAction.mock.calls[0]?.[0].key).toBe('index')
      expect(item(second.container, 'index.ts').getAttribute('aria-selected')).toBe('true')
    })

    it('ignores keys from nested items and interactive descendants', () => {
      const { container } = setup()
      flush(() => item(container, 'button.tsx').focus())

      press(item(container, 'button.tsx'), 'ArrowLeft')
      expect(document.activeElement).toBe(item(container, 'components'))
      expect(item(container, 'src').getAttribute('aria-expanded')).toBe('true')
    })

    it('ignores keyboard navigation during IME composition and keyCode 229', () => {
      const { container } = setup()
      const src = item(container, 'src')
      flush(() => src.focus())

      fireEvent.keyDown(src, { key: 'ArrowDown', isComposing: true })
      expect(document.activeElement).toBe(src)

      fireEvent.keyDown(src, { key: 'ArrowDown', keyCode: 229 })
      expect(document.activeElement).toBe(src)
    })

    it('skips disabled ancestors on Left arrow', () => {
      const nodes: Array<Node> = [
        {
          id: 'root',
          name: 'root',
          children: [
            {
              id: 'parent',
              name: 'parent',
              disabled: true,
              children: [{ id: 'child', name: 'child' }],
            },
          ],
        },
      ]
      const { container } = render(() => (
        <Harness items={() => nodes} options={{ defaultExpandedKeys: ['root', 'parent'] }} />
      ))
      const child = item(container, 'child')
      flush(() => child.focus())

      press(child, 'ArrowLeft')
      expect(document.activeElement).toBe(item(container, 'root'))
    })

    it('does not collapse, check, or activate disabled items from keyboard or focus', () => {
      let tree!: TreeT.Instance<Node>
      const onAction = vi.fn<(...args: Array<any>) => void>()
      const nodes: Array<Node> = [
        {
          id: 'branch',
          name: 'branch',
          disabled: true,
          children: [{ id: 'leaf', name: 'leaf' }],
        },
      ]
      const { container } = render(() => (
        <Harness
          items={() => nodes}
          onTree={(value) => (tree = value)}
          options={{ defaultExpandedKeys: ['branch'], checkable: true, onAction }}
        />
      ))
      const branch = item(container, 'branch')
      expect(branch.hasAttribute('tabindex')).toBe(false)

      fireEvent.mouseDown(branch.querySelector('[data-slot="tree-label"]')!)
      fireEvent.focusIn(branch)
      expect(tree.focusedKey).toBeUndefined()

      press(branch, 'ArrowLeft')
      press(branch, ' ')
      press(branch, 'Enter')
      expect(branch.getAttribute('aria-expanded')).toBe('true')
      expect(tree.checkedKeys).toEqual([])
      expect(onAction).not.toHaveBeenCalled()
    })

    it('clears focusedKey and isFocused when focus leaves the tree', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => (
        <>
          <Harness onTree={(value) => (tree = value)} />
          <button type="button">Outside</button>
        </>
      ))
      const src = item(container, 'src')
      flush(() => src.focus())
      expect(tree.focusedKey).toBe('src')
      expect(tree.getItem('src')?.focused).toBe(true)

      const outside = container.querySelector('button')!
      flush(() => outside.focus())
      fireEvent.focusOut(src, { relatedTarget: outside })
      expect(tree.focusedKey).toBeUndefined()
      expect(tree.getItem('src')?.focused).toBe(false)
      expect(src.getAttribute('tabindex')).toBe('0')
    })
  })

  describe('selection', () => {
    it('single selection replaces the selected item and reports changes', () => {
      const onSelectedKeysChange = vi.fn<(...args: Array<any>) => void>()
      const { container } = render(() => <Harness options={{ onSelectedKeysChange }} />)

      fireEvent.click(item(container, 'README.md'))
      fireEvent.click(item(container, 'src'))

      expect(onSelectedKeysChange).toHaveBeenNthCalledWith(1, ['readme'])
      expect(onSelectedKeysChange).toHaveBeenNthCalledWith(2, ['src'])
      expect(item(container, 'README.md').getAttribute('aria-selected')).toBe('false')
      expect(item(container, 'src').getAttribute('aria-selected')).toBe('true')
      expect(item(container, 'src').hasAttribute('data-selected')).toBe(true)
    })

    it('does not select disabled items', () => {
      const { container } = render(() => <Harness />)

      fireEvent.click(item(container, 'LICENSE'))
      expect(item(container, 'LICENSE').getAttribute('aria-selected')).toBe('false')
    })

    it('multiple selection supports ctrl toggle, shift ranges, and select all', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => (
        <Harness
          onTree={(value) => (tree = value)}
          options={{
            selectionMode: 'multiple',
            defaultExpandedKeys: ['docs'],
            expandOnClick: false,
          }}
        />
      ))

      fireEvent.click(item(container, 'src'))
      fireEvent.click(item(container, 'README.md'), { ctrlKey: true })
      expect(tree.selectedKeys).toEqual(['src', 'readme'])

      fireEvent.click(item(container, 'src'), { ctrlKey: true })
      expect(tree.selectedKeys).toEqual(['readme'])

      fireEvent.click(item(container, 'docs'))
      fireEvent.click(item(container, 'README.md'), { shiftKey: true })
      expect(tree.selectedKeys).toEqual(['docs', 'guide', 'readme'])

      flush(() => item(container, 'README.md').focus())
      press(item(container, 'README.md'), 'a', { ctrlKey: true })
      expect(tree.selectedKeys).toHaveLength(8)
      expect(tree.selectedKeys).not.toContain('license')

      flush(() => tree.clearSelection())
      expect(tree.selectedKeys).toEqual([])
    })

    it('extends the range with Shift+ArrowDown', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => (
        <Harness
          onTree={(value) => (tree = value)}
          options={{ selectionMode: 'multiple', expandOnClick: false }}
        />
      ))

      fireEvent.click(item(container, 'docs'))
      press(item(container, 'docs'), 'ArrowDown', { shiftKey: true })
      expect(tree.selectedKeys).toEqual(['docs', 'readme'])
    })

    it('supports controlled selection', () => {
      const [keys, setKeys] = createSignal<Array<string>>(['docs'])
      const { container } = render(() => (
        <Harness
          options={{
            get selectedKeys() {
              return keys()
            },
            onSelectedKeysChange: (next) => setKeys(next),
          }}
        />
      ))

      expect(item(container, 'docs').getAttribute('aria-selected')).toBe('true')
      fireEvent.click(item(container, 'README.md'))
      expect(untrack(keys)).toEqual(['readme'])
    })

    it('selectionMode none ignores clicks', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => (
        <Harness onTree={(value) => (tree = value)} options={{ selectionMode: 'none' }} />
      ))

      fireEvent.click(item(container, 'README.md'))
      expect(tree.selectedKeys).toEqual([])
    })

    it('shrinks the range toward anchor with Shift+ArrowUp and preserves rangeSnapshot', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => (
        <Harness
          onTree={(value) => (tree = value)}
          options={{
            selectionMode: 'multiple',
            defaultExpandedKeys: ['src'],
            expandOnClick: false,
          }}
        />
      ))

      fireEvent.click(item(container, 'docs'), { ctrlKey: true })
      expect(tree.selectedKeys).toEqual(['docs'])

      fireEvent.click(item(container, 'components'), { ctrlKey: true })
      expect(tree.selectedKeys).toEqual(['docs', 'components'])

      press(item(container, 'components'), 'ArrowDown', { shiftKey: true })
      expect(tree.selectedKeys).toEqual(['docs', 'components', 'index'])

      press(item(container, 'index.ts'), 'ArrowUp', { shiftKey: true })
      expect(tree.selectedKeys).toEqual(['docs', 'components'])
      expect(tree.selectedKeys).not.toContain('index')
    })

    it('skips disabled nodes in range selection and does not resurrect ctrl-deselected items', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => (
        <Harness
          onTree={(value) => (tree = value)}
          options={{
            selectionMode: 'multiple',
            defaultExpandedKeys: ['docs'],
            expandOnClick: false,
          }}
        />
      ))

      fireEvent.click(item(container, 'src'))
      fireEvent.click(item(container, 'docs'), { ctrlKey: true })
      fireEvent.click(item(container, 'src'), { ctrlKey: true })
      expect(tree.selectedKeys).toEqual(['docs'])

      fireEvent.click(item(container, 'README.md'), { shiftKey: true })
      expect(tree.selectedKeys).toEqual(['docs', 'src', 'guide', 'readme'])

      fireEvent.click(item(container, 'README.md'))
      fireEvent.click(item(container, 'docs'), { ctrlKey: true })
      fireEvent.click(item(container, 'README.md'), { ctrlKey: true })
      expect(tree.selectedKeys).toEqual(['docs'])

      fireEvent.click(item(container, 'guide.md'), { shiftKey: true })
      expect(tree.selectedKeys).toEqual(['docs', 'guide', 'readme'])

      fireEvent.click(item(container, 'src'))
      fireEvent.click(item(container, 'README.md'), { ctrlKey: true })
      fireEvent.click(item(container, 'src'), { ctrlKey: true })
      expect(tree.selectedKeys).toEqual(['readme'])

      fireEvent.click(item(container, 'docs'), { shiftKey: true })
      expect(tree.selectedKeys).toEqual(['readme', 'src', 'docs'])
      expect(tree.selectedKeys).not.toContain('guide')

      fireEvent.click(item(container, 'README.md'))
      fireEvent.click(item(container, 'LICENSE'), { shiftKey: true })
      expect(tree.selectedKeys).toEqual(['readme'])
      expect(tree.selectedKeys).not.toContain('license')
    })
  })

  describe('checking', () => {
    function CheckableHarness(props: { onTree?: (tree: TreeT.Instance<Node>) => void }) {
      return (
        <Harness
          onTree={props.onTree}
          options={{ checkable: true, defaultExpandedKeys: ['src', 'components'] }}
        />
      )
    }

    it('cascades checks down and derives indeterminate states upward', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => <CheckableHarness onTree={(value) => (tree = value)} />)
      expect(container.querySelectorAll('[data-slot="tree-checkbox"]').length).toBeGreaterThan(0)

      flush(() => tree.check('button'))
      expect(tree.getItem('button')?.checkedState).toBe('checked')
      expect(tree.getItem('components')?.checkedState).toBe('indeterminate')
      expect(tree.getItem('src')?.checkedState).toBe('indeterminate')

      flush(() => tree.check('checkbox'))
      expect(tree.getItem('components')?.checkedState).toBe('checked')
      expect(tree.getItem('src')?.checkedState).toBe('indeterminate')

      flush(() => tree.check('index'))
      expect(tree.getItem('src')?.checkedState).toBe('checked')
      expect(tree.checkedKeys).toEqual(
        expect.arrayContaining(['src', 'components', 'button', 'checkbox', 'index']),
      )

      flush(() => tree.uncheck('components'))
      expect(tree.getItem('button')?.checkedState).toBe('unchecked')
      expect(tree.getItem('src')?.checkedState).toBe('indeterminate')
      expect(tree.checkedKeys).toEqual(['index'])
    })

    it('toggles a branch from an indeterminate state to checked', () => {
      let tree!: TreeT.Instance<Node>
      render(() => <CheckableHarness onTree={(value) => (tree = value)} />)

      flush(() => tree.check('button'))
      flush(() => tree.toggleCheck('components'))
      expect(tree.getItem('components')?.checkedState).toBe('checked')
      flush(() => tree.toggleCheck('components'))
      expect(tree.getItem('components')?.checkedState).toBe('unchecked')
    })

    it('binds the check state through ItemCheckbox and keeps it out of the tab order', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => (
        <Harness
          onTree={(value) => (tree = value)}
          options={{ checkable: true, defaultExpandedKeys: ['src', 'components'] }}
          treeProps={{
            itemRender: (context) => (
              <tree.Item item={context}>
                <tree.ItemCheckbox />
                <tree.ItemLabel />
              </tree.Item>
            ),
          }}
        />
      ))

      const control = container.querySelector<HTMLElement>('[data-slot="tree-checkbox"]')!
      expect(control.getAttribute('tabindex')).toBe('-1')
      expect(control.getAttribute('aria-hidden')).toBe('true')

      fireEvent.click(control)
      expect(tree.getItem('src')?.checkedState).toBe('checked')
      expect(control.hasAttribute('data-checked')).toBe(true)
      expect(tree.getItem('button')?.checkedState).toBe('checked')
    })

    it('itemCheckbox composes its onClick handler and can cancel the toggle', () => {
      let tree!: TreeT.Instance<Node>
      const onClick = vi.fn<(event: MouseEvent) => any>((event) => event.preventDefault())
      const { container } = render(() => (
        <Harness
          onTree={(value) => (tree = value)}
          options={{ checkable: true }}
          treeProps={{
            size: 'lg',
            itemRender: (context) => (
              <tree.Item item={context}>
                <tree.ItemCheckbox onClick={onClick} />
                <tree.ItemLabel />
              </tree.Item>
            ),
          }}
        />
      ))

      const control = container.querySelector<HTMLElement>('[data-slot="tree-checkbox"]')!

      fireEvent.click(control)
      expect(onClick).toHaveBeenCalledTimes(1)
      expect(tree.getItem('src')?.checkedState).toBe('unchecked')
    })

    it('checkedKeys matches onCheckedKeysChange for keys of unloaded items', () => {
      let tree!: TreeT.Instance<Node>
      const onCheckedKeysChange = vi.fn<(...args: Array<any>) => void>()
      render(() => (
        <Harness
          onTree={(value) => (tree = value)}
          options={{ checkable: true, defaultCheckedKeys: ['not-loaded'], onCheckedKeysChange }}
        />
      ))

      expect(tree.checkedKeys).toContain('not-loaded')
      flush(() => tree.check('readme'))
      expect(onCheckedKeysChange).toHaveBeenLastCalledWith(tree.checkedKeys)
      expect(tree.checkedKeys).toEqual(expect.arrayContaining(['readme', 'not-loaded']))
    })

    it('exposes aria-checked on treeitems and toggles with Space', () => {
      const { container } = render(() => (
        <Harness options={{ checkable: true, defaultExpandedKeys: ['docs'] }} />
      ))
      const docs = item(container, 'docs')
      flush(() => docs.focus())

      expect(docs.getAttribute('aria-checked')).toBe('false')
      press(docs, ' ')
      expect(item(container, 'docs').getAttribute('aria-checked')).toBe('true')
      expect(item(container, 'guide.md').getAttribute('aria-checked')).toBe('true')
      expect(item(container, 'docs').hasAttribute('data-checked')).toBe(true)
    })

    it('renders the default checkbox in the row when checkable', () => {
      const { container } = render(() => <Harness options={{ checkable: true }} />)
      expect(container.querySelectorAll('[data-slot="tree-checkbox"]')).toHaveLength(4)
    })

    it('does not cascade when checkCascade is false', () => {
      let tree!: TreeT.Instance<Node>
      render(() => (
        <Harness
          onTree={(value) => (tree = value)}
          options={{ checkable: true, checkCascade: false }}
        />
      ))

      flush(() => tree.check('docs'))
      expect(tree.getItem('docs')?.checkedState).toBe('checked')
      expect(tree.getItem('guide')?.checkedState).toBe('unchecked')
    })

    it('reports checked keys changes and ignores disabled items in check and cascade', () => {
      const onCheckedKeysChange = vi.fn<(...args: Array<any>) => void>()
      let tree!: TreeT.Instance<Node>
      const nodes: Array<Node> = [
        {
          id: 'folder',
          name: 'folder',
          children: [
            { id: 'active', name: 'active' },
            { id: 'locked', name: 'locked', disabled: true },
          ],
        },
        { id: 'readme', name: 'README.md' },
        { id: 'license', name: 'LICENSE', disabled: true },
      ]
      render(() => (
        <Harness
          items={() => nodes}
          onTree={(value) => (tree = value)}
          options={{ checkable: true, onCheckedKeysChange }}
        />
      ))

      flush(() => tree.check('license'))
      expect(tree.checkedKeys).toEqual([])
      expect(onCheckedKeysChange).not.toHaveBeenCalled()

      flush(() => tree.check('folder'))
      expect(tree.checkedKeys).toEqual(['folder', 'active'])
      expect(tree.getItem('locked')?.checkedState).toBe('unchecked')
      expect(tree.getItem('folder')?.checkedState).toBe('checked')

      flush(() => tree.check('readme'))
      expect(onCheckedKeysChange).toHaveBeenLastCalledWith(['folder', 'active', 'readme'])
    })
  })

  describe('async loading', () => {
    interface LazyNode {
      id: string
      name: string
      lazy?: boolean
      children?: Array<LazyNode>
    }

    function LazyHarness(props: {
      loadChildren: (node: LazyNode) => Promise<ReadonlyArray<LazyNode>>
      onTree?: (tree: TreeT.Instance<LazyNode>) => void
      options?: Partial<TreeT.Options<LazyNode>>
    }) {
      const options = merge(
        {
          items: () => [
            { id: 'remote', name: 'remote', lazy: true },
            { id: 'file', name: 'file.txt' },
          ],
          getKey: (node: LazyNode) => node.id,
          getChildren: (node: LazyNode) => node.children,
          getItemLabel: (node: LazyNode) => node.name,
          isLeaf: (node: LazyNode) => !node.lazy && !node.children,
          loadChildren: untrack(() => props.loadChildren),
        },
        untrack(() => props.options),
      )
      const tree = createTree<LazyNode>(options)
      untrack(() => props.onTree?.(tree))
      return <tree.Tree aria-label="Remote" />
    }

    it('treats unloaded items as branches and loads them on expand', async () => {
      let resolve!: (children: Array<LazyNode>) => void
      const loadChildren = vi.fn<() => any>(
        () =>
          new Promise<Array<LazyNode>>((done) => {
            resolve = done
          }),
      )
      const onLoadChildrenSuccess = vi.fn<(...args: Array<any>) => void>()
      const { container } = render(() => (
        <LazyHarness loadChildren={loadChildren} options={{ onLoadChildrenSuccess }} />
      ))
      const remote = item(container, 'remote')
      expect(remote.getAttribute('aria-expanded')).toBe('false')
      expect(item(container, 'file.txt').hasAttribute('aria-expanded')).toBe(false)

      clickTrigger(remote)
      expect(loadChildren).toHaveBeenCalledTimes(1)
      expect(item(container, 'remote').getAttribute('aria-busy')).toBe('true')
      expect(item(container, 'remote').getAttribute('aria-expanded')).toBe('false')

      clickTrigger(item(container, 'remote'))
      expect(loadChildren).toHaveBeenCalledTimes(1)

      resolve([{ id: 'child', name: 'child.txt' }])
      await waitFor(() =>
        expect(item(container, 'remote').getAttribute('aria-expanded')).toBe('true'),
      )
      expect(item(container, 'remote').hasAttribute('aria-busy')).toBe(false)
      expect(item(container, 'child.txt').getAttribute('aria-level')).toBe('2')
      expect(onLoadChildrenSuccess).toHaveBeenCalledTimes(1)
    })

    it('reports load failures and stays collapsed', async () => {
      const error = new Error('offline')
      const onLoadChildrenError = vi.fn<(...args: Array<any>) => void>()
      const { container } = render(() => (
        <LazyHarness loadChildren={() => Promise.reject(error)} options={{ onLoadChildrenError }} />
      ))

      clickTrigger(item(container, 'remote'))
      await waitFor(() => expect(onLoadChildrenError).toHaveBeenCalledTimes(1))
      expect(onLoadChildrenError.mock.calls[0]?.[0].error).toBe(error)
      expect(item(container, 'remote').getAttribute('aria-expanded')).toBe('false')
      expect(item(container, 'remote').hasAttribute('aria-busy')).toBe(false)
    })

    it('loads children of branches expanded by default', async () => {
      const loadChildren = vi.fn<() => any>(async () => [{ id: 'child', name: 'child.txt' }])
      const { container } = render(() => (
        <LazyHarness loadChildren={loadChildren} options={{ defaultExpandedKeys: ['remote'] }} />
      ))

      await waitFor(() => expect(item(container, 'child.txt')).toBeTruthy())
      expect(loadChildren).toHaveBeenCalledTimes(1)
    })

    it('checked branches pass their state to lazily loaded children', async () => {
      let tree!: TreeT.Instance<LazyNode>
      const loadChildren = () => Promise.resolve([{ id: 'child', name: 'child.txt' }])
      const { container } = render(() => (
        <LazyHarness
          onTree={(value) => (tree = value)}
          loadChildren={loadChildren}
          options={{ checkable: true, defaultCheckedKeys: ['remote'] }}
        />
      ))

      flush(() => tree.expand('remote'))
      await waitFor(() => expect(item(container, 'child.txt')).toBeTruthy())
      expect(tree.getItem('child')?.checkedState).toBe('checked')
    })

    it('collapses lazy branches expanded in bulk when loading fails', async () => {
      let tree!: TreeT.Instance<LazyNode>
      const onLoadChildrenError = vi.fn<(...args: Array<any>) => void>()
      const { container } = render(() => (
        <LazyHarness
          onTree={(value) => (tree = value)}
          loadChildren={() => Promise.reject(new Error('offline'))}
          options={{ onLoadChildrenError }}
        />
      ))

      flush(() => tree.expandAll())
      await waitFor(() => expect(onLoadChildrenError).toHaveBeenCalledTimes(1))
      await waitFor(() =>
        expect(item(container, 'remote').getAttribute('aria-expanded')).toBe('false'),
      )
      expect(tree.expandedKeys).toEqual([])
    })

    it('drops cached lazy children when a key gets a new source item', async () => {
      const [items, setItems] = createSignal<ReadonlyArray<LazyNode>>([
        { id: 'remote', name: 'remote', lazy: true },
      ])
      const loadChildren = vi.fn<(node: LazyNode) => any>((node) =>
        Promise.resolve([{ id: `${node.name}-child`, name: `${node.name}.txt` }]),
      )
      const { container } = render(() => (
        <LazyHarness
          loadChildren={loadChildren}
          options={{ items, defaultExpandedKeys: ['remote'] }}
        />
      ))

      await waitFor(() => expect(labels(container)).toEqual(['remote', 'remote.txt']))
      flush(() => setItems([{ id: 'remote', name: 'replaced', lazy: true }]))
      await waitFor(() => expect(labels(container)).toEqual(['replaced', 'replaced.txt']))
      expect(loadChildren).toHaveBeenCalledTimes(2)
    })

    it('prefers getChildren over cached lazy children when items update', async () => {
      const [items, setItems] = createSignal<ReadonlyArray<LazyNode>>([
        { id: 'remote', name: 'remote', lazy: true },
      ])
      const loadChildren = () => Promise.resolve([{ id: 'loaded', name: 'loaded.txt' }])
      const { container } = render(() => (
        <LazyHarness
          loadChildren={loadChildren}
          options={{ items, defaultExpandedKeys: ['remote'] }}
        />
      ))

      await waitFor(() => expect(labels(container)).toEqual(['remote', 'loaded.txt']))
      flush(() =>
        setItems([
          { id: 'remote', name: 'remote', children: [{ id: 'fresh', name: 'fresh.txt' }] },
        ]),
      )
      expect(labels(container)).toEqual(['remote', 'fresh.txt'])
    })
  })

  describe('rendering', () => {
    it('renders actionRender inside a trailing action slot that never selects the item', () => {
      const onAction = vi.fn<(...args: Array<any>) => void>()
      const { container } = render(() => (
        <Harness
          options={{ selectionMode: 'single' }}
          treeProps={{
            actionRender: (context) => (
              <button type="button" onClick={() => onAction(context.key)}>
                Delete
              </button>
            ),
          }}
        />
      ))
      const readme = item(container, 'README.md')
      const row = readme.querySelector<HTMLElement>('[data-slot="tree-row"]')!
      const action = row.lastElementChild as HTMLElement
      expect(action.dataset.slot).toBe('tree-action')

      const button = action.querySelector('button')!
      expect(fireEvent.mouseDown(button)).toBe(true)
      fireEvent.click(button)
      fireEvent.click(action)
      expect(onAction).toHaveBeenCalledWith('readme')
      expect(readme.getAttribute('aria-selected')).toBe('false')
    })

    it('composes tree.ItemAction in custom items', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => (
        <Harness
          onTree={(value) => (tree = value)}
          treeProps={{
            itemRender: (context) => (
              <tree.Item item={context}>
                <tree.ItemLabel />
                <tree.ItemAction class="custom-action">more</tree.ItemAction>
              </tree.Item>
            ),
          }}
        />
      ))
      const action = item(container, 'src').querySelector('[data-slot="tree-action"]')!
      expect(action.textContent).toBe('more')
      expect(action.className).toContain('custom-action')
    })

    it('supports custom item renderers composed from bound parts', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => (
        <Harness
          onTree={(value) => (tree = value)}
          options={{ defaultExpandedKeys: ['docs'] }}
          treeProps={{
            itemRender: (context) => (
              <tree.Item item={context}>
                <tree.ItemLabel>{context.label.toUpperCase()}</tree.ItemLabel>
              </tree.Item>
            ),
          }}
        />
      ))

      expect(container.querySelector('[data-slot="tree-label"]')?.textContent).toBe('SRC')
      expect(container.querySelector('[data-slot="tree-trigger"]')).toBeNull()
      expect(labels(container)).toContain('guide.md')
    })

    it('renders a trigger without a prefix icon by default', () => {
      const { container } = render(() => <Harness />)

      expect(container.querySelector('[data-slot="tree-trigger"]')).not.toBeNull()
      expect(container.querySelector('[data-slot="tree-icon"]')).toBeNull()
    })

    it('applies trigger icons, variants, and slot classes', () => {
      let tree!: TreeT.Instance<Node>
      const { container, getByRole } = render(() => (
        <Harness
          onTree={(value) => (tree = value)}
          options={{ defaultExpandedKeys: ['docs'] }}
          treeProps={{
            size: 'lg',
            variant: 'solid',
            expandIcon: 'icon-search',
            classes: { row: 'custom-row' },
            class: 'custom-root',
            itemRender: (context) => (
              <tree.Item item={context}>
                <tree.ItemTrigger />
                <tree.ItemIcon icon={context.hasChildren ? 'icon-folder' : 'icon-file'} />
                <tree.ItemLabel />
              </tree.Item>
            ),
          }}
        />
      ))

      expect(getByRole('tree').className).toContain('custom-root')
      const row = item(container, 'docs').querySelector('[data-slot="tree-row"]')
      expect(row?.className).toContain('custom-row')
      expect(
        item(container, 'docs').querySelector('[data-slot="tree-trigger-icon"]')?.className,
      ).toContain('icon-search')
      expect(item(container, 'docs').querySelector('[data-slot="tree-icon"]')?.className).toContain(
        'icon-folder',
      )
      expect(
        item(container, 'README.md').querySelector('[data-slot="tree-icon"]')?.className,
      ).toContain('icon-file')
    })

    it('renders trees as lists', () => {
      const { container, getByRole } = render(() => (
        <Harness options={{ defaultExpandedKeys: ['src'] }} />
      ))

      expect(getByRole('tree').tagName).toBe('UL')
      expect(item(container, 'src').tagName).toBe('LI')
      const group = item(container, 'src').querySelector('[role="group"]')!
      expect(group.tagName).toBe('UL')
      expect(group.parentElement?.getAttribute('data-slot')).toBe('tree-content')
      expect(item(container, 'components').parentElement).toBe(group)
    })

    it('sets the nesting level variable on every item', () => {
      const { container } = render(() => <Harness options={{ defaultExpandedKeys: ['src'] }} />)

      expect(item(container, 'src').style.getPropertyValue('--mo-tree-level')).toBe('0')
      expect(item(container, 'components').style.getPropertyValue('--mo-tree-level')).toBe('1')
    })

    it('lets tree.Tree style override geometry for every item', () => {
      const { container, getByRole } = render(() => (
        <Harness
          options={{ defaultExpandedKeys: ['src'] }}
          treeProps={{
            size: 'sm',
            style: {
              '--mo-tree-indent': '2rem',
              '--mo-tree-gap': '1rem',
              '--mo-tree-gutter': '0px',
              '--mo-tree-pad': '1rem',
            },
          }}
        />
      ))

      const root = getByRole('tree').style
      expect(root.getPropertyValue('--mo-tree-indent')).toBe('2rem')
      expect(root.getPropertyValue('--mo-tree-gap')).toBe('1rem')
      expect(root.getPropertyValue('--mo-tree-gutter')).toBe('0px')
      expect(root.getPropertyValue('--mo-tree-pad')).toBe('1rem')
      const element = item(container, 'components')
      expect(element.style.getPropertyValue('--mo-tree-level')).toBe('1')
      for (const name of ['indent', 'gap', 'gutter', 'pad']) {
        expect(element.style.getPropertyValue(`--mo-tree-${name}`)).toBe('')
        expect(
          element
            .querySelector<HTMLElement>('[data-slot="tree-content"]')
            ?.style.getPropertyValue(`--mo-tree-${name}`),
        ).toBe('')
      }
    })

    it('renders one hidden guide per ancestor level inside the row', () => {
      const { container } = render(() => (
        <Harness options={{ defaultExpandedKeys: ['src', 'components'] }} />
      ))

      expect(guides(item(container, 'src'))).toHaveLength(0)
      expect(guides(item(container, 'components'))).toHaveLength(1)
      expect(guides(item(container, 'button.tsx'))).toHaveLength(2)

      const list = guideList(item(container, 'button.tsx'))!
      expect(list.getAttribute('aria-hidden')).toBe('true')
      expect(list.parentElement?.getAttribute('data-slot')).toBe('tree-row')
      expect(item(container, 'button.tsx').getAttribute('aria-label')).toBe('button.tsx')
    })

    it('toggles indent guides with the indentGuide variant', () => {
      const [indentGuide, setIndentGuide] = createSignal<boolean | undefined>(undefined)
      const { container } = render(() => (
        <Harness
          options={{ defaultExpandedKeys: ['docs'] }}
          treeProps={{
            get indentGuide() {
              return indentGuide()
            },
          }}
        />
      ))

      expect(guides(item(container, 'guide.md'))).toHaveLength(1)

      flush(() => setIndentGuide(false))
      expect(container.querySelector('[data-slot="tree-guides"]')).toBeNull()

      flush(() => setIndentGuide(true))
      expect(guides(item(container, 'guide.md'))).toHaveLength(1)
    })

    it('applies classes.guide to every guide', () => {
      const { container } = render(() => (
        <Harness
          options={{ defaultExpandedKeys: ['src', 'components'] }}
          treeProps={{ classes: { guide: 'border-red-500' } }}
        />
      ))

      const rendered = container.querySelectorAll('[data-slot="tree-guide"]')
      expect(rendered.length).toBeGreaterThan(0)
      for (const guide of rendered) {
        expect(guide.className).toContain('border-red-500')
      }
    })

    it('renders item data attributes for state', () => {
      const { container } = render(() => <Harness options={{ defaultExpandedKeys: ['docs'] }} />)

      expect(item(container, 'docs').hasAttribute('data-expanded')).toBe(true)
      expect(item(container, 'README.md').hasAttribute('data-leaf')).toBe(true)
      expect(item(container, 'LICENSE').hasAttribute('data-disabled')).toBe(true)
    })

    it('keeps item handles stable across rerenders', () => {
      let tree!: TreeT.Instance<Node>
      const [items, setItems] = createSignal<ReadonlyArray<Node>>(DATA)
      render(() => <Harness items={items} onTree={(value) => (tree = value)} />)

      const before = tree.getItem('docs')
      flush(() => setItems([...DATA]))
      expect(tree.getItem('docs')).toBe(before)
    })

    it('renders every row through For without keys colliding', () => {
      const { container } = render(() => (
        <Harness
          items={() => [
            { id: 'a', name: 'a' },
            { id: 'a', name: 'duplicate' },
          ]}
        />
      ))
      expect(labels(container)).toEqual(['a'])
    })
  })

  describe('virtual mode', () => {
    const MANY: Array<Node> = Array.from({ length: 200 }, (_, index) => ({
      id: `file-${index}`,
      name: `file-${index}`,
    }))

    function createVirtualTreeProps(overscan = 8): Partial<TreeT.Props<Node>> {
      const virtualizer = createListVirtualizer<TreeT.ItemInstance<Node>>({
        estimateSize: () => 32,
        getItemKey: (entry) => entry.key,
        overscan,
      })
      return {
        virtualizer,
        class: 'h-[320px] overflow-auto',
        style: { height: '320px' },
      }
    }

    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(240)
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(32)
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('renders a windowed flat list with aria positions', async () => {
      const treeProps = createVirtualTreeProps(2)
      const { container, getByRole } = render(() => (
        <Harness items={() => MANY} treeProps={treeProps} />
      ))

      await waitFor(() =>
        expect(container.querySelectorAll('[role="treeitem"]').length).toBeGreaterThan(0),
      )
      const rendered = container.querySelectorAll('[role="treeitem"]')
      expect(rendered.length).toBeLessThan(MANY.length)
      expect(rendered[0]?.getAttribute('aria-setsize')).toBe('200')
      expect(rendered[0]?.getAttribute('aria-posinset')).toBe('1')
      expect(rendered[0]?.getAttribute('data-index')).toBe('0')
      expect(container.querySelector('[role="group"]')).toBeNull()
      expect(container.querySelector('[data-slot="tree-virtual-container"]')).toBeNull()
      expect(getByRole('tree').className).toContain('overflow-auto')
    })

    it('flattens expanded branches into the virtual list', async () => {
      const treeProps = createVirtualTreeProps()
      const { container } = render(() => (
        <Harness options={{ defaultExpandedKeys: ['src'] }} treeProps={treeProps} />
      ))

      await waitFor(() => expect(labels(container)).toContain('components'))
      expect(item(container, 'components').getAttribute('aria-level')).toBe('2')
      expect(item(container, 'components').parentElement?.closest('[role="group"]')).toBeNull()
    })

    it('renders indent guides on flattened rows', async () => {
      const treeProps = createVirtualTreeProps()
      const { container } = render(() => (
        <Harness options={{ defaultExpandedKeys: ['src', 'components'] }} treeProps={treeProps} />
      ))

      await waitFor(() => expect(labels(container)).toContain('button.tsx'))
      expect(guides(item(container, 'src'))).toHaveLength(0)
      expect(guides(item(container, 'components'))).toHaveLength(1)
      expect(guides(item(container, 'button.tsx'))).toHaveLength(2)
    })

    it('collapses a flattened branch back out of the virtual list', async () => {
      const treeProps = createVirtualTreeProps()
      const { container } = render(() => (
        <Harness options={{ defaultExpandedKeys: ['src'] }} treeProps={treeProps} />
      ))
      await waitFor(() => expect(labels(container)).toContain('components'))

      clickTrigger(item(container, 'src'))
      await waitFor(() => {
        expect(item(container, 'src').getAttribute('aria-expanded')).toBe('false')
        expect(labels(container)).not.toContain('components')
      })
    })

    it('keeps keyboard navigation and selection working', async () => {
      const treeProps = createVirtualTreeProps()
      const { container } = render(() => <Harness items={() => MANY} treeProps={treeProps} />)
      await waitFor(() => expect(labels(container)).toContain('file-0'))

      const first = item(container, 'file-0')
      flush(() => first.focus())
      press(first, 'ArrowDown')
      await waitFor(() => expect(document.activeElement).toBe(item(container, 'file-1')))

      fireEvent.click(item(container, 'file-1'))
      expect(item(container, 'file-1').getAttribute('aria-selected')).toBe('true')
    })

    it('focusing an item outside the window updates focusedKey while keeping a mounted tab stop', async () => {
      let tree!: TreeT.Instance<Node>
      const treeProps = createVirtualTreeProps()
      const { container } = render(() => (
        <Harness items={() => MANY} onTree={(value) => (tree = value)} treeProps={treeProps} />
      ))
      await waitFor(() => expect(labels(container)).toContain('file-0'))

      flush(() => tree.focus('file-150'))
      expect(tree.focusedKey).toBe('file-150')
      expect(item(container, 'file-0').getAttribute('tabindex')).toBe('0')
    })

    it('lists every item in the instance while rendering a subset', async () => {
      let tree!: TreeT.Instance<Node>
      const treeProps = createVirtualTreeProps()
      const { container } = render(() => (
        <Harness items={() => MANY} onTree={(value) => (tree = value)} treeProps={treeProps} />
      ))
      await waitFor(() =>
        expect(container.querySelectorAll('[role="treeitem"]').length).toBeGreaterThan(0),
      )

      expect(tree.flattenedItems).toHaveLength(MANY.length)
    })
  })

  describe('for compatibility', () => {
    it('item instances can be rendered by consumers directly', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => (
        <>
          <Harness onTree={(value) => (tree = value)} />
          <ul data-testid="outside">
            <For each={tree.flattenedItems}>{(entry) => <li>{entry.label}</li>}</For>
          </ul>
        </>
      ))

      expect(container.querySelectorAll('[data-testid="outside"] li')).toHaveLength(4)
    })

    it('allows clicking and focusing text inputs inside tree items without suppressing mousedown', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => (
        <Harness
          onTree={(value) => (tree = value)}
          treeProps={{
            itemRender: (context) => (
              <tree.Item item={context}>
                <tree.ItemTrigger />
                <tree.ItemLabel />
                <input type="text" data-testid={`input-${context.key}`} />
              </tree.Item>
            ),
          }}
        />
      ))

      const textInput = container.querySelector<HTMLInputElement>('[data-testid="input-readme"]')!
      const mousedownEvent = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
      textInput.dispatchEvent(mousedownEvent)

      expect(mousedownEvent.defaultPrevented).toBe(false)
      expect(tree.selectedKeys).toEqual([])
    })

    it('applies data attributes before rest and retains roving tabstop and checked state', () => {
      let tree!: TreeT.Instance<Node>
      const { container } = render(() => (
        <Harness
          options={{ checkable: true, defaultCheckedKeys: ['readme'] }}
          onTree={(value) => (tree = value)}
          treeProps={{
            itemRender: (context) => (
              <tree.Item
                item={context}
                data-testid={`custom-${context.key}`}
                tabindex={99}
                aria-checked={'false'}
              >
                <tree.ItemTrigger data-testid={`trigger-${context.key}`} />
                <tree.ItemLabel />
              </tree.Item>
            ),
          }}
        />
      ))

      const readme = container.querySelector<HTMLElement>('[data-testid="custom-readme"]')!
      expect(readme.getAttribute('data-slot')).toBe('tree-item')
      expect(readme.hasAttribute('data-leaf')).toBe(true)
      expect(readme.getAttribute('data-checked')).toBe('')
      // tabIndex and aria-checked from rest do not overwrite roving tabstop or checked state
      expect(readme.getAttribute('tabindex')).toBe('-1')
      expect(readme.getAttribute('aria-checked')).toBe('true')
    })
  })
})
