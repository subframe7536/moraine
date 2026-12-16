import type { JSX } from '@solidjs/web'
import { DirectionProvider } from 'brace-ui/direction-provider'
import { Slider as UiSlider } from 'brace-ui/slider'
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onSettled,
  Repeat,
  Show,
  omit,
  untrack,
} from 'solid-js'

import { useCn, useRecipe } from '../../provider'
import { useLocale, useMessages } from '../../provider/locale/locale-context'
import { mergeUiSlotProps } from '../../shared/merge-ui-slot-props'
import {
  CONTROLLABLE_VALUE_OMIT_KEYS,
  FOCUS_EVENT_OMIT_KEYS,
  FORM_CONTROL_OMIT_KEYS,
  ROOT_CONTENT_OMIT_KEYS,
} from '../../shared/omit-keys'
import { renderWithProps } from '../../shared/render-with-props'
import {
  callHandler,
  clamp,
  createId,
  mergeDefinedProps,
  resolvePropsChildren,
} from '../../shared/utils'
import type { Orientation } from '../../theme/style-types'
import { useFieldContext, useFormField } from '../field/field-context'
import { useFormReset } from '../shared/form/use-form-reset'

import { defaultSliderMessages } from './slider.messages'
import { sliderRecipe } from './slider.recipe'
import type { SliderProps, SliderT } from './slider.types'
import { normalizeSliderValues, resolveSliderEdges } from './utils'

function toArrayValue(value: number | ReadonlyArray<number>): Array<number> {
  return typeof value === 'number' ? [value] : [...value]
}

/**
 * Range slider for choosing a number or range by moving one or more thumbs; a number `value` gives
 * one thumb and an array gives a range. Use `NumberInput` when the value is typed and stepped
 * rather than dragged, and `BoldSlider` for a compact single value with the label inside the track.
 * Controlled with `value` and `onValueChange`, or uncontrolled with `defaultValue`; wrap it in
 * `Field` for a label and messages, or set `aria-label`.
 */
const SLIDER_NAV_KEYS = new Set([
  'ArrowUp',
  'ArrowRight',
  'ArrowDown',
  'ArrowLeft',
  'Home',
  'End',
  'PageUp',
  'PageDown',
])

function sameSliderValue(a: SliderT.Value | undefined, b: SliderT.Value | undefined): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false
    }
    return a.every((item, index) => Object.is(item, b[index]))
  }
  return Object.is(a, b)
}

