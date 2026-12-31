import { render } from '@solidjs/testing-library'
import type { JSX } from '@solidjs/web'
import { describe, expect, it } from 'vitest'

import { CheckboxGroup } from '../../checkbox-group/checkbox-group'
import { Checkbox } from '../../checkbox/checkbox'
import { Combobox } from '../../combobox/combobox'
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
 * Each control relies on brace-ui's own hidden input. Moraine must not add a second one, so the
 * number of hidden form inputs equals what brace-ui renders for the control.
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
  it.each(CASES)('%s renders only brace-ui hidden inputs', (_name, view, selector, count) => {
    const screen = render(view)
    expect(screen.container.querySelectorAll(selector)).toHaveLength(count)
  })
})
