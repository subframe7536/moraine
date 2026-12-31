import type { JSX } from '@solidjs/web'
import { Combobox as UiCombobox } from 'brace-ui/combobox'
import { Select as UiSelect } from 'brace-ui/select'
import type { Component } from 'solid-js'
import { createEffect, createMemo, createSignal, For, Match, Show, Switch, untrack } from 'solid-js'

import { useCn } from '../../../../provider/cn-context'
import { mergeUiSlotProps, uiDataAttrs } from '../../../../shared/merge-ui-slot-props'
import { renderWithProps } from '../../../../shared/render-with-props'
import { callHandler } from '../../../../shared/utils'
import type { DataAttributeState } from '../../../../theme/style-contract'
import type { SlotBinding } from '../../../../theme/use-recipe'
import { mergeSlotBindingData } from '../../../../theme/use-recipe'
import { VirtualContent } from '../../../../virtualizer/virtual-content'
import type { VirtualRowProps } from '../../../../virtualizer/virtualizer.types'
import { Icon } from '../../../icon/index'

import { labelString, sameValue } from './collection'
import type { SelectItemDataAttributes } from './select-field.recipe'
import { SELECT_POSITIONER_CLASS } from './select-field.recipe'
import type { SelectState } from './select-state'
import type {
  ContentProps,
  SelectItem,
  SelectItemRenderProps,
  SelectRow,
  SelectView,
} from './types'

interface SelectEmptyRenderProps<T extends SelectItem = SelectItem> {
  /** Currently selected value, or `null` when nothing is selected. */
  selectedValue: T['value'] | null
  /** Close the select popup. */
  close: () => void
}

type SelectPopupSlotName =
  | 'content'
  | 'listbox'
  | 'item'
  | 'group'
  | 'groupLabel'
  | 'separator'
  | 'empty'
  | 'itemLeading'
  | 'itemWrapper'
  | 'itemLabel'
  | 'itemDescription'
  | 'itemIndicator'

interface DefaultSelectContentProps<T extends SelectItem> extends ContentProps<T> {
  mode: 'select' | 'combobox'
  state: SelectState<T>
  view: SelectView<T>
  getItemLabel?: (item: T) => string
  emptyRender?: JSX.Element | Component<SelectEmptyRenderProps<T>>
  slot: (name: SelectPopupSlotName) => SlotBinding | undefined
}

function stripObjectKeys<TObj extends Record<string, unknown>>(
  source: TObj | undefined,
  keys: ReadonlySet<string>,
): Record<string, unknown> | undefined {
  if (!source) {
    return undefined
  }
  const result: Record<string, unknown> = {}
  for (const key of Object.keys(source)) {
    if (!keys.has(key)) {
      result[key] = source[key]
    }
  }
  return result
}

const ITEM_OMIT_KEYS = new Set([
  'class',
  'style',
  'ref',
  'onClick',
  'onPointerMove',
  'onPointerDown',
  'id',
  'tabindex',
  'aria-selected',
  'aria-disabled',
])

const ROW_OMIT_KEYS = new Set([
  'class',
  'style',
  'ref',
  'onClick',
  'onPointerMove',
  'onPointerDown',
])

const LISTBOX_OMIT_KEYS = new Set(['class', 'style', 'ref', 'onScroll', 'id', 'tabindex'])

function scrollOptionIntoListbox(listboxEl: HTMLElement, optionEl: HTMLElement): void {
  const listboxRect = listboxEl.getBoundingClientRect()
  const optionRect = optionEl.getBoundingClientRect()
  if (optionRect.height === 0 && listboxRect.height === 0) {
    return
  }
  const topDelta = optionRect.top - listboxRect.top
  const bottomDelta = optionRect.bottom - listboxRect.bottom
  const maxScroll = Math.max(0, listboxEl.scrollHeight - listboxEl.clientHeight)
  if (bottomDelta > 0) {
    listboxEl.scrollTop = Math.min(maxScroll, listboxEl.scrollTop + bottomDelta)
  } else if (topDelta < 0) {
    listboxEl.scrollTop = Math.max(0, listboxEl.scrollTop + topDelta)
  }
}

