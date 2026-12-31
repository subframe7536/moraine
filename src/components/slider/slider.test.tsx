import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { createRoot, createSignal, flush, untrack } from 'solid-js'
import * as v from 'valibot'
import { describe, expect, vi, it } from 'vitest'

import { renderWithOwner } from '../../test-util/owner-render'
import { Field } from '../field'
import { FieldProvider } from '../field/field-context'
import type { FieldBinding } from '../field/field-context'
import { createForm } from '../form'

import { createSlider } from './hook'
import { Slider } from './slider'
/** The focusable range inputs, which carry each thumb's role, ARIA value, and keyboard handling. */
function getThumbs(container: HTMLElement): Array<HTMLElement> {
  return Array.from(container.querySelectorAll<HTMLElement>('input[type="range"]'))
}

/**
 * The thumb's offset along the track. Horizontal thumbs use the logical `inset-inline-start`, so
 * an RTL context places them from the right; vertical thumbs use `bottom`.
 */
function thumbOffset(thumb: HTMLElement, edge = 'inset-inline-start'): string {
  return thumb.closest<HTMLElement>('[data-slot="slider-thumb"]')!.style.getPropertyValue(edge)
}

/** Mocks layout so brace can measure the control and thumbs for `thumbAlignment="contain"`. */
function mockContainLayout(controlSize: number, thumbSize: number): () => void {
  const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const size = this.getAttribute('data-slot') === 'slider-thumb' ? thumbSize : controlSize
    return {
      left: 0,
      top: 0,
      right: size,
      bottom: size,
      width: size,
      height: size,
      x: 0,
      y: 0,
      toJSON() {
        return this
      },
    }
  })
  return () => spy.mockRestore()
}

/** The positioned `slider-thumb` element that wraps a range input. */
function thumbElement(thumb: HTMLElement | undefined): HTMLElement | undefined {
  return thumb?.closest<HTMLElement>('[data-slot="slider-thumb"]') ?? undefined
}

it('formats aria-valuetext with formatOptions', () => {
  const screen = render(() => (
    <Slider defaultValue={50} formatOptions={{ style: 'unit', unit: 'percent' }} />
  ))

  expect(getThumbs(screen.container)[0]?.getAttribute('aria-valuetext')).toBe('50%')
})

function getInputs(container: HTMLElement): Array<HTMLInputElement> {
  return Array.from(container.querySelectorAll<HTMLInputElement>('input[type="range"]'))
}

/**
 * brace measures and captures the pointer on the slider control, the track's parent, so the
 * track helpers apply to both elements.
 */
function withControl(target: HTMLElement): Array<HTMLElement> {
  const thumb = target.closest<HTMLElement>('[data-slot="slider-thumb"]')
  if (thumb && thumb !== target) {
    return [target, thumb, thumb.parentElement!]
  }
  const parent = target.parentElement
  return target.getAttribute('data-slot') === 'slider-track' && parent ? [target, parent] : [target]
}

function mockPointerCapture(target: HTMLElement): void {
  for (const element of withControl(target)) {
    mockElementPointerCapture(element)
  }
}

function mockElementPointerCapture(target: HTMLElement): void {
  const capturedPointers = new Set<number>()

  Object.defineProperty(target, 'setPointerCapture', {
    configurable: true,
    value(pointerId: number) {
      capturedPointers.add(pointerId)
    },
  })

  Object.defineProperty(target, 'hasPointerCapture', {
    configurable: true,
    value(pointerId: number) {
      return capturedPointers.has(pointerId)
    },
  })

  Object.defineProperty(target, 'releasePointerCapture', {
    configurable: true,
    value(pointerId: number) {
      capturedPointers.delete(pointerId)
    },
  })
}

function mockTrackRect(target: HTMLElement): void {
  for (const element of withControl(target)) {
    mockElementRect(element)
  }
  // brace keeps the grab offset from the pressed thumb's center, so each zero-size thumb is laid
  // out at its current position on the 100px track.
  const root = target.closest<HTMLElement>('[data-slot="slider"]')
  for (const thumb of root?.querySelectorAll<HTMLElement>('[data-slot="slider-thumb"]') ?? []) {
    Object.defineProperty(thumb, 'getBoundingClientRect', {
      configurable: true,
      value: () => {
        const percent = Number.parseFloat(thumb.style.getPropertyValue('--slider-thumb-percentage'))
        const vertical = thumb.getAttribute('data-orientation') === 'vertical'
        const x = vertical ? 50 : percent
        const y = vertical ? 100 - percent : 50
        return { left: x, right: x, top: y, bottom: y, width: 0, height: 0, x, y } as DOMRect
      },
    })
  }
}

function mockElementRect(target: HTMLElement): void {
  Object.defineProperty(target, 'getBoundingClientRect', {
    configurable: true,
    value: () =>
      ({
        left: 0,
        top: 0,
        right: 100,
        bottom: 100,
        width: 100,
        height: 100,
        x: 0,
        y: 0,
        toJSON() {
          return this
        },
      }) as DOMRect,
  })
}

function mockThumbRect(
  target: HTMLElement,
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): void {
  // brace measures the positioned thumb element that wraps the range input.
  Object.defineProperty(
    target.closest('[data-slot="slider-thumb"]') ?? target,
    'getBoundingClientRect',
    {
      configurable: true,
      value: () =>
        ({
          left: rect.left,
          top: rect.top,
          right: rect.left + rect.width,
          bottom: rect.top + rect.height,
          width: rect.width,
          height: rect.height,
          x: rect.left,
          y: rect.top,
          toJSON() {
            return this
          },
        }) as DOMRect,
    },
  )
}

