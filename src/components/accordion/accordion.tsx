import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Accordion as UiAccordion } from 'brace-ui/accordion'
import { DEV, For, Show, createEffect, createMemo, createSignal, onFlush, omit } from 'solid-js'

import { pickSlotOverrides, useRecipe } from '../../provider'
import type { SlotOverrides } from '../../provider'
import { createControllableValue } from '../../shared/controllable-value'
import type { DisclosureState } from '../../shared/disclosure-state'
import { createDisclosureState } from '../../shared/disclosure-state'
import { createKeyDownHandler, createKeyUpHandler } from '../../shared/keyboard'
import { CONTROLLABLE_VALUE_OMIT_KEYS, ROOT_STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { renderWithProps } from '../../shared/render-with-props'
import { createId, mergeDefinedProps } from '../../shared/utils'
import { Icon } from '../icon'

import { accordionRecipe } from './accordion.recipe'
import type { AccordionStyleSlot } from './accordion.style-types'
import type { AccordionProps } from './accordion.types'
function AccordionItemPanel(props: {
  disclosure: DisclosureState
  contentId: string
  triggerId: string
  slotOverrides: SlotOverrides<Extract<keyof AccordionStyleSlot, string>>
  children: JSX.Element
}): JSX.Element {
  const {
    slots: { content: contentSlot },
  } = useRecipe(
    accordionRecipe,
    {},
    {
      varsSlot: 'content',
      data: {
        content: {
          closed: () => props.disclosure.closed(),
          expanded: () => props.disclosure.open(),
        },
      },
      context: () => props.slotOverrides,
      own: {
        content: () => ({
          style: {
            '--mo-collapsible-content-height': `${props.disclosure.contentHeight()}px`,
          },
        }),
      },
      enforced: {
        content: () => ({
          style: {
            animation: props.disclosure.initialOpen() ? 'none' : undefined,
            height: props.disclosure.initialOpen() ? 'auto' : undefined,
          },
        }),
      },
    },
  )

  const [element, setElement] = createSignal<HTMLDivElement>()
  createEffect(element, (node) => {
    if (!node) {
      return
    }
    return props.disclosure.registerContentElement(node)
  })

  return (
    <UiAccordion.Panel
      keepMounted
      ref={setElement}
      id={props.contentId}
      aria-labelledby={props.triggerId}
      aria-hidden={props.disclosure.ariaHidden()}
      hidden={props.disclosure.hidden()}
      inert={props.disclosure.inert()}
      data-slot="accordion-content"
      render={(renderProps) => {
        const cleanProps = omit(renderProps, 'data-disabled')
        return <div {...cleanProps} />
      }}
      {...contentSlot}
    >
      {props.children}
    </UiAccordion.Panel>
  )
}

/**
 * Stacked disclosure component with single or multiple expanded sections, driven by an `items`
 * array. Use `Accordion` for several related disclosures that share one open-item policy, and
 * `Collapsible` for a single independent disclosure. `value`, `defaultValue`, and `onValueChange`
 * always use an array of item values, even when `multiple` is off.
 *
 * @example
 * ```tsx
 * import { createSignal } from 'solid-js'

 * import { Accordion } from 'moraine'

 *
 * const [open, setOpen] = createSignal<string[]>(['shipping'])
 *
 * <Accordion
 *   items={[
 *     { value: 'shipping', label: 'Shipping', content: 'Ships in two days.' },
 *     { value: 'returns', label: 'Returns', content: 'Free returns within 30 days.' },
 *   ]}
 *   value={open()}
 *   onValueChange={setOpen}
 * />
 * ```
 */
export function Accordion(props: AccordionProps): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    ...CONTROLLABLE_VALUE_OMIT_KEYS,
    'id',
    'multiple',
    'collapsible',
    'loop',
    'items',
    'disabled',
    'transition',
    'forceMount',
    'expandIcon',
    'headingLevel',
    'ref',
  )
  const {
    slots: {
      root: rootSlot,
      header: headerSlot,
      leading: leadingSlot,
      label: labelSlot,
      body: bodySlot,
    },
    slotWith,
  } = useRecipe(accordionRecipe, props, {
    data: {
      root: {
        disabled: () => merged.disabled,
      },
    },
  })

  const merged = mergeDefinedProps(
    {
      multiple: false,
      collapsible: true,
      loop: true,
      forceMount: false,
      expandIcon: 'icon-chevron-down',
      headingLevel: 3 as const,
    },
    props,
  )

  const rootId = createId(() => merged.id, 'accordion')
  const expandIcon = () => merged.expandIcon
  const headingTag = () => `h${merged.headingLevel}` as const
  const Heading = dynamic(headingTag)
  const [selectedValues, setSelectedValues] = createControllableValue<Array<string>>({
    value: () => merged.value,
    defaultValue: () => merged.defaultValue ?? [],
  })
  const warnedDuplicateValues = new Set<string>()
  const items = createMemo(() => {
    const list = merged.items ?? []
    if (DEV) {
      const values = list.map((item) => item.value)
      for (const value of new Set(values.filter((v, i) => values.indexOf(v) !== i))) {
        if (!warnedDuplicateValues.has(value)) {
          warnedDuplicateValues.add(value)
          console.warn(`[moraine] Accordion received duplicate item value "${value}".`)
        }
      }
    }
    return list
  })
  const triggerRefs = new Map<string, HTMLButtonElement>()
  let lastFocusedIndex = -1
  let lastFocusedValue: string | undefined

  function getEnabledItems(): Array<string> {
    if (merged.disabled) {
      return []
    }
    const result: Array<string> = []
    for (const item of items()) {
      if (!item.disabled && triggerRefs.has(item.value)) {
        result.push(item.value)
      }
    }
    return result
  }

  function setValue(nextValue: Array<string>): void {
    setSelectedValues(nextValue)
    merged.onValueChange?.(nextValue)
  }

  function toggleValue(itemValue: string): void {
    const currentValue = selectedValues()
    const isOpen = currentValue.includes(itemValue)

    if (merged.multiple) {
      setValue(
        isOpen
          ? currentValue.filter((valueItem) => valueItem !== itemValue)
          : [...currentValue, itemValue],
      )
      return
    }

    if (isOpen) {
      if (merged.collapsible) {
        setValue([])
      }
      return
    }

    setValue([itemValue])
  }

  function handleRootValueChange(nextValue: Array<string>): void {
    if (
      !merged.multiple &&
      !merged.collapsible &&
      nextValue.length === 0 &&
      selectedValues().length > 0
    ) {
      return
    }
    setValue(nextValue)
  }

  function focusTriggerByOffset(currentKey: string, offset: number): void {
    const enabled = getEnabledItems()
    const currentIndex = enabled.indexOf(currentKey)

    if (currentIndex === -1) {
      return
    }

    const nextIndex = currentIndex + offset

    if (!merged.loop && (nextIndex < 0 || nextIndex >= enabled.length)) {
      return
    }

    const target = enabled[(nextIndex + enabled.length) % enabled.length]
    if (target !== undefined) {
      triggerRefs.get(target)?.focus()
    }
  }

  function focusTriggerBoundary(last = false): void {
    const enabled = getEnabledItems()
    const target = enabled[last ? enabled.length - 1 : 0]
    if (target !== undefined) {
      triggerRefs.get(target)?.focus()
    }
  }

  const itemDisabledSnapshot = () => items().map((item) => item.disabled)

  createEffect(
    () => [itemDisabledSnapshot(), merged.disabled] as const,
    ([disabledItems, disabled]) => {
      const enabledItemCount = disabledItems.filter(
        (itemDisabled) => !disabled && !itemDisabled,
      ).length
      let cancelled = false

      onFlush(() => {
        if (cancelled || !lastFocusedValue || enabledItemCount === 0) {
          return
        }

        const currentTrigger = triggerRefs.get(lastFocusedValue)
        const ownerDocument = currentTrigger?.ownerDocument ?? document
        const activeElement = ownerDocument.activeElement
        if (activeElement !== ownerDocument.body && activeElement !== currentTrigger) {
          return
        }

        if (currentTrigger && !currentTrigger.disabled && currentTrigger.isConnected) {
          currentTrigger.focus()
          return
        }

        const enabled = getEnabledItems()
        const targetIndex = Math.min(lastFocusedIndex, enabled.length - 1)
        const target = enabled[Math.max(0, targetIndex)]
        if (target !== undefined) {
          triggerRefs.get(target)?.focus()
        }
      })

      return () => {
        cancelled = true
      }
    },
  )

  return (
    <UiAccordion.Root
      value={selectedValues()}
      multiple={merged.multiple}
      disabled={merged.disabled}
      loopFocus={merged.loop}
      keepMounted
      onValueChange={handleRootValueChange}
      data-slot="accordion"
      {...rootSlot}
      {...rest}
      ref={props.ref}
      id={rootId()}
    >
      <For each={items()}>
        {(item) => {
          const itemIdSegment = createId(undefined, 'accordion-item')
          const itemValue = () => item.value

          const disabled = createMemo(() => Boolean(merged.disabled || item.disabled))
          const icon = createMemo(() => item.icon)
          const label = createMemo(() => item.label)
          const expanded = createMemo(() => selectedValues().includes(itemValue()))
          const disclosure = createDisclosureState({
            open: expanded,
            disabled,
            transition: () => merged.transition !== false,
            forceMount: () => merged.forceMount,
            onBeforeMatch: () => {
              if (!disabled() && !expanded()) {
                toggleValue(itemValue())
              }
            },
          })
          const itemState = {
            closed: disclosure.closed,
            disabled,
            expanded,
          }
          const itemSlot = slotWith('item', {
            own: () => ({ class: item.class }),
            data: itemState,
          })
          const triggerSlot = slotWith('trigger', {
            data: itemState,
          })
          const trailingSlot = slotWith('trailing', {
            data: { expanded },
          })

          const triggerId = () => `${rootId()}-${itemIdSegment()}-trigger`
          const contentId = () => `${rootId()}-${itemIdSegment()}-content`
          let spaceKeyDown = false

          function Content(): JSX.Element {
            // Create this memo only after the expanded branch mounts so closed content is not evaluated and hydration creates nodes in the same order.
            const content = createMemo(() => item.content)

            return (
              <Show when={content()}>
                {(value) => {
                  const [body, setBody] = createSignal<HTMLDivElement>()
                  // Measure natural content, independently of the shell's animated height.
                  createEffect(body, (node) => {
                    if (!node) {
                      return
                    }
                    return disclosure.registerMeasureElement(node)
                  })
                  return (
                    <div ref={setBody} data-slot="accordion-body" {...bodySlot}>
                      {renderWithProps(value(), {
                        get expanded() {
                          return expanded()
                        },
                        get disabled() {
                          return disabled()
                        },
                        get value() {
                          return itemValue()
                        },
                      })}
                    </div>
                  )
                }}
              </Show>
            )
          }

          const handleTriggerKeyDown = createKeyDownHandler<HTMLButtonElement>({
            keys: {
              Enter: (event) => {
                if (!event.repeat && !disabled()) {
                  toggleValue(itemValue())
                }
              },
              ' ': (event) => {
                if (!event.repeat) {
                  spaceKeyDown = true
                }
              },
              ArrowDown: () => focusTriggerByOffset(itemValue(), 1),
              ArrowUp: () => focusTriggerByOffset(itemValue(), -1),
              Home: () => focusTriggerBoundary(),
              End: () => focusTriggerBoundary(true),
            },
          })

          const onTriggerKeyUp = createKeyUpHandler<HTMLButtonElement>({
            keys: {
              ' ': () => {
                const shouldToggle = spaceKeyDown && !disabled()
                spaceKeyDown = false

                if (shouldToggle) {
                  toggleValue(itemValue())
                }
              },
            },
          })

          const [triggerEl, setTriggerEl] = createSignal<HTMLButtonElement>()
          createEffect(
            () => [triggerEl(), itemValue()] as const,
            ([element, key]) => {
              if (!element) {
                return
              }
              disclosure.setTriggerElement(element)
              triggerRefs.set(key, element)
              return () => {
                if (triggerRefs.get(key) === element) {
                  triggerRefs.delete(key)
                }
              }
            },
          )

          return (
            <UiAccordion.Item
              value={itemValue()}
              disabled={disabled()}
              data-slot="accordion-item"
              {...itemSlot}
            >
              <UiAccordion.Header
                data-slot="accordion-header"
                render={(renderProps) => {
                  const cleanProps = omit(renderProps, 'data-disabled')
                  return <Heading {...cleanProps} />
                }}
                {...headerSlot}
              >
                <UiAccordion.Trigger
                  ref={setTriggerEl}
                  id={triggerId()}
                  aria-controls={contentId()}
                  aria-label={item.ariaLabel ?? (label() === undefined ? item.value : undefined)}
                  disabled={disabled()}
                  data-slot="accordion-trigger"
                  {...triggerSlot}
                  onClick={(event) => {
                    spaceKeyDown = false
                    if (event.defaultPrevented) {
                      event.preventBaseUIHandler()
                    }
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.key === 'ArrowDown' ||
                      event.key === 'ArrowUp' ||
                      event.key === 'Home' ||
                      event.key === 'End'
                    ) {
                      event.preventBaseUIHandler()
                    }
                    handleTriggerKeyDown(event)
                  }}
                  onKeyUp={onTriggerKeyUp}
                  onBlur={() => {
                    spaceKeyDown = false
                  }}
                  onFocus={() => {
                    lastFocusedIndex = items().indexOf(item)
                    lastFocusedValue = itemValue()
                  }}
                >
                  <Show when={icon()}>
                    {(value) => (
                      <Icon name={value()} data-slot="accordion-leading" {...leadingSlot} />
                    )}
                  </Show>

                  <Show when={label()}>
                    {(value) => (
                      <span data-slot="accordion-label" {...labelSlot}>
                        {value()}
                      </span>
                    )}
                  </Show>

                  <Show when={expandIcon()}>
                    {(name) => (
                      <Icon name={name()} data-slot="accordion-trailing" {...trailingSlot} />
                    )}
                  </Show>
                </UiAccordion.Trigger>
              </UiAccordion.Header>

              <AccordionItemPanel
                disclosure={disclosure}
                contentId={contentId()}
                triggerId={triggerId()}
                slotOverrides={pickSlotOverrides(props)}
              >
                <Show when={disclosure.shouldMount()}>
                  <Content />
                </Show>
              </AccordionItemPanel>
            </UiAccordion.Item>
          )
        }}
      </For>
    </UiAccordion.Root>
  )
}
