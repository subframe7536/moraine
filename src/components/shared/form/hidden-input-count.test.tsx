import { fireEvent, render, within } from '@solidjs/testing-library'
import type { JSX } from '@solidjs/web'
import { createSignal, flush } from 'solid-js'
import { describe, expect, it } from 'vitest'

import { CheckboxGroup } from '../../checkbox-group/checkbox-group'
import { Checkbox } from '../../checkbox/checkbox'
import { Combobox } from '../../combobox/combobox'
import { FieldProvider } from '../../field/field-context'
import { FileUpload } from '../../file-upload/file-upload'
import { MultiSelect } from '../../multi-select/multi-select'
import { NumberInput } from '../../number-input/number-input'
import { PinInput } from '../../pin-input/pin-input'
import { RadioGroup } from '../../radio-group/radio-group'
import { Select } from '../../select/select'
import { Slider } from '../../slider/slider'
import { Switch } from '../../switch/switch'

const ITEMS = ['a', 'b']

/**
 * Count native controls separately from MultiSelect's per-value submission inputs.
 */
const CASES: Array<[name: string, render: () => JSX.Element, selector: string, count: number]> = [
  ['Checkbox', () => <Checkbox name="f" label="x" />, 'input[type="checkbox"]', 1],
  ['Switch', () => <Switch name="f" label="x" />, 'input[type="checkbox"]', 1],
  ['RadioGroup', () => <RadioGroup name="f" items={ITEMS} />, 'input[type="radio"]', 2],
  ['CheckboxGroup', () => <CheckboxGroup name="f" items={ITEMS} />, 'input[type="checkbox"]', 2],
  ['NumberInput', () => <NumberInput name="f" />, 'input[aria-hidden="true"]', 1],
  ['Slider', () => <Slider name="f" defaultValue={[1, 2]} />, 'input[type="range"]', 2],
  ['FileUpload', () => <FileUpload name="f" />, 'input[type="file"]', 1],
  ['PinInput', () => <PinInput name="f" length={4} />, 'input[aria-hidden="true"]', 1],
  [
    'Select',
    () => <Select name="f" items={ITEMS} defaultValue="a" />,
    'input[aria-hidden="true"]',
    1,
  ],
  [
    'Combobox',
    () => <Combobox name="f" items={ITEMS} defaultValue="a" />,
    'input[aria-hidden="true"]',
    1,
  ],
  [
    'MultiSelect',
    () => <MultiSelect name="f" items={ITEMS} defaultValue={['a', 'b']} />,
    'input[aria-hidden="true"]',
    1,
  ],
  [
    'MultiSelect searchable',
    () => <MultiSelect name="f" items={ITEMS} searchable defaultValue={['a', 'b']} />,
    'input[aria-hidden="true"]',
    1,
  ],
]

describe('hidden form inputs', () => {
  it.each(CASES)('%s renders the expected native controls', (_name, view, selector, count) => {
    const screen = render(view)
    expect(screen.container.querySelectorAll(selector)).toHaveLength(count)
  })

  it('excludes dynamically disabled selections and restores them when enabled', () => {
    const [disabled, setDisabled] = createSignal(true)
    const isItemDisabled = (item: { value: string }) => disabled() && item.value === 'a'
    const screen = render(() => (
      <form>
        <Select name="single" items={ITEMS} defaultValue="a" isItemDisabled={isItemDisabled} />
        <Combobox name="combo" items={ITEMS} defaultValue="a" isItemDisabled={isItemDisabled} />
        <MultiSelect
          name="multi"
          items={ITEMS}
          defaultValue={['a', 'b']}
          isItemDisabled={isItemDisabled}
        />
        <MultiSelect
          name="search"
          searchable
          items={ITEMS}
          defaultValue={['a', 'b']}
          isItemDisabled={isItemDisabled}
        />
      </form>
    ))
    const form = screen.container.querySelector('form')!
    expect([...new FormData(form)]).toEqual([
      ['multi', 'b'],
      ['search', 'b'],
    ])
    flush(() => setDisabled(false))
    const data = new FormData(form)
    expect(data.getAll('single')).toEqual(['a'])
    expect(data.getAll('combo')).toEqual(['a'])
    expect(data.getAll('multi')).toEqual(['a', 'b'])
    expect(data.getAll('search')).toEqual(['a', 'b'])
  })

  it('emits input before change when a selection is committed', () => {
    const events: Array<string> = []
    render(() => (
      <FieldProvider value={{ binding: { setValue: () => {}, emit: (type) => events.push(type) } }}>
        <Select items={ITEMS} defaultOpen />
      </FieldProvider>
    ))
    fireEvent.click(within(document.body).getByRole('option', { name: 'b', hidden: true }))
    expect(events.filter((type) => type === 'input' || type === 'change')).toEqual([
      'input',
      'change',
    ])
  })
})
