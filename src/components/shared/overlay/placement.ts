import type { Placement } from '@floating-ui/dom'

import type { OverlayAlign, OverlayPlacement } from '../../../theme/style-types'
export function resolveFloatingPlacement(
  placement: OverlayPlacement,
  align: OverlayAlign | undefined,
): Placement {
  const resolved = align ?? 'center'
  return resolved === 'center' ? placement : `${placement}-${resolved}`
}

export function parseFloatingPlacement(placement: string): {
  side: OverlayPlacement
  align: OverlayAlign
} {
  const [side, align] = placement.split('-') as [OverlayPlacement, OverlayAlign?]
  return { side, align: align ?? 'center' }
}

export function resolveCollisionAvoidance(options: {
  flip?: boolean | ReadonlyArray<Placement>
  slide?: boolean
}): {
  side: 'flip' | 'none'
  align: 'shift' | 'none'
} {
  return {
    side: options.flip !== false ? 'flip' : 'none',
    align: options.slide !== false ? 'shift' : 'none',
  }
}
