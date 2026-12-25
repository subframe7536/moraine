import type { Placement } from './types'

export interface ResolvedCollisionAvoidance {
  side: 'flip' | 'none'
  align: 'shift' | 'none'
  fallbackPlacements?: ReadonlyArray<Placement>
}

export function resolveCollisionAvoidance(options: {
  flip?: boolean | ReadonlyArray<Placement>
  slide?: boolean
}): ResolvedCollisionAvoidance {
  // brace-ui derives the flip middleware's `crossAxis` from `align`: `'none'` (slide off) also
  // stops flipping on cross-axis overflow, unlike Floating UI's default. brace-ui 0.6.6 has no
  // option for "no slide, keep cross-axis flip checks", so `slide={false}` keeps that difference.
  const align = options.slide !== false ? 'shift' : 'none'
  if (options.flip === false) {
    return {
      side: 'none',
      align,
    }
  }
  if (Array.isArray(options.flip)) {
    return {
      side: 'flip',
      align,
      fallbackPlacements: [...options.flip],
    }
  }
  return {
    side: 'flip',
    align,
  }
}
