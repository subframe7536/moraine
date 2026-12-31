import { fireEvent, render } from '@solidjs/testing-library'
import { createSignal } from 'solid-js'
import { describe, expect, it } from 'vitest'

import type { FieldBinding, FieldBindingEvent } from '../field/field-context'
import { FieldProvider } from '../field/field-context'

import { NumberInput } from './number-input'

/** Renders the control inside a Field binding that records the events it receives, in order. */
function renderWithBinding(control: () => any) {
  const events: Array<FieldBindingEvent> = []
  const [value, setValue] = createSignal<unknown>(undefined)
  const binding: FieldBinding = {
    name: 'quantity',
    get value() {
      return value()
    },
    setValue: (next) => setValue(() => next),
    emit: (type) => {
      events.push(type)
    },
  }
  const screen = render(() => <FieldProvider value={{ binding }}>{control()}</FieldProvider>)
  const spinbutton = screen.getByRole<HTMLInputElement>('spinbutton')
  events.length = 0
  return { events, spinbutton }
}

describe('number-input field events', () => {
  it('emits input before change, once per step, when uncontrolled', () => {
    const { events, spinbutton } = renderWithBinding(() => <NumberInput defaultValue={5} />)

    fireEvent.keyDown(spinbutton, { key: 'ArrowUp' })

    expect(events).toEqual(['input', 'change'])
  })

  it('emits input before change, once per step, when controlled', () => {
    const [value, setValue] = createSignal<number | null>(5)
    const { events, spinbutton } = renderWithBinding(() => (
      <NumberInput value={value()} onValueChange={setValue} />
    ))

    fireEvent.keyDown(spinbutton, { key: 'ArrowUp' })

    expect(events).toEqual(['input', 'change'])
  })

  it('emits one change when Enter commits a trailing-decimal value, then none on blur', () => {
    const [value, setValue] = createSignal<number | null>(5)
    const { events, spinbutton } = renderWithBinding(() => (
      <NumberInput value={value()} onValueChange={setValue} />
    ))

    fireEvent.input(spinbutton, { target: { value: '7.' } })
    expect(events).toEqual([])
    fireEvent.keyDown(spinbutton, { key: 'Enter' })
    expect(events).toEqual(['input', 'change'])

    fireEvent.blur(spinbutton)
    expect(events.filter((type) => type === 'change')).toHaveLength(1)
  })

  it('emits change when Enter commits typed text of a controlled value', () => {
    const [value, setValue] = createSignal<number | null>(5)
    const { events, spinbutton } = renderWithBinding(() => (
      <NumberInput value={value()} onValueChange={setValue} />
    ))

    fireEvent.input(spinbutton, { target: { value: '7' } })
    expect(events).toEqual(['input'])
    fireEvent.keyDown(spinbutton, { key: 'Enter' })

    expect(events.at(-1)).toBe('change')
    expect(events.filter((type) => type === 'change')).toHaveLength(1)
  })

  it('does not emit change for an Enter that commits nothing', () => {
    const { events, spinbutton } = renderWithBinding(() => <NumberInput defaultValue={5} />)

    fireEvent.keyDown(spinbutton, { key: 'Enter' })

    expect(events).toEqual([])
  })
})
