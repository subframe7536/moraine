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
import { resolveTextDirection } from '../../shared/direction'
import type { TextDirection } from '../../shared/direction'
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
  invokeRef,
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

// Value-space direction of each key that can step a thumb into its neighbor.
const KEY_DIRECTIONS: Record<string, 1 | -1 | undefined> = {
  ArrowUp: 1,
  ArrowRight: 1,
  PageUp: 1,
  ArrowDown: -1,
  ArrowLeft: -1,
  PageDown: -1,
}

function sameSliderValue(a: SliderT.Value | undefined, b: SliderT.Value | undefined): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false
    }
    return a.every((item, index) => Object.is(item, b[index]))
  }
  return Object.is(a, b)
}

/**
 * Range slider for choosing a number or range by moving one or more thumbs; a number `value` gives
 * one thumb and an array gives a range. Use `NumberInput` when the value is typed and stepped
 * rather than dragged, and `BoldSlider` for a compact single value with the label inside the track.
 * Controlled with `value` and `onValueChange`, or uncontrolled with `defaultValue`; wrap it in
 * `Field` for a label and messages, or set `aria-label`.
 */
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
        // Dragging state belongs to the root and the dragged thumb only.
        dragging: () => false,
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

  const [rootElement, setRootElement] = createSignal<HTMLDivElement>()
  const [firstInput, setFirstInput] = createSignal<HTMLInputElement>()
  // The first range input carries the control id, so a Field label's `for` targets it. brace only
  // assigns its own generated id, so the control id is applied once the input exists.
  createEffect(
    () => ({ input: firstInput(), id: field.id() }),
    ({ input, id }) => {
      if (input) {
        input.id = id
      }
    },
  )
  // Without an explicit or provider direction, follow a `dir` ancestor, `<html dir>`, or the
  // computed style of the mounted root.
  const effectiveDir = createMemo<TextDirection>(() =>
    resolveTextDirection((props as { dir?: string }).dir, dir(), rootElement()),
  )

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
    if (!step || merged.max <= merged.min) {
      return []
    }
    // Markers sit strictly between min and max; the epsilon absorbs float error such as 0.3 / 0.1,
    // and the last marker before max is kept when the range is not a multiple of the interval.
    const count = Math.ceil((merged.max - merged.min) / step - 1e-9) - 1
    return Array.from({ length: Math.max(count, 0) }, (_, index) => merged.min + step * (index + 1))
  })

  const isMarkerInRange = (value: number): boolean => {
    const values = currentValues()
    const start = values.length > 1 ? Math.min(...values) : merged.min
    const end = values.length > 0 ? Math.max(...values) : merged.min
    // Step multiples accumulate float error, e.g. 0.1 * 6 = 0.6000000000000001.
    const tolerance = Math.abs(merged.max - merged.min) * 1e-9
    return value >= start - tolerance && value <= end + tolerance
  }

  const getMarkerStyle = (value: number): JSX.CSSProperties => {
    const percent = getValuePercent(value) * 100
    return { [startEdge()]: `${percent}%` }
  }

  const thumbCount = createMemo(() => currentValues().length)
  // brace marks every thumb while any of them drags. The dragged thumb is the focused one, or the
  // pressed one until brace moves focus to it on the next frame.
  const [pressedThumb, setPressedThumb] = createSignal(-1)
  const isDraggedThumb = (
    state: { dragging: boolean; activeThumbIndex: number },
    index: number,
  ): boolean => {
    if (!state.dragging) {
      return false
    }
    if (state.activeThumbIndex >= 0) {
      return state.activeThumbIndex === index
    }
    return thumbCount() === 1 || pressedThumb() === index
  }
  const isMultiple = createMemo(() => thumbCount() > 1)

  let rootEl: HTMLDivElement | undefined

  // A drag whose value the parent replaced with a different controlled value is not committed.
  let lastEmittedValue: TValue | undefined
  let hasEmittedValue = false
  let staleInteraction = false
  createEffect(
    () => merged.value,
    (controlled) => {
      if (controlled !== undefined && hasEmittedValue) {
        staleInteraction = !sameSliderValue(controlled, lastEmittedValue)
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
    // Refs run before the root is attached, so read its inherited direction once it is mounted.
    setRootElement(rootEl)
    if (field.value() === undefined) {
      field.setFormValue(toPublicValue(currentValues()))
    }
  })

  const child = resolvePropsChildren(props as { children?: JSX.Element })

  // brace clamps keyboard steps at the neighbor thumb and never hands focus over, so a blocked thumb
  // feels stuck. Moraine keeps the previous behavior: with `thumbCollisionBehavior` `none` the
  // focus moves to the neighbor, otherwise the key is forwarded so the neighbor takes the step.
  // brace-ui has no prop to step a neighbor thumb, so the hand-off re-dispatches the key on the
  // neighbor's input. The event must bubble because Solid delegates `keydown` to the document; the
  // neighbor's handler stops it there, so ancestors see the original key press only once.
  const forwardedKeyDowns = new WeakSet<Event>()
  const handleThumbKeyDown = (event: KeyboardEvent, index: number): void => {
    if (forwardedKeyDowns.has(event)) {
      event.stopPropagation()
      return
    }
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) {
      return
    }
    const direction = KEY_DIRECTIONS[event.key]
    if (!direction || thumbCount() < 2) {
      return
    }
    const horizontalFlip =
      effectiveDir() === 'rtl' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    const step = direction * (horizontalFlip ? -1 : 1) * (merged.reversed ? -1 : 1)
    const values = currentValues()
    const current = values[index]
    const neighborIndex = index + step
    const neighbor = values[neighborIndex]
    if (current === undefined || neighbor === undefined) {
      return
    }
    const gap = merged.minStepsBetweenThumbs * (definedStep() ?? 1)
    const blocked = step > 0 ? current + gap >= neighbor : current - gap <= neighbor
    if (!blocked) {
      return
    }
    const inputs = rootEl?.querySelectorAll<HTMLInputElement>('input[type="range"]')
    const neighborInput = inputs?.[neighborIndex]
    if (!neighborInput) {
      return
    }
    if (thumbCollisionBehavior() === 'none') {
      event.preventDefault()
      neighborInput.focus()
      return
    }
    // Overlapping thumbs: the neighbor takes the step, so the pair moves apart one step at a time.
    // Kept as a synthetic dispatch because brace-ui 0.6.6 has no neighbor-thumb step prop.
    event.preventDefault()
    const forwarded = new KeyboardEvent('keydown', {
      key: event.key,
      shiftKey: event.shiftKey,
      bubbles: true,
      cancelable: true,
    })
    forwardedKeyDowns.add(forwarded)
    neighborInput.dispatchEvent(forwarded)
    // brace re-focuses the thumb it steps, so hand focus back to the thumb that has the key.
    if (event.currentTarget instanceof HTMLElement) {
      event.currentTarget.focus()
    }
  }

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
          lastEmittedValue = pub
          hasEmittedValue = true
          staleInteraction = false
          field.setFormValue(pub)
          merged.onValueChange?.(pub)
          field.emit('input')
        }}
        onValueCommitted={(nextValue) => {
          const nextArray = toArrayValue(nextValue)
          const pub = toPublicValue(nextArray)
          const stale = staleInteraction
          staleInteraction = false
          hasEmittedValue = false
          lastEmittedValue = undefined
          if (stale) {
            return
          }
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
              invokeRef(uiRootProps.ref, element)
              rootEl = element
              invokeRef(
                untrack(() => props.ref),
                element,
              )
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
                        // brace marks every thumb while any drags; only the dragged one scales.
                        dragging: () => isDraggedThumb(uiState, thumbIndex),
                        invalid: field.invalid,
                        required: field.required,
                      },
                    })

                    return (
                      <UiSlider.Thumb
                        index={thumbIndex}
                        data-slot="slider-thumb"
                        {...thumbSlot}
                        onPointerDown={() => setPressedThumb(thumbIndex)}
                        onKeyDown={(event) => handleThumbKeyDown(event, thumbIndex)}
                        inputRef={
                          thumbIndex === 0
                            ? (element) => {
                                field.setControlRef(element)
                                setFirstInput(element)
                                invokeRef(
                                  untrack(() => Reflect.get(props, 'inputRef')),
                                  element,
                                )
                              }
                            : undefined
                        }
                        aria-labelledby={field.ariaAttrs()['aria-labelledby']}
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
