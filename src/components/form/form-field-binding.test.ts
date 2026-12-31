import { createForm as createFormischForm } from '@formisch/solid/v2'
import * as v from 'valibot'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { renderWithOwner } from '../../test-util/owner-render'

import { resolveRegisteredStore } from './form-field-binding'

describe('formisch internals coupling', () => {
  afterEach(() => {
    vi.doUnmock('@formisch/solid/v2/internals')
    vi.resetModules()
    vi.restoreAllMocks()
  })

  it('finds the registered store with the elements and initialElements arrays Moraine mutates', () => {
    const { value: form } = renderWithOwner(
      () => createFormischForm({ schema: v.object({ name: v.string() }) }),
      () => null,
    )
    const store = resolveRegisteredStore(form, ['name'])
    expect(Array.isArray(store?.elements)).toBe(true)
    expect(Array.isArray(store?.initialElements)).toBe(true)
  })

  it('logs one clear error and skips the registry cleanup when the internals changed shape', async () => {
    vi.resetModules()
    vi.doMock('@formisch/solid/v2/internals', () => ({
      INTERNAL: undefined,
      getFieldStore: undefined,
    }))
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { resolveRegisteredStore: resolve } = await import('./form-field-binding')

    expect(resolve({} as never, ['name'])).toBeUndefined()
    expect(resolve({} as never, ['name'])).toBeUndefined()
    expect(error).toHaveBeenCalledTimes(1)
    expect(String(error.mock.calls[0]![0])).toContain('@formisch/solid/v2/internals')
  })

  it('logs the same error when the store shape no longer has the registry arrays', async () => {
    vi.resetModules()
    vi.doMock('@formisch/solid/v2/internals', () => ({
      INTERNAL: 'internal',
      getFieldStore: () => ({ elements: undefined }),
    }))
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { resolveRegisteredStore: resolve } = await import('./form-field-binding')

    expect(resolve({ internal: {} } as never, ['name'])).toBeUndefined()
    expect(error).toHaveBeenCalledTimes(1)
  })
})
