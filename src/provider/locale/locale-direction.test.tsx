import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { useDirection } from 'brace-ui/direction-provider'
import { createSignal, flush } from 'solid-js'
import { describe, expect, vi, it } from 'vitest'

import { Dialog } from '../../components/dialog/dialog'
import { DropdownMenu } from '../../components/dropdown-menu/dropdown-menu'
import { Popover } from '../../components/popover/popover'
import { Sheet } from '../../components/sheet/sheet'
import { Slider } from '../../components/slider/slider'
import { stubViewportSize } from '../../test-util/overlay-test'
import { MoraineProvider } from '../moraine-provider'
describe('moraine direction', () => {
  it('keeps children mounted when dir toggles', () => {
    const previousDirection = document.documentElement.getAttribute('dir')
    document.documentElement.removeAttribute('dir')
    const [dir, setDir] = createSignal<'rtl' | undefined>()
    try {
      const screen = render(() => (
        <MoraineProvider dir={dir()}>
          <input data-testid="field" />
        </MoraineProvider>
      ))
      const field = screen.getByTestId<HTMLInputElement>('field')
      field.focus()
      field.value = 'typed'

      setDir('rtl')
      flush()
      expect(screen.getByTestId('field')).toBe(field)
      expect(field.value).toBe('typed')
      expect(document.activeElement).toBe(field)

      setDir(undefined)
      flush()
      expect(screen.getByTestId('field')).toBe(field)
      expect(field.value).toBe('typed')
    } finally {
      if (previousDirection !== null) {
        document.documentElement.setAttribute('dir', previousDirection)
      }
    }
  })

  it('follows html dir changes under a provider without dir', async () => {
    const previousDirection = document.documentElement.getAttribute('dir')
    document.documentElement.removeAttribute('dir')
    function Probe() {
      const direction = useDirection()
      return <i data-testid="probe">{direction()}</i>
    }
    try {
      const screen = render(() => (
        <MoraineProvider>
          <Probe />
        </MoraineProvider>
      ))
      expect(screen.getByTestId('probe').textContent).toBe('ltr')
      document.documentElement.setAttribute('dir', 'rtl')
      await waitFor(() => {
        flush()
        expect(screen.getByTestId('probe').textContent).toBe('rtl')
      })
    } finally {
      if (previousDirection === null) {
        document.documentElement.removeAttribute('dir')
      } else {
        document.documentElement.setAttribute('dir', previousDirection)
      }
    }
  })

  it('observes <html dir> once for nested providers and not under an explicit dir', async () => {
    const previousDirection = document.documentElement.getAttribute('dir')
    document.documentElement.removeAttribute('dir')
    const observed: Array<MutationObserver> = []
    const NativeObserver = globalThis.MutationObserver
    vi.stubGlobal(
      'MutationObserver',
      class extends NativeObserver {
        constructor(callback: MutationCallback) {
          super(callback)
          observed.push(this)
        }
      },
    )
    function Probe(props: { id: string }) {
      const direction = useDirection()
      return <i data-testid={props.id}>{direction()}</i>
    }
    try {
      const screen = render(() => (
        <MoraineProvider>
          <MoraineProvider>
            <Probe id="inherits" />
            <MoraineProvider dir="rtl">
              <Probe id="explicit" />
            </MoraineProvider>
            <MoraineProvider dir={null}>
              <Probe id="cleared" />
            </MoraineProvider>
          </MoraineProvider>
        </MoraineProvider>
      ))
      flush()
      // The root provider and the one that clears `dir` read the document; the others do not.
      expect(observed).toHaveLength(2)
      expect(screen.getByTestId('explicit').textContent).toBe('rtl')

      document.documentElement.setAttribute('dir', 'rtl')
      await waitFor(() => {
        expect(screen.getByTestId('inherits').textContent).toBe('rtl')
        expect(screen.getByTestId('cleared').textContent).toBe('rtl')
      })
    } finally {
      vi.unstubAllGlobals()
      if (previousDirection === null) {
        document.documentElement.removeAttribute('dir')
      } else {
        document.documentElement.setAttribute('dir', previousDirection)
      }
    }
  })

  it('flips slider arrow keys from html dir without a provider', () => {
    const previousDirection = document.documentElement.getAttribute('dir')
    document.documentElement.setAttribute('dir', 'rtl')
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    try {
      const screen = render(() => <Slider defaultValue={45} onValueChange={onValueChange} />)
      const sliderInput = screen.getByRole('slider')

      fireEvent.keyDown(sliderInput, { key: 'ArrowRight' })

      expect(onValueChange).toHaveBeenLastCalledWith(44)
    } finally {
      if (previousDirection === null) {
        document.documentElement.removeAttribute('dir')
      } else {
        document.documentElement.setAttribute('dir', previousDirection)
      }
    }
  })

  it('flips slider arrow keys from the provider without a dir attribute', () => {
    const previousDirection = document.documentElement.getAttribute('dir')
    document.documentElement.removeAttribute('dir')
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    try {
      const screen = render(() => (
        <MoraineProvider dir="rtl">
          <Slider defaultValue={45} onValueChange={onValueChange} />
        </MoraineProvider>
      ))
      const sliderInput = screen.getByRole('slider')

      fireEvent.keyDown(sliderInput, { key: 'ArrowRight' })

      expect(sliderInput.closest('[dir]')).toBeNull()
      expect(onValueChange).toHaveBeenLastCalledWith(44)
    } finally {
      if (previousDirection === null) {
        document.documentElement.removeAttribute('dir')
      } else {
        document.documentElement.setAttribute('dir', previousDirection)
      }
    }
  })

  it('lets a dir attribute on the slider win over the provider', () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <MoraineProvider dir="rtl">
        <Slider dir="ltr" defaultValue={45} onValueChange={onValueChange} />
      </MoraineProvider>
    ))

    fireEvent.keyDown(screen.getByRole('slider'), {
      key: 'ArrowRight',
    })

    expect(onValueChange).toHaveBeenLastCalledWith(46)
  })

  it('opens a dropdown submenu with the logical RTL arrow from the provider', async () => {
    const previousDirection = document.documentElement.dir
    document.documentElement.dir = ''
    try {
      const screen = render(() => (
        <MoraineProvider dir="rtl">
          <DropdownMenu defaultOpen preventScroll={false}>
            <DropdownMenu.Trigger as="button" type="button">
              Actions
            </DropdownMenu.Trigger>
            <DropdownMenu.Content
              items={[{ label: 'More', children: [{ label: 'Nested action' }] }]}
            />
          </DropdownMenu>
        </MoraineProvider>
      ))

      const submenuTrigger = await waitFor(() => {
        const item = Array.from(document.body.querySelectorAll('[role="menuitem"]')).find(
          (element) => element.textContent?.includes('More'),
        )
        expect(item).toBeInstanceOf(HTMLElement)
        return item as HTMLElement
      })
      submenuTrigger.focus()
      fireEvent.pointerMove(submenuTrigger)
      fireEvent.keyDown(submenuTrigger, { key: 'ArrowLeft' })

      await waitFor(() => {
        expect(submenuTrigger.getAttribute('aria-expanded')).toBe('true')
        expect(document.body.textContent).toContain('Nested action')
      })
      expect(screen.getByRole('button', { name: 'Actions' })).toBeTruthy()
    } finally {
      document.documentElement.dir = previousDirection
    }
  })

  it('sets dir on portaled popover, dialog, and sheet content', () => {
    render(() => (
      <MoraineProvider dir="rtl">
        <Popover open>
          <Popover.Trigger as="button" type="button">
            Open
          </Popover.Trigger>
          <Popover.Content>Panel</Popover.Content>
        </Popover>
        <Dialog open>
          <Dialog.Content>Dialog</Dialog.Content>
        </Dialog>
        <Sheet open>
          <Sheet.Content>Sheet</Sheet.Content>
        </Sheet>
      </MoraineProvider>
    ))

    const content = document.body.querySelector('[data-slot="popover-content"]')
    expect(content?.parentElement?.getAttribute('dir')).toBe('rtl')
    expect(document.body.querySelector('[data-slot="dialog-content"]')?.getAttribute('dir')).toBe(
      'rtl',
    )
    expect(document.body.querySelector('[data-slot="sheet-content"]')?.getAttribute('dir')).toBe(
      'rtl',
    )
  })

  it('lets a dir attribute on portaled content win over the provider', () => {
    render(() => (
      <MoraineProvider dir="rtl">
        <Popover open>
          <Popover.Trigger as="button" type="button">
            Open
          </Popover.Trigger>
          <Popover.Content dir="ltr">Panel</Popover.Content>
        </Popover>
        <Dialog open>
          <Dialog.Content dir="ltr">Dialog</Dialog.Content>
        </Dialog>
        <Sheet open>
          <Sheet.Content dir="ltr">Sheet</Sheet.Content>
        </Sheet>
      </MoraineProvider>
    ))

    const content = document.body.querySelector('[data-slot="popover-content"]')
    expect(content?.parentElement?.getAttribute('dir')).toBe('ltr')
    expect(document.body.querySelector('[data-slot="dialog-content"]')?.getAttribute('dir')).toBe(
      'ltr',
    )
    expect(document.body.querySelector('[data-slot="sheet-content"]')?.getAttribute('dir')).toBe(
      'ltr',
    )
  })

  it.each([
    ['html dir without a provider', 'rtl', false, undefined, 70],
    ['html dir under a provider without dir', 'rtl', true, undefined, 70],
    ['ltr html dir under a provider without dir', 'ltr', true, undefined, 100],
    ['provider dir over html dir', 'ltr', true, 'rtl' as const, 70],
  ])(
    'resolves start-aligned popup placement from %s',
    async (_name, htmlDir, withProvider, providerDir, expectedX) => {
      const previousDirection = document.documentElement.getAttribute('dir')
      document.documentElement.setAttribute('dir', htmlDir)
      const restoreViewport = stubViewportSize(1000)
      const rect = vi
        .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
        .mockImplementation(function (this: HTMLElement) {
          const slot = this.getAttribute('data-slot')
          const left = slot === 'popover-trigger' ? 100 : 0
          const width = slot === 'popover-trigger' ? 50 : slot === 'popover-positioner' ? 80 : 0
          return {
            x: left,
            y: 0,
            left,
            top: 0,
            width,
            height: 20,
            right: left + width,
            bottom: 20,
            toJSON: () => ({}),
          }
        })
      const offsetWidth = vi
        .spyOn(HTMLElement.prototype, 'offsetWidth', 'get')
        .mockImplementation(function (this: HTMLElement) {
          return this.getAttribute('data-slot') === 'popover-positioner' ? 80 : 0
        })
      try {
        const popover = () => (
          <Popover defaultOpen placement="bottom" align="start">
            <Popover.Trigger>Open</Popover.Trigger>
            <Popover.Content>Panel</Popover.Content>
          </Popover>
        )
        render(() =>
          withProvider ? (
            <MoraineProvider dir={providerDir}>{popover()}</MoraineProvider>
          ) : (
            popover()
          ),
        )
        await waitFor(() => {
          const positioner = document.body.querySelector<HTMLElement>(
            '[data-slot="popover-positioner"]',
          )
          expect(positioner?.style.transform).toBe(`translate3d(${expectedX}px, 24px, 0px)`)
        })
      } finally {
        rect.mockRestore()
        offsetWidth.mockRestore()
        restoreViewport()
        if (previousDirection === null) {
          document.documentElement.removeAttribute('dir')
        } else {
          document.documentElement.setAttribute('dir', previousDirection)
        }
      }
    },
  )
})
