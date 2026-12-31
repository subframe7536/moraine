import { vi } from 'vitest'

/**
 * Collects the Solid dev diagnostics that the code under test logs through `console`
 * (`[STRICT_READ_UNTRACKED] ...`). Solid emits them only in a development build, so under a plain
 * `vitest run` the list stays empty and the assertions pass. `pnpm run test:diagnostics` compiles
 * with `SOLID_DIAGNOSTICS=1`, where they report.
 */
export function collectSolidDiagnostics(): { codes: () => Array<string>; restore: () => void } {
  const lines: Array<string> = []
  const spies = (['warn', 'error', 'log', 'info'] as const).map((method) =>
    vi.spyOn(console, method).mockImplementation((...args: Array<unknown>) => {
      lines.push(args.map(String).join(' '))
    }),
  )
  return {
    codes: () =>
      lines.flatMap((line) => {
        const match = /\[([A-Z][A-Z0-9_]+)\]/.exec(line)
        return match && match[1] !== undefined ? [match[1]] : []
      }),
    restore: () => {
      for (const spy of spies) {
        spy.mockRestore()
      }
    },
  }
}
