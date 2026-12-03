import { render } from '@solidjs/testing-library'
import { createSignal, flush, untrack } from 'solid-js'
import { describe, expect, vi, it } from 'vitest'

import { buttonRecipe } from '../components/button/button.recipe'
import type { ButtonT } from '../components/button/button.types'
import { tooltipRecipe } from '../components/tooltip/tooltip.recipe'
import { MoraineProvider } from '../provider/moraine-provider'

import { defineTheme } from './create-theme'
import { defineRecipe } from './recipe'
import type { RecipeSlots, RecipeVariants } from './recipe'
import type { DefineDataAttributes } from './style-contract'
import type { MoraineTheme } from './types'
import { useRecipe } from './use-recipe'
// Hoisted by Vitest above the imports; records every default-merger result.
const merges = vi.hoisted(() => ({ log: [] as Array<string> }))
vi.mock('./cn', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./cn')>()
  return {
    ...actual,
    cn: (...classes: Parameters<typeof actual.cn>) => {
      const result = actual.cn(...classes)
      merges.log.push(result ?? '')
      return result
    },
  }
})

describe('useRecipe', () => {
  it('keeps undefined-only precedence reactive and preserves node identity', () => {
    const base = defineTheme({
      button: {
        base: { root: 'p-2' },
        variants: {
          size: { sm: { root: 'text-sm' }, lg: { root: 'text-lg' } },
        },
        defaultVariants: { size: 'sm' },
      },
    })
    const [theme, setTheme] = createSignal(base)
    const [size, setSize] = createSignal<ButtonT.Variants['size']>()
    const [inherited, setInherited] = createSignal<ButtonT.Variants['size']>()
    function Fixture() {
      const { slots } = useRecipe(
        buttonRecipe,
        {
          get size() {
            return size()
          },
        },
        {
          context: () => ({ variants: { size: inherited() } }),
        },
      )
      return <button {...slots.root}>Save</button>
    }
    const screen = render(() => (
      <MoraineProvider theme={theme()}>
        <Fixture />
      </MoraineProvider>
    ))
    const button = screen.getByRole('button')
    expect(button.className).toContain('p-2')
    expect(button.className).toContain('text-sm')
    flush(() =>
      setTheme(
        defineTheme({
          extends: base,
          button: { base: { root: 'p-4' }, defaultVariants: { size: 'lg' } },
        }),
      ),
    )
    expect(button.className).toContain('text-lg')
    expect(button.className).toContain('p-4')
    flush(() => setInherited('sm'))
    expect(button.className).toContain('text-sm')
    expect(button.className).toContain('p-4')
    flush(() => setSize('lg'))
    expect(button.className).toContain('text-lg')
    expect(button.className).toContain('p-4')
    flush(() => setSize(undefined))
    expect(button.className).toContain('text-sm')
    expect(button.className).toContain('p-4')
    expect(screen.getByRole('button')).toBe(button)
  })

  it('merges context, own, user, and enforced layers with undefined skip', () => {
    const [classes, setClasses] = createSignal<ButtonT.Classes>({ root: 'p-3', label: 'text-lg' })
    const [slotStyles, setSlotStyles] = createSignal<ButtonT.Styles>({ root: { color: 'blue' } })
    function Fixture() {
      const { slots } = useRecipe(
        buttonRecipe,
        {
          class: 'p-4',
          get classes() {
            return classes()
          },
          style: { color: 'red' },
          get styles() {
            return slotStyles()
          },
        },
        {
          context: () => ({
            classes: { root: 'p-2' },
            styles: { root: { color: 'green', width: '20px' } },
          }),
          own: {
            root: () => ({ class: 'own-root', style: { opacity: '0.5', width: undefined } }),
          },
          enforced: {
            root: () => ({
              class: 'enforced-root',
              style: { position: 'absolute', color: 'purple' },
            }),
          },
        },
      )
      return (
        <button {...slots.root}>
          <span {...slots.label}>Save</span>
        </button>
      )
    }
    const screen = render(() => <Fixture />)
    const button = screen.getByRole('button')
    expect(button.className).toContain('p-4')
    expect(button.className).toContain('own-root')
    expect(button.className).toContain('enforced-root')
    expect(button.style.color).toBe('purple')
    expect(button.style.width).toBe('20px')
    expect(button.style.position).toBe('absolute')
    expect(button.style.opacity).toBe('0.5')
    const label = screen.getByText('Save')
    expect(label.className).toContain('text-lg')
    expect(label.style.color).toBe('')
    flush(() => setClasses({ root: 'p-5', label: 'text-sm' }))
    flush(() => setSlotStyles({ root: { width: '30px' }, label: { color: 'orange' } }))
    expect(button.className).toContain('p-4')
    expect(button.style.color).toBe('purple')
    expect(button.style.width).toBe('30px')
    expect(label.className).toContain('text-sm')
    expect(label.style.color).toBe('orange')
    expect(screen.getByText('Save')).toBe(label)
  })

  it('preserves false over context and theme defaults', () => {
    const theme = defineTheme({
      tooltip: {
        base: { '--tooltip-color': 'purple' },
        defaultVariants: { variant: 'invert' },
        variants: {
          variant: {
            invert: { content: 'inverted' },
            default: { content: 'plain' },
          },
        },
      },
    })
    const [variant, setVariant] = createSignal<'default' | 'invert' | undefined>('default')
    function Fixture() {
      const { slots } = useRecipe(
        tooltipRecipe,
        {
          get variant() {
            return variant()
          },
        },
        { slot: 'content', context: () => ({ variants: { variant: 'invert' } }) },
      )
      return <div data-testid="select" {...slots.content} />
    }
    const screen = render(() => (
      <MoraineProvider theme={theme}>
        <Fixture />
      </MoraineProvider>
    ))
    const root = screen.getByTestId('select')
    expect(root.className).toContain('plain')
    expect(root.style.getPropertyValue('--tooltip-color')).toBe('purple')
    flush(() => setVariant(undefined))
    expect(root.className).toContain('inverted')
  })

  it('updating a slot own class leaves the other slot unchanged', () => {
    const recipe = defineRecipe<{ root: string; label: string }>('layerIsolation', {
      base: { root: 'base-root', label: 'base-label' },
    })
    const [effectRoot, setEffectRoot] = createSignal('initial-root')
    let slots!: ReturnType<typeof useRecipe<typeof recipe>>['slots']

    function Fixture() {
      const { slots: s } = useRecipe(
        recipe,
        {},
        {
          own: {
            root: () => ({ class: effectRoot() }),
            label: () => ({ class: 'fixed-label' }),
          },
        },
      )
      slots = s
      return null
    }

    render(() => <Fixture />)
    expect(slots.root.class).toContain('initial-root')
    expect(slots.label.class).toContain('fixed-label')
    flush(() => setEffectRoot('updated-root'))
    expect(slots.root.class).toContain('updated-root')
    expect(slots.root.class).not.toContain('initial-root')
    expect(slots.label.class).toContain('fixed-label')
  })

  it('overrides helper provides reactive forwarders with slot mapping', () => {
    const [color, setColor] = createSignal('red')
    const [extraClass, setExtraClass] = createSignal('dynamic-class')

    function Fixture() {
      const { overrides } = useRecipe(buttonRecipe, {
        get classes() {
          return { root: extraClass(), leading: 'fixed-leading' }
        },
        get styles() {
          return { root: { color: color() }, leading: { width: '10px' } }
        },
      })

      const mappedOverrides = overrides({ targetRoot: 'root', targetLeading: 'leading' })
      untrack(() => {
        expect(Object.keys(mappedOverrides.classes!)).toEqual(['targetRoot', 'targetLeading'])
        expect(mappedOverrides.styles?.targetRoot?.color).toBe(color())
        expect(mappedOverrides.styles?.targetLeading?.width).toBe('10px')
        expect(mappedOverrides.classes?.targetRoot).toContain(extraClass())
        expect(mappedOverrides.classes?.targetLeading).toContain('fixed-leading')
      })

      return <button style={mappedOverrides.styles?.targetRoot}>Button</button>
    }

    const screen = render(() => <Fixture />)
    const button = screen.getByRole('button')
    expect(button.style.color).toBe('red')

    flush(() => setColor('green'))
    flush(() => setExtraClass('updated-class'))
    expect(button.style.color).toBe('green')
  })
})

