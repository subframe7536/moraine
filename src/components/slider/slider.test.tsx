import { fireEvent, render } from '@solidjs/testing-library'
import { createSignal, flush, untrack } from 'solid-js'
import { describe, expect, it, vi } from 'vitest'

import { Field } from '../field'

import { Slider } from './slider'

function query<T extends HTMLElement = HTMLElement>(container: HTMLElement, selector: string): T {
  return container.querySelector<T>(selector)!
}

function queryAll<T extends HTMLElement = HTMLElement>(
  container: HTMLElement,
  selector: string,
): Array<T> {
  return Array.from(container.querySelectorAll<T>(selector))
}

function getInputs(container: HTMLElement): Array<HTMLInputElement> {
  return queryAll<HTMLInputElement>(container, 'input[type="range"]')
}

describe('slider', () => {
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
    expect(onValueCommit).not.toHaveBeenCalled()
    expect(input.getAttribute('aria-valuenow')).toBe('55')

    fireEvent.keyDown(input, { key: 'ArrowRight' })
    expect(onValueChange).toHaveBeenLastCalledWith(60)
    expect(onValueCommit).not.toHaveBeenCalled()

    fireEvent.keyUp(input, { key: 'ArrowRight' })
    expect(onValueCommit).toHaveBeenCalledTimes(1)
    expect(onValueCommit).toHaveBeenLastCalledWith(60)

    fireEvent.keyDown(input, { key: 'Home' })
    expect(onValueChange).toHaveBeenLastCalledWith(0)
    expect(onValueCommit).toHaveBeenCalledTimes(1)

    fireEvent.keyDown(input, { key: 'End' })
    expect(onValueChange).toHaveBeenLastCalledWith(100)
    expect(onValueCommit).toHaveBeenCalledTimes(1)

    fireEvent.blur(input)
    expect(onValueCommit).toHaveBeenCalledTimes(2)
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

  it('commits keyboard sequence only on navigation keyup or blur, ignoring Shift keyup and canceled keyup', () => {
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

    // Press ArrowRight with Shift, then release Shift first — must NOT commit yet
    fireEvent.keyDown(input, { key: 'ArrowRight', shiftKey: true })
    expect(onValueChange).toHaveBeenLastCalledWith(30)
    fireEvent.keyUp(input, { key: 'Shift' })
    expect(onValueCommit).not.toHaveBeenCalled()

    // Repeat ArrowRight — still no commit until navigation keyup
    fireEvent.keyDown(input, { key: 'ArrowRight', repeat: true })
    expect(onValueChange).toHaveBeenLastCalledWith(35)
    expect(onValueCommit).not.toHaveBeenCalled()

    // Canceled navigation keyup must NOT commit
    const cancelOnce = (e: KeyboardEvent) => e.preventDefault()
    input.addEventListener('keyup', cancelOnce, { once: true })
    fireEvent.keyUp(input, { key: 'ArrowRight' })
    expect(onValueCommit).not.toHaveBeenCalled()

    // Uncanceled navigation keyup commits once with latest value
    fireEvent.keyUp(input, { key: 'ArrowRight' })
    expect(onValueCommit).toHaveBeenCalledTimes(1)
    expect(onValueCommit).toHaveBeenLastCalledWith(35)

    // Subsequent keyup or blur does not double-commit
    fireEvent.keyUp(input, { key: 'ArrowRight' })
    fireEvent.blur(input)
    expect(onValueCommit).toHaveBeenCalledTimes(1)

    // Canceled navigation keydown must not change or schedule a commit
    const cancelKeyDown = (e: KeyboardEvent) => e.preventDefault()
    input.addEventListener('keydown', cancelKeyDown, { once: true })
    fireEvent.keyDown(input, { key: 'ArrowRight' })
    fireEvent.keyUp(input, { key: 'ArrowRight' })
    fireEvent.blur(input)
    expect(onValueChange).toHaveBeenLastCalledWith(35)
    expect(onValueCommit).toHaveBeenCalledTimes(1)
  })

  it('drops stale keyboard pending values after a controlled update', () => {
    const onCommit = vi.fn<(value: number) => void>()
    const onValueChange = vi.fn<(value: number) => void>()
    const [value, setValue] = createSignal(20)
    const screen = render(() => (
      <Slider value={value()} onValueCommit={onCommit} onValueChange={onValueChange} />
    ))
    const input = getInputs(screen.container)[0]!

    fireEvent.keyDown(input, { key: 'ArrowRight' })
    expect(onValueChange).toHaveBeenCalledWith(21)

    flush(() => setValue(60))
    expect(input.getAttribute('aria-valuenow')).toBe('60')
    fireEvent.keyUp(input, { key: 'ArrowRight' })

    expect(onCommit).not.toHaveBeenCalled()
  })

  it('commits the latest controlled value on keyup when owner synchronously accepts interactive updates', () => {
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
    expect(onCommit).not.toHaveBeenCalled()

    fireEvent.keyDown(input, { key: 'ArrowRight' })
    expect(input.getAttribute('aria-valuenow')).toBe('22')
    expect(onCommit).not.toHaveBeenCalled()

    fireEvent.keyUp(input, { key: 'ArrowRight' })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenLastCalledWith(22)
  })
})