export function Slider<TValue extends SliderT.Value = SliderT.Value>(
  props: SliderProps<TValue>,
): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_CONTENT_OMIT_KEYS,
    ...CONTROLLABLE_VALUE_OMIT_KEYS,
    ...FORM_CONTROL_OMIT_KEYS,
    ...FOCUS_EVENT_OMIT_KEYS,
    'ref',
    'inputRef',
    'id',
    'form',
    'min',
    'max',
    'step',
    'minStepsBetweenThumbs',
    'markers',
    'allowThumbCrossing',
    'thumbAlignment',
    'onValueCommit',
    'orientation',
    'reversed',
    'size',
    'aria-label',
    'translations',
    'formatOptions',
  )
  const cn = useCn()
  const themeField = useFieldContext()
  const { locale, dir } = useLocale()
  const messages = useMessages('slider', defaultSliderMessages, () => props.translations)

  const {
    slots: { root: rootSlot, track: trackSlot, range: rangeSlot },
    variants,
    slotWith,
  } = useRecipe(sliderRecipe, props, {
    data: {
      root: {
        invalid: () => field.invalid(),
        required: () => field.required(),
        readonly: () => field.readOnly(),
        multiple: () => isMultiple(),
        // The slider owns drags on its own axis, so a swipe-to-dismiss drawer
        // arbitrates touches that start on it like a native scroller.
        swipeIgnore: () => (merged.orientation === 'vertical' ? 'y' : 'x'),
      },
      range: {
        empty: () => {
          const values = currentValues()
          if (values.length !== 1) {
            return false
          }
          const val = values[0]
          return val !== undefined && getValuePercent(val) === 0
        },
        multiple: () => isMultiple(),
      },
    },
    context: () => ({ variants: { size: themeField?.size } }),
  })

  const merged = mergeDefinedProps(
    {
      min: 0,
      max: 100,
      minStepsBetweenThumbs: 0,
      allowThumbCrossing: true,
      reversed: false,
    },
    props,
    {
      get orientation(): Orientation {
        return variants.orientation ?? 'horizontal'
      },
    },
  )

  const generatedId = createId(() => merged.id, 'slider')
  const field = useFormField(merged, {
    get defaultId() {
      return generatedId()
    },
  })

  const isArrayMode = createMemo(() => {
    const val = merged.value
    if (val !== undefined) {
      return Array.isArray(val)
    }
    return Array.isArray(merged.defaultValue)
  })

  const normalizedControlled = createMemo(() =>
    normalizeSliderValues(merged.value, merged.min, merged.min, merged.max),
  )

  const initialValues = untrack(
    () =>
      normalizeSliderValues(
        merged.value ?? merged.defaultValue ?? merged.min,
        merged.min,
        merged.min,
        merged.max,
      ) ?? [merged.min],
  )

  const [uncontrolledValues, setUncontrolledValues] = createSignal<Array<number>>(initialValues)

  const currentValues = createMemo<Array<number>>(
    () => normalizedControlled() ?? uncontrolledValues(),
  )

  const toPublicValue = (values: ReadonlyArray<number>): TValue =>
    (isArrayMode() ? [...values] : (values[0] ?? merged.min)) as TValue

  const controlledPublicValue = createMemo(() => {
    const controlled = normalizedControlled()
    return controlled ? toPublicValue(controlled) : undefined
  })

  const initialDefaultValue = untrack(() => toPublicValue(initialValues))

  const definedStep = createMemo(() => {
    if (merged.step === undefined) {
      return 1
    }
    return Number.isFinite(merged.step) && merged.step > 0 ? merged.step : undefined
  })

  const largeStep = createMemo(() => {
    const range = merged.max - merged.min
    const step = definedStep()
    const tenth = range / 10
    if (!step) {
      return tenth
    }
    return Math.max(step, Math.round(tenth / step) * step)
  })

  const thumbCollisionBehavior = createMemo<'swap' | 'none'>(() =>
    merged.minStepsBetweenThumbs > 0 || !merged.allowThumbCrossing ? 'none' : 'swap',
  )

  const getValuePercent = (value: number): number =>
    clamp((value - merged.min) / (merged.max - merged.min), 0, 1)

  const effectiveDir = createMemo<'ltr' | 'rtl'>(() => {
    const explicit = (props as { dir?: string }).dir
    if (explicit === 'rtl' || explicit === 'ltr') {
      return explicit
    }
    const providerDir = dir()
    if (providerDir === 'rtl' || providerDir === 'ltr') {
      return providerDir
    }
    if (typeof document !== 'undefined' && document.documentElement.getAttribute('dir') === 'rtl') {
      return 'rtl'
    }
    return 'ltr'
  })

  const startEdge = createMemo(
    () =>
      resolveSliderEdges(merged.orientation, merged.reversed, effectiveDir() === 'rtl').startEdge,
  )

  const markerStep = createMemo(() => {
    if (typeof merged.markers === 'number') {
      return Number.isFinite(merged.markers) && merged.markers > 0 ? merged.markers : undefined
    }
    if (merged.markers === true) {
      return definedStep()
    }
    return undefined
  })

  const markerValues = createMemo<Array<number>>(() => {
    const step = markerStep()
    if (!step) {
      return []
    }
    const count = Math.floor((merged.max - merged.min) / step)
    if (count < 2) {
      return []
    }
    const values: Array<number> = []
    for (let index = 1; index < count; index++) {
      const value = merged.min + index * step
      if (value < merged.max) {
        values.push(value)
      }
    }
    return values
  })

  const isMarkerInRange = (value: number): boolean => {
    const values = currentValues()
    if (values.length <= 1) {
      return value <= (values[0] ?? merged.min)
    }
    const first = values[0] ?? merged.min
    const last = values.at(-1) ?? merged.min
    return value >= first && value <= last
  }

  const getMarkerStyle = (value: number): JSX.CSSProperties => {
    const percent = getValuePercent(value) * 100
    return { [startEdge()]: `${percent}%` }
  }

  const thumbCount = createMemo(() => currentValues().length)
  const isMultiple = createMemo(() => thumbCount() > 1)

  let rootEl: HTMLDivElement | undefined
  let pendingKeyboardCommit: TValue | undefined
  let hasPendingKeyboardCommit = false

  const flushKeyboardCommit = (): void => {
    if (!hasPendingKeyboardCommit) {
      return
    }
    const committed = pendingKeyboardCommit as TValue
    hasPendingKeyboardCommit = false
    pendingKeyboardCommit = undefined
    field.setFormValue(committed)
    merged.onValueCommit?.(committed)
    field.emit('change')
  }

  const handleThumbKeyUp = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || !SLIDER_NAV_KEYS.has(event.key)) {
      return
    }
    flushKeyboardCommit()
  }

  createEffect(
    () => merged.value,
    (controlled) => {
      if (controlled === undefined || !hasPendingKeyboardCommit) {
        return
      }
      if (!sameSliderValue(controlled, pendingKeyboardCommit)) {
        hasPendingKeyboardCommit = false
        pendingKeyboardCommit = undefined
      }
    },
    { defer: true },
  )

  const getForm = (): HTMLFormElement | null => {
    const explicitFormId = untrack(() => merged.form)
    if (explicitFormId && rootEl) {
      const candidate = rootEl.ownerDocument.getElementById(explicitFormId)
      if (candidate instanceof HTMLFormElement) {
        return candidate
      }
    }
    return rootEl?.closest('form') ?? null
  }

  useFormReset(getForm, () => {
    hasPendingKeyboardCommit = false
    pendingKeyboardCommit = undefined
    if (merged.value === undefined) {
      setUncontrolledValues(initialValues)
      field.setFormValue(initialDefaultValue)
    }
    const targetValues = merged.value === undefined ? initialValues : untrack(currentValues)
    const inputs = rootEl?.querySelectorAll<HTMLInputElement>('input[type="range"]')
    inputs?.forEach((input, index) => {
      const val = targetValues[index]
      if (val !== undefined) {
        const str = String(val)
        input.defaultValue = str
        input.value = str
      }
    })
  })

  onSettled(() => {
    if (field.value() === undefined) {
      field.setFormValue(toPublicValue(currentValues()))
    }
  })

  const child = resolvePropsChildren(props as { children?: JSX.Element })

  const handleThumbFocus = (event: FocusEvent): void => {
    const related = event.relatedTarget as Node | null
    if (related && rootEl?.contains(related)) {
      return
    }
    callHandler(
      event as FocusEvent & { currentTarget: HTMLDivElement; target: Element },
      props.onFocus,
    )
    field.emit('focus', event)
  }

  const handleThumbBlur = (event: FocusEvent): void => {
    flushKeyboardCommit()
    const related = event.relatedTarget as Node | null
    if (related && rootEl?.contains(related)) {
      return
    }
    callHandler(
      event as FocusEvent & { currentTarget: HTMLDivElement; target: Element },
      props.onBlur,
    )
    field.emit('blur', event)
  }

  return (
    <DirectionProvider direction={effectiveDir()}>
      <UiSlider.Root
        id={`${field.id()}-root`}
        value={controlledPublicValue() ?? toPublicValue(currentValues())}
        defaultValue={initialDefaultValue}
        min={merged.min}
        max={merged.max}
        step={definedStep() ?? 'any'}
        largeStep={largeStep()}
        minStepsBetweenValues={merged.minStepsBetweenThumbs}
        orientation={merged.orientation}
        disabled={field.disabled()}
        readOnly={field.readOnly()}
        reversed={merged.reversed}
        name={field.name()}
        form={merged.form}
        format={merged.formatOptions}
        locale={locale()}
        thumbAlignment={merged.thumbAlignment === 'contain' ? 'edge' : 'center'}
        thumbCollisionBehavior={thumbCollisionBehavior()}
        onValueChange={(nextValue) => {
          const nextArray = toArrayValue(nextValue)
          if (merged.value === undefined) {
            setUncontrolledValues(nextArray)
          }
          const pub = toPublicValue(nextArray)
          field.setFormValue(pub)
          merged.onValueChange?.(pub)
          field.emit('input')
        }}
        onValueCommitted={(nextValue, details) => {
          const nextArray = toArrayValue(nextValue)
          const pub = toPublicValue(nextArray)
          if (details.reason === 'keyboard') {
            pendingKeyboardCommit = pub
            hasPendingKeyboardCommit = true
            return
          }
          hasPendingKeyboardCommit = false
          pendingKeyboardCommit = undefined
          field.setFormValue(pub)
          merged.onValueCommit?.(pub)
          field.emit('change')
        }}
        render={(uiRootProps) => (
          <div
            {...uiRootProps}
            data-slot="slider"
            {...rootSlot}
            {...rest}
            {...mergeUiSlotProps(uiRootProps, rootSlot, cn)}
            aria-label={props['aria-label']}
            {...field.ariaAttrs()}
            ref={(element: HTMLDivElement) => {
              if (typeof uiRootProps.ref === 'function') {
                uiRootProps.ref(element)
              }
              rootEl = element
              const ref = untrack(() => props.ref)
              if (typeof ref === 'function') {
                ref(element)
              }
            }}
          >
            {uiRootProps.children}
          </div>
        )}
      >
        <UiSlider.Control
          class={
            merged.orientation === 'vertical'
              ? 'flex flex-col items-center relative h-full w-full rounded-[inherit]'
              : 'flex items-center relative w-full h-full rounded-[inherit]'
          }
          render={(controlProps, uiState) => {
            const resolvedChildren = createMemo(() => {
              const value = child() as SliderT.Base<TValue>['children']
              if (typeof value !== 'function') {
                return value
              }
              return renderWithProps<SliderT.ChildrenRenderProps<TValue>>(value, {
                get value() {
                  return toPublicValue(uiState.values)
                },
                get values() {
                  return [...uiState.values]
                },
                get percentages() {
                  return uiState.values.map(getValuePercent)
                },
                get dragging() {
                  return uiState.dragging
                },
                get startEdge() {
                  return startEdge()
                },
              })
            })

            return (
              <div {...controlProps}>
                <UiSlider.Track data-slot="slider-track" {...trackSlot}>
                  <UiSlider.Indicator data-slot="slider-range" {...rangeSlot} />

                  <Show when={merged.markers}>
                    <For each={markerValues()}>
                      {(markerValue) => {
                        const markerSlot = slotWith('marker', {
                          enforced: () => ({ style: getMarkerStyle(markerValue) }),
                          data: {
                            active: () => isMarkerInRange(markerValue),
                          },
                        })

                        return <div data-slot="slider-marker" {...markerSlot} />
                      }}
                    </For>
                  </Show>
                </UiSlider.Track>

                <Repeat count={thumbCount()}>
                  {(thumbIndex) => {
                    const thumbSlot = slotWith('thumb', {
                      data: {
                        invalid: field.invalid,
                        required: field.required,
                      },
                    })

                    return (
                      <UiSlider.Thumb
                        index={thumbIndex}
                        data-slot="slider-thumb"
                        {...thumbSlot}
                        inputRef={
                          thumbIndex === 0
                            ? (element) => {
                                field.setControlRef(element)
                                const ref = untrack(() => Reflect.get(props, 'inputRef'))
                                if (typeof ref === 'function') {
                                  ref(element)
                                }
                              }
                            : undefined
                        }
                        getAriaLabel={(index) =>
                          messages().thumb({
                            index,
                            total: uiState.values.length,
                          })
                        }
                        getAriaValueText={(formattedValue, value, index) =>
                          messages().valueText({
                            value,
                            text: formattedValue,
                            index,
                            total: uiState.values.length,
                          })
                        }
                        onKeyUp={handleThumbKeyUp}
                        onFocus={handleThumbFocus}
                        onBlur={handleThumbBlur}
                      />
                    )
                  }}
                </Repeat>

                {resolvedChildren()}
              </div>
            )
          }}
        />
      </UiSlider.Root>
    </DirectionProvider>
  )
}