it.each([undefined, 'label'] as const)(
  'inherits theme variables on %s and removes stale values without replacing nodes',
  (varsSlot) => {
    const parent = defineTheme({
      button: {
        defaultVariants: { size: 'sm' },
        base: { '--shared': 'parent' },
        variants: {
          size: {
            sm: { '--size': '8px' },
            lg: { '--size': '16px', '--large': 'yes' },
          },
        },
      },
    })
    const child = defineTheme({
      extends: parent,
      button: {
        defaultVariants: { size: 'lg' },
        base: { '--shared': 'child' },
      },
    })
    const [theme, setTheme] = createSignal<MoraineTheme | null>(child)
    const [size, setSize] = createSignal<ButtonT.Variants['size']>()
    const [inherited, setInherited] = createSignal<ButtonT.Variants['size']>()
    function Fixture() {
      const { slots } = useRecipe(
        buttonRecipe,
        {
          get size() {
            return size()
          },
        },
        {
          varsSlot,
          context: () => ({ variants: { size: inherited() } }),
        },
      )
      return (
        <button {...slots.root}>
          <span {...slots.label}>Save</span>
        </button>
      )
    }
    const screen = render(() => (
      <MoraineProvider theme={theme()}>
        <Fixture />
      </MoraineProvider>
    ))
    const button = screen.getByRole('button')
    const label = screen.getByText('Save')
    const target = varsSlot === 'label' ? label : button
    const other = varsSlot === 'label' ? button : label
    expect(target.style.getPropertyValue('--size')).toBe('16px')
    expect(target.style.getPropertyValue('--shared')).toBe('child')
    expect(other.getAttribute('style')).toBeNull()
    flush(() => setInherited('sm'))
    expect(target.style.getPropertyValue('--size')).toBe('8px')
    expect(target.style.getPropertyValue('--large')).toBe('')
    flush(() => setSize('lg'))
    expect(target.style.getPropertyValue('--size')).toBe('16px')
    flush(() => setSize(undefined))
    expect(target.style.getPropertyValue('--size')).toBe('8px')
    flush(() => setTheme(null))
    expect(target.style.getPropertyValue('--size')).toBe('')
    expect(target.style.getPropertyValue('--shared')).toBe('')
    expect(target.style.getPropertyValue('--large')).toBe('')
    expect(screen.getByRole('button')).toBe(button)
    expect(screen.getByText('Save')).toBe(label)
  },
)

