import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { stripVTControlCharacters } from 'node:util'

// `REACTIVITY_HALTED` is expected in `all`: tests that assert a component throws (Slider bounds,
// context used outside its provider) halt the reactive system on purpose. Every code below stays at 0.
const TRACKED_CODES = [
  'STRICT_READ_UNTRACKED',
  'REACTIVE_WRITE_IN_OWNED_SCOPE',
  'FLUSH_IN_EFFECT_CALLBACK',
  'UNCOMMITTED_INPUT_OVERWRITTEN',
]

const args = process.argv.slice(2)
const shouldWrite = args.includes('--write')
const targets = args.filter((arg) => !arg.startsWith('--'))
const vitestTargets = targets.length > 0 ? targets : ['src/']

const result = spawnSync('pnpm', ['exec', 'vitest', 'run', ...vitestTargets], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
  env: {
    ...process.env,
    SOLID_DIAGNOSTICS: '1',
    NO_COLOR: '1',
  },
})

const combinedOutput = stripVTControlCharacters(`${result.stdout ?? ''}\n${result.stderr ?? ''}`)
const counts = Object.fromEntries(TRACKED_CODES.map((code) => [code, 0]))
const allCounts = {}
let total = 0

const FOOTER_PREFIXES = [
  'what it means and how to fix it:',
  'agent repair guide:',
  'deeper evidence:',
]

for (const line of combinedOutput.split('\n')) {
  const match = /^\[([A-Z][A-Z0-9_]+)\]\s+(.*)$/.exec(line.trim())
  if (!match) {
    continue
  }
  const [, code, message] = match
  if (FOOTER_PREFIXES.some((prefix) => message.startsWith(prefix))) {
    continue
  }
  total += 1
  allCounts[code] = (allCounts[code] ?? 0) + 1
  if (code in counts) {
    counts[code] += 1
  }
}

const sortedAll = Object.fromEntries(
  Object.entries(allCounts).toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
)

const summary = {
  total,
  tracked: counts,
  all: sortedAll,
}

process.stdout.write('\nSolid 2.0 Diagnostic Summary:\n')
process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`)

const baselinePath = path.resolve('test/solid-diagnostics-baseline.json')
let exceeded = []

if (shouldWrite) {
  fs.writeFileSync(baselinePath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8')
  process.stdout.write(`\nWrote baseline to ${baselinePath}\n`)
} else {
  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'))
  exceeded = Object.entries(allCounts)
    .filter(([code, count]) => count > (baseline.all[code] ?? 0))
    .map(([code, count]) => `${code}: ${count} (baseline ${baseline.all[code] ?? 0})`)
  if (exceeded.length > 0) {
    console.error(
      `\nDiagnostics exceed the baseline in ${baselinePath}:\n  ${exceeded.join('\n  ')}`,
    )
  }
}

if (result.status !== 0) {
  const tail = combinedOutput.split('\n').slice(-40).join('\n')
  console.error(tail)
}

process.exit(result.status === 0 && exceeded.length > 0 ? 1 : (result.status ?? 1))
