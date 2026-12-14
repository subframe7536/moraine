import type { JSX } from '@solidjs/web'
import { Menu as UiMenu } from '@subf/ui/menu'
import type { Component } from 'solid-js'
import { createMemo, createUniqueId, For, Match, Show, Switch } from 'solid-js'

import { useCn } from '../../../../provider/cn-context'
import type { Cn } from '../../../../theme/cn'
import { dataSlotName } from '../../../../theme/data-slot'
import type { SlotBinding } from '../../../../theme/use-recipe'
import { mergeSlotBindingData } from '../../../../theme/use-recipe'
import { Icon } from '../../../icon'
import type { IconT } from '../../../icon'
import { KbdGroup } from '../../../kbd-group'

import type {
  OverlayMenuActionItem,
  OverlayMenuCheckboxItem,
  OverlayMenuContentSlotProps,
  OverlayMenuItem,
  OverlayMenuItemRenderProps,
  OverlayMenuRadioGroupItem,
  OverlayMenuRadioItem,
  OverlayMenuSeparatorItem,
  OverlayMenuSlotBinding,
} from './types'

function mergeStyle(
  base: JSX.CSSProperties | string | undefined,
  override: JSX.CSSProperties | string | undefined,
): JSX.CSSProperties | string | undefined {
  if (!base) {
    return override
  }
  if (!override) {
    return base
  }
  if (typeof base === 'string' && typeof override === 'string') {
    return `${base};${override}`
  }
  if (typeof base === 'object' && typeof override === 'object') {
    return { ...base, ...override }
  }
  return override
}

export function mergeUiSlotProps(
  uiProps: { class?: unknown; style?: unknown },
  slot: SlotBinding,
  cn: Cn,
): Record<string, unknown> {
  return {
    get class() {
      return cn(uiProps.class as string | undefined, slot.class)
    },
    get style() {
      return mergeStyle(
        typeof uiProps.style === 'boolean' || uiProps.style === null || uiProps.style === undefined
          ? undefined
          : (uiProps.style as JSX.CSSProperties | string),
        slot.style,
      )
    },
  }
}

type OverlayMenuEntry = Exclude<OverlayMenuItem, OverlayMenuSeparatorItem>

interface OverlayMenuGroup {
  label?: JSX.Element
  items: Array<OverlayMenuItem>
  radioGroup?: OverlayMenuRadioGroupItem
  separator?: boolean
}

function hasSubmenuChildren(item: OverlayMenuItem): item is OverlayMenuActionItem {
  return (item.type === undefined || item.type === 'item') && Boolean(item.children?.length)
}

function getItemTextLabel(item: { label?: JSX.Element }): string | undefined {
  return typeof item.label === 'string' || typeof item.label === 'number'
    ? String(item.label)
    : undefined
}

export function resolveMenuGroups(
  items?: Array<OverlayMenuItem | Array<OverlayMenuItem>>,
): Array<OverlayMenuGroup> {
  if (!items || items.length === 0) {
    return []
  }

  const groups: Array<OverlayMenuGroup> = []
  let defaultGroup: Array<OverlayMenuItem> = []

  const flushDefaultGroup = (): void => {
    if (defaultGroup.length > 0) {
      groups.push({ items: defaultGroup, separator: groups.length > 0 })
      defaultGroup = []
    }
  }

  const pushNestedItems = (
    list: Array<OverlayMenuItem>,
    label?: JSX.Element,
    withSeparator = false,
  ): void => {
    let chunk: Array<OverlayMenuItem> = []
    let first = true
    const push = (entry: OverlayMenuGroup): void => {
      if (first && withSeparator) {
        entry.separator = groups.length > 0
      }
      groups.push(entry)
      first = false
    }
    const flush = (): void => {
      if (chunk.length === 0) {
        return
      }
      push({ label: first ? label : undefined, items: chunk })
      chunk = []
    }

    for (const child of list) {
      if (child.type === 'radio-group') {
        flush()
        if (child.children?.length) {
          push({
            label: first ? (label ?? child.label) : child.label,
            items: [],
            radioGroup: child,
          })
        }
      } else if (child.type === 'group') {
        flush()
        if (child.children?.length) {
          pushNestedItems(child.children, child.label, false)
        }
      } else {
        chunk.push(child)
      }
    }

    flush()
  }

  for (const entry of items) {
    if (Array.isArray(entry)) {
      flushDefaultGroup()
      if (entry.length > 0) {
        pushNestedItems(entry, undefined, true)
      }
      continue
    }

    if (entry.type === 'group') {
      flushDefaultGroup()
      if (entry.children?.length) {
        pushNestedItems(entry.children, entry.label, false)
      }
      continue
    }

    if (entry.type === 'radio-group') {
      flushDefaultGroup()
      if (entry.children?.length) {
        groups.push({
          label: entry.label,
          items: [],
          radioGroup: entry,
        })
      }
      continue
    }

    defaultGroup.push(entry)
  }

  flushDefaultGroup()
  return groups
}

