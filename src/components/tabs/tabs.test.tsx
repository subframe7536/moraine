import { fireEvent, render } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import { describe, expect, vi, it } from 'vitest'

import { MoraineProvider } from '../../provider'
import { defineTheme } from '../../theme'

import { Tabs } from './tabs'
import type { TabsT } from './tabs.types'
if (!(globalThis as Record<string, unknown>).ResizeObserver) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    // oxlint-disable-next-line class-methods-use-this
    observe() {}
    // oxlint-disable-next-line class-methods-use-this
    unobserve() {}
    // oxlint-disable-next-line class-methods-use-this
    disconnect() {}
  }
}

describe('tabs', () => {
  it('places the accessible name on the tablist', () => {
    const screen = render(() => (
      <Tabs
        aria-label="Settings"
        aria-labelledby="settings-heading"
        items={[{ label: 'Account', value: 'account', content: 'Account panel' }]}
      />
    ))
    expect(screen.getByRole('tablist').getAttribute('aria-label')).toBe('Settings')
    expect(screen.getByRole('tablist').getAttribute('aria-labelledby')).toBe('settings-heading')
    expect(screen.container.firstElementChild?.hasAttribute('aria-label')).toBe(false)
    expect(screen.container.firstElementChild?.hasAttribute('aria-labelledby')).toBe(false)
  })

  function expectControlsResolve(container: HTMLElement): void {
    const controlsList = Array.from(container.querySelectorAll<HTMLElement>('[role="tab"]'))
      .map((trigger) => trigger.getAttribute('aria-controls'))
      .filter((controls): controls is string => Boolean(controls))
    const elementsWithId = Array.from(container.querySelectorAll<HTMLElement>('[id]'))
    for (const controls of controlsList) {
      const matches = elementsWithId.filter((element) => element.id === controls)
      expect(matches).toHaveLength(1)
    }
  }

  it('renders an unselected panel only after its tab is selected', () => {
    const [value, setValue] = createSignal('first')
    const screen = render(() => (
      <Tabs
        value={value()}
        items={[
          { value: 'first', label: 'First', content: 'First panel' },
          { value: 'second', label: 'Second', content: <span>Second panel</span> },
        ]}
      />
    ))
    expect(screen.queryByText('Second panel')).toBeNull()
    flush(() => setValue('second'))
    expect(screen.getByRole('tabpanel').textContent).toBe('Second panel')
  })

  const ITEMS = [
    { label: 'Overview', value: 'overview', content: 'Overview content' },
    { label: 'Settings', value: 'settings', content: 'Settings content' },
  ]

  it('renders triggers and tab content', () => {
    const screen = render(() => <Tabs items={ITEMS} defaultValue="overview" />)

    expect(screen.getByRole('tab', { name: 'Overview' })).not.toBeNull()
    expect(screen.getByRole('tab', { name: 'Settings' })).not.toBeNull()
    expect(screen.getByText('Overview content')).not.toBeNull()
  })

  it('names icon-only tabs and their panels with item ariaLabel', () => {
    const screen = render(() => (
      <Tabs
        items={[
          { value: 'grid', icon: 'icon-grid', ariaLabel: 'Grid view', content: 'Grid panel' },
          { value: 'list', label: 'List', content: 'List panel' },
        ]}
      />
    ))

    const grid = screen.getByRole('tab', { name: 'Grid view' })
    expect(grid.getAttribute('aria-label')).toBe('Grid view')
    expect(screen.getByRole('tab', { name: 'List' }).hasAttribute('aria-label')).toBe(false)
    expect(screen.getByRole('tabpanel', { name: 'Grid view' }).textContent).toBe('Grid panel')
  })

  it('supports controlled value and emits onValueChange', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <Tabs
        value="one"
        onValueChange={onValueChange}
        items={[
          { label: 'One', value: 'one', content: 'Panel one' },
          { label: 'Two', value: 'two', content: 'Panel two' },
        ]}
      />
    ))

    fireEvent.click(screen.getByRole('tab', { name: 'Two' }))

    expect(onValueChange).toHaveBeenCalledWith('two')

    const selected = screen.getByRole('tab', { name: 'One' })
    expect(selected.getAttribute('aria-selected')).toBe('true')
  })

  it('selects and measures an empty-string tab value', () => {
    const screen = render(() => (
      <Tabs
        id="empty-value-tabs"
        defaultValue=""
        items={[
          { label: 'Empty', value: '', content: 'Empty panel' },
          { label: 'Other', value: 'other', content: 'Other panel' },
        ]}
      />
    ))
    const empty = screen.getByRole('tab', { name: 'Empty' })

    expect(empty.getAttribute('aria-selected')).toBe('true')
    expect(empty.getAttribute('aria-controls')).toBe(screen.getByRole('tabpanel').id)
    expect(screen.getByRole('tabpanel').textContent).toBe('Empty panel')
  })

  it('gives duplicate values unique ARIA identity and selects the first enabled occurrence', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Tabs
        id="duplicate-tabs"
        defaultValue="duplicate"
        onValueChange={onValueChange}
        items={[
          { label: 'First duplicate', value: 'duplicate', content: 'First panel' },
          { label: 'Second duplicate', value: 'duplicate', content: 'Second panel' },
          { label: 'Other', value: 'other', content: 'Other panel' },
        ]}
      />
    ))
    const first = screen.getByRole('tab', { name: 'First duplicate' })
    const second = screen.getByRole('tab', { name: 'Second duplicate' })

    expect(first.id).not.toBe(second.id)
    expect(screen.container.querySelectorAll('[role="tab"][aria-selected="true"]')).toHaveLength(1)
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1)
    const panel = screen.getByRole('tabpanel')
    expect(panel.textContent).toBe('First panel')
    expect(first.getAttribute('aria-controls')).toBe(panel.id)
    expect(second.getAttribute('aria-controls')).toBeNull()
    expect((first as HTMLButtonElement).disabled).toBe(false)
    expect((second as HTMLButtonElement).disabled).toBe(true)
    expectControlsResolve(screen.container)

    fireEvent.click(second)
    expect(first.getAttribute('aria-selected')).toBe('true')
    expect(second.getAttribute('aria-selected')).toBe('false')
    expect(onValueChange).not.toHaveBeenCalled()

    first.focus()
    fireEvent.keyDown(first, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Other' }))
  })

  it('gives distinct ids to values that escape to the same segment', () => {
    const screen = render(() => (
      <Tabs
        items={[
          { label: 'Spaced', value: 'a b' },
          { label: 'Literal', value: 'a_20_b' },
        ]}
      />
    ))
    const spaced = screen.getByRole('tab', { name: 'Spaced' })
    const literal = screen.getByRole('tab', { name: 'Literal' })

    expect(spaced.id).not.toBe(literal.id)
    expect(spaced.id).toContain('a_20_b')
    expect(literal.id).toContain('a_5f_20_5f_b')
  })

  it('only links controls to mounted panels as selection changes', () => {
    const [value, setValue] = createSignal('one')
    const screen = render(() => (
      <Tabs
        value={value()}
        items={[
          { label: 'One', value: 'one', content: 'Panel one' },
          { label: 'Two', value: 'two', content: 'Panel two' },
        ]}
      />
    ))
    const one = screen.getByRole('tab', { name: 'One' })
    const two = screen.getByRole('tab', { name: 'Two' })

    expect(one.getAttribute('aria-controls')).toBe(screen.getByRole('tabpanel').id)
    expect(two.getAttribute('aria-controls')).toBeNull()
    expectControlsResolve(screen.container)

    flush(() => setValue('two'))

    expect(one.getAttribute('aria-controls')).toBeNull()
    expect(two.getAttribute('aria-controls')).toBe(screen.getByRole('tabpanel').id)
    expectControlsResolve(screen.container)
  })

  it('links selected tabs with empty content while leaving inactive tabs unlinked', () => {
    const screen = render(() => (
      <Tabs
        defaultValue="empty"
        items={[
          { label: 'Content', value: 'content', content: 'Content panel' },
          { label: 'Empty', value: 'empty' },
        ]}
      />
    ))
    const content = screen.getByRole('tab', { name: 'Content' })
    const empty = screen.getByRole('tab', { name: 'Empty' })
    const panel = screen.getByRole('tabpanel')

    expect(panel.textContent).toBe('')
    expect(content.getAttribute('aria-controls')).toBeNull()
    expect(empty.getAttribute('aria-controls')).toBe(panel.id)
    expect(panel.getAttribute('aria-labelledby')).toBe(empty.id)
    expectControlsResolve(screen.container)
  })

  it('changes selection with horizontal arrow keys and wraps by default', async () => {
    const screen = render(() => (
      <Tabs
        items={[
          { label: 'One', value: 'one', content: 'Panel one' },
          { label: 'Two', value: 'two', content: 'Panel two' },
          { label: 'Three', value: 'three', content: 'Panel three' },
        ]}
        defaultValue="one"
      />
    ))

    const one = screen.getByRole('tab', { name: 'One' })
    const two = screen.getByRole('tab', { name: 'Two' })
    const three = screen.getByRole('tab', { name: 'Three' })

    one.focus()

    fireEvent.keyDown(one, { key: 'ArrowRight' })
    expect(two.getAttribute('aria-selected')).toBe('true')

    fireEvent.keyDown(two, { key: 'ArrowLeft' })
    expect(one.getAttribute('aria-selected')).toBe('true')

    fireEvent.keyDown(one, { key: 'ArrowLeft' })
    expect(three.getAttribute('aria-selected')).toBe('true')
  })

  it('changes selection with vertical arrow keys', async () => {
    const screen = render(() => (
      <Tabs
        orientation="vertical"
        items={[
          { label: 'One', value: 'one', content: 'Panel one' },
          { label: 'Two', value: 'two', content: 'Panel two' },
          { label: 'Three', value: 'three', content: 'Panel three' },
        ]}
        defaultValue="one"
      />
    ))

    const one = screen.getByRole('tab', { name: 'One' })
    const two = screen.getByRole('tab', { name: 'Two' })

    one.focus()

    fireEvent.keyDown(one, { key: 'ArrowRight' })
    expect(one.getAttribute('aria-selected')).toBe('true')

    fireEvent.keyDown(one, { key: 'ArrowDown' })
    expect(two.getAttribute('aria-selected')).toBe('true')
  })

  it('supports Home and End keyboard navigation', async () => {
    const screen = render(() => (
      <Tabs
        items={[
          { label: 'One', value: 'one', content: 'Panel one' },
          { label: 'Two', value: 'two', content: 'Panel two' },
          { label: 'Three', value: 'three', content: 'Panel three' },
        ]}
        defaultValue="one"
      />
    ))

    const one = screen.getByRole('tab', { name: 'One' })
    const three = screen.getByRole('tab', { name: 'Three' })

    one.focus()

    fireEvent.keyDown(one, { key: 'End' })
    expect(three.getAttribute('aria-selected')).toBe('true')

    fireEvent.keyDown(three, { key: 'Home' })
    expect(one.getAttribute('aria-selected')).toBe('true')
  })

  it('supports manual activation mode via Enter and Space', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Tabs
        activationMode="manual"
        defaultValue="one"
        onValueChange={onValueChange}
        items={[
          { label: 'One', value: 'one', content: 'Panel one' },
          { label: 'Two', value: 'two', content: 'Panel two' },
          { label: 'Three', value: 'three', content: 'Panel three' },
        ]}
      />
    ))

    const one = screen.getByRole('tab', { name: 'One' })
    const two = screen.getByRole('tab', { name: 'Two' })
    const three = screen.getByRole('tab', { name: 'Three' })

    one.focus()

    fireEvent.keyDown(one, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(two)
    expect(two.getAttribute('aria-selected')).toBe('false')

    fireEvent.keyDown(two, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(three)
    expect(three.getAttribute('aria-selected')).toBe('false')

    // Enter and Space on a native button become a click in browsers (jsdom does not).
    fireEvent.click(three)
    expect(three.getAttribute('aria-selected')).toBe('true')
    expect(onValueChange).toHaveBeenCalledWith('three')
  })

  it('respects loop=false at boundaries', async () => {
    const screen = render(() => (
      <Tabs
        loop={false}
        items={[
          { label: 'One', value: 'one', content: 'Panel one' },
          { label: 'Two', value: 'two', content: 'Panel two' },
          { label: 'Three', value: 'three', content: 'Panel three' },
        ]}
        defaultValue="three"
      />
    ))

    const one = screen.getByRole('tab', { name: 'One' })
    const three = screen.getByRole('tab', { name: 'Three' })

    three.focus()

    fireEvent.keyDown(three, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(three)
    expect(three.getAttribute('aria-selected')).toBe('true')

    // Home moves to the first tab; brace-ui activates a tab when keyboard focus lands on it.
    fireEvent.keyDown(three, { key: 'Home' })
    expect(document.activeElement).toBe(one)
    fireEvent.keyDown(one, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(one)
    expect(one.getAttribute('aria-selected')).toBe('true')
  })

  it('exposes orientation on the tablist and forwards class overrides to their slots', () => {
    const screen = render(() => (
      <MoraineProvider>
        <Tabs
          orientation="vertical"
          variant="link"
          items={ITEMS}
          classes={{
            root: 'root-override',
            trigger: 'trigger-override',
            content: 'content-override',
          }}
        />
      </MoraineProvider>
    ))

    const root = screen.container.querySelector('[data-slot="tabs"]')
    const trigger = screen.container.querySelector('[data-slot="tabs-trigger"]')
    const content = screen.container.querySelector('[data-slot="tabs-content"]')

    expect(screen.getByRole('tablist').getAttribute('aria-orientation')).toBe('vertical')
    expect(root?.className).toContain('root-override')
    expect(trigger?.className).toContain('trigger-override')
    expect(content?.className).toContain('content-override')
  })

  it('replaces Design without remounting the selected tab or panel', () => {
    const [design, setDesign] = createSignal(defineTheme())
    const screen = render(() => (
      <MoraineProvider theme={design()}>
        <Tabs items={ITEMS} defaultValue="settings" />
      </MoraineProvider>
    ))
    const tab = screen.getByRole('tab', { name: 'Settings' })
    const panel = screen.getByRole('tabpanel')
    tab.focus()
    flush(() => setDesign(defineTheme({ tabs: { base: { trigger: 'custom-tab' } } })))
    expect(screen.getByRole('tab', { name: 'Settings' })).toBe(tab)
    expect(screen.getByRole('tabpanel')).toBe(panel)
    expect(document.activeElement).toBe(tab)
    expect(tab.className).toContain('custom-tab')
  })

  it('renders icon leading', () => {
    const screen = render(() => (
      <Tabs
        items={[
          {
            label: 'Inbox',
            value: 'inbox',
            icon: 'icon-inbox',
          },
        ]}
      />
    ))

    const leading = screen.container.querySelector('[data-slot="tabs-leading"]')

    expect(leading?.firstElementChild).not.toBeNull()
    expect(screen.getByRole('tab', { name: 'Inbox' })).not.toBeNull()
  })

  it('applies style overrides', () => {
    const screen = render(() => (
      <Tabs
        items={ITEMS}
        styles={{
          root: { width: '200px' },
          trigger: { width: '200px' },
          content: { width: '200px' },
        }}
      />
    ))

    const root = screen.container.querySelector<HTMLElement>('[data-slot="tabs"]')
    const trigger = screen.container.querySelector<HTMLElement>('[data-slot="tabs-trigger"]')
    const content = screen.container.querySelector<HTMLElement>('[data-slot="tabs-content"]')

    expect(root?.style.width).toBe('200px')
    expect(trigger?.style.width).toBe('200px')
    expect(content?.style.width).toBe('200px')
  })

  it('supports RTL horizontal navigation', async () => {
    const screen = render(() => (
      <MoraineProvider dir="rtl">
        <Tabs
          items={[
            { label: 'One', value: 'one', content: 'Panel one' },
            { label: 'Two', value: 'two', content: 'Panel two' },
            { label: 'Three', value: 'three', content: 'Panel three' },
          ]}
          defaultValue="two"
        />
      </MoraineProvider>
    ))

    const two = screen.getByRole('tab', { name: 'Two' })
    const one = screen.getByRole('tab', { name: 'One' })
    const three = screen.getByRole('tab', { name: 'Three' })

    two.focus()

    // In RTL, ArrowLeft moves forward (to the next item)
    fireEvent.keyDown(two, { key: 'ArrowLeft' })
    expect(three.getAttribute('aria-selected')).toBe('true')

    // In RTL, ArrowRight moves backward (to the previous item)
    fireEvent.keyDown(three, { key: 'ArrowRight' })
    expect(two.getAttribute('aria-selected')).toBe('true')

    fireEvent.keyDown(two, { key: 'ArrowRight' })
    expect(one.getAttribute('aria-selected')).toBe('true')
  })

  it('flips horizontal arrows from the provider without a dir attribute', () => {
    const previousDirection = document.documentElement.getAttribute('dir')
    document.documentElement.removeAttribute('dir')
    try {
      const screen = render(() => (
        <MoraineProvider dir="rtl">
          <Tabs
            items={[
              { label: 'One', value: 'one', content: 'Panel one' },
              { label: 'Two', value: 'two', content: 'Panel two' },
              { label: 'Three', value: 'three', content: 'Panel three' },
            ]}
            defaultValue="two"
          />
        </MoraineProvider>
      ))

      const two = screen.getByRole('tab', { name: 'Two' })
      const three = screen.getByRole('tab', { name: 'Three' })
      two.focus()
      fireEvent.keyDown(two, { key: 'ArrowLeft' })
      expect(three.getAttribute('aria-selected')).toBe('true')
      expect(two.closest('[dir]')).toBeNull()
    } finally {
      if (previousDirection === null) {
        document.documentElement.removeAttribute('dir')
      } else {
        document.documentElement.setAttribute('dir', previousDirection)
      }
    }
  })

  it('skips disabled tabs during keyboard navigation', async () => {
    const screen = render(() => (
      <Tabs
        items={[
          { label: 'One', value: 'one', content: 'Panel one' },
          { label: 'Two', value: 'two', content: 'Panel two', disabled: true },
          { label: 'Three', value: 'three', content: 'Panel three' },
        ]}
        defaultValue="one"
      />
    ))

    const one = screen.getByRole('tab', { name: 'One' })
    const two = screen.getByRole('tab', { name: 'Two' })
    const three = screen.getByRole('tab', { name: 'Three' })

    one.focus()

    fireEvent.keyDown(one, { key: 'ArrowRight' })
    expect(three.getAttribute('aria-selected')).toBe('true')
    expect(two.getAttribute('aria-selected')).toBe('false')

    fireEvent.keyDown(three, { key: 'ArrowLeft' })
    expect(one.getAttribute('aria-selected')).toBe('true')
  })

  it('roving tabindex follows highlighted tab in manual mode', async () => {
    const screen = render(() => (
      <Tabs
        activationMode="manual"
        defaultValue="one"
        items={[
          { label: 'One', value: 'one', content: 'Panel one' },
          { label: 'Two', value: 'two', content: 'Panel two' },
          { label: 'Three', value: 'three', content: 'Panel three' },
        ]}
      />
    ))

    const one = screen.getByRole('tab', { name: 'One' })
    const two = screen.getByRole('tab', { name: 'Two' })
    const three = screen.getByRole('tab', { name: 'Three' })

    expect(one.getAttribute('tabindex')).toBe('0')
    expect(two.getAttribute('tabindex')).toBe('-1')

    one.focus()

    fireEvent.keyDown(one, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(two)
    expect(two.getAttribute('tabindex')).toBe('0')
    expect(one.getAttribute('tabindex')).toBe('-1')
    expect(two.getAttribute('data-highlighted')).toBe('')
    expect(one.getAttribute('aria-selected')).toBe('true')
    expect(two.getAttribute('aria-selected')).toBe('false')

    fireEvent.click(two)
    expect(two.getAttribute('aria-selected')).toBe('true')
    expect(two.getAttribute('tabindex')).toBe('0')
    expect(two.getAttribute('data-highlighted')).toBe('')
    expect(three.getAttribute('tabindex')).toBe('-1')
  })

  it('recovers selection and focus when the focused selected tab is removed', async () => {
    const [items, setItems] = createSignal([
      { label: 'One', value: 'one', content: 'Panel one' },
      { label: 'Two', value: 'two', content: 'Panel two' },
      { label: 'Three', value: 'three', content: 'Panel three' },
    ])
    const screen = render(() => <Tabs defaultValue="two" items={items()} />)
    const two = screen.getByRole('tab', { name: 'Two' })

    two.focus()
    flush(() => setItems((current) => current.filter((item) => item.value !== 'two')))
    await Promise.resolve()

    const one = screen.getByRole('tab', { name: 'One' })
    expect(one.getAttribute('aria-selected')).toBe('true')
    expect(one.getAttribute('tabindex')).toBe('0')
    expect(document.activeElement).toBe(one)
    expect(screen.getByRole('tabpanel').textContent).toBe('Panel one')
  })

  it('does not take focus back after a removed tab moves focus elsewhere', async () => {
    const [items, setItems] = createSignal([
      { label: 'One', value: 'one', content: 'One panel' },
      { label: 'Two', value: 'two', content: 'Two panel' },
    ])
    const screen = render(() => (
      <>
        <Tabs defaultValue="two" items={items()} />
        <button type="button">Outside</button>
      </>
    ))
    const focusedTab = screen.getByRole('tab', { name: 'Two' })
    const outside = screen.getByRole('button', { name: 'Outside' })

    focusedTab.focus()
    flush(() => setItems([{ label: 'One', value: 'one', content: 'One panel' }]))
    outside.focus()
    await Promise.resolve()

    expect(document.activeElement).toBe(outside)
  })

  it('renders and selects tabs when ResizeObserver is unavailable', async () => {
    const originalResizeObserver = globalThis.ResizeObserver
    delete (globalThis as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver

    try {
      const screen = render(() => <Tabs items={ITEMS} defaultValue="overview" />)
      const settings = screen.getByRole('tab', { name: 'Settings' })

      fireEvent.click(settings)
      expect(settings.getAttribute('aria-selected')).toBe('true')
      expect(screen.getByRole('tabpanel').textContent).toBe('Settings content')
      screen.unmount()
    } finally {
      globalThis.ResizeObserver = originalResizeObserver
    }
  })

  it('disconnects and rebinds ResizeObserver when selection changes', async () => {
    const originalResizeObserver = globalThis.ResizeObserver
    const instances: Array<{ disconnect: ReturnType<typeof vi.fn>; observed: Array<Element> }> = []

    class MockResizeObserver {
      disconnect = vi.fn<(...args: Array<any>) => void>()
      observed: Array<Element> = []

      constructor() {
        instances.push(this)
      }

      observe(element: Element) {
        this.observed.push(element)
      }

      // oxlint-disable-next-line class-methods-use-this
      unobserve() {}
    }

    globalThis.ResizeObserver = MockResizeObserver

    try {
      const screen = render(() => <Tabs items={ITEMS} defaultValue="overview" />)
      await Promise.resolve()

      const firstObserver = instances.at(-1)!
      expect(firstObserver.observed).toContain(screen.getByRole('tab', { name: 'Overview' }))
      expect(firstObserver.observed).toContain(screen.getByRole('tablist'))

      fireEvent.click(screen.getByRole('tab', { name: 'Settings' }))
      await Promise.resolve()

      expect(firstObserver.disconnect).toHaveBeenCalledTimes(1)
      const currentObserver = instances.at(-1)!
      expect(currentObserver).not.toBe(firstObserver)
      expect(currentObserver.observed).toContain(screen.getByRole('tab', { name: 'Settings' }))
      screen.unmount()
      expect(currentObserver.disconnect).toHaveBeenCalledTimes(1)
    } finally {
      globalThis.ResizeObserver = originalResizeObserver
    }
  })

  it('measures the selected indicator after detached tabs are inserted into the document', () => {
    const originalResizeObserver = globalThis.ResizeObserver
    const observers: Array<{ targets: Set<Element>; notify: () => void }> = []
    globalThis.ResizeObserver = class {
      readonly targets = new Set<Element>()

      constructor(callback: ResizeObserverCallback) {
        observers.push({ targets: this.targets, notify: () => callback([], this) })
      }

      observe(target: Element) {
        this.targets.add(target)
      }

      unobserve(target: Element) {
        this.targets.delete(target)
      }

      disconnect() {
        this.targets.clear()
      }
    }
    const container = document.createElement('div')

    try {
      const screen = render(() => <Tabs items={ITEMS} defaultValue="settings" />, { container })
      const selected = screen.getByRole('tab', { name: 'Settings' })
      const indicator = container.querySelector<HTMLElement>('[data-slot="tabs-indicator"]')!
      expect(selected.getAttribute('aria-selected')).toBe('true')
      expect(indicator.style.width).toBe('0px')
      Object.defineProperties(selected, {
        offsetLeft: { get: () => 124 },
        offsetWidth: { get: () => 120 },
      })

      document.body.append(container)
      for (const observer of observers) {
        if (observer.targets.has(selected)) {
          observer.notify()
        }
      }
      flush()

      expect(indicator.style.width).toBe('120px')
      expect(indicator.style.transform).toBe('translateX(124px)')
      screen.unmount()
    } finally {
      container.remove()
      globalThis.ResizeObserver = originalResizeObserver
    }
  })

  it('derives a fallback when the selected tab is disabled and does not restore the request later', async () => {
    const [disabled, setDisabled] = createSignal(false)
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Tabs
        defaultValue="two"
        onValueChange={onValueChange}
        items={[
          { label: 'One', value: 'one', content: 'Panel one' },
          { label: 'Two', value: 'two', content: 'Panel two', disabled: disabled() },
        ]}
      />
    ))
    const two = screen.getByRole('tab', { name: 'Two' })

    two.focus()
    flush(() => setDisabled(true))
    await Promise.resolve()
    const one = screen.getByRole('tab', { name: 'One' })
    expect(one.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(one)

    flush(() => setDisabled(false))
    await Promise.resolve()
    expect(screen.getByRole('tab', { name: 'One' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tabpanel').textContent).toBe('Panel one')
    // brace-ui activates a tab that receives focus, so the focus recovery selects One for real
    // and the earlier request for Two is not restored.
    expect(onValueChange).toHaveBeenCalledWith('one')
  })

  it('keeps manual focus on the same tab across reordering', async () => {
    const initialItems = [
      { label: 'One', value: 'one', content: 'Panel one' },
      { label: 'Two', value: 'two', content: 'Panel two' },
      { label: 'Three', value: 'three', content: 'Panel three' },
    ]
    const [items, setItems] = createSignal(initialItems)
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Tabs
        activationMode="manual"
        defaultValue="one"
        items={items()}
        onValueChange={onValueChange}
      />
    ))
    const one = screen.getByRole('tab', { name: 'One' })

    one.focus()
    fireEvent.keyDown(one, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Two' }))

    flush(() => setItems([initialItems[2]!, initialItems[1]!, initialItems[0]!]))
    // Focus recovery runs on the effect continuation's microtask chain.
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })

    const reorderedTwo = screen.getByRole('tab', { name: 'Two' })
    expect(document.activeElement).toBe(reorderedTwo)
    expect(reorderedTwo.getAttribute('tabindex')).toBe('0')
    expect(screen.getByRole('tab', { name: 'One' }).getAttribute('aria-selected')).toBe('true')
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it('applies controlled updates without moving focus or emitting changes', () => {
    const [value, setValue] = createSignal('one')
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <>
        <button type="button">Outside</button>
        <Tabs
          value={value()}
          onValueChange={onValueChange}
          items={[
            { label: 'One', value: 'one', content: 'Panel one' },
            { label: 'Two', value: 'two', content: 'Panel two' },
          ]}
        />
      </>
    ))
    const one = screen.getByRole('tab', { name: 'One' })
    const outside = screen.getByRole('button', { name: 'Outside' })

    one.focus()
    flush(() => setValue('two'))
    expect(document.activeElement).toBe(one)
    expect(screen.getByRole('tab', { name: 'Two' }).getAttribute('aria-selected')).toBe('true')

    outside.focus()
    flush(() => setValue('one'))
    expect(document.activeElement).toBe(outside)
    expect(one.getAttribute('aria-selected')).toBe('true')
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it('renders a falsy numeric label and JSX content', () => {
    const screen = render(() => (
      <Tabs
        defaultValue="zero"
        items={[{ value: 'zero', label: 0, content: <span>Zero panel</span> }]}
      />
    ))

    expect(screen.getByRole('tab', { name: '0' })).not.toBeNull()
    expect(screen.getByRole('tabpanel').textContent).toBe('Zero panel')
  })

  it('keeps the no-request fallback dynamic until the user selects a tab', async () => {
    const [items, setItems] = createSignal([
      { label: 'One', value: 'one', content: 'Panel one', disabled: true },
      { label: 'Two', value: 'two', content: 'Panel two' },
    ])
    const screen = render(() => <Tabs items={items()} />)

    expect(screen.getByRole('tab', { name: 'Two' }).getAttribute('aria-selected')).toBe('true')

    setItems([
      { label: 'One', value: 'one', content: 'Panel one' },
      { label: 'Two', value: 'two', content: 'Panel two' },
    ])
    await Promise.resolve()
    expect(screen.getByRole('tab', { name: 'One' }).getAttribute('aria-selected')).toBe('true')

    fireEvent.click(screen.getByRole('tab', { name: 'Two' }))
    setItems([
      { label: 'Zero', value: 'zero', content: 'Panel zero' },
      { label: 'One', value: 'one', content: 'Panel one' },
      { label: 'Two', value: 'two', content: 'Panel two' },
    ])
    await Promise.resolve()
    expect(screen.getByRole('tab', { name: 'Two' }).getAttribute('aria-selected')).toBe('true')
  })

  it('restores preserved uncontrolled tab state after controlled mode is removed', () => {
    const [value, setValue] = createSignal<string | undefined>()
    const screen = render(() => <Tabs items={ITEMS} value={value()} />)

    fireEvent.click(screen.getByRole('tab', { name: 'Settings' }))
    expect(screen.getByRole('tab', { name: 'Settings' }).getAttribute('aria-selected')).toBe('true')

    flush(() => setValue('overview'))
    expect(screen.getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected')).toBe('true')

    flush(() => setValue(undefined))
    expect(screen.getByRole('tab', { name: 'Settings' }).getAttribute('aria-selected')).toBe('true')
  })

  it('keeps empty and all-disabled collections out of the tab order', () => {
    const empty = render(() => <Tabs items={[]} />)
    expect(empty.queryAllByRole('tab')).toHaveLength(0)
    expect(empty.queryAllByRole('tabpanel')).toHaveLength(0)

    const disabled = render(() => (
      <Tabs
        defaultValue="missing"
        items={[
          { label: 'One', value: 'one', content: 'Panel one', disabled: true },
          { label: 'Two', value: 'two', content: 'Panel two', disabled: true },
        ]}
      />
    ))

    expect(disabled.queryAllByRole('tab')).toHaveLength(2)
    expect(disabled.container.querySelectorAll('[role="tab"][tabindex="0"]')).toHaveLength(0)
    expect(disabled.queryAllByRole('tabpanel')).toHaveLength(0)
  })

  it('renders item.content as a component receiving { value }', () => {
    const CustomContent = (props: { value: string }) => (
      <div data-testid="custom-content">Value: {props.value}</div>
    )

    const screen = render(() => (
      <Tabs
        defaultValue="custom"
        items={[
          { label: 'Custom', value: 'custom', content: CustomContent },
          { label: 'Static', value: 'static', content: 'Static Content' },
        ]}
      />
    ))

    const content = screen.getByTestId('custom-content')
    expect(content.textContent).toBe('Value: custom')
  })

  it('keeps item content getters live after the items array is replaced', () => {
    const [show, setShow] = createSignal(true)
    const panel = {
      value: 'account',
      label: 'Account',
      get content() {
        return show() ? 'Shown' : 'Hidden'
      },
    }
    const [items, setItems] = createSignal<Array<TabsT.Item>>([panel])
    const screen = render(() => <Tabs items={items()} value="account" />)

    expect(screen.getByRole('tabpanel').textContent).toBe('Shown')
    setItems((previous) => [
      ...previous,
      { value: 'settings', label: 'Settings', content: 'Settings panel' },
    ])
    flush(() => setShow(false))
    expect(screen.getByRole('tabpanel').textContent).toBe('Hidden')
  })

  it('warns in DEV on duplicate or missing value', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    render(() => (
      <Tabs
        items={[
          { label: 'One', value: 'dup', content: 'Panel 1' },
          { label: 'Two', value: 'dup', content: 'Panel 2' },
          // @ts-expect-error missing value for testing DEV warning
          { label: 'Three', content: 'Panel 3' },
        ]}
      />
    ))

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Tabs received duplicate item value "dup"'),
    )
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Tabs item at index 2 is missing a required "value"'),
    )

    warnSpy.mockRestore()
  })
})
