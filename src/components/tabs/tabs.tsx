import type { JSX } from '@solidjs/web'
import { DirectionProvider } from 'brace-ui/direction-provider'
import { Tabs as UiTabs } from 'brace-ui/tabs'
import { DEV, For, Show, createMemo, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { useLocale } from '../../provider/locale/locale-context'
import { createControllableValue } from '../../shared/controllable-value'
import {
  CONTROLLABLE_VALUE_OMIT_KEYS,
  ROOT_STYLE_OMIT_KEYS,
  VARIANT_SIZE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { renderWithProps } from '../../shared/render-with-props'
import { createId, mergeDefinedProps, toIdSegment } from '../../shared/utils'
import { Icon } from '../icon'

import { tabsRecipe } from './tabs.recipe'
import type { TabsProps, TabsT } from './tabs.types'
interface NormalizedTabItem extends TabsT.Item {
  instanceKey: string
  rawItem: TabsT.Item
}

/**
 * Tabbed navigation component with configurable orientation and variant styles, built from an
 * `items` array. Use it to switch between peer panels within the same page context; use links
 * when each destination needs its own URL, `Stepper` for a fixed sequence, and `NavigationMenu`
 * for website destinations with expandable panels. Controlled with `value` and `onValueChange`,
 * or uncontrolled with `defaultValue`. Each item needs a unique `value`; pass a component as
 * `content` so a panel is only built while its tab is selected.
 *
 * @example
 * ```tsx
 * import { createSignal } from 'solid-js'

 * import { Tabs } from 'moraine'

 *
 * const [tab, setTab] = createSignal('account')
 *
 * <Tabs
 *   value={tab()}
 *   onValueChange={setTab}
 *   items={[
 *     { value: 'account', label: 'Account', content: () => <p>Profile settings</p> },
 *     { value: 'security', label: 'Security', content: () => <p>Password and 2FA</p> },
 *     { value: 'billing', label: 'Billing', disabled: true },
 *   ]}
 * />
 * ```
 */
export function Tabs(props: TabsProps): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    ...VARIANT_SIZE_OMIT_KEYS,
    ...CONTROLLABLE_VALUE_OMIT_KEYS,
    'id',
    'orientation',
    'activationMode',
    'disabled',
    'loop',
    'items',
    'aria-label',
    'aria-labelledby',
  )
  const {
    slots: {
      root: rootSlot,
      list: listSlot,
      indicator: indicatorSlot,
      leading: leadingSlot,
      label: labelSlot,
      content: contentSlot,
    },
    slotWith,
    variants,
  } = useRecipe(tabsRecipe, props, {
    data: {
      root: {
        disabled: (): boolean | undefined => merged.disabled,
      },
      content: { selected: true },
    },
  })
  const direction = useLocale().dir
  const merged = mergeDefinedProps(
    {
      get orientation() {
        return variants.orientation
      },
    },
    props,
  )

  const rootId = createId(() => merged.id, 'tabs')
  const [requestedValue, setRequestedValue] = createControllableValue<string | undefined>({
    value: () => merged.value,
    defaultValue: () => merged.defaultValue,
  })
  const warnedDuplicateValues = new Set<string>()

  const normalizedItems = createMemo<Array<NormalizedTabItem>>((previous) => {
    const previousCache = new Map<string, NormalizedTabItem>(
      (previous ?? []).map((entry) => [entry.instanceKey, entry]),
    )
    const occurrences = new Map<string, number>()

    return (merged.items ?? []).map((item, index) => {
      const value = item.value ?? ''
      if (DEV) {
        if (item.value === undefined || item.value === null) {
          console.warn(`[moraine] Tabs item at index ${index} is missing a required "value".`)
        } else if (occurrences.has(value) && !warnedDuplicateValues.has(value)) {
          warnedDuplicateValues.add(value)
          console.warn(`[moraine] Tabs received duplicate item value "${value}".`)
        }
      }
      const occurrence = occurrences.get(value) ?? 0
      occurrences.set(value, occurrence + 1)
      const instanceKey = `${toIdSegment(value)}-${occurrence}`
      const disabled = item.disabled || occurrence > 0

      const cached = previousCache.get(instanceKey)
      if (
        cached &&
        cached.rawItem === item &&
        cached.disabled === disabled &&
        cached.label === item.label &&
        cached.ariaLabel === item.ariaLabel &&
        cached.icon === item.icon
      ) {
        return cached
      }

      return {
        rawItem: item,
        value,
        instanceKey,
        label: item.label,
        ariaLabel: item.ariaLabel,
        icon: item.icon,
        disabled,
        get content() {
          return item.content
        },
      }
    })
  })
  const firstEnabledItem = createMemo(() => normalizedItems().find((item) => !item.disabled))
  const selectedItem = createMemo(() => {
    const candidate = requestedValue()

    if (candidate !== undefined) {
      const requestedItem = normalizedItems().find(
        (item) => item.value === candidate && !item.disabled,
      )

      if (requestedItem) {
        return requestedItem
      }
    }

    return firstEnabledItem()
  })
  const selectedValue = createMemo(() => selectedItem()?.value)
  const selectedKey = createMemo(() => selectedItem()?.instanceKey)
  function getTriggerId(key: string): string {
    return `${rootId()}-${key}-trigger`
  }

  function getContentId(key: string): string {
    return `${rootId()}-${key}-content`
  }

  function selectValue(nextValue: string): void {
    if (merged.disabled || nextValue === selectedValue()) {
      return
    }

    setRequestedValue(nextValue)

    merged.onValueChange?.(nextValue)
  }

  return (
    <DirectionProvider direction={direction()}>
      <UiTabs.Root
        value={selectedKey() ?? null}
        orientation={merged.orientation ?? undefined}
        onValueChange={(nextKey) => {
          const item = normalizedItems().find((candidate) => candidate.instanceKey === nextKey)
          if (item) {
            selectValue(item.value)
          }
        }}
        data-slot="tabs"
        {...rootSlot}
        {...rest}
        id={rootId()}
      >
        <UiTabs.List
          activateOnFocus={
            merged.activationMode === 'automatic' || merged.activationMode === undefined
          }
          loopFocus={merged.loop ?? true}
          skipDisabled
          aria-label={props['aria-label']}
          aria-labelledby={props['aria-labelledby']}
          aria-orientation={merged.orientation ?? undefined}
          data-slot="tabs-list"
          {...listSlot}
        >
          <UiTabs.Indicator data-slot="tabs-indicator" {...indicatorSlot} />

          <For each={normalizedItems()}>
            {(item) => {
              const selected = createMemo(() => selectedKey() === item.instanceKey)
              const isDisabled = createMemo(() => Boolean(merged.disabled || item.disabled))
              const triggerSlot = slotWith('trigger', {
                data: {
                  selected,
                  disabled: isDisabled,
                },
              })
              return (
                <UiTabs.Tab
                  value={item.instanceKey}
                  id={getTriggerId(item.instanceKey)}
                  aria-controls={selected() ? getContentId(item.instanceKey) : undefined}
                  aria-label={item.ariaLabel}
                  disabled={isDisabled()}
                  render={(renderProps) => (
                    <button {...renderProps} disabled={isDisabled()} aria-disabled={undefined} />
                  )}
                  data-slot="tabs-trigger"
                  {...triggerSlot}
                >
                  <Show when={item.icon}>
                    <span data-slot="tabs-leading" {...leadingSlot}>
                      <Icon name={item.icon} />
                    </span>
                  </Show>

                  <Show when={typeof item.label === 'string'} fallback={item.label}>
                    <span data-slot="tabs-label" {...labelSlot}>
                      {item.label}
                    </span>
                  </Show>
                </UiTabs.Tab>
              )
            }}
          </For>
        </UiTabs.List>

        <For each={normalizedItems()}>
          {(item) => (
            <UiTabs.Panel
              value={item.instanceKey}
              id={getContentId(item.instanceKey)}
              aria-labelledby={getTriggerId(item.instanceKey)}
              data-slot="tabs-content"
              {...contentSlot}
            >
              {renderWithProps(item.content, {
                get value() {
                  return item.value
                },
              })}
            </UiTabs.Panel>
          )}
        </For>
      </UiTabs.Root>
    </DirectionProvider>
  )
}
