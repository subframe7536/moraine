import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { Show, createSignal, flush } from 'solid-js'
import { describe, expect, vi, it } from 'vitest'

import { finishExitMotion } from '../../../test-util/overlay-test'
import { Dialog } from '../../dialog/dialog'

/** Gives closing elements a pending exit animation that finishes only when `finish` is called. */
function stubPendingExitAnimation(): { finish: () => void; restore: () => void } {
  let finish = (): void => undefined
  const finished = new Promise<void>((resolve) => {
    finish = resolve
  })
  const prototype = Element.prototype as { getAnimations?: () => Array<Animation> }
  const original = prototype.getAnimations
  prototype.getAnimations = function (this: Element) {
    return this.hasAttribute('data-closed') ? [{ finished } as unknown as Animation] : []
  }
  return {
    finish: () => finish(),
    restore: () => {
      if (original) {
        prototype.getAnimations = original
      } else {
        delete prototype.getAnimations
      }
    },
  }
}

// Ported from the pre-brace-ui `base-dialog.test.tsx`. BaseDialog is gone; these behaviors are now
// owned by the shared dialog shell and exercised through `Dialog`.
describe('dialog shell behavior through Dialog', () => {
  it.each([
    [true, true, 'true', 'hidden'],
    [true, false, 'true', ''],
    [false, true, null, 'hidden'],
    [false, false, null, ''],
  ] as const)(
    'keeps modal %s and preventScroll %s independent',
    async (modal, preventScroll, ariaHidden, overflow) => {
      const outside = document.createElement('main')
      document.body.append(outside)
      const screen = render(() => (
        <Dialog defaultOpen modal={modal} preventScroll={preventScroll}>
          <Dialog.Content aria-label="Matrix">Content</Dialog.Content>
        </Dialog>
      ))
      try {
        await waitFor(() => {
          expect(document.body.querySelector('[data-slot="dialog-content"]')).not.toBeNull()
        })
        await waitFor(() => expect(outside.getAttribute('aria-hidden')).toBe(ariaHidden))
        expect(document.body.style.overflow).toBe(overflow)
      } finally {
        screen.unmount()
        outside.remove()
      }
    },
  )

  it('defaults preventScroll to the value of modal', async () => {
    const nonModal = render(() => (
      <Dialog defaultOpen modal={false}>
        <Dialog.Content aria-label="Non-modal">Content</Dialog.Content>
      </Dialog>
    ))
    await Promise.resolve()
    expect(document.body.style.overflow).toBe('')
    nonModal.unmount()

    const locking = render(() => (
      <Dialog defaultOpen modal={false} preventScroll>
        <Dialog.Content aria-label="Non-modal locking">Content</Dialog.Content>
      </Dialog>
    ))
    await waitFor(() => expect(document.body.style.overflow).toBe('hidden'))
    locking.unmount()
    expect(document.body.style.overflow).toBe('')
  })

  it('updates scroll prevention while present without moving focus', async () => {
    const [open, setOpen] = createSignal(true)
    const [preventScroll, setPreventScroll] = createSignal(true)
    const screen = render(() => (
      <Dialog open={open()} preventScroll={preventScroll()} closable={false}>
        <Dialog.Content aria-label="Scroll">
          <button type="button" data-testid="sample-first">
            First
          </button>
          <button type="button" data-testid="sample-second">
            Second
          </button>
        </Dialog.Content>
      </Dialog>
    ))
    try {
      await waitFor(() => expect(document.body.style.overflow).toBe('hidden'))
      const second = document.body.querySelector<HTMLButtonElement>(
        '[data-testid="sample-second"]',
      )!
      await waitFor(() =>
        expect(document.activeElement).toBe(
          document.body.querySelector('[data-testid="sample-first"]'),
        ),
      )
      second.focus()
      flush(() => setPreventScroll(false))
      await Promise.resolve()
      expect(document.body.style.overflow).toBe('')
      expect(document.activeElement).toBe(second)
      flush(() => setOpen(false))
      await finishExitMotion()
      await waitFor(() => expect(document.body.style.overflow).toBe(''))
      flush(() => setOpen(true))
      await Promise.resolve()
      expect(document.body.style.overflow).toBe('')
    } finally {
      screen.unmount()
    }
  })

  it('focuses the first input when a modal opens', async () => {
    const screen = render(() => (
      <Dialog defaultOpen closable={false}>
        <Dialog.Content aria-label="Search dialog">
          <input aria-label="Search" data-testid="search" />
          <button type="button">Other</button>
        </Dialog.Content>
      </Dialog>
    ))
    await waitFor(() =>
      expect(document.activeElement).toBe(document.body.querySelector('[data-testid="search"]')),
    )
    screen.unmount()
  })

  it('focuses the initialFocus target when a modal opens', async () => {
    let input!: HTMLInputElement
    const screen = render(() => (
      <Dialog defaultOpen initialFocus={() => input} closable={false}>
        <Dialog.Content aria-label="Initial focus">
          <button type="button">First</button>
          <input aria-label="Search" ref={(element) => (input = element)} />
        </Dialog.Content>
      </Dialog>
    ))
    await waitFor(() => expect(document.activeElement).toBe(input))
    screen.unmount()
  })

  it('skips the open-time focus move when initialFocus is false', async () => {
    const screen = render(() => (
      <Dialog defaultOpen initialFocus={false} closable={false}>
        <Dialog.Content aria-label="No initial focus">
          <button type="button">First</button>
          <input aria-label="Search" />
        </Dialog.Content>
      </Dialog>
    ))
    await waitFor(() =>
      expect(document.body.querySelector('[data-slot="dialog-content"]')).not.toBeNull(),
    )
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 20)
    })
    expect(document.activeElement).toBe(document.body)
    screen.unmount()
  })

  it('focuses the finalFocus target instead of the trigger after close', async () => {
    const target = document.createElement('button')
    document.body.append(target)
    const screen = render(() => (
      <Dialog finalFocus={() => target} closable={false}>
        <Dialog.Trigger>Open</Dialog.Trigger>
        <Dialog.Content aria-label="Final focus">
          {(context) => (
            <button type="button" data-testid="close" onClick={context.close}>
              Close
            </button>
          )}
        </Dialog.Content>
      </Dialog>
    ))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await waitFor(() => expect(document.body.querySelector('[data-testid="close"]')).not.toBeNull())
    fireEvent.click(document.body.querySelector('[data-testid="close"]')!)
    await finishExitMotion()
    await waitFor(() => expect(document.activeElement).toBe(target))
    screen.unmount()
    target.remove()
  })

  it('skips the close-time focus restore when finalFocus is false', async () => {
    const screen = render(() => (
      <Dialog finalFocus={false} closable={false}>
        <Dialog.Trigger>Open</Dialog.Trigger>
        <Dialog.Content aria-label="No final focus">
          {(context) => (
            <button type="button" data-testid="close" onClick={context.close}>
              Close
            </button>
          )}
        </Dialog.Content>
      </Dialog>
    ))
    const trigger = screen.getByRole('button', { name: 'Open' })
    fireEvent.click(trigger)
    await waitFor(() => expect(document.body.querySelector('[data-testid="close"]')).not.toBeNull())
    fireEvent.click(document.body.querySelector('[data-testid="close"]')!)
    await finishExitMotion()
    await waitFor(() =>
      expect(document.body.querySelector('[data-slot="dialog-content"]')).toBeNull(),
    )
    expect(document.activeElement).not.toBe(trigger)
    screen.unmount()
  })

  it('restores the previously focused element when an open modal has no trigger', async () => {
    const previous = document.createElement('button')
    document.body.append(previous)
    previous.focus()
    const screen = render(() => (
      <Dialog defaultOpen closable={false}>
        <Dialog.Content aria-label="No trigger">
          {(context) => (
            <button type="button" data-testid="close" onClick={context.close}>
              Close
            </button>
          )}
        </Dialog.Content>
      </Dialog>
    ))
    await waitFor(() =>
      expect(document.activeElement).toBe(document.body.querySelector('[data-testid="close"]')),
    )
    fireEvent.click(document.body.querySelector('[data-testid="close"]')!)
    await finishExitMotion()
    await waitFor(() => expect(document.activeElement).toBe(previous))
    screen.unmount()
    previous.remove()
  })

  it('aria-hides background siblings while modal content is present and restores them on cleanup', async () => {
    const background = document.createElement('main')
    background.textContent = 'Application'
    document.body.append(background)
    const screen = render(() => (
      <Dialog defaultOpen>
        <Dialog.Content aria-label="Isolated">Content</Dialog.Content>
      </Dialog>
    ))
    await waitFor(() => expect(background.getAttribute('aria-hidden')).toBe('true'))
    screen.unmount()
    expect(background.hasAttribute('aria-hidden')).toBe(false)
    background.remove()
  })

  it.each([
    ['reserves the scrollbar gutter', true, '4px'],
    ['pads the body when the gutter is ignored', false, '24px'],
  ] as const)(
    'reference-counts scroll locking and %s without layout shift',
    async (_, gutterSupported, lockedPadding) => {
      const html = document.documentElement
      // Model a 20px classic viewport scrollbar that disappears when the body hides overflow.
      Object.defineProperty(html, 'offsetWidth', {
        configurable: true,
        get: () =>
          document.body.style.overflow === 'hidden' &&
          (!gutterSupported || html.style.getPropertyValue('scrollbar-gutter') !== 'stable')
            ? 1000
            : 980,
      })
      html.style.setProperty('scrollbar-gutter', 'auto')
      document.body.style.overflow = 'auto'
      document.body.style.paddingRight = '4px'
      const [showInner, setShowInner] = createSignal(true)
      const screen = render(() => (
        <>
          <Dialog defaultOpen>
            <Dialog.Content aria-label="Outer">Outer</Dialog.Content>
          </Dialog>
          <Show when={showInner()}>
            <Dialog defaultOpen>
              <Dialog.Content aria-label="Inner">Inner</Dialog.Content>
            </Dialog>
          </Show>
        </>
      ))
      try {
        await waitFor(() => expect(document.body.style.overflow).toBe('hidden'))
        expect(html.style.getPropertyValue('scrollbar-gutter')).toBe('stable')
        expect(document.body.style.paddingRight).toBe(lockedPadding)

        flush(() => setShowInner(false))
        expect(document.body.style.overflow).toBe('hidden')
        expect(document.body.style.paddingRight).toBe(lockedPadding)

        screen.unmount()
        expect(document.body.style.overflow).toBe('auto')
        expect(html.style.getPropertyValue('scrollbar-gutter')).toBe('auto')
        expect(document.body.style.paddingRight).toBe('4px')
      } finally {
        Reflect.deleteProperty(html, 'offsetWidth')
        html.style.removeProperty('scrollbar-gutter')
        document.body.style.overflow = ''
        document.body.style.paddingRight = ''
      }
    },
  )

  it('locks <html> instead of <body> when <html> is the page scroller', async () => {
    const html = document.documentElement
    html.style.overflowY = 'auto'
    const screen = render(() => (
      <Dialog defaultOpen>
        <Dialog.Content aria-label="Html scroller">Content</Dialog.Content>
      </Dialog>
    ))
    try {
      await waitFor(() => expect(html.style.overflow).toBe('hidden'))
      expect(document.body.style.overflow).toBe('')
      screen.unmount()
      expect(html.style.overflow).toBe('')
      expect(html.style.overflowY).toBe('auto')
    } finally {
      html.style.overflowY = ''
    }
  })

  it('ignores Escape while an IME composition is active', async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const screen = render(() => (
      <Dialog defaultOpen onOpenChange={onOpenChange}>
        <Dialog.Content aria-label="IME">
          <input data-testid="editor" />
        </Dialog.Content>
      </Dialog>
    ))
    const editor = await waitFor(() => {
      const element = document.body.querySelector('[data-testid="editor"]')
      expect(element).not.toBeNull()
      return element!
    })

    fireEvent.compositionStart(editor)
    fireEvent.keyDown(editor, { key: 'Escape', isComposing: true })
    expect(onOpenChange).not.toHaveBeenCalled()
    fireEvent.compositionEnd(editor)
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 100)
    })
    fireEvent.keyDown(editor, { key: 'Escape' })
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
    screen.unmount()
  })

  it('does not dismiss or report prevention for an outside right-click', async () => {
    const outside = document.createElement('button')
    document.body.append(outside)
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const onClosePrevented = vi.fn<() => void>()
    const screen = render(() => (
      <Dialog defaultOpen onOpenChange={onOpenChange} onClosePrevented={onClosePrevented}>
        <Dialog.Content aria-label="Right click">Content</Dialog.Content>
      </Dialog>
    ))
    await waitFor(() =>
      expect(document.body.querySelector('[data-slot="dialog-content"]')).not.toBeNull(),
    )

    fireEvent.pointerDown(outside, { button: 2 })
    fireEvent.pointerUp(outside, { button: 2 })

    expect(onOpenChange).not.toHaveBeenCalled()
    expect(onClosePrevented).not.toHaveBeenCalled()
    expect(document.body.querySelector('[data-slot="dialog-content"]')).not.toBeNull()
    screen.unmount()
    outside.remove()
  })

  it('preserves cancellation from content Escape handlers', async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const screen = render(() => (
      <Dialog open onOpenChange={onOpenChange}>
        <Dialog.Content aria-label="Cancel">
          <button type="button" data-testid="inside" onKeyDown={(event) => event.preventDefault()}>
            Inside
          </button>
        </Dialog.Content>
      </Dialog>
    ))
    const inside = await waitFor(() => {
      const element = document.body.querySelector('[data-testid="inside"]')
      expect(element).not.toBeNull()
      return element!
    })
    fireEvent.keyDown(inside, { key: 'Escape' })
    expect(onOpenChange).not.toHaveBeenCalled()
    screen.unmount()
  })

  it('cancels stale exit completion and focus restoration on rapid reopen', async () => {
    const exit = stubPendingExitAnimation()
    const [open, setOpen] = createSignal(false)
    const onExitComplete = vi.fn<() => void>()
    const screen = render(() => (
      <Dialog open={open()} onOpenChange={setOpen} onExitComplete={onExitComplete} closable={false}>
        <Dialog.Trigger data-testid="rapid-trigger">Open</Dialog.Trigger>
        <Dialog.Content aria-label="Rapid">
          {(context) => (
            <button type="button" data-testid="rapid-close" onClick={context.close}>
              Close
            </button>
          )}
        </Dialog.Content>
      </Dialog>
    ))
    try {
      const trigger = screen.getByTestId('rapid-trigger')
      fireEvent.click(trigger)
      await waitFor(() =>
        expect(document.body.querySelector('[data-testid="rapid-close"]')).not.toBeNull(),
      )
      fireEvent.click(document.body.querySelector('[data-testid="rapid-close"]')!)
      flush(() => setOpen(true))
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 40)
      })

      const reopened = document.body.querySelector<HTMLElement>('[data-slot="dialog-content"]')!
      expect(reopened.hasAttribute('data-expanded')).toBe(true)
      expect(onExitComplete).not.toHaveBeenCalled()
      expect(document.activeElement).not.toBe(trigger)

      flush(() => setOpen(false))
      exit.finish()
      await waitFor(() => {
        expect(onExitComplete).toHaveBeenCalledOnce()
        expect(document.activeElement).toBe(trigger)
      })
    } finally {
      screen.unmount()
      exit.restore()
    }
  })

  it('delays touch outside dismissal until a completed tap', async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const screen = render(() => (
      <Dialog defaultOpen onOpenChange={onOpenChange}>
        <Dialog.Content aria-label="Touch">Content</Dialog.Content>
      </Dialog>
    ))
    const overlay = await waitFor(() => {
      const element = document.body.querySelector('[data-slot="dialog-overlay"]')
      expect(element).not.toBeNull()
      return element!
    })
    fireEvent.pointerDown(overlay, { pointerId: 1, pointerType: 'touch' })
    expect(onOpenChange).not.toHaveBeenCalled()
    fireEvent.pointerUp(overlay, { pointerId: 1, pointerType: 'touch' })
    fireEvent.click(overlay)
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
    screen.unmount()
  })
})
