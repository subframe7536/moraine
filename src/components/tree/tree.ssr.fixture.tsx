import { renderToString } from '@solidjs/web'

import { createTree } from './tree'
interface Node {
  id: string
  name: string
  children?: Array<Node>
}

const DATA: Array<Node> = [
  {
    id: 'src',
    name: 'src',
    children: [
      { id: 'index', name: 'index.ts' },
      { id: 'tree', name: 'tree.tsx' },
    ],
  },
  { id: 'docs', name: 'docs', children: [{ id: 'guide', name: 'guide.md' }] },
  { id: 'readme', name: 'README.md' },
]

export function TreeHydrationFixture(props: { checkable?: boolean }) {
  const tree = createTree<Node>({
    items: () => DATA,
    getKey: (node) => node.id,
    getChildren: (node) => node.children,
    getItemLabel: (node) => node.name,
    defaultExpandedKeys: ['src'],
    defaultSelectedKeys: ['readme'],
    get checkable() {
      return props.checkable
    },
  })

  return <tree.Tree aria-label="Files" />
}

export function renderTreeFixture(): string {
  return renderToString(() => <TreeHydrationFixture />)
}

export function renderCheckableTreeFixture(): string {
  return renderToString(() => <TreeHydrationFixture checkable />)
}

export function TreeStateFixture() {
  const tree = createTree<Node>({
    items: () => DATA,
    getKey: (node) => node.id,
    getChildren: (node) => node.children,
    getItemLabel: (node) => node.name,
    defaultExpandedKeys: ['src'],
    defaultSelectedKeys: ['readme'],
    checkable: true,
    defaultCheckedKeys: ['index'],
  })

  return (
    <>
      <tree.Tree aria-label="Files" />
      <output data-testid="expanded">{tree.expandedKeys.join(',')}</output>
      <output data-testid="selected">{tree.selectedKeys.join(',')}</output>
      <output data-testid="checked">{tree.checkedKeys.join(',')}</output>
    </>
  )
}

export function renderTreeStateFixture(): string {
  return renderToString(() => <TreeStateFixture />)
}
