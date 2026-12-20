import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { createSignal } from 'solid-js'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Dialog } from '../../dialog'
import { Drawer } from '../../drawer'

function createSameOriginIframe(initialOverflow = 'auto') {
  const iframe = document.createElement('iframe')
  document.body.append(iframe)
  const iframeDoc = iframe.contentDocument!
  iframeDoc.open()
  iframeDoc.write(
    `<!doctype html><html><body style="overflow: ${initialOverflow};"><div id="iframe-root"></div></body></html>`,
  )
  iframeDoc.close()
  const iframeRoot = iframeDoc.getElementById('iframe-root')!
  return { iframe, iframeDoc, iframeRoot }
}

describe('overlay owner-mount and iframe scroll lock', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    document.body.style.overflow = ''
    document.documentElement.style.overflow = ''
  })

  for (const mode of [
    'both-omitted',
    'outer-explicit',
    'inner-explicit',
    'both-explicit',
    'parent-trigger-explicit',
  ] as const) {
    it(`mounts nested defaultOpen Dialog -> Drawer into iframe and keeps topmost focus/scroll-lock (${mode})`, async () => {
      const { iframe, iframeDoc, iframeRoot } = createSameOriginIframe('auto')
      const parentHost = document.createElement('div')
      document.body.append(parentHost)

      let parentEverLocked = false
      const observer = new MutationObserver(() => {
        if (
          document.body.style.overflow === 'hidden' ||
          document.documentElement.style.overflow === 'hidden'
        ) {
          parentEverLocked = true
        }
      })
      observer.observe(document.body, { attributes: true, attributeFilter: ['style'] })
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] })

      const onInnerAction = vi.fn<() => void>()
      const outerMount =
        mode === 'outer-explicit' || mode === 'both-explicit' || mode === 'parent-trigger-explicit'
          ? iframeDoc.body
          : undefined
      const innerMount =
        mode === 'inner-explicit' || mode === 'both-explicit' || mode === 'parent-trigger-explicit'
          ? iframeDoc.body
          : undefined
      const container = mode === 'parent-trigger-explicit' ? parentHost : iframeRoot

      const view = render(
        () => (
          <Dialog defaultOpen transition={false} mount={outerMount}>
            <Dialog.Trigger id="outer-trigger">Open Dialog</Dialog.Trigger>
            <Dialog.Content title="Outer Dialog">
              <Dialog.Body>
                <button type="button" id="outer-body-btn">
                  Outer action
                </button>
                <Drawer defaultOpen transition={false} mount={innerMount}>
                  <Drawer.Trigger id="inner-trigger">Open Drawer</Drawer.Trigger>
                  <Drawer.Content title="Inner Drawer">
                    <Drawer.Body>
                      <button type="button" id="inner-action-btn" onClick={onInnerAction}>
                        Inner action
                      </button>
                    </Drawer.Body>
                  </Drawer.Content>
                </Drawer>
              </Dialog.Body>
            </Dialog.Content>
          </Dialog>
        ),
        { container },
      )

      await waitFor(() => {
        expect(document.body.querySelectorAll('[data-slot="dialog-content"]')).toHaveLength(0)
        expect(document.body.querySelectorAll('[data-slot="drawer-content"]')).toHaveLength(0)
        expect(iframeDoc.body.querySelectorAll('[data-slot="dialog-content"]')).toHaveLength(1)
        expect(iframeDoc.body.querySelectorAll('[data-slot="drawer-content"]')).toHaveLength(1)
        expect(iframeDoc.body.style.overflow).toBe('hidden')
        const drawerContent = iframeDoc.body.querySelector<HTMLElement>(
          '[data-slot="drawer-content"]',
        )!
        expect(drawerContent.contains(iframeDoc.activeElement)).toBe(true)
      })
      expect(parentEverLocked).toBe(false)
      expect(document.body.style.overflow).toBe('')

      const innerBtn = iframeDoc.getElementById('inner-action-btn')!
      innerBtn.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          cancelable: true,
          button: 0,
          pointerId: 1,
          pointerType: 'mouse',
        }),
      )
      innerBtn.dispatchEvent(
        new PointerEvent('pointerup', {
          bubbles: true,
          cancelable: true,
          button: 0,
          pointerId: 1,
          pointerType: 'mouse',
        }),
      )
      fireEvent.click(innerBtn)

      expect(onInnerAction).toHaveBeenCalledTimes(1)
      expect(iframeDoc.body.querySelectorAll('[data-slot="dialog-content"]')).toHaveLength(1)
      expect(iframeDoc.body.querySelectorAll('[data-slot="drawer-content"]')).toHaveLength(1)

      // Escape in parent document does not close iframe overlays.
      fireEvent.keyDown(document.body, { key: 'Escape' })
      expect(iframeDoc.body.querySelectorAll('[data-slot="dialog-content"]')).toHaveLength(1)
      expect(iframeDoc.body.querySelectorAll('[data-slot="drawer-content"]')).toHaveLength(1)

      // First Escape in iframe closes only inner Drawer and keeps iframe scroll lock.
      fireEvent.keyDown(innerBtn, { key: 'Escape' })
      await waitFor(() => {
        expect(iframeDoc.body.querySelectorAll('[data-slot="drawer-content"]')).toHaveLength(0)
        expect(iframeDoc.body.querySelectorAll('[data-slot="dialog-content"]')).toHaveLength(1)
        expect(iframeDoc.body.style.overflow).toBe('hidden')
      })
      expect(parentEverLocked).toBe(false)

      // Second Escape in iframe closes outer Dialog, restores trigger focus and initial overflow.
      const dialogContent = iframeDoc.body.querySelector<HTMLElement>(
        '[data-slot="dialog-content"]',
      )!
      fireEvent.keyDown(dialogContent, { key: 'Escape' })
      await waitFor(() => {
        expect(iframeDoc.body.querySelectorAll('[data-slot="dialog-content"]')).toHaveLength(0)
        expect(iframeDoc.body.style.overflow).toBe('auto')
      })

      const triggerDoc = mode === 'parent-trigger-explicit' ? document : iframeDoc
      expect(triggerDoc.activeElement?.id).toBe('outer-trigger')
      expect(parentEverLocked).toBe(false)

      observer.disconnect()
      view.unmount()
      iframe.remove()
      parentHost.remove()
    })
  }

  it('preserves scrollable ancestor lock inside an iframe and forwards user trigger refs', async () => {
    const { iframe, iframeDoc, iframeRoot } = createSameOriginIframe('auto')
    const scroller = iframeDoc.createElement('div')
    scroller.style.overflowY = 'auto'
    iframeRoot.append(scroller)

    let dialogTriggerNode: HTMLButtonElement | undefined
    let drawerTriggerNode: HTMLButtonElement | undefined
    let setOpen!: (next: boolean) => void

    const view = render(
      () => {
        const [open, updateOpen] = createSignal(false)
        setOpen = updateOpen
        return (
          <Dialog open={open()} onOpenChange={updateOpen} transition={false} mount={scroller}>
            <Dialog.Trigger
              ref={(el: HTMLButtonElement) => {
                dialogTriggerNode = el
              }}
            >
              Open Dialog
            </Dialog.Trigger>
            <Dialog.Content title="Scrolled Dialog">
              <Dialog.Body>
                <Drawer defaultOpen transition={false} mount={scroller}>
                  <Drawer.Trigger
                    ref={(el: HTMLButtonElement) => {
                      drawerTriggerNode = el
                    }}
                  >
                    Open Drawer
                  </Drawer.Trigger>
                  <Drawer.Content title="Scrolled Drawer">
                    <Drawer.Body>Content</Drawer.Body>
                  </Drawer.Content>
                </Drawer>
              </Dialog.Body>
            </Dialog.Content>
          </Dialog>
        )
      },
      { container: iframeRoot },
    )

    expect(dialogTriggerNode?.tagName).toBe('BUTTON')
    expect(dialogTriggerNode?.ownerDocument).toBe(iframeDoc)
    expect(document.body.style.overflow).toBe('')
    expect(scroller.style.overflow).toBe('')

    setOpen(true)

    await waitFor(() => {
      expect(iframeDoc.body.querySelectorAll('[data-slot="dialog-content"]')).toHaveLength(1)
      expect(iframeDoc.body.querySelectorAll('[data-slot="drawer-content"]')).toHaveLength(1)
      expect(iframeDoc.body.style.overflow).toBe('hidden')
      expect(scroller.style.overflow).toBe('hidden')
    })
    expect(drawerTriggerNode?.tagName).toBe('BUTTON')
    expect(drawerTriggerNode?.ownerDocument).toBe(iframeDoc)
    expect(document.body.style.overflow).toBe('')

    setOpen(false)

    await waitFor(() => {
      expect(iframeDoc.body.querySelectorAll('[data-slot="dialog-content"]')).toHaveLength(0)
      expect(iframeDoc.body.style.overflow).toBe('auto')
      expect(scroller.style.overflow).toBe('')
    })
    expect(document.body.style.overflow).toBe('')

    view.unmount()
    iframe.remove()
  })
})