export interface OverlayMenuItemsProps {
  owner: 'dropdown-menu' | 'context-menu'
  items?: Array<OverlayMenuItem | Array<OverlayMenuItem>>
  slotBinding: OverlayMenuSlotBinding
  depth?: number
  mount?: Element | ShadowRoot | null
  checkedIcon?: IconT.Name
  expandIcon?: IconT.Name
  itemRender?: Component<OverlayMenuItemRenderProps>
  headerRender?: Component<OverlayMenuContentSlotProps>
  footerRender?: Component<OverlayMenuContentSlotProps>
}

export function OverlayMenuItems(props: OverlayMenuItemsProps): JSX.Element {
  const cn = useCn()
  const depth = () => props.depth ?? 0
  const groups = createMemo(() => resolveMenuGroups(props.items))
  const slotName = (slot: string) => dataSlotName(props.owner, slot)

  function ItemContent(contentProps: {
    item: OverlayMenuEntry | OverlayMenuRadioItem
    hasChildren: boolean
    checked?: boolean
  }): JSX.Element {
    const kbds = () => ('kbds' in contentProps.item ? contentProps.item.kbds : undefined)
    const renderProps: OverlayMenuItemRenderProps = {
      get item() {
        return contentProps.item
      },
      get depth() {
        return depth()
      },
      get hasChildren() {
        return contentProps.hasChildren
      },
    }
    return (
      <Show
        when={props.itemRender === undefined}
        fallback={
          <Show when={props.itemRender} keyed>
            {(ItemRender) => <ItemRender {...renderProps} />}
          </Show>
        }
      >
        <Show when={contentProps.item.icon}>
          <Icon
            name={contentProps.item.icon}
            data-slot={slotName('itemLeading')}
            {...props.slotBinding('itemLeading')}
          />
        </Show>

        <Show when={contentProps.item.label !== undefined}>
          <span data-slot={slotName('itemLabel')} {...props.slotBinding('itemLabel')}>
            {contentProps.item.label}
          </span>
        </Show>

        <span data-slot={slotName('itemTrailing')} {...props.slotBinding('itemTrailing')}>
          <Show when={contentProps.hasChildren}>
            <Icon
              name={props.expandIcon}
              data-slot={slotName('itemSubIndicator')}
              {...props.slotBinding('itemSubIndicator')}
            />
          </Show>

          <Show when={!contentProps.hasChildren}>
            <Show when={kbds()?.length ? kbds() : undefined}>
              {(value) => (
                <KbdGroup
                  data-slot={slotName('itemKbds')}
                  size="sm"
                  items={value()}
                  classes={{ root: props.slotBinding('itemKbds').class }}
                  styles={{ root: props.slotBinding('itemKbds').style }}
                />
              )}
            </Show>
          </Show>

          <Show when={contentProps.item.type === 'checkbox' || contentProps.item.type === 'radio'}>
            <span data-slot={slotName('itemIndicator')} {...props.slotBinding('itemIndicator')}>
              <Show when={contentProps.checked}>
                <Icon name={props.checkedIcon} />
              </Show>
            </span>
          </Show>
        </span>
      </Show>
    )
  }

  function CheckboxEntry(entryProps: { item: OverlayMenuCheckboxItem }): JSX.Element {
    const baseItemSlot = mergeSlotBindingData(
      props.slotBinding('item'),
      {
        danger: () => entryProps.item.danger,
        disabled: () => entryProps.item.disabled,
      },
      {
        get class() {
          return entryProps.item.class
        },
        get style() {
          return entryProps.item.style
        },
      },
      cn,
    )
    return (
      <UiMenu.CheckboxItem
        checked={entryProps.item.checked}
        defaultChecked={entryProps.item.defaultChecked}
        disabled={entryProps.item.disabled}
        label={getItemTextLabel(entryProps.item)}
        closeOnClick={false}
        onCheckedChange={(checked) => {
          entryProps.item.onCheckedChange?.(checked)
          entryProps.item.onSelect?.()
        }}
        data-slot={slotName('item')}
        render={(uiProps, state) => (
          <div
            {...uiProps}
            {...baseItemSlot}
            {...mergeUiSlotProps(uiProps, baseItemSlot, cn)}
            data-selected={state.checked ? '' : undefined}
          >
            <ItemContent item={entryProps.item} hasChildren={false} checked={state.checked} />
          </div>
        )}
      />
    )
  }

  function RadioEntry(entryProps: { item: OverlayMenuRadioItem }): JSX.Element {
    const baseItemSlot = mergeSlotBindingData(
      props.slotBinding('item'),
      {
        danger: () => entryProps.item.danger,
        disabled: () => entryProps.item.disabled,
      },
      {
        get class() {
          return entryProps.item.class
        },
        get style() {
          return entryProps.item.style
        },
      },
      cn,
    )
    return (
      <UiMenu.RadioItem
        value={entryProps.item.value}
        disabled={entryProps.item.disabled}
        label={getItemTextLabel(entryProps.item)}
        closeOnClick={false}
        onClick={() => {
          if (!entryProps.item.disabled) {
            entryProps.item.onSelect?.()
          }
        }}
        data-slot={slotName('item')}
        render={(uiProps, state) => (
          <div
            {...uiProps}
            {...baseItemSlot}
            {...mergeUiSlotProps(uiProps, baseItemSlot, cn)}
            data-selected={state.checked ? '' : undefined}
          >
            <ItemContent item={entryProps.item} hasChildren={false} checked={state.checked} />
          </div>
        )}
      />
    )
  }

  function ActionEntry(entryProps: { item: OverlayMenuActionItem }): JSX.Element {
    const baseItemSlot = mergeSlotBindingData(
      props.slotBinding('item'),
      {
        danger: () => entryProps.item.danger,
        disabled: () => entryProps.item.disabled,
      },
      {
        get class() {
          return entryProps.item.class
        },
        get style() {
          return entryProps.item.style
        },
      },
      cn,
    )
    return (
      <UiMenu.Item
        disabled={entryProps.item.disabled}
        label={getItemTextLabel(entryProps.item)}
        onClick={() => {
          if (!entryProps.item.disabled) {
            entryProps.item.onSelect?.()
          }
        }}
        data-slot={slotName('item')}
        render={(uiProps) => (
          <div {...uiProps} {...baseItemSlot} {...mergeUiSlotProps(uiProps, baseItemSlot, cn)}>
            <ItemContent item={entryProps.item} hasChildren={false} />
          </div>
        )}
      />
    )
  }

  function SubmenuEntry(entryProps: { item: OverlayMenuActionItem }): JSX.Element {
    const baseItemSlot = mergeSlotBindingData(
      props.slotBinding('item'),
      {
        danger: () => entryProps.item.danger,
        disabled: () => entryProps.item.disabled,
      },
      {
        get class() {
          return entryProps.item.class
        },
        get style() {
          return entryProps.item.style
        },
      },
      cn,
    )
    return (
      <UiMenu.SubmenuRoot
        open={entryProps.item.open}
        defaultOpen={entryProps.item.defaultOpen}
        disabled={entryProps.item.disabled}
        onOpenChange={(nextOpen) => entryProps.item.onOpenChange?.(nextOpen)}
      >
        <UiMenu.SubmenuTrigger
          disabled={entryProps.item.disabled}
          label={getItemTextLabel(entryProps.item)}
          data-slot={slotName('item')}
          render={(uiProps, state) => (
            <div
              {...uiProps}
              {...baseItemSlot}
              {...mergeUiSlotProps(uiProps, baseItemSlot, cn)}
              data-expanded={state.open ? '' : undefined}
            >
              <ItemContent item={entryProps.item} hasChildren />
            </div>
          )}
        />
        <UiMenu.Portal container={props.mount ?? undefined}>
          <UiMenu.Positioner
            data-slot={slotName('positioner')}
            sideOffset={4}
            alignOffset={-4}
            class="z-floating"
          >
            <UiMenu.Popup
              data-slot={slotName('content')}
              render={(popupProps, state) => {
                const contentSlot = props.slotBinding('content')
                return (
                  <div
                    {...popupProps}
                    {...mergeUiSlotProps(popupProps, contentSlot, cn)}
                    data-expanded={state.open ? '' : undefined}
                  >
                    <OverlayMenuItems
                      owner={props.owner}
                      items={entryProps.item.children}
                      slotBinding={props.slotBinding}
                      depth={depth() + 1}
                      mount={props.mount}
                      checkedIcon={props.checkedIcon}
                      expandIcon={props.expandIcon}
                      itemRender={props.itemRender}
                      headerRender={props.headerRender}
                      footerRender={props.footerRender}
                    />
                  </div>
                )
              }}
            />
          </UiMenu.Positioner>
        </UiMenu.Portal>
      </UiMenu.SubmenuRoot>
    )
  }

  function RadioGroupSection(sectionProps: {
    group: OverlayMenuGroup
    radioGroup: OverlayMenuRadioGroupItem
  }): JSX.Element {
    const labelId = createUniqueId()
    return (
      <UiMenu.RadioGroup
        value={sectionProps.radioGroup.value}
        defaultValue={sectionProps.radioGroup.defaultValue}
        aria-labelledby={sectionProps.group.label !== undefined ? labelId : undefined}
        onValueChange={(value) => {
          if (typeof value === 'string') {
            sectionProps.radioGroup.onValueChange?.(value)
          }
        }}
        data-slot={slotName('group')}
        render={(uiProps) => {
          const groupSlot = props.slotBinding('group')
          return (
            <div {...uiProps} {...mergeUiSlotProps(uiProps, groupSlot, cn)}>
              <Show when={sectionProps.group.label !== undefined}>
                <div
                  id={labelId}
                  role="presentation"
                  data-slot={slotName('groupLabel')}
                  {...props.slotBinding('groupLabel')}
                >
                  {sectionProps.group.label}
                </div>
              </Show>
              <For each={sectionProps.radioGroup.children}>
                {(radioItem) => <RadioEntry item={radioItem} />}
              </For>
            </div>
          )
        }}
      />
    )
  }

  return (
    <>
      <Show when={props.headerRender} keyed>
        {(HeaderRender) => <HeaderRender sub={depth() > 0} />}
      </Show>
      <For each={groups()}>
        {(group) => (
          <>
            <Show when={group.separator}>
              <UiMenu.Separator
                data-slot={slotName('separator')}
                render={(uiProps) => {
                  const sepSlot = props.slotBinding('separator')
                  return <div {...uiProps} {...mergeUiSlotProps(uiProps, sepSlot, cn)} />
                }}
              />
            </Show>
            <Show
              when={group.radioGroup}
              fallback={
                <UiMenu.Group
                  data-slot={slotName('group')}
                  render={(uiProps) => {
                    const groupSlot = props.slotBinding('group')
                    return (
                      <div {...uiProps} {...mergeUiSlotProps(uiProps, groupSlot, cn)}>
                        <Show when={group.label !== undefined}>
                          <UiMenu.GroupLabel
                            data-slot={slotName('groupLabel')}
                            render={(labelProps) => {
                              const labelSlot = props.slotBinding('groupLabel')
                              return (
                                <div
                                  {...labelProps}
                                  {...mergeUiSlotProps(labelProps, labelSlot, cn)}
                                >
                                  {group.label}
                                </div>
                              )
                            }}
                          />
                        </Show>
                        <For each={group.items}>
                          {(entry) => (
                            <Switch
                              fallback={<ActionEntry item={entry as OverlayMenuActionItem} />}
                            >
                              <Match when={entry.type === 'separator'}>
                                <UiMenu.Separator
                                  data-slot={slotName('separator')}
                                  render={(sepProps) => {
                                    const sepSlot = props.slotBinding('separator')
                                    return (
                                      <div
                                        {...sepProps}
                                        {...mergeUiSlotProps(sepProps, sepSlot, cn)}
                                      />
                                    )
                                  }}
                                />
                              </Match>
                              <Match when={entry.type === 'checkbox'}>
                                <CheckboxEntry item={entry as OverlayMenuCheckboxItem} />
                              </Match>
                              <Match when={hasSubmenuChildren(entry)}>
                                <SubmenuEntry item={entry as OverlayMenuActionItem} />
                              </Match>
                            </Switch>
                          )}
                        </For>
                      </div>
                    )
                  }}
                />
              }
            >
              {(radioGroup) => <RadioGroupSection group={group} radioGroup={radioGroup()} />}
            </Show>
          </>
        )}
      </For>
      <Show when={props.footerRender} keyed>
        {(FooterRender) => <FooterRender sub={depth() > 0} />}
      </Show>
    </>
  )
}