it('applies own instance variables after recipe keys and context, before caller styles', () => {
  const theme = defineTheme({
    button: {
      base: { '--size': '4px', '--shared': 'recipe' },
    },
  })
  const [size, setSize] = createSignal('8px')
  function Fixture() {
    const { slots } = useRecipe(
      buttonRecipe,
      {
        styles: { root: { '--shared': 'slot' } },
        style: { '--root': 'root' },
      },
      {
        context: () => ({
          styles: { root: { '--shared': 'group', '--group': 'group', '--own': 'group' } },
        }),
        own: {
          root: () => ({
            style: {
              '--size': size(),
              '--shared': 'instance',
              '--own': 'own',
              '--empty': undefined,
            },
          }),
        },
      },
    )
    return <button {...slots.root}>Save</button>
  }
  const screen = render(() => (
    <MoraineProvider theme={theme}>
      <Fixture />
    </MoraineProvider>
  ))
  const button = screen.getByRole('button')
  expect(button.style.getPropertyValue('--size')).toBe('8px')
  expect(button.style.getPropertyValue('--shared')).toBe('slot')
  expect(button.style.getPropertyValue('--group')).toBe('group')
  expect(button.style.getPropertyValue('--own')).toBe('own')
  expect(button.style.getPropertyValue('--root')).toBe('root')
  expect(button.style.getPropertyValue('--empty')).toBe('')
  flush(() => setSize('16px'))
  expect(button.style.getPropertyValue('--size')).toBe('16px')
  expect(screen.getByRole('button')).toBe(button)
})