export function DefaultSelectContent<T extends SelectItem>(
  props: DefaultSelectContentProps<T>,
): JSX.Element {
  const cn = useCn()
  const [listbox, setListbox] = createSignal<HTMLDivElement>()
  const positions = createMemo(
    () => new Map(props.view.items.map((item, index) => [item.value, index + 1])),
  )

  // brace-ui Select navigates registered DOM nodes. A virtual list may have no
  // enabled neighbor mounted, so resolve the destination in the full collection
  // and hand focus back to Select.Item as soon as that row is available.
  const [pendingFocus, setPendingFocus] = createSignal<T['value']>()
  createEffect(
    () => {
      const value = pendingFocus()
      if (value === undefined) {
        return
      }
      const item = props.view.byValue?.get(value)
      return {
        list:
          props.state.open() && props.virtualizer && item && !props.state.itemDisabled(item)
            ? listbox()
            : undefined,
        id: props.state.itemId(value),
      }
    },
    (target) => {
      if (!target) {
        return
      }
      const { list, id } = target
      if (!list) {
        setPendingFocus(undefined)
        return
      }
      const focus = () => {
        const option = list.ownerDocument.getElementById(id)
        if (!option || !list.contains(option)) {
          return false
        }
        setPendingFocus(undefined)
        option.focus({ preventScroll: true })
        return true
      }
      if (focus()) {
        return
      }
      const observer = new MutationObserver(() => {
        if (focus()) {
          observer.disconnect()
        }
      })
      observer.observe(list, { childList: true, subtree: true })
      return () => observer.disconnect()
    },
  )

  function navigateVirtualSelect(event: KeyboardEvent & { preventBaseUIHandler: () => void }) {
    if (!props.virtualizer || event.defaultPrevented || event.isComposing) {
      return
    }
    const { key } = event
    const pending = pendingFocus()
    if (pending !== undefined && (key === 'Enter' || key === ' ')) {
      // The mounted highlight still belongs to the previous row.
      event.preventDefault()
      event.preventBaseUIHandler()
      return
    }
    if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Home' && key !== 'End') {
      return
    }
    event.preventDefault()
    event.preventBaseUIHandler()
    const items = props.view.items
    const direction = key === 'ArrowUp' || key === 'End' ? -1 : 1
    const current = pending ?? props.state.highlightedValue()
    const position = current === undefined ? undefined : positions().get(current)
    let index =
      key === 'Home' || key === 'End' || position === undefined
        ? direction === 1
          ? -1
          : items.length
        : position - 1
    for (let count = 0; count < items.length; count++) {
      index = (index + direction + items.length) % items.length
      const item = items[index]
      if (!item || props.state.itemDisabled(item)) {
        continue
      }
      setPendingFocus(item.value)
      return
    }
  }

  createEffect(
    () =>
      [
        pendingFocus() ?? props.state.highlightedValue() ?? props.state.value()[0],
        props.state.open(),
        listbox(),
        props.view.rows,
        props.virtualizer,
      ] as const,
    ([key, open, listboxEl, rows, virtualizer]) => {
      if (key === undefined || !open || !listboxEl) {
        return
      }
      if (virtualizer) {
        const index = rows.findIndex((row) => row.type === 'item' && sameValue(row.item.value, key))
        if (index >= 0) {
          virtualizer.scrollToIndex(index)
        }
        return
      }
      let cancelled = false
      queueMicrotask(() => {
        if (cancelled || !listboxEl.isConnected) {
          return
        }
        const option =
          listboxEl.querySelector<HTMLElement>('[role="option"][data-highlighted]') ??
          listboxEl.querySelector<HTMLElement>(
            '[role="option"][aria-selected="true"], [role="option"][data-selected]',
          )
        if (option) {
          scrollOptionIntoListbox(listboxEl, option)
        }
      })
      return () => {
        cancelled = true
      }
    },
  )

  const groupOwns = (values: ReadonlyArray<T['value']>) =>
    values.length > 0 ? values.map(props.state.itemId).join(' ') : undefined

  let atBottom = false

  const slotWithData = (
    name: 'itemDescription',
    options: { data: DataAttributeState<SelectItemDataAttributes['itemDescription']> },
  ): SlotBinding => mergeSlotBindingData(props.slot(name) ?? { class: '', style: {} }, options.data)

  function handleListboxScroll(event: Event & { currentTarget: HTMLDivElement }) {
    callHandler(event, props.listboxProps?.onScroll)
    if (event.defaultPrevented) {
      return
    }
    const target = event.currentTarget
    const bottom =
      target.scrollTop + target.clientHeight >= target.scrollHeight - (props.scrollThreshold ?? 20)
    if (bottom && !atBottom) {
      props.onBottomReached?.()
    }
    atBottom = bottom
  }

  function ItemInner(innerProps: {
    item: T
    presentation: SelectItemRenderProps<T>
    highlighted: boolean
    selected: boolean
  }): JSX.Element {
    return (
      <Show
        when={props.itemRender}
        keyed
        fallback={
          <>
            <Show when={innerProps.item.icon}>
              {(icon) => (
                <Icon
                  name={icon()}
                  data-slot={props.state.slotName('itemLeading')}
                  {...props.slot('itemLeading')}
                />
              )}
            </Show>
            <span data-slot={props.state.slotName('itemWrapper')} {...props.slot('itemWrapper')}>
              <span data-slot={props.state.slotName('itemLabel')} {...props.slot('itemLabel')}>
                {innerProps.item.label}
              </span>
              <Show when={innerProps.item.description}>
                {(description) => (
                  <span
                    data-slot={props.state.slotName('itemDescription')}
                    {...slotWithData('itemDescription', {
                      data: {
                        highlighted: () => innerProps.highlighted,
                      },
                    })}
                  >
                    {description()}
                  </span>
                )}
              </Show>
            </span>
            <Show when={innerProps.selected}>
              <span
                data-slot={props.state.slotName('itemIndicator')}
                {...props.slot('itemIndicator')}
              >
                <Icon name="icon-check" />
              </span>
            </Show>
          </>
        }
      >
        {(render) => <>{renderWithProps(render, innerProps.presentation)}</>}
      </Show>
    )
  }

  function SelectItemRow(itemProps: { item: T; rowProps?: VirtualRowProps }): JSX.Element {
    const itemValue = untrack(() => itemProps.item.value)
    const item = () => props.view.byValue?.get(itemValue) ?? itemProps.item
    const disabled = () => props.state.itemDisabled(item())
    const presentation: SelectItemRenderProps<T> = {
      get item() {
        return item()
      },
      get selected() {
        return props.state.isSelected(item().value)
      },
      get highlighted() {
        return sameValue(props.state.highlightedValue(), item().value)
      },
      get disabled() {
        return disabled()
      },
    }
    const attributes = createMemo(() => props.itemProps?.(presentation))
    const itemRest = () =>
      stripObjectKeys(attributes() as Record<string, unknown> | undefined, ITEM_OMIT_KEYS)
    const rowRest = () =>
      stripObjectKeys(itemProps.rowProps as Record<string, unknown> | undefined, ROW_OMIT_KEYS)

    function ItemRowElement(rowElProps: {
      uiProps: JSX.HTMLAttributes<HTMLDivElement> & { ref?: JSX.Ref<HTMLDivElement> }
      uiState: { highlighted: boolean; selected: boolean; disabled: boolean }
    }): JSX.Element {
      const slotProps = () => mergeUiSlotProps(rowElProps.uiProps, props.slot('item'), cn)
      let sawPointerDown = false
      return (
        <div
          {...rowElProps.uiProps}
          {...itemRest()}
          {...rowRest()}
          {...slotProps()}
          data-slot={props.state.slotName('item')}
          {...uiDataAttrs({
            highlighted: () => rowElProps.uiState.highlighted,
            selected: () => rowElProps.uiState.selected,
            disabled: () => rowElProps.uiState.disabled,
          })}
          aria-posinset={props.virtualizer ? positions().get(item().value) : undefined}
          aria-setsize={props.virtualizer ? props.view.items.length : undefined}
          class={cn(
            slotProps().class as string | undefined,
            attributes()?.class,
            itemProps.rowProps?.class,
          )}
          style={{
            ...(typeof slotProps().style === 'object'
              ? (slotProps().style as JSX.CSSProperties)
              : undefined),
            ...(typeof attributes()?.style === 'object' ? attributes()?.style : undefined),
            ...(typeof itemProps.rowProps?.style === 'object'
              ? itemProps.rowProps?.style
              : undefined),
          }}
          ref={[rowElProps.uiProps.ref, attributes()?.ref, itemProps.rowProps?.ref]}
          onClick={(event) => {
            callHandler(event, attributes()?.onClick)
            callHandler(event, itemProps.rowProps?.onClick)
            if (!event.defaultPrevented) {
              if (!sawPointerDown && props.mode === 'select') {
                callHandler(
                  event as unknown as PointerEvent & {
                    currentTarget: HTMLDivElement
                    target: Element
                  },
                  rowElProps.uiProps.onPointerDown,
                )
              }
              sawPointerDown = false
              callHandler(event, rowElProps.uiProps.onClick)
            }
          }}
          onPointerMove={(event) => {
            callHandler(event, attributes()?.onPointerMove)
            callHandler(event, itemProps.rowProps?.onPointerMove)
            callHandler(event, rowElProps.uiProps.onPointerMove)
          }}
          onPointerDown={(event) => {
            sawPointerDown = true
            callHandler(event, attributes()?.onPointerDown)
            callHandler(event, itemProps.rowProps?.onPointerDown)
            callHandler(event, rowElProps.uiProps.onPointerDown)
          }}
        >
          <ItemInner
            item={item()}
            presentation={presentation}
            highlighted={rowElProps.uiState.highlighted}
            selected={rowElProps.uiState.selected}
          />
        </div>
      )
    }

    return (
      <Show
        when={props.mode === 'combobox'}
        fallback={
          <UiSelect.Item
            id={props.state.itemId(itemValue)}
            value={itemValue}
            label={labelString(item(), props.getItemLabel)}
            disabled={disabled()}
            render={(uiProps, uiState) => <ItemRowElement uiProps={uiProps} uiState={uiState} />}
          />
        }
      >
        <UiCombobox.Item
          id={props.state.itemId(itemValue)}
          value={itemValue}
          disabled={disabled()}
          render={(uiProps, uiState) => <ItemRowElement uiProps={uiProps} uiState={uiState} />}
        />
      </Show>
    )
  }

  function Row(rowProps: { entry: SelectRow<T>; props?: VirtualRowProps }): JSX.Element {
    return (
      <Switch>
        <Match when={rowProps.entry.type === 'item' && rowProps.entry.item}>
          {(item) => <SelectItemRow item={item()} rowProps={rowProps.props} />}
        </Match>
        <Match when={rowProps.entry.type === 'label' && rowProps.entry}>
          {(entry) => (
            <Show
              when={props.mode === 'combobox'}
              fallback={
                <UiSelect.Group
                  render={(uiProps) => (
                    <div
                      {...uiProps}
                      {...rowProps.props}
                      {...mergeUiSlotProps(uiProps, props.slot('group'), cn)}
                      data-slot={props.state.slotName('group')}
                      aria-owns={groupOwns(entry().values)}
                    >
                      <UiSelect.GroupLabel
                        render={(labelProps) => (
                          <div
                            {...labelProps}
                            {...mergeUiSlotProps(labelProps, props.slot('groupLabel'), cn)}
                            data-slot={props.state.slotName('groupLabel')}
                          >
                            {entry().label}
                          </div>
                        )}
                      />
                    </div>
                  )}
                />
              }
            >
              <UiCombobox.Group
                render={(uiProps) => (
                  <div
                    {...uiProps}
                    {...rowProps.props}
                    {...mergeUiSlotProps(uiProps, props.slot('group'), cn)}
                    data-slot={props.state.slotName('group')}
                    aria-owns={groupOwns(entry().values)}
                  >
                    <UiCombobox.GroupLabel
                      render={(labelProps) => (
                        <div
                          {...labelProps}
                          {...mergeUiSlotProps(labelProps, props.slot('groupLabel'), cn)}
                          data-slot={props.state.slotName('groupLabel')}
                        >
                          {entry().label}
                        </div>
                      )}
                    />
                  </div>
                )}
              />
            </Show>
          )}
        </Match>
        <Match when={rowProps.entry.type === 'separator'}>
          <Show
            when={props.mode === 'combobox'}
            fallback={
              <UiSelect.Separator
                render={(uiProps) => (
                  <div
                    {...uiProps}
                    {...rowProps.props}
                    {...mergeUiSlotProps(uiProps, props.slot('separator'), cn)}
                    data-slot={props.state.slotName('separator')}
                    role="presentation"
                    aria-hidden="true"
                  />
                )}
              />
            }
          >
            <UiCombobox.Separator
              render={(uiProps) => (
                <div
                  {...uiProps}
                  {...rowProps.props}
                  {...mergeUiSlotProps(uiProps, props.slot('separator'), cn)}
                  data-slot={props.state.slotName('separator')}
                  role="presentation"
                  aria-hidden="true"
                />
              )}
            />
          </Show>
        </Match>
      </Switch>
    )
  }

  const listboxRest = () =>
    stripObjectKeys(props.listboxProps as Record<string, unknown> | undefined, LISTBOX_OMIT_KEYS)

  function RowsList(): JSX.Element {
    return (
      <VirtualContent<SelectRow<T>>
        virtualizer={props.virtualizer}
        entries={props.view.rows}
        scrollElement={listbox()}
        render={(entry, _index, rowProps) => <Row entry={entry} props={rowProps} />}
        fallback={
          <For each={props.view.rows} keyed={(row) => row.key}>
            {(row) => <Row entry={row()} />}
          </For>
        }
      />
    )
  }

  function EmptyView(): JSX.Element {
    return (
      <Show when={props.view.items.length === 0 && props.emptyRender} keyed>
        {(empty) => (
          <div data-slot={props.state.slotName('empty')} {...props.slot('empty')}>
            {renderWithProps(empty, {
              get selectedValue() {
                return props.state.value()[0] ?? null
              },
              close: () => props.state.setOpen(false, 'close-press'),
            })}
          </div>
        )}
      </Show>
    )
  }

  const portalContainer = () =>
    (props.state.anchor() ?? props.state.focusOwner())?.ownerDocument.body

  return (
    <Show
      when={props.mode === 'combobox'}
      fallback={
        <UiSelect.Portal container={portalContainer()}>
          <UiSelect.Positioner
            anchor={() => props.state.anchor() ?? props.state.focusOwner()}
            side={props.placement ?? 'bottom'}
            align={props.align ?? 'start'}
            sideOffset={props.gutter ?? 4}
            alignOffset={props.shift ?? 0}
            collisionPadding={props.overflowPadding ?? 4}
            collisionAvoidance={props.state.collisionAvoidance()}
            alignItemWithTrigger={false}
            class={SELECT_POSITIONER_CLASS}
            data-slot={props.state.slotName('positioner')}
          >
            <UiSelect.Popup
              onKeyDown={navigateVirtualSelect}
              render={(popupProps, popupState) => (
                <div
                  {...popupProps}
                  {...mergeUiSlotProps(popupProps, props.slot('content'), cn, {
                    expanded: () => popupState.open,
                    closed: () => !popupState.open,
                    side: () => popupState.side,
                  })}
                  data-slot={props.state.slotName('content')}
                  ref={[popupProps.ref, props.state.setPopup]}
                  onFocusIn={(event) => {
                    callHandler(event, popupProps.onFocusIn)
                    props.state.onFocusIn(event)
                  }}
                  onFocusOut={(event) => {
                    callHandler(event, popupProps.onFocusOut)
                    props.state.onFocusOut(event)
                  }}
                >
                  <UiSelect.List
                    id={props.state.listboxId()}
                    render={(listProps) => {
                      const slotProps = mergeUiSlotProps(listProps, props.slot('listbox'), cn)
                      return (
                        <div
                          {...listProps}
                          {...listboxRest()}
                          {...slotProps}
                          data-slot={props.state.slotName('listbox')}
                          aria-readonly={props.state.readOnly() ? 'true' : undefined}
                          class={cn(
                            slotProps.class as string | undefined,
                            props.listboxProps?.class,
                          )}
                          style={{
                            ...(typeof slotProps.style === 'object' ? slotProps.style : undefined),
                            ...(typeof props.listboxProps?.style === 'object'
                              ? props.listboxProps.style
                              : undefined),
                          }}
                          ref={[listProps.ref, setListbox, props.listboxProps?.ref]}
                          onScroll={handleListboxScroll}
                        >
                          <RowsList />
                        </div>
                      )
                    }}
                  />
                  <EmptyView />
                </div>
              )}
            />
          </UiSelect.Positioner>
        </UiSelect.Portal>
      }
    >
      <UiCombobox.Portal container={portalContainer()}>
        <UiCombobox.Positioner
          anchor={() => props.state.anchor() ?? props.state.focusOwner()}
          side={props.placement ?? 'bottom'}
          align={props.align ?? 'start'}
          sideOffset={props.gutter ?? 4}
          alignOffset={props.shift ?? 0}
          collisionPadding={props.overflowPadding ?? 4}
          collisionAvoidance={props.state.collisionAvoidance()}
          class={SELECT_POSITIONER_CLASS}
          data-slot={props.state.slotName('positioner')}
        >
          <UiCombobox.Popup
            render={(popupProps, popupState) => (
              <div
                {...popupProps}
                {...mergeUiSlotProps(popupProps, props.slot('content'), cn, {
                  expanded: () => popupState.open,
                  closed: () => !popupState.open,
                  side: () => popupState.side,
                })}
                data-slot={props.state.slotName('content')}
                ref={[popupProps.ref, props.state.setPopup]}
                onFocusIn={(event) => {
                  callHandler(event, popupProps.onFocusIn)
                  props.state.onFocusIn(event)
                }}
                onFocusOut={(event) => {
                  callHandler(event, popupProps.onFocusOut)
                  props.state.onFocusOut(event)
                }}
              >
                <UiCombobox.List
                  id={props.state.listboxId()}
                  render={(listProps) => {
                    const slotProps = mergeUiSlotProps(listProps, props.slot('listbox'), cn)
                    return (
                      <div
                        {...listProps}
                        {...listboxRest()}
                        {...slotProps}
                        data-slot={props.state.slotName('listbox')}
                        aria-readonly={props.state.readOnly() ? 'true' : undefined}
                        class={cn(slotProps.class as string | undefined, props.listboxProps?.class)}
                        style={{
                          ...(typeof slotProps.style === 'object' ? slotProps.style : undefined),
                          ...(typeof props.listboxProps?.style === 'object'
                            ? props.listboxProps.style
                            : undefined),
                        }}
                        ref={[listProps.ref, setListbox, props.listboxProps?.ref]}
                        onScroll={handleListboxScroll}
                      >
                        <RowsList />
                      </div>
                    )
                  }}
                />
                <EmptyView />
              </div>
            )}
          />
        </UiCombobox.Positioner>
      </UiCombobox.Portal>
    </Show>
  )
}
