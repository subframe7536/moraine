import { fireEvent, render } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import { describe, expect, vi, it } from 'vitest'

import { MORAINE_COLORS } from '../../theme/tokens'

import { BoldSlider } from './bold-slider'
function query<T extends HTMLElement = HTMLElement>(container: HTMLElement, selector: string): T {
  return container.querySelector<T>(selector)!
}

function queryAll(container: HTMLElement, selector: string): Array<HTMLElement> {
  return Array.from(container.querySelectorAll<HTMLElement>(selector))
}

describe('boldSlider', () => {
  it('renders a single slider with label, value, and accessible name', () => {
    const screen = render(() => <BoldSlider label="Bounce" defaultValue={0.5} max={1} step={0.1} />)
    const root = query(screen.container, '[data-slot="slider"]')
    const thumbs = queryAll(screen.container, '[data-slot="slider-thumb"]')
    const input = query<HTMLInputElement>(screen.container, 'input[type="range"]')
    const content = query(screen.container, '[data-slot="bold-slider-content"]')

    expect(thumbs).toHaveLength(1)
    expect(root.getAttribute('aria-label')).toBe('Bounce')
    expect(input.getAttribute('aria-valuenow')).toBe('0.5')
    expect(content.getAttribute('aria-hidden')).toBe('true')
    expect(root.contains(content)).toBe(true)

    const labels = queryAll(screen.container, '[data-slot="bold-slider-label"]')
    const values = queryAll(screen.container, '[data-slot="bold-slider-value"]')
    expect(labels.map((label) => label.textContent)).toEqual(['Bounce', 'Bounce'])
    expect(values.map((value) => value.textContent)).toEqual(['0.5', '0.5'])
    expect(labels.map((label) => label.hasAttribute('data-fill'))).toEqual([false, true])
    expect(values.map((value) => value.hasAttribute('data-fill'))).toEqual([false, true])
  })

  it('renders a JSX label in both text layers without an aria-label fallback', () => {
    const screen = render(() => (
      <BoldSlider
        label={
          <>
            <b>Blur</b> radius
          </>
        }
      />
    ))
    const labels = queryAll(screen.container, '[data-slot="bold-slider-label"]')

    expect(labels.map((label) => label.querySelector('b')?.textContent)).toEqual(['Blur', 'Blur'])
    expect(query(screen.container, '[data-slot="slider"]').hasAttribute('aria-label')).toBe(false)
  })

  it('prefers an explicit aria-label over the label', () => {
    const screen = render(() => <BoldSlider label="Blur" aria-label="Background blur" />)

    expect(query(screen.container, '[data-slot="slider"]').getAttribute('aria-label')).toBe(
      'Background blur',
    )
  })

  it('renders overlay parts as control children after the track and thumb', () => {
    const screen = render(() => <BoldSlider label="Bounce" defaultValue={30} />)
    const root = query(screen.container, '[data-slot="slider"]')
    const control = root.firstElementChild!
    const slots = Array.from(control.children).map((child) => child.getAttribute('data-slot'))

    expect(slots).toEqual([
      'slider-track',
      'slider-thumb',
      'bold-slider-content',
      'bold-slider-fill',
      'bold-slider-indicator',
    ])
  })

  it('hides the range and keeps the indicator visible when the value is at the minimum', () => {
    const [value, setValue] = createSignal(25)
    const screen = render(() => <BoldSlider value={value()} />)
    const range = query(screen.container, '[data-slot="slider-range"]')
    const indicator = query(screen.container, '[data-slot="bold-slider-indicator"]')

    expect(range.style.width).toBe('25%')
    expect(range.hasAttribute('data-empty')).toBe(false)

    flush(() => setValue(0))
    expect(range.style.display).toBe('none')
    expect(range.hasAttribute('data-empty')).toBe(true)
    expect(indicator.style.display).not.toBe('none')

    flush(() => setValue(50))
    expect(range.style.display).not.toBe('none')
    expect(range.hasAttribute('data-empty')).toBe(false)
  })

  it('mirrors the fill clip and indicator inside an inherited RTL direction', () => {
    const screen = render(() => (
      <div dir="rtl">
        <BoldSlider defaultValue={25} />
      </div>
    ))
    const indicator = query(screen.container, '[data-slot="bold-slider-indicator"]')
    const input = query<HTMLInputElement>(screen.container, 'input[type="range"]')

    // The fill grows from the right edge, so the indicator gradient runs right to left.
    expect(indicator.style.getPropertyValue('background-image')).toContain(
      'linear-gradient(to left',
    )

    const onValueChange = vi.fn<(value: number) => void>()
    const ltr = render(() => <BoldSlider defaultValue={25} onValueChange={onValueChange} />)
    expect(
      query(ltr.container, '[data-slot="bold-slider-indicator"]').style.getPropertyValue(
        'background-image',
      ),
    ).toContain('linear-gradient(to right')

    // ArrowRight decreases in RTL.
    fireEvent.keyDown(input, { key: 'ArrowRight' })
    expect(input.getAttribute('aria-valuenow')).toBe('24')
  })

  it('keeps the fill visible at value 0 when min is negative', () => {
    const screen = render(() => <BoldSlider min={-50} max={50} value={0} />)
    const range = query(screen.container, '[data-slot="slider-range"]')
    const fill = query(screen.container, '[data-slot="bold-slider-fill"]')

    expect(range.style.display).not.toBe('none')
    expect(range.hasAttribute('data-empty')).toBe(false)
    expect(fill.style.clipPath).toContain('50%')
  })

  it('aligns the fill and text clipping with a pointer press across the full control', () => {
    const screen = render(() => <BoldSlider defaultValue={0} />)
    const track = query(screen.container, '[data-slot="slider-track"]')
    const control = track.parentElement!
    vi.spyOn(control, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 36))
    expect(track.style.borderInlineStart).toBe('')
    fireEvent.pointerDown(track, { button: 0, clientX: 50, pointerId: 1 })
    expect(query(screen.container, '[data-slot="slider-range"]').style.width).toBe('25%')
    expect(query(screen.container, '[data-slot="bold-slider-fill"]').style.clipPath).toContain(
      '75%',
    )
    fireEvent.pointerUp(track, { clientX: 50, pointerId: 1 })
  })

  it('formats the value from step decimals or a custom formatter', () => {
    const [step, setStep] = createSignal<number | undefined>(0.25)
    const screen = render(() => (
      <>
        <BoldSlider data-testid="stepped" defaultValue={1.5} max={10} step={step()} />
        <BoldSlider
          data-testid="custom"
          defaultValue={40}
          max={80}
          valueLabel={({ percent, value, max }) => `${value}/${max} ${percent}%`}
        />
      </>
    ))
    const stepped = screen.getByTestId('stepped')
    const custom = screen.getByTestId('custom')

    expect(query(stepped, '[data-slot="bold-slider-value"]').textContent).toBe('1.5')
    expect(query(custom, '[data-slot="bold-slider-value"]').textContent).toBe('40/80 50%')

    flush(() => setStep(0))
    expect(query(stepped, '[data-slot="bold-slider-value"]').textContent).toBe('1.5')
  })

  it('formats the raw value with formatOptions', () => {
    const screen = render(() => (
      <BoldSlider defaultValue={25} max={50} formatOptions={{ style: 'unit', unit: 'percent' }} />
    ))

    expect(query(screen.container, '[data-slot="bold-slider-value"]').textContent).toBe('25%')
    expect(query(screen.container, 'input[type="range"]').getAttribute('aria-valuetext')).toBe(
      '25%',
    )
  })

  it('hides the label and value when they are not requested', () => {
    const screen = render(() => <BoldSlider valueLabel={false} />)

    expect(screen.container.querySelector('[data-slot="bold-slider-label"]')).toBeNull()
    expect(screen.container.querySelector('[data-slot="bold-slider-value"]')).toBeNull()
    expect(queryAll(screen.container, '[data-slot="bold-slider-indicator"]')).toHaveLength(1)
  })

  it('updates the displayed value from keyboard input and reports changes', () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const onValueCommit = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <BoldSlider
        label="Volume"
        defaultValue={50}
        step={10}
        onValueChange={onValueChange}
        onValueCommit={onValueCommit}
      />
    ))
    const input = query<HTMLInputElement>(screen.container, 'input[type="range"]')

    fireEvent.keyDown(input, { key: 'ArrowRight' })

    expect(onValueChange).toHaveBeenCalledWith(60)
    expect(onValueCommit).toHaveBeenCalledWith(60)

    fireEvent.keyUp(input, { key: 'ArrowRight' })
    expect(onValueCommit).toHaveBeenCalledTimes(1)
    expect(
      queryAll(screen.container, '[data-slot="bold-slider-value"]').map((el) => el.textContent),
    ).toEqual(['60', '60'])
  })

  it('applies user classes to the root, track, and indicator and sizes the padding', () => {
    const [size, setSize] = createSignal<'sm' | 'md' | 'lg'>('sm')
    const screen = render(() => (
      <BoldSlider
        size={size()}
        class="custom-root"
        classes={{ track: 'custom-track', indicator: 'custom-indicator' }}
      />
    ))
    const root = query(screen.container, '[data-slot="slider"]')
    const track = query(screen.container, '[data-slot="slider-track"]')

    expect(root.classList.contains('custom-root')).toBe(true)
    expect(track.classList.contains('custom-track')).toBe(true)
    expect(
      query(screen.container, '[data-slot="bold-slider-indicator"]').classList.contains(
        'custom-indicator',
      ),
    ).toBe(true)
    expect(root.style.getPropertyValue('--bs-pad')).toBe('13px')

    flush(() => setSize('lg'))
    expect(root.style.getPropertyValue('--bs-pad')).toBe('17px')
  })

  it('marks step markers inside the fill as active', () => {
    const screen = render(() => <BoldSlider markers min={0} max={4} step={1} defaultValue={1} />)
    const markers = queryAll(screen.container, '[data-slot="slider-marker"]')

    expect(markers).toHaveLength(3)
    expect(markers.map((marker) => marker.hasAttribute('data-active'))).toEqual([
      true,
      false,
      false,
    ])
  })

  it('calls user onFocus and onBlur when the thumb input gains and loses focus', () => {
    const onFocus = vi.fn<(...args: Array<any>) => void>()
    const onBlur = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <BoldSlider label="Opacity" defaultValue={50} onFocus={onFocus} onBlur={onBlur} />
    ))
    const input = query<HTMLInputElement>(screen.container, 'input[type="range"]')
    const outside = document.createElement('button')

    fireEvent.focus(input, { relatedTarget: outside })
    expect(onFocus).toHaveBeenCalledTimes(1)

    fireEvent.blur(input, { relatedTarget: outside })
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  it('submits its value with a native form', () => {
    const screen = render(() => (
      <form data-testid="form">
        <BoldSlider name="opacity" defaultValue={70} />
      </form>
    ))
    const data = new FormData(screen.getByTestId<HTMLFormElement>('form'))

    expect(data.get('opacity')).toBe('70')
  })

  it('defaults to soft primary styling and switches reactively to solid', () => {
    const [variant, setVariant] = createSignal<'soft' | 'solid' | undefined>(undefined)
    const screen = render(() => <BoldSlider label="Bounce" defaultValue={50} variant={variant()} />)
    const root = query(screen.container, '[data-slot="slider"]')
    const range = query(screen.container, '[data-slot="slider-range"]')
    const fillLabel = query(screen.container, '[data-slot="bold-slider-label"][data-fill]')
    const fillValue = query(screen.container, '[data-slot="bold-slider-value"][data-fill]')

    expect(range.classList.contains('bg-primary-soft')).toBe(true)
    expect(fillLabel.classList.contains('data-fill:text-primary-ink/80')).toBe(true)
    expect(fillValue.classList.contains('data-fill:text-primary-ink')).toBe(true)
    expect(root.style.getPropertyValue('--bs-indicator-fill')).toBe(MORAINE_COLORS.primary.ink)
    expect(root.style.getPropertyValue('--bs-indicator-track')).toBe(MORAINE_COLORS.primary.ink)

    flush(() => setVariant('solid'))
    expect(range.classList.contains('bg-primary')).toBe(true)
    expect(range.classList.contains('bg-primary-soft')).toBe(false)
    expect(fillLabel.classList.contains('data-fill:text-primary-foreground/80')).toBe(true)
    expect(fillValue.classList.contains('data-fill:text-primary-foreground')).toBe(true)
    expect(root.style.getPropertyValue('--bs-indicator-fill')).toBe('var(--primary-foreground)')
    expect(root.style.getPropertyValue('--bs-indicator-track')).toBe('var(--primary)')
  })
})