it.each(['root', 'label'] as const)(
  'layers theme variables on %s before group, slot, and root styles',
  (slot) => {
    const theme = defineTheme({
      button: {
        base: {
          '--theme': 'theme',
          '--dynamic': 'theme',
          '--group': 'theme',
          '--slot': 'theme',
          '--root': 'theme',
        },
      },
    })
    function Fixture() {
      const { slots } = useRecipe(
        buttonRecipe,
        {
          styles: { [slot]: { '--slot': 'slot', '--root': 'slot' } },
          style: { '--root': 'root' },
        },
        {
          slot,
          varsSlot: slot,
          context: () => ({
            styles: { [slot]: { '--group': 'group', '--slot': 'group', '--root': 'group' } },
          }),
        },
      )
      return <button {...slots[slot]}>Save</button>
    }
    const screen = render(() => (
      <MoraineProvider theme={theme}>
        <Fixture />
      </MoraineProvider>
    ))
    for (const name of ['theme', 'group', 'slot', 'root']) {
      expect(screen.getByRole('button').style.getPropertyValue(`--${name}`)).toBe(name)
    }
  },
)

it('slotWith accepts accessors and reacts to dynamic style updates', () => {
  const [extraClass, setExtraClass] = createSignal('item-custom')
  const [pos, setPos] = createSignal('10px')

  function Fixture() {
    const { slotWith } = useRecipe(buttonRecipe, {})
    const item = slotWith('root', {
      own: () => ({ class: extraClass() }),
      enforced: () => ({ style: { left: pos() } }),
    })
    return <button {...item}>Click</button>
  }

  const screen = render(() => <Fixture />)
  const button = screen.getByRole('button')
  expect(button.className).toContain('item-custom')
  expect(button.style.left).toBe('10px')

  flush(() => setExtraClass('item-updated'))
  flush(() => setPos('25px'))
  expect(button.className).toContain('item-updated')
  expect(button.style.left).toBe('25px')
})

