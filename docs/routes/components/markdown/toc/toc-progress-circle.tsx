import type { JSX } from '@solidjs/web'
import { createMemo } from 'solid-js'

export interface TocProgressCircleProps {
  /** Normalized reading progress in `[0, 1]`. */
  progress: number
  class?: string
}

const RADIUS = 9
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/**
 * Circular reading progress indicator rendered as the trigger prefix for compact TOC surfaces.
 */
export function TocProgressCircle(props: TocProgressCircleProps): JSX.Element {
  const clamped = createMemo(() => Math.min(1, Math.max(0, props.progress)))
  const percent = createMemo(() => Math.round(clamped() * 100))
  const dashOffset = createMemo(() => CIRCUMFERENCE * (1 - clamped()))

  return (
    <svg
      role="progressbar"
      aria-label="Reading progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent()}
      viewBox="0 0 24 24"
      fill="none"
      stroke-width={2}
      class={['size-4 shrink-0', props.class]}
    >
      <circle cx="12" cy="12" r={RADIUS} class="stroke-current opacity-25" />
      <circle
        cx="12"
        cy="12"
        r={RADIUS}
        stroke-linecap="round"
        stroke-dasharray={String(CIRCUMFERENCE)}
        stroke-dashoffset={String(dashOffset())}
        transform="rotate(-90 12 12)"
        class="stroke-primary transition-[stroke-dashoffset] duration-200 motion-reduce:transition-none"
      />
    </svg>
  )
}
