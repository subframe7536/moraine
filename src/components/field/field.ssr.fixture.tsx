import { renderToString } from '@solidjs/web'
import { Show } from 'solid-js'

import { Input } from '../input'

import { Field } from './field'
export function renderFieldFixture(): string {
  return renderToString(() => (
    <Field label="Value" required description="Enter a value" help="Helpful text">
      <Input />
    </Field>
  ))
}

// An accessor, like the client test's signal, keeps `Show` reactive on both sides.
const isVisible = () => true

export function renderConditionalFieldFixture(): string {
  return renderToString(() => {
    return (
      <Field label="Value">
        <Show when={isVisible()}>
          <span data-testid="conditional-child">Visible</span>
        </Show>
      </Field>
    )
  })
}

export function renderFieldRenderPropFixture(): string {
  return renderToString(() => (
    <Field label="Value" error="Missing">
      {(state) => <span data-testid="field-error-child">{state.error}</span>}
    </Field>
  ))
}

export function renderHiddenLabelFieldFixture(): string {
  return renderToString(() => (
    <Field hiddenLabel="Filter" orientation="horizontal" disabled error="No matching commands">
      <Input />
    </Field>
  ))
}