describe('slider', () => {
  it('forwards root ref and inner inputRef', () => {
    let rootEl: HTMLDivElement | undefined
    let inputEl: HTMLInputElement | undefined

    render(() => <Slider ref={(el) => (rootEl = el)} inputRef={(el) => (inputEl = el)} />)

    expect(rootEl).toBeInstanceOf(HTMLDivElement)
    expect(rootEl?.getAttribute('data-slot')).toBe('slider')
    expect(inputEl).toBeInstanceOf(HTMLInputElement)
  })

  it('associates the hidden inputs with an external form through the form prop', () => {
    const screen = render(() => (
      <>
        <form id="external-form" />
        <Slider form="external-form" name="volume" />
      </>
    ))

    const externalForm = screen.container.querySelector<HTMLFormElement>('#external-form')!
    const inputs = getInputs(screen.container)

    expect(inputs.length).toBeGreaterThan(0)
    for (const input of inputs) {
      expect(input.getAttribute('form')).toBe('external-form')
      expect(input.form).toBe(externalForm)
    }
  })

  it('renders base attributes and orientation without tooltip', () => {
    const screen = render(() => (
      <Slider
        id="volume"
        name="volume"
        min={1}
        max={10}
        step={2}
        orientation="vertical"
        required
        disabled
        readOnly
        reversed
      />
    ))

    const root = screen.container.querySelector('[data-slot="slider"][id$="-root"]')
    const track = screen.container.querySelector('[data-slot="slider-track"]')
    const thumb = screen.container.querySelector<HTMLElement>('[data-slot="slider-thumb"]')
    const inputs = getInputs(screen.container)

    expect(inputs.length).toBe(1)
    expect(inputs[0]?.id).toBe('volume')
    expect(inputs[0]?.name).toBe('volume')
    expect(inputs[0]?.min).toBe('1')
    expect(inputs[0]?.max).toBe('10')
    expect(inputs[0]?.step).toBe('2')
    // The focusable control is a native range input: `disabled` is native, read-only state is
    // `aria-readonly` (range inputs ignore `readonly`), and required state lives on the group
    // (range inputs do not take `required`, and the slider role has no `aria-required`).
    expect(inputs[0]?.disabled).toBe(true)
    expect(inputs[0]?.getAttribute('aria-readonly')).toBe('true')
    expect(inputs[0]?.getAttribute('aria-orientation')).toBe('vertical')
    expect(root?.getAttribute('data-orientation')).toBe('vertical')
    expect(root?.getAttribute('data-required')).toBe('')
    expect(root?.getAttribute('data-disabled')).toBe('')
    expect(root?.getAttribute('data-readonly')).toBe('')
    expect(root?.getAttribute('aria-required')).toBe('true')
    expect(root?.getAttribute('aria-disabled')).toBe('true')
    expect(root?.getAttribute('aria-readonly')).toBe('true')
    expect(thumb?.getAttribute('data-required')).toBe('')
    expect(thumb?.getAttribute('data-disabled')).toBe('')
    expect(thumb?.getAttribute('data-readonly')).toBe('')
    expect(track).not.toBeNull()
    expect(thumb).not.toBeNull()
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('marks the range empty only when a single value is at the minimum', () => {
    const [negativeValue, setNegativeValue] = createSignal(0)
    const negative = render(() => (
      <Slider min={-10} max={10} value={negativeValue()} onValueChange={setNegativeValue} />
    ))
    const negativeRange = negative.container.querySelector(
      '[data-slot="slider-range"]',
    ) as HTMLElement

    expect(negativeRange.hasAttribute('data-empty')).toBe(false)
    flush(() => setNegativeValue(-10))
    expect(negativeRange.hasAttribute('data-empty')).toBe(true)
    flush(() => setNegativeValue(10))
    expect(negativeRange.hasAttribute('data-empty')).toBe(false)
    negative.unmount()

    const zeroMin = render(() => <Slider defaultValue={0} />)
    expect(
      (zeroMin.container.querySelector('[data-slot="slider-range"]') as HTMLElement).hasAttribute(
        'data-empty',
      ),
    ).toBe(true)
    zeroMin.unmount()

    const rangeSlider = render(() => <Slider min={-10} max={10} defaultValue={[0, 5]} />)
    expect(
      (
        rangeSlider.container.querySelector('[data-slot="slider-range"]') as HTMLElement
      ).hasAttribute('data-empty'),
    ).toBe(false)
  })

  it('vertical arrow keys follow the visual direction', async () => {
    const verticalChange = vi.fn<(...args: Array<any>) => void>()
    const verticalScreen = render(() => (
      <Slider orientation="vertical" defaultValue={45} onValueChange={verticalChange} />
    ))
    const verticalThumb = getThumbs(verticalScreen.container)[0]

    fireEvent.focus(verticalThumb as HTMLElement)
    fireEvent.keyDown(verticalThumb as HTMLElement, { key: 'ArrowDown' })

    expect(verticalChange).toHaveBeenLastCalledWith(44)

    const reversedChange = vi.fn<(...args: Array<any>) => void>()
    const reversedScreen = render(() => (
      <Slider orientation="vertical" reversed defaultValue={45} onValueChange={reversedChange} />
    ))
    const reversedThumb = getThumbs(reversedScreen.container)[0]

    fireEvent.focus(reversedThumb as HTMLElement)
    fireEvent.keyDown(reversedThumb as HTMLElement, { key: 'ArrowDown' })

    expect(reversedChange).toHaveBeenLastCalledWith(46)
  })

  it('vertical max thumb stays centered on the top edge', () => {
    const screen = render(() => <Slider orientation="vertical" defaultValue={100} />)
    const thumb = getThumbs(screen.container)[0] as HTMLElement

    expect(thumbOffset(thumb, 'bottom')).toBe('100%')
  })

  // brace measures the control and thumb for `contain`: with a 100px control and a 20px thumb,
  // the thumb center travels from 10% to 90% (half a thumb inside each end).
  it('thumbAlignment="contain" insets the thumb toward the track bounds', async () => {
    const restore = mockContainLayout(100, 20)
    try {
      for (const [value, position] of [
        [0, '10%'],
        [30, '34%'],
        [100, '90%'],
      ] as const) {
        const screen = render(() => <Slider defaultValue={value} thumbAlignment="contain" />)
        const thumb = getThumbs(screen.container)[0] as HTMLElement
        expect(thumbOffset(thumb)).toBe('var(--position)')
        await waitFor(() => expect(thumbOffset(thumb, '--position')).toBe(position))
        screen.unmount()
      }
    } finally {
      restore()
    }
  })

  it('thumbAlignment="contain" positions vertical thumbs on the bottom edge', async () => {
    const restore = mockContainLayout(100, 20)
    try {
      const screen = render(() => (
        <Slider orientation="vertical" defaultValue={100} thumbAlignment="contain" />
      ))
      const thumb = getThumbs(screen.container)[0] as HTMLElement
      expect(thumbOffset(thumb, 'bottom')).toBe('var(--position)')
      await waitFor(() => expect(thumbOffset(thumb, '--position')).toBe('90%'))
    } finally {
      restore()
    }
  })

  it('thumbAlignment="contain" keeps value updates on the step', async () => {
    const restore = mockContainLayout(100, 20)
    try {
      const onValueChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <Slider defaultValue={30} thumbAlignment="contain" onValueChange={onValueChange} />
      ))
      const thumb = getThumbs(screen.container)[0] as HTMLElement

      fireEvent.focus(thumb)
      fireEvent.keyDown(thumb, { key: 'ArrowRight' })

      expect(onValueChange).toHaveBeenLastCalledWith(31)
      // 10px + 80px * 31%
      await waitFor(() => expect(thumbOffset(thumb, '--position')).toBe('34.8%'))
    } finally {
      restore()
    }
  })

  it('vertical pointer values increase from bottom to top by default', async () => {
    const verticalChange = vi.fn<(...args: Array<any>) => void>()
    const verticalScreen = render(() => (
      <Slider orientation="vertical" defaultValue={45} onValueChange={verticalChange} />
    ))
    const verticalTrack = verticalScreen.container.querySelector(
      '[data-slot="slider-track"]',
    ) as HTMLElement
    mockPointerCapture(verticalTrack)
    mockTrackRect(verticalTrack)

    fireEvent.pointerDown(verticalTrack, {
      button: 0,
      clientY: 0,
      pointerId: 1,
    })

    expect(verticalChange).toHaveBeenLastCalledWith(100)

    const reversedChange = vi.fn<(...args: Array<any>) => void>()
    const reversedScreen = render(() => (
      <Slider orientation="vertical" reversed defaultValue={45} onValueChange={reversedChange} />
    ))
    const reversedTrack = reversedScreen.container.querySelector(
      '[data-slot="slider-track"]',
    ) as HTMLElement
    mockPointerCapture(reversedTrack)
    mockTrackRect(reversedTrack)

    fireEvent.pointerDown(reversedTrack, {
      button: 0,
      clientY: 0,
      pointerId: 1,
    })

    expect(reversedChange).toHaveBeenLastCalledWith(0)
  })

  it('horizontal arrow keys follow RTL direction', async () => {
    const previousDir = document.documentElement.dir
    document.documentElement.dir = 'rtl'

    try {
      const onValueChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => <Slider defaultValue={45} onValueChange={onValueChange} />)
      const thumb = getThumbs(screen.container)[0] as HTMLElement

      fireEvent.focus(thumb)
      fireEvent.keyDown(thumb, { key: 'ArrowRight' })

      expect(onValueChange).toHaveBeenLastCalledWith(44)

      fireEvent.keyDown(thumb, { key: 'ArrowLeft' })

      expect(onValueChange).toHaveBeenLastCalledWith(45)
    } finally {
      document.documentElement.dir = previousDir
    }
  })

  it('uses inherited RTL direction for visual placement, pointer, and keyboard movement', () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <div dir="rtl">
        <Slider defaultValue={45} onValueChange={onValueChange} />
      </div>
    ))
    const thumb = getThumbs(screen.container)[0]!
    const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement
    const range = screen.container.querySelector('[data-slot="slider-range"]') as HTMLElement
    mockPointerCapture(track)
    mockTrackRect(track)

    expect(track.closest('[dir]')?.getAttribute('dir')).toBe('rtl')
    // Logical offsets inside the RTL context place the thumb 45% from the right edge and the
    // range from the right edge to the thumb.
    expect(thumbOffset(thumb)).toBe('45%')
    expect(Number.parseFloat(range.style.getPropertyValue('inset-inline-start'))).toBe(0)
    expect(range.style.width).toBe('45%')

    fireEvent.keyDown(thumb, { key: 'ArrowRight' })
    expect(onValueChange).toHaveBeenLastCalledWith(44)

    fireEvent.pointerDown(track, { button: 0, clientX: 0, pointerId: 1 })
    expect(onValueChange).toHaveBeenLastCalledWith(100)
  })

  it('lets a root LTR direction override an inherited RTL direction', () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <div dir="rtl">
        <Slider dir="ltr" defaultValue={45} onValueChange={onValueChange} />
      </div>
    ))
    const thumb = getThumbs(screen.container)[0]!

    expect(thumb.closest('[dir]')?.getAttribute('dir')).toBe('ltr')
    expect(thumbOffset(thumb)).toBe('45%')

    fireEvent.keyDown(thumb, { key: 'ArrowRight' })
    expect(onValueChange).toHaveBeenLastCalledWith(46)
  })

  it('uses an RTL direction set on the Slider root', () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Slider dir="rtl" defaultValue={45} onValueChange={onValueChange} />
    ))
    const thumb = getThumbs(screen.container)[0]!

    expect(thumb.closest('[dir]')?.getAttribute('dir')).toBe('rtl')
    expect(thumbOffset(thumb)).toBe('45%')

    fireEvent.keyDown(thumb, { key: 'ArrowRight' })
    expect(onValueChange).toHaveBeenLastCalledWith(44)
  })

  it('pageUp and PageDown move by one tenth of the range snapped to step', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Slider min={0} max={100} step={5} defaultValue={50} onValueChange={onValueChange} />
    ))
    const thumb = getThumbs(screen.container)[0] as HTMLElement

    fireEvent.focus(thumb)
    fireEvent.keyDown(thumb, { key: 'PageUp' })

    expect(onValueChange).toHaveBeenLastCalledWith(60)

    fireEvent.keyDown(thumb, { key: 'PageDown' })

    expect(onValueChange).toHaveBeenLastCalledWith(50)
  })

  it('readOnly prevents keyboard and pointer value changes', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <Slider readOnly defaultValue={50} onValueChange={onValueChange} />)
    const thumb = getThumbs(screen.container)[0] as HTMLElement
    const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement
    const root = screen.container.querySelector('[data-slot="slider"]') as HTMLElement

    mockPointerCapture(thumb)
    mockTrackRect(track)

    expect(root.getAttribute('data-readonly')).toBe('')
    expect(thumb.getAttribute('aria-readonly')).toBe('true')

    fireEvent.focus(thumb)
    fireEvent.keyDown(thumb, { key: 'ArrowRight' })
    fireEvent.pointerDown(thumb, {
      button: 0,
      pointerId: 1,
      clientX: 50,
      clientY: 0,
    })
    fireEvent.pointerMove(thumb, { buttons: 1, pointerId: 1, clientX: 80, clientY: 0 })

    expect(onValueChange).not.toHaveBeenCalled()
    expect(thumb.getAttribute('aria-valuenow')).toBe('50')
  })

  it('single uncontrolled emits number for input and commit phases', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Slider defaultValue={10} onValueChange={onValueChange} onValueCommit={onChange} />
    ))
    const thumbs = getThumbs(screen.container)

    fireEvent.focus(thumbs[0] as HTMLElement)
    fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'ArrowRight' })

    expect(onValueChange).toHaveBeenLastCalledWith(11)
    expect(typeof onValueChange.mock.calls[0]?.[0]).toBe('number')

    // brace-ui commits each keyboard change on keydown.
    expect(onChange).toHaveBeenLastCalledWith(11)
    expect(typeof onChange.mock.calls[0]?.[0]).toBe('number')
  })

  it('snaps pointer values to the default step of 1', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <Slider defaultValue={0} onValueChange={onValueChange} />)
    const thumb = getThumbs(screen.container)[0] as HTMLElement
    const input = getInputs(screen.container)[0]
    const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement

    mockPointerCapture(thumb)
    mockTrackRect(track)

    fireEvent.pointerDown(thumb, {
      button: 0,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
    })
    fireEvent.pointerMove(thumb, { buttons: 1, pointerId: 1, clientX: 25.4, clientY: 0 })

    expect(input?.step).toBe('1')
    expect(onValueChange).toHaveBeenLastCalledWith(25)
  })

  it('uses continuous pointer values when step is 0', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Slider defaultValue={0} step={0} onValueChange={onValueChange} onValueCommit={onChange} />
    ))
    const thumb = getThumbs(screen.container)[0] as HTMLElement
    const input = getInputs(screen.container)[0]
    const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement

    mockPointerCapture(thumb)
    mockTrackRect(track)

    fireEvent.pointerDown(thumb, {
      button: 0,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
    })
    fireEvent.pointerMove(thumb, { buttons: 1, pointerId: 1, clientX: 25, clientY: 0 })

    expect(thumbOffset(thumb)).toBe('25%')
    expect(thumb.getAttribute('aria-valuenow')).toBe('25')
    expect(input?.step).toBe('any')
    expect(onValueChange).toHaveBeenLastCalledWith(25)

    fireEvent.pointerUp(thumb, {
      pointerId: 1,
      clientX: 25,
      clientY: 0,
    })

    expect(thumbOffset(thumb)).toBe('25%')
    expect(onChange).toHaveBeenLastCalledWith(25)
  })

  it('keeps the grab offset when dragging from the thumb edge', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <Slider defaultValue={50} onValueChange={onValueChange} />)
    const thumb = getThumbs(screen.container)[0] as HTMLElement
    const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement

    mockPointerCapture(thumb)
    mockTrackRect(track)
    mockThumbRect(thumb, { left: 40, top: 0, width: 20, height: 10 })

    fireEvent.pointerDown(thumb, {
      button: 0,
      pointerId: 1,
      clientX: 45,
      clientY: 5,
    })
    fireEvent.pointerMove(thumb, { buttons: 1, pointerId: 1, clientX: 45, clientY: 5 })
    expect(onValueChange).not.toHaveBeenCalled()

    fireEvent.pointerMove(thumb, { buttons: 1, pointerId: 1, clientX: 70, clientY: 5 })
    expect(onValueChange).toHaveBeenLastCalledWith(75)
  })

  it('range uncontrolled emits number[] for input and commit phases', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Slider defaultValue={[20, 80]} onValueChange={onValueChange} onValueCommit={onChange} />
    ))
    const thumbs = getThumbs(screen.container)

    expect(thumbs.length).toBe(2)
    expect(thumbs[0]?.getAttribute('aria-label')).toBe('Thumb 1 of 2')
    expect(thumbs[1]?.getAttribute('aria-label')).toBe('Thumb 2 of 2')

    fireEvent.focus(thumbs[1] as HTMLElement)
    fireEvent.keyDown(thumbs[1] as HTMLElement, { key: 'ArrowLeft' })

    expect(onValueChange).toHaveBeenLastCalledWith([20, 79])
    expect(Array.isArray(onValueChange.mock.calls[0]?.[0])).toBe(true)

    fireEvent.blur(thumbs[1] as HTMLElement)

    expect(onChange).toHaveBeenLastCalledWith([20, 79])
    expect(Array.isArray(onChange.mock.calls[0]?.[0])).toBe(true)
  })

  it('describes each range thumb with its value and position in the range', () => {
    const range = render(() => <Slider defaultValue={[20, 80]} />)
    const labelledRange = render(() => (
      <Field label="Price">
        <Slider defaultValue={[20, 80]} />
      </Field>
    ))
    const multiThumb = render(() => <Slider defaultValue={[20, 50, 80]} />)

    expect(getThumbs(range.container).map((thumb) => thumb.getAttribute('aria-valuetext'))).toEqual(
      ['20 start range', '80 end range'],
    )

    const fieldLabel = labelledRange.getByText('Price')
    const labelledThumbs = getThumbs(labelledRange.container)
    expect(labelledThumbs[0]?.getAttribute('aria-labelledby')).toBe(fieldLabel.id)
    expect(labelledThumbs[1]?.getAttribute('aria-labelledby')).toBe(fieldLabel.id)
    expect(labelledThumbs.map((thumb) => thumb.getAttribute('aria-valuetext'))).toEqual([
      '20 start range',
      '80 end range',
    ])

    expect(
      getThumbs(multiThumb.container).map((thumb) => thumb.getAttribute('aria-valuetext')),
    ).toEqual(['20 thumb 1 of 3', '50 thumb 2 of 3', '80 thumb 3 of 3'])
  })

  it('emits Field boundaries and commits keyboard range values on keydown and emits Field boundaries only when focus leaves the slider', () => {
    const emit = vi.fn<(...args: Array<any>) => void>()
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const binding: FieldBinding = {
      emit,
      setValue: vi.fn<(...args: Array<any>) => void>(),
    }
    const screen = render(() => (
      <FieldProvider value={{ binding }}>
        <Slider defaultValue={[20, 80]} onValueCommit={onChange} />
      </FieldProvider>
    ))
    const [first, second] = getThumbs(screen.container)
    const outside = document.createElement('button')

    fireEvent.focus(first!, { relatedTarget: outside })
    fireEvent.keyDown(first!, { key: 'ArrowRight' })
    fireEvent.blur(first!, { relatedTarget: second })
    fireEvent.focus(second!, { relatedTarget: first })

    expect(emit.mock.calls.filter(([type]) => type === 'focus' || type === 'blur')).toEqual([
      ['focus', expect.any(FocusEvent)],
    ])
    expect(onChange).toHaveBeenLastCalledWith([21, 80])

    fireEvent.blur(second!, { relatedTarget: outside })

    expect(emit.mock.calls.filter(([type]) => type === 'focus' || type === 'blur')).toEqual([
      ['focus', expect.any(FocusEvent)],
      ['blur', expect.any(FocusEvent)],
    ])
    expect(onChange).toHaveBeenLastCalledWith([21, 80])
  })

  it('calls user onFocus once when focus enters the slider and onBlur when it leaves', () => {
    const onFocus = vi.fn<(...args: Array<any>) => void>()
    const onBlur = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Slider defaultValue={[20, 80]} onFocus={onFocus} onBlur={onBlur} />
    ))
    const [first, second] = getThumbs(screen.container)
    const outside = document.createElement('button')

    fireEvent.focus(first!, { relatedTarget: outside })
    expect(onFocus).toHaveBeenCalledTimes(1)

    fireEvent.blur(first!, { relatedTarget: second })
    fireEvent.focus(second!, { relatedTarget: first })
    expect(onFocus).toHaveBeenCalledTimes(1)
    expect(onBlur).not.toHaveBeenCalled()

    fireEvent.blur(second!, { relatedTarget: outside })
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  it('keeps Formisch blur validation dormant while range focus moves between thumbs', async () => {
    const schema = v.object({
      range: v.pipe(
        v.array(v.number()),
        v.check((values) => (values[1] ?? 0) - (values[0] ?? 0) >= 70, 'Range is too narrow.'),
      ),
    })
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const { screen, value: form } = renderWithOwner(
      () => createForm({ schema, initialInput: { range: [20, 80] }, validate: 'blur' }),
      (form) => (
        <form.Form>
          <form.Field name="range" label="Price">
            <Slider defaultValue={[20, 80]} onValueCommit={onChange} />
          </form.Field>
        </form.Form>
      ),
    )
    const [first, second] = getThumbs(screen.container)
    const outside = document.createElement('button')

    fireEvent.focus(first!, { relatedTarget: outside })
    expect(form.isTouched).toBe(true)

    fireEvent.keyDown(first!, { key: 'ArrowRight' })
    fireEvent.blur(first!, { relatedTarget: second })
    fireEvent.focus(second!, { relatedTarget: first })

    expect(screen.queryByText('Range is too narrow.')).toBeNull()

    fireEvent.blur(second!, { relatedTarget: outside })

    await waitFor(() => expect(screen.getByText('Range is too narrow.')).not.toBeNull())
    expect(onChange).toHaveBeenLastCalledWith([21, 80])
  })

  it('moves overlapping thumbs in both directions', async () => {
    const rightChange = vi.fn<(...args: Array<any>) => void>()
    const rightScreen = render(() => <Slider defaultValue={[20, 20]} onValueChange={rightChange} />)
    const rightThumbs = getThumbs(rightScreen.container)

    fireEvent.focus(rightThumbs[0] as HTMLElement)
    fireEvent.keyDown(rightThumbs[0] as HTMLElement, { key: 'ArrowRight' })

    expect(rightChange).toHaveBeenLastCalledWith([20, 21])

    const leftChange = vi.fn<(...args: Array<any>) => void>()
    const leftScreen = render(() => <Slider defaultValue={[20, 20]} onValueChange={leftChange} />)
    const leftThumbs = getThumbs(leftScreen.container)

    fireEvent.focus(leftThumbs[0] as HTMLElement)
    fireEvent.keyDown(leftThumbs[0] as HTMLElement, { key: 'ArrowLeft' })

    expect(leftChange).toHaveBeenLastCalledWith([19, 20])
  })

  it('steps exactly once when a blocked thumb forwards the key to its overlapping neighbor', () => {
    // Guards the handler order: Moraine's keydown runs first and its preventDefault must stop
    // brace-ui from also stepping the original thumb, so one key press makes exactly one change.
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <Slider defaultValue={[20, 20]} onValueChange={onValueChange} />)
    const thumbs = getThumbs(screen.container)

    fireEvent.focus(thumbs[0] as HTMLElement)
    fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'ArrowRight' })

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith([20, 21])
    expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('20')
    expect(thumbs[1]?.getAttribute('aria-valuenow')).toBe('21')
  })

  it('dragging past another thumb moves the dragged value across the range when minStepsBetweenThumbs is 0', async () => {
    const screen = render(() => <Slider defaultValue={[20, 50]} />)
    const thumbs = getThumbs(screen.container)
    const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement

    mockPointerCapture(thumbs[0] as HTMLElement)
    mockTrackRect(track)

    fireEvent.pointerDown(thumbs[0] as HTMLElement, {
      button: 0,
      pointerId: 1,
      clientX: 20,
      clientY: 0,
    })
    fireEvent.pointerMove(thumbs[0] as HTMLElement, {
      buttons: 1,
      pointerId: 1,
      clientX: 60,
      clientY: 0,
    })
    fireEvent.pointerMove(thumbs[0] as HTMLElement, {
      buttons: 1,
      pointerId: 1,
      clientX: 70,
      clientY: 0,
    })

    expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('50')
    expect(thumbs[1]?.getAttribute('aria-valuenow')).toBe('70')
    expect(document.activeElement).toBe(thumbs[1])

    fireEvent.pointerUp(thumbs[0] as HTMLElement, {
      pointerId: 1,
      clientX: 70,
      clientY: 0,
    })
  })

  it('dragging the left thumb across the right thumb keeps updating when reversing direction', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <Slider defaultValue={[20, 50]} onValueChange={onValueChange} />)
    const thumbs = getThumbs(screen.container)
    const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement

    mockPointerCapture(thumbs[0] as HTMLElement)
    mockTrackRect(track)

    fireEvent.pointerDown(thumbs[0] as HTMLElement, {
      button: 0,
      pointerId: 1,
      clientX: 20,
      clientY: 0,
    })
    fireEvent.pointerMove(thumbs[0] as HTMLElement, {
      buttons: 1,
      pointerId: 1,
      clientX: 60,
      clientY: 0,
    })

    expect(onValueChange).toHaveBeenLastCalledWith([50, 60])
    expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('50')
    expect(thumbs[1]?.getAttribute('aria-valuenow')).toBe('60')
    expect(thumbElement(thumbs[1])?.getAttribute('data-dragging')).toBe('')
    // Only the dragged thumb is marked.
    expect(thumbElement(thumbs[0])?.hasAttribute('data-dragging')).toBe(false)
    expect(document.activeElement).toBe(thumbs[1])

    fireEvent.pointerMove(thumbs[0] as HTMLElement, {
      buttons: 1,
      pointerId: 1,
      clientX: 40,
      clientY: 0,
    })

    expect(onValueChange).toHaveBeenLastCalledWith([40, 50])
    expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('40')
    expect(thumbs[1]?.getAttribute('aria-valuenow')).toBe('50')
    expect(thumbElement(thumbs[0])?.getAttribute('data-dragging')).toBe('')
    expect(document.activeElement).toBe(thumbs[0])

    fireEvent.pointerUp(thumbs[0] as HTMLElement, {
      pointerId: 1,
      clientX: 40,
      clientY: 0,
    })
  })

  it('can disable thumb crossing while dragging', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Slider defaultValue={[20, 50]} allowThumbCrossing={false} onValueChange={onValueChange} />
    ))
    const thumbs = getThumbs(screen.container)
    const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement

    mockPointerCapture(thumbs[0] as HTMLElement)
    mockTrackRect(track)

    fireEvent.pointerDown(thumbs[0] as HTMLElement, {
      button: 0,
      pointerId: 1,
      clientX: 20,
      clientY: 0,
    })
    fireEvent.pointerMove(thumbs[0] as HTMLElement, {
      buttons: 1,
      pointerId: 1,
      clientX: 60,
      clientY: 0,
    })
    fireEvent.pointerMove(thumbs[0] as HTMLElement, {
      buttons: 1,
      pointerId: 1,
      clientX: 70,
      clientY: 0,
    })

    expect(onValueChange).toHaveBeenLastCalledWith([50, 50])
    expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('50')
    expect(thumbs[1]?.getAttribute('aria-valuenow')).toBe('50')
    expect(thumbElement(thumbs[0])?.getAttribute('data-dragging')).toBe('')
    // brace focuses the pressed thumb on the next animation frame.
    await waitFor(() => expect(document.activeElement).toBe(thumbs[0]))

    fireEvent.pointerUp(thumbs[0] as HTMLElement, {
      pointerId: 1,
      clientX: 70,
      clientY: 0,
    })
  })

  it('dragging overlapping thumbs respects minStepsBetweenThumbs without moving the sibling', async () => {
    const screen = render(() => <Slider defaultValue={[20, 20]} minStepsBetweenThumbs={10} />)
    const thumbs = getThumbs(screen.container)
    const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement

    mockPointerCapture(thumbs[0] as HTMLElement)
    mockTrackRect(track)

    fireEvent.pointerDown(thumbs[0] as HTMLElement, {
      button: 0,
      pointerId: 1,
      clientX: 20,
      clientY: 0,
    })
    fireEvent.pointerMove(thumbs[0] as HTMLElement, {
      buttons: 1,
      pointerId: 1,
      clientX: 30,
      clientY: 0,
    })

    expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('10')
    expect(thumbs[1]?.getAttribute('aria-valuenow')).toBe('20')

    fireEvent.pointerUp(thumbs[0] as HTMLElement, {
      pointerId: 1,
      clientX: 30,
      clientY: 0,
    })
  })

  it('single thumb uses default aria label', () => {
    const screen = render(() => <Slider defaultValue={10} />)
    const thumbs = getThumbs(screen.container)

    expect(thumbs.length).toBe(1)
    expect(thumbs[0]?.getAttribute('aria-label')).toBe('Thumb')
  })

  it('controlled single keeps rendered value while emitting updates', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <Slider value={10} onValueChange={onValueChange} />)
    const thumbs = getThumbs(screen.container)

    expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('10')

    fireEvent.focus(thumbs[0] as HTMLElement)
    fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'ArrowRight' })

    expect(onValueChange).toHaveBeenLastCalledWith(11)
    expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('10')
  })

  it('controlled range keeps rendered value while emitting updates', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <Slider value={[20, 80]} onValueChange={onValueChange} />)
    const thumbs = getThumbs(screen.container)

    expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('20')
    expect(thumbs[1]?.getAttribute('aria-valuenow')).toBe('80')

    fireEvent.focus(thumbs[0] as HTMLElement)
    fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'ArrowRight' })

    expect(onValueChange).toHaveBeenLastCalledWith([21, 80])
    expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('20')
    expect(thumbs[1]?.getAttribute('aria-valuenow')).toBe('80')
  })

  it('controlled single keeps keyboard focus on the thumb after value updates', async () => {
    const screen = render(() => {
      const [value, setValue] = createSignal(10)

      return (
        <Slider
          value={value()}
          onValueChange={(nextValue) => {
            if (!Array.isArray(nextValue)) {
              flush(() => setValue(nextValue))
            }
          }}
        />
      )
    })

    const thumb = getThumbs(screen.container)[0] as HTMLElement
    expect(thumb.getAttribute('aria-valuenow')).toBe('10')

    thumb.focus()
    fireEvent.keyDown(thumb, { key: 'ArrowRight' })

    await waitFor(() => {
      expect(thumb.getAttribute('aria-valuenow')).toBe('11')
    })
    expect(document.activeElement).toBe(thumb)
  })

  it('controlled range keeps the moved thumb focused and styled after value updates', async () => {
    const screen = render(() => {
      const [value, setValue] = createSignal<Array<number>>([20, 80])

      return (
        <Slider
          value={value()}
          styles={{ thumb: { width: '20px' } }}
          onValueChange={(nextValue) => {
            if (Array.isArray(nextValue)) {
              flush(() => setValue(nextValue))
            }
          }}
        />
      )
    })

    const [firstThumb, secondThumb] = getThumbs(screen.container)
    expect(thumbElement(firstThumb)?.style.width).toBe('20px')

    firstThumb!.focus()
    fireEvent.keyDown(firstThumb!, { key: 'ArrowRight' })

    await waitFor(() => {
      expect(firstThumb?.getAttribute('aria-valuenow')).toBe('21')
    })
    expect(secondThumb?.getAttribute('aria-valuenow')).toBe('80')
    expect(thumbElement(firstThumb)?.style.width).toBe('20px')
    expect(thumbElement(secondThumb)?.style.width).toBe('20px')
    expect(document.activeElement).toBe(firstThumb)
  })

  it('applies class overrides for root and thumb slots', () => {
    const screen = render(() => (
      <Slider classes={{ root: 'root-override', thumb: 'thumb-override' }} />
    ))

    const root = screen.container.querySelector('[data-slot="slider"][id$="-root"]')
    const thumb = screen.container.querySelector('[data-slot="slider-thumb"]')

    expect(root?.classList.contains('root-override')).toBe(true)
    expect(thumb?.classList.contains('thumb-override')).toBe(true)
  })

  it('applies style overrides for root and thumb slots', () => {
    const screen = render(() => (
      <Slider styles={{ root: { width: '200px' }, thumb: { width: '200px' } }} />
    ))

    const root = screen.container.querySelector<HTMLElement>('[data-slot="slider"][id$="-root"]')
    const thumb = screen.container.querySelector<HTMLElement>('[data-slot="slider-thumb"]')

    expect(root?.style.width).toBe('200px')
    expect(thumb?.style.width).toBe('200px')
  })

  it('renders step markers when enabled', () => {
    const screen = render(() => <Slider markers min={0} max={10} step={2} />)

    const markers = screen.container.querySelectorAll('[data-slot="slider-marker"]')

    expect(markers).toHaveLength(4)
    expect((markers[0] as HTMLElement).style.left).toBe('20%')
  })

  it('markerIndexes is reactive when step, marker, or bounds change', async () => {
    const [step, setStep] = createSignal<number | undefined>(2)
    const [marker, setMarker] = createSignal(true)
    const [max, setMax] = createSignal(10)

    const screen = render(() => <Slider min={0} max={max()} step={step()} markers={marker()} />)

    let markers = screen.container.querySelectorAll('[data-slot="slider-marker"]')
    expect(markers).toHaveLength(4)

    flush(() => setStep(5))
    await waitFor(() => {
      markers = screen.container.querySelectorAll('[data-slot="slider-marker"]')
      expect(markers).toHaveLength(1)
      expect((markers[0] as HTMLElement).style.left).toBe('50%')
    })

    flush(() => setMax(20))
    await waitFor(() => {
      markers = screen.container.querySelectorAll('[data-slot="slider-marker"]')
      expect(markers).toHaveLength(3)
      expect((markers[0] as HTMLElement).style.left).toBe('25%')
    })

    flush(() => setMarker(false))
    await waitFor(() => {
      markers = screen.container.querySelectorAll('[data-slot="slider-marker"]')
      expect(markers).toHaveLength(0)
    })
  })

  it('createSlider.markerIndexes reacts when step increases', async () => {
    const [step, setStep] = createSignal<number | undefined>(0)
    let sliderResult!: ReturnType<typeof createSlider>

    render(() => {
      sliderResult = createSlider({
        min: 0,
        max: 100,
        get step() {
          return step()
        },
        minStepsBetweenThumbs: 0,
        allowThumbCrossing: true,
        orientation: 'horizontal',
        reversed: false,
      })
      return <div>{sliderResult.markerIndexes().join(',')}</div>
    })

    expect(sliderResult.markerIndexes()).toEqual([])

    flush(() => setStep(25))
    await waitFor(() => {
      expect(sliderResult.markerIndexes()).toEqual([1, 2, 3])
    })

    flush(() => setStep(50))
    await waitFor(() => {
      expect(sliderResult.markerIndexes()).toEqual([1])
    })

    flush(() => setStep(10))
    await waitFor(() => {
      expect(sliderResult.markerIndexes()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    })
  })

  it('keeps dragging state on the root and active thumb', () => {
    const screen = render(() => <Slider defaultValue={20} />)
    const thumb = getThumbs(screen.container)[0] as HTMLElement
    const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement
    const range = screen.container.querySelector('[data-slot="slider-range"]') as HTMLElement
    const root = screen.container.querySelector('[data-slot="slider"]') as HTMLElement
    mockPointerCapture(thumb)
    mockTrackRect(track)

    expect(track.getAttribute('data-dragging')).toBeNull()
    expect(range.getAttribute('data-dragging')).toBeNull()

    fireEvent.pointerDown(thumb, {
      button: 0,
      pointerId: 1,
      clientX: 20,
      clientY: 0,
    })

    expect(root.getAttribute('data-dragging')).toBe('')
    expect(thumbElement(thumb)?.getAttribute('data-dragging')).toBe('')
    expect(range.getAttribute('data-dragging')).toBeNull()

    fireEvent.pointerUp(thumb, {
      pointerId: 1,
      clientX: 20,
      clientY: 0,
    })

    expect(track.getAttribute('data-dragging')).toBeNull()
    expect(range.getAttribute('data-dragging')).toBeNull()
    expect(root.getAttribute('data-dragging')).toBeNull()
    expect(thumbElement(thumb)?.getAttribute('data-dragging')).toBeNull()
  })

  describe('commit semantics', () => {
    it('keyboard changes commit on keydown (brace-ui)', async () => {
      const onValueChange = vi.fn<(...args: Array<any>) => void>()
      const onChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <Slider defaultValue={50} onValueChange={onValueChange} onValueCommit={onChange} />
      ))
      const thumb = getThumbs(screen.container)[0] as HTMLElement

      fireEvent.focus(thumb)
      fireEvent.keyDown(thumb, { key: 'ArrowRight' })

      expect(onValueChange).toHaveBeenLastCalledWith(51)
      expect(onChange).toHaveBeenLastCalledWith(51)
      expect(onChange).toHaveBeenCalledTimes(1)

      fireEvent.keyUp(thumb, { key: 'ArrowRight' })

      expect(onChange).toHaveBeenCalledTimes(1)
    })

    it('home key commits on keydown', async () => {
      const onChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => <Slider defaultValue={50} onValueCommit={onChange} />)
      const thumb = getThumbs(screen.container)[0] as HTMLElement

      fireEvent.focus(thumb)
      fireEvent.keyDown(thumb, { key: 'Home' })
      expect(onChange).toHaveBeenLastCalledWith(0)
    })

    it('end key commits on keydown', async () => {
      const onChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => <Slider defaultValue={50} onValueCommit={onChange} />)
      const thumb = getThumbs(screen.container)[0] as HTMLElement

      fireEvent.focus(thumb)
      fireEvent.keyDown(thumb, { key: 'End' })
      expect(onChange).toHaveBeenLastCalledWith(100)
    })

    it('pageUp key commits on keydown', async () => {
      const onChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => <Slider defaultValue={50} onValueCommit={onChange} />)
      const thumb = getThumbs(screen.container)[0] as HTMLElement

      fireEvent.focus(thumb)
      fireEvent.keyDown(thumb, { key: 'PageUp' })
      expect(onChange).toHaveBeenCalledWith(60)
    })

    it('each keydown that changes the value commits once', async () => {
      const onChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => <Slider defaultValue={50} onValueCommit={onChange} />)
      const thumb = getThumbs(screen.container)[0] as HTMLElement

      fireEvent.focus(thumb)
      fireEvent.keyDown(thumb, { key: 'ArrowRight' })
      fireEvent.keyUp(thumb, { key: 'ArrowRight' })
      fireEvent.keyDown(thumb, { key: 'ArrowRight' })
      fireEvent.keyUp(thumb, { key: 'ArrowRight' })

      expect(onChange).toHaveBeenCalledTimes(2)
      expect(onChange).toHaveBeenNthCalledWith(1, 51)
      expect(onChange).toHaveBeenNthCalledWith(2, 52)
    })

    it('blur does not commit again after a keyboard commit', async () => {
      const onChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => <Slider defaultValue={50} onValueCommit={onChange} />)
      const thumb = getThumbs(screen.container)[0] as HTMLElement

      fireEvent.focus(thumb)
      fireEvent.keyDown(thumb, { key: 'ArrowRight' })

      fireEvent.blur(thumb)

      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenLastCalledWith(51)
    })
  })

  describe('multi-thumb keyboard edge cases', () => {
    it('home moves current thumb to its minimum boundary, not global min', async () => {
      const onChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <Slider
          defaultValue={[20, 80]}
          minStepsBetweenThumbs={10}
          allowThumbCrossing={false}
          onValueCommit={onChange}
        />
      ))
      const thumbs = getThumbs(screen.container)

      fireEvent.focus(thumbs[1] as HTMLElement)
      fireEvent.keyDown(thumbs[1] as HTMLElement, { key: 'Home' })
      fireEvent.keyUp(thumbs[1] as HTMLElement, { key: 'Home' })

      await waitFor(() => {
        expect(onChange).toHaveBeenLastCalledWith([20, 30])
      })
    })

    it('end moves current thumb to its maximum boundary, not global max', async () => {
      const onChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <Slider
          defaultValue={[20, 80]}
          minStepsBetweenThumbs={10}
          allowThumbCrossing={false}
          onValueCommit={onChange}
        />
      ))
      const thumbs = getThumbs(screen.container)

      fireEvent.focus(thumbs[0] as HTMLElement)
      fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'End' })
      fireEvent.keyUp(thumbs[0] as HTMLElement, { key: 'End' })

      await waitFor(() => {
        expect(onChange).toHaveBeenLastCalledWith([70, 80])
      })
    })

    it('hands an overlapping thumb key to its neighbor without a second keydown reaching ancestors', async () => {
      const onValueChange = vi.fn<(...args: Array<any>) => void>()
      const onAncestorKeyDown = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <div onKeyDown={onAncestorKeyDown}>
          <Slider defaultValue={[50, 50]} onValueChange={onValueChange} />
        </div>
      ))
      const thumbs = getThumbs(screen.container)
      ;(thumbs[0] as HTMLElement).focus()

      // brace stops arrow keys itself; PageUp and PageDown are the keys it lets bubble.
      fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'PageUp' })

      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(onValueChange).toHaveBeenLastCalledWith([50, 60])
      expect(onAncestorKeyDown).toHaveBeenCalledTimes(1)
    })

    it('arrow key at boundary switches focus to adjacent thumb when blocked', async () => {
      const onValueChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <Slider
          defaultValue={[20, 50]}
          minStepsBetweenThumbs={0}
          allowThumbCrossing={false}
          onValueChange={onValueChange}
        />
      ))
      const thumbs = getThumbs(screen.container)

      ;(thumbs[0] as HTMLElement).focus()

      for (let i = 0; i < 30; i++) {
        fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'ArrowRight' })
      }

      expect(onValueChange).toHaveBeenLastCalledWith([50, 50])

      fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'ArrowRight' })

      expect(onValueChange).toHaveBeenLastCalledWith([50, 50])
      expect(document.activeElement).toBe(thumbs[1])
    })

    it('arrow key switches to previous thumb when blocked going left', async () => {
      const onValueChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <Slider defaultValue={[20, 50]} allowThumbCrossing={false} onValueChange={onValueChange} />
      ))
      const thumbs = getThumbs(screen.container)

      ;(thumbs[1] as HTMLElement).focus()

      for (let i = 0; i < 30; i++) {
        fireEvent.keyDown(thumbs[1] as HTMLElement, { key: 'ArrowLeft' })
      }

      expect(thumbs[1]?.getAttribute('aria-valuenow')).toBe('20')

      fireEvent.keyDown(thumbs[1] as HTMLElement, { key: 'ArrowLeft' })

      expect(onValueChange).toHaveBeenLastCalledWith([20, 20])
      expect(document.activeElement).toBe(thumbs[0])
    })

    it('arrow key does not switch thumb when allowThumbCrossing is true', async () => {
      const onValueChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <Slider defaultValue={[20, 50]} allowThumbCrossing={true} onValueChange={onValueChange} />
      ))
      const thumbs = getThumbs(screen.container)

      ;(thumbs[0] as HTMLElement).focus()

      for (let i = 0; i < 35; i++) {
        fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'ArrowRight' })
      }

      expect(onValueChange).toHaveBeenLastCalledWith([52, 53])
      expect(document.activeElement).toBe(thumbs[0])
    })

    it('arrow key does not switch thumb at global boundaries', async () => {
      const onValueChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <Slider defaultValue={[0, 50]} allowThumbCrossing={false} onValueChange={onValueChange} />
      ))
      const thumbs = getThumbs(screen.container)

      ;(thumbs[0] as HTMLElement).focus()
      fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'ArrowLeft' })

      expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('0')
      expect(onValueChange).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(thumbs[0])
    })

    it('pageUp and PageDown do not switch thumbs, only move current thumb', async () => {
      const onValueChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <Slider defaultValue={[40, 60]} allowThumbCrossing={false} onValueChange={onValueChange} />
      ))
      const thumbs = getThumbs(screen.container)

      ;(thumbs[0] as HTMLElement).focus()
      fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'PageUp' })

      expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('50')
      expect(onValueChange).toHaveBeenLastCalledWith([50, 60])
      expect(document.activeElement).toBe(thumbs[0])
    })

    it('pageUp switches focus to adjacent thumb when blocked at thumb boundary', async () => {
      const screen = render(() => <Slider defaultValue={[40, 50]} allowThumbCrossing={false} />)
      const thumbs = getThumbs(screen.container)

      ;(thumbs[0] as HTMLElement).focus()
      fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'PageUp' })

      expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('50')
      expect(document.activeElement).toBe(thumbs[0])

      fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'PageUp' })

      expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('50')
      expect(document.activeElement).toBe(thumbs[1])
    })

    it('pageDown switches focus to previous thumb when blocked at thumb boundary', async () => {
      const screen = render(() => <Slider defaultValue={[40, 50]} allowThumbCrossing={false} />)
      const thumbs = getThumbs(screen.container)

      ;(thumbs[1] as HTMLElement).focus()
      fireEvent.keyDown(thumbs[1] as HTMLElement, { key: 'PageDown' })

      expect(thumbs[1]?.getAttribute('aria-valuenow')).toBe('40')
      expect(document.activeElement).toBe(thumbs[1])

      fireEvent.keyDown(thumbs[1] as HTMLElement, { key: 'PageDown' })

      expect(thumbs[1]?.getAttribute('aria-valuenow')).toBe('40')
      expect(document.activeElement).toBe(thumbs[0])
    })

    it('blur during programmatic focus shift does not double-commit', async () => {
      const onChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <Slider defaultValue={[20, 50]} allowThumbCrossing={false} onValueCommit={onChange} />
      ))
      const thumbs = getThumbs(screen.container)

      ;(thumbs[0] as HTMLElement).focus()

      for (let i = 0; i < 30; i++) {
        fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'ArrowRight' })
      }
      fireEvent.keyUp(thumbs[0] as HTMLElement, { key: 'ArrowRight' })

      const commitsBefore = onChange.mock.calls.length

      fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'ArrowRight' })

      expect(document.activeElement).toBe(thumbs[1])
      expect(onChange).toHaveBeenCalledTimes(commitsBefore)
    })

    it('minStepsBetweenThumbs prevents move and switches focus', async () => {
      const screen = render(() => (
        <Slider defaultValue={[20, 30]} minStepsBetweenThumbs={10} allowThumbCrossing={false} />
      ))
      const thumbs = getThumbs(screen.container)

      ;(thumbs[0] as HTMLElement).focus()

      fireEvent.keyDown(thumbs[0] as HTMLElement, { key: 'ArrowRight' })

      expect(thumbs[0]?.getAttribute('aria-valuenow')).toBe('20')
      expect(document.activeElement).toBe(thumbs[1])
    })
  })

  describe('pointer commit semantics', () => {
    it('pointer drag emits live updates but commits only on release', async () => {
      const onValueChange = vi.fn<(...args: Array<any>) => void>()
      const onChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <Slider defaultValue={20} onValueChange={onValueChange} onValueCommit={onChange} />
      ))
      const thumb = getThumbs(screen.container)[0] as HTMLElement
      const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement

      mockPointerCapture(thumb)
      mockTrackRect(track)

      fireEvent.pointerDown(thumb, {
        button: 0,
        pointerId: 1,
        clientX: 20,
        clientY: 0,
      })
      fireEvent.pointerMove(thumb, { buttons: 1, pointerId: 1, clientX: 40, clientY: 0 })
      fireEvent.pointerMove(thumb, { buttons: 1, pointerId: 1, clientX: 60, clientY: 0 })

      expect(onValueChange).toHaveBeenCalled()
      expect(onChange).not.toHaveBeenCalled()

      fireEvent.pointerUp(thumb, {
        pointerId: 1,
        clientX: 60,
        clientY: 0,
      })

      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenLastCalledWith(60)
    })

    it('a track press focuses the last thumb in a tie and drags it', async () => {
      const screen = render(() => <Slider defaultValue={[20, 20]} />)
      const thumbs = getThumbs(screen.container)
      const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement

      mockPointerCapture(track)
      mockTrackRect(track)

      thumbs[0]!.focus()
      expect(document.activeElement).toBe(thumbs[0])
      fireEvent.pointerDown(track, {
        button: 0,
        pointerId: 1,
        clientX: 20,
        clientY: 0,
      })

      await waitFor(() => expect(document.activeElement).toBe(thumbs[1]))
      fireEvent.pointerMove(track, { buttons: 1, clientX: 40, pointerId: 1 })
      fireEvent.pointerUp(track, { clientX: 40, pointerId: 1 })
      expect(getInputs(screen.container).map((input) => input.value)).toEqual(['20', '40'])
    })

    it('pointer cancel commits pending drag values', async () => {
      const onChange = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => <Slider defaultValue={20} onValueCommit={onChange} />)
      const thumb = getThumbs(screen.container)[0] as HTMLElement
      const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement

      mockPointerCapture(thumb)
      mockTrackRect(track)

      fireEvent.pointerDown(thumb, {
        button: 0,
        pointerId: 1,
        clientX: 20,
        clientY: 0,
      })
      fireEvent.pointerMove(thumb, { buttons: 1, pointerId: 1, clientX: 45, clientY: 0 })

      expect(onChange).not.toHaveBeenCalled()

      fireEvent.pointerCancel(thumb, {
        pointerId: 1,
        clientX: 45,
        clientY: 0,
      })

      expect(onChange).toHaveBeenLastCalledWith(45)
    })
  })

  it('normalizes initial scalar and range values before rendering', () => {
    const scalar = render(() => <Slider min={20} max={40} defaultValue={5} />)
    const range = render(() => <Slider min={20} max={40} defaultValue={[41, Number.NaN, 19]} />)

    expect(getThumbs(scalar.container).map((thumb) => thumb.getAttribute('aria-valuenow'))).toEqual(
      ['20'],
    )
    expect(getThumbs(range.container).map((thumb) => thumb.getAttribute('aria-valuenow'))).toEqual([
      '20',
      '20',
      '40',
    ])
  })

  it.each([
    ['equal bounds', 10, 10],
    ['reversed bounds', 10, 0],
    ['non-finite minimum', Number.NaN, 10],
    ['non-finite maximum', 0, Number.POSITIVE_INFINITY],
  ])('rejects %s', (_name, min, max) => {
    expect(() => render(() => <Slider min={min} max={max} />)).toThrow(
      'Slider `max` must be a finite number greater than `min`.',
    )
  })

  it('commits a keyboard change on keydown before a later controlled update', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const [value, setValue] = createSignal(20)
    const screen = render(() => (
      <Slider value={value()} onValueCommit={onChange} onValueChange={onValueChange} />
    ))
    const thumb = getThumbs(screen.container)[0] as HTMLElement

    fireEvent.keyDown(thumb, { key: 'ArrowRight' })
    expect(onValueChange).toHaveBeenCalledWith(21)
    expect(onChange).toHaveBeenCalledTimes(1)

    flush(() => setValue(60))
    await waitFor(() => expect(thumb.getAttribute('aria-valuenow')).toBe('60'))
    fireEvent.keyUp(thumb, { key: 'ArrowRight' })

    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('drops stale pointer pending values after a controlled update', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const [value, setValue] = createSignal(20)
    const screen = render(() => <Slider value={value()} onValueCommit={onChange} />)
    const thumb = getThumbs(screen.container)[0] as HTMLElement
    const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement
    mockPointerCapture(thumb)
    mockTrackRect(track)

    fireEvent.pointerDown(thumb, { button: 0, clientX: 20, pointerId: 1 })
    fireEvent.pointerMove(thumb, { buttons: 1, clientX: 40, pointerId: 1 })
    flush(() => setValue(60))
    await waitFor(() => expect(thumb.getAttribute('aria-valuenow')).toBe('60'))
    fireEvent.pointerUp(thumb, { clientX: 40, pointerId: 1 })

    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not emit input or commit callbacks for boundary no-ops', async () => {
    const onChange = vi.fn<(...args: Array<any>) => void>()
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Slider defaultValue={100} onValueCommit={onChange} onValueChange={onValueChange} />
    ))
    const thumb = getThumbs(screen.container)[0] as HTMLElement

    fireEvent.keyDown(thumb, { key: 'ArrowRight' })
    fireEvent.keyUp(thumb, { key: 'ArrowRight' })

    expect(onValueChange).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('restores uncontrolled values and repeated-name form data on reset', async () => {
    const screen = render(() => (
      <form>
        <Slider name="range" defaultValue={[20, 80]} />
      </form>
    ))
    const form = screen.container.querySelector('form') as HTMLFormElement
    const firstThumb = getThumbs(screen.container)[0] as HTMLElement

    firstThumb.focus()
    fireEvent.keyDown(firstThumb, { key: 'ArrowRight' })
    fireEvent.keyUp(firstThumb, { key: 'ArrowRight' })
    expect(new FormData(form).getAll('range')).toEqual(['21', '80'])

    form.reset()
    await waitFor(() => expect(new FormData(form).getAll('range')).toEqual(['20', '80']))
    expect(getThumbs(screen.container).map((thumb) => thumb.getAttribute('aria-valuenow'))).toEqual(
      ['20', '80'],
    )
  })

  it('preserves the current value when native reset is canceled', async () => {
    const screen = render(() => (
      <form onReset={(event) => event.preventDefault()}>
        <Slider name="volume" defaultValue={20} />
      </form>
    ))
    const form = screen.container.querySelector('form') as HTMLFormElement
    const thumb = getThumbs(screen.container)[0] as HTMLElement

    fireEvent.keyDown(thumb, { key: 'ArrowRight' })
    fireEvent.keyUp(thumb, { key: 'ArrowRight' })
    form.reset()
    await Promise.resolve()

    expect(thumb.getAttribute('aria-valuenow')).toBe('21')
    expect(new FormData(form).get('volume')).toBe('21')
  })

  it('releases an owned pointer capture when unmounted', async () => {
    const screen = render(() => <Slider defaultValue={20} />)
    const thumb = getThumbs(screen.container)[0] as HTMLElement
    const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement
    // brace captures the pointer on the control that wraps the track and thumbs.
    const control = track.parentElement!
    mockPointerCapture(thumb)
    mockTrackRect(track)

    fireEvent.pointerDown(thumb, { button: 0, clientX: 20, pointerId: 7 })
    expect(control.hasPointerCapture(7)).toBe(true)

    screen.unmount()

    expect(control.hasPointerCapture(7)).toBe(false)
  })

  it('renders children inside slider root', () => {
    const screen = render(() => (
      <Slider defaultValue={20}>
        <span data-testid="slider-child">Custom Child</span>
      </Slider>
    ))

    expect(screen.getByTestId('slider-child')).not.toBeNull()
  })

  it('reflects data-dragging on root during pointer interaction', () => {
    const screen = render(() => <Slider defaultValue={20} />)
    const root = screen.container.querySelector('[data-slot="slider"]') as HTMLElement
    const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement
    mockPointerCapture(track)
    // brace ignores presses on a control without size, which is all jsdom reports.
    mockTrackRect(track)

    expect(root.hasAttribute('data-dragging')).toBe(false)
    fireEvent.pointerDown(track, { button: 0, clientX: 50, pointerId: 1 })
    expect(root.hasAttribute('data-dragging')).toBe(true)
    fireEvent.pointerUp(track, { button: 0, pointerId: 1 })
    expect(root.hasAttribute('data-dragging')).toBe(false)
  })
})

