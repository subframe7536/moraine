import { createRoot } from 'solid-js'
import { describe, expect, it, vi } from 'vitest'

import { createActionRunner } from './action-runner'

describe('createActionRunner', () => {
  it.each([false, true])('reports a rejection once with preventDefault=%s', async (prevent) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const onFinish = vi.fn<() => void>()
    const runner = createRoot(() => createActionRunner({ closed: () => false, onFinish }))
    const failure = new Error('nope')

    const click = new MouseEvent('click', { cancelable: true })
    await expect(
      runner.run('action', click, (event) => {
        if (prevent) {
          event?.preventDefault()
        }
        return Promise.reject(failure)
      }),
    ).resolves.toBeUndefined()

    expect(error).toHaveBeenCalledTimes(1)
    expect(error).toHaveBeenCalledWith(failure)
    expect(onFinish).not.toHaveBeenCalled()
    expect(runner.pending()).toBeUndefined()
    error.mockRestore()
  })
})
