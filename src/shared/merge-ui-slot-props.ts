import type { JSX } from '@solidjs/web'

import type { useCn } from '../provider/cn-context'
import type { SlotBinding } from '../theme/use-recipe'

export type UiDataAttrMap = Record<string, () => boolean | string | undefined>

function mergeStyle(
  base: JSX.CSSProperties | string | undefined,
  override: JSX.CSSProperties | string | undefined,
): JSX.CSSProperties | string | undefined {
  if (!base) {
    return override
  }
  if (!override) {
    return base
  }
  if (typeof base === 'string' && typeof override === 'string') {
    return `${base};${override}`
  }
  if (typeof base === 'object' && typeof override === 'object') {
    return { ...base, ...override }
  }
  return override
}

/**
 * Builds reactive `data-*` attribute getters for `brace-ui` render-prop states
 * without declaring raw `data-*` JSX attributes inside component files.
 */
export function uiDataAttrs(data: UiDataAttrMap): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [key, getter] of Object.entries(data)) {
    const attrName = `data-${key}`
    Object.defineProperty(result, attrName, {
      enumerable: true,
      configurable: true,
      get() {
        const value = getter()
        if (value === true) {
          return ''
        }
        if (value === false || value === undefined) {
          return undefined
        }
        return value
      },
    })
  }
  return result
}

export function mergeUiSlotProps(
  uiProps: { class?: unknown; style?: unknown },
  slot: SlotBinding | undefined,
  cn: ReturnType<typeof useCn>,
  data?: UiDataAttrMap,
): Record<string, unknown> {
  const merged: Record<string, unknown> = {
    get class() {
      return cn(uiProps.class as string | undefined, slot?.class)
    },
    get style() {
      return mergeStyle(
        typeof uiProps.style === 'boolean' || uiProps.style === null || uiProps.style === undefined
          ? undefined
          : (uiProps.style as JSX.CSSProperties | string),
        slot?.style,
      )
    },
  }
  if (data) {
    Object.defineProperties(merged, Object.getOwnPropertyDescriptors(uiDataAttrs(data)))
  }
  return merged
}
