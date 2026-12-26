import { omit } from 'solid-js'

/**
 * Drops brace-ui's `type: undefined` from the props it hands to a non-native `render` root.
 * Spreading the explicit `undefined` would clear a default `type` the custom component renders
 * itself, while a caller-provided `type` is kept.
 */
// oxlint-disable subf/solid-reactivity -- runs once inside a render callback, not a tracked scope.
export function omitUndefinedType<T extends object>(props: T): Omit<T, 'type'> {
  const hasType = (props as { type?: unknown }).type !== undefined
  return (hasType ? props : omit(props, 'type' as keyof T)) as unknown as Omit<T, 'type'>
}
// oxlint-enable subf/solid-reactivity
