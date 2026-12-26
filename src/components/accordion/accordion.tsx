import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Accordion as UiAccordion } from 'brace-ui/accordion'
import { DEV, For, Show, createMemo, omit } from 'solid-js'

import { pickSlotOverrides, useRecipe } from '../../provider'
import type { SlotOverrides } from '../../provider'
import { createControllableValue } from '../../shared/controllable-value'
import { CONTROLLABLE_VALUE_OMIT_KEYS, ROOT_STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { renderWithProps } from '../../shared/render-with-props'
import { createId, mergeDefinedProps } from '../../shared/utils'
import { Icon } from '../icon'

import { accordionRecipe } from './accordion.recipe'
import type { AccordionStyleSlot } from './accordion.style-types'
import type { AccordionProps } from './accordion.types'
function AccordionItemPanel(props: {
  expanded: boolean
  transition: boolean
  forceMount: boolean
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
          closed: () => !props.expanded,
          expanded: () => props.expanded,
        },
      },
      context: () => props.slotOverrides,
      enforced: {
        content: () => (props.transition ? undefined : { style: { transition: 'none' } }),
      },
    },
  )

  return (
    <UiAccordion.Panel
      keepMounted={props.forceMount}
      hiddenUntilFound={props.forceMount}
      id={props.contentId}
      aria-labelledby={props.triggerId}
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
  function setValue(nextValue: Array<string>): void {
    setSelectedValues(nextValue)
    merged.onValueChange?.(nextValue)
  }

  return (
    <UiAccordion.Root
      value={selectedValues()}
      multiple={merged.multiple}
      disabled={merged.disabled}
      collapsible={merged.multiple || merged.collapsible}
      onValueChange={setValue}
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
          const itemState = {
            closed: () => !expanded(),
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

          function Content(): JSX.Element {
            // brace-ui mounts the panel only while open (or with `forceMount`), so closed content is not evaluated.
            const content = createMemo(() => item.content)

            return (
              <Show when={content()}>
                {(value) => (
                  <div data-slot="accordion-body" {...bodySlot}>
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
                )}
              </Show>
            )
          }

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
                  id={triggerId()}
                  aria-label={item.ariaLabel ?? (label() === undefined ? item.value : undefined)}
                  disabled={disabled()}
                  data-slot="accordion-trigger"
                  {...triggerSlot}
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
                expanded={expanded()}
                transition={merged.transition !== false}
                forceMount={merged.forceMount}
                contentId={contentId()}
                triggerId={triggerId()}
                slotOverrides={pickSlotOverrides(props)}
              >
                <Content />
              </AccordionItemPanel>
            </UiAccordion.Item>
          )
        }}
      </For>
    </UiAccordion.Root>
  )
}
