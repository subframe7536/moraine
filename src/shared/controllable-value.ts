import type { Accessor } from 'solid-js'
import { createMemo, createSignal, untrack } from 'solid-js'
export interface CreateControllableValueOptions<T, M = undefined> {
  value: Accessor<T | undefined>
  defaultValue: Accessor<T>
  /** Receives the optional `meta` passed to the setter, for callers that forward change details. */
  onChange?: (value: T, meta?: M) => void
  /**
   * Runs before a changed value is committed or `onChange` is called. Returning `false` drops the
   * update, so the value stays as it was and `onChange` is not called. Runs for controlled values
   * too, where the update is only a request.
   */
  beforeChange?: (value: T, meta?: M) => boolean | void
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
    const beforeChange = options.beforeChange
    const accepts = (nextValue: T): boolean =>
      !beforeChange ||
      untrack(() =>
        meta === undefined ? beforeChange(nextValue) : beforeChange(nextValue, meta),
      ) !== false

    const controlled = untrack(options.value)
    if (controlled !== undefined) {
      const nextValue = resolveUpdate(update, controlled)
      if (!equals(controlled, nextValue) && accepts(nextValue)) {
        untrack(() => notify(nextValue, meta))
      }
      return
    }

    let changed = false
    let previousValue!: T
    let nextValue!: T
    setUncontrolledValue((previous) => {
      previousValue = previous
      nextValue = resolveUpdate(update, previous)
      changed = !equals(previous, nextValue)
      return changed ? nextValue : previous
    })
    if (!changed) {
      return
    }
    if (!accepts(nextValue)) {
      // Both writes land in one batch, so nothing observes the rolled-back value.
      setUncontrolledValue(() => previousValue)
      return
    }
    untrack(() => notify(nextValue, meta))
  }

  return [value, setValue] as const
}
