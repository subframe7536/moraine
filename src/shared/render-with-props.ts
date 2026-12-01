import type { JSX } from '@solidjs/web'
import { untrack } from 'solid-js'

export function renderWithProps<TProps extends object = Record<string, never>>(
  value: JSX.Element | ((props: TProps) => JSX.Element),
  props?: TProps,
): JSX.Element {
  if (typeof value === 'function') {
    if (value.length === 0) {
      return value((props ?? {}) as TProps)
    }
    return untrack(() => value((props ?? {}) as TProps))
  }

  return value
}