it.each([
  ['sm', '4px', '12px'],
  ['md', '5px', '15px'],
  ['lg', '6px', '18px'],
] as const)('outputs theme dimensions on the root for %s', (size, thickness, thumbSize) => {
  const screen = render(() => <Slider size={size} />)
  const root = screen.container.querySelector<HTMLElement>('[data-slot="slider"]')!
  const track = screen.container.querySelector<HTMLElement>('[data-slot="slider-track"]')!
  expect(root.style.getPropertyValue('--s-size')).toBe(thickness)
  expect(root.style.getPropertyValue('--s-thumb-size')).toBe(thumbSize)
  expect(track.style.getPropertyValue('--s-size')).toBe('')
})

it('updates thumb dimensions with size and accepts an independent override', () => {
  const [size, setSize] = createSignal<'sm' | 'md' | 'lg'>('sm')
  const [thumbSize, setThumbSize] = createSignal<string>()
  const screen = render(() => (
    <Slider
      size={size()}
      style={{ '--s-size': '8px', ...(thumbSize() ? { '--s-thumb-size': thumbSize() } : {}) }}
    />
  ))
  const root = screen.container.querySelector<HTMLElement>('[data-slot="slider"]')!
  expect(root.style.getPropertyValue('--s-thumb-size')).toBe('12px')
  flush(() => setSize('md'))
  expect(root.style.getPropertyValue('--s-thumb-size')).toBe('15px')
  flush(() => setSize('lg'))
  expect(root.style.getPropertyValue('--s-thumb-size')).toBe('18px')
  flush(() => setThumbSize('22px'))
  expect(root.style.getPropertyValue('--s-thumb-size')).toBe('22px')
  expect(root.style.getPropertyValue('--s-size')).toBe('8px')
  flush(() => setThumbSize(undefined))
  expect(root.style.getPropertyValue('--s-thumb-size')).toBe('18px')
})

