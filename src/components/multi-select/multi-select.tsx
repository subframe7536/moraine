import type { JSX } from '@solidjs/web'
import { Combobox as UiCombobox } from 'brace-ui/combobox'
import { Select as UiSelect } from 'brace-ui/select'
import { createMemo, createSignal, For, omit, onSettled, Show } from 'solid-js'

import { useCn } from '../../provider/cn-context'
import { useRecipe } from '../../provider/index'
import { collatorEquals, createSearchCollator } from '../../provider/locale/collator'
import { useLocale, useMessages } from '../../provider/locale/locale-context'
import { createLazyMemo } from '../../shared/create-lazy-memo'
import { createKeyDownHandler } from '../../shared/keyboard'
import { mergeUiSlotProps } from '../../shared/merge-ui-slot-props'
import { renderWithProps } from '../../shared/render-with-props'
import { callHandler } from '../../shared/utils'
import { VISUALLY_HIDDEN_CLASS } from '../../theme/recipe-common.recipe'
import { useFieldContext } from '../field/field-context'
import { Icon } from '../icon/index'
import {
  createSource,
  labelString,
  normalizeSelectEntries,
  sameValue,
  serializeSourceValue,
} from '../shared/form/select/collection'
import { ClearButton, ToggleTrigger, useControlPress } from '../shared/form/select/control-action'
import { DefaultSelectContent } from '../shared/form/select/default-content'
import {
  MULTI_SELECT_LOCAL_PROP_KEYS,
  SELECT_ROOT_FORWARD_PROP_KEYS,
} from '../shared/form/select/props'
import { useComboboxSearch } from '../shared/form/select/search'
import {
  SELECT_LOADING_ICON_CLASS,
  selectLoadingData,
} from '../shared/form/select/select-field.recipe'
import { createSelectState } from '../shared/form/select/select-state'
import { createTagsField } from '../shared/form/select/tags-field'
import { createCompositionState } from '../shared/overlay/composition'

import { defaultMultiSelectMessages } from './multi-select.messages'
import { MULTI_SELECT_PLACEHOLDER_CLASS, multiSelectRecipe } from './multi-select.recipe'
import type { MultiSelectProps, MultiSelectT } from './multi-select.types'

/**
 * Collection-backed multiple selection that shows the selected items as tags, with optional
 * search and creation of free-form tags.
 *
 * @example
 * ```tsx
 * import { MultiSelect } from 'moraine'
 *
 * <MultiSelect
 *   items={['Apple', 'Banana', 'Cherry']}
 *   searchable
 *   createItem={(input) => ({ value: input, label: input })}
 *   onValueChange={(values) => console.log(values)}
 * />
 * ```
 */
