import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { Show, action, createEffect, createRoot, createSignal, flush } from 'solid-js'
import { describe, expect, vi, it } from 'vitest'

import { MoraineProvider } from '../../provider'
import { finishExitMotion } from '../../test-util/overlay-test'
import { collectSolidDiagnostics } from '../../test-util/solid-diagnostics'
import { Button } from '../button'

import { AlertDialog } from './alert-dialog'
import type { AlertDialogT } from './alert-dialog.types'
function setup(): void {
  render(() => (
    <>
      <button type="button" data-testid="outside">
        Outside
      </button>
      <AlertDialog />
    </>
  ))
}

function dialogs(): Array<HTMLElement> {
  return Array.from(document.body.querySelectorAll<HTMLElement>('[role="alertdialog"]'))
}

function dialog(): HTMLElement {
  const element = dialogs()[0]
  if (!element) {
    throw new Error('expected an alert dialog')
  }
  return element
}

function button(name: string, root: ParentNode = document.body): HTMLButtonElement {
  const match = Array.from(root.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === name || candidate.getAttribute('aria-label') === name,
  )
  if (!(match instanceof HTMLButtonElement)) {
    throw new TypeError(`expected a ${name} button`)
  }
  return match
}

async function waitForDialogCount(count: number): Promise<void> {
  await finishExitMotion()
  await waitFor(() => {
    expect(dialogs()).toHaveLength(count)
  })
}

async function waitForTitle(title: string): Promise<void> {
  await waitFor(() => {
    expect(document.body.querySelector('[data-slot="dialog-title"]')?.textContent).toBe(title)
  })
}