it('createSlider works standalone with minimal options', () => {
  createRoot((dispose) => {
    const slider = createSlider({ value: 40 })

    expect(slider.currentValues()).toEqual([40])
    expect(slider.dragging()).toBe(false)
    expect(slider.getThumbMinValue(0)).toBe(0)
    expect(slider.getThumbMaxValue(0)).toBe(100)
    dispose()
  })
})

it('renders static children and live state children inside the root', () => {
  const screen = render(() => (
    <>
      <Slider defaultValue={30}>
        <span data-testid="static">Static</span>
      </Slider>
      <Slider min={0} max={200} defaultValue={[50, 150]}>
        {(state) => (
          <output data-testid="state">
            {state.value.join('-')}|{state.values.join(',')}|{state.percentages.join(',')}|
            {String(state.dragging)}
          </output>
        )}
      </Slider>
    </>
  ))
  const roots = screen.container.querySelectorAll('[data-slot="slider"]')
  expect(roots[0]?.contains(screen.getByTestId('static'))).toBe(true)

  const output = screen.getByTestId('state')
  expect(roots[1]?.contains(output)).toBe(true)
  expect(output.textContent).toBe('50-150|50,150|0.25,0.75|false')

  const thumb = getThumbs(roots[1] as HTMLElement)[0]!
  fireEvent.keyDown(thumb, { key: 'End' })
  expect(output.textContent).toBe('150-150|150,150|0.75,0.75|false')
})

