import { describe, expect, it } from 'vitest'

import { createFileFixture } from '../test-util/file-fixture.ts'

import { RecipeExtractor } from './recipe.ts'
async function fixture(files: Record<string, string>) {
  return new RecipeExtractor(await createFileFixture(files))
}

describe('recipeExtractor', () => {
  it('extracts composed slots, variants, and data attributes', async () => {
    const extractor = await fixture({
      'shared.recipe.ts': `
export const SHARED_BASE = { root: '', trigger: '', '--mo-sidebar-width': 'var(--sidebar-width, 16rem)' }
export type SharedDataAttributes = {
  root: 'disabled'
}
`,
      'demo.recipe.ts': `
import { SHARED_BASE } from './shared.recipe.ts'
import type { SharedDataAttributes } from './shared.recipe.ts'
export type DemoDataAttributes = DefineDataAttributes<
  'root' | 'trigger' | 'content',
  SharedDataAttributes & {
    trigger: SharedDataAttributes['root']
    content: 'expanded' | 'slot' | 'moraine-private' | 'test-id'
  }
>
export const demoRecipe = defineRecipe('demo', {
  base: { ...SHARED_BASE, content: '', root: 'override' },
  defaultVariants: { size: 'md', selected: false },
  variants: {
    size: { sm: {}, md: {}, 2: {} },
    selected: { true: {}, false: {} },
  },
})
`,
    })

    const result = await extractor.extract('demo.recipe.ts', 'Demo')
    expect(result.slots).toEqual(['root', 'trigger', 'content'])
    expect(result.variants).toEqual([
      {
        name: 'size',
        values: ['sm', 'md', 2],
        default: { kind: 'literal', value: 'md' },
      },
      {
        name: 'selected',
        values: [true, false],
        default: { kind: 'literal', value: false },
      },
    ])
    expect(result.dataAttributes).toEqual([
      { target: 'root', attributes: ['data-disabled'] },
      { target: 'trigger', attributes: ['data-disabled'] },
      { target: 'content', attributes: ['data-expanded'] },
    ])
  })

  it('rejects duplicate targets and unsupported contract types', async () => {
    const duplicates = await fixture({
      'demo.recipe.ts': `
export type DemoDataAttributes = {
  root: 'disabled'
  root: 'loading'
}
export const demoRecipe = defineRecipe('demo', { base: { root: '' } })
`,
    })
    await expect(duplicates.extract('demo.recipe.ts', 'Demo')).rejects.toThrow(
      'Duplicate DemoDataAttributes targets key "root"',
    )

    const unsupported = await fixture({
      'demo.recipe.ts': `
export type DemoDataAttributes = { root: string }
export const demoRecipe = defineRecipe('demo', { base: { root: '' } })
`,
    })
    await expect(unsupported.extract('demo.recipe.ts', 'Demo')).rejects.toThrow(
      'Unsupported DemoDataAttributes.root syntax',
    )
  })

  it('fails when recipe metadata depends on a non-recipe module', async () => {
    const extractor = await fixture({
      'opaque.ts': `export const SIZES = { sm: {}, md: {} }`,
      'demo.recipe.ts': `
import { SIZES } from './opaque.ts'
export const demoRecipe = defineRecipe('demo', {
  base: { root: '' },
  variants: { size: SIZES },
})
`,
    })
    await expect(extractor.extract('demo.recipe.ts', 'Demo')).rejects.toThrow(
      'API metadata dependencies must originate from .recipe.ts files',
    )
  })
})