describe('alertDialog', () => {
  it('requires a mounted host', () => {
    expect(() => AlertDialog.confirm({ title: 'Missing' })).toThrow('Mount <AlertDialog>')
  })

  it('resolves action from OK and cancel from the cancel button', async () => {
    flush(() => setup())
    const onAction = vi.fn<(...args: Array<any>) => void>()
    const onCancel = vi.fn<(...args: Array<any>) => void>()
    const confirmed = AlertDialog.confirm({
      title: 'Delete project',
      description: 'This cannot be undone.',
      action: { onClick: onAction },
      cancel: { onClick: onCancel },
    })
    expect('then' in confirmed).toBe(false)
    await waitForTitle('Delete project')

    expect(dialog().getAttribute('aria-modal')).toBe('true')
    expect(dialog().getAttribute('aria-labelledby')).toBe(
      document.body.querySelector('[data-slot="dialog-title"]')?.id,
    )
    expect(document.body.querySelector('[data-slot="dialog-content-close"]')).toBeNull()
    expect(document.body.querySelector('[data-slot="dialog-description"]')?.textContent).toBe(
      'This cannot be undone.',
    )

    fireEvent.click(button('Cancel'))
    await expect(confirmed.result()).resolves.toBe('cancel')
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onAction).not.toHaveBeenCalled()
    await waitForDialogCount(0)

    const accepted = AlertDialog.info({ title: 'Saved', action: { onClick: onAction } })
    await waitForTitle('Saved')
    fireEvent.click(button('OK'))
    await expect(accepted.result()).resolves.toBe('action')
    expect(onAction).toHaveBeenCalledTimes(1)
    await waitForDialogCount(0)
  })

  it('shows the type icon and offers cancel only for confirm by default', async () => {
    flush(() => setup())
    const cases = [
      ['info', 'icon-info'],
      ['warning', 'icon-warning'],
      ['error', 'icon-error'],
      ['success', 'icon-success'],
    ] as const

    void AlertDialog.confirm({ title: 'confirm' })
    await waitForTitle('confirm')
    expect(document.body.querySelector('[data-slot="alert-dialog-icon"]')).toBeNull()
    expect(button('Cancel')).toBeInstanceOf(HTMLButtonElement)
    AlertDialog.close()
    await waitForDialogCount(0)

    for (const [type, icon] of cases) {
      void AlertDialog[type]({ title: type })
      await waitForTitle(type)
      const iconElement = document.body.querySelector('[data-slot="alert-dialog-icon"]')
      expect(iconElement?.classList.contains(icon)).toBe(true)
      expect(
        Array.from(document.body.querySelectorAll('button')).some(
          (item) => item.textContent === 'Cancel',
        ),
      ).toBe(false)
      AlertDialog.close()
      await waitForDialogCount(0)
    }

    AlertDialog.close()
    await waitForDialogCount(0)
    void AlertDialog.info({ title: 'Custom info icon', icon: 'icon-star' })
    await waitForTitle('Custom info icon')
    const customInfoIcon = document.body.querySelector('[data-slot="alert-dialog-icon"]')
    expect(customInfoIcon?.classList.contains('icon-star')).toBe(true)
    expect(customInfoIcon?.classList.contains('icon-info')).toBe(false)
  })

  it('keeps outside pointer dismissal disabled and still closes on Escape', async () => {
    flush(() => setup())
    const onClose = vi.fn<(...args: Array<any>) => void>()
    const result = AlertDialog.confirm({ title: 'Stay', onClose })
    await waitForTitle('Stay')

    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    fireEvent.pointerDown(document.body.querySelector('[data-testid="outside"]')!)
    await Promise.resolve()
    expect(onClose).not.toHaveBeenCalled()
    expect(dialogs()).toHaveLength(1)

    dialog().focus()
    fireEvent.keyDown(dialog(), { key: 'Escape' })
    await expect(result.result()).resolves.toBe('dismiss')
    expect(onClose).toHaveBeenCalledWith('dismiss')
    await waitForDialogCount(0)
  })

  it('closes from the overlay when closeOnOutsideClick is set and can block Escape', async () => {
    flush(() => setup())
    const onClose = vi.fn<(...args: Array<any>) => void>()
    const blocked = AlertDialog.info({
      title: 'Info',
      cancel: true,
      closeOnOutsideClick: true,
      closeOnEscape: false,
      onClose,
    })
    await waitForTitle('Info')

    dialog().focus()
    fireEvent.keyDown(dialog(), { key: 'Escape' })
    await Promise.resolve()
    expect(onClose).not.toHaveBeenCalled()
    expect(dialogs()).toHaveLength(1)

    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    const outside = document.body.querySelector('[data-testid="outside"]')!
    fireEvent.pointerDown(outside)
    fireEvent.pointerUp(outside)
    fireEvent.click(outside)
    await expect(blocked.result()).resolves.toBe('dismiss')
    expect(onClose).toHaveBeenCalledTimes(1)
    await waitForDialogCount(0)
  })

  it('shows loading while an async action is pending and stays open when it rejects', async () => {
    flush(() => setup())
    let rejectAction: (reason?: unknown) => void = () => undefined
    let resolveAction: () => void = () => undefined
    const result = AlertDialog.confirm({
      title: 'Pending',
      action: {
        onClick: () =>
          new Promise<void>((resolve, reject) => {
            resolveAction = resolve
            rejectAction = reject
          }),
      },
    })
    await waitForTitle('Pending')
    fireEvent.click(button('OK'))
    await waitFor(() => {
      expect(button('OK').hasAttribute('data-loading')).toBe(true)
    })
    expect(button('Cancel').disabled).toBe(true)

    rejectAction(new Error('nope'))
    await waitFor(() => {
      expect(button('OK').hasAttribute('data-loading')).toBe(false)
    })
    expect(dialogs()).toHaveLength(1)

    fireEvent.click(button('OK'))
    await waitFor(() => {
      expect(button('OK').hasAttribute('data-loading')).toBe(true)
    })
    resolveAction()
    await expect(result.result()).resolves.toBe('action')
    await waitForDialogCount(0)
  })

  it('keeps the dialog open when a cancel action rejects or calls preventDefault', async () => {
    flush(() => setup())
    const rejected = AlertDialog.confirm({
      title: 'Reject cancel',
      cancel: {
        onClick: () => Promise.reject(new Error('keep')),
      },
    })
    await waitForTitle('Reject cancel')
    fireEvent.click(button('Cancel'))
    await waitFor(() => {
      expect(button('Cancel').hasAttribute('data-loading')).toBe(false)
    })
    expect(dialogs()).toHaveLength(1)
    AlertDialog.close()
    await expect(rejected.result()).resolves.toBe('api')
    await waitForDialogCount(0)

    const prevented = AlertDialog.confirm({
      title: 'Prevented',
      action: {
        onClick: (event) => {
          event?.preventDefault()
        },
      },
    })
    await waitForTitle('Prevented')
    fireEvent.click(button('OK'))
    await Promise.resolve()
    expect(dialogs()).toHaveLength(1)
    prevented.close()
  })

  it('updates options, closes one dialog, and closes the rest', async () => {
    flush(() => setup())
    const first = AlertDialog.confirm({ title: 'First', maxWidth: 280, class: 'custom-alert' })
    await waitForTitle('First')
    expect(dialog().style.maxWidth).toBe('280px')
    expect(dialog().classList.contains('custom-alert')).toBe(true)

    first.update({
      title: 'Updated',
      closable: true,
      icon: null,
      style: { 'max-width': '12rem' },
      maxWidth: 280,
    })
    flush()
    expect(document.body.querySelector('[data-slot="dialog-title"]')?.textContent).toBe('Updated')
    expect(document.body.querySelector('.icon-caution')).toBeNull()
    expect(document.body.querySelector('[data-slot="dialog-content-close"]')).not.toBeNull()
    expect(dialog().style.maxWidth).toBe('12rem')

    const second = AlertDialog.warning({
      title: 'Second',
      action: { variant: 'outline' },
    })
    await waitFor(() => {
      expect(dialogs()).toHaveLength(2)
    })
    expect(button('OK', dialogs()[1])).toBeInstanceOf(HTMLButtonElement)

    first.close()
    await expect(first.result()).resolves.toBe('api')
    expect(dialogs().length).toBeGreaterThan(0)
    await waitForDialogCount(1)
    expect(document.body.querySelector('[data-slot="dialog-title"]')?.textContent).toBe('Second')

    AlertDialog.close()
    await expect(second.result()).resolves.toBe('api')
    await waitForDialogCount(0)
  })

  it('corner close dismisses without running cancel, and close settles before exit finishes', async () => {
    flush(() => setup())
    const onCancel = vi.fn<(...args: Array<any>) => void>()
    const onClose = vi.fn<(...args: Array<any>) => void>()
    const closed = AlertDialog.info({
      title: 'Closable',
      closable: true,
      cancel: { onClick: onCancel },
      onClose,
    })
    await waitFor(() => {
      expect(document.body.querySelector('[data-slot="dialog-content-close"]')).not.toBeNull()
    })
    fireEvent.click(button('Close'))
    await expect(closed.result()).resolves.toBe('dismiss')
    expect(onCancel).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledWith('dismiss')
    await waitForDialogCount(0)

    const animated = AlertDialog.success({ title: 'Animated' })
    await waitForTitle('Animated')
    animated.close()
    await expect(animated.result()).resolves.toBe('api')
    await waitForDialogCount(0)
  })

  it('host transition={false} unmounts dismissed dialogs without an exit animation', async () => {
    render(() => <AlertDialog transition={false} />)
    const closed = AlertDialog.info({ title: 'Instant' })
    await waitForTitle('Instant')
    expect(dialog().hasAttribute('data-transition')).toBe(false)

    AlertDialog.close()
    await expect(closed.result()).resolves.toBe('api')
    await waitFor(() => {
      expect(dialogs()).toHaveLength(0)
    })
  })

  it('a call transition overrides the host and keeps the exit animation', async () => {
    render(() => <AlertDialog transition={false} />)
    const animated = AlertDialog.info({ title: 'Animated', transition: true })
    await waitForTitle('Animated')
    expect(dialog().hasAttribute('data-transition')).toBe(true)

    animated.close()
    await expect(animated.result()).resolves.toBe('api')
    await waitForDialogCount(0)
  })

  it('uses localized button labels and an accessible name when there is no title', async () => {
    render(() => (
      <MoraineProvider messages={{ dialog: { ok: '确定', cancel: '取消' } }}>
        <AlertDialog />
      </MoraineProvider>
    ))
    void AlertDialog.confirm({ title: '标题', description: '说明' })
    void AlertDialog.info({
      title: undefined,
      ariaLabel: 'Notice',
      icon: <span data-testid="custom-icon">!</span>,
    })

    await waitFor(() => {
      expect(button('确定')).toBeInstanceOf(HTMLButtonElement)
      expect(button('取消')).toBeInstanceOf(HTMLButtonElement)
      const named = document.body.querySelector('[aria-label="Notice"]')
      expect(named?.getAttribute('role')).toBe('alertdialog')
      expect(named?.getAttribute('aria-labelledby')).toBeNull()
      expect(document.body.querySelector('[data-testid="custom-icon"]')).not.toBeNull()
    })
  })

  it('merges host and call translations per key, including the corner close button', async () => {
    render(() => <AlertDialog translations={{ close: 'Fermer', cancel: 'Retour' }} />)
    void AlertDialog.confirm({
      title: 'Localized',
      closable: true,
      translations: { ok: 'Oui' },
    })
    await waitForTitle('Localized')

    expect(button('Fermer')).toBeInstanceOf(HTMLButtonElement)
    expect(button('Retour')).toBeInstanceOf(HTMLButtonElement)
    expect(button('Oui')).toBeInstanceOf(HTMLButtonElement)
  })

  it('hides cancel for confirm and shows it for other methods when requested', async () => {
    flush(() => setup())
    void AlertDialog.confirm({ title: 'No cancel', cancel: false })
    await waitForTitle('No cancel')
    expect(
      Array.from(document.body.querySelectorAll('button')).some(
        (item) => item.textContent === 'Cancel',
      ),
    ).toBe(false)
    AlertDialog.close()
    await waitForDialogCount(0)
    void AlertDialog.error({ title: 'With cancel', cancel: { label: 'Back' } })
    await waitFor(() => {
      expect(button('Back')).toBeInstanceOf(HTMLButtonElement)
    })
  })

  it('escape closes only the top alert dialog', async () => {
    flush(() => setup())
    const first = AlertDialog.confirm({ title: 'Bottom' })
    const second = AlertDialog.info({ title: 'Top' })
    let firstSettled = false
    void first.result().then(() => {
      firstSettled = true
    })
    await waitFor(() => {
      expect(dialogs().some((element) => element.textContent?.includes('Top'))).toBe(true)
    })

    const top = dialogs().find((element) => element.textContent?.includes('Top'))
    if (!top) {
      throw new Error('expected the top alert dialog')
    }
    top.focus()
    fireEvent.keyDown(top, { key: 'Escape' })
    await expect(second.result()).resolves.toBe('dismiss')
    expect(firstSettled).toBe(false)
    await finishExitMotion(top)
    await waitFor(() => {
      expect(dialogs()).toHaveLength(1)
    })
    expect(document.body.querySelector('[data-slot="dialog-title"]')?.textContent).toBe('Bottom')
  })

  it('applies live host defaults and lets the call override them', async () => {
    const [maxWidth, setMaxWidth] = createSignal(420)
    render(() => <AlertDialog maxWidth={maxWidth()} closable />)
    void AlertDialog.confirm({ title: 'Defaults' })
    await waitForTitle('Defaults')
    expect(dialog().style.maxWidth).toBe('420px')
    expect(document.body.querySelector('[data-slot="dialog-content-close"]')).not.toBeNull()

    flush(() => setMaxWidth(240))
    await waitFor(() => {
      expect(dialog().style.maxWidth).toBe('240px')
    })

    AlertDialog.close()
    await waitForDialogCount(0)
    void AlertDialog.info({
      title: 'Override',
      closable: false,
      action: { label: 'Done' },
    })
    await waitFor(() => {
      expect(button('Done')).toBeInstanceOf(HTMLButtonElement)
    })
    expect(document.body.querySelector('[data-slot="dialog-content-close"]')).toBeNull()
    expect(
      Array.from(document.body.querySelectorAll('button')).some(
        (item) => item.textContent === 'Cancel',
      ),
    ).toBe(false)
  })

  it('renders custom action labels with centered and subtle layouts', async () => {
    flush(() => setup())
    void AlertDialog.confirm({
      title: 'Allow accessory to connect?',
      description: 'Connect this device?',
      align: 'center',
      variant: 'subtle',
      action: { label: 'Allow' },
      cancel: { label: "Don't allow" },
    })
    await waitForTitle('Allow accessory to connect?')

    expect(button("Don't allow")).toBeInstanceOf(HTMLButtonElement)
    expect(button('Allow')).toBeInstanceOf(HTMLButtonElement)
    expect(document.body.querySelector('[data-slot="dialog-description"]')?.textContent).toBe(
      'Connect this device?',
    )
  })

  it('focuses the first action and restores focus to the opener', async () => {
    const screen = render(() => (
      <>
        <button
          type="button"
          data-testid="open"
          onClick={() => {
            void AlertDialog.confirm({ title: 'Focus' })
          }}
        >
          Open
        </button>
        <AlertDialog />
      </>
    ))
    const opener = screen.getByTestId('open')
    opener.focus()
    fireEvent.click(opener)
    await waitFor(() => {
      expect(document.activeElement).toBe(button('Cancel'))
    })
    fireEvent.click(button('Cancel'))
    await waitForDialogCount(0)
    await waitFor(() => {
      expect(document.activeElement).toBe(opener)
    })
  })

  it('reports a synchronous throw and keeps the dialog open', async () => {
    flush(() => setup())
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const result = AlertDialog.confirm({
      title: 'Throws',
      action: {
        onClick: () => {
          throw new Error('sync')
        },
      },
    })
    await waitForTitle('Throws')
    fireEvent.click(button('OK'))
    await Promise.resolve()
    expect(error).toHaveBeenCalled()
    expect(dialogs()).toHaveLength(1)
    expect(button('OK').hasAttribute('data-loading')).toBe(false)
    result.close()
    error.mockRestore()
  })

  it('reports a rejected action and keeps the dialog open', async () => {
    flush(() => setup())
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    AlertDialog.confirm({
      title: 'Rejects',
      action: { onClick: () => Promise.reject(new Error('async')) },
    })
    await waitForTitle('Rejects')
    fireEvent.click(button('OK'))
    await waitFor(() => {
      expect(error).toHaveBeenCalled()
    })
    expect(dialogs()).toHaveLength(1)
    error.mockRestore()
  })

  it('disables the other action and Escape while a handler is pending', async () => {
    flush(() => setup())
    let resolveAction: () => void = () => undefined
    AlertDialog.confirm({
      title: 'Busy',
      action: {
        onClick: () =>
          new Promise<void>((resolve) => {
            resolveAction = resolve
          }),
      },
    })
    await waitForTitle('Busy')
    fireEvent.click(button('OK'))
    await waitFor(() => {
      expect(button('Cancel').disabled).toBe(true)
    })
    dialog().focus()
    fireEvent.keyDown(dialog(), { key: 'Escape' })
    await Promise.resolve()
    expect(dialogs()).toHaveLength(1)
    resolveAction()
    await waitForDialogCount(0)
  })

  it('close settles api while an action is pending', async () => {
    flush(() => setup())
    let resolveAction: () => void = () => undefined
    const result = AlertDialog.confirm({
      title: 'Busy close',
      action: {
        onClick: () =>
          new Promise<void>((resolve) => {
            resolveAction = resolve
          }),
      },
    })
    await waitForTitle('Busy close')
    fireEvent.click(button('OK'))
    await waitFor(() => {
      expect(button('OK').hasAttribute('data-loading')).toBe(true)
    })
    result.close()
    await expect(result.result()).resolves.toBe('api')
    resolveAction()
    await waitForDialogCount(0)
  })

  it('ignores a second OK click while the first action is pending', async () => {
    flush(() => setup())
    const onAction = vi.fn<() => any>(
      () =>
        new Promise<void>(() => {
          // stays pending
        }),
    )
    AlertDialog.confirm({ title: 'Once', action: { onClick: onAction } })
    await waitForTitle('Once')
    fireEvent.click(button('OK'))
    fireEvent.click(button('OK'))
    await waitFor(() => {
      expect(onAction).toHaveBeenCalledTimes(1)
    })
  })

  it('update after close does not reopen the dialog', async () => {
    flush(() => setup())
    const result = AlertDialog.info({ title: 'Gone' })
    await waitForTitle('Gone')
    result.close()
    result.update({ title: 'Back' })
    await waitForDialogCount(0)
    expect(document.body.textContent).not.toContain('Back')
    await expect(result.result()).resolves.toBe('api')
  })

  it('targets a host by id and sends calls without host to the host without an id', async () => {
    render(() => (
      <>
        <AlertDialog />
        <AlertDialog id="first" />
      </>
    ))
    const targeted = AlertDialog.info({ hostId: 'first', title: 'First host' })
    const latest = AlertDialog.info({ title: 'Second host' })
    await waitFor(() => {
      expect(document.body.textContent).toContain('First host')
      expect(document.body.textContent).toContain('Second host')
    })
    AlertDialog.close(targeted.id)
    await waitForDialogCount(1)
    expect(document.body.textContent).toContain('Second host')
    latest.close()
    await waitForDialogCount(0)
  })

  it('throws when only hosts with an id are mounted and the call omits host', () => {
    render(() => <AlertDialog id="only" />)
    expect(() => AlertDialog.show({ title: 'Nowhere' })).toThrow(
      'Mount <AlertDialog> before calling AlertDialog.',
    )
  })

  it('settles open dialogs as api when the host unmounts', async () => {
    const [mounted, setMounted] = createSignal(true)
    render(() => (
      <Show when={mounted()}>
        <AlertDialog />
      </Show>
    ))
    const result = AlertDialog.confirm({ title: 'Unmount' })
    await waitForTitle('Unmount')
    flush(() => setMounted(false))
    await expect(result.result()).resolves.toBe('api')
    expect(dialogs()).toHaveLength(0)
  })

  it('warns in development when title and ariaLabel are both absent', async () => {
    flush(() => setup())
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    AlertDialog.info({ title: undefined })
    await waitFor(() => {
      expect(warn).toHaveBeenCalledWith(
        '[moraine] AlertDialog has no accessible name. Pass title or ariaLabel.',
      )
    })
    warn.mockRestore()
  })

  it('does not warn about a missing name for a custom render labelled by titleId', async () => {
    flush(() => setup())
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const custom = AlertDialog.custom((props) => <h2 id={props.titleId}>Labelled by id</h2>)
    await waitFor(() => {
      expect(document.body.querySelector('h2')?.textContent).toBe('Labelled by id')
    })
    await Promise.resolve()
    expect(warn).not.toHaveBeenCalledWith(
      '[moraine] AlertDialog has no accessible name. Pass title or ariaLabel.',
    )
    custom.close()
    warn.mockRestore()
  })

  it('keeps open dialogs when the host id changes and abandons them on unmount', async () => {
    const [id, setId] = createSignal('first-id')
    const [mounted, setMounted] = createSignal(true)
    render(() => (
      <Show when={mounted()}>
        <AlertDialog id={id()} />
      </Show>
    ))
    const handle = AlertDialog.confirm({ title: 'Renamed host', hostId: 'first-id' })
    await waitForTitle('Renamed host')
    const settled = vi.fn<() => void>()
    void handle.result().then(settled)

    flush(() => setId('second-id'))
    await Promise.resolve()
    expect(settled).not.toHaveBeenCalled()
    expect(dialogs()).toHaveLength(1)

    flush(() => setMounted(false))
    await expect(handle.result()).resolves.toBe('api')
  })

  it('registers a renamed host without untracked reads', async () => {
    const diagnostics = collectSolidDiagnostics()
    try {
      const [id, setId] = createSignal('diag-a')
      render(() => <AlertDialog id={id()} />)
      flush(() => setId('diag-b'))
      await Promise.resolve()
      expect(diagnostics.codes()).not.toContain('STRICT_READ_UNTRACKED')
    } finally {
      diagnostics.restore()
    }
  })

  it('warns in development when a duplicate host id is mounted', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    render(() => (
      <>
        <AlertDialog id="same" />
        <AlertDialog id="same" />
      </>
    ))
    expect(warn).toHaveBeenCalledWith(
      '[moraine] Duplicate <AlertDialog id="same">. The last mounted host takes precedence.',
    )
    warn.mockRestore()
  })

  it('preserves reactivity and lifecycle when opened inside a disposed effect owner', async () => {
    flush(() => setup())
    let opened: AlertDialogT.Handle | undefined
    createRoot((dispose) => {
      dispose()
      opened = AlertDialog.confirm({ title: 'Disposed owner' })
    })
    await waitForTitle('Disposed owner')
    opened?.update({ title: 'Still reactive' })
    await waitForTitle('Still reactive')
    fireEvent.click(button('OK'))
    await expect(opened?.result()).resolves.toBe('action')
  })

  it('custom render receives options and shares action semantics, and dialogRender is the fallback', async () => {
    const dialogRender = vi.fn<(props: AlertDialogT.DialogRenderProps) => any>((props) => (
      <p data-testid="host-render">{props.options.title}</p>
    ))
    render(() => <AlertDialog dialogRender={dialogRender} />)

    const custom = AlertDialog.custom(
      (props) => (
        <>
          <h2 id={props.titleId}>{props.options.title}</h2>
          <Button
            onClick={() => {
              props.update({ title: 'Renamed' })
            }}
          >
            Rename
          </Button>
          <Button onClick={(event) => void props.action(event)}>Delete</Button>
        </>
      ),
      {
        title: 'Delete repository?',
        action: {
          onClick: () => undefined,
        },
      },
    )
    await waitFor(() => {
      expect(document.body.querySelector('h2')?.textContent).toBe('Delete repository?')
    })
    expect(dialogRender).not.toHaveBeenCalled()
    expect(dialog().getAttribute('aria-labelledby')).toBe(document.body.querySelector('h2')?.id)

    fireEvent.click(button('Rename'))
    await waitFor(() => {
      expect(document.body.querySelector('h2')?.textContent).toBe('Renamed')
    })
    fireEvent.click(button('Delete'))
    await expect(custom.result()).resolves.toBe('action')
    await waitForDialogCount(0)

    AlertDialog.show({ title: 'From host' })
    await waitFor(() => {
      expect(document.body.querySelector('[data-testid="host-render"]')?.textContent).toBe(
        'From host',
      )
    })
  })

  it('reopening an id during the exit keeps the new dialog and routes updates to it', async () => {
    flush(() => setup())
    const first = AlertDialog.show({ id: 'reuse', title: 'Old' })
    await waitForTitle('Old')
    first.close()
    const second = AlertDialog.show({ id: 'reuse', title: 'New' })
    expect(second).not.toBe(first)
    AlertDialog.update('reuse', { title: 'Updated' })
    await waitForDialogCount(1)
    expect(document.body.querySelector('[data-slot="dialog-title"]')?.textContent).toBe('Updated')
    let settled = false
    void second.result().then(() => {
      settled = true
    })
    await Promise.resolve()
    expect(settled).toBe(false)
    AlertDialog.close('reuse')
    await expect(second.result()).resolves.toBe('api')
    await waitForDialogCount(0)
  })

  it('reusing an open id with another method replaces the dialog', async () => {
    flush(() => setup())
    const shown = AlertDialog.show({ id: 'swap', title: 'Shown' })
    await waitForTitle('Shown')
    const same = AlertDialog.show({ id: 'swap', title: 'Same method' })
    expect(same).toBe(shown)
    const confirmed = AlertDialog.confirm({ id: 'swap', title: 'Confirm' })
    expect(confirmed).not.toBe(shown)
    await expect(shown.result()).resolves.toBe('api')
    await waitForDialogCount(1)
    expect(button('Cancel')).toBeTruthy()
    confirmed.close()
    await waitForDialogCount(0)
  })

  it('calls onClose with api when the host unmounts', async () => {
    const [mounted, setMounted] = createSignal(true)
    render(() => (
      <Show when={mounted()}>
        <AlertDialog />
      </Show>
    ))
    const onClose = vi.fn<(...args: Array<any>) => void>()
    const result = AlertDialog.show({ title: 'Gone', onClose })
    await waitForTitle('Gone')
    flush(() => setMounted(false))
    await expect(result.result()).resolves.toBe('api')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledWith('api')
  })

  it('closes every dialog on one host with close({ hostId })', async () => {
    render(() => (
      <>
        <AlertDialog id="a" />
        <AlertDialog id="b" />
      </>
    ))
    const a1 = AlertDialog.show({ hostId: 'a', title: 'A1' })
    const a2 = AlertDialog.show({ hostId: 'a', title: 'A2' })
    const b1 = AlertDialog.show({ hostId: 'b', title: 'B1' })
    await waitFor(() => {
      expect(dialogs()).toHaveLength(3)
    })
    AlertDialog.close({ hostId: 'a' })
    await expect(a1.result()).resolves.toBe('api')
    await expect(a2.result()).resolves.toBe('api')
    await waitForDialogCount(1)
    expect(document.body.textContent).toContain('B1')
    AlertDialog.close({ hostId: 'b', id: 'missing' })
    await waitForDialogCount(1)
    b1.close()
    await waitForDialogCount(0)
  })

  it('safely handles null target in close without throwing or closing dialogs', async () => {
    flush(() => setup())
    const alert = AlertDialog.show({ title: 'Keep open' })
    await waitForTitle('Keep open')
    expect(() => AlertDialog.close(null as unknown as undefined)).not.toThrow()
    expect(dialogs()).toHaveLength(1)
    alert.close()
    await waitForDialogCount(0)
  })

  it('gives the cancel and action buttons distinct slots', async () => {
    flush(() => setup())
    const result = AlertDialog.confirm({
      title: 'Slots',
      cancel: { class: 'cancel-extra' },
      action: { class: 'action-extra' },
    })
    await waitForTitle('Slots')
    const cancel = document.body.querySelector('[data-slot="alert-dialog-cancel"]')
    const action = document.body.querySelector('[data-slot="alert-dialog-action"]')
    expect(cancel?.textContent).toBe('Cancel')
    expect(cancel?.classList.contains('cancel-extra')).toBe(true)
    expect(cancel?.classList.contains('action-extra')).toBe(false)
    expect(action?.textContent).toBe('OK')
    expect(action?.classList.contains('action-extra')).toBe(true)
    expect(document.body.querySelectorAll('[data-slot="alert-dialog-action"]')).toHaveLength(1)
    result.close()
    await waitForDialogCount(0)
  })

  it('works inside Solid 2 actions and effect callbacks without flush errors', async () => {
    const [trigger, setTrigger] = createSignal(0)
    let effectHandle: AlertDialogT.Handle | undefined
    render(() => {
      createEffect(trigger, (value) => {
        if (value === 1) {
          effectHandle = AlertDialog.show({ title: 'From effect' })
        } else if (value === 2) {
          effectHandle?.update({ title: 'Updated from effect' })
          effectHandle?.close()
        }
      })
      return <AlertDialog />
    })

    const runAction = action(function* () {
      const handle = AlertDialog.confirm({ title: 'From action' })
      handle.update({ title: 'Updated from action' })
      yield Promise.resolve()
      handle.close()
    })

    await expect(runAction()).resolves.toBeUndefined()
    await waitForDialogCount(0)

    flush(() => setTrigger(1))
    await waitForTitle('From effect')
    flush(() => setTrigger(2))
    await waitForDialogCount(0)
  })
})