it('marks step markers inside the selected range as active', () => {
  const [value, setValue] = createSignal(0.6)
  const screen = render(() => (
    <>
      <Slider data-testid="single" value={value()} min={0} max={1} step={0.1} markers />
      <Slider data-testid="range" defaultValue={[20, 60]} step={20} markers />
    </>
  ))
  const activeOf = (testId: string) =>
    Array.from(
      screen.getByTestId(testId).querySelectorAll<HTMLElement>('[data-slot="slider-marker"]'),
    ).map((marker) => marker.hasAttribute('data-active'))

  // Markers sit at 0.1 to 0.9; 0.6 is included despite 0.1 * 6 float error.
  expect(activeOf('single')).toEqual([true, true, true, true, true, true, false, false, false])
  expect(activeOf('range')).toEqual([true, true, true, false])

  flush(() => setValue(0.15))
  expect(activeOf('single')).toEqual([true, false, false, false, false, false, false, false, false])
})

it('moves focus to the thumb nearest a pointer press', async () => {
  const screen = render(() => <Slider defaultValue={[20, 80]} step={10} />)
  const track = screen.container.querySelector('[data-slot="slider-track"]') as HTMLElement
  const thumbs = getThumbs(screen.container)
  mockPointerCapture(track)
  mockTrackRect(track)
  for (const thumb of thumbs) {
    mockPointerCapture(thumb)
  }

  fireEvent.pointerDown(track, { button: 0, clientX: 30, pointerId: 1 })
  fireEvent.pointerUp(track, { button: 0, pointerId: 1 })
  // brace focuses the pressed thumb on the next animation frame.
  await waitFor(() => expect(document.activeElement).toBe(thumbs[0]))

  fireEvent.pointerDown(thumbs[1]!, { button: 0, clientX: 80, pointerId: 2 })
  fireEvent.pointerUp(thumbs[1]!, { button: 0, pointerId: 2 })
  await waitFor(() => expect(document.activeElement).toBe(thumbs[1]))
})

