import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library'
import type { JSX } from '@solidjs/web'
import { createComponent, createSignal, flush, omit, onCleanup, untrack } from 'solid-js'
import { describe, expect, vi, it } from 'vitest'

import {
  AlertDialog,
  Dialog,
  Breadcrumb,
  Button,
  Combobox,
  CommandPalette,
  ContextMenu,
  DropdownMenu,
  KbdGroup,
  List,
  MultiSelect,
  Popover,
  Select,
} from '../index'
import type { ButtonProps } from '../index'

import { callHandler } from './utils'
describe('render and polymorphic contracts', () => {
  it('custom target owns whether onClick is forwarded', () => {
    const click = vi.fn<(...args: Array<any>) => void>()
    const Custom = (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
      <button ref={props.ref}>Action</button>
    )
    const view = render(() => <Button as={Custom} onClick={click} />)
    fireEvent.click(view.getByText('Action'))
    expect(click).not.toHaveBeenCalled()
  })

  it('custom targets can wrap and programmatically invoke their click handler', () => {
    const calls: Array<string> = []
    let invoke!: () => void
    const Custom = (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => {
      const handler = untrack(() => props.onClick)
      invoke = () => callHandler(new MouseEvent('click'), handler)
      return (
        <button
          {...props}
          onClick={(event) => {
            calls.push('custom')
            callHandler(event, props.onClick)
          }}
        >
          Action
        </button>
      )
    }
    const view = render(() => <Button as={Custom} onClick={() => calls.push('consumer')} />)
    invoke()
    fireEvent.click(view.getByText('Action'))
    expect(calls).toEqual(['consumer', 'custom', 'consumer'])
  })

  it.each([
    [
      'Combobox',
      (props: { emptyRender?: () => JSX.Element }) => (
        <Combobox defaultOpen items={[]} emptyRender={props.emptyRender} />
      ),
    ],
    [
      'MultiSelect',
      (props: { emptyRender?: () => JSX.Element }) => (
        <MultiSelect defaultOpen items={[]} emptyRender={props.emptyRender} />
      ),
    ],
  ] as const)('%s replaces empty renderers and restores the default content', (_name, Control) => {
    const cleanedA = vi.fn<(...args: Array<any>) => void>()
    const cleanedB = vi.fn<(...args: Array<any>) => void>()
    const A = () => {
      onCleanup(cleanedA)
      return <span>Empty A</span>
    }
    const B = () => {
      onCleanup(cleanedB)
      return <span>Empty B</span>
    }
    const [emptyRender, setEmptyRender] = createSignal<(() => JSX.Element) | undefined>(() => A)
    render(() => <Control emptyRender={emptyRender()} />)
    expect(screen.getByText('Empty A')).toBeTruthy()

    flush(() => setEmptyRender(() => B))
    expect(screen.queryByText('Empty A')).toBeNull()
    expect(screen.getByText('Empty B')).toBeTruthy()
    expect(cleanedA).toHaveBeenCalledTimes(1)

    flush(() => setEmptyRender(undefined))
    expect(screen.queryByText('Empty B')).toBeNull()
    expect(screen.getByText('No items')).toBeTruthy()
    expect(cleanedB).toHaveBeenCalledTimes(1)
  })

  it.each([
    [
      'MultiSelect tags',
      (props: { renderer: () => JSX.Element }) => (
        <MultiSelect
          items={[
            { value: 'x', label: 'X' },
            { value: 'y', label: 'Y' },
          ]}
          value={['x', 'y']}
          tagRender={props.renderer}
        />
      ),
    ],
    [
      'Select',
      (props: { renderer: () => JSX.Element }) => (
        <Select defaultOpen items={['x', 'y']} itemRender={props.renderer} />
      ),
    ],
    [
      'CommandPalette',
      (props: { renderer: () => JSX.Element }) => (
        <CommandPalette
          items={[{ type: 'group', children: [{ value: 'x' }, { value: 'y' }] }]}
          itemRender={props.renderer}
        />
      ),
    ],
    [
      'DropdownMenu',
      (props: { renderer: () => JSX.Element }) => (
        <DropdownMenu defaultOpen>
          <DropdownMenu.Trigger>Open</DropdownMenu.Trigger>
          <DropdownMenu.Content
            items={[{ label: 'x' }, { label: 'y' }]}
            itemRender={props.renderer}
          />
        </DropdownMenu>
      ),
    ],
    [
      'Breadcrumb',
      (props: { renderer: () => JSX.Element }) => (
        <Breadcrumb items={[{ label: 'x' }, { label: 'y' }]} itemRender={props.renderer} />
      ),
    ],
    [
      'Combobox',
      (props: { renderer: () => JSX.Element }) => (
        <Combobox defaultOpen items={['x', 'y']} itemRender={props.renderer} />
      ),
    ],
    [
      'MultiSelect options',
      (props: { renderer: () => JSX.Element }) => (
        <MultiSelect
          defaultOpen
          items={[
            { value: 'x', label: 'X' },
            { value: 'y', label: 'Y' },
          ]}
          itemRender={props.renderer}
        />
      ),
    ],
    [
      'ContextMenu',
      (props: { renderer: () => JSX.Element }) => (
        <ContextMenu defaultOpen>
          <ContextMenu.Trigger>Open</ContextMenu.Trigger>
          <ContextMenu.Content
            items={[{ label: 'x' }, { label: 'y' }]}
            itemRender={props.renderer}
          />
        </ContextMenu>
      ),
    ],
  ] as const)('%s replaces and cleans up each renderer instance', async (_name, fixture) => {
    const cleanupA = vi.fn<(...args: Array<any>) => void>()
    const cleanupB = vi.fn<(...args: Array<any>) => void>()
    const A = () => {
      onCleanup(cleanupA)
      return <span>A</span>
    }
    const B = () => {
      onCleanup(cleanupB)
      return <span>B</span>
    }
    const [renderer, setRenderer] = createSignal<() => JSX.Element>(() => A)
    const view = render(() =>
      createComponent(fixture, {
        get renderer() {
          return renderer()
        },
      }),
    )
    await waitFor(() => expect(screen.getAllByText('A')).toHaveLength(2))
    flush(() => setRenderer(() => B))
    expect(screen.queryAllByText('A')).toHaveLength(0)
    expect(screen.getAllByText('B')).toHaveLength(2)
    expect(cleanupA).toHaveBeenCalledTimes(2)
    view.unmount()
    expect(cleanupB).toHaveBeenCalledTimes(2)
  })

  it('custom Button inside a trigger cancels before the outer activation', () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const Native = (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...props} />
    const Custom = (props: ButtonProps) => (
      <Button {...props} as={Native} onClick={(event) => event.preventDefault()} />
    )
    const view = render(() => (
      <DropdownMenu onOpenChange={onOpenChange}>
        <DropdownMenu.Trigger as={Custom}>Open</DropdownMenu.Trigger>
        <DropdownMenu.Content items={[{ label: 'x' }]} />
      </DropdownMenu>
    ))
    fireEvent.click(view.getByText('Open'))
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('nested custom overlay triggers cancel before outer activation', () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const Native = (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...props} />
    const Custom = (
      props: Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, 'style'> & {
        style?: JSX.CSSProperties
      },
    ) => (
      <Popover>
        <Popover.Trigger
          {...props}
          as={Native}
          disabled={props.disabled === '' ? true : props.disabled}
          onClick={(event) => event.preventDefault()}
        />
      </Popover>
    )
    const view = render(() => (
      <DropdownMenu onOpenChange={onOpenChange}>
        <DropdownMenu.Trigger as={Custom}>Open</DropdownMenu.Trigger>
      </DropdownMenu>
    ))
    fireEvent.click(view.getByText('Open'))
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('foreign custom root cancels keyboard before activation', () => {
    const iframe = document.createElement('iframe')
    document.body.append(iframe)
    const host = iframe.contentDocument!.createElement('div')
    iframe.contentDocument!.body.append(host)
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const Custom = (props: JSX.HTMLAttributes<HTMLDivElement>) => (
      <div {...props} onKeyDown={(event) => event.preventDefault()} />
    )
    const view = render(
      () => (
        <DropdownMenu onOpenChange={onOpenChange}>
          <DropdownMenu.Trigger as={Custom}>Open</DropdownMenu.Trigger>
          <DropdownMenu.Content items={[{ label: 'x' }]} />
        </DropdownMenu>
      ),
      { container: host },
    )
    try {
      fireEvent.keyDown(host.firstElementChild!, { key: 'Enter' })
      expect(onOpenChange).not.toHaveBeenCalled()
    } finally {
      view.unmount()
      iframe.remove()
    }
  })

  it.each(['main', 'iframe'] as const)(
    'custom trigger keyboard cancellation works in %s',
    (realm) => {
      const iframe = document.createElement('iframe')
      document.body.append(iframe)
      const ownerDocument = realm === 'iframe' ? iframe.contentDocument! : document
      const host = ownerDocument.createElement('div')
      ownerDocument.body.append(host)
      const onOpenChange = vi.fn<(...args: Array<any>) => void>()
      const customKeyDown = vi.fn<(...args: Array<any>) => void>()
      // brace-ui only honors cancellation through its own event model, so a custom root that
      // wants to veto activation does not forward the handler.
      const Custom = (props: JSX.HTMLAttributes<HTMLDivElement>) => {
        const rootProps = omit(props, 'onKeyDown')
        return (
          <div
            {...rootProps}
            onKeyDown={(event) => {
              customKeyDown()
              event.preventDefault()
            }}
          />
        )
      }
      const view = render(
        () => (
          <>
            <Dialog onOpenChange={onOpenChange}>
              <Dialog.Trigger as={Custom}>Modal</Dialog.Trigger>
            </Dialog>
            <Popover onOpenChange={onOpenChange}>
              <Popover.Trigger as={Custom}>Popover</Popover.Trigger>
            </Popover>
            <ContextMenu onOpenChange={onOpenChange}>
              <ContextMenu.Trigger as={Custom}>ContextMenu</ContextMenu.Trigger>
            </ContextMenu>
          </>
        ),
        { container: host },
      )
      try {
        for (const trigger of host.querySelectorAll(
          '[aria-haspopup], [data-slot="context-menu-trigger"]',
        )) {
          const keys = trigger.textContent === 'ContextMenu' ? ['ContextMenu'] : ['Enter', ' ']
          for (const key of keys) {
            fireEvent.keyDown(trigger, { key })
            fireEvent.keyUp(trigger, { key })
          }
          expect(trigger.getAttribute('aria-expanded')).toBe('false')
        }
        expect(customKeyDown).toHaveBeenCalledTimes(5)
        expect(onOpenChange).not.toHaveBeenCalled()
      } finally {
        view.unmount()
        host.remove()
        iframe.remove()
      }
    },
  )

  it.each(['main', 'iframe'] as const)(
    'dropdownMenu follows brace-ui when a custom trigger prevents default keydown in %s',
    (realm) => {
      const iframe = document.createElement('iframe')
      document.body.append(iframe)
      const ownerDocument = realm === 'iframe' ? iframe.contentDocument! : document
      const host = ownerDocument.createElement('div')
      ownerDocument.body.append(host)
      const onOpenChange = vi.fn<(...args: Array<any>) => void>()
      const Custom = (props: JSX.HTMLAttributes<HTMLDivElement>) => (
        <div
          {...props}
          onKeyDown={(event) => {
            event.preventDefault()
            callHandler(event, props.onKeyDown)
          }}
        />
      )
      const view = render(
        () => (
          <DropdownMenu onOpenChange={onOpenChange}>
            <DropdownMenu.Trigger as={Custom}>DropdownMenu</DropdownMenu.Trigger>
          </DropdownMenu>
        ),
        { container: host },
      )
      try {
        const trigger = host.querySelector('[aria-haspopup]')!
        fireEvent.keyDown(trigger, { key: 'Enter' })
        expect(onOpenChange).not.toHaveBeenCalled()
        fireEvent.keyDown(trigger, { key: ' ' })
        fireEvent.keyUp(trigger, { key: ' ' })
        // brace-ui opens on Space keyup even when a wrapping component prevented the keydown.
        expect(onOpenChange).toHaveBeenCalledTimes(1)
      } finally {
        view.unmount()
        host.remove()
        iframe.remove()
      }
    },
  )

  it.each(['main', 'iframe'] as const)('custom keyup can cancel Space in %s', (realm) => {
    const iframe = document.createElement('iframe')
    document.body.append(iframe)
    const ownerDocument = realm === 'iframe' ? iframe.contentDocument! : document
    const host = ownerDocument.createElement('div')
    ownerDocument.body.append(host)
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const customKeyUp = vi.fn<(...args: Array<any>) => void>()
    const Custom = (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
      <button
        {...props}
        onKeyUp={(event) => {
          customKeyUp()
          event.preventDefault()
          callHandler(event, props.onKeyUp)
        }}
      />
    )
    const view = render(
      () => (
        <DropdownMenu onOpenChange={onOpenChange}>
          <DropdownMenu.Trigger as={Custom}>Open</DropdownMenu.Trigger>
        </DropdownMenu>
      ),
      { container: host },
    )
    try {
      fireEvent.keyDown(host.firstElementChild!, { key: ' ' })
      fireEvent.keyUp(host.firstElementChild!, { key: ' ' })
      expect(customKeyUp).toHaveBeenCalledOnce()
      expect(onOpenChange).not.toHaveBeenCalled()
    } finally {
      view.unmount()
      host.remove()
      iframe.remove()
    }
  })

  it('normal forwarded keyboard events work without a forwarded ref', () => {
    const keyDown = vi.fn<(...args: Array<any>) => void>()
    const Custom = (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => {
      const attributes = omit(props, 'ref')
      return <button {...attributes}>Action</button>
    }
    const view = render(() => <Button as={Custom} onKeyDown={keyDown} />)
    fireEvent.keyDown(view.getByText('Action'), { key: 'Escape' })
    expect(keyDown).toHaveBeenCalledOnce()
  })

  it('button custom input preserves the custom root input type', () => {
    const Input = (props: JSX.InputHTMLAttributes<HTMLInputElement>) => (
      <input type="file" {...props} />
    )
    const view = render(() => <Button as={Input} />)
    expect((view.container.firstChild as HTMLInputElement).type).toBe('file')
  })

  it('native string Button custom input preserves explicit type', () => {
    const view = render(() => <Button as="input" type="file" />)
    expect((view.container.firstChild as HTMLInputElement).type).toBe('file')
  })

  it('dropdownMenu headerRender, footerRender and itemRender render expected content', () => {
    const TopComponent = (props: { sub: boolean }) => (
      <div data-testid="top-comp">Sub: {String(props.sub)}</div>
    )
    const BottomComponent = () => <div data-testid="bottom-comp">Static Bottom</div>
    const ItemComponent = (props: { item: { label?: JSX.Element } }) => (
      <div data-testid="item-comp">{props.item.label}</div>
    )
    const view = render(() => (
      <DropdownMenu open>
        <DropdownMenu.Trigger>Open</DropdownMenu.Trigger>
        <DropdownMenu.Content
          items={[{ label: 'Custom Item' }]}
          headerRender={TopComponent}
          footerRender={BottomComponent}
          itemRender={ItemComponent}
        />
      </DropdownMenu>
    ))
    expect(screen.getByTestId('top-comp').textContent).toBe('Sub: false')
    expect(screen.getByTestId('bottom-comp').textContent).toBe('Static Bottom')
    expect(screen.getByTestId('item-comp').textContent).toBe('Custom Item')
    view.unmount()
  })

  it('kbdGroup separator accepts string, number, and Component', () => {
    const CustomSep = (props: { index: number }) => <span>#{props.index}</span>
    const view1 = render(() => <KbdGroup items={['⌘', 'K']} separator="~" />)
    expect(view1.container.textContent).toContain('~')
    view1.unmount()

    const view2 = render(() => <KbdGroup items={['⌘', 'K']} separator={CustomSep} />)
    expect(view2.container.textContent).toContain('#0')
    view2.unmount()
  })

  it('list itemRender accepts Component', () => {
    const view = render(() => (
      <List items={['a', 'b']} itemRender={(props: { item: string }) => <li>{props.item}</li>} />
    ))
    expect(view.container.textContent).toBe('ab')
    view.unmount()
  })

  it('alertDialog host dialogRender accepts Component and custom accepts both', () => {
    const ComponentRender = () => <div>Component Dialog</div>
    const view = render(() => <AlertDialog dialogRender={ComponentRender} />)

    const handle1 = AlertDialog.custom(<div>Static Custom Dialog</div>)
    flush()
    expect(screen.getByText('Static Custom Dialog')).toBeTruthy()
    handle1.close()

    const handle2 = AlertDialog.custom(ComponentRender)
    flush()
    expect(screen.getByText('Component Dialog')).toBeTruthy()
    handle2.close()

    view.unmount()
  })
})
