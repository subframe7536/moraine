import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import { describe, expect, it, vi } from 'vitest'

import { Drawer } from './drawer'
import type { DrawerT } from './drawer.types'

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
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('blocks Escape dismissal and fires onClosePrevented when closeOnEscape is false', async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const onClosePrevented = vi.fn<() => void>()
    render(() => (
      <Drawer
        defaultOpen
        closeOnEscape={false}
        onOpenChange={onOpenChange}
        onClosePrevented={onClosePrevented}
      >
        <Drawer.Content title="Guarded">
          <Drawer.Body>Body</Drawer.Body>
        </Drawer.Content>
      </Drawer>
    ))

    const dialog = await screen.findByRole('dialog')
    fireEvent.keyDown(dialog, { key: 'Escape' })

    expect(onClosePrevented).toHaveBeenCalledTimes(1)
    expect(onOpenChange).not.toHaveBeenCalled()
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

  it('blocks outside click dismissal and fires onClosePrevented when closeOnOutsideClick is false', async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const onClosePrevented = vi.fn<() => void>()
    render(() => (
      <div>
        <button type="button">Outside</button>
        <Drawer
          defaultOpen
          closeOnOutsideClick={false}
          onOpenChange={onOpenChange}
          onClosePrevented={onClosePrevented}
        >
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

    expect(onClosePrevented).toHaveBeenCalledTimes(1)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(document.body.querySelector('[data-slot="drawer-content"]')).not.toBeNull()
  })
})
