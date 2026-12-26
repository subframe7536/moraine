import type { Accessor } from 'solid-js'
import { createMemo, createSignal, untrack } from 'solid-js'
export interface CreateControllableValueOptions<T, M = undefined> {
  value: Accessor<T | undefined>
  defaultValue: Accessor<T>
  /** Receives the optional `meta` passed to the setter, for callers that forward change details. */
  onChange?: (value: T, meta?: M) => void
  /**
   * Compares previous and next values to suppress redundant updates and `onChange` calls.
   *
   * @default Object.is
   */
  equals?: (prev: T, next: T) => boolean
}

type ControllableValueUpdate<T> = T | ((previous: T) => T)

function resolveUpdate<T>(update: ControllableValueUpdate<T>, previous: T): T {
  return typeof update === 'function' ? (update as (previous: T) => T)(previous) : update
}

export function createControllableValue<T, M = undefined>(
  options: CreateControllableValueOptions<T, M>,
) {
  const equals = options.equals ?? Object.is
  const initialDefaultValue = untrack(options.defaultValue)
  const [uncontrolledValue, setUncontrolledValue] = createSignal<T>(
    (typeof initialDefaultValue === 'function'
      ? () => initialDefaultValue
      : initialDefaultValue) as never,
    { equals },
  )
  const value = createMemo<T>(
    () => {
      const controlled = options.value()
      return controlled === undefined ? uncontrolledValue() : controlled
    },
    { equals },
  )

  // Omits `meta` when absent so one-argument `onChange` callbacks see exactly one argument.
  function notify(nextValue: T, meta: M | undefined): void {
    if (meta === undefined) {
      options.onChange?.(nextValue)
    } else {
      options.onChange?.(nextValue, meta)
    }
  }

  function setValue(update: ControllableValueUpdate<T>, meta?: M): void {
    const controlled = untrack(options.value)
    if (controlled !== undefined) {
      const nextValue = resolveUpdate(update, controlled)
      if (!equals(controlled, nextValue)) {
        untrack(() => notify(nextValue, meta))
      }
      return
    }

    let changed = false
    let nextValue!: T
    setUncontrolledValue((previous) => {
      nextValue = resolveUpdate(update, previous)
      changed = !equals(previous, nextValue)
      return changed ? nextValue : previous
    })
    if (!changed) {
      return
    }
    untrack(() => notify(nextValue, meta))
  }

  return [value, setValue] as const
}
