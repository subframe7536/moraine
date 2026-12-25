import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import type { JSX } from '@solidjs/web'
import { Show, createSignal, flush } from 'solid-js'
import { afterEach, describe, expect, vi, it } from 'vitest'

import { callHandler } from '../../shared/utils'
import { finishExitMotion, stubViewportSize } from '../../test-util/overlay-test'
import { Button } from '../button'
import type { ButtonProps } from '../button'

import { Popover } from './popover'
function clickPrimaryMouse(
  target: Element,
  options: { pointerId?: number; detail?: number; onAfterPointerDown?: () => void } = {},
) {
  const pointerId = options.pointerId ?? 1
  const detail = options.detail ?? 1
  const pointerDown = new PointerEvent('pointerdown', {
    bubbles: true,
    cancelable: true,
    button: 0,
    pointerId,
    pointerType: 'mouse',
  })
  const pointerUp = new PointerEvent('pointerup', {
    bubbles: true,
    cancelable: true,
    button: 0,
    pointerId,
    pointerType: 'mouse',
  })
  const click = new MouseEvent('click', {
    bubbles: true,
    cancelable: true,
    button: 0,
    detail,
  })
  target.dispatchEvent(pointerDown)
  options.onAfterPointerDown?.()
  target.dispatchEvent(pointerUp)
  target.dispatchEvent(click)
  return { pointerDown, pointerUp, click }
}