it('draws markers at a numeric interval without changing snapping', () => {
  const screen = render(() => (
    <>
      <Slider data-testid="no-step" defaultValue={40} markers={25} />
      <Slider data-testid="with-step" defaultValue={40} step={10} markers={25} />
      <Slider data-testid="uneven" defaultValue={0} max={105} markers={10} />
      <Slider data-testid="float" defaultValue={0} max={0.3} markers={0.1} />
    </>
  ))
  const positions = (testId: string) =>
    Array.from(
      screen.getByTestId(testId).querySelectorAll<HTMLElement>('[data-slot="slider-marker"]'),
    ).map((marker) => marker.style.left)

  expect(positions('no-step')).toEqual(['25%', '50%', '75%'])
  expect(positions('with-step')).toEqual(['25%', '50%', '75%'])
  // The last marker before max is kept when the range is not a multiple of the interval.
  expect(positions('uneven')).toHaveLength(10)
  expect(positions('float')).toHaveLength(2)

  const thumb = getThumbs(screen.getByTestId('with-step'))[0]!
  fireEvent.keyDown(thumb, { key: 'ArrowRight' })
  expect(thumb.getAttribute('aria-valuenow')).toBe('50')
})

it('maps Slider presses to the control even when the track has a decorative border', () => {
  const screen = render(() => (
    <Slider defaultValue={0} styles={{ track: { 'border-left': '20px solid transparent' } }} />
  ))
  const track = screen.container.querySelector<HTMLElement>('[data-slot="slider-track"]')!
  mockPointerCapture(track)
  mockTrackRect(track)
  fireEvent.pointerDown(track, { button: 0, clientX: 60, pointerId: 1 })
  expect(getInputs(screen.container)[0]!.value).toBe('60')
  fireEvent.pointerUp(track, { clientX: 60, pointerId: 1 })
})

