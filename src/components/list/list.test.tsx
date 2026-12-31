import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { For, createEffect, createSignal, flush, onCleanup } from 'solid-js'
import { describe, expect, vi, it } from 'vitest'

import { collectSolidDiagnostics } from '../../test-util/solid-diagnostics'
import { measuredRows, scrollViewport } from '../../test-util/virtualizer-layout'
import { createListVirtualizer } from '../../virtualizer'
import type { VirtualRenderProps } from '../../virtualizer/virtualizer.types'

import { List } from './list'
describe('list', () => {
  it('renders fixed content from an item component', () => {
    const screen = render(() => (
      <List items={['ignored']} itemRender={() => <li>Static item</li>} />
    ))

    expect(screen.getByRole('list').textContent).toBe('Static item')
  })

  it('keeps keyed rows and reactive indexes across reorders, then disposes removed rows', () => {
    const [items, setItems] = createSignal(['Alpha', 'Beta'])
    const disposed: Array<string> = []
    const screen = render(() => (
      <List
        items={items()}
        itemRender={(context) => {
          onCleanup(() => disposed.push(context.item))
          return (
            <li>
              {context.index}: {context.item}
            </li>
          )
        }}
      />
    ))
    const list = screen.getByRole('list')
    const rows = Array.from(list.children)

    flush(() => setItems(['Beta', 'Alpha']))
    expect(list.children[0]).toBe(rows[1])
    expect(list.children[1]).toBe(rows[0])
    expect(list.children[0]?.textContent).toBe('0: Beta')
    expect(list.children[1]?.textContent).toBe('1: Alpha')

    flush(() => setItems(['Beta']))
    expect(disposed).toEqual(['Alpha'])
    expect(list.children).toHaveLength(1)
  })

  it('renders no rows when items are omitted', () => {
    const screen = render(() => <List itemRender={() => <li>Unused</li>} />)
    expect(screen.getByRole('list').children).toHaveLength(0)
  })

  it('renders arbitrary reactive items with ul semantics by default', async () => {
    const [items, setItems] = createSignal([{ name: 'Engineer' }])
    const screen = render(() => (
      <>
        <List items={items()} itemRender={(context) => <li>{context.item.name}</li>} />
        <button type="button" onClick={() => setItems([{ name: 'Designer' }])}>
          Update
        </button>
      </>
    ))

    expect(screen.getByRole('list').textContent).toBe('Engineer')

    fireEvent.click(screen.getByRole('button'))

    expect(screen.getByRole('list').textContent).toBe('Designer')
  })

  it('applies default root role and slot while allowing overrides', () => {
    const defaultScreen = render(() => (
      <List items={['Engineer']} itemRender={(context) => <li>{context.item}</li>} />
    ))
    const defaultRoot = defaultScreen.getByRole('list')

    expect(defaultRoot.getAttribute('role')).toBe('list')
    expect(defaultRoot.getAttribute('data-slot')).toBe('list')

    const overrideScreen = render(() => (
      <List
        as="div"
        role="feed"
        data-slot="content"
        items={['Engineer']}
        itemRender={(context) => <div>{context.item}</div>}
      />
    ))
    const overrideRoot = overrideScreen.getByRole('feed')

    expect(overrideRoot.getAttribute('role')).toBe('feed')
    expect(overrideRoot.getAttribute('data-slot')).toBe('content')
  })

  it('supports polymorphic roots and forwards native attributes, style, class, and ref', () => {
    const ref = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <List
        as="div"
        ref={ref}
        role="feed"
        aria-label="Jobs"
        data-track="job-list"
        class="custom-list"
        style={{ color: 'red' }}
        items={[{ name: 'Engineer' }]}
        itemRender={(context) => <article>{context.item.name}</article>}
      />
    ))
    const list = screen.getByRole('feed', { name: 'Jobs' })

    expect(ref).toHaveBeenCalledWith(list)
    expect(list.tagName).toBe('DIV')
    expect(list.getAttribute('data-track')).toBe('job-list')
    expect(list.className).toContain('custom-list')
    expect(list.style.color).toBe('red')
  })

  it('normalizes ClassValue root classes', () => {
    const screen = render(() => (
      <List
        class={['custom-list', 'is-active']}
        items={['Engineer']}
        itemRender={(context) => <li>{context.item}</li>}
      />
    ))

    expect(screen.getByRole('list').className).toBe('custom-list is-active')
  })

  it('creates virtual content before mount and reactively exposes the scroll element', () => {
    let virtualScrollElement: HTMLElement | undefined
    const VirtualRender = vi.fn<(props: VirtualRenderProps<string>) => any>((props) => {
      createEffect(
        () => props.scrollElement,
        (scrollElement) => {
          virtualScrollElement = scrollElement
        },
      )

      return (
        <For each={props.entries}>
          {(item) =>
            props.render(item, props.entries.indexOf(item), {
              class: 'virtual-row',
              style: { position: 'absolute' },
              'data-index': props.entries.indexOf(item),
            })
          }
        </For>
      )
    })
    const screen = render(() => (
      <List
        as="div"
        role="feed"
        items={['Apple']}
        virtualizer={{ virtualRender: VirtualRender, scrollToIndex: () => {} }}
        itemRender={(context) => <div {...context.rowProps}>{context.item}</div>}
      />
    ))
    const row = screen.getByText('Apple')

    expect(VirtualRender).toHaveBeenCalledTimes(1)
    expect(virtualScrollElement).toBe(screen.getByRole('feed'))
    expect(row.className).toContain('virtual-row')
    expect(row.style.position).toBe('absolute')
    expect(row.getAttribute('data-index')).toBe('0')
  })

  it('switches between ordinary and virtual rows without replacing the root', () => {
    const [virtual, setVirtual] = createSignal(false)
    const VirtualRender = (props: VirtualRenderProps<string>) => (
      <For each={props.entries}>
        {(item, index) => <>{props.render(item, index(), { 'data-index': index() })}</>}
      </For>
    )
    const screen = render(() => (
      <>
        <List
          items={['Alpha', 'Beta']}
          virtualizer={
            virtual() ? { virtualRender: VirtualRender, scrollToIndex: () => {} } : undefined
          }
          itemRender={(context) => <li {...context.rowProps}>{context.item}</li>}
        />
        <button type="button" onClick={() => setVirtual((value) => !value)}>
          Toggle
        </button>
      </>
    ))
    const root = screen.getByRole('list')

    expect(root.children).toHaveLength(2)
    expect(root.children[0]?.getAttribute('data-index')).toBeNull()

    fireEvent.click(screen.getByRole('button'))
    expect(root.children).toHaveLength(2)
    expect(root.children[0]?.getAttribute('data-index')).toBe('0')
    expect(root.children[1]?.getAttribute('data-index')).toBe('1')

    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByRole('list')).toBe(root)
    expect(root.children[0]?.getAttribute('data-index')).toBeNull()
  })

  it('renders visible virtual rows on the initial mount and after scrolling', async () => {
    const items = Array.from({ length: 100 }, (_, index) => `Result ${index + 1}`)
    const virtualRendering = createListVirtualizer<string>({
      estimateSize: () => 36,
      ...measuredRows(36),
      ...scrollViewport(320, 288),
      overscan: 8,
    })

    const screen = render(() => (
      <List
        as="div"
        role="list"
        items={items}
        virtualizer={virtualRendering}
        itemRender={(context) => <div {...context.rowProps}>{context.item}</div>}
      />
    ))

    await waitFor(() => {
      expect(screen.getByText('Result 1').getAttribute('data-index')).toBe('0')
    })

    const list = screen.getByRole('list')
    Object.defineProperty(list, 'scrollTop', { configurable: true, value: 1440 })
    fireEvent.scroll(list)

    expect(screen.getByText('Result 41').getAttribute('data-index')).toBe('40')
  })

  it('keeps horizontal virtual rows and the scroll container in RTL directions', async () => {
    const screen = render(() => {
      const virtualRendering = createListVirtualizer<number>({
        estimateSize: () => 20,
        horizontal: true,
        ...scrollViewport(100, 24),
        scrollMargin: 4,
      })

      return (
        <List
          as="div"
          dir="rtl"
          items={[20, 35, 25]}
          virtualizer={virtualRendering}
          itemRender={(context) => <div {...context.rowProps}>{context.item}</div>}
        />
      )
    })

    await waitFor(() => {
      const first = screen.getByText('20')
      expect(first.style.right).toBe('0px')
      expect(first.style.transform).toBe('translateX(0px)')
    })

    expect(screen.getByRole('list').getAttribute('dir')).toBe('rtl')
  })

  it('provides measured dynamic rows with consistent gaps', async () => {
    const items = [
      { id: 'first', label: 'First', size: 24 },
      { id: 'second', label: 'Second', size: 48 },
      { id: 'third', label: 'Third', size: 30 },
    ]
    const virtualRendering = createListVirtualizer<(typeof items)[number]>({
      estimateSize: (item) => item.size,
      getItemKey: (item) => item.id,
      gap: 6,
      ...scrollViewport(320, 120),
      ...measuredRows((element) => Number(element.dataset.size)),
    })
    const screen = render(() => (
      <List
        as="div"
        role="list"
        items={items}
        virtualizer={virtualRendering}
        itemRender={(context) => (
          <div {...context.rowProps} role="listitem" data-size={context.item.size}>
            {context.item.label}
          </div>
        )}
      />
    ))

    await waitFor(() => {
      expect(screen.getByText('First').style.transform).toBe('translateY(0px)')
      expect(screen.getByText('Second').style.transform).toBe('translateY(30px)')
      expect(screen.getByText('Third').style.transform).toBe('translateY(84px)')
      expect(screen.getByRole('list').firstElementChild?.getAttribute('style')).toContain(
        'height: 114px',
      )
    })

    virtualRendering.instance()?.resizeItem(0, 36)

    await waitFor(() => {
      expect(screen.getByText('Second').style.transform).toBe('translateY(42px)')
      expect(screen.getByText('Third').style.transform).toBe('translateY(96px)')
      expect(screen.getByRole('list').firstElementChild?.getAttribute('style')).toContain(
        'height: 126px',
      )
    })
  })

  it('fires edge callbacks on transitions of an overflowing list only', async () => {
    const onTopReached = vi.fn<(...args: Array<any>) => void>()
    const onBottomReached = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <List
        items={['A', 'B', 'C']}
        scrollThreshold={10}
        onTopReached={onTopReached}
        onBottomReached={onBottomReached}
        itemRender={(context) => <li>{context.item}</li>}
      />
    ))
    const list = screen.getByRole('list')
    for (const [name, value] of Object.entries({ clientHeight: 100, scrollHeight: 300 })) {
      Object.defineProperty(list, name, { configurable: true, value })
    }
    await Promise.resolve()

    // The initial position does not count as reaching an edge.
    list.scrollTop = 0
    fireEvent.scroll(list)
    expect(onTopReached).not.toHaveBeenCalled()

    list.scrollTop = 195
    fireEvent.scroll(list)
    expect(onBottomReached).toHaveBeenCalledTimes(1)

    // Staying at the edge does not fire again.
    list.scrollTop = 200
    fireEvent.scroll(list)
    expect(onBottomReached).toHaveBeenCalledTimes(1)

    list.scrollTop = 50
    fireEvent.scroll(list)
    list.scrollTop = 0
    fireEvent.scroll(list)
    expect(onTopReached).toHaveBeenCalledTimes(1)

    // Content that stops overflowing does not count as reaching an edge.
    Object.defineProperty(list, 'scrollHeight', { configurable: true, value: 100 })
    fireEvent.scroll(list)
    expect(onBottomReached).toHaveBeenCalledTimes(1)
    expect(onTopReached).toHaveBeenCalledTimes(1)
  })

  it('fires onBottomReached again after scrolling away and back', async () => {
    const onBottomReached = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <List
        items={['A', 'B', 'C']}
        onBottomReached={onBottomReached}
        itemRender={(context) => <li>{context.item}</li>}
      />
    ))
    const list = screen.getByRole('list')
    for (const [name, value] of Object.entries({ clientHeight: 100, scrollHeight: 300 })) {
      Object.defineProperty(list, name, { configurable: true, value })
    }
    await Promise.resolve()
    await Promise.resolve()

    list.scrollTop = 200
    fireEvent.scroll(list)
    list.scrollTop = 100
    fireEvent.scroll(list)
    list.scrollTop = 200
    fireEvent.scroll(list)
    expect(onBottomReached).toHaveBeenCalledTimes(2)
  })

  it('reads the edge callbacks untracked when an edge is reached', async () => {
    const diagnostics = collectSolidDiagnostics()
    try {
      const onBottomReached = vi.fn<() => void>()
      const onTopReached = vi.fn<() => void>()
      // Signal-backed props compile to getters, which is what makes an untracked read observable.
      const [bottomCallback, setBottomCallback] = createSignal<(() => void) | undefined>()
      const [topCallback, setTopCallback] = createSignal<(() => void) | undefined>()
      const screen = render(() => (
        <List
          items={['A', 'B', 'C']}
          onBottomReached={bottomCallback()}
          onTopReached={topCallback()}
          itemRender={(context) => <li>{context.item}</li>}
        />
      ))
      const list = screen.getByRole('list')
      for (const [name, value] of Object.entries({ clientHeight: 100, scrollHeight: 300 })) {
        Object.defineProperty(list, name, { configurable: true, value })
      }
      flush(() => {
        setBottomCallback(() => onBottomReached)
        setTopCallback(() => onTopReached)
      })
      await Promise.resolve()
      await Promise.resolve()
      list.scrollTop = 200
      fireEvent.scroll(list)
      list.scrollTop = 100
      fireEvent.scroll(list)
      list.scrollTop = 0
      fireEvent.scroll(list)
      expect(onBottomReached).toHaveBeenCalled()
      expect(onTopReached).toHaveBeenCalled()
      expect(diagnostics.codes()).not.toContain('STRICT_READ_UNTRACKED')
    } finally {
      diagnostics.restore()
    }
  })

  it('measures scrolling only while an edge callback is set', async () => {
    const [onBottomReached, setOnBottomReached] = createSignal<(() => void) | undefined>()
    const screen = render(() => (
      <List
        items={['A', 'B', 'C']}
        onBottomReached={onBottomReached()}
        itemRender={(context) => <li>{context.item}</li>}
      />
    ))
    const list = screen.getByRole('list')
    for (const [name, value] of Object.entries({ clientHeight: 100, scrollHeight: 300 })) {
      Object.defineProperty(list, name, { configurable: true, value })
    }
    const computed = vi.spyOn(window, 'getComputedStyle')
    await Promise.resolve()
    list.scrollTop = 200
    fireEvent.scroll(list)
    expect(computed.mock.calls.some(([element]) => element === list)).toBe(false)

    const reached = vi.fn<() => void>()
    flush(() => setOnBottomReached(() => reached))
    await Promise.resolve()
    list.scrollTop = 0
    fireEvent.scroll(list)
    list.scrollTop = 200
    fireEvent.scroll(list)
    expect(computed.mock.calls.some(([element]) => element === list)).toBe(true)
    expect(reached).toHaveBeenCalledTimes(1)
    computed.mockRestore()
  })
})
