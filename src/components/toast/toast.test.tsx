import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library'
import { action, createEffect, createSignal, flush } from 'solid-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MoraineProvider } from '../../provider'
import { finishExitMotion } from '../../test-util/overlay-test'
import { collectSolidDiagnostics } from '../../test-util/solid-diagnostics'

import { Toast } from './index'
import type { ToastT } from './index'
/**
 * jsdom has no Web Animations, so brace-ui removes closing toasts immediately. This stub gives
 * toasts one finite animation that stays pending until the returned `finish` is called.
 */
function stubExitAnimation(): { finish: () => void; restore: () => void } {
  let resolveFinished: () => void = () => undefined
  const finished = new Promise<void>((resolve) => {
    resolveFinished = resolve
  })
  const proto = HTMLElement.prototype as unknown as { getAnimations?: () => Array<unknown> }
  const original = proto.getAnimations
  proto.getAnimations = () => [{ finished, effect: null }]
  return {
    finish: resolveFinished,
    restore: () => {
      if (original) {
        proto.getAnimations = original
      } else {
        delete proto.getAnimations
      }
    },
  }
}

describe('toast', () => {
  beforeEach(() => {
    Toast.close()
    // jsdom reports an unfocused document by default; the host re-syncs from hasFocus() on attach.
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    Toast.close()
  })

  it('renders a toast with default props', async () => {
    render(() => <Toast />)

    Toast.show({ title: 'My Toast Notification' })

    expect(await screen.findByText('My Toast Notification')).not.toBeNull()
    const toastItem = document.querySelector('[data-slot="toast-item"]')
    expect(toastItem).not.toBeNull()
    expect(toastItem?.hasAttribute('data-front')).toBe(true)
  })

  it('renders JSX messages instead of treating DOM nodes as options', async () => {
    render(() => <Toast />)

    Toast.show({ title: <strong data-testid="jsx-message">JSX toast body</strong> })

    const message = await screen.findByTestId('jsx-message')
    expect(message.textContent).toBe('JSX toast body')
    expect(message.closest('[data-slot="toast-item"]')).not.toBeNull()
  })

  it('renders toast variant helpers (success, error, warning, info, loading)', async () => {
    render(() => <Toast />)

    Toast.success({ title: 'Success message' })
    Toast.error({ title: 'Error message' })
    Toast.warning({ title: 'Warning message' })
    Toast.info({ title: 'Info message' })
    Toast.loading({ title: 'Loading message' })

    expect(await screen.findByText('Success message')).not.toBeNull()
    expect(await screen.findByText('Error message')).not.toBeNull()
    expect(await screen.findByText('Warning message')).not.toBeNull()
    expect(await screen.findByText('Info message')).not.toBeNull()
    expect(await screen.findByText('Loading message')).not.toBeNull()

    const toasts = document.querySelectorAll('[data-slot="toast-item"]')
    expect(toasts.length).toBe(5)
  })

  it('renders action button and triggers callback on click', async () => {
    const handleAction = vi.fn<(...args: Array<any>) => void>()
    render(() => <Toast />)

    Toast.show({
      title: 'Action Needed',
      action: {
        label: 'Undo Action',
        onClick: handleAction,
      },
    })

    const actionButton = await screen.findByRole('button', { name: 'Undo Action' })
    expect(actionButton).not.toBeNull()

    fireEvent.click(actionButton)
    expect(handleAction).toHaveBeenCalledTimes(1)

    await finishExitMotion()
    await waitFor(() => {
      expect(screen.queryByText('Action Needed')).toBeNull()
    })
  })

  it('renders cancel button and triggers callback on click', async () => {
    const handleCancel = vi.fn<(...args: Array<any>) => void>()
    render(() => <Toast />)

    Toast.show({
      title: 'Discard changes?',
      cancel: {
        label: 'Cancel',
        onClick: handleCancel,
      },
    })

    const cancelButton = await screen.findByRole('button', { name: 'Cancel' })
    expect(cancelButton).not.toBeNull()

    fireEvent.click(cancelButton)
    expect(handleCancel).toHaveBeenCalledTimes(1)

    await finishExitMotion()
    await waitFor(() => {
      expect(screen.queryByText('Discard changes?')).toBeNull()
    })
  })

  it('renders the action and cancel buttons from their configs', async () => {
    render(() => <Toast />)

    Toast.show({
      title: 'Item deleted',
      action: { label: 'Undo', variant: 'outline' },
      cancel: { label: 'Dismiss', variant: 'solid', tone: 'danger' },
    })

    expect(await screen.findByRole('button', { name: 'Undo' })).not.toBeNull()
    expect(await screen.findByRole('button', { name: 'Dismiss' })).not.toBeNull()
  })

  it('renders close button and closes on click', async () => {
    render(() => <Toast closable />)

    Toast.show({ title: 'Closable item' })

    const closeBtn = await screen.findByRole('button', { name: 'Close notification' })
    expect(closeBtn).not.toBeNull()

    fireEvent.click(closeBtn)
    await finishExitMotion()
    await waitFor(() => {
      expect(screen.queryByText('Closable item')).toBeNull()
    })
  })

  it('keeps the same toast node mounted with data-ending-style until the exit animation ends', async () => {
    const exit = stubExitAnimation()
    try {
      render(() => <Toast closable />)

      Toast.show({ title: 'Exit close anim' })
      const label = await screen.findByText('Exit close anim')
      const item = label.closest('[data-slot="toast-item"]') as HTMLElement
      expect(item).not.toBeNull()
      expect(item.hasAttribute('data-ending-style')).toBe(false)

      fireEvent.click(screen.getByRole('button', { name: 'Close notification' }))
      await waitFor(() => {
        expect(item.hasAttribute('data-ending-style')).toBe(true)
      })

      // Same DOM node must remain so CSS transitions can play.
      expect(document.querySelector('[data-slot="toast-item"]')).toBe(item)

      exit.finish()
      await waitFor(() => {
        expect(screen.queryByText('Exit close anim')).toBeNull()
      })
    } finally {
      exit.restore()
    }
  })

  it('keeps the same toast node mounted through programmatic close exit animation', async () => {
    const exit = stubExitAnimation()
    try {
      render(() => <Toast />)

      const handle = Toast.show({ title: 'Exit dismiss anim' })
      const label = await screen.findByText('Exit dismiss anim')
      const item = label.closest('[data-slot="toast-item"]') as HTMLElement

      Toast.close(handle.id)
      await waitFor(() => {
        expect(item.hasAttribute('data-ending-style')).toBe(true)
      })
      expect(document.querySelector('[data-slot="toast-item"]')).toBe(item)

      exit.finish()
      await waitFor(() => {
        expect(screen.queryByText('Exit dismiss anim')).toBeNull()
      })
    } finally {
      exit.restore()
    }
  })

  it('keeps the same toast node mounted through auto-close exit animation', async () => {
    vi.useFakeTimers()
    const exit = stubExitAnimation()
    try {
      render(() => <Toast duration={500} />)
      await Promise.resolve()

      Toast.show({ title: 'Exit auto anim' })
      flush()
      const label = screen.getByText('Exit auto anim')
      const item = label.closest('[data-slot="toast-item"]') as HTMLElement

      await vi.advanceTimersByTimeAsync(600)

      expect(document.querySelector('[data-slot="toast-item"]')).toBe(item)
      expect(item.hasAttribute('data-ending-style')).toBe(true)

      exit.finish()
      await vi.advanceTimersByTimeAsync(10)
      expect(screen.queryByText('Exit auto anim')).toBeNull()
    } finally {
      exit.restore()
      vi.useRealTimers()
    }
  })

  it('shows the close button when closable is set on the call or the host', async () => {
    render(() => <Toast />)

    Toast.show({
      title: 'Boolean close',
      closable: true,
    })

    expect(await screen.findByRole('button', { name: 'Close notification' })).not.toBeNull()
  })

  it('reads the latest host defaults when a toast is added', async () => {
    const [closable, setClosable] = createSignal(false)
    render(() => <Toast closable={closable()} />)

    flush(() => setClosable(true))
    Toast.show({ title: 'Latest host default' })

    expect(await screen.findByRole('button', { name: 'Close notification' })).not.toBeNull()
  })

  it('uses brace-ui dialog roles for every toast type', async () => {
    render(() => <Toast />)

    Toast.show({ title: 'Status toast' })
    Toast.error({ title: 'Error toast' })

    const statusToast = (await screen.findByText('Status toast')).closest(
      '[data-slot="toast-item"]',
    )
    const errorToast = (await screen.findByText('Error toast')).closest('[data-slot="toast-item"]')
    expect(statusToast?.getAttribute('role')).toBe('dialog')
    expect(errorToast?.getAttribute('role')).toBe('dialog')
  })

  it('forwards action class and style to the action button', async () => {
    render(() => <Toast />)

    Toast.show({
      title: 'Styled action',
      action: {
        label: 'Retry',
        class: 'toast-action-extra',
        style: { color: 'rgb(255, 0, 0)' },
      },
    })

    const actionButton = await screen.findByRole('button', { name: 'Retry' })
    expect(actionButton.className).toContain('toast-action-extra')
    expect(actionButton.style.color).toBe('rgb(255, 0, 0)')
  })

  it('auto-closes after duration', async () => {
    vi.useFakeTimers()
    try {
      render(() => <Toast duration={2000} />)
      await Promise.resolve()

      Toast.show({ title: 'Auto fading message' })
      flush()
      expect(screen.getByText('Auto fading message')).not.toBeNull()

      await vi.advanceTimersByTimeAsync(2100)
      await finishExitMotion()

      expect(screen.queryByText('Auto fading message')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('pauses timer on mouse enter and resumes remaining duration on mouse leave', async () => {
    vi.useFakeTimers()
    try {
      render(() => <Toast duration={3000} />)
      await Promise.resolve()

      Toast.show({ title: 'Hover pause toast' })
      flush()
      expect(screen.getByText('Hover pause toast')).not.toBeNull()

      const toastEl = document.querySelector('[data-slot="toast-item"]')!

      // Run 2000ms out of 3000ms (1000ms remaining)
      await vi.advanceTimersByTimeAsync(2000)
      expect(screen.queryByText('Hover pause toast')).not.toBeNull()

      // Mouse enters the viewport; brace-ui pauses the timer without resetting it
      const viewport = screen.getByRole('region')
      fireEvent.mouseEnter(viewport)
      expect(toastEl.hasAttribute('data-expanded')).toBe(true)

      // While paused / hovering, advance 4000ms - toast stays visible
      await vi.advanceTimersByTimeAsync(4000)
      expect(screen.queryByText('Hover pause toast')).not.toBeNull()

      // Mouse leaves: timer resumes with remaining 1000ms
      fireEvent.mouseLeave(viewport)

      // After 500ms from mouse leave, toast should STILL be alive (1000ms remaining)
      await vi.advanceTimersByTimeAsync(500)
      expect(screen.queryByText('Hover pause toast')).not.toBeNull()

      // After another 600ms (1100ms total after leave, past 1000ms), toast finishes
      await vi.advanceTimersByTimeAsync(600)
      await finishExitMotion()
      expect(screen.queryByText('Hover pause toast')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('pauses timer on window blur and document hidden', async () => {
    vi.useFakeTimers()
    try {
      render(() => <Toast duration={2000} />)
      await Promise.resolve()

      Toast.show({ title: 'Blur pause toast' })
      flush()
      expect(screen.getByText('Blur pause toast')).not.toBeNull()

      await vi.advanceTimersByTimeAsync(800)
      fireEvent.blur(window)
      await vi.advanceTimersByTimeAsync(3000)
      expect(screen.queryByText('Blur pause toast')).not.toBeNull()

      fireEvent.focus(window)
      await vi.advanceTimersByTimeAsync(10)
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
      fireEvent(document, new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(3000)
      expect(screen.queryByText('Blur pause toast')).not.toBeNull()

      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      fireEvent(document, new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(1300)
      await finishExitMotion()
      expect(screen.queryByText('Blur pause toast')).toBeNull()
    } finally {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      vi.useRealTimers()
    }
  })

  it('resets the timer when updating an existing id via Toast.show', async () => {
    vi.useFakeTimers()
    try {
      render(() => <Toast duration={2000} />)
      await Promise.resolve()

      Toast.show({ id: 'same', title: 'Original' })
      await vi.advanceTimersByTimeAsync(1500)
      Toast.show({ id: 'same', title: 'Updated' })
      await vi.advanceTimersByTimeAsync(1500)
      expect(screen.queryByText('Updated')).not.toBeNull()

      await vi.advanceTimersByTimeAsync(600)
      await finishExitMotion()
      expect(screen.queryByText('Updated')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('updates title and description in place via Toast.update', async () => {
    render(() => <Toast />)
    const handle = Toast.show({ title: 'Initial Title', description: 'Initial Desc' })
    expect(await screen.findByText('Initial Title')).not.toBeNull()
    expect(screen.getByText('Initial Desc')).not.toBeNull()

    Toast.update(handle.id, { title: 'Updated Title', description: 'Updated Desc' })
    expect(await screen.findByText('Updated Title')).not.toBeNull()
    expect(screen.getByText('Updated Desc')).not.toBeNull()
    expect(screen.queryByText('Initial Title')).toBeNull()
  })

  it('applies an update made in the same tick as the add', async () => {
    render(() => <Toast />)
    const handle = Toast.show({ title: 'Same tick' })
    Toast.update(handle.id, { title: 'Same tick updated' })

    expect(await screen.findByText('Same tick updated')).not.toBeNull()
    expect(screen.queryByText('Same tick')).toBeNull()
  })

  it('removes a toast that is updated and closed in the same tick as it was added', async () => {
    const onClose = vi.fn<(...args: Array<any>) => void>()
    render(() => <Toast />)
    const handle = Toast.show({ title: 'Bump then gone', onClose })
    Toast.update(handle.id, { title: 'Bumped' })
    Toast.close(handle.id)

    expect(onClose).toHaveBeenCalledWith('api')
    await waitFor(() => {
      expect(screen.queryByText('Bumped')).toBeNull()
    })
  })

  it('keeps data-bump off toasts that were only updated', async () => {
    vi.useFakeTimers()
    try {
      render(() => <Toast />)
      await Promise.resolve()

      const handle = Toast.show({ title: 'First' })
      Toast.update(handle.id, { title: 'First bumped' })
      await Promise.resolve()
      Toast.show({ title: 'Second' })
      await vi.advanceTimersByTimeAsync(300)

      const items = document.querySelectorAll('[data-slot="toast-item"]')
      expect(items[0]?.hasAttribute('data-bump')).toBe(false)
      expect(items[1]?.hasAttribute('data-bump')).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('invokes onClose with timeout on timer expiration and api on programmatic close', async () => {
    vi.useFakeTimers()
    const onAutoClose = vi.fn<(...args: Array<any>) => void>()
    const onManualClose = vi.fn<(...args: Array<any>) => void>()

    try {
      render(() => <Toast duration={1000} />)
      await Promise.resolve()

      Toast.show({ title: 'Auto toast', onClose: onAutoClose })
      const manual = Toast.show({ title: 'Manual toast', onClose: onManualClose })

      Toast.close(manual.id)
      expect(onManualClose).toHaveBeenCalledWith('api')

      await vi.advanceTimersByTimeAsync(1100)
      expect(onAutoClose).toHaveBeenCalledWith('timeout')
    } finally {
      vi.useRealTimers()
    }
  })

  it('supports custom JSX toasts via Toast.custom', async () => {
    render(() => <Toast />)

    Toast.custom((props) => (
      <div data-testid="custom-toast">
        <span>Custom JSX Content {props.id}</span>
        <button type="button" onClick={() => props.close()}>
          Close Custom
        </button>
      </div>
    ))

    expect(await screen.findByTestId('custom-toast')).not.toBeNull()
    expect(screen.getByText(/Custom JSX Content/)).not.toBeNull()

    const closeBtn = screen.getByRole('button', { name: 'Close Custom' })
    fireEvent.click(closeBtn)

    await finishExitMotion()
    await waitFor(() => {
      expect(screen.queryByTestId('custom-toast')).toBeNull()
    })
  })

  it('handles promise resolution transitions', async () => {
    render(() => <Toast />)

    let resolvePromise: (val: string) => void
    const samplePromise = new Promise<string>((res) => {
      resolvePromise = res
    })

    const handle = Toast.promise(samplePromise, {
      loading: { title: 'Saving profile...' },
      success: (data) => ({ title: `Profile saved: ${data}` }),
      error: { title: 'Failed to save' },
    })

    expect(await screen.findByText('Saving profile...')).not.toBeNull()

    resolvePromise!('Alice')

    expect(await screen.findByText('Profile saved: Alice')).not.toBeNull()
    expect(handle.id).toBeDefined()
  })

  it('handles promise rejection transitions', async () => {
    render(() => <Toast />)

    let rejectPromise: (err: Error) => void
    const samplePromise = new Promise<string>((_res, rej) => {
      rejectPromise = rej
    })

    Toast.promise(samplePromise, {
      loading: { title: 'Uploading file...' },
      success: { title: 'File uploaded' },
      error: (err) => ({ title: `Upload failed: ${(err as Error).message}` }),
    })

    expect(await screen.findByText('Uploading file...')).not.toBeNull()

    rejectPromise!(new Error('Network error'))

    expect(await screen.findByText('Upload failed: Network error')).not.toBeNull()
  })

  it('closes the loading toast when a promise settles without a matching handler', async () => {
    render(() => <Toast />)

    let resolvePromise: () => void
    const samplePromise = new Promise<void>((res) => {
      resolvePromise = res
    })

    Toast.promise(samplePromise, {
      loading: { title: 'Resolving silently...' },
    })

    expect(await screen.findByText('Resolving silently...')).not.toBeNull()

    resolvePromise!()
    await finishExitMotion()

    await waitFor(() => {
      expect(screen.queryByText('Resolving silently...')).toBeNull()
    })
  })

  it('moves to the error state when the promise producer throws synchronously', async () => {
    render(() => <Toast />)

    expect(() =>
      Toast.promise(
        () => {
          throw new Error('Sync failure')
        },
        {
          loading: { title: 'Checking access...' },
          error: (err) => ({ title: `Check failed: ${(err as Error).message}` }),
        },
      ),
    ).not.toThrow()

    expect(await screen.findByText('Check failed: Sync failure')).not.toBeNull()
    expect(screen.queryByText('Checking access...')).toBeNull()
  })

  it('does not apply the final duration to the loading toast', async () => {
    vi.useFakeTimers()
    try {
      render(() => <Toast />)
      await Promise.resolve()

      let resolvePromise: () => void
      const samplePromise = new Promise<void>((res) => {
        resolvePromise = res
      })

      Toast.promise(samplePromise, {
        loading: { title: 'Still loading...' },
        success: { title: 'Done!', duration: 2000 },
      })
      flush()

      expect(screen.getByText('Still loading...')).not.toBeNull()

      // Advancing past standard duration should NOT dismiss the loading toast
      await vi.advanceTimersByTimeAsync(10_000)
      expect(screen.getByText('Still loading...')).not.toBeNull()

      resolvePromise!()
      await Promise.resolve()
      await Promise.resolve()
      flush()

      expect(screen.getByText('Done!')).not.toBeNull()

      await vi.advanceTimersByTimeAsync(2100)
      await finishExitMotion()
      expect(screen.queryByText('Done!')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('defaults preventDuplicate to false', async () => {
    render(() => <Toast />)

    const id1 = Toast.show({ title: 'Allow dup' })
    const id2 = Toast.show({ title: 'Allow dup' })
    expect(id1).not.toBe(id2)

    await screen.findAllByText('Allow dup')
    const toasts = document.querySelectorAll('[data-slot="toast-item"]')
    expect(toasts.length).toBe(2)
  })

  it('supports placement top and bottom', async () => {
    render(() => (
      <>
        <Toast id="top-host" placement="top" />
        <Toast id="bottom-host" placement="bottom" />
      </>
    ))

    Toast.show({ title: 'Top message', hostId: 'top-host' })
    Toast.show({ title: 'Bottom message', hostId: 'bottom-host' })

    const topItem = await screen.findByText('Top message')
    const bottomItem = await screen.findByText('Bottom message')
    expect(topItem.closest('[data-slot="toast"]')).not.toBe(
      bottomItem.closest('[data-slot="toast"]'),
    )
  })

  it('does not leak scoped host preventDuplicate to the default host', async () => {
    render(() => (
      <>
        <Toast id="scoped-pd" preventDuplicate />
        <Toast />
      </>
    ))

    const id1 = Toast.show({ title: 'Default message' })
    const id2 = Toast.show({ title: 'Default message' })
    expect(id1).not.toBe(id2)

    const s1 = Toast.show({ title: 'Scoped message', hostId: 'scoped-pd' })
    const s2 = Toast.show({ title: 'Scoped message', hostId: 'scoped-pd' })
    expect(s1).toBe(s2)
  })

  it('prevents duplicates and sets data-bump when preventDuplicate is set', async () => {
    render(() => <Toast preventDuplicate />)

    const id1 = Toast.show({ title: 'Duplicate message' })
    const id2 = Toast.show({ title: 'Duplicate message' })

    expect(id1).toBe(id2)

    await screen.findByText('Duplicate message')
    const toasts = document.querySelectorAll('[data-slot="toast-item"]')
    expect(toasts.length).toBe(1)

    await waitFor(() => {
      expect(toasts[0]?.hasAttribute('data-bump')).toBe(true)
    })
  })

  it('prevents duplicates only against the front toast in the stack', async () => {
    render(() => <Toast preventDuplicate />)

    const idA1 = Toast.show({ title: 'Toast A' })
    const idB = Toast.show({ title: 'Toast B' })

    const idA2 = Toast.show({ title: 'Toast A' })
    expect(idA2).not.toBe(idA1)
    expect(idA2).not.toBe(idB)

    await screen.findByText('Toast B')
    const toasts = document.querySelectorAll('[data-slot="toast-item"]')
    expect(toasts.length).toBe(3)

    const idA3 = Toast.show({ title: 'Toast A' })
    expect(idA3).toBe(idA2)
  })

  it('allows customizing preventDuplicate when calling Toast.show or similar functions', async () => {
    render(() => <Toast preventDuplicate />)

    const id1 = Toast.show({ title: 'Allow duplicate' })
    const id2 = Toast.show({ title: 'Allow duplicate', preventDuplicate: false })
    expect(id1).not.toBe(id2)

    const s1 = Toast.success({ title: 'Saved', preventDuplicate: true })
    const s2 = Toast.success({ title: 'Saved', preventDuplicate: true })
    expect(s1).toBe(s2)
  })

  it('applies inert and data-limited to toasts past maxVisible limit', async () => {
    render(() => <Toast maxVisible={2} />)

    Toast.show({ title: 'One' })
    Toast.show({ title: 'Two' })
    Toast.show({ title: 'Three' })

    await screen.findByText('One')
    await screen.findByText('Two')
    await screen.findByText('Three')

    const toasts = document.querySelectorAll<HTMLElement>('[data-slot="toast-item"]')
    expect(toasts.length).toBe(3)
    expect(toasts[2]?.hasAttribute('data-limited')).toBe(true)
    expect(toasts[0]?.hasAttribute('data-limited')).toBe(false)
    expect(toasts[1]?.hasAttribute('data-limited')).toBe(false)
  })

  it('filters by host for scoped host instances', async () => {
    render(() => (
      <>
        <Toast id="main" />
        <Toast id="alerts" />
      </>
    ))

    Toast.show({ title: 'Default host toast', hostId: 'main' })
    Toast.show({ title: 'Alerts host toast', hostId: 'alerts' })

    const defaultTitle = await screen.findByText('Default host toast')
    const alertsTitle = await screen.findByText('Alerts host toast')

    const defaultRegion = defaultTitle.closest('[data-slot="toast"]')
    const alertsRegion = alertsTitle.closest('[data-slot="toast"]')
    expect(defaultRegion).not.toBe(alertsRegion)
  })

  it('applies aria-label to the viewport and falls back to the locale message', async () => {
    render(() => (
      <>
        <Toast aria-label="Custom alerts center" />
        <Toast id="fallback" />
      </>
    ))

    const custom = screen.getByRole('region', { name: 'Custom alerts center' })
    const fallback = screen.getByRole('region', { name: 'Notifications' })
    expect(custom).not.toBeNull()
    expect(fallback).not.toBeNull()
  })

  it('merges per-call translations over host translations per key', async () => {
    render(() => <Toast translations={{ close: 'Dismiss', cancel: 'Never mind' }} />)

    Toast.show({
      title: 'Merged labels',
      closable: true,
      cancel: true,
      translations: { cancel: 'Skip' },
    })
    await screen.findByText('Merged labels')

    expect(screen.getByRole('button', { name: 'Dismiss' })).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Skip' })).not.toBeNull()
  })

  it('renders toast items directly in the viewport region', async () => {
    render(() => <Toast />)
    Toast.show({ title: 'Slot check' })
    await screen.findByText('Slot check')
    const viewport = screen.getByRole('region')
    expect(viewport.getAttribute('data-slot')).toBe('toast')
    const item = document.querySelector('[data-slot="toast-item"]')
    expect(item?.parentElement).toBe(viewport)
    expect(document.querySelector('[data-slot="toast-list"]')).toBeNull()
  })

  it('renders a progress bar that runs for the toast duration when progress is enabled', async () => {
    render(() => <Toast progress duration={4000} />)

    Toast.show({ title: 'With Progress Bar' })

    await screen.findByText('With Progress Bar')
    const progressTrack = document.querySelector('[data-slot="toast-progress"]')
    const progressIndicator = document.querySelector<HTMLElement>(
      '[data-slot="toast-progress-indicator"]',
    )
    expect(progressTrack).not.toBeNull()
    expect(progressIndicator).not.toBeNull()
    expect(progressIndicator?.style.animationDuration).toBe('4000ms')
  })

  it('restarts the progress bar when the toast is updated, matching the restarted timer', async () => {
    render(() => <Toast progress duration={4000} />)
    const handle = Toast.show({ title: 'Progress restart' })
    await screen.findByText('Progress restart')

    const indicator = document.querySelector<HTMLElement>('[data-slot="toast-progress-indicator"]')!
    expect(indicator).not.toBeNull()

    Toast.update(handle.id, { title: 'Progress restarted' })
    await screen.findByText('Progress restarted')
    await waitFor(() => {
      const next = document.querySelector('[data-slot="toast-progress-indicator"]')
      expect(next).not.toBeNull()
      expect(next).not.toBe(indicator)
    })
  })

  it('closes specific toast via Toast.close(id) and closes all toasts via Toast.close()', async () => {
    render(() => <Toast />)

    const id1 = Toast.show({ title: 'To close 1' })
    Toast.show({ title: 'To close 2' })
    expect(await screen.findByText('To close 1')).not.toBeNull()
    expect(await screen.findByText('To close 2')).not.toBeNull()

    Toast.close(id1.id)
    await finishExitMotion()
    await waitFor(() => {
      expect(screen.queryByText('To close 1')).toBeNull()
      expect(screen.getByText('To close 2')).not.toBeNull()
    })

    Toast.close()
    await finishExitMotion()
    await waitFor(() => {
      expect(screen.queryByText('To close 2')).toBeNull()
    })
  })

  it('sets data-front and data-behind attributes for stacked toasts', async () => {
    render(() => <Toast />)

    Toast.show({ title: 'Toast 1' })
    Toast.show({ title: 'Toast 2' })

    await screen.findByText('Toast 1')
    await screen.findByText('Toast 2')

    const toasts = document.querySelectorAll<HTMLElement>('[data-slot="toast-item"]')
    expect(toasts.length).toBe(2)
    expect(toasts[0]?.hasAttribute('data-front')).toBe(true)
    expect(toasts[0]?.hasAttribute('data-behind')).toBe(false)
    expect(toasts[1]?.hasAttribute('data-front')).toBe(false)
    expect(toasts[1]?.hasAttribute('data-behind')).toBe(true)
  })

  it('sets the gap and stack direction as CSS variables on the viewport', async () => {
    render(() => <Toast gap={20} />)

    const viewport = screen.getByRole('region')
    expect(viewport.style.getPropertyValue('--toast-gap')).toBe('20px')
    expect(viewport.style.getPropertyValue('--toast-lift')).toBe('-1')
  })

  it('stacks toasts with brace-ui index variables', async () => {
    render(() => <Toast />)

    Toast.show({ title: 'Gap back' })
    Toast.show({ title: 'Gap front' })

    const back = (await screen.findByText('Gap back')).closest(
      '[data-slot="toast-item"]',
    ) as HTMLElement
    const front = (await screen.findByText('Gap front')).closest(
      '[data-slot="toast-item"]',
    ) as HTMLElement
    await waitFor(() => {
      expect(back.style.getPropertyValue('--toast-index')).toBe('1')
      expect(front.style.getPropertyValue('--toast-index')).toBe('0')
    })
  })

  it('expands toasts on mouse enter and collapses on mouse leave', async () => {
    render(() => <Toast />)

    Toast.show({ title: 'Expand 1' })
    Toast.show({ title: 'Expand 2' })

    await screen.findByText('Expand 1')
    await screen.findByText('Expand 2')

    const viewport = screen.getByRole('region')
    const toasts = document.querySelectorAll<HTMLElement>('[data-slot="toast-item"]')

    expect(viewport.hasAttribute('data-expanded')).toBe(false)
    expect(toasts[0]?.hasAttribute('data-expanded')).toBe(false)

    fireEvent.mouseEnter(viewport)
    expect(viewport.hasAttribute('data-expanded')).toBe(true)
    expect(toasts[0]?.hasAttribute('data-expanded')).toBe(true)
    expect(toasts[1]?.hasAttribute('data-expanded')).toBe(true)

    fireEvent.mouseLeave(viewport)
    expect(viewport.hasAttribute('data-expanded')).toBe(false)
    expect(toasts[0]?.hasAttribute('data-expanded')).toBe(false)
    expect(toasts[1]?.hasAttribute('data-expanded')).toBe(false)
  })

  it('exposes the live expanded state to itemRender', async () => {
    render(() => (
      <Toast itemRender={(ctx) => <span data-testid="expanded">{String(ctx.expanded)}</span>} />
    ))

    Toast.show({ title: 'Render expanded' })
    const probe = await screen.findByTestId('expanded')
    expect(probe.textContent).toBe('false')

    fireEvent.mouseEnter(screen.getByRole('region'))
    await waitFor(() => {
      expect(screen.getByTestId('expanded').textContent).toBe('true')
    })
  })

  it('moves the remaining toast to the front index when the front toast closes', async () => {
    render(() => <Toast />)

    Toast.show({ title: 'Toast 1' })
    const id2 = Toast.show({ title: 'Toast 2' })

    const item1 = (await screen.findByText('Toast 1')).closest(
      '[data-slot="toast-item"]',
    ) as HTMLElement
    await screen.findByText('Toast 2')
    await waitFor(() => {
      expect(item1.style.getPropertyValue('--toast-index')).toBe('1')
    })

    Toast.close(id2.id)

    await waitFor(() => {
      expect(item1.style.getPropertyValue('--toast-index')).toBe('0')
    })
    expect(item1.hasAttribute('data-front')).toBe(true)

    await finishExitMotion()
    await waitFor(() => {
      expect(screen.queryByText('Toast 2')).toBeNull()
    })
    expect(item1.style.getPropertyValue('--toast-index')).toBe('0')
  })

  it('keeps a buried toast in place while it fades out', async () => {
    const exit = stubExitAnimation()
    try {
      render(() => <Toast />)

      const back = Toast.show({ title: 'Back' })
      Toast.show({ title: 'Middle' })
      Toast.show({ title: 'Front' })

      const backEl = (await screen.findByText('Back')).closest(
        '[data-slot="toast-item"]',
      ) as HTMLElement
      const frontEl = (await screen.findByText('Front')).closest(
        '[data-slot="toast-item"]',
      ) as HTMLElement

      await waitFor(() => {
        expect(backEl.style.getPropertyValue('--toast-index')).toBe('2')
        expect(frontEl.style.getPropertyValue('--toast-index')).toBe('0')
      })

      Toast.close(back.id)
      await waitFor(() => {
        expect(backEl.hasAttribute('data-ending-style')).toBe(true)
      })
      expect(frontEl.style.getPropertyValue('--toast-index')).toBe('0')
      expect(backEl.isConnected).toBe(true)

      exit.finish()
      await waitFor(() => {
        expect(screen.queryByText('Back')).toBeNull()
      })
    } finally {
      exit.restore()
    }
  })

  it('closes toast on swipe gesture past threshold', async () => {
    render(() => <Toast />)

    Toast.show({ title: 'Swipe me away' })
    const toastItem = await screen.findByText('Swipe me away')
    const itemEl = toastItem.closest('[data-slot="toast-item"]') as HTMLElement
    expect(itemEl).not.toBeNull()

    fireEvent.pointerDown(itemEl, { clientX: 200, clientY: 200, pointerId: 1 })
    fireEvent.pointerMove(itemEl, { clientX: 200, clientY: 200, pointerId: 1 })
    fireEvent.pointerMove(itemEl, { clientX: 280, clientY: 200, pointerId: 1 })
    fireEvent.pointerUp(itemEl, { clientX: 280, clientY: 200, pointerId: 1 })

    await finishExitMotion()
    await waitFor(() => {
      expect(screen.queryByText('Swipe me away')).toBeNull()
    })
  })

  it('clears data-swiping after a successful swipe-out', async () => {
    render(() => <Toast />)

    Toast.show({ title: 'Clear swiping state' })
    const toastItem = await screen.findByText('Clear swiping state')
    const itemEl = toastItem.closest('[data-slot="toast-item"]') as HTMLElement
    expect(itemEl).not.toBeNull()

    fireEvent.pointerDown(itemEl, { clientX: 200, clientY: 200, pointerId: 1 })
    fireEvent.pointerMove(itemEl, { clientX: 200, clientY: 200, pointerId: 1 })
    fireEvent.pointerMove(itemEl, { clientX: 280, clientY: 200, pointerId: 1 })
    expect(itemEl.hasAttribute('data-swiping')).toBe(true)
    fireEvent.pointerUp(itemEl, { clientX: 280, clientY: 200, pointerId: 1 })

    expect(itemEl.hasAttribute('data-swiping')).toBe(false)
  })

  it('does not close on a small-distance swipe even with high velocity', async () => {
    render(() => <Toast />)

    Toast.show({ title: 'Jitter click' })
    const toastItem = await screen.findByText('Jitter click')
    const itemEl = toastItem.closest('[data-slot="toast-item"]') as HTMLElement

    fireEvent.pointerDown(itemEl, { clientX: 200, clientY: 200, pointerId: 1 })
    fireEvent.pointerMove(itemEl, { clientX: 203, clientY: 200, pointerId: 1 })
    fireEvent.pointerUp(itemEl, { clientX: 203, clientY: 200, pointerId: 1 })

    expect(screen.getByText('Jitter click')).not.toBeNull()
  })

  it('does not close when swiping in the dampened direction', async () => {
    render(() => <Toast align="end" />)

    Toast.show({ title: 'Stay put' })
    const toastItem = await screen.findByText('Stay put')
    const itemEl = toastItem.closest('[data-slot="toast-item"]') as HTMLElement

    fireEvent.pointerDown(itemEl, { clientX: 200, clientY: 200, pointerId: 1 })
    fireEvent.pointerMove(itemEl, { clientX: 120, clientY: 200, pointerId: 1 })
    fireEvent.pointerUp(itemEl, { clientX: 120, clientY: 200, pointerId: 1 })

    expect(screen.getByText('Stay put')).not.toBeNull()
  })

  it('preserves existing toast DOM node and updates stacking state when a new toast is created', async () => {
    render(() => <Toast />)

    Toast.show({ title: 'Toast A' })
    const itemA = await screen.findByText('Toast A')
    const toastNodeA = itemA.closest('[data-slot="toast-item"]') as HTMLElement
    expect(toastNodeA).not.toBeNull()
    expect(toastNodeA.hasAttribute('data-front')).toBe(true)
    expect(toastNodeA.hasAttribute('data-behind')).toBe(false)

    Toast.show({ title: 'Toast B' })
    await screen.findByText('Toast B')

    const itemAAfter = screen.getByText('Toast A')
    const toastNodeAAfter = itemAAfter.closest('[data-slot="toast-item"]') as HTMLElement

    expect(toastNodeAAfter).toBe(toastNodeA)
    expect(toastNodeAAfter.hasAttribute('data-front')).toBe(false)
    expect(toastNodeAAfter.hasAttribute('data-behind')).toBe(true)
  })

  it('renders data-slot attributes on all toast parts', async () => {
    render(() => <Toast closable progress />)

    Toast.show({
      title: 'Slot Test Title',
      description: 'Slot Test Description',
      type: 'success',
      action: { label: 'Action Btn', onClick: vi.fn<(...args: Array<any>) => void>() },
      cancel: { label: 'Cancel Btn', onClick: vi.fn<(...args: Array<any>) => void>() },
    })

    const titleEl = await screen.findByText('Slot Test Title')
    expect(titleEl.closest('[data-slot="toast-item"]')?.getAttribute('data-slot')).toBe(
      'toast-item',
    )
    const toastItem = titleEl.closest('[data-slot="toast-item"]')!
    expect(toastItem.querySelector('[data-slot="toast-icon"]')).not.toBeNull()
    expect(toastItem.querySelector('[data-slot="toast-wrapper"]')).not.toBeNull()
    expect(toastItem.querySelector('[data-slot="toast-title"]')).not.toBeNull()
    expect(toastItem.querySelector('[data-slot="toast-description"]')).not.toBeNull()
    expect(toastItem.querySelector('[data-slot="toast-action"]')).not.toBeNull()
    expect(toastItem.querySelector('[data-slot="toast-cancel"]')).not.toBeNull()
    expect(toastItem.querySelector('[data-slot="toast-close"]')).not.toBeNull()
    expect(toastItem.querySelector('[data-slot="toast-progress"]')).not.toBeNull()
  })

  it('warns on duplicate host ids', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(() => (
      <>
        <Toast id="dup" />
        <Toast id="dup" />
      </>
    ))
    expect(warn).toHaveBeenCalledWith(
      '[moraine] Duplicate <Toast id="dup">. The last mounted host takes precedence.',
    )
  })

  it('renders a named host independently from the default host', async () => {
    render(() => (
      <>
        <Toast id="main" />
        <Toast id="isolated" />
      </>
    ))

    Toast.show({ title: 'Isolated only', hostId: 'isolated' })
    Toast.show({ title: 'Default only', hostId: 'main' })

    await screen.findByText('Isolated only')
    await screen.findByText('Default only')

    const isolatedViewport = screen
      .getByText('Isolated only')
      .closest('[data-slot="toast"]')?.textContent
    expect(isolatedViewport).toContain('Isolated only')
    expect(isolatedViewport).not.toContain('Default only')
  })

  it('sends calls without host only to the host without an id', async () => {
    render(() => (
      <>
        <Toast />
        <Toast id="dock" />
      </>
    ))
    Toast.show({ title: 'Default call' })
    const title = await screen.findByText('Default call')
    const hosts = Array.from(document.querySelectorAll('[data-slot="toast"]'))
    const dock = hosts.at(-1)
    expect(hosts.length).toBe(2)
    expect(dock?.textContent ?? '').not.toContain('Default call')
    expect(hosts[0]?.contains(title)).toBe(true)
  })

  it('throws when only hosts with an id are mounted and the call omits host', () => {
    render(() => <Toast id="dock" />)
    expect(() => Toast.show({ title: 'Nowhere' })).toThrow('Mount <Toast> before calling Toast.')
  })

  it('keeps the live region mounted with no toasts and removes toasts after the exit', async () => {
    render(() => <Toast />)
    const host = () => document.querySelector('[data-slot="toast"]')
    const item = () => document.querySelector('[data-slot="toast-item"]')
    // Persistent live region from brace-ui.
    expect(host()?.getAttribute('aria-live')).toBe('polite')
    expect(item()).toBeNull()

    const id = Toast.show({ title: 'Lifecycle toast' })
    await screen.findByText('Lifecycle toast')
    expect(item()).not.toBeNull()

    Toast.close(id.id)
    await finishExitMotion()
    await waitFor(() => expect(item()).toBeNull())
    expect(host()).not.toBeNull()
  })

  it('cleans up rendered toasts when the host unmounts', async () => {
    const result = render(() => <Toast />)
    Toast.show({ title: 'Unmount me' })
    expect(await screen.findByText('Unmount me')).not.toBeNull()

    result.unmount()
    expect(screen.queryByText('Unmount me')).toBeNull()
    expect(document.querySelector('[data-slot="toast"]')).toBeNull()
  })

  it('applies host variant and classes to toast items', async () => {
    render(() => <Toast variant="invert" classes={{ title: 'host-title-class' }} />)
    Toast.show({ title: 'Inverted' })
    const title = await screen.findByText('Inverted')
    expect(title.className).toContain('host-title-class')
  })

  it('lets user styles.root.width override the default stack width', async () => {
    render(() => <Toast styles={{ root: { width: '200px' } }} />)
    Toast.show({ title: 'Width override' })
    await screen.findByText('Width override')
    expect(screen.getByRole('region').style.width).toBe('200px')
  })

  it('applies class and style to root section and classes/styles to item', async () => {
    render(() => <Toast class="host-root-class" classes={{ item: 'item-custom-class' }} />)
    Toast.show({ title: 'Slot custom classes' })
    const title = await screen.findByText('Slot custom classes')
    const host = document.querySelector('[data-slot="toast"]') as HTMLElement
    const item = title.closest('[data-slot="toast-item"]') as HTMLElement

    expect(host).not.toBeNull()
    expect(host.className).toContain('host-root-class')
    expect(item).not.toBeNull()
    expect(item.className).toContain('item-custom-class')
  })

  it('supports default and large layout variants', async () => {
    render(() => <Toast />)

    Toast.show({
      id: 'default-toast',
      title: 'Default Size',
      action: { label: 'Action Default' },
      closable: true,
    })

    Toast.show({
      id: 'large-toast',
      title: 'Large Size',
      size: 'lg',
      action: { label: 'Action Large' },
      cancel: { label: 'Cancel Large' },
      closable: true,
    })

    await screen.findByText('Default Size')
    await screen.findByText('Large Size')

    const defaultEl = screen.getByText('Default Size').closest('[data-slot="toast-item"]')!
    const largeEl = screen.getByText('Large Size').closest('[data-slot="toast-item"]')!

    expect(defaultEl.querySelector('[data-slot="toast-actions"]')).not.toBeNull()
    expect(largeEl.querySelector('[data-slot="toast-actions"]')).not.toBeNull()
    expect(largeEl.querySelector('[data-slot="toast-close"]')).not.toBeNull()
  })

  it('supports custom itemRender on <Toast>', async () => {
    const customRender = vi.fn<(props: ToastT.ItemRenderProps) => any>((props) => (
      <div data-testid={`custom-item-${props.id}`}>
        <span>Custom: {props.options.title}</span>
        <button type="button" onClick={() => props.close()}>
          Custom Dismiss
        </button>
      </div>
    ))

    render(() => <Toast itemRender={customRender} />)

    Toast.show({ title: 'ItemRender Toast' })

    await screen.findByText('Custom: ItemRender Toast')
    expect(customRender).toHaveBeenCalled()
    const callArgs = customRender.mock.calls[0]![0]
    expect(callArgs.options.title).toBe('ItemRender Toast')
    expect(callArgs.index).toBe(0)
    expect(typeof callArgs.close).toBe('function')

    // Custom close dismisses toast
    fireEvent.click(screen.getByText('Custom Dismiss'))
    await finishExitMotion()
    await waitFor(() => {
      expect(screen.queryByText('Custom: ItemRender Toast')).toBeNull()
    })
  })

  it('shows toasts in separate stacks by mounting one host per placement', async () => {
    render(() => (
      <>
        <Toast placement="bottom" align="end" />
        <Toast id="top" placement="top" align="start" />
      </>
    ))

    Toast.show({ title: 'Bottom Toast' })
    Toast.show({ title: 'Top Toast', hostId: 'top' })

    const bottomItem = (await screen.findByText('Bottom Toast')).closest(
      '[data-slot="toast-item"]',
    )!
    const topItem = (await screen.findByText('Top Toast')).closest('[data-slot="toast-item"]')!
    expect(bottomItem.parentElement).not.toBe(topItem.parentElement)
    expect(topItem.parentElement?.style.getPropertyValue('--toast-lift')).toBe('1')
    expect(bottomItem.parentElement?.style.getPropertyValue('--toast-lift')).toBe('-1')
  })

  it('resumes the timer after focus leaves the stack', async () => {
    vi.useFakeTimers()
    render(() => <Toast closable />)

    Toast.show({ title: 'Focused Toast', duration: 1000 })
    await vi.advanceTimersByTimeAsync(10)

    const viewport = screen.getByRole('region')
    fireEvent.mouseEnter(viewport)
    await vi.advanceTimersByTimeAsync(2000)
    expect(screen.queryByText('Focused Toast')).not.toBeNull()

    fireEvent.mouseLeave(viewport)
    await vi.advanceTimersByTimeAsync(1200)
    await finishExitMotion()
    expect(screen.queryByText('Focused Toast')).toBeNull()
  })

  it('reports dismiss when a toast is closed by a swipe or the Escape key', async () => {
    const onSwipeClose = vi.fn<(...args: Array<any>) => void>()
    const onEscapeClose = vi.fn<(...args: Array<any>) => void>()
    render(() => <Toast />)

    Toast.show({ title: 'Swiped', onClose: onSwipeClose })
    const swiped = (await screen.findByText('Swiped')).closest(
      '[data-slot="toast-item"]',
    ) as HTMLElement
    fireEvent.pointerDown(swiped, { clientX: 200, clientY: 200, pointerId: 1 })
    fireEvent.pointerMove(swiped, { clientX: 200, clientY: 200, pointerId: 1 })
    fireEvent.pointerMove(swiped, { clientX: 280, clientY: 200, pointerId: 1 })
    fireEvent.pointerUp(swiped, { clientX: 280, clientY: 200, pointerId: 1 })
    expect(onSwipeClose).toHaveBeenCalledWith('dismiss')

    Toast.show({ title: 'Escaped', onClose: onEscapeClose })
    const escaped = (await screen.findByText('Escaped')).closest(
      '[data-slot="toast-item"]',
    ) as HTMLElement
    escaped.focus()
    fireEvent.keyDown(escaped, { key: 'Escape' })
    expect(onEscapeClose).toHaveBeenCalledWith('dismiss')
  })

  it('stops the auto-close timer while an action promise is pending', async () => {
    vi.useFakeTimers()
    let finishAction: () => void = () => undefined
    const onClick = vi.fn<() => Promise<void>>(
      () =>
        new Promise<void>((resolve) => {
          finishAction = resolve
        }),
    )
    render(() => <Toast />)

    Toast.show({ title: 'Pending action', duration: 1000, action: { label: 'Go', onClick } })
    await vi.advanceTimersByTimeAsync(10)

    fireEvent.click(screen.getByRole('button', { name: 'Go' }))
    await vi.advanceTimersByTimeAsync(3000)
    expect(screen.queryByText('Pending action')).not.toBeNull()

    finishAction()
    await vi.advanceTimersByTimeAsync(10)
    await finishExitMotion()
    expect(screen.queryByText('Pending action')).toBeNull()
  })

  it('cleans up session onClose callback on removal', async () => {
    render(() => <Toast />)
    const onClose = vi.fn<(...args: Array<any>) => void>()
    const handle = Toast.show({ title: 'Cleaned Toast', onClose })

    await screen.findByText('Cleaned Toast')
    handle.close()
    await finishExitMotion()

    await waitFor(() => {
      expect(screen.queryByText('Cleaned Toast')).toBeNull()
    })
    expect(onClose).toHaveBeenCalledWith('api')
  })

  it('works inside Solid 2 actions and effect callbacks without flush errors', async () => {
    const [trigger, setTrigger] = createSignal(0)
    let effectHandle: ToastT.Handle | undefined
    render(() => {
      createEffect(trigger, (value) => {
        if (value === 1) {
          effectHandle = Toast.show({ title: 'Toast from effect' })
        } else if (value === 2) {
          effectHandle?.update({ title: 'Updated toast from effect' })
          effectHandle?.close()
        }
      })
      return <Toast />
    })

    const runAction = action(function* () {
      const handle = Toast.show({ title: 'Toast from action' })
      handle.update({ title: 'Updated toast from action' })
      yield Promise.resolve()
      handle.close()
    })

    await expect(runAction()).resolves.toBeUndefined()
    await finishExitMotion()

    flush(() => setTrigger(1))
    expect(await screen.findByText('Toast from effect')).not.toBeNull()
    flush(() => setTrigger(2))
    await finishExitMotion()
    await waitFor(() => {
      expect(screen.queryByText('Updated toast from effect')).toBeNull()
    })
  })

  it('keeps explicit ids separate on each host', async () => {
    render(() => (
      <>
        <Toast id="host-a" />
        <Toast id="host-b" />
      </>
    ))

    const first = Toast.show({ id: 'shared', title: 'On A', hostId: 'host-a' })
    const second = Toast.show({ id: 'shared', title: 'On B', hostId: 'host-b' })

    expect(second).not.toBe(first)
    expect(await screen.findByText('On A')).not.toBeNull()
    expect(await screen.findByText('On B')).not.toBeNull()

    second.update({ title: 'B updated' })
    expect(await screen.findByText('B updated')).not.toBeNull()
    expect(screen.queryByText('On A')).not.toBeNull()

    const repeat = Toast.show({ id: 'shared', title: 'A again', hostId: 'host-a' })
    expect(repeat).toBe(first)
    expect(await screen.findByText('A again')).not.toBeNull()
    expect(screen.queryByText('B updated')).not.toBeNull()
  })

  it('closes the same id on every host from the static API', async () => {
    render(() => (
      <>
        <Toast id="close-a" />
        <Toast id="close-b" />
      </>
    ))
    Toast.show({ id: 'twin', title: 'Twin A', hostId: 'close-a' })
    Toast.show({ id: 'twin', title: 'Twin B', hostId: 'close-b' })
    await screen.findByText('Twin B')

    Toast.close('twin')
    await finishExitMotion()
    await waitFor(() => {
      expect(screen.queryByText('Twin A')).toBeNull()
      expect(screen.queryByText('Twin B')).toBeNull()
    })
  })

  it('keeps its toasts when the host id changes', async () => {
    const [id, setId] = createSignal('rename-a')
    render(() => <Toast id={id()} />)

    const handle = Toast.show({ title: 'Survives rename', hostId: 'rename-a' })
    expect(await screen.findByText('Survives rename')).not.toBeNull()
    const closed = vi.fn<() => void>()
    void handle.result().then(closed)

    flush(() => setId('rename-b'))
    await Promise.resolve()
    expect(closed).not.toHaveBeenCalled()
    expect(screen.queryByText('Survives rename')).not.toBeNull()
    expect(() => Toast.show({ title: 'On renamed host', hostId: 'rename-b' })).not.toThrow()
    expect(() => Toast.show({ title: 'Old id', hostId: 'rename-a' })).toThrow(
      'Mount <Toast id="rename-a"> before calling Toast.',
    )
  })

  it('registers a renamed host without untracked reads', async () => {
    const diagnostics = collectSolidDiagnostics()
    try {
      const [id, setId] = createSignal('diag-a')
      render(() => <Toast id={id()} />)
      flush(() => setId('diag-b'))
      await Promise.resolve()
      expect(diagnostics.codes()).not.toContain('STRICT_READ_UNTRACKED')
    } finally {
      diagnostics.restore()
    }
  })

  it('settles the toasts of a host that unmounts', async () => {
    const view = render(() => <Toast id="gone" />)
    const handle = Toast.show({ title: 'Orphan', hostId: 'gone' })
    await screen.findByText('Orphan')
    view.unmount()
    await expect(handle.result()).resolves.toBeDefined()
  })

  it('applies the locale direction to the viewport', async () => {
    render(() => (
      <MoraineProvider dir="rtl">
        <Toast />
      </MoraineProvider>
    ))
    Toast.show({ title: 'RTL toast' })
    const item = await screen.findByText('RTL toast')
    expect(item.closest('[data-slot="toast"]')?.getAttribute('dir')).toBe('rtl')
  })
  it('swipes an end-aligned toast toward the left edge in right-to-left', async () => {
    render(() => (
      <MoraineProvider dir="rtl">
        <Toast />
      </MoraineProvider>
    ))

    Toast.show({ title: 'Swipe rtl' })
    const itemEl = (await screen.findByText('Swipe rtl')).closest(
      '[data-slot="toast-item"]',
    ) as HTMLElement

    fireEvent.pointerDown(itemEl, { clientX: 200, clientY: 200, pointerId: 1 })
    fireEvent.pointerMove(itemEl, { clientX: 200, clientY: 200, pointerId: 1 })
    fireEvent.pointerMove(itemEl, { clientX: 120, clientY: 200, pointerId: 1 })
    fireEvent.pointerUp(itemEl, { clientX: 120, clientY: 200, pointerId: 1 })

    await finishExitMotion()
    await waitFor(() => {
      expect(screen.queryByText('Swipe rtl')).toBeNull()
    })
  })
})
