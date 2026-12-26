import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { Show, createSignal } from 'solid-js'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Dialog } from '../../dialog'
import { Drawer } from '../../drawer'
import { Sheet } from '../../sheet'

function createSameOriginIframe(initialOverflow = 'auto') {
  const iframe = document.createElement('iframe')
  document.body.append(iframe)
  const iframeDoc = iframe.contentDocument!
  iframeDoc.open()
  iframeDoc.write(
    `<!doctype html><html><body style="overflow: ${initialOverflow};"><div id="pre-hidden" aria-hidden="true"></div><div id="iframe-page"></div><div id="iframe-root"></div></body></html>`,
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
        const dialogContent = iframeDoc.body.querySelector<HTMLElement>(
          '[data-slot="dialog-content"]',
        )!
        const drawerContent = iframeDoc.body.querySelector<HTMLElement>(
          '[data-slot="drawer-content"]',
        )!
        expect(drawerContent.contains(iframeDoc.activeElement)).toBe(true)
        expect(drawerContent.closest('[aria-hidden="true"]')).toBeNull()
        expect(dialogContent.closest('[aria-hidden="true"]')).not.toBeNull()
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
      expect(
        iframeDoc.body
          .querySelector<HTMLElement>('[data-slot="drawer-content"]')!
          .closest('[aria-hidden="true"]'),
      ).toBeNull()
      expect(
        iframeDoc.body
          .querySelector<HTMLElement>('[data-slot="dialog-content"]')!
          .closest('[aria-hidden="true"]'),
      ).not.toBeNull()

      // Escape in parent document does not close iframe overlays.
      fireEvent.keyDown(document.body, { key: 'Escape' })
      expect(iframeDoc.body.querySelectorAll('[data-slot="dialog-content"]')).toHaveLength(1)
      expect(iframeDoc.body.querySelectorAll('[data-slot="drawer-content"]')).toHaveLength(1)

      // First Escape in iframe closes only inner Drawer and keeps iframe scroll lock.
      fireEvent.keyDown(innerBtn, { key: 'Escape' })
      await waitFor(() => {
        expect(iframeDoc.body.querySelectorAll('[data-slot="drawer-content"]')).toHaveLength(0)
        const remainingDialog = iframeDoc.body.querySelector<HTMLElement>(
          '[data-slot="dialog-content"]',
        )!
        expect(remainingDialog).not.toBeNull()
        expect(remainingDialog.closest('[aria-hidden="true"]')).toBeNull()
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
        expect(iframeDoc.getElementById('iframe-page')?.closest('[aria-hidden="true"]')).toBeNull()
        expect(iframeDoc.getElementById('pre-hidden')?.getAttribute('aria-hidden')).toBe('true')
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

  it('exposes only the topmost modal Sheet in an iframe for omitted-mount Dialog -> non-modal Drawer -> modal Sheet', async () => {
    const { iframe, iframeDoc, iframeRoot } = createSameOriginIframe('auto')

    const view = render(
      () => (
        <Dialog defaultOpen transition={false}>
          <Dialog.Trigger id="outer-trigger">Open Dialog</Dialog.Trigger>
          <Dialog.Content title="Outer Dialog">
            <Dialog.Body>
              <button type="button" id="outer-auto" data-autofocus>
                Outer Auto
              </button>
              <Drawer defaultOpen modal={false} transition={false}>
                <Drawer.Trigger id="mid-trigger">Open Drawer</Drawer.Trigger>
                <Drawer.Content title="Middle Non-Modal Drawer">
                  <Drawer.Body>
                    <button type="button" id="mid-btn">
                      Middle Action
                    </button>
                    <Sheet defaultOpen transition={false}>
                      <Sheet.Trigger id="sheet-trigger">Open Sheet</Sheet.Trigger>
                      <Sheet.Content title="Inner Modal Sheet">
                        <Sheet.Body>
                          <button type="button" id="sheet-auto" data-autofocus>
                            Sheet Auto
                          </button>
                        </Sheet.Body>
                      </Sheet.Content>
                    </Sheet>
                  </Drawer.Body>
                </Drawer.Content>
              </Drawer>
            </Dialog.Body>
          </Dialog.Content>
        </Dialog>
      ),
      { container: iframeRoot },
    )

    await waitFor(() => {
      const dialogContent = iframeDoc.body.querySelector<HTMLElement>(
        '[data-slot="dialog-content"]',
      )!
      const sheetContent = iframeDoc.body.querySelector<HTMLElement>('[data-slot="sheet-content"]')!
      expect(dialogContent).not.toBeNull()
      expect(sheetContent).not.toBeNull()
      expect(iframeDoc.activeElement?.id).toBe('sheet-auto')
      expect(sheetContent.closest('[aria-hidden="true"]')).toBeNull()
      expect(dialogContent.closest('[aria-hidden="true"]')).not.toBeNull()
      expect(iframeDoc.body.style.overflow).toBe('hidden')
    })

    expect(document.body.style.overflow).toBe('')
    expect(iframeDoc.getElementById('pre-hidden')?.getAttribute('aria-hidden')).toBe('true')

    view.unmount()
    iframe.remove()
  })

  it('keeps topmost aria-hidden isolation on late-open omitted-mount overlays in an iframe', async () => {
    const { iframe, iframeDoc, iframeRoot } = createSameOriginIframe('auto')
    let setOuter!: (next: boolean) => void
    let setInner!: (next: boolean) => void

    const view = render(
      () => {
        const [outerOpen, updateOuter] = createSignal(false)
        const [innerOpen, updateInner] = createSignal(false)
        setOuter = updateOuter
        setInner = updateInner
        return (
          <Dialog open={outerOpen()} onOpenChange={updateOuter} transition={false}>
            <Dialog.Trigger id="outer-trigger">Open Dialog</Dialog.Trigger>
            <Dialog.Content title="Late Dialog">
              <Dialog.Body>
                <Drawer open={innerOpen()} onOpenChange={updateInner} transition={false}>
                  <Drawer.Trigger id="inner-trigger">Open Drawer</Drawer.Trigger>
                  <Drawer.Content title="Late Drawer">
                    <Drawer.Body>
                      <button type="button" id="late-inner-btn">
                        Late Inner
                      </button>
                    </Drawer.Body>
                  </Drawer.Content>
                </Drawer>
              </Dialog.Body>
            </Dialog.Content>
          </Dialog>
        )
      },
      { container: iframeRoot },
    )

    setOuter(true)
    setInner(true)

    await waitFor(() => {
      const dialogContent = iframeDoc.body.querySelector<HTMLElement>(
        '[data-slot="dialog-content"]',
      )!
      const drawerContent = iframeDoc.body.querySelector<HTMLElement>(
        '[data-slot="drawer-content"]',
      )!
      expect(dialogContent).not.toBeNull()
      expect(drawerContent).not.toBeNull()
      expect(drawerContent.closest('[aria-hidden="true"]')).toBeNull()
      expect(dialogContent.closest('[aria-hidden="true"]')).not.toBeNull()
      expect(iframeDoc.body.style.overflow).toBe('hidden')
    })

    setInner(false)
    await waitFor(() => {
      expect(iframeDoc.body.querySelector('[data-slot="drawer-content"]')).toBeNull()
      expect(
        iframeDoc.body
          .querySelector<HTMLElement>('[data-slot="dialog-content"]')!
          .closest('[aria-hidden="true"]'),
      ).toBeNull()
      expect(iframeDoc.body.style.overflow).toBe('hidden')
    })

    setOuter(false)
    await waitFor(() => {
      expect(iframeDoc.body.querySelector('[data-slot="dialog-content"]')).toBeNull()
      expect(iframeDoc.body.style.overflow).toBe('auto')
      expect(iframeDoc.getElementById('pre-hidden')?.getAttribute('aria-hidden')).toBe('true')
    })

    view.unmount()
    iframe.remove()
  })

  describe('nested initial focus eligibility', () => {
    it.each([
      ['inner Dialog modal=false', 'dialog', { modal: false }],
      ['inner Dialog initialFocus=false', 'dialog', { initialFocus: false as const }],
      ['inner Drawer modal=false', 'drawer', { modal: false }],
      ['inner Drawer initialFocus=false', 'drawer', { initialFocus: false as const }],
    ] as const)(
      'keeps outer modal Dialog [data-autofocus] when %s',
      async (_label, innerKind, innerProps) => {
        const view = render(() => (
          <Dialog defaultOpen transition={false}>
            <Dialog.Content title="Outer Dialog">
              <Dialog.Body>
                <button type="button" id="outer-auto" data-autofocus>
                  Outer autofocus
                </button>
                <Show
                  when={innerKind === 'dialog'}
                  fallback={
                    <Drawer defaultOpen transition={false} {...innerProps}>
                      <Drawer.Content title="Inner Drawer">
                        <Drawer.Body>
                          <button type="button" id="inner-btn">
                            Inner action
                          </button>
                        </Drawer.Body>
                      </Drawer.Content>
                    </Drawer>
                  }
                >
                  <Dialog defaultOpen transition={false} {...innerProps}>
                    <Dialog.Content title="Inner Dialog">
                      <Dialog.Body>
                        <button type="button" id="inner-btn">
                          Inner action
                        </button>
                      </Dialog.Body>
                    </Dialog.Content>
                  </Dialog>
                </Show>
              </Dialog.Body>
            </Dialog.Content>
          </Dialog>
        ))

        await waitFor(() => {
          expect(document.activeElement?.id).toBe('outer-auto')
        })

        view.unmount()
      },
    )

    it('forwards eligible deep descendant focus through a non-modal middle Drawer (Dialog -> non-modal Drawer -> modal Sheet)', async () => {
      const view = render(() => (
        <Dialog defaultOpen transition={false}>
          <Dialog.Content title="Outer Dialog">
            <Dialog.Body>
              <button type="button" id="outer-auto" data-autofocus>
                Outer autofocus
              </button>
              <Drawer defaultOpen modal={false} transition={false}>
                <Drawer.Content title="Middle Non-Modal Drawer">
                  <Drawer.Body>
                    <button type="button" id="mid-btn">
                      Middle action
                    </button>
                    <Sheet defaultOpen transition={false}>
                      <Sheet.Content title="Inner Modal Sheet">
                        <Sheet.Body>
                          <button type="button" id="sheet-auto" data-autofocus>
                            Sheet autofocus
                          </button>
                        </Sheet.Body>
                      </Sheet.Content>
                    </Sheet>
                  </Drawer.Body>
                </Drawer.Content>
              </Drawer>
            </Dialog.Body>
          </Dialog.Content>
        </Dialog>
      ))

      await waitFor(() => {
        expect(document.activeElement?.id).toBe('sheet-auto')
      })

      view.unmount()
    })

    it('focuses the topmost modal Drawer when nested inside a modal Dialog with [data-autofocus]', async () => {
      const view = render(() => (
        <Dialog defaultOpen transition={false}>
          <Dialog.Content title="Outer Dialog">
            <Dialog.Body>
              <button type="button" id="outer-auto" data-autofocus>
                Outer autofocus
              </button>
              <Drawer defaultOpen transition={false}>
                <Drawer.Content title="Inner Modal Drawer">
                  <Drawer.Body>
                    <button type="button" id="inner-btn">
                      Inner action
                    </button>
                  </Drawer.Body>
                </Drawer.Content>
              </Drawer>
            </Dialog.Body>
          </Dialog.Content>
        </Dialog>
      ))

      await waitFor(() => {
        const drawerContent = document.body.querySelector<HTMLElement>(
          '[data-slot="drawer-content"]',
        )!
        expect(drawerContent.contains(document.activeElement)).toBe(true)
      })

      view.unmount()
    })

    it('updates focus suppression reactively and cleans up when inner eligibility changes', async () => {
      let setOuterOpen!: (next: boolean) => void
      let setInnerModal!: (next: boolean) => void
      let setInnerInitialFocus!: (next: false | undefined) => void

      const view = render(() => {
        const [outerOpen, updateOuterOpen] = createSignal(true)
        const [innerModal, updateInnerModal] = createSignal(true)
        const [innerInitialFocus, updateInnerInitialFocus] = createSignal<false | undefined>(
          undefined,
        )
        setOuterOpen = updateOuterOpen
        setInnerModal = updateInnerModal
        setInnerInitialFocus = updateInnerInitialFocus

        return (
          <Dialog open={outerOpen()} onOpenChange={updateOuterOpen} transition={false}>
            <Dialog.Content title="Outer Dialog">
              <Dialog.Body>
                <button type="button" id="outer-auto" data-autofocus>
                  Outer autofocus
                </button>
                <Drawer
                  defaultOpen
                  modal={innerModal()}
                  initialFocus={innerInitialFocus()}
                  transition={false}
                >
                  <Drawer.Content title="Reactive Inner Drawer">
                    <Drawer.Body>
                      <button type="button" id="inner-btn">
                        Inner action
                      </button>
                    </Drawer.Body>
                  </Drawer.Content>
                </Drawer>
              </Dialog.Body>
            </Dialog.Content>
          </Dialog>
        )
      })

      await waitFor(() => {
        const drawerContent = document.body.querySelector<HTMLElement>(
          '[data-slot="drawer-content"]',
        )!
        expect(drawerContent.contains(document.activeElement)).toBe(true)
      })

      // Flip inner to non-modal, then close and reopen outer: outer must regain autofocus.
      setInnerModal(false)
      setOuterOpen(false)
      await waitFor(() => {
        expect(document.body.querySelector('[data-slot="dialog-content"]')).toBeNull()
      })
      setOuterOpen(true)
      await waitFor(() => {
        expect(document.activeElement?.id).toBe('outer-auto')
      })

      // Flip inner back to modal with initialFocus=false, reopen outer: still focuses outer.
      setInnerModal(true)
      setInnerInitialFocus(false)
      setOuterOpen(false)
      await waitFor(() => {
        expect(document.body.querySelector('[data-slot="dialog-content"]')).toBeNull()
      })
      setOuterOpen(true)
      await waitFor(() => {
        expect(document.activeElement?.id).toBe('outer-auto')
      })

      view.unmount()
    })

    it('preserves non-modal Drawer outside focus and skips initialFocus/finalFocus callbacks', async () => {
      const onInitialFocus = vi.fn<() => HTMLElement | undefined>()
      const onFinalFocus = vi.fn<() => HTMLElement | undefined>()
      let openDrawer!: (next: boolean) => void
      const standalone = render(() => {
        const [open, setOpen] = createSignal(false)
        openDrawer = setOpen
        return (
          <>
            <button type="button" id="outside-btn">
              Outside
            </button>
            <Drawer
              open={open()}
              onOpenChange={setOpen}
              modal={false}
              initialFocus={onInitialFocus}
              finalFocus={onFinalFocus}
              transition={false}
            >
              <Drawer.Content title="Standalone Non-Modal Drawer">
                <Drawer.Body>
                  <button type="button">Inner</button>
                </Drawer.Body>
              </Drawer.Content>
            </Drawer>
          </>
        )
      })

      const outsideBtn = document.getElementById('outside-btn')!
      outsideBtn.focus()
      openDrawer(true)
      await waitFor(() => {
        expect(document.body.querySelector('[data-slot="drawer-content"]')).not.toBeNull()
      })
      expect(document.activeElement).toBe(outsideBtn)

      openDrawer(false)
      await waitFor(() => {
        expect(document.body.querySelector('[data-slot="drawer-content"]')).toBeNull()
      })
      expect(onInitialFocus).not.toHaveBeenCalled()
      expect(onFinalFocus).not.toHaveBeenCalled()
      standalone.unmount()
    })

    it('invokes outer explicit initialFocus callback but keeps final focus on topmost modal Drawer', async () => {
      let outerExplicitBtn: HTMLButtonElement | undefined
      const outerInitialFocus = vi.fn<() => HTMLElement | undefined>(() => outerExplicitBtn)

      const defaultInner = render(() => (
        <Dialog defaultOpen initialFocus={outerInitialFocus} transition={false}>
          <Dialog.Content title="Outer Explicit">
            <Dialog.Body>
              <button
                type="button"
                id="outer-explicit"
                ref={(el) => {
                  outerExplicitBtn = el
                }}
              >
                Outer Explicit
              </button>
              <Drawer defaultOpen transition={false}>
                <Drawer.Content title="Inner Modal Drawer">
                  <Drawer.Body>
                    <button type="button" id="inner-btn">
                      Inner
                    </button>
                  </Drawer.Body>
                </Drawer.Content>
              </Drawer>
            </Dialog.Body>
          </Dialog.Content>
        </Dialog>
      ))

      await waitFor(() => {
        const drawerContent = document.body.querySelector<HTMLElement>(
          '[data-slot="drawer-content"]',
        )!
        expect(outerInitialFocus).toHaveBeenCalledTimes(1)
        expect(drawerContent.contains(document.activeElement)).toBe(true)
      })
      defaultInner.unmount()

      let outerBtn2: HTMLButtonElement | undefined
      let innerExplicitBtn: HTMLButtonElement | undefined
      const outerInitialFocus2 = vi.fn<() => HTMLElement | undefined>(() => outerBtn2)
      const innerInitialFocus = vi.fn<() => HTMLElement | undefined>(() => innerExplicitBtn)

      const explicitInner = render(() => (
        <Dialog defaultOpen initialFocus={outerInitialFocus2} transition={false}>
          <Dialog.Content title="Outer Explicit">
            <Dialog.Body>
              <button
                type="button"
                id="outer-explicit-2"
                ref={(el) => {
                  outerBtn2 = el
                }}
              >
                Outer Explicit
              </button>
              <Drawer defaultOpen initialFocus={innerInitialFocus} transition={false}>
                <Drawer.Content title="Inner Explicit Drawer">
                  <Drawer.Body>
                    <button type="button" id="inner-first">
                      First
                    </button>
                    <button
                      type="button"
                      id="inner-explicit"
                      ref={(el) => {
                        innerExplicitBtn = el
                      }}
                    >
                      Inner Explicit
                    </button>
                  </Drawer.Body>
                </Drawer.Content>
              </Drawer>
            </Dialog.Body>
          </Dialog.Content>
        </Dialog>
      ))

      await waitFor(() => {
        expect(outerInitialFocus2).toHaveBeenCalledTimes(1)
        expect(innerInitialFocus).toHaveBeenCalledTimes(1)
        expect(document.activeElement?.id).toBe('inner-explicit')
      })
      explicitInner.unmount()
    })

    it('keeps outer explicit initialFocus when inner Drawer is non-modal or initialFocus=false', async () => {
      for (const innerProps of [{ modal: false }, { initialFocus: false as const }]) {
        let outerExplicitBtn: HTMLButtonElement | undefined
        const outerInitialFocus = vi.fn<() => HTMLElement | undefined>(() => outerExplicitBtn)
        const view = render(() => (
          <Dialog defaultOpen initialFocus={outerInitialFocus} transition={false}>
            <Dialog.Content title="Outer Explicit">
              <Dialog.Body>
                <button
                  type="button"
                  id="outer-explicit-kept"
                  ref={(el) => {
                    outerExplicitBtn = el
                  }}
                >
                  Outer Explicit
                </button>
                <Drawer defaultOpen transition={false} {...innerProps}>
                  <Drawer.Content title="Inner Non-Focus Drawer">
                    <Drawer.Body>
                      <button type="button" id="inner-btn">
                        Inner
                      </button>
                    </Drawer.Body>
                  </Drawer.Content>
                </Drawer>
              </Dialog.Body>
            </Dialog.Content>
          </Dialog>
        ))

        await waitFor(() => {
          expect(outerInitialFocus).toHaveBeenCalledTimes(1)
          expect(document.activeElement?.id).toBe('outer-explicit-kept')
        })
        view.unmount()
      }
    })

    it('invokes outer Drawer explicit initialFocus callback while keeping focus in inner modal Dialog', async () => {
      let outerExplicitBtn: HTMLButtonElement | undefined
      const outerInitialFocus = vi.fn<() => HTMLElement | undefined>(() => outerExplicitBtn)
      const view = render(() => (
        <Drawer defaultOpen initialFocus={outerInitialFocus} transition={false}>
          <Drawer.Content title="Outer Explicit Drawer">
            <Drawer.Body>
              <button
                type="button"
                id="outer-drawer-explicit"
                ref={(el) => {
                  outerExplicitBtn = el
                }}
              >
                Outer Drawer Explicit
              </button>
              <Dialog defaultOpen transition={false}>
                <Dialog.Content title="Inner Modal Dialog">
                  <Dialog.Body>
                    <button type="button" id="inner-dialog-btn">
                      Inner Dialog
                    </button>
                  </Dialog.Body>
                </Dialog.Content>
              </Dialog>
            </Drawer.Body>
          </Drawer.Content>
        </Drawer>
      ))

      await waitFor(() => {
        const dialogContent = document.body.querySelector<HTMLElement>(
          '[data-slot="dialog-content"]',
        )!
        expect(outerInitialFocus).toHaveBeenCalledTimes(1)
        expect(dialogContent.contains(document.activeElement)).toBe(true)
      })
      view.unmount()
    })
  })
})