describe('data option', () => {
  type DataButtonSlots = RecipeSlots<typeof buttonRecipe>
  type DataButtonVariants = RecipeVariants<typeof buttonRecipe>
  type DataButtonDataAttributes = DefineDataAttributes<
    keyof DataButtonSlots,
    { root: 'expanded' | 'disabled' }
  >
  const dataButtonRecipe = defineRecipe<
    DataButtonSlots,
    DataButtonVariants,
    DataButtonDataAttributes
  >('button', buttonRecipe.config)

  it('slot bindings carry reactive data attributes', () => {
    const [expanded, setExpanded] = createSignal(false)

    function Fixture(props: { 'data-disabled'?: string }) {
      const { slots } = useRecipe(
        dataButtonRecipe,
        {},
        // State defined after the call is read lazily through the accessor.
        { data: { root: { expanded: () => isExpanded(), disabled: false } } },
      )
      const isExpanded = () => expanded()
      return <button {...slots.root} {...props} />
    }

    const screen = render(() => <Fixture />)
    const button = screen.getByRole('button')
    expect(button.hasAttribute('data-expanded')).toBe(false)
    expect(button.hasAttribute('data-disabled')).toBe(false)

    flush(() => setExpanded(true))
    expect(button.getAttribute('data-expanded')).toBe('')
  })

  it('caller attributes spread after the binding overload data attributes', () => {
    function Fixture() {
      const { slots } = useRecipe(
        dataButtonRecipe,
        {},
        { data: { root: { expanded: true, disabled: false } } },
      )
      return <button {...slots.root} {...{ 'data-expanded': 'caller' }} />
    }

    const screen = render(() => <Fixture />)
    expect(screen.getByRole('button').getAttribute('data-expanded')).toBe('caller')
  })

  it('slotWith adds item data after the parent slot data', () => {
    const [active, setActive] = createSignal(false)

    function Fixture() {
      const { slotWith } = useRecipe(
        dataButtonRecipe,
        {},
        { data: { root: { disabled: true, expanded: false } } },
      )
      const item = slotWith('root', {
        own: () => ({ class: 'item' }),
        data: { expanded: active },
      })
      return <button {...item} />
    }

    const screen = render(() => <Fixture />)
    const button = screen.getByRole('button')
    expect(button.getAttribute('data-disabled')).toBe('')
    expect(button.hasAttribute('data-expanded')).toBe(false)
    expect(button.className).toContain('item')

    flush(() => setActive(true))
    expect(button.getAttribute('data-expanded')).toBe('')
  })
})

it('ensureVariant is lazy and preserves owner when theme variants are introduced', () => {
  type Slots = { root: string }
  type Variants = { size: 'sm' | 'lg'; custom?: 'a' | 'b' }
  const recipe = defineRecipe<Slots, Variants>('button', {
    base: { root: 'base-root' },
    defaultVariants: { size: 'sm' },
    variants: {
      size: { sm: { root: 'size-sm' }, lg: { root: 'size-lg' } },
    },
  })
  const theme = defineTheme({
    button: {
      variants: {
        custom: {
          a: { root: 'custom-a' },
          b: { root: 'custom-b' },
        },
      },
    } as any,
  })

  const [custom, setCustom] = createSignal<'a' | 'b' | undefined>('a')
  let capturedVariants!: ReturnType<typeof useRecipe<typeof recipe>>['variants']

  function Fixture() {
    const result = useRecipe(recipe, {
      get custom() {
        return custom()
      },
    } as any)
    capturedVariants = result.variants
    return <button {...result.slots.root}>Save</button>
  }

  const screen = render(() => (
    <MoraineProvider theme={theme}>
      <Fixture />
    </MoraineProvider>
  ))

  const button = screen.getByRole('button')
  expect(button.className).toContain('custom-a')
  expect((capturedVariants as any).custom).toBe('a')

  flush(() => setCustom('b'))
  expect(button.className).toContain('custom-b')
  expect((capturedVariants as any).custom).toBe('b')
})

