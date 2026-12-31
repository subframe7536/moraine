import type { JSX } from '@solidjs/web'
import { createSignal } from 'solid-js'
import type { Accessor } from 'solid-js'

export interface UseHiddenInputValidationOptions {
  focusTarget?: () => HTMLElement | undefined | null
  /**
   * Whether `invalid` is default-prevented, which suppresses the browser's validation bubble.
   * Pass `false` when the browser should still show its bubble.
   * @default true
   */
  preventDefault?: boolean
}

export interface UseHiddenInputValidationReturn {
  nativeInvalid: Accessor<boolean>
  resetNativeInvalid: () => void
  onInvalid: JSX.EventHandlerUnion<HTMLInputElement, Event>
}

export function useHiddenInputValidation(
  options?: UseHiddenInputValidationOptions,
): UseHiddenInputValidationReturn {
  const [nativeInvalid, setNativeInvalid] = createSignal(false)
  const resetNativeInvalid = () => setNativeInvalid(false)

  const onInvalid: JSX.EventHandlerUnion<HTMLInputElement, Event> = (event) => {
    if (options?.preventDefault !== false) {
      event.preventDefault()
    }
    setNativeInvalid(true)
    options?.focusTarget?.()?.focus()
  }

  return {
    nativeInvalid,
    resetNativeInvalid,
    onInvalid,
  }
}
