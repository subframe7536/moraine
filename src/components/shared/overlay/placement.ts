import type { OverlayAlign, OverlayPlacement } from '../../../theme/style-types'

import type { Placement } from './types'

export interface ResolvedCollisionAvoidance {
  side: 'flip' | 'none'
  align: 'shift' | 'none'
  fallbackPlacements?: ReadonlyArray<Placement>
}

export function resolveFloatingPlacement(
  placement: OverlayPlacement,
  align: OverlayAlign,
): Placement {
  return align === 'center' ? placement : `${placement}-${align}`
}

export function parseFloatingPlacement(placement: Placement): {
  side: OverlayPlacement
  align: OverlayAlign
} {
  const [side, align] = placement.split('-') as [OverlayPlacement, OverlayAlign | undefined]
  return {
    side,
    align: align ?? 'center',
  }
}

export function resolveCollisionAvoidance(options: {
  flip?: boolean | ReadonlyArray<Placement>
  slide?: boolean
}): ResolvedCollisionAvoidance {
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
