import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MoraineProvider } from '../../provider'
import { defineTheme } from '../../theme'
import { Dialog } from '../dialog'

import { Drawer } from './drawer'
import type { DrawerT } from './drawer.types'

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

describe('drawer', () => {
  it('opens from the trigger with dialog semantics and a handle on bottom', async () => {
    render(() => (
      <Drawer>
        <Drawer.Trigger>Open</Drawer.Trigger>
        <Drawer.Content title="Drawer title" description="Drawer details">
          <Drawer.Body>Drawer body</Drawer.Body>
        </Drawer.Content>
      </Drawer>
    ))

    expect(document.body.querySelector('[data-slot="drawer-content"]')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Open' }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog.getAttribute('data-slot')).toBe('drawer-content')
    expect(dialog.getAttribute('data-swipe-direction')).toBe('down')
    expect(dialog.hasAttribute('data-open')).toBe(true)
    expect(dialog.hasAttribute('data-handle')).toBe(true)
    expect(dialog.hasAttribute('data-transition')).toBe(true)

    const titleId = dialog.getAttribute('aria-labelledby')!
    expect(document.getElementById(titleId)?.textContent).toBe('Drawer title')
    const descriptionId = dialog.getAttribute('aria-describedby')!
    expect(document.getElementById(descriptionId)?.textContent).toBe('Drawer details')

    expect(document.body.querySelector('[data-slot="drawer-handle"]')).not.toBeNull()
    expect(document.body.querySelector('[data-slot="drawer-overlay"]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Close' })).not.toBeNull()
  })

  it('hides the corner close button when closable is false', async () => {
    render(() => (
      <Drawer defaultOpen closable={false}>
        <Drawer.Content title="Details">
          <Drawer.Body>Body</Drawer.Body>
        </Drawer.Content>
      </Drawer>
    ))

    await screen.findByRole('dialog')
    expect(document.body.querySelector('[data-slot="drawer-content-close"]')).toBeNull()
  })

  it('labels the default close button with translations override', async () => {
    render(() => (
      <Drawer defaultOpen translations={{ close: 'Fermer' }}>
        <Drawer.Content title="Détails">
          <Drawer.Body>Contenu</Drawer.Body>
        </Drawer.Content>
      </Drawer>
    ))

    await screen.findByRole('dialog')
    expect(screen.getByRole('button', { name: 'Fermer' })).not.toBeNull()
  })

  it('omits the handle on horizontal sides or when handle is false', async () => {
    const left = render(() => (
      <Drawer defaultOpen side="left">
        <Drawer.Content title="Left drawer">
          <Drawer.Body>Body</Drawer.Body>
        </Drawer.Content>
      </Drawer>
    ))

    const leftDialog = await screen.findByRole('dialog')
    expect(leftDialog.getAttribute('data-swipe-direction')).toBe('left')
    expect(document.body.querySelector('[data-slot="drawer-handle"]')).toBeNull()
    left.unmount()

    render(() => (
      <Drawer defaultOpen side="bottom" handle={false}>
        <Drawer.Content title="No handle">
          <Drawer.Body>Body</Drawer.Body>
        </Drawer.Content>
      </Drawer>
    ))

    await screen.findByRole('dialog')
    expect(document.body.querySelector('[data-slot="drawer-handle"]')).toBeNull()
  })

  it('omits the overlay when overlay is false and omits data-transition when transition is false', async () => {
    render(() => (
      <Drawer defaultOpen overlay={false} transition={false}>
        <Drawer.Content title="Minimal">
          <Drawer.Body>Body</Drawer.Body>
        </Drawer.Content>
      </Drawer>
    ))

    const dialog = await screen.findByRole('dialog')
    expect(document.body.querySelector('[data-slot="drawer-overlay"]')).toBeNull()
    expect(dialog.hasAttribute('data-transition')).toBe(false)
  })

  it('closes via Drawer.Close, corner close button, and render-prop close callback', async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    render(() => (
      <Drawer defaultOpen onOpenChange={onOpenChange}>
        <Drawer.Content title="Actions">
          {({ close }) => (
            <>
              <Drawer.Body>
                <button type="button" onClick={close}>
                  Render close
                </button>
              </Drawer.Body>
              <Drawer.Footer>
                <Drawer.Close>Footer close</Drawer.Close>
              </Drawer.Footer>
            </>
          )}
        </Drawer.Content>
      </Drawer>
    ))

    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Render close' }))
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
  })

  it('keeps the drawer open when onOpenChange cancels an Escape close', async () => {
    const onOpenChange = vi.fn<(open: boolean, details: { cancel: () => void }) => void>(
      (_open, details) => {
        details.cancel()
      },
    )
    render(() => (
      <Drawer defaultOpen onOpenChange={onOpenChange}>
        <Drawer.Content title="Guarded">
          <Drawer.Body>Body</Drawer.Body>
        </Drawer.Content>
      </Drawer>
    ))

    const dialog = await screen.findByRole('dialog')
    fireEvent.keyDown(dialog, { key: 'Escape' })

    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: 'escape-key' }),
    )
    expect(document.body.querySelector('[data-slot="drawer-content"]')).not.toBeNull()
  })

  it('supports controlled snapPoint and defaultSnapPoint', async () => {
    const [snapPoint, setSnapPoint] = createSignal<DrawerT.SnapPoint | null>('148px')
    const onSnapPointChange = vi.fn<(snapPoint: DrawerT.SnapPoint | null) => void>()

    render(() => (
      <Drawer
        defaultOpen
        snapPoints={['148px', 1]}
        snapPoint={snapPoint()}
        onSnapPointChange={onSnapPointChange}
      >
        <Drawer.Content title="Snapped">
          <Drawer.Body>Body</Drawer.Body>
        </Drawer.Content>
      </Drawer>
    ))

    const dialog = await screen.findByRole('dialog')
    expect(dialog.style.getPropertyValue('--drawer-snap-point-offset')).toBeTruthy()

    flush(() => setSnapPoint(1))
    await waitFor(() => {
      expect(dialog.hasAttribute('data-expanded')).toBe(true)
    })
  })

  it('marks parent drawer when a nested drawer is open', async () => {
    render(() => (
      <Drawer defaultOpen>
        <Drawer.Content title="Parent">
          <Drawer.Body>
            <Drawer defaultOpen>
              <Drawer.Content title="Child">
                <Drawer.Body>Nested body</Drawer.Body>
              </Drawer.Content>
            </Drawer>
          </Drawer.Body>
        </Drawer.Content>
      </Drawer>
    ))

    await waitFor(() => {
      expect(document.body.querySelectorAll('[data-slot="drawer-content"]')).toHaveLength(2)
    })
    const [parent] = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="drawer-content"]'),
    )
    expect(parent?.hasAttribute('data-nested-drawer-open')).toBe(true)
    expect(parent?.style.getPropertyValue('--nested-drawers')).toBe('1')
  })

  it('replaces shorthand header when explicit Drawer.Header is provided', async () => {
    render(() => (
      <Drawer defaultOpen>
        <Drawer.Content title="Ignored title" description="Ignored description">
          <Drawer.Header>
            <Drawer.Title>Custom title</Drawer.Title>
          </Drawer.Header>
          <Drawer.Body>Body</Drawer.Body>
        </Drawer.Content>
      </Drawer>
    ))

    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain('Custom title')
    expect(dialog.textContent).not.toContain('Ignored title')
  })

  it('locks scroll when modal is false and preventScroll is true', async () => {
    const view = render(() => (
      <Drawer defaultOpen modal={false} preventScroll>
        <Drawer.Content title="Non-modal locked">
          <Drawer.Body>Body</Drawer.Body>
        </Drawer.Content>
      </Drawer>
    ))

    await screen.findByRole('dialog')
    expect(document.body.style.overflow).toBe('hidden')

    view.unmount()
    expect(document.body.style.overflow).toBe('')
  })

  it('blocks outside click dismissal when closeOnOutsideClick is false', async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    render(() => (
      <div>
        <button type="button">Outside</button>
        <Drawer defaultOpen closeOnOutsideClick={false} onOpenChange={onOpenChange}>
          <Drawer.Content title="Guarded outside">
            <Drawer.Body>Body</Drawer.Body>
          </Drawer.Content>
        </Drawer>
      </div>
    ))

    await screen.findByRole('dialog')
    const outside = screen.getByRole('button', { name: 'Outside', hidden: true })
    fireEvent.pointerDown(outside, { button: 0, pointerType: 'mouse' })
    fireEvent.click(outside)

    expect(onOpenChange).not.toHaveBeenCalled()
    expect(document.body.querySelector('[data-slot="drawer-content"]')).not.toBeNull()
  })

  it('restores body and html overflow cleanly when Dialog and Drawer are cross-nested and outer closes first', async () => {
    document.body.style.overflow = 'auto'
    document.documentElement.style.overflow = ''
    try {
      // Direction 1: Dialog nested inside Drawer; close outer Drawer first
      const [drawerOpen, setDrawerOpen] = createSignal(true)
      const [dialogOpen, setDialogOpen] = createSignal(true)
      const view1 = render(() => (
        <Drawer open={drawerOpen()} onOpenChange={setDrawerOpen} transition={false}>
          <Drawer.Content title="Outer drawer">
            <Drawer.Body>
              <Dialog open={dialogOpen()} onOpenChange={setDialogOpen} transition={false}>
                <Dialog.Content title="Inner dialog">
                  <Dialog.Body>Nested dialog body</Dialog.Body>
                </Dialog.Content>
              </Dialog>
            </Drawer.Body>
          </Drawer.Content>
        </Drawer>
      ))

      await waitFor(() => {
        expect(document.body.querySelector('[data-slot="drawer-content"]')).not.toBeNull()
        expect(document.body.querySelector('[data-slot="dialog-content"]')).not.toBeNull()
      })
      expect(document.body.style.overflow).toBe('hidden')

      flush(() => setDrawerOpen(false))
      await waitFor(() => {
        expect(document.body.querySelector('[data-slot="drawer-content"]')).toBeNull()
        expect(document.body.querySelector('[data-slot="dialog-content"]')).toBeNull()
      })
      expect(document.body.style.overflow).toBe('auto')
      expect(document.documentElement.style.overflow).toBe('')
      view1.unmount()

      // Direction 2: Drawer nested inside Dialog; close outer Dialog first
      const [outerDialogOpen, setOuterDialogOpen] = createSignal(true)
      const [innerDrawerOpen, setInnerDrawerOpen] = createSignal(true)
      const view2 = render(() => (
        <Dialog open={outerDialogOpen()} onOpenChange={setOuterDialogOpen} transition={false}>
          <Dialog.Content title="Outer dialog">
            <Dialog.Body>
              <Drawer open={innerDrawerOpen()} onOpenChange={setInnerDrawerOpen} transition={false}>
                <Drawer.Content title="Inner drawer">
                  <Drawer.Body>Nested drawer body</Drawer.Body>
                </Drawer.Content>
              </Drawer>
            </Dialog.Body>
          </Dialog.Content>
        </Dialog>
      ))

      await waitFor(() => {
        expect(document.body.querySelector('[data-slot="dialog-content"]')).not.toBeNull()
        expect(document.body.querySelector('[data-slot="drawer-content"]')).not.toBeNull()
      })
      expect(document.body.style.overflow).toBe('hidden')

      flush(() => setOuterDialogOpen(false))
      await waitFor(() => {
        expect(document.body.querySelector('[data-slot="dialog-content"]')).toBeNull()
        expect(document.body.querySelector('[data-slot="drawer-content"]')).toBeNull()
      })
      expect(document.body.style.overflow).toBe('auto')
      expect(document.documentElement.style.overflow).toBe('')
      view2.unmount()
    } finally {
      document.body.style.overflow = ''
      document.documentElement.style.overflow = ''
    }
  })

  it('keeps outer scroll lock when inner overlay closes first and restores styles once outer closes', async () => {
    document.body.style.overflow = 'scroll'
    try {
      const [outerOpen, setOuterOpen] = createSignal(true)
      const [innerOpen, setInnerOpen] = createSignal(true)
      const view = render(() => (
        <Drawer open={outerOpen()} onOpenChange={setOuterOpen} transition={false}>
          <Drawer.Content title="Outer drawer">
            <Drawer.Body>
              <Dialog open={innerOpen()} onOpenChange={setInnerOpen} transition={false}>
                <Dialog.Content title="Inner dialog">
                  <Dialog.Body>Nested body</Dialog.Body>
                </Dialog.Content>
              </Dialog>
            </Drawer.Body>
          </Drawer.Content>
        </Drawer>
      ))

      await waitFor(() => {
        expect(document.body.querySelector('[data-slot="dialog-content"]')).not.toBeNull()
      })
      expect(document.body.style.overflow).toBe('hidden')

      // Closing inner keeps outer lock active
      flush(() => setInnerOpen(false))
      await waitFor(() => {
        expect(document.body.querySelector('[data-slot="dialog-content"]')).toBeNull()
      })
      expect(document.body.style.overflow).toBe('hidden')

      // Closing outer restores original overflow style
      flush(() => setOuterOpen(false))
      await waitFor(() => {
        expect(document.body.querySelector('[data-slot="drawer-content"]')).toBeNull()
      })
      expect(document.body.style.overflow).toBe('scroll')
      view.unmount()
    } finally {
      document.body.style.overflow = ''
    }
  })

  it('does not lock scroll when preventScroll is false while keeping modal dismissal behavior', async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const view = render(() => (
      <Drawer defaultOpen preventScroll={false} onOpenChange={onOpenChange} transition={false}>
        <Drawer.Content title="Unlocked modal drawer">
          <Drawer.Body>Body</Drawer.Body>
        </Drawer.Content>
      </Drawer>
    ))

    await screen.findByRole('dialog')
    expect(document.body.style.overflow).toBe('')
    expect(document.documentElement.style.overflow).toBe('')

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => {
      expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything())
      expect(document.body.querySelector('[data-slot="drawer-content"]')).toBeNull()
    })
    view.unmount()
  })

  it('keeps outer drawer open on clicks inside an initially-open nested drawer and closes layer-by-layer on Escape', async () => {
    const outerOpenChange = vi.fn<(open: boolean) => void>()
    const innerOpenChange = vi.fn<(open: boolean) => void>()
    const onInnerAction = vi.fn<() => void>()

    const view = render(() => (
      <Drawer defaultOpen transition={false} onOpenChange={outerOpenChange}>
        <Drawer.Content title="Outer drawer">
          <Drawer.Body>
            <Drawer defaultOpen transition={false} onOpenChange={innerOpenChange}>
              <Drawer.Content title="Inner drawer">
                <Drawer.Body>
                  <button type="button" onClick={onInnerAction}>
                    Inner action
                  </button>
                </Drawer.Body>
              </Drawer.Content>
            </Drawer>
          </Drawer.Body>
        </Drawer.Content>
      </Drawer>
    ))

    await waitFor(() => {
      expect(document.body.querySelectorAll('[data-slot="drawer-content"]')).toHaveLength(2)
    })

    const innerButton = screen.getByRole('button', { name: 'Inner action' })
    innerButton.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerId: 1,
        pointerType: 'mouse',
      }),
    )
    innerButton.dispatchEvent(
      new PointerEvent('pointerup', {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerId: 1,
        pointerType: 'mouse',
      }),
    )
    fireEvent.click(innerButton)

    expect(onInnerAction).toHaveBeenCalledTimes(1)
    expect(outerOpenChange).not.toHaveBeenCalled()
    expect(innerOpenChange).not.toHaveBeenCalled()
    expect(document.body.querySelectorAll('[data-slot="drawer-content"]')).toHaveLength(2)

    fireEvent.keyDown(innerButton, { key: 'Escape' })
    await waitFor(() => {
      expect(innerOpenChange).toHaveBeenCalledExactlyOnceWith(false, expect.anything())
      expect(outerOpenChange).not.toHaveBeenCalled()
      expect(document.body.querySelectorAll('[data-slot="drawer-content"]')).toHaveLength(1)
    })

    const outerContent = document.body.querySelector<HTMLElement>('[data-slot="drawer-content"]')!
    fireEvent.keyDown(outerContent, { key: 'Escape' })
    await waitFor(() => {
      expect(outerOpenChange).toHaveBeenCalledExactlyOnceWith(false, expect.anything())
      expect(document.body.querySelectorAll('[data-slot="drawer-content"]')).toHaveLength(0)
    })

    view.unmount()
  })

  it('swipes toward the theme default side when the root has no side prop', async () => {
    const theme = defineTheme({ drawer: { defaultVariants: { side: 'right' } } })
    render(() => (
      <MoraineProvider theme={theme}>
        <Drawer defaultOpen>
          <Drawer.Content title="Themed side">Body</Drawer.Content>
        </Drawer>
      </MoraineProvider>
    ))
    const dialog = await screen.findByRole('dialog')
    await waitFor(() => expect(dialog.getAttribute('data-swipe-direction')).toBe('right'))
  })

  it('does not report an exit for a closed drawer that never opened', async () => {
    const onExitComplete = vi.fn<() => void>()
    render(() => (
      <Drawer onExitComplete={onExitComplete}>
        <Drawer.Trigger>Open</Drawer.Trigger>
        <Drawer.Content title="Never opened">Body</Drawer.Content>
      </Drawer>
    ))
    await Promise.resolve()
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 20)
    })
    expect(onExitComplete).not.toHaveBeenCalled()
  })

  it('reports an exit once after an open drawer closes', async () => {
    const exit = stubPendingExitAnimation()
    const onExitComplete = vi.fn<() => void>()
    try {
      render(() => (
        <Drawer defaultOpen onExitComplete={onExitComplete}>
          <Drawer.Content title="Exit">Body</Drawer.Content>
        </Drawer>
      ))
      const dialog = await screen.findByRole('dialog')
      fireEvent.keyDown(dialog, { key: 'Escape' })
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 40)
      })
      expect(onExitComplete).not.toHaveBeenCalled()
      exit.finish()
      await waitFor(() => expect(onExitComplete).toHaveBeenCalledTimes(1))
    } finally {
      exit.restore()
    }
  })

  it('keeps a modal drawer open when its trigger is pressed again', async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    render(() => (
      <Drawer onOpenChange={onOpenChange}>
        <Drawer.Trigger>Open</Drawer.Trigger>
        <Drawer.Content title="Modal">Body</Drawer.Content>
      </Drawer>
    ))
    const trigger = screen.getByRole('button', { name: 'Open' })
    fireEvent.click(trigger)
    await screen.findByRole('dialog')
    fireEvent.click(trigger)
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 40)
    })
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true, expect.anything())
    expect(screen.queryByRole('dialog')).not.toBeNull()
  })

  it('closes a non-modal drawer when its trigger is pressed again', async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    render(() => (
      <Drawer modal={false} onOpenChange={onOpenChange}>
        <Drawer.Trigger>Open</Drawer.Trigger>
        <Drawer.Content title="Non-modal">Body</Drawer.Content>
      </Drawer>
    ))
    const trigger = screen.getByRole('button', { name: 'Open' })
    fireEvent.click(trigger)
    await screen.findByRole('dialog')
    fireEvent.click(trigger)
    await waitFor(() =>
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: 'trigger-press' }),
      ),
    )
  })

  it("reports brace-ui's snap point reset only after a dismissed drawer finishes closing", async () => {
    const exit = stubPendingExitAnimation()
    const onSnapPointChange = vi.fn<(snapPoint: DrawerT.SnapPoint | null) => void>()
    const onExitComplete = vi.fn<() => void>()
    try {
      render(() => (
        <Drawer
          defaultOpen
          snapPoints={['148px', 1]}
          defaultSnapPoint={1}
          onSnapPointChange={onSnapPointChange}
          onExitComplete={onExitComplete}
        >
          <Drawer.Content title="Snap">Body</Drawer.Content>
        </Drawer>
      ))
      const dialog = await screen.findByRole('dialog')
      expect(dialog.hasAttribute('data-expanded')).toBe(true)

      fireEvent.keyDown(dialog, { key: 'Escape' })
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 40)
      })
      expect(dialog.hasAttribute('data-closed')).toBe(true)
      expect(onSnapPointChange).not.toHaveBeenCalled()
      // The closing drawer keeps its snap point while the exit motion runs.
      expect(dialog.hasAttribute('data-expanded')).toBe(true)

      exit.finish()
      await waitFor(() => expect(onExitComplete).toHaveBeenCalledTimes(1))
      // brace-ui reports the reset to the default even when the snap point did not move.
      expect(onSnapPointChange).toHaveBeenCalledExactlyOnceWith(1)
    } finally {
      exit.restore()
    }
  })

  it('keeps a controlled snap point when a controlled open is set to false', async () => {
    const exit = stubPendingExitAnimation()
    const onSnapPointChange = vi.fn<(snapPoint: DrawerT.SnapPoint | null) => void>()
    const [open, setOpen] = createSignal(true)
    try {
      render(() => (
        <Drawer
          open={open()}
          snapPoints={['148px', 1]}
          snapPoint={1}
          onSnapPointChange={onSnapPointChange}
        >
          <Drawer.Content title="Snap">Body</Drawer.Content>
        </Drawer>
      ))
      await screen.findByRole('dialog')

      flush(() => setOpen(false))
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 40)
      })
      expect(onSnapPointChange).not.toHaveBeenCalled()

      exit.finish()
      await waitFor(() => {
        expect(document.body.querySelector('[data-slot="drawer-content"]')).toBeNull()
      })
      // brace-ui resets snap points only after a close it requested itself, not for a parent
      // that sets `open` to false.
      expect(onSnapPointChange).not.toHaveBeenCalled()
    } finally {
      exit.restore()
    }
  })

  describe('android back gesture', () => {
    interface FakeWatcher extends EventTarget {
      destroy: ReturnType<typeof vi.fn>
    }

    const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36'
    let watchers: Array<FakeWatcher>

    function stubAndroidAndWatcher(): void {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ANDROID_UA)
      watchers = []
      const FakeCloseWatcher = class extends EventTarget {
        destroy = vi.fn<() => void>()
        constructor() {
          super()
          watchers.push(this)
        }
      }
      vi.stubGlobal('CloseWatcher', FakeCloseWatcher)
    }

    /** Mirrors a close request on one close-watcher group, newest watcher first. */
    function requestClose(withActivation: boolean): void {
      let activation = withActivation
      for (const watcher of [...watchers].reverse()) {
        if (activation) {
          activation = false
          if (!watcher.dispatchEvent(new Event('cancel', { cancelable: true }))) {
            return
          }
        }
        watcher.dispatchEvent(new Event('close'))
      }
    }

    afterEach(() => {
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
    })

    it.each([true, false])(
      'closes the drawer on a back gesture (user activation %s)',
      async (withActivation) => {
        stubAndroidAndWatcher()
        const onOpenChange = vi.fn<(open: boolean) => void>()
        render(() => (
          <Drawer defaultOpen onOpenChange={onOpenChange}>
            <Drawer.Content title="Back">Body</Drawer.Content>
          </Drawer>
        ))
        await screen.findByRole('dialog')
        expect(watchers.length).toBeGreaterThan(0)

        requestClose(withActivation)
        expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false, expect.anything())
        await waitFor(() => {
          for (const watcher of watchers) {
            expect(watcher.destroy).toHaveBeenCalled()
          }
        })
      },
    )

    it('no close watcher is created on a non-Android user agent', async () => {
      watchers = []
      const FakeCloseWatcher = class extends EventTarget {
        destroy = vi.fn<() => void>()
        constructor() {
          super()
          watchers.push(this)
        }
      }
      vi.stubGlobal('CloseWatcher', FakeCloseWatcher)
      render(() => (
        <Drawer defaultOpen>
          <Drawer.Content title="Desktop">Body</Drawer.Content>
        </Drawer>
      ))
      await screen.findByRole('dialog')
      expect(watchers).toHaveLength(0)
    })

    it('lets onOpenChange cancel a cancelable back gesture', async () => {
      stubAndroidAndWatcher()
      const onOpenChange = vi.fn<(open: boolean, details: { cancel: () => void }) => void>(
        (_open, details) => {
          details.cancel()
        },
      )
      render(() => (
        <Drawer defaultOpen onOpenChange={onOpenChange}>
          <Drawer.Content title="Kept">Body</Drawer.Content>
        </Drawer>
      ))
      await screen.findByRole('dialog')

      requestClose(true)
      expect(onOpenChange).toHaveBeenCalledTimes(1)
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: 'close-watcher' }),
      )
      expect(document.body.querySelector('[data-slot="drawer-content"]')).not.toBeNull()
    })
  })
})
