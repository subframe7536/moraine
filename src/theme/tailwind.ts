import plugin from 'tailwindcss/plugin'

import { getMoraineAnimations, MORAINE_KEYFRAMES } from './animations'
import { DEFAULT_ICON_SHORTCUTS, ICON_MASK_CLASS } from './icons'
import {
  SCROLLBAR_NONE_CLASS,
  TREE_DROP_TARGET_CLASS,
  TREE_DROP_TARGET_CLASSES,
} from './recipe-common.recipe'
import {
  MORAINE_COLORS,
  MORAINE_FONT,
  MORAINE_RADIUS,
  MORAINE_SHADOW,
  createGatedColorDeclarations,
  createToneDeclarations,
  flattenMoraineColors,
  MORAINE_TEXT_SIZE,
  MORAINE_WIDTH,
  MORAINE_Z_INDEX,
} from './tokens'
const animations = getMoraineAnimations()

/** All animations as Tailwind shorthand strings. */
function buildTailwindAnimations(): Record<string, string> {
  const { durations, timingFns, counts, properties } = animations

  return Object.fromEntries(
    Object.keys(MORAINE_KEYFRAMES).map((name) => [
      name,
      [
        name,
        durations[name],
        timingFns[name],
        counts[name],
        properties[name]?.['animation-fill-mode'],
      ]
        .filter(Boolean)
        .join(' '),
    ]),
  )
}
export const moraineTailwind = plugin(
  ({ addBase, addUtilities, matchUtilities, matchVariant, theme }) => {
    addBase({
      '@supports (color: color-mix(in oklch, red, white))': {
        '*, ::before, ::after': createGatedColorDeclarations(),
      },
    })

    // Icon styles come from the optional moraine/icon.css asset.
    addUtilities(Object.fromEntries(DEFAULT_ICON_SHORTCUTS.map(([name]) => [`.${name}`, {}])))

    // Tailwind plugins cannot expand class strings, so mirror the UnoCSS `ICON_MASK_SHORTCUT` as declarations.
    addUtilities({
      [`.${ICON_MASK_CLASS}`]: {
        'forced-color-adjust': 'none',
        '@supports (forced-color-adjust: preserve-parent-color)': {
          'forced-color-adjust': 'preserve-parent-color',
        },
        '@media (forced-colors: active)': {
          color: 'inherit',
        },
      },
      // An accent-scope host publishes --mo-accent-fg (usually under hover:/focus-within:);
      // descendants read it through accent-fg-<color>, which falls back to the named color.
      '.accent-scope': { '--mo-accent-fg': MORAINE_COLORS.accent.foreground },
      [`.${TREE_DROP_TARGET_CLASS}`]: { [`@apply ${TREE_DROP_TARGET_CLASSES}`]: {} },
      [`.${SCROLLBAR_NONE_CLASS}`]: {
        'scrollbar-width': 'none',
        '&::-webkit-scrollbar': { display: 'none' },
      },
    })

    const flatColors = flattenMoraineColors()

    matchUtilities(
      { 'accent-fg': (value) => ({ color: `var(--mo-accent-fg, ${value})` }) },
      { values: flatColors },
    )

    // A `tone-<color>` host publishes every channel the color group defines as --mo-tone-*.
    matchUtilities(
      { tone: (value) => createToneDeclarations(value, (key) => flatColors[key]) ?? {} },
      { values: Object.fromEntries(Object.keys(MORAINE_COLORS).map((name) => [name, name])) },
    )

    matchUtilities(
      {
        'enter-opacity': (value) => ({ '--mo-enter-opacity': value }),
        'exit-opacity': (value) => ({ '--mo-exit-opacity': value }),
      },
      { values: theme('opacity') },
    )

    matchUtilities(
      {
        'enter-scale': (value) => ({ '--mo-enter-scale': value }),
        'exit-scale': (value) => ({ '--mo-exit-scale': value }),
      },
      { values: theme('scale') },
    )

    matchUtilities(
      {
        'enter-translate-x': (value) => ({ '--mo-enter-translate-x': value }),
        'exit-translate-x': (value) => ({ '--mo-exit-translate-x': value }),
        'enter-translate-y': (value) => ({ '--mo-enter-translate-y': value }),
        'exit-translate-y': (value) => ({ '--mo-exit-translate-y': value }),
      },
      {
        values: { ...theme('spacing'), ...theme('translate') },
        supportsNegativeValues: true,
      },
    )

    matchUtilities(
      {
        'enter-rotate': (value) => ({ '--mo-enter-rotate': value }),
        'exit-rotate': (value) => ({ '--mo-exit-rotate': value }),
      },
      {
        values: theme('rotate'),
        supportsNegativeValues: true,
      },
    )

    // Attribute variants for data-* and aria-* selectors
    // Enables utilities like data-active:bg-primary -> [data-active]:bg-primary
    matchVariant('data', (value) => `&[data-${value}]`, {
      values: Object.fromEntries(
        [
          'active',
          'auto-align',
          'autoresize',
          'behind',
          'body',
          'bump',
          'checked',
          'clickable',
          'closed',
          'collapse',
          'compact',
          'copied',
          'corner',
          'cross',
          'danger',
          'disabled',
          'dragging',
          'duplicate',
          'editable',
          'ellipsis',
          'empty',
          'ending-style',
          'error',
          'expanded',
          'fill',
          'focus-visible',
          'focused',
          'footer',
          'handle',
          'has-text',
          'header',
          'highlighted',
          'hovering',
          'hidden',
          'indeterminate',
          'instant-motion',
          'invalid',
          'leaf',
          'limited',
          'loading',
          'mobile',
          'multiple',
          'nested-open',
          'nested-swiping',
          'open',
          'overflow-x',
          'overflow-x-end',
          'overflow-x-start',
          'overflow-y',
          'overflow-y-end',
          'overflow-y-start',
          'pinned',
          'placeholder',
          'positioned',
          'readonly',
          'required',
          'resizing',
          'reversed',
          'selected',
          'scroll',
          'scrolling',
          'sorted',
          'pressed',
          'splitter-end-target',
          'splitter-start-target',
          'starting-style',
          'submitting',
          'swipe-out',
          'swiping',
          'tags',
          'text',
          'transitioning',
          'transition',
          'tree',
          'unchecked',
          'visible',
        ].map((v) => [v, v]),
      ),
    })

    matchVariant('aria', (value) => `&[aria-${value}]`, {
      values: Object.fromEntries(
        [
          'busy',
          'checked',
          'disabled',
          'expanded',
          'hidden',
          'invalid',
          'modal',
          'pressed',
          'readonly',
          'required',
          'selected',
        ].map((v) => [v, v]),
      ),
    })
  },
  {
    theme: {
      extend: {
        borderRadius: MORAINE_RADIUS,
        boxShadow: MORAINE_SHADOW,
        fontFamily: MORAINE_FONT,
        fontSize: Object.fromEntries(
          Object.entries(MORAINE_TEXT_SIZE).map(([size, [fontSize, lineHeight]]) => [
            size,
            [fontSize, { lineHeight }],
          ]),
        ),
        colors: MORAINE_COLORS,
        spacing: MORAINE_WIDTH,
        zIndex: MORAINE_Z_INDEX,
        keyframes: MORAINE_KEYFRAMES,
        animation: buildTailwindAnimations(),
        transitionDuration: animations.durations,
        transitionTimingFunction: animations.timingFns,
        animationIterationCount: animations.counts,
      },
    },
  },
)

export default moraineTailwind
