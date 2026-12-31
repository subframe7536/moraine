import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { Show, createSignal, flush } from 'solid-js'
import { describe, expect, vi, it } from 'vitest'

import { finishExitMotion } from '../../../test-util/overlay-test'
import { Popover } from '../../popover/popover'

// Ported from the pre-brace-ui `popper.test.tsx`; the shared popper primitives are now covered
// through `Popover`, which is built on brace-ui.
describe('popper behavior through Popover', () => {
  it('renders plain content children only while open and keeps them reactive', async () => {
    const [label, setLabel] = createSignal('First')
    const screen = render(() => (
      <Popover>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Content>
          <span data-testid="plain-content">{label()}</span>
        </Popover.Content>
      </Popover>
    ))

    expect(document.querySelector('[data-testid="plain-content"]')).toBeNull()
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() =>
      expect(document.querySelector('[data-testid="plain-content"]')?.textContent).toBe('First'),
    )
    flush(() => setLabel('Second'))
    expect(document.querySelector('[data-testid="plain-content"]')?.textContent).toBe('Second')
  })

  it('force-mounts closed content without activating open-state resources', async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const screen = render(() => (
      <Popover forceMount preventScroll onOpenChange={onOpenChange}>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Content>Content</Popover.Content>
      </Popover>
    ))

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="popover-content"]')).not.toBeNull()
    })
    const content = document.body.querySelector('[data-slot="popover-content"]')
    expect(content?.hasAttribute('data-closed')).toBe(true)
    expect(content?.hasAttribute('data-expanded')).toBe(false)
    expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('false')
    expect(document.body.style.overflow).toBe('')

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('unmounts the content host after closing', async () => {
    const screen = render(() => (
      <Popover>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Content data-testid="content-host">Content</Popover.Content>
      </Popover>
    ))

    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    const host = await waitFor(() => {
      const element = document.body.querySelector<HTMLElement>('[data-testid="content-host"]')
      expect(element).not.toBeNull()
      return element!
    })

    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await finishExitMotion(host)
    await waitFor(() =>
      expect(document.body.querySelector('[data-testid="content-host"]')).toBeNull(),
    )
  })

  // brace-ui marks a handled Escape internally instead of calling `preventDefault`, so only the
  // dismissal itself is asserted.
  it('ignores secondary pointer dismissal and dismisses on Escape', async () => {
    const outside = document.createElement('button')
    document.body.append(outside)
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const screen = render(() => (
      <Popover defaultOpen onOpenChange={onOpenChange}>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Content>Content</Popover.Content>
      </Popover>
    ))

    fireEvent.pointerDown(outside, { button: 2 })
    expect(onOpenChange).not.toHaveBeenCalled()

    fireEvent.keyDown(document.body.querySelector('[data-slot="popover-content"]')!, {
      key: 'Escape',
    })
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
    screen.unmount()
    outside.remove()
  })

  it('ignores Escape while an IME composition is active', async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const screen = render(() => (
      <Popover defaultOpen onOpenChange={onOpenChange}>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Content>
          <input />
        </Popover.Content>
      </Popover>
    ))
    const input = document.body.querySelector('input')!

    fireEvent.compositionStart(input)
    fireEvent.keyDown(input, { key: 'Escape', isComposing: true })
    expect(onOpenChange).not.toHaveBeenCalled()
    fireEvent.compositionEnd(input)
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 100)
    })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
    screen.unmount()
  })

  it('follows preventScroll reactively through brace-ui while open', async () => {
    const [open, setOpen] = createSignal(true)
    const [preventScroll, setPreventScroll] = createSignal(true)
    const screen = render(() => (
      <Popover open={open()} forceMount preventScroll={preventScroll()}>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Content>Content</Popover.Content>
      </Popover>
    ))
    try {
      await waitFor(() => expect(document.body.style.overflow).toBe('hidden'))
      // brace-ui reads preventScroll live instead of keeping the value from the open cycle.
      flush(() => setPreventScroll(false))
      await waitFor(() => expect(document.body.style.overflow).toBe(''))
      flush(() => setPreventScroll(true))
      await waitFor(() => expect(document.body.style.overflow).toBe('hidden'))

      flush(() => setOpen(false))
      await finishExitMotion()
      await waitFor(() => expect(document.body.style.overflow).toBe(''))

      flush(() => setOpen(true))
      await waitFor(() => expect(document.body.style.overflow).toBe('hidden'))
    } finally {
      screen.unmount()
    }
  })

  it('reopens the content after a rapid close and reopen', async () => {
    const [open, setOpen] = createSignal(true)
    render(() => (
      <Popover open={open()}>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Content>Content</Popover.Content>
      </Popover>
    ))

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="popover-content"]')).not.toBeNull()
    })
    flush(() => setOpen(false))
    await Promise.resolve()
    flush(() => setOpen(true))

    // brace-ui owns presence: without exit animations (jsdom) it unmounts at once, so the reopen
    // may mount a new element; only one open content is left.
    await waitFor(() => {
      const contents = document.body.querySelectorAll('[data-slot="popover-content"]')
      expect(contents).toHaveLength(1)
      expect(contents[0]!.hasAttribute('data-expanded')).toBe(true)
    })
  })

  it('releases scroll lock when conditional content unmounts', async () => {
    const [showContent, setShowContent] = createSignal(true)
    render(() => (
      <Popover defaultOpen preventScroll>
        <Popover.Trigger>Open</Popover.Trigger>
        <Show when={showContent()}>
          <Popover.Content>Content</Popover.Content>
        </Show>
      </Popover>
    ))

    await waitFor(() => expect(document.body.style.overflow).toBe('hidden'))
    flush(() => setShowContent(false))
    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="popover-content"]')).toBeNull()
      expect(document.body.style.overflow).toBe('')
    })
  })

  it('retargets positioning when the trigger is replaced', async () => {
    const [useFirstTrigger, setUseFirstTrigger] = createSignal(true)
    const rect = (left: number, top: number) => () =>
      ({
        bottom: top + 10,
        height: 10,
        left,
        right: left + 10,
        top,
        width: 10,
        x: left,
        y: top,
        toJSON: () => undefined,
      }) as DOMRect
    render(() => (
      <Popover open placement="bottom" align="start" flip={false} slide={false} gutter={0}>
        <Show
          when={useFirstTrigger()}
          fallback={
            <Popover.Trigger
              ref={(element: HTMLElement) => {
                element.getBoundingClientRect = rect(110, 40)
              }}
            >
              Second
            </Popover.Trigger>
          }
        >
          <Popover.Trigger
            ref={(element: HTMLElement) => {
              element.getBoundingClientRect = rect(10, 10)
            }}
          >
            First
          </Popover.Trigger>
        </Show>
        <Popover.Content>Content</Popover.Content>
      </Popover>
    ))

    const positioner = await waitFor(() => {
      const element = document.body.querySelector<HTMLElement>('[data-slot="popover-positioner"]')
      expect(element?.style.transform).toBe('translate3d(10px, 20px, 0px)')
      return element!
    })

    flush(() => setUseFirstTrigger(false))
    await waitFor(() => {
      expect(positioner.style.transform).toBe('translate3d(110px, 50px, 0px)')
    })
  })

  it('delays touch outside dismissal until a completed tap', async () => {
    const outside = document.createElement('button')
    document.body.append(outside)
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const screen = render(() => (
      <Popover defaultOpen onOpenChange={onOpenChange}>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Content>Content</Popover.Content>
      </Popover>
    ))
    fireEvent.pointerDown(outside, { pointerId: 1, pointerType: 'touch' })
    expect(onOpenChange).not.toHaveBeenCalled()
    fireEvent.pointerUp(outside, { pointerId: 1, pointerType: 'touch' })
    fireEvent.click(outside)
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
    screen.unmount()
    outside.remove()
  })
})