it('per-slot own accessors update only the slot they belong to', () => {
  type TestSlots = { root: string; leading: string; trailing: string }
  const recipe = defineRecipe<TestSlots>('test', {
    base: {
      root: 'root-base',
      leading: 'leading-base',
      trailing: 'trailing-base',
    },
  })

  const [leadingActive, setLeadingActive] = createSignal(false)
  const [trailingActive, setTrailingActive] = createSignal(false)

  let slots!: ReturnType<typeof useRecipe<typeof recipe>>['slots']

  function Fixture() {
    const result = useRecipe(
      recipe,
      {},
      {
        own: {
          leading: () => ({ class: leadingActive() ? 'leading-active' : undefined }),
          trailing: () => ({ class: trailingActive() ? 'trailing-active' : undefined }),
        },
      },
    )
    slots = result.slots
    return null
  }

  render(() => <Fixture />)

  expect(slots.leading.class).toBe('leading-base')
  expect(slots.trailing.class).toBe('trailing-base')

  flush(() => setLeadingActive(true))
  expect(slots.leading.class).toBe('leading-base leading-active')
  expect(slots.trailing.class).toBe('trailing-base')

  flush(() => setTrailingActive(true))
  expect(slots.trailing.class).toBe('trailing-base trailing-active')
  expect(slots.leading.class).toBe('leading-base leading-active')
})
describe('fine-grained recomputation', () => {
  type Slots = { root: string; label: string; idle: string }
  type Variants = { size: 'sm' | 'lg'; tone: 'a' | 'b' }
  const recipe = defineRecipe<Slots, Variants>('fineGrainMerges', {
    base: { root: 'base-root', label: 'base-label', idle: 'base-idle' },
    defaultVariants: { size: 'sm', tone: 'a' },
    variants: {
      size: { sm: { root: 'size-sm' }, lg: { root: 'size-lg' } },
      tone: { a: { label: 'tone-a' }, b: { label: 'tone-b' } },
    },
  })
  const mergedSlots = () => {
    const slots = new Set<string>()
    for (const entry of merges.log) {
      for (const name of ['root', 'label', 'idle']) {
        if (entry.includes(`base-${name}`)) {
          slots.add(name)
        }
      }
    }
    merges.log.length = 0
    return [...slots].sort()
  }

  it('a variant change only re-merges slots that depend on it and never touches unread slots', () => {
    const [size, setSize] = createSignal<Variants['size']>('sm')
    const [tone, setTone] = createSignal<Variants['tone']>('a')
    function Fixture() {
      const { slots } = useRecipe(recipe, {
        get size() {
          return size()
        },
        get tone() {
          return tone()
        },
      })
      return (
        <div data-testid="root" {...slots.root}>
          <span data-testid="label" {...slots.label} />
        </div>
      )
    }
    merges.log.length = 0
    const screen = render(() => <Fixture />)
    const root = screen.getByTestId('root')
    const label = screen.getByTestId('label')
    expect(mergedSlots()).toEqual(['label', 'root'])

    flush(() => setSize('lg'))
    expect(root.className).toBe('base-root size-lg')
    expect(mergedSlots()).toEqual(['root'])

    flush(() => setTone('b'))
    expect(label.className).toBe('base-label tone-b')
    expect(mergedSlots()).toEqual(['label'])
    expect(screen.getByTestId('root')).toBe(root)
    expect(screen.getByTestId('label')).toBe(label)
  })

  it('a context class change for one slot does not re-merge other slots', () => {
    const [rootClass, setRootClass] = createSignal('ctx-a')
    function Fixture() {
      const { slots } = useRecipe(
        recipe,
        {},
        {
          context: () => ({ classes: { root: rootClass(), label: 'ctx-label' } }),
        },
      )
      return (
        <div data-testid="root" {...slots.root}>
          <span data-testid="label" {...slots.label} />
        </div>
      )
    }
    merges.log.length = 0
    const screen = render(() => <Fixture />)
    mergedSlots()
    flush(() => setRootClass('ctx-b'))
    expect(screen.getByTestId('root').className).toContain('ctx-b')
    expect(screen.getByTestId('label').className).toBe('base-label tone-a ctx-label')
    expect(mergedSlots()).toEqual(['root'])
  })

  it('a context variant change only re-merges slots whose entries test that variant', () => {
    const [tone, setTone] = createSignal<Variants['tone']>('a')
    function Fixture() {
      const { slots } = useRecipe(
        recipe,
        {},
        {
          context: () => ({ variants: { tone: tone() } }),
        },
      )
      return (
        <div data-testid="root" {...slots.root}>
          <span data-testid="label" {...slots.label} />
        </div>
      )
    }
    merges.log.length = 0
    const screen = render(() => <Fixture />)
    mergedSlots()
    flush(() => setTone('b'))
    expect(screen.getByTestId('label').className).toBe('base-label tone-b')
    expect(screen.getByTestId('root').className).toBe('base-root size-sm')
    expect(mergedSlots()).toEqual(['label'])
  })
})
