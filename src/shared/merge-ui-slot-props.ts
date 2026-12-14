import type { JSX } from '@solidjs/web'

import type { useCn } from '../provider/cn-context'
import type { SlotBinding } from '../theme/use-recipe'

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

export function mergeUiSlotProps(
  uiProps: { class?: unknown; style?: unknown },
  slot: SlotBinding | undefined,
  cn: ReturnType<typeof useCn>,
): Record<string, unknown> {
  return {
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
}