it('maps createSlider pointer positions onto the track padding box', () => {
  const onValueChange = vi.fn<(value: number) => void>()
  const screen = render(() => {
    const slider = createSlider<number>({ defaultValue: 0 }, { onValueInput: onValueChange })
    return (
      <div
        ref={slider.setTrackRef}
        style={{ 'border-left': '20px solid transparent' }}
        onPointerDown={slider.onTrackPointerDown}
        onPointerMove={slider.onTrackPointerMove}
        onPointerUp={slider.onTrackPointerUp}
      />
    )
  })
  const track = screen.container.firstElementChild as HTMLElement
  mockPointerCapture(track)
  Object.defineProperty(track, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({ left: 0, top: 0, right: 120, bottom: 10, width: 120, height: 10, x: 0, y: 0 }),
  })

  // The 20px border is excluded, so the remaining 100px span 0 to 100.
  fireEvent.pointerDown(track, { button: 0, clientX: 70, pointerId: 1 })
  expect(onValueChange).toHaveBeenLastCalledWith(50)
  fireEvent.pointerMove(track, { buttons: 1, clientX: 10, pointerId: 1 })
  expect(onValueChange).toHaveBeenLastCalledWith(0)
  fireEvent.pointerUp(track, { button: 0, pointerId: 1 })
})

function query<T extends HTMLElement = HTMLElement>(container: HTMLElement, selector: string): T {
  return container.querySelector<T>(selector)!
}

function queryAll<T extends HTMLElement = HTMLElement>(
  container: HTMLElement,
  selector: string,
): Array<T> {
  return Array.from(container.querySelectorAll<T>(selector))
}

