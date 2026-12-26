import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import { afterEach, describe, expect, vi, it } from 'vitest'

import { finishExitMotion, stubExitAnimations } from '../../test-util/overlay-test'

import { HoverCard } from './hover-card'

function stubFocusVisible(value: boolean): void {
  const originalMatches = Element.prototype.matches
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
    this: Element,
    selector: string,
  ) {
    if (selector === ':focus-visible') {
      return value
    }
    return originalMatches.call(this, selector)
  })
}

const contentSelector = '[data-slot="hover-card-content"]'

describe('hoverCard', () => {
  it('keeps hover-card content mounted during exit motion and calls onExitComplete once it settles', async () => {
    const motion = stubExitAnimations()
    try {
      const onExitComplete = vi.fn<() => void>()
      const [open, setOpen] = createSignal(true)
      render(() => (
        <HoverCard open={open()} onExitComplete={onExitComplete}>
          <HoverCard.Trigger>Trigger</HoverCard.Trigger>
          <HoverCard.Content>Exit content</HoverCard.Content>
        </HoverCard>
      ))
      await waitFor(() =>
        expect(document.body.querySelector('[data-slot="hover-card-content"]')).not.toBeNull(),
      )

      flush(() => setOpen(false))
      await new Promise<void>((done) => {
        setTimeout(() => done(), 50)
      })
      expect(document.body.querySelector('[data-slot="hover-card-content"]')).not.toBeNull()
      expect(onExitComplete).not.toHaveBeenCalled()

      await motion.finish()
      await waitFor(() =>
        expect(document.body.querySelector('[data-slot="hover-card-content"]')).toBeNull(),
      )
      expect(onExitComplete).toHaveBeenCalledTimes(1)
    } finally {
      motion.restore()
    }
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('opens after the open delay and closes after the close delay', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <HoverCard openDelay={600} closeDelay={300} onOpenChange={onOpenChange}>
        <HoverCard.Trigger href="/u/solid">@solidjs</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = screen.getByText('@solidjs')

    fireEvent.mouseEnter(trigger)
    expect(document.body.querySelector(contentSelector)).toBeNull()
    await vi.advanceTimersByTimeAsync(599)
    expect(document.body.querySelector(contentSelector)).toBeNull()
    await vi.advanceTimersByTimeAsync(1)
    const content = document.body.querySelector<HTMLElement>(contentSelector)
    expect(content?.textContent).toContain('Card content')
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())

    fireEvent.mouseLeave(trigger)
    await vi.advanceTimersByTimeAsync(299)
    expect(content?.hasAttribute('data-expanded')).toBe(true)
    await vi.advanceTimersByTimeAsync(1)
    expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything())
    await finishExitMotion(content)
    expect(document.body.querySelector(contentSelector)).toBeNull()
  })

  it('renders the trigger as an anchor without aria relation attributes', async () => {
    render(() => (
      <HoverCard defaultOpen>
        <HoverCard.Trigger href="/u/solid">@solidjs</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = document.body.querySelector<HTMLElement>('[data-slot="hover-card-trigger"]')!

    expect(trigger.tagName).toBe('A')
    expect(trigger.getAttribute('href')).toBe('/u/solid')
    expect(trigger.getAttribute('aria-haspopup')).toBeNull()
    expect(trigger.getAttribute('aria-expanded')).toBeNull()
    expect(trigger.getAttribute('aria-controls')).toBeNull()
    expect(trigger.getAttribute('aria-describedby')).toBeNull()

    await waitFor(() => {
      const content = document.body.querySelector<HTMLElement>(contentSelector)
      expect(content).not.toBeNull()
      expect(content!.getAttribute('role')).toBeNull()
      expect(content!.getAttribute('tabindex')).toBe('-1')
    })
    expect(
      document.body.querySelector<HTMLElement>('[data-slot="hover-card-trigger"]'),
    ).not.toBeNull()
  })

  it('honors a custom trigger root', () => {
    render(() => (
      <HoverCard>
        <HoverCard.Trigger as="button" type="button">
          Trigger
        </HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))

    const trigger = document.body.querySelector('[data-slot="hover-card-trigger"]')
    expect(trigger?.tagName).toBe('BUTTON')
  })

  it('defaults to bottom placement with centered alignment', async () => {
    render(() => (
      <HoverCard defaultOpen>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))

    await waitFor(() => {
      const content = document.body.querySelector(contentSelector)
      expect(content?.getAttribute('data-side')).toBe('bottom')
      expect(content?.getAttribute('data-align')).toBe('center')
    })
  })

  it('ignores touch hover and accepts pen and mouse hover', async () => {
    vi.useFakeTimers()
    const screen = render(() => (
      <HoverCard openDelay={50}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = screen.getByText('Trigger')

    fireEvent.pointerEnter(trigger, { pointerType: 'touch' })
    fireEvent.mouseEnter(trigger)
    await vi.advanceTimersByTimeAsync(50)
    expect(document.body.querySelector(contentSelector)).toBeNull()

    fireEvent.mouseLeave(trigger)
    fireEvent.pointerEnter(trigger, { pointerType: 'pen' })
    fireEvent.mouseEnter(trigger)
    await vi.advanceTimersByTimeAsync(50)
    expect(document.body.querySelector(contentSelector)).not.toBeNull()
  })

  it('a disabled trigger does not open on hover or keyboard focus', async () => {
    vi.useFakeTimers()
    stubFocusVisible(true)
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <HoverCard openDelay={50} onOpenChange={onOpenChange}>
        <HoverCard.Trigger href="/u/solid" disabled>
          @solidjs
        </HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = screen.getByText('@solidjs')

    fireEvent.mouseEnter(trigger)
    fireEvent.focus(trigger)
    await vi.advanceTimersByTimeAsync(100)
    expect(document.body.querySelector(contentSelector)).toBeNull()
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('opens on keyboard focus but not on pointer focus', { timeout: 15_000 }, async () => {
    vi.useFakeTimers()
    stubFocusVisible(false)
    const screen = render(() => (
      <HoverCard openDelay={50}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = screen.getByText('Trigger')

    fireEvent.pointerDown(trigger, { pointerType: 'mouse' })
    fireEvent.focus(trigger)
    await vi.advanceTimersByTimeAsync(50)
    expect(document.body.querySelector(contentSelector)).toBeNull()

    fireEvent.blur(trigger)
    stubFocusVisible(true)
    fireEvent.focus(trigger)
    await vi.advanceTimersByTimeAsync(50)
    const content = document.body.querySelector(contentSelector)
    expect(content?.textContent).toContain('Card content')
    expect(content?.hasAttribute('data-instant-motion')).toBe(true)
  })

  it('does not reopen when window focus returns to a trigger after window blur', async () => {
    vi.useFakeTimers()
    stubFocusVisible(true)
    const screen = render(() => (
      <HoverCard openDelay={50}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = screen.getByText('Trigger')

    trigger.tabIndex = 0
    trigger.focus()
    fireEvent.blur(window)
    fireEvent.blur(trigger)
    fireEvent.focus(trigger)
    await vi.advanceTimersByTimeAsync(50)
    expect(document.body.querySelector(contentSelector)).toBeNull()

    fireEvent.blur(trigger)
    fireEvent.focus(trigger)
    await vi.advanceTimersByTimeAsync(50)
    expect(document.body.querySelector(contentSelector)).not.toBeNull()
  })

  it('keeps the card open while the pointer moves from trigger to content', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <HoverCard openDelay={50} closeDelay={50} onOpenChange={onOpenChange}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = screen.getByText('Trigger')

    fireEvent.mouseEnter(trigger)
    await vi.advanceTimersByTimeAsync(50)
    const content = document.body.querySelector<HTMLElement>(contentSelector)!
    expect(content).not.toBeNull()

    fireEvent.mouseLeave(trigger)
    fireEvent.mouseEnter(content.parentElement!)
    await vi.advanceTimersByTimeAsync(100)
    expect(content.hasAttribute('data-expanded')).toBe(true)
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())

    fireEvent.mouseLeave(content.parentElement!)
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything())
  })

  it('does not close an externally opened card when leaving its content', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <HoverCard defaultOpen closeDelay={50} onOpenChange={onOpenChange}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = screen.getByText('Trigger')
    const content = document.body.querySelector<HTMLElement>(contentSelector)!

    fireEvent.mouseEnter(content.parentElement!)
    fireEvent.mouseLeave(content.parentElement!)
    await vi.advanceTimersByTimeAsync(100)
    expect(content.hasAttribute('data-expanded')).toBe(true)
    expect(onOpenChange).not.toHaveBeenCalled()

    fireEvent.mouseLeave(trigger)
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false, expect.anything())
  })

  it('does not treat a refused hover request as the origin of a later external open', async () => {
    vi.useFakeTimers()
    const [open, setOpen] = createSignal(false)
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <HoverCard open={open()} openDelay={50} closeDelay={50} onOpenChange={onOpenChange}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = screen.getByText('Trigger')

    fireEvent.mouseEnter(trigger)
    await vi.advanceTimersByTimeAsync(50)
    fireEvent.mouseLeave(trigger)
    await vi.advanceTimersByTimeAsync(50)
    onOpenChange.mockClear()

    setOpen(true)
    flush()
    const content = document.body.querySelector<HTMLElement>(contentSelector)!
    fireEvent.mouseEnter(content.parentElement!)
    fireEvent.mouseLeave(content.parentElement!)
    await vi.advanceTimersByTimeAsync(100)

    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('does not fire onOpenChange again when re-hovering while open', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <HoverCard openDelay={50} closeDelay={50} onOpenChange={onOpenChange}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = screen.getByText('Trigger')

    fireEvent.mouseEnter(trigger)
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())

    fireEvent.mouseLeave(trigger)
    fireEvent.mouseEnter(trigger)
    await vi.advanceTimersByTimeAsync(100)
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(document.body.querySelector(contentSelector)?.hasAttribute('data-expanded')).toBe(true)
  })

  it('emits one controlled open request after rapid re-entry', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <HoverCard open={false} openDelay={50} closeDelay={50} onOpenChange={onOpenChange}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = screen.getByText('Trigger')

    fireEvent.mouseEnter(trigger)
    fireEvent.mouseLeave(trigger)
    fireEvent.mouseEnter(trigger)
    await vi.advanceTimersByTimeAsync(50)

    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())
    expect(document.body.querySelector(contentSelector)).toBeNull()
  })

  it('keeps the card closed when onOpenChange cancels the hover open', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(open: boolean, details: { cancel: () => void }) => void>(
      (_open, details) => {
        details.cancel()
      },
    )
    const screen = render(() => (
      <HoverCard openDelay={50} onOpenChange={onOpenChange}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))

    fireEvent.mouseEnter(screen.getByText('Trigger'))
    await vi.advanceTimersByTimeAsync(50)

    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: 'trigger-hover' }),
    )
    expect(document.body.querySelector(contentSelector)).toBeNull()
  })

  it('closes with instant motion on Escape and reopens on hover', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <HoverCard openDelay={50} closeDelay={50} onOpenChange={onOpenChange}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = screen.getByText('Trigger')

    fireEvent.mouseEnter(trigger)
    await vi.advanceTimersByTimeAsync(50)
    const content = document.body.querySelector<HTMLElement>(contentSelector)!
    expect(content.hasAttribute('data-instant-motion')).toBe(false)

    fireEvent.keyDown(content, { key: 'Escape' })
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: 'escape-key' }),
    )
    await finishExitMotion(content)
    expect(document.body.querySelector(contentSelector)).toBeNull()

    fireEvent.mouseEnter(trigger)
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).toHaveBeenLastCalledWith(true, expect.anything())
    expect(document.body.querySelector(contentSelector)).not.toBeNull()
  })

  it('closes on outside press and reopens on hover', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <div>
        <HoverCard openDelay={50} closeDelay={50} onOpenChange={onOpenChange}>
          <HoverCard.Trigger>Trigger</HoverCard.Trigger>
          <HoverCard.Content>Card content</HoverCard.Content>
        </HoverCard>
        <button type="button" data-testid="outside">
          Outside
        </button>
      </div>
    ))
    const trigger = screen.getByText('Trigger')

    fireEvent.mouseEnter(trigger)
    await vi.advanceTimersByTimeAsync(50)
    const content = document.body.querySelector<HTMLElement>(contentSelector)!
    expect(content).not.toBeNull()

    fireEvent.pointerDown(screen.getByTestId('outside'))
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: 'outside-press' }),
    )
    await finishExitMotion(content)
    expect(document.body.querySelector(contentSelector)).toBeNull()

    fireEvent.mouseEnter(trigger)
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).toHaveBeenLastCalledWith(true, expect.anything())
  })

  it('does not close or prevent default when the trigger is clicked', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <HoverCard openDelay={50} onOpenChange={onOpenChange}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = screen.getByText('Trigger')

    expect(fireEvent.click(trigger)).toBe(true)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(document.body.querySelector(contentSelector)).toBeNull()

    fireEvent.mouseEnter(trigger)
    await vi.advanceTimersByTimeAsync(50)
    expect(document.body.querySelector(contentSelector)).not.toBeNull()

    expect(fireEvent.click(trigger)).toBe(true)
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(document.body.querySelector(contentSelector)?.hasAttribute('data-expanded')).toBe(true)
  })

  it('keeps the parent card open while a nested card is hovered and closes both together', async () => {
    vi.useFakeTimers()
    const parentChange = vi.fn<(...args: Array<any>) => void>()
    const childChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <HoverCard openDelay={50} closeDelay={50} onOpenChange={parentChange}>
        <HoverCard.Trigger>Parent trigger</HoverCard.Trigger>
        <HoverCard.Content>
          Parent content
          <HoverCard openDelay={50} closeDelay={50} onOpenChange={childChange}>
            <HoverCard.Trigger>Child trigger</HoverCard.Trigger>
            <HoverCard.Content>Child content</HoverCard.Content>
          </HoverCard>
        </HoverCard.Content>
      </HoverCard>
    ))
    const parentTrigger = screen.getByText('Parent trigger')

    fireEvent.mouseEnter(parentTrigger)
    await vi.advanceTimersByTimeAsync(50)
    const parentContent = document.body.querySelector<HTMLElement>(contentSelector)!
    const childTrigger = parentContent.querySelector<HTMLElement>(
      '[data-slot="hover-card-trigger"]',
    )!

    // Moving into the parent content and then the child trigger keeps the parent open.
    fireEvent.mouseLeave(parentTrigger)
    fireEvent.mouseEnter(parentContent.parentElement!)
    fireEvent.mouseEnter(childTrigger)
    await vi.advanceTimersByTimeAsync(50)

    const contents = document.body.querySelectorAll<HTMLElement>(contentSelector)
    const childContent = Array.from(contents).find((element) =>
      element.textContent?.includes('Child content'),
    )!
    expect(childContent).not.toBeUndefined()
    expect(parentContent.hasAttribute('data-expanded')).toBe(true)

    // Hovering the child content keeps the parent open as well.
    fireEvent.mouseLeave(childTrigger)
    fireEvent.mouseEnter(childContent.parentElement!)
    await vi.advanceTimersByTimeAsync(100)
    expect(parentContent.hasAttribute('data-expanded')).toBe(true)
    expect(childContent.hasAttribute('data-expanded')).toBe(true)

    // Leaving the child content closes the child and the parent together.
    fireEvent.mouseLeave(childContent.parentElement!)
    await vi.advanceTimersByTimeAsync(50)
    expect(childChange).toHaveBeenLastCalledWith(false, expect.anything())
    expect(parentChange).toHaveBeenLastCalledWith(false, expect.anything())
  })

  it('moves one shared card across triggers and exposes each trigger value', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <HoverCard openDelay={50} closeDelay={50} onOpenChange={onOpenChange}>
        <HoverCard.Trigger value="ananya">@ananya</HoverCard.Trigger>
        <HoverCard.Trigger value="jules">@jules</HoverCard.Trigger>
        <HoverCard.Content>
          {(context) => <div>Profile: {context.value() ?? 'unknown'}</div>}
        </HoverCard.Content>
      </HoverCard>
    ))
    const first = screen.getByText('@ananya')
    const second = screen.getByText('@jules')

    fireEvent.mouseEnter(first)
    await vi.advanceTimersByTimeAsync(50)
    const content = document.body.querySelector<HTMLElement>(contentSelector)!
    expect(content.textContent).toContain('Profile: ananya')
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())

    // Hovering another trigger moves the open card without closing it.
    fireEvent.mouseLeave(first)
    fireEvent.mouseEnter(second)
    await vi.advanceTimersByTimeAsync(50)
    expect(content.textContent).toContain('Profile: jules')
    expect(content.hasAttribute('data-expanded')).toBe(true)
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())

    // Leaving the last trigger closes the shared card once.
    fireEvent.mouseLeave(second)
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything())
    await finishExitMotion(content)
  })

  it('does not open while disabled', async () => {
    vi.useFakeTimers()
    stubFocusVisible(true)
    const onOpenChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <HoverCard disabled openDelay={50} onOpenChange={onOpenChange}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = screen.getByText('Trigger')

    fireEvent.mouseEnter(trigger)
    fireEvent.focus(trigger)
    await vi.advanceTimersByTimeAsync(50)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(document.body.querySelector(contentSelector)).toBeNull()
  })

  it('opens the content at the hovered pointer position', async () => {
    const screen = render(() => (
      <HoverCard openDelay={0}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    const trigger = screen.getByText('Trigger')

    fireEvent.mouseEnter(trigger, { clientX: 12, clientY: 34 })
    await waitFor(() => expect(document.body.querySelector(contentSelector)).not.toBeNull())
  })

  it('keeps defaultOpen content hidden while disabled and closes when disabled while open', async () => {
    const screen = render(() => (
      <HoverCard defaultOpen disabled>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    await Promise.resolve()
    expect(document.body.querySelector(contentSelector)).toBeNull()
    screen.unmount()

    const [disabled, setDisabled] = createSignal(false)
    render(() => (
      <HoverCard defaultOpen disabled={disabled()}>
        <HoverCard.Trigger>Trigger</HoverCard.Trigger>
        <HoverCard.Content>Card content</HoverCard.Content>
      </HoverCard>
    ))
    await waitFor(() => expect(document.body.querySelector(contentSelector)).not.toBeNull())

    flush(() => setDisabled(true))
    await finishExitMotion()
    await waitFor(() => expect(document.body.querySelector(contentSelector)).toBeNull())
  })
})