export function MultiSelect<T extends string | MultiSelectT.Item = string | MultiSelectT.Item>(
  props: MultiSelectProps<T>,
): JSX.Element {
  type Item = MultiSelectT.NormalizedItem<T>
  type Value = Item['value']
  type UiItem = { value: Value; label: string; disabled: boolean }
  const rootProps = omit(props, ...MULTI_SELECT_LOCAL_PROP_KEYS, ...SELECT_ROOT_FORWARD_PROP_KEYS)
  const cn = useCn()
  const field = useFieldContext()
  const messages = useMessages('multiSelect', defaultMultiSelectMessages, () => props.translations)
  const locale = useLocale().locale

  const [created, setCreated] = createSignal<Array<Item>>([])
  const source = createMemo((prev: ReturnType<typeof createSource<Item>> | undefined) =>
    createSource(normalizeSelectEntries<T>(props.items ?? []), created(), prev),
  )
  const editable = () => props.searchable === true || props.createItem !== undefined
  const search = useComboboxSearch(
    props,
    editable,
    () => source(),
    () => props.getItemLabel,
  )

  const state = createSelectState<Item>({
    slotOwner: 'multi-select',
    multiple: true,
    items: () => search.view().items,
    getItemByValue: (value) => source().byValue.get(value),
    serializeValue: (value) => serializeSourceValue(source(), value),
    value: () => props.value,
    defaultValue: () => props.defaultValue,
    onValueChange: (values) => {
      search.setValue('')
      props.onValueChange?.(values)
    },
    onReset: () => {
      search.setValue('')
      setCreated([])
      props.onReset?.()
    },
    closeOnSelect: () => false,
    isItemDisabled: (item, values) =>
      props.isItemDisabled?.(item, values) === true ||
      (props.maxValues !== undefined &&
        values.length >= props.maxValues &&
        !values.some((value) => sameValue(value, item.value))),
    props,
  })

  const {
    slots,
    slots: {
      leading: leadingSlot,
      tagsContainer: tagsContainerSlot,
      tagOverflow: tagOverflowSlot,
      clear: clearSlot,
      trigger: triggerSlot,
    },
    slotWith,
  } = useRecipe(multiSelectRecipe, props, {
    slot: 'control',
    data: {
      trigger: {
        closed: () => !state.open(),
        disabled: state.disabled,
        expanded: state.open,
        invalid: state.invalid,
        loading: () => props.loading,
      },
    },
    context: () => ({ variants: { size: field?.size } }),
  })

  function resolveInputItem(input: string): Item | undefined {
    const normalized = input.trim()
    if (!normalized) {
      return undefined
    }
    const collator = createSearchCollator(locale())
    return source().items.find((candidate) => {
      const label = labelString(candidate, props.getItemLabel)
      return (
        collatorEquals(collator, label, normalized) ||
        collatorEquals(collator, String(candidate.value), normalized)
      )
    })
  }

  const atMax = () => props.maxValues !== undefined && state.value().length >= props.maxValues

  function commitInputs(inputs: ReadonlyArray<string>): boolean {
    if (state.locked()) {
      return false
    }
    const nextValues = [...state.value()]
    const newlyCreated: Array<Item> = []
    const createdByValue = new Map<Value, Item>()
    let committedAny = false

    for (const input of inputs) {
      const normalized = input.trim()
      if (!normalized) {
        continue
      }
      if (props.maxValues !== undefined && nextValues.length >= props.maxValues) {
        break
      }
      const resolved = resolveInputItem(normalized)
      if (resolved && nextValues.some((value) => sameValue(value, resolved.value))) {
        continue
      }
      if (resolved && state.itemDisabled(resolved)) {
        continue
      }
      let item = resolved
      if (!item) {
        if (!props.createItem) {
          continue
        }
        const candidate = props.createItem(normalized)
        if (
          !candidate ||
          (typeof candidate.value !== 'string' && typeof candidate.value !== 'number')
        ) {
          continue
        }
        const createdItem =
          source().byValue.get(candidate.value) ?? createdByValue.get(candidate.value) ?? candidate
        if (state.itemDisabled(createdItem)) {
          continue
        }
        if (nextValues.some((value) => sameValue(value, createdItem.value))) {
          continue
        }
        if (!source().byValue.has(createdItem.value) && !createdByValue.has(createdItem.value)) {
          createdByValue.set(createdItem.value, createdItem)
          newlyCreated.push(createdItem)
        }
        item = createdItem
      }
      nextValues.push(item.value)
      committedAny = true
    }

    if (!committedAny) {
      return false
    }
    if (newlyCreated.length > 0) {
      setCreated((previous) => {
        const added = newlyCreated.filter(
          (entry) => !previous.some((existing) => sameValue(existing.value, entry.value)),
        )
        return added.length > 0 ? [...previous, ...added] : previous
      })
    }
    state.change(nextValues)
    return true
  }

  function commitInput(input: string): boolean {
    return commitInputs([input])
  }

  function create(input = search.value()): boolean {
    const committed = commitInput(input)
    if (committed) {
      search.setValue('')
    }
    return committed
  }

  const tags = createTagsField<Value>({
    values: state.value,
    change: state.change,
    getFocusOwner: state.focusOwner,
    maxVisible: () => props.maxVisible,
    query: search.value,
    setQuery: search.setValue,
    commitInput,
    commitInputs,
    // Splitting only helps when tokens can become tags; in a plain searchable list it would drop
    // the text before a `,` that matches no item.
    tokenSeparators: () => props.tokenSeparators ?? (props.createItem ? [','] : []),
    locked: state.locked,
    slot: (slot) => slots[slot],
    slotName: state.slotName,
    removeIcon: () => props.removeIcon,
    translations: () =>
      props.translations?.remove ? { remove: props.translations.remove } : undefined,
    resolve: (value) => {
      const item = source().byValue.get(value)
      const label = item?.label ?? String(value)
      return {
        value,
        item,
        label,
        title: item
          ? labelString(item, props.getItemLabel)
          : typeof label === 'string'
            ? label
            : String(value),
        removable: !state.locked() && (!item || !state.itemDisabled(item)),
      }
    },
  })

  // brace-ui's Combobox.Input owns IME composition: it holds the in-progress text, commits it
  // once on compositionend (and on every input on Android), and drops the Enter that confirms a
  // candidate. This state only gates the key and paste handlers, which run before brace-ui's, so
  // the Enter that confirms a candidate does not create or select a tag first.
  const composition = createCompositionState()
  onSettled(() => () => composition.dispose())

  function truncate(next: string): string {
    return props.searchMaxLength !== undefined && props.searchMaxLength >= 0
      ? next.slice(0, props.searchMaxLength)
      : next
  }

  const overflowTags = () => tags.tags().slice(tags.visible().length)
  const overflowRenderTags = (): ReadonlyArray<MultiSelectT.TagOverflowEntry<T>> =>
    overflowTags().map((tag) => ({
      item: source().byValue.get(tag.value),
      value: tag.value,
      label: tag.label,
    }))

  const isDuplicate = () => {
    const query = search.value().trim()
    if (!query) {
      return false
    }
    const item = resolveInputItem(query)
    if (item) {
      return state.value().some((value) => sameValue(value, item.value))
    }
    return state.value().some((value) => sameValue(value, query))
  }

  const placeholder = () => props.placeholder ?? messages().placeholder

  function focusControl(): void {
    state.focusOwner()?.focus()
  }

  function clear(): void {
    if (state.locked()) {
      return
    }
    state.change(
      state.value().filter((value) => {
        const item = source().byValue.get(value)
        return item !== undefined && state.itemDisabled(item)
      }),
    )
    search.setValue('')
    props.onClear?.()
    focusControl()
  }

  function highlightedIsAlreadySelected(): boolean {
    const highlighted = search
      .view()
      .items.find((item) => sameValue(item.value, state.highlightedValue()))
    return Boolean(
      highlighted &&
      !state.itemDisabled(highlighted) &&
      state.value().some((value) => sameValue(value, highlighted.value)),
    )
  }

  const dispatchEditableInputKeyDown = createKeyDownHandler<HTMLInputElement>({
    keys: {
      Enter: {
        preventDefault: false,
        handle: (event) => {
          if (isDuplicate()) {
            event.preventDefault()
            return
          }
          if (state.open()) {
            const highlighted = search
              .view()
              .items.find((item) => sameValue(item.value, state.highlightedValue()))
            if (highlighted && !state.itemDisabled(highlighted)) {
              if (state.value().some((value) => sameValue(value, highlighted.value))) {
                event.preventDefault()
                return
              }
              return
            }
          }
          if (search.value()) {
            event.preventDefault()
            create()
          }
        },
      },
    },
  })

  const dispatchNonEditableKeyDown = createKeyDownHandler({
    keys: {
      Enter: {
        when: () => state.open() && highlightedIsAlreadySelected(),
        handle: () => {},
      },
    },
  })

  const controlSlot = slotWith('control', {
    data: {
      closed: () => !state.open(),
      disabled: state.disabled,
      editable,
      expanded: state.open,
      invalid: state.invalid,
      readonly: state.readOnly,
      required: state.required,
      tags: () => tags.tags().length > 0,
    },
  })
  const inputSlot = slotWith('input', {
    data: { duplicate: isDuplicate },
  })

  const controlPress = useControlPress({
    focusOwner: state.focusOwner,
    focus: focusControl,
    disabled: state.locked,
    openOnControlClick: () => props.openOnControlClick ?? !editable(),
    setOpen: state.setOpen,
    get onPointerDown() {
      return rootProps.onPointerDown
    },
    get onClick() {
      return rootProps.onClick
    },
  })

  function TagsList(): JSX.Element {
    return (
      <>
        <For each={tags.visible()}>
          {(tag, index) => (
            <Show
              when={props.tagRender}
              fallback={<tags.DefaultTag tag={tag} index={index()} />}
              keyed
            >
              {(TagRender) => (
                <TagRender
                  item={source().byValue.get(tag.value)}
                  value={tag.value}
                  label={tag.label}
                  remove={() => tags.remove(index())}
                />
              )}
            </Show>
          )}
        </For>
        <Show when={tags.overflow() > 0}>
          {(_overflow) => {
            const tagOverflowRender = createLazyMemo(() => props.tagOverflowRender)
            return (
              <Show
                when={tagOverflowRender() !== undefined}
                fallback={
                  <span
                    data-slot="multi-select-tag-overflow"
                    // A generic `span` drops `aria-label`; `img` makes screen readers announce it.
                    role="img"
                    aria-label={messages().overflow({ count: tags.overflow() })}
                    {...tagOverflowSlot}
                  >
                    +{tags.overflow()}
                  </span>
                }
              >
                {renderWithProps(tagOverflowRender(), {
                  get count() {
                    return tags.overflow()
                  },
                  get tags() {
                    return overflowRenderTags()
                  },
                } satisfies MultiSelectT.TagOverflowRenderProps<T>)}
              </Show>
            )
          }}
        </Show>
      </>
    )
  }

  function ClearAction(): JSX.Element {
    return (
      <Show
        when={
          !props.loading && props.clearable && (tags.tags().length > 0 || Boolean(search.value()))
        }
      >
        <ClearButton
          dataSlot="multi-select-clear"
          ariaLabel={messages().clear}
          slot={clearSlot}
          disabled={state.locked()}
          clearIcon={props.clearIcon}
          onFocusOwner={focusControl}
          onClear={clear}
        />
      </Show>
    )
  }

  function EmptyContent(emptyProps: {
    selectedValue: Value | null
    close: () => void
  }): JSX.Element {
    const emptyRender = createLazyMemo(() => props.emptyRender)
    return (
      <Show
        when={emptyRender() !== undefined}
        fallback={
          <Show when={props.createItem && search.value()} fallback={messages().empty}>
            {(value) => <>{messages().create({ value: value() })}</>}
          </Show>
        }
      >
        {renderWithProps(emptyRender(), {
          get searchValue() {
            return search.value()
          },
          get selectedValues() {
            return state.value()
          },
          get atMaxValues() {
            return atMax()
          },
          create,
          close: emptyProps.close,
        })}
      </Show>
    )
  }

  // Objects carry `disabled`, which brace-ui reads to skip disabled rows: in the Combobox tree
  // also rows that a virtualizer has not mounted, and in the Select tree during typeahead.
  const toUiItem = (item: Item): UiItem => ({
    value: item.value,
    label: labelString(item, props.getItemLabel),
    disabled: state.itemDisabled(item),
  })
  const uiSelectItems = createMemo(() => source().items.map(toUiItem))
  const uiComboboxItems = createMemo(() =>
    UiCombobox.createItems(source().items.map(toUiItem), {
      getValue: (item) => item.value,
      getLabel: (item) => item.label,
    }),
  )
  const uiComboboxFilteredItems = createMemo(() => search.view().items.map(toUiItem))

  return (
    <Show
      when={editable()}
      fallback={
        <UiSelect.Root<Value, true>
          id={state.id()}
          multiple
          value={state.value()}
          onValueChange={(next) => {
            state.change(next)
          }}
          form={state.hiddenInput.form}
          inputRef={state.hiddenInput.inputRef}
          open={state.open()}
          onOpenChange={(next, details) => state.handleOpenChange(next, details)}
          onOpenChangeComplete={(isOpen) => {
            if (!isOpen) {
              state.setHighlightedValue(undefined)
              search.setValue('')
              props.onExitComplete?.()
            }
          }}
          onItemHighlighted={(val) => state.setHighlightedValue(val)}
          items={uiSelectItems()}
          skipDisabled
          modal={false}
          preventScroll={props.preventScroll ?? true}
          disabled={state.disabled()}
          readOnly={state.readOnly()}
          required={state.required()}
        >
          <div
            data-slot="multi-select-control"
            {...controlSlot}
            {...rootProps}
            {...controlPress}
            ref={[state.setAnchor, props.ref]}
            onFocusIn={(event) => {
              callHandler(event, rootProps.onFocusIn)
              state.onFocusIn(event)
            }}
            onFocusOut={(event) => {
              callHandler(event, rootProps.onFocusOut)
              state.onFocusOut(event)
            }}
          >
            <Show when={props.leading}>
              {(icon) => <Icon name={icon()} data-slot="multi-select-leading" {...leadingSlot} />}
            </Show>
            <div data-slot="multi-select-tags-container" {...tagsContainerSlot}>
              <TagsList />
              <Show when={tags.tags().length === 0 && placeholder()}>
                {(text) => (
                  <span data-slot="multi-select-placeholder" class={MULTI_SELECT_PLACEHOLDER_CLASS}>
                    {text()}
                  </span>
                )}
              </Show>
            </div>
            <ClearAction />
            <UiSelect.Trigger
              disabled={state.disabled()}
              render={(uiProps) => (
                <button
                  {...uiProps}
                  {...state.ariaAttrs()}
                  {...mergeUiSlotProps(uiProps, triggerSlot, cn, {
                    loading: () => Boolean(props.loading),
                    expanded: state.open,
                    closed: () => !state.open(),
                    disabled: state.disabled,
                    invalid: state.invalid,
                  })}
                  type="button"
                  id={state.id()}
                  data-slot="multi-select-trigger"
                  aria-busy={props.loading ? 'true' : undefined}
                  aria-readonly={state.readOnly() ? 'true' : undefined}
                  aria-required={state.required() ? 'true' : undefined}
                  ref={[uiProps.ref, state.setFocusOwner]}
                  onClick={(event) => {
                    event.stopPropagation()
                    callHandler(event, uiProps.onClick)
                  }}
                  onKeyDown={(event) => {
                    if (!state.locked() && !event.isComposing) {
                      if (tags.onFocusOwnerKeyDown(event, '')) {
                        return
                      }
                      dispatchNonEditableKeyDown(event)
                    }
                    if (!event.defaultPrevented) {
                      callHandler(event, uiProps.onKeyDown)
                    }
                  }}
                >
                  <span class={VISUALLY_HIDDEN_CLASS}>
                    {tags.tags().length
                      ? tags
                          .tags()
                          .map((tag) => tag.title)
                          .join(', ')
                      : placeholder()}
                  </span>
                  <Icon
                    name={
                      props.loading
                        ? (props.loadingIcon ?? 'icon-loading')
                        : (props.trailing ?? 'icon-chevron-down')
                    }
                    {...selectLoadingData(props.loading)}
                    class={SELECT_LOADING_ICON_CLASS}
                  />
                </button>
              )}
            />
            <state.SubmittedValues />
          </div>
          <DefaultSelectContent
            {...props}
            mode="select"
            state={state}
            view={search.view()}
            slot={(slot) => slots[slot]}
            emptyRender={EmptyContent}
          />
        </UiSelect.Root>
      }
    >
      <UiCombobox.Root<Value, true, UiItem>
        id={state.id()}
        multiple
        value={state.value()}
        onValueChange={(next) => {
          state.change(next)
        }}
        form={state.hiddenInput.form}
        inputRef={state.hiddenInput.inputRef}
        inputValue={search.value()}
        onInputValueChange={(next, details) => {
          if (details.reason === 'input-change') {
            if (state.locked()) {
              return
            }
            const tokenized = tags.tokenize(next)
            const truncated = truncate(tokenized)
            if (truncated !== next && details.event?.currentTarget instanceof HTMLInputElement) {
              details.event.currentTarget.value = truncated
            }
            search.setValue(truncated)
            if (!state.open()) {
              state.setOpen(true)
            }
          }
        }}
        open={state.open()}
        onOpenChange={(next, details) => state.handleOpenChange(next, details)}
        onOpenChangeComplete={(isOpen) => {
          if (!isOpen) {
            state.setHighlightedValue(undefined)
            search.setValue('')
            props.onExitComplete?.()
          }
        }}
        onItemHighlighted={(val) => state.setHighlightedValue(val)}
        items={uiComboboxItems()}
        filteredItems={uiComboboxFilteredItems()}
        filter={null}
        virtualized={props.virtualizer !== undefined}
        autoHighlight
        openOnInputClick={props.openOnControlClick ?? false}
        modal={false}
        preventScroll={props.preventScroll ?? true}
        disabled={state.disabled()}
        readOnly={state.readOnly()}
        required={state.required()}
        itemToStringLabel={(val) => {
          const item = source().byValue.get(val)
          return item ? labelString(item, props.getItemLabel) : String(val)
        }}
      >
        <div
          data-slot="multi-select-control"
          {...controlSlot}
          {...rootProps}
          {...controlPress}
          ref={[state.setAnchor, props.ref]}
          onFocusIn={(event) => {
            callHandler(event, rootProps.onFocusIn)
            state.onFocusIn(event)
          }}
          onFocusOut={(event) => {
            callHandler(event, rootProps.onFocusOut)
            state.onFocusOut(event)
          }}
        >
          <Show when={props.leading}>
            {(icon) => <Icon name={icon()} data-slot="multi-select-leading" {...leadingSlot} />}
          </Show>
          <div data-slot="multi-select-tags-container" {...tagsContainerSlot}>
            <TagsList />
            <UiCombobox.Input
              disabled={state.disabled()}
              render={(uiProps) => (
                <input
                  {...uiProps}
                  {...state.ariaAttrs()}
                  {...mergeUiSlotProps(uiProps, inputSlot, cn, { duplicate: isDuplicate })}
                  id={state.id()}
                  data-slot="multi-select-input"
                  aria-autocomplete={state.readOnly() ? 'none' : 'list'}
                  maxlength={props.searchMaxLength}
                  autocomplete={props.autoComplete ?? 'off'}
                  readonly={state.readOnly()}
                  aria-readonly={state.readOnly() ? 'true' : undefined}
                  aria-required={state.required() ? 'true' : undefined}
                  placeholder={tags.tags().length ? '' : placeholder()}
                  ref={[uiProps.ref, state.setFocusOwner, props.inputRef]}
                  onPaste={(event) => tags.onPaste(event, composition.isComposing())}
                  onCompositionStart={(event) => {
                    composition.onCompositionStart()
                    callHandler(event, uiProps.onCompositionStart)
                  }}
                  onCompositionEnd={(event) => {
                    composition.onCompositionEnd()
                    callHandler(event, uiProps.onCompositionEnd)
                  }}
                  onKeyDown={(event) => {
                    if (composition.isComposing() || event.isComposing || event.keyCode === 229) {
                      // brace-ui swallows the Enter and Escape that confirm or cancel a candidate.
                      callHandler(event, uiProps.onKeyDown)
                      return
                    }
                    // Like Combobox and the non-editable tree, a read-only control still lets
                    // brace-ui open the popup and move the highlight; only editing is blocked.
                    if (!state.locked()) {
                      if (tags.onFocusOwnerKeyDown(event, search.value())) {
                        return
                      }
                      dispatchEditableInputKeyDown(event)
                    }
                    if (!event.defaultPrevented) {
                      callHandler(event, uiProps.onKeyDown)
                    }
                  }}
                />
              )}
            />
          </div>
          <ClearAction />
          <ToggleTrigger
            dataSlot="multi-select-trigger"
            ariaLabel={props.loading ? messages().loading : messages().toggle}
            ariaControls={state.open() ? state.listboxId() : undefined}
            expanded={state.open()}
            loading={props.loading}
            loadingIcon={props.loadingIcon}
            slot={triggerSlot}
            trailing={props.trailing}
            disabled={state.disabled()}
            onFocusOwner={focusControl}
            onClick={() => state.setOpen(!state.open(), 'trigger-press')}
          />
          <state.SubmittedValues />
        </div>
        <DefaultSelectContent
          {...props}
          mode="combobox"
          state={state}
          view={search.view()}
          slot={(slot) => slots[slot]}
          emptyRender={EmptyContent}
        />
      </UiCombobox.Root>
    </Show>
  )
}
