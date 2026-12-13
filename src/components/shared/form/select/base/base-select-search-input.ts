import type { JSX } from '@solidjs/web'
import { createEffect, createSignal, onSettled } from 'solid-js'
import type { Accessor } from 'solid-js'

import { createKeyDownHandler } from '../../../../../shared/keyboard'
import { isAndroidUserAgent, publishElement } from '../../../../../shared/utils'
import { createCompositionState } from '../../../overlay/composition'

import type { BaseSelectT } from './base-select.types'
export interface BaseSelectSearchInputOptions<TItem extends BaseSelectT.Item = BaseSelectT.Item> {
  state: Pick<
    BaseSelectT.Context<TItem>,
    | 'id'
    | 'listboxId'
    | 'open'
    | 'setOpen'
    | 'highlightedValue'
    | 'itemId'
    | 'locked'
    | 'disabled'
    | 'readOnly'
    | 'focusOwner'
    | 'setFocusOwner'
    | 'registerCompositionDiscarder'
    | 'keyDown'
    | 'focus'
    | 'blur'
  >
  searchValue: Accessor<string>
  setSearchValue: (value: string) => string
  enabled?: Accessor<boolean>
  displayValue?: Accessor<string>
  transformInput?: (value: string) => string
  maxLength?: number
  autoComplete?: JSX.InputHTMLAttributes<HTMLInputElement>['autocomplete']
}

/** Binds a caller-owned input to BaseSelect state. */
export function createBaseSelectSearchInput<TItem extends BaseSelectT.Item = BaseSelectT.Item>(
  options: BaseSelectSearchInputOptions<TItem>,
) {
  const state = options.state
  const [compositionDraft, setCompositionDraft] = createSignal<string>()
  const composition = createCompositionState()
  const isComposing = () => compositionDraft() !== undefined
  const displayValue = () => options.displayValue?.() ?? options.searchValue()
  const enabled = () => options.enabled?.() ?? true
  onSettled(() => () => composition.dispose())
  const [input, setInput] = createSignal<HTMLInputElement>()
  createEffect(input, (node) => {
    if (!node) {
      return
    }
    return publishElement(state.focusOwner, state.setFocusOwner)(node)
  })

  function commit(value: string): string {
    const next = options.setSearchValue(options.transformInput?.(value) ?? value)
    if (next.trim()) {
      state.setOpen(true)
    }
    return next
  }

  function discardComposition(): void {
    setCompositionDraft(undefined)
  }

  state.registerCompositionDiscarder(discardComposition)
  createEffect(
    options.searchValue,
    (current, previous) => {
      if (previous !== undefined && current !== previous) {
        discardComposition()
      }
    },
    { defer: true },
  )

  const inputProps = {
    get id() {
      return state.id()
    },
    role: 'combobox' as const,
    get 'aria-controls'() {
      return state.listboxId()
    },
    get 'aria-expanded'() {
      return state.open() ? ('true' as const) : ('false' as const)
    },
    'aria-haspopup': 'listbox' as const,
    get 'aria-autocomplete'() {
      return state.readOnly() || !enabled() ? ('none' as const) : ('list' as const)
    },
    get 'aria-activedescendant'() {
      const highlighted = state.highlightedValue()
      return state.open() && highlighted !== undefined ? state.itemId(highlighted) : undefined
    },
    get disabled() {
      return state.disabled()
    },
    get readonly() {
      return state.readOnly() || !enabled()
    },
    get maxlength() {
      return options.maxLength
    },
    get autocomplete() {
      return options.autoComplete ?? 'off'
    },
    get value() {
      return compositionDraft() ?? displayValue()
    },
    ref: setInput,
    onInput(event: InputEvent) {
      const target = event.currentTarget as HTMLInputElement
      if (state.locked()) {
        target.value = displayValue()
        return
      }
      if (!isAndroidUserAgent() && (isComposing() || event.isComposing)) {
        setCompositionDraft(target.value)
        return
      }
      const committed = commit(target.value)
      if (target.value !== committed) {
        target.value = committed
      }
    },
    onCompositionStart(event: CompositionEvent) {
      if (isAndroidUserAgent()) {
        return
      }
      composition.onCompositionStart()
      setCompositionDraft((event.currentTarget as HTMLInputElement).value)
    },
    onCompositionEnd(event: CompositionEvent) {
      composition.onCompositionEnd()
      const target = event.currentTarget as HTMLInputElement
      if (!isComposing()) {
        target.value = displayValue()
        return
      }
      const value = target.value
      discardComposition()
      target.value = commit(value)
    },
    onKeyDown: createKeyDownHandler<HTMLInputElement>({
      composing: () => isComposing() || composition.isComposing(),
      onUnhandled: (event) => state.keyDown(event, enabled()),
    }),
    onFocus(event: FocusEvent) {
      state.focus(event)
    },
    onBlur(event: FocusEvent) {
      state.blur(event)
    },
  }

  return { inputProps, isComposing, discardComposition }
}
