import { createSignal, flush } from 'solid-js'
import { expect, it } from 'vitest'

import { hydrateFixture, renderSsrFixture } from '../../../test-util/ssr-test'

import { NativeReadonlyFixture } from './native-readonly.ssr.fixture'

const NATIVE_READONLY_TYPES = new Set([
  'text',
  'search',
  'url',
  'tel',
  'email',
  'password',
  'number',
  'date',
  'month',
  'week',
  'time',
  'datetime-local',
])

function getNativeReadonlyInputs(root: ParentNode) {
  return Array.from(
    root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input,textarea'),
  ).filter(
    (el) => el.tagName === 'TEXTAREA' || NATIVE_READONLY_TYPES.has((el as HTMLInputElement).type),
  )
}

function getReadonlyHosts(root: ParentNode) {
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      '[data-slot="checkbox"],[data-slot="checkbox-group-item"],[data-slot="radio-group-control"],[data-slot="switch"],[data-slot="slider"],[data-slot="file-upload"]',
    ),
  )
}

it.each([false, true])('preserves readonly=%s semantics before and after hydration', (initial) => {
  const fixturePath = '/src/components/shared/form/native-readonly.ssr.fixture.tsx'
  const exportName = initial ? 'renderReadonlyFixture' : 'renderEditableFixture'
  const server = document.createElement('div')
  server.innerHTML = renderSsrFixture(fixturePath, exportName)
  const serverInputs = getNativeReadonlyInputs(server)
  expect(serverInputs).toHaveLength(4)
  for (const input of serverInputs) {
    expect(input.readOnly, `${input.type} SSR readonly`).toBe(initial)
  }
  const serverHosts = getReadonlyHosts(server)
  expect(serverHosts).toHaveLength(6)
  for (const host of serverHosts) {
    expect(host.hasAttribute('data-readonly'), `${host.dataset.slot} SSR data-readonly`).toBe(
      initial,
    )
  }

  const [readOnly, setReadOnly] = createSignal(initial)
  const { container } = hydrateFixture(fixturePath, exportName, () => (
    <NativeReadonlyFixture readOnly={readOnly()} />
  ))
  const inputs = getNativeReadonlyInputs(container)
  const hosts = getReadonlyHosts(container)
  for (const input of inputs) {
    expect(input.readOnly).toBe(initial)
  }
  for (const host of hosts) {
    expect(host.hasAttribute('data-readonly')).toBe(initial)
  }

  flush(() => setReadOnly(!initial))
  for (const input of inputs) {
    expect(input.readOnly).toBe(!initial)
  }
  for (const host of hosts) {
    expect(host.hasAttribute('data-readonly')).toBe(!initial)
  }

  flush(() => setReadOnly(initial))
  for (const input of inputs) {
    expect(input.readOnly).toBe(initial)
  }
  for (const host of hosts) {
    expect(host.hasAttribute('data-readonly')).toBe(initial)
  }
})
