import { createRoot } from 'solid-js'
import { describe, expect, it, vi } from 'vitest'

import { createActionRunner } from './action-runner'

describe('createActionRunner', () => {
  it('reports a rejected action once and resolves the returned promise', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const onFinish = vi.fn<() => void>()
    const runner = createRoot(() => createActionRunner({ closed: () => false, onFinish }))
    const failure = new Error('nope')

    await expect(
      runner.run('action', undefined, () => Promise.reject(failure)),
    ).resolves.toBeUndefined()

    expect(error).toHaveBeenCalledTimes(1)
    expect(error).toHaveBeenCalledWith(failure)
    expect(onFinish).not.toHaveBeenCalled()
    expect(runner.pending()).toBeUndefined()
    error.mockRestore()
  })
})
