import { fireEvent } from '@solidjs/testing-library'
import { expect } from 'vitest'
/**
 * Dispatches animationEnd and transitionEnd events on all open or closing content
 * and overlay slots to settle exit motion transitions in tests.
 */
export async function finishExitMotion(
  targetContent?: HTMLElement | null,
  targetOverlay?: HTMLElement | null,
): Promise<void> {
  await Promise.resolve()

  const contents = targetContent
    ? [targetContent]
    : Array.from(
        document.body.querySelectorAll<HTMLElement>(
          '[data-slot$="-content"], [data-slot="toast"], [data-slot="toast-item"]',
        ),
      )
  const overlays = targetOverlay
    ? [targetOverlay]
    : Array.from(document.body.querySelectorAll<HTMLElement>('[data-slot$="-overlay"]'))

  for (const content of contents) {
    fireEvent.animationEnd(content)
    fireEvent.transitionEnd(content)
  }

  for (const overlay of overlays) {
    fireEvent.animationEnd(overlay)
    fireEvent.transitionEnd(overlay)
  }
}

/**
 * Dispatches animationEnd and transitionEnd events on all menu content slots.
 */
export async function finishMenuExitMotion(): Promise<void> {
  await Promise.resolve()

  const contents = Array.from(
    document.body.querySelectorAll<HTMLElement>('[data-slot$="-content"]'),
  )
  for (const content of contents) {
    fireEvent.animationEnd(content)
    fireEvent.transitionEnd(content)
  }
}

/**
 * Gives jsdom a square viewport so floating placement does not flip, and returns the restore function.
 */
export function stubViewportSize(size: number): () => void {
  const html = document.documentElement
  Object.defineProperty(html, 'clientWidth', { configurable: true, value: size })
  Object.defineProperty(html, 'clientHeight', { configurable: true, value: size })
  return () => {
    Reflect.deleteProperty(html, 'clientWidth')
    Reflect.deleteProperty(html, 'clientHeight')
  }
}

/**
 * Asserts that the element has no placement transition offset styles active.
 */
export function expectNoPlacementMotion(element: HTMLElement | null | undefined): void {
  expect(element?.style.getPropertyValue('--mo-enter-translate-x')).toBe('')
  expect(element?.style.getPropertyValue('--mo-enter-translate-y')).toBe('')
  expect(element?.style.getPropertyValue('--mo-exit-translate-x')).toBe('')
  expect(element?.style.getPropertyValue('--mo-exit-translate-y')).toBe('')
}

/**
 * Makes every HTMLElement report one running finite animation so brace-ui keeps an overlay
 * mounted during its exit motion (jsdom has no `getAnimations`). Call `finish()` to settle the
 * animation and let the overlay unmount. Returns `restore` to remove the stub.
 */
export function stubExitAnimations(): { finish: () => Promise<void>; restore: () => void } {
  let resolve!: () => void
  const finished = new Promise<void>((done) => {
    resolve = done
  })
  const animation = { finished, effect: null } as unknown as Animation
  const proto = HTMLElement.prototype as { getAnimations?: () => Array<Animation> }
  const original = Object.getOwnPropertyDescriptor(proto, 'getAnimations')
  proto.getAnimations = () => [animation]
  return {
    finish: async () => {
      resolve()
      await finished
      await Promise.resolve()
    },
    restore: () => {
      if (original) {
        Object.defineProperty(proto, 'getAnimations', original)
      } else {
        Reflect.deleteProperty(proto, 'getAnimations')
      }
    },
  }
}