describe('slider combined scenarios', () => {
  it('renders single slider slots, ARIA attributes, and swipe-ignore data attribute', () => {
    const screen = render(() => <Slider defaultValue={40} min={0} max={100} aria-label="Volume" />)

    const root = query(screen.container, '[data-slot="slider"]')
    const track = query(screen.container, '[data-slot="slider-track"]')
    const range = query(screen.container, '[data-slot="slider-range"]')
    const thumb = query(screen.container, '[data-slot="slider-thumb"]')
    const input = getInputs(screen.container)[0]!

    expect(root.dataset.orientation).toBe('horizontal')
    expect(root.dataset.swipeIgnore).toBe('x')
    expect(root.hasAttribute('data-multiple')).toBe(false)
    expect(track).toBeTruthy()
    expect(range.hasAttribute('data-empty')).toBe(false)
    expect(range.style.width).toBe('40%')
    expect(thumb).toBeTruthy()
    expect(input.getAttribute('aria-valuenow')).toBe('40')
    expect(input.getAttribute('aria-valuemin')).toBe('0')
    expect(input.getAttribute('aria-valuemax')).toBe('100')
  })

  it('marks range as data-empty when single value equals min', () => {
    const screen = render(() => <Slider defaultValue={10} min={10} max={50} aria-label="Min" />)

    const range = query(screen.container, '[data-slot="slider-range"]')
    expect(range.hasAttribute('data-empty')).toBe(true)
  })

  it('renders range slider with multiple thumbs and data-multiple attribute', () => {
    const screen = render(() => (
      <Slider defaultValue={[20, 80]} min={0} max={100} aria-label="Price range" />
    ))

    const root = query(screen.container, '[data-slot="slider"]')
    const range = query(screen.container, '[data-slot="slider-range"]')
    const thumbs = queryAll(screen.container, '[data-slot="slider-thumb"]')
    const inputs = getInputs(screen.container)

    expect(root.hasAttribute('data-multiple')).toBe(true)
    expect(range.hasAttribute('data-multiple')).toBe(true)
    expect(thumbs).toHaveLength(2)
    expect(inputs).toHaveLength(2)
    expect(inputs[0]!.getAttribute('aria-valuenow')).toBe('20')
    expect(inputs[1]!.getAttribute('aria-valuenow')).toBe('80')
    expect(inputs[0]!.getAttribute('aria-label')).toBe('Thumb 1 of 2')
    expect(inputs[1]!.getAttribute('aria-label')).toBe('Thumb 2 of 2')
  })

  it('updates uncontrolled value via keyboard and fires onValueChange and onValueCommit', () => {
    const onValueChange = vi.fn<(value: number) => void>()
    const onValueCommit = vi.fn<(value: number) => void>()
    const screen = render(() => (
      <Slider
        defaultValue={50}
        min={0}
        max={100}
        step={5}
        onValueChange={onValueChange}
        onValueCommit={onValueCommit}
        aria-label="Volume"
      />
    ))

    const input = getInputs(screen.container)[0]!
    fireEvent.keyDown(input, { key: 'ArrowRight' })
    expect(onValueChange).toHaveBeenLastCalledWith(55)
    expect(onValueCommit).toHaveBeenLastCalledWith(55)
    expect(input.getAttribute('aria-valuenow')).toBe('55')

    fireEvent.keyDown(input, { key: 'ArrowRight' })
    expect(onValueChange).toHaveBeenLastCalledWith(60)
    expect(onValueCommit).toHaveBeenCalledTimes(2)

    fireEvent.keyUp(input, { key: 'ArrowRight' })
    expect(onValueCommit).toHaveBeenCalledTimes(2)
    expect(onValueCommit).toHaveBeenLastCalledWith(60)

    fireEvent.keyDown(input, { key: 'Home' })
    expect(onValueChange).toHaveBeenLastCalledWith(0)
    expect(onValueCommit).toHaveBeenCalledTimes(3)

    fireEvent.keyDown(input, { key: 'End' })
    expect(onValueChange).toHaveBeenLastCalledWith(100)
    expect(onValueCommit).toHaveBeenCalledTimes(4)

    fireEvent.blur(input)
    expect(onValueCommit).toHaveBeenCalledTimes(4)
    expect(onValueCommit).toHaveBeenLastCalledWith(100)
  })

  it('supports controlled value updates', () => {
    const [value, setValue] = createSignal(25)
    const screen = render(() => (
      <Slider value={value()} onValueChange={setValue} min={0} max={100} aria-label="Controlled" />
    ))

    const input = getInputs(screen.container)[0]!
    expect(input.getAttribute('aria-valuenow')).toBe('25')

    fireEvent.keyDown(input, { key: 'ArrowRight' })
    expect(untrack(value)).toBe(26)
    expect(input.getAttribute('aria-valuenow')).toBe('26')

    setValue(75)
    flush()
    expect(input.getAttribute('aria-valuenow')).toBe('75')
  })

  it('supports vertical orientation and swipe-ignore y', () => {
    const screen = render(() => (
      <Slider defaultValue={30} orientation="vertical" aria-label="Vertical" />
    ))

    const root = query(screen.container, '[data-slot="slider"]')
    const input = getInputs(screen.container)[0]!
    expect(root.dataset.orientation).toBe('vertical')
    expect(root.dataset.swipeIgnore).toBe('y')
    expect(input.getAttribute('aria-orientation')).toBe('vertical')
  })

  it('renders markers and marks active ones for single and range sliders', () => {
    const singleScreen = render(() => (
      <Slider defaultValue={50} min={0} max={100} step={25} markers aria-label="Stepped" />
    ))

    const singleMarkers = queryAll(singleScreen.container, '[data-slot="slider-marker"]')
    expect(singleMarkers).toHaveLength(3)
    expect(singleMarkers.map((el) => el.hasAttribute('data-active'))).toEqual([true, true, false])

    const rangeScreen = render(() => (
      <Slider defaultValue={[25, 75]} min={0} max={100} markers={25} aria-label="Range stepped" />
    ))

    const rangeMarkers = queryAll(rangeScreen.container, '[data-slot="slider-marker"]')
    expect(rangeMarkers).toHaveLength(3)
    expect(rangeMarkers.map((el) => el.hasAttribute('data-active'))).toEqual([true, true, true])
  })

  it('prevents keyboard changes when disabled or readOnly', () => {
    const onChangeDisabled = vi.fn<(value: number) => void>()
    const disabledScreen = render(() => (
      <Slider defaultValue={40} disabled onValueChange={onChangeDisabled} aria-label="Disabled" />
    ))
    fireEvent.keyDown(getInputs(disabledScreen.container)[0]!, { key: 'ArrowRight' })
    expect(onChangeDisabled).not.toHaveBeenCalled()

    const onChangeReadOnly = vi.fn<(value: number) => void>()
    const readOnlyScreen = render(() => (
      <Slider defaultValue={40} readOnly onValueChange={onChangeReadOnly} aria-label="Read only" />
    ))
    fireEvent.keyDown(getInputs(readOnlyScreen.container)[0]!, { key: 'ArrowRight' })
    expect(onChangeReadOnly).not.toHaveBeenCalled()
  })

  it('formats aria-valuetext using formatOptions and custom translations', () => {
    const screen = render(() => (
      <Slider
        defaultValue={0.5}
        min={0}
        max={1}
        step={0.1}
        formatOptions={{ style: 'percent' }}
        translations={{
          thumb: ({ index }) => `Handle ${index + 1}`,
          valueText: ({ text }) => `Level ${text}`,
        }}
        aria-label="Level"
      />
    ))

    const input = getInputs(screen.container)[0]!
    expect(input.getAttribute('aria-label')).toBe('Handle 1')
    expect(input.getAttribute('aria-valuetext')).toBe('Level 50%')
  })

  it('fires onFocus and onBlur once when focus enters and leaves the slider', () => {
    const onFocus = vi.fn<(event: FocusEvent) => void>()
    const onBlur = vi.fn<(event: FocusEvent) => void>()
    const screen = render(() => (
      <Slider defaultValue={[20, 80]} onFocus={onFocus} onBlur={onBlur} aria-label="Focus range" />
    ))

    const [firstInput, secondInput] = getInputs(screen.container)
    fireEvent.focusIn(firstInput!)
    fireEvent.focus(firstInput!)
    expect(onFocus).toHaveBeenCalledTimes(1)

    // Moving focus between thumbs inside the same slider should not re-fire root blur/focus
    fireEvent.blur(firstInput!, { relatedTarget: secondInput })
    fireEvent.focus(secondInput!, { relatedTarget: firstInput })
    expect(onBlur).not.toHaveBeenCalled()
    expect(onFocus).toHaveBeenCalledTimes(1)

    fireEvent.blur(secondInput!, { relatedTarget: document.body })
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  it('integrates with Field for invalid, required, and name form submission', () => {
    const screen = render(() => (
      <form>
        <Field label="Brightness" name="brightness" error="Too low" required>
          <Slider defaultValue={65} />
        </Field>
      </form>
    ))

    const root = query(screen.container, '[data-slot="slider"]')
    const thumb = query(screen.container, '[data-slot="slider-thumb"]')
    const form = query<HTMLFormElement>(screen.container, 'form')

    expect(root.hasAttribute('data-invalid')).toBe(true)
    expect(root.hasAttribute('data-required')).toBe(true)
    expect(thumb.hasAttribute('data-invalid')).toBe(true)
    expect(thumb.hasAttribute('data-required')).toBe(true)
    expect(new FormData(form).get('brightness')).toBe('65')
  })

  it('supports children render prop, inputRef, ref, and custom classes', () => {
    let rootRef: HTMLDivElement | undefined
    let inputEl: HTMLInputElement | undefined

    const screen = render(() => (
      <Slider
        defaultValue={40}
        class="custom-slider"
        classes={{ track: 'custom-track', thumb: 'custom-thumb' }}
        ref={(el) => {
          rootRef = el
        }}
        inputRef={(el) => {
          inputEl = el
        }}
        aria-label="Custom"
      >
        {(state) => (
          <span data-testid="readout">
            {state.value}:{state.percentages[0]}:{state.startEdge}
          </span>
        )}
      </Slider>
    ))

    expect(rootRef).toBe(query(screen.container, '[data-slot="slider"]'))
    expect(inputEl).toBe(getInputs(screen.container)[0])
    expect(query(screen.container, '[data-slot="slider"]').className).toContain('custom-slider')
    expect(query(screen.container, '[data-slot="slider-track"]').className).toContain(
      'custom-track',
    )
    expect(query(screen.container, '[data-slot="slider-thumb"]').className).toContain(
      'custom-thumb',
    )
    expect(query(screen.container, '[data-testid="readout"]').textContent).toBe('40:0.4:left')
  })

  it('restores initial value and FormData on native form.reset without firing onValueChange', async () => {
    const onValueChange = vi.fn<(value: number) => void>()
    const screen = render(() => (
      <form>
        <Slider
          name="volume"
          defaultValue={30}
          min={0}
          max={100}
          step={10}
          onValueChange={onValueChange}
          aria-label="Volume"
        />
      </form>
    ))
    const form = query<HTMLFormElement>(screen.container, 'form')
    const input = getInputs(screen.container)[0]!

    fireEvent.keyDown(input, { key: 'ArrowRight' })
    expect(input.getAttribute('aria-valuenow')).toBe('40')
    expect(new FormData(form).get('volume')).toBe('40')
    onValueChange.mockClear()

    form.reset()
    await Promise.resolve()

    expect(input.getAttribute('aria-valuenow')).toBe('30')
    expect(new FormData(form).get('volume')).toBe('30')
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it('commits every keyboard change on keydown and ignores keyup, blur and canceled keydown', () => {
    const onValueChange = vi.fn<(value: number) => void>()
    const onValueCommit = vi.fn<(value: number) => void>()
    const screen = render(() => (
      <Slider
        defaultValue={20}
        step={5}
        onValueChange={onValueChange}
        onValueCommit={onValueCommit}
        aria-label="Volume"
      />
    ))
    const input = getInputs(screen.container)[0]!

    fireEvent.keyDown(input, { key: 'ArrowRight', shiftKey: true })
    expect(onValueChange).toHaveBeenLastCalledWith(30)
    expect(onValueCommit).toHaveBeenCalledTimes(1)
    expect(onValueCommit).toHaveBeenLastCalledWith(30)

    fireEvent.keyUp(input, { key: 'Shift' })
    fireEvent.keyUp(input, { key: 'ArrowRight' })
    fireEvent.blur(input)
    expect(onValueCommit).toHaveBeenCalledTimes(1)

    fireEvent.keyDown(input, { key: 'ArrowRight', repeat: true })
    expect(onValueChange).toHaveBeenLastCalledWith(35)
    expect(onValueCommit).toHaveBeenCalledTimes(2)
    expect(onValueCommit).toHaveBeenLastCalledWith(35)

    const cancelKeyDown = (e: KeyboardEvent) => e.preventDefault()
    input.addEventListener('keydown', cancelKeyDown, { once: true })
    fireEvent.keyDown(input, { key: 'ArrowRight' })
    expect(onValueChange).toHaveBeenLastCalledWith(35)
    expect(onValueCommit).toHaveBeenCalledTimes(2)
  })

  it('commits a keyboard change on keydown before a later controlled update', () => {
    const onCommit = vi.fn<(value: number) => void>()
    const onValueChange = vi.fn<(value: number) => void>()
    const [value, setValue] = createSignal(20)
    const screen = render(() => (
      <Slider value={value()} onValueCommit={onCommit} onValueChange={onValueChange} />
    ))
    const input = getInputs(screen.container)[0]!

    fireEvent.keyDown(input, { key: 'ArrowRight' })
    expect(onValueChange).toHaveBeenCalledWith(21)
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenLastCalledWith(21)

    flush(() => setValue(60))
    expect(input.getAttribute('aria-valuenow')).toBe('60')
    fireEvent.keyUp(input, { key: 'ArrowRight' })

    expect(onCommit).toHaveBeenCalledTimes(1)
  })

  it('commits each controlled keyboard step on keydown when owner synchronously accepts updates', () => {
    const onCommit = vi.fn<(value: number) => void>()
    const [value, setValue] = createSignal(20)
    const screen = render(() => (
      <Slider
        value={value()}
        onValueChange={(next) => flush(() => setValue(next))}
        onValueCommit={onCommit}
      />
    ))
    const input = getInputs(screen.container)[0]!

    fireEvent.keyDown(input, { key: 'ArrowRight' })
    expect(input.getAttribute('aria-valuenow')).toBe('21')
    expect(onCommit).toHaveBeenLastCalledWith(21)

    fireEvent.keyDown(input, { key: 'ArrowRight' })
    expect(input.getAttribute('aria-valuenow')).toBe('22')
    expect(onCommit).toHaveBeenCalledTimes(2)
    expect(onCommit).toHaveBeenLastCalledWith(22)

    fireEvent.keyUp(input, { key: 'ArrowRight' })
    expect(onCommit).toHaveBeenCalledTimes(2)
  })
})
