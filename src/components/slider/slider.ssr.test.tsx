import { describe, expect, it } from 'vitest'

import { hydrateFixture } from '../../test-util/ssr-test'

import { Slider } from './slider'
function getInputs(root: Element): Array<HTMLInputElement> {
  return Array.from(root.querySelectorAll<HTMLInputElement>('input[type="range"]'))
}

describe('slider SSR Hydration', () => {
  it('hydrates normalized scalar and range thumbs without replacing server nodes', () => {
    const { container } = hydrateFixture(
      '/src/components/slider/slider.ssr.fixture.tsx',
      'renderSliderFixture',
      () => (
        <div>
          <Slider id="ssr-scalar-slider" defaultValue={25} />
          <Slider id="ssr-range-slider" defaultValue={[75, 25]} orientation="vertical" />
        </div>
      ),
    )

    const serverScalarRoot = container.querySelector<HTMLElement>('#ssr-scalar-slider-root')!
    const serverRangeRoot = container.querySelector<HTMLElement>('#ssr-range-slider-root')!

    expect(serverScalarRoot).not.toBeNull()
    expect(serverRangeRoot).not.toBeNull()

    const scalarInputs = getInputs(serverScalarRoot)
    const rangeInputs = getInputs(serverRangeRoot)

    expect(scalarInputs).toHaveLength(1)
    expect(scalarInputs[0]?.getAttribute('aria-valuenow')).toBe('25')
    expect(rangeInputs).toHaveLength(2)
    expect(rangeInputs.map((input) => input.getAttribute('aria-valuenow'))).toEqual(['25', '75'])
  })
})