describe('popover', () => {
  it('ignores a detached custom trigger root and rebinds its replacement', async () => {
    let setVisible!: (value: boolean) => void
    const errors: Array<string> = []
    const handleError = (event: ErrorEvent) => {
      errors.push(event.message)
      event.preventDefault()
    }
    window.addEventListener('error', handleError)
    const screen = render(() => {
      const [visible, setValue] = createSignal(true)
      setVisible = setValue
      const CustomTrigger = (props: ButtonProps) => (
        <Show when={visible()}>
          <Button {...props} />
        </Show>
      )
      return (
        <Popover>
          <Popover.Trigger as={CustomTrigger}>Replaceable trigger</Popover.Trigger>
          <Popover.Content>Replacement content</Popover.Content>
        </Popover>
      )
    })
    try {
      const original = screen.getByRole('button', { name: 'Replaceable trigger' })
      flush(() => setVisible(false))
      await waitFor(() => expect(original.isConnected).toBe(false))
      fireEvent.click(document.body)
      fireEvent.click(original)
      expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
      flush(() => setVisible(true))
      const replacement = await screen.findByRole('button', { name: 'Replaceable trigger' })
      expect(replacement).not.toBe(original)
      fireEvent.click(replacement)
      await waitFor(() =>
        expect(document.querySelector('[data-slot="popover-content"]')?.textContent).toBe(
          'Replacement content',
        ),
      )
      screen.unmount()
      fireEvent.click(document.body)
      expect(errors).toEqual([])
    } finally {
      screen.unmount()
      window.removeEventListener('error', handleError)
    }
  })

  it('honors a custom trigger that cancels click before forwarding it', async () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const CancelingButton = (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
      <button
        {...props}
        onClick={(event) => {
          event.preventDefault()
          callHandler(event, props.onClick)
        }}
      />
    )
    const screen = render(() => (
      <Popover onOpenChange={onOpenChange}>
        <Popover.Trigger as={CancelingButton}>Trigger</Popover.Trigger>
        <Popover.Content>Content</Popover.Content>
      </Popover>
    ))

    fireEvent.click(screen.getByText('Trigger'))
    await Promise.resolve()
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('opens in the trigger Document when the trigger is in an iframe', async () => {
    const iframe = document.createElement('iframe')
    document.body.append(iframe)
    const ownerDocument = iframe.contentDocument!
    const host = ownerDocument.createElement('div')
    ownerDocument.body.append(host)
    const screen = render(
      () => (
        <Popover>
          <Popover.Trigger>Foreign popover</Popover.Trigger>
          <Popover.Content>Content</Popover.Content>
        </Popover>
      ),
      { container: host },
    )
    try {
      const trigger = host.querySelector<HTMLElement>('[data-slot="popover-trigger"]')!
      fireEvent.click(trigger)
      await waitFor(() =>
        expect(ownerDocument.body.querySelector('[data-slot="popover-content"]')).not.toBeNull(),
      )
      expect(document.body.querySelector('[data-slot="popover-content"]')).toBeNull()
    } finally {
      screen.unmount()
      iframe.remove()
    }
  })

  it.each([0, 100])('keeps hover content open when clicked after %i ms', async (delay) => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Popover openOnHover openDelay={100} closeDelay={100} onOpenChange={onOpenChange}>
        <Popover.Trigger>Hover target</Popover.Trigger>
        <Popover.Content>{'Hover content'}</Popover.Content>
      </Popover>
    ))
    const trigger = screen.getByText('Hover target')
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(delay)
    fireEvent.pointerDown(trigger, { pointerType: 'mouse' })
    fireEvent.focus(trigger)
    fireEvent.click(trigger)
    await vi.advanceTimersByTimeAsync(200)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(onOpenChange.mock.calls).toEqual([[true, expect.anything()]])
    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(100)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('a disabled hover trigger does not open on hover, focus, or click', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Popover openOnHover openDelay={50} onOpenChange={onOpenChange}>
        <Popover.Trigger as="span" disabled>
          Hover target
        </Popover.Trigger>
        <Popover.Content>{'Hover content'}</Popover.Content>
      </Popover>
    ))
    const trigger = screen.getByText('Hover target')
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' })
    fireEvent.focus(trigger)
    fireEvent.click(trigger)
    await vi.advanceTimersByTimeAsync(100)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('renders content as a dialog in a portal outside the trigger container', () => {
    const screen = render(() => (
      <Popover open>
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Popover content'}</Popover.Content>
      </Popover>
    ))

    const dialog = document.body.querySelector('[role="dialog"]')

    expect(dialog?.textContent).toContain('Popover content')
    expect(screen.container.contains(dialog)).toBe(false)
  })

  it('renders the trigger content as a native button root', () => {
    render(() => (
      <Popover open>
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Popover content'}</Popover.Content>
      </Popover>
    ))

    const trigger = document.body.querySelector('[data-slot="popover-trigger"]')

    expect(trigger?.tagName).toBe('BUTTON')
    expect(trigger?.getAttribute('type')).toBe('button')
    expect(trigger?.getAttribute('aria-haspopup')).toBe('dialog')
    expect(trigger?.getAttribute('aria-expanded')).toBe('true')
    expect(trigger?.hasAttribute('data-expanded')).toBe(true)
    expect(trigger?.hasAttribute('data-closed')).toBe(false)
    expect(document.getElementById(trigger?.getAttribute('aria-controls') ?? '')).not.toBeNull()
  })

  it('renders an anchor trigger root', () => {
    render(() => (
      <Popover open>
        <Popover.Trigger as="a" href="#options">
          Options
        </Popover.Trigger>
        <Popover.Content>{'Popover content'}</Popover.Content>
      </Popover>
    ))

    const trigger = document.body.querySelector(
      '[data-slot="popover-trigger"]',
    ) as HTMLAnchorElement
    expect(trigger.tagName).toBe('A')
    expect(trigger.getAttribute('href')).toBe('#options')
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog')
  })

  it('supports polymorphic div trigger with keyboard Enter and Space activation', async () => {
    const screen = render(() => (
      <Popover>
        <Popover.Trigger as="div" data-testid="poly-popover-trigger">
          Options
        </Popover.Trigger>
        <Popover.Content>Popover content</Popover.Content>
      </Popover>
    ))

    const trigger = screen.getByTestId('poly-popover-trigger')
    expect(trigger.tagName).toBe('DIV')
    expect(trigger.getAttribute('role')).toBe('button')
    expect(trigger.getAttribute('tabindex')).toBe('0')

    // Press Enter to open
    trigger.focus()
    fireEvent.keyDown(trigger, { key: 'Enter' })
    await waitFor(() => {
      expect(trigger.getAttribute('aria-expanded')).toBe('true')
      expect(document.querySelector('[data-slot="popover-content"]')?.textContent).toBe(
        'Popover content',
      )
    })

    // Press Enter to close
    fireEvent.keyDown(trigger, { key: 'Enter' })
    await waitFor(() => {
      expect(trigger.getAttribute('aria-expanded')).toBe('false')
      expect(trigger.hasAttribute('data-closed')).toBe(true)
    })

    // Press Space (keydown + keyup) to open
    fireEvent.keyDown(trigger, { key: ' ' })
    fireEvent.keyUp(trigger, { key: ' ' })
    await waitFor(() => {
      expect(trigger.getAttribute('aria-expanded')).toBe('true')
      expect(trigger.hasAttribute('data-expanded')).toBe(true)
    })

    // Press Space (keydown + keyup) to close
    fireEvent.keyDown(trigger, { key: ' ' })
    fireEvent.keyUp(trigger, { key: ' ' })
    await waitFor(() => {
      expect(trigger.getAttribute('aria-expanded')).toBe('false')
      expect(trigger.hasAttribute('data-closed')).toBe(true)
    })
  })

  it('keeps trigger ARIA state reactive through controlled open and exit presence', async () => {
    const [open, setOpen] = createSignal(false)
    const screen = render(() => (
      <Popover open={open()}>
        <Popover.Trigger>Trigger</Popover.Trigger>
        <Popover.Content>Content</Popover.Content>
      </Popover>
    ))
    const trigger = screen.getByRole<HTMLButtonElement>('button', { name: 'Trigger' })

    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(trigger.hasAttribute('data-closed')).toBe(true)
    expect(trigger.hasAttribute('aria-controls')).toBe(false)
    flush(() => setOpen(true))
    await waitFor(() => {
      expect(trigger.getAttribute('aria-expanded')).toBe('true')
      expect(trigger.hasAttribute('data-expanded')).toBe(true)
      expect(document.getElementById(trigger.getAttribute('aria-controls')!)).not.toBeNull()
    })

    flush(() => setOpen(false))
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'))
    expect(document.getElementById(trigger.getAttribute('aria-controls')!)).not.toBeNull()
    await finishExitMotion()
    await waitFor(() => expect(trigger.hasAttribute('aria-controls')).toBe(false))
  })

  it('opens hover mode only for mouse pointers', async () => {
    vi.useFakeTimers()
    const screen = render(() => (
      <Popover openOnHover openDelay={50}>
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Mouse content'}</Popover.Content>
      </Popover>
    ))
    const trigger = screen.getByRole('button')

    fireEvent.pointerEnter(trigger, { pointerType: 'touch' })
    fireEvent.pointerEnter(trigger, { pointerType: 'pen' })
    await vi.advanceTimersByTimeAsync(50)
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()

    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(50)
    expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain('Mouse content')
  })

  it('does not refocus trigger or reopen when dismissed by pointer leave in hover mode', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Popover openOnHover openDelay={50} closeDelay={50} onOpenChange={onOpenChange}>
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Mouse content'}</Popover.Content>
      </Popover>
    ))
    const trigger = screen.getByRole('button')

    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything())
    const content = document.body.querySelector<HTMLElement>('[data-slot="popover-content"]')
    expect(content).not.toBeNull()

    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())

    await finishExitMotion(content)

    expect(document.activeElement).not.toBe(trigger)
    await vi.advanceTimersByTimeAsync(100)
    expect(onOpenChange).toHaveBeenCalledTimes(2)
    expect(document.body.querySelector('[data-slot="popover-content"]')).toBeNull()
  })

  it('does not refocus trigger or reopen when pointer leaves content in hover mode', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Popover openOnHover openDelay={50} closeDelay={50} onOpenChange={onOpenChange}>
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Hover content'}</Popover.Content>
      </Popover>
    ))
    const trigger = screen.getByRole('button')

    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything())
    const content = document.body.querySelector<HTMLElement>('[data-slot="popover-content"]')
    expect(content).not.toBeNull()

    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' })
    fireEvent.pointerEnter(content!, { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).toHaveBeenCalledTimes(1)

    fireEvent.pointerLeave(content!, { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())

    await finishExitMotion(content)

    expect(document.activeElement).not.toBe(trigger)
    await vi.advanceTimersByTimeAsync(100)
    expect(onOpenChange).toHaveBeenCalledTimes(2)
    expect(document.body.querySelector('[data-slot="popover-content"]')).toBeNull()
  })

  it('focuses the finalFocus target instead of the trigger after close', async () => {
    const target = document.createElement('button')
    document.body.append(target)
    const screen = render(() => (
      <Popover finalFocus={() => target}>
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Content'}</Popover.Content>
      </Popover>
    ))
    fireEvent.click(screen.getByRole('button'))
    const content = document.body.querySelector<HTMLElement>('[data-slot="popover-content"]')
    expect(content).not.toBeNull()

    content!.focus()
    fireEvent.keyDown(content!, { key: 'Escape' })
    await finishExitMotion(content)

    expect(document.activeElement).toBe(target)
    target.remove()
  })

  it('skips the close-time focus restore when finalFocus is false', async () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Popover finalFocus={false} onOpenChange={onOpenChange}>
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Content'}</Popover.Content>
      </Popover>
    ))
    const trigger = screen.getByRole('button')
    fireEvent.click(trigger)
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything())
    const content = document.body.querySelector<HTMLElement>('[data-slot="popover-content"]')
    expect(content).not.toBeNull()

    content!.focus()
    fireEvent.keyDown(content!, { key: 'Escape' })
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
    await finishExitMotion(content)

    expect(document.activeElement).not.toBe(trigger)
  })

  it('keeps hover mode reachable by keyboard focus and press', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Popover openOnHover open={false} openDelay={50} onOpenChange={onOpenChange}>
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Keyboard content'}</Popover.Content>
      </Popover>
    ))
    const trigger = screen.getByRole('button')

    fireEvent.focus(trigger)
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenLastCalledWith(true, expect.anything())

    onOpenChange.mockClear()
    fireEvent.click(trigger, { detail: 0 })
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenLastCalledWith(true, expect.anything())
  })

  it('bridges keyboard-open hover content and cancels its close timer', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <>
        <Popover openOnHover openDelay={0} closeDelay={50} onOpenChange={onOpenChange}>
          <Popover.Trigger>Trigger</Popover.Trigger>
          <Popover.Content>
            <button type="button" data-testid="popover-action">
              Action
            </button>
          </Popover.Content>
        </Popover>
        <button type="button" data-testid="following-page-control">
          Next
        </button>
      </>
    ))
    const trigger = screen.getByRole<HTMLButtonElement>('button', { name: 'Trigger' })
    trigger.focus()
    await vi.advanceTimersByTimeAsync(0)
    const action = document.body.querySelector<HTMLButtonElement>('[data-testid="popover-action"]')!

    const forward = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Tab' })
    trigger.dispatchEvent(forward)
    expect(forward.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(action)

    await vi.advanceTimersByTimeAsync(50)
    expect(document.body.querySelector('[data-testid="popover-action"]')).not.toBeNull()
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())

    const reverse = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'Tab',
      shiftKey: true,
    })
    action.dispatchEvent(reverse)
    expect(reverse.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(trigger)

    const enterAgain = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'Tab',
    })
    trigger.dispatchEvent(enterAgain)
    expect(document.activeElement).toBe(action)

    const leaveForward = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'Tab',
    })
    action.dispatchEvent(leaveForward)
    expect(leaveForward.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(screen.getByTestId('following-page-control'))

    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything())
  })

  it('does not bridge a controlled hover popover that rejected opening', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <>
        <Popover openOnHover open={false} openDelay={0} onOpenChange={onOpenChange}>
          <Popover.Trigger>Trigger</Popover.Trigger>
          <Popover.Content>
            <button type="button">Action</button>
          </Popover.Content>
        </Popover>
        <button type="button" data-testid="following-page-control">
          Next
        </button>
      </>
    ))
    const trigger = screen.getByRole<HTMLButtonElement>('button', { name: 'Trigger' })
    trigger.focus()
    await vi.advanceTimersByTimeAsync(0)

    const forward = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Tab' })
    trigger.dispatchEvent(forward)
    expect(forward.defaultPrevented).toBe(false)
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it('cancels hover timers when openOnHover or disabled changes', async () => {
    vi.useFakeTimers()
    const [openOnHover, setOpenOnHover] = createSignal(true)
    const [disabled, setDisabled] = createSignal(false)
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Popover
        openOnHover={openOnHover()}
        disabled={disabled()}
        openDelay={50}
        onOpenChange={onOpenChange}
      >
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Timed content'}</Popover.Content>
      </Popover>
    ))
    const trigger = screen.getByRole('button')

    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' })
    flush(() => setOpenOnHover(false))
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).not.toHaveBeenCalled()

    flush(() => setOpenOnHover(true))
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' })
    flush(() => setDisabled(true))
    flush(() => setDisabled(false))
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('emits one controlled hover request after rapid re-entry', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Popover openOnHover open={false} openDelay={50} closeDelay={50} onOpenChange={onOpenChange}>
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Controlled content'}</Popover.Content>
      </Popover>
    ))
    const trigger = screen.getByRole('button')

    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' })
    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' })
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(50)

    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything())
  })

  it('emits one controlled close request after rapid pointer leave', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Popover openOnHover open closeDelay={50} onOpenChange={onOpenChange}>
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Controlled content'}</Popover.Content>
      </Popover>
    ))
    const trigger = screen.getByRole('button')

    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(25)
    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(50)

    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
  })

  it('provides an explicit accessible name for dialog content', () => {
    render(() => (
      <Popover open>
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content aria-label="Account actions">{'Named content'}</Popover.Content>
      </Popover>
    ))

    expect(document.body.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe(
      'Account actions',
    )
  })

  it.each([
    ['the default gutter', undefined, 124],
    ['a configured gutter', 12, 132],
  ])('places content with %s', async (_, gutter, top) => {
    const restoreViewport = stubViewportSize(1000)
    try {
      render(() => (
        <Popover defaultOpen gutter={gutter} align="start">
          <Popover.Trigger
            ref={(element) =>
              vi
                .spyOn(element, 'getBoundingClientRect')
                .mockReturnValue(new DOMRect(100, 100, 50, 20))
            }
          >
            Trigger
          </Popover.Trigger>
          <Popover.Content>Gap content</Popover.Content>
        </Popover>
      ))
      const positioner = document.body.querySelector<HTMLElement>(
        '[data-slot="popover-positioner"]',
      )!

      await waitFor(() =>
        expect(positioner.style.transform).toBe(`translate3d(100px, ${top}px, 0px)`),
      )
    } finally {
      restoreViewport()
    }
  })

  it('defaults to the bottom side with centered alignment', () => {
    render(() => (
      <Popover open>
        <Popover.Trigger>Trigger</Popover.Trigger>
        <Popover.Content>Placement content</Popover.Content>
      </Popover>
    ))

    const content = document.body.querySelector('[data-slot="popover-content"]')

    expect(content?.getAttribute('data-side')).toBe('bottom')
    expect(content?.getAttribute('data-align')).toBe('center')
  })

  it.each([
    ['top', 'start'],
    ['right', 'end'],
    ['bottom', 'start'],
    ['left', 'end'],
  ] as const)('reports side %s and alignment %s on the content', (placement, align) => {
    render(() => (
      <Popover open placement={placement} align={align}>
        <Popover.Trigger>Trigger</Popover.Trigger>
        <Popover.Content>Placement content</Popover.Content>
      </Popover>
    ))

    const content = document.body.querySelector('[data-slot="popover-content"]')

    expect(content?.getAttribute('data-side')).toBe(placement)
    expect(content?.getAttribute('data-align')).toBe(align)
  })

  it('routes classes and styles to their slots', () => {
    render(() => (
      <Popover
        open
        classes={{ trigger: 'user-trigger', content: 'user-content', body: 'user-body' }}
        styles={{ content: { width: '200px' } }}
      >
        <Popover.Trigger>Trigger</Popover.Trigger>
        <Popover.Content>Styled</Popover.Content>
      </Popover>
    ))

    const content = document.body.querySelector<HTMLElement>('[data-slot="popover-content"]')

    expect(document.body.querySelector('[data-slot="popover-trigger"]')?.className).toContain(
      'user-trigger',
    )
    expect(content?.className).toContain('user-content')
    expect(content?.style.width).toBe('200px')
    expect(document.body.querySelector('[data-slot="popover-body"]')?.className).toContain(
      'user-body',
    )
  })

  it('marks a defaultOpen popover as positioned after it mounts', async () => {
    render(() => (
      <Popover defaultOpen>
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Positioned'}</Popover.Content>
      </Popover>
    ))

    const content = document.body.querySelector('[data-slot="popover-content"]')
    await waitFor(() => {
      expect(content?.parentElement?.hasAttribute('data-positioned')).toBe(true)
    })
  })

  it('renders controlled overlay without a trigger', async () => {
    render(() => (
      <Popover open>
        <Popover.Content>{'No trigger'}</Popover.Content>
      </Popover>
    ))

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="popover-content"]')?.textContent).toContain(
        'No trigger',
      )
    })
  })

  it.each([undefined, null])('does not render the body when content is %s', (children) => {
    render(() => (
      <Popover open>
        <Popover.Trigger>Trigger</Popover.Trigger>
        <Popover.Content>{children}</Popover.Content>
      </Popover>
    ))

    expect(document.body.querySelector('[data-slot="popover-content"]')).not.toBeNull()
    expect(document.body.querySelector('[data-slot="popover-body"]')).toBeNull()
  })

  it('keeps popover open and emits onClosePrevented when closeOnEscape=false', async () => {
    const onClosePrevented = vi.fn<(...args: Array<any>) => void>()

    render(() => (
      <Popover defaultOpen closeOnEscape={false} onClosePrevented={onClosePrevented}>
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Persistent'}</Popover.Content>
      </Popover>
    ))

    const content = document.body.querySelector('[data-slot="popover-content"]') as HTMLElement
    content.focus()
    fireEvent.keyDown(content, { key: 'Escape' })

    await waitFor(() => {
      expect(onClosePrevented).toHaveBeenCalledTimes(1)
      expect(document.body.querySelector('[data-slot="popover-content"]')).not.toBeNull()
    })
  })

  it('blocks only outside dismissal when closeOnOutsideClick=false', async () => {
    const onClosePrevented = vi.fn<(...args: Array<any>) => void>()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <>
        <button type="button" data-testid="outside">
          Outside target
        </button>
        <Popover
          defaultOpen
          closeOnOutsideClick={false}
          onClosePrevented={onClosePrevented}
          onOpenChange={onOpenChange}
        >
          <Popover.Trigger as="button" type="button">
            Trigger
          </Popover.Trigger>
          <Popover.Content>{'Persistent'}</Popover.Content>
        </Popover>
      </>
    ))

    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
    clickPrimaryMouse(screen.getByTestId('outside'))

    await waitFor(() => {
      expect(onClosePrevented).toHaveBeenCalledTimes(1)
      expect(document.body.querySelector('[data-slot="popover-content"]')).not.toBeNull()
    })

    const content = document.body.querySelector('[data-slot="popover-content"]') as HTMLElement
    content.focus()
    fireEvent.keyDown(content, { key: 'Escape' })
    await finishExitMotion()

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
      expect(document.body.querySelector('[data-slot="popover-content"]')).toBeNull()
    })
  })

  it('blocks only Escape when closeOnEscape=false and still closes on outside click', async () => {
    const onClosePrevented = vi.fn<(...args: Array<any>) => void>()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <>
        <button type="button" data-testid="outside">
          Outside target
        </button>
        <Popover
          defaultOpen
          closeOnEscape={false}
          onClosePrevented={onClosePrevented}
          onOpenChange={onOpenChange}
        >
          <Popover.Trigger as="button" type="button">
            Trigger
          </Popover.Trigger>
          <Popover.Content>{'Persistent'}</Popover.Content>
        </Popover>
      </>
    ))

    const content = document.body.querySelector('[data-slot="popover-content"]') as HTMLElement
    content.focus()
    fireEvent.keyDown(content, { key: 'Escape' })

    await waitFor(() => {
      expect(onClosePrevented).toHaveBeenCalledTimes(1)
      expect(document.body.querySelector('[data-slot="popover-content"]')).not.toBeNull()
    })

    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
    clickPrimaryMouse(screen.getByTestId('outside'))
    await finishExitMotion()

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
      expect(document.body.querySelector('[data-slot="popover-content"]')).toBeNull()
    })
  })

  it('emits onClosePrevented once for blocked outside pointer interaction', async () => {
    const onClosePrevented = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <>
        <button type="button" data-testid="outside">
          Outside target
        </button>
        <Popover
          defaultOpen
          closeOnEscape={false}
          closeOnOutsideClick={false}
          onClosePrevented={onClosePrevented}
        >
          <Popover.Trigger as="button" type="button">
            Trigger
          </Popover.Trigger>
          <Popover.Content>{'Persistent'}</Popover.Content>
        </Popover>
      </>
    ))

    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
    const { pointerDown, pointerUp, click } = clickPrimaryMouse(screen.getByTestId('outside'))

    expect(pointerDown.defaultPrevented).toBe(false)
    expect(pointerUp.defaultPrevented).toBe(false)
    expect(click.defaultPrevented).toBe(false)
    await waitFor(() => {
      expect(onClosePrevented).toHaveBeenCalledTimes(1)
      expect(document.body.querySelector('[data-slot="popover-content"]')).not.toBeNull()
    })
  })

  it('does not double count pointer attempt followed by outside focus', async () => {
    const onClosePrevented = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <>
        <button type="button" data-testid="outside">
          Outside target
        </button>
        <Popover
          defaultOpen
          closeOnEscape={false}
          closeOnOutsideClick={false}
          onClosePrevented={onClosePrevented}
        >
          <Popover.Trigger as="button" type="button">
            Trigger
          </Popover.Trigger>
          <Popover.Content>{'Persistent'}</Popover.Content>
        </Popover>
      </>
    ))

    const outside = screen.getByTestId('outside')

    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
    clickPrimaryMouse(outside, {
      onAfterPointerDown: () => {
        outside.focus()
        fireEvent.focusIn(outside)
      },
    })
    fireEvent.focusIn(outside)

    await waitFor(() => {
      expect(onClosePrevented).toHaveBeenCalledTimes(1)
      expect(document.body.querySelector('[data-slot="popover-content"]')).not.toBeNull()
    })
  })

  it('closes popover on escape when closeOnEscape=true', async () => {
    const onClosePrevented = vi.fn<(...args: Array<any>) => void>()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()

    render(() => (
      <Popover
        defaultOpen
        closeOnEscape
        onClosePrevented={onClosePrevented}
        onOpenChange={onOpenChange}
      >
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Closable'}</Popover.Content>
      </Popover>
    ))

    const content = document.body.querySelector('[data-slot="popover-content"]') as HTMLElement
    content.focus()
    fireEvent.keyDown(content, { key: 'Escape' })

    expect(document.body.querySelector('[data-slot="popover-content"]')).not.toBeNull()

    await finishExitMotion()

    await waitFor(() => {
      expect(onClosePrevented).not.toHaveBeenCalled()
      expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
      expect(document.body.querySelector('[data-slot="popover-content"]')).toBeNull()

      const trigger = document.body.querySelector('[data-slot="popover-trigger"]')
      expect(trigger?.getAttribute('aria-expanded')).toBe('false')
    })
  })

  it('closes popover on outside pointer interaction in click mode', async () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <>
        <button type="button" data-testid="outside">
          Outside target
        </button>
        <Popover defaultOpen onOpenChange={onOpenChange}>
          <Popover.Trigger as="button" type="button">
            Trigger
          </Popover.Trigger>
          <Popover.Content>{'Closable'}</Popover.Content>
        </Popover>
      </>
    ))

    const { pointerDown, pointerUp, click } = clickPrimaryMouse(screen.getByTestId('outside'))

    expect(pointerDown.defaultPrevented).toBe(false)
    expect(pointerUp.defaultPrevented).toBe(false)
    expect(click.defaultPrevented).toBe(false)
    expect(document.body.querySelector('[data-slot="popover-content"]')).not.toBeNull()

    await finishExitMotion()

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
      expect(document.body.querySelector('[data-slot="popover-content"]')).toBeNull()
    })
  })

  it('keeps popover open on primary mouse pointerdown without release', async () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const onClosePrevented = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <>
        <button type="button" data-testid="outside">
          Outside target
        </button>
        <Popover defaultOpen onOpenChange={onOpenChange}>
          <Popover.Trigger as="button" type="button">
            Trigger
          </Popover.Trigger>
          <Popover.Content>{'Closable'}</Popover.Content>
        </Popover>
      </>
    ))

    const outside = screen.getByTestId('outside')
    outside.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerId: 1,
        pointerType: 'mouse',
      }),
    )

    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(document.body.querySelector('[data-slot="popover-content"]')).not.toBeNull()
    screen.unmount()

    const blockedScreen = render(() => (
      <>
        <button type="button" data-testid="outside-blocked">
          Outside blocked
        </button>
        <Popover defaultOpen closeOnOutsideClick={false} onClosePrevented={onClosePrevented}>
          <Popover.Trigger as="button" type="button">
            Trigger
          </Popover.Trigger>
          <Popover.Content>{'Persistent'}</Popover.Content>
        </Popover>
      </>
    ))

    const outsideBlocked = blockedScreen.getByTestId('outside-blocked')
    outsideBlocked.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerId: 2,
        pointerType: 'mouse',
      }),
    )

    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
    expect(onClosePrevented).not.toHaveBeenCalled()
    expect(document.body.querySelector('[data-slot="popover-content"]')).not.toBeNull()
  })

  it('keeps popover open when pressing inside content and releasing outside', async () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const onClosePrevented = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <>
        <button type="button" data-testid="outside">
          Outside target
        </button>
        <Popover defaultOpen onOpenChange={onOpenChange}>
          <Popover.Trigger as="button" type="button">
            Trigger
          </Popover.Trigger>
          <Popover.Content>{'Closable'}</Popover.Content>
        </Popover>
      </>
    ))

    const contentEl = document.body.querySelector('[data-slot="popover-content"]')!
    const outside = screen.getByTestId('outside')

    contentEl.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerId: 3,
        pointerType: 'mouse',
      }),
    )
    outside.dispatchEvent(
      new PointerEvent('pointerup', {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerId: 3,
        pointerType: 'mouse',
      }),
    )
    outside.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        button: 0,
        detail: 1,
      }),
    )

    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(document.body.querySelector('[data-slot="popover-content"]')).not.toBeNull()
    screen.unmount()

    const blockedScreen = render(() => (
      <>
        <button type="button" data-testid="outside-blocked">
          Outside blocked
        </button>
        <Popover defaultOpen closeOnOutsideClick={false} onClosePrevented={onClosePrevented}>
          <Popover.Trigger as="button" type="button">
            Trigger
          </Popover.Trigger>
          <Popover.Content>{'Persistent'}</Popover.Content>
        </Popover>
      </>
    ))

    const blockedContent = document.body.querySelector('[data-slot="popover-content"]')!
    const outsideBlocked = blockedScreen.getByTestId('outside-blocked')
    blockedContent.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerId: 4,
        pointerType: 'mouse',
      }),
    )
    outsideBlocked.dispatchEvent(
      new PointerEvent('pointerup', {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerId: 4,
        pointerType: 'mouse',
      }),
    )
    outsideBlocked.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        button: 0,
        detail: 1,
      }),
    )

    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
    expect(onClosePrevented).not.toHaveBeenCalled()
    expect(document.body.querySelector('[data-slot="popover-content"]')).not.toBeNull()
  })

  it('keeps preventScroll through exit presence and restores trigger focus when closed from its content', async () => {
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Popover defaultOpen preventScroll onOpenChange={onOpenChange}>
        <Popover.Trigger>Trigger</Popover.Trigger>
        <Popover.Content>
          Popover content
          <Popover.Close>Close</Popover.Close>
        </Popover.Content>
      </Popover>
    ))
    const trigger = screen.getByRole<HTMLButtonElement>('button', { name: 'Trigger' })
    const content = document.body.querySelector<HTMLElement>('[data-slot="popover-content"]')!

    await waitFor(() => expect(document.body.style.overflow).toBe('hidden'))
    fireEvent.click(document.body.querySelector('[data-slot="popover-close"]')!)
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false, expect.anything())
    expect(content.hasAttribute('data-closed')).toBe(true)
    expect(document.body.style.overflow).toBe('hidden')

    await finishExitMotion(content)
    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="popover-content"]')).toBeNull()
      expect(document.body.style.overflow).toBe('')
      expect(document.activeElement).toBe(trigger)
    })
    screen.unmount()
  })

  it('resolves a custom Popover.Close DOM root before applying native button defaults', () => {
    const onSubmit = vi.fn<(...args: Array<any>) => void>()
    const CustomButton = (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
      <button {...props} />
    )
    const screen = render(() => (
      <Popover defaultOpen>
        <Popover.Trigger>Trigger</Popover.Trigger>
        <Popover.Content>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              onSubmit()
            }}
          >
            <Popover.Close as={CustomButton}>Close</Popover.Close>
          </form>
        </Popover.Content>
      </Popover>
    ))
    const close = document.body.querySelector<HTMLButtonElement>('[data-slot="popover-close"]')!

    expect(close.type).toBe('button')
    fireEvent.click(close)
    expect(onSubmit).not.toHaveBeenCalled()
    screen.unmount()
  })

  it('closes an uncontrolled popover with Escape and restores its trigger', async () => {
    const screen = render(() => (
      <Popover defaultOpen>
        <Popover.Trigger>Trigger</Popover.Trigger>
        <Popover.Content>
          Popover content
          <Popover.Close>Close</Popover.Close>
        </Popover.Content>
      </Popover>
    ))
    const trigger = screen.getByRole<HTMLButtonElement>('button', { name: 'Trigger' })
    const content = document.body.querySelector<HTMLElement>('[data-slot="popover-content"]')!

    content.focus()
    fireEvent.keyDown(content, { key: 'Escape' })
    expect(content.hasAttribute('data-closed')).toBe(true)

    await finishExitMotion(content)
    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="popover-content"]')).toBeNull()
      expect(document.activeElement).toBe(trigger)
    })
    screen.unmount()
  })

  it('keeps a parent popover open when a nested Popover.Close is used', async () => {
    const outerChanges = vi.fn<(...args: Array<any>) => void>()
    const innerChanges = vi.fn<(...args: Array<any>) => void>()
    render(() => (
      <Popover defaultOpen onOpenChange={outerChanges}>
        <Popover.Trigger>Outer trigger</Popover.Trigger>
        <Popover.Content>
          <Popover.Close>Close outer</Popover.Close>
          <Popover defaultOpen onOpenChange={innerChanges}>
            <Popover.Trigger>Inner trigger</Popover.Trigger>
            <Popover.Content>
              <Popover.Close>Close inner</Popover.Close>
            </Popover.Content>
          </Popover>
        </Popover.Content>
      </Popover>
    ))

    const closeInner = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="popover-close"]'),
    ).find((element) => element.textContent === 'Close inner')!
    fireEvent.click(closeInner)
    await finishExitMotion()
    await waitFor(() => {
      expect(innerChanges).toHaveBeenCalledExactlyOnceWith(false, expect.anything())
      expect(outerChanges).not.toHaveBeenCalled()
      expect(document.body.textContent).toContain('Close outer')
    })
  })

  it('does not restore focus after outside pointer dismissal', async () => {
    const screen = render(() => (
      <>
        <button type="button" data-testid="outside">
          Outside target
        </button>
        <Popover defaultOpen>
          <Popover.Trigger as="button" type="button">
            Trigger
          </Popover.Trigger>
          <Popover.Content>{'Content'}</Popover.Content>
        </Popover>
      </>
    ))

    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
    const outside = screen.getByTestId('outside')
    clickPrimaryMouse(outside, {
      onAfterPointerDown: () => {
        outside.focus()
      },
    })
    expect(document.activeElement).toBe(outside)

    await finishExitMotion()

    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="popover-content"]')).toBeNull()
      expect(document.activeElement).toBe(outside)
    })
  })

  it('keeps lower popovers open when the top popover finishes closing', async () => {
    const onFirstOpenChange = vi.fn<(...args: Array<any>) => void>()
    const onSecondOpenChange = vi.fn<(...args: Array<any>) => void>()

    render(() => (
      <>
        <Popover defaultOpen onOpenChange={onFirstOpenChange}>
          <Popover.Trigger as="button" type="button">
            First trigger
          </Popover.Trigger>
          <Popover.Content>{'First content'}</Popover.Content>
        </Popover>
        <Popover defaultOpen onOpenChange={onSecondOpenChange}>
          <Popover.Trigger as="button" type="button">
            Second trigger
          </Popover.Trigger>
          <Popover.Content>{'Second content'}</Popover.Content>
        </Popover>
      </>
    ))

    const secondContent = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="popover-content"]'),
    ).find((content) => content.textContent?.includes('Second content')) as HTMLElement

    secondContent.focus()
    fireEvent.keyDown(secondContent, { key: 'Escape' })
    const closingContent = document.body.querySelector<HTMLElement>(
      '[data-slot="popover-content"][data-closed]',
    )
    await finishExitMotion(closingContent)

    await waitFor(() => {
      expect(onFirstOpenChange).not.toHaveBeenCalled()
      expect(onSecondOpenChange).toHaveBeenCalledWith(false, expect.anything())
      expect(document.body.textContent).toContain('First content')
      expect(document.body.textContent).not.toContain('Second content')
    })
  })

  it('does not restore focus when a non-top popover finishes closing', async () => {
    const [firstOpen, setFirstOpen] = createSignal(true)
    const onSecondOpenChange = vi.fn<(...args: Array<any>) => void>()

    render(() => (
      <>
        <Popover open={firstOpen()}>
          <Popover.Trigger as="button" type="button">
            First trigger
          </Popover.Trigger>
          <Popover.Content>{'First content'}</Popover.Content>
        </Popover>
        <Popover defaultOpen onOpenChange={onSecondOpenChange}>
          <Popover.Trigger as="button" type="button">
            Second trigger
          </Popover.Trigger>
          <Popover.Content>{'Second content'}</Popover.Content>
        </Popover>
      </>
    ))

    const contents = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="popover-content"]'),
    )
    const firstContent = contents.find((content) =>
      content.textContent?.includes('First content'),
    ) as HTMLElement
    const secondContent = contents.find((content) =>
      content.textContent?.includes('Second content'),
    ) as HTMLElement

    secondContent.focus()
    flush(() => setFirstOpen(false))
    const closingContent = document.body.querySelector<HTMLElement>(
      '[data-slot="popover-content"][data-closed]',
    )
    expect(closingContent?.textContent).toContain(firstContent.textContent)
    await finishExitMotion(closingContent)

    await waitFor(() => {
      expect(onSecondOpenChange).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(secondContent)
      expect(document.body.textContent).not.toContain('First content')
      expect(document.body.textContent).toContain('Second content')
    })
  })

  it('updates side and alignment when placement props change without replacing content', () => {
    const [placement, setPlacement] = createSignal<'bottom' | 'right'>('bottom')
    const [align, setAlign] = createSignal<'center' | 'end'>('center')

    render(() => (
      <Popover open placement={placement()} align={align()}>
        <Popover.Trigger as="button" type="button">
          Trigger
        </Popover.Trigger>
        <Popover.Content>{'Popover content'}</Popover.Content>
      </Popover>
    ))

    const initialContent = document.body.querySelector('[data-slot="popover-content"]')
    expect(initialContent?.getAttribute('data-side')).toBe('bottom')
    expect(initialContent?.getAttribute('data-align')).toBe('center')

    flush(() => setPlacement('right'))
    flush(() => setAlign('end'))

    const updatedContent = document.body.querySelector('[data-slot="popover-content"]')
    expect(updatedContent).toBe(initialContent)
    expect(updatedContent?.getAttribute('data-side')).toBe('right')
    expect(updatedContent?.getAttribute('data-align')).toBe('end')
  })

  it('respects flip fallback array order, per-entry alignment, flip=[], and flip=false', async () => {
    const origWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth')
    const origHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight')
    const origClientWidth = Object.getOwnPropertyDescriptor(document.documentElement, 'clientWidth')
    const origClientHeight = Object.getOwnPropertyDescriptor(
      document.documentElement,
      'clientHeight',
    )
    const origOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
    const origOffsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get() {
        return this.getAttribute('data-slot') === 'popover-positioner' ? 100 : 0
      },
    })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get() {
        return this.getAttribute('data-slot') === 'popover-positioner' ? 80 : 0
      },
    })
    let triggerRect = new DOMRect(160, 170, 60, 24)
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (this.getAttribute('data-slot') === 'popover-trigger') {
          return triggerRect
        }
        if (this.getAttribute('data-slot') === 'popover-positioner') {
          return new DOMRect(0, 0, 100, 80)
        }
        return new DOMRect(0, 0, 0, 0)
      })

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 220 })
    Object.defineProperty(document.documentElement, 'clientWidth', {
      configurable: true,
      value: 320,
    })
    Object.defineProperty(document.documentElement, 'clientHeight', {
      configurable: true,
      value: 220,
    })

    try {
      const [flipProp, setFlipProp] = createSignal<boolean | Array<'left-end' | 'top-start'>>([
        'left-end',
        'top-start',
      ])
      const view = render(() => (
        <Popover open placement="bottom" flip={flipProp()}>
          <Popover.Trigger as="button" type="button">
            Trigger
          </Popover.Trigger>
          <Popover.Content>{'Ordered fallback'}</Popover.Content>
        </Popover>
      ))

      // bottom overflows; first fallback left-end fits and preserves align="end"
      await waitFor(() => {
        const content = document.body.querySelector('[data-slot="popover-content"]')
        expect(content?.getAttribute('data-side')).toBe('left')
        expect(content?.getAttribute('data-align')).toBe('end')
      })

      // flip=[] keeps preferred bottom side without flipping
      flush(() => setFlipProp([]))
      await waitFor(() => {
        const content = document.body.querySelector('[data-slot="popover-content"]')
        expect(content?.getAttribute('data-side')).toBe('bottom')
      })

      // flip=false keeps preferred bottom side without flipping
      flush(() => setFlipProp(false))
      await waitFor(() => {
        const content = document.body.querySelector('[data-slot="popover-content"]')
        expect(content?.getAttribute('data-side')).toBe('bottom')
      })

      view.unmount()

      // When left-end also overflows near the left edge, falls through to second entry top-start
      triggerRect = new DOMRect(10, 170, 60, 24)
      const secondView = render(() => (
        <Popover open placement="bottom" flip={['left-end', 'top-start']}>
          <Popover.Trigger as="button" type="button">
            Trigger 2
          </Popover.Trigger>
          <Popover.Content>{'Second fallback'}</Popover.Content>
        </Popover>
      ))

      await waitFor(() => {
        const content = document.body.querySelector('[data-slot="popover-content"]')
        expect(content?.getAttribute('data-side')).toBe('top')
        expect(content?.getAttribute('data-align')).toBe('start')
      })
      secondView.unmount()
    } finally {
      rectSpy.mockRestore()
      if (origOffsetWidth) {
        Object.defineProperty(HTMLElement.prototype, 'offsetWidth', origOffsetWidth)
      }
      if (origOffsetHeight) {
        Object.defineProperty(HTMLElement.prototype, 'offsetHeight', origOffsetHeight)
      }
      if (origWidth) {
        Object.defineProperty(window, 'innerWidth', origWidth)
      }
      if (origHeight) {
        Object.defineProperty(window, 'innerHeight', origHeight)
      }
      if (origClientWidth) {
        Object.defineProperty(document.documentElement, 'clientWidth', origClientWidth)
      }
      if (origClientHeight) {
        Object.defineProperty(document.documentElement, 'clientHeight', origClientHeight)
      }
    }
  })

  it('keeps defaultOpen content hidden while disabled and closes when disabled while open', async () => {
    const screen = render(() => (
      <Popover defaultOpen disabled>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Content>Disabled content</Popover.Content>
      </Popover>
    ))
    await Promise.resolve()
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
    screen.unmount()

    const [disabled, setDisabled] = createSignal(false)
    const onOpenChange = vi.fn<(open: boolean) => void>()
    render(() => (
      <Popover defaultOpen disabled={disabled()} onOpenChange={onOpenChange}>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Content>Toggled content</Popover.Content>
      </Popover>
    ))
    await waitFor(() => {
      expect(document.querySelector('[data-slot="popover-content"]')).not.toBeNull()
    })

    flush(() => setDisabled(true))
    await finishExitMotion()
    await waitFor(() => {
      expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
    })
    expect(onOpenChange).not.toHaveBeenCalled()
  })
})
