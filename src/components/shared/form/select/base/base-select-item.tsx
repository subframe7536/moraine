import type { JSX } from '@solidjs/web'
import { createMemo, omit, untrack } from 'solid-js'

import { useRecipe } from '../../../../../provider'
import { CONTENT_STYLE_OMIT_KEYS } from '../../../../../shared/omit-keys'
import { renderWithProps } from '../../../../../shared/render-with-props'
import { callHandler, resolvePropsChildren } from '../../../../../shared/utils'

import { useSelectContext } from './base-select-context'
import { baseSelectRecipe } from './base-select.recipe'
import type { BaseSelectT } from './base-select.types'
/**
 * Selectable option (`role="option"`) of `BaseSelect`. Pass the collection entry through `item`;
 * clicking it selects the item. Without children it renders `item.label`; children can instead
 * be a node or a render function receiving `{ item, selected, highlighted, disabled }`. Place it
 * inside `BaseSelect.Listbox` (or a `BaseSelect.Group`). It always renders a `div`.
 *
 * @example
 * ```tsx
 * import { BaseSelect } from 'moraine'

 *
 * <BaseSelect items={[{ label: 'Option A', value: 'a' }]}>
 *   <BaseSelect.Trigger>Choose an option</BaseSelect.Trigger>
 *   <BaseSelect.Content>
 *     <BaseSelect.Listbox>
 *       <BaseSelect.Item item={{ label: 'Option A', value: 'a' }}>
 *         {(state) => <>{state.selected ? 'Option A (selected)' : 'Option A'}</>}
 *       </BaseSelect.Item>
 *     </BaseSelect.Listbox>
 *   </BaseSelect.Content>
 * </BaseSelect>
 * ```
 */
export function BaseSelectItem<T extends BaseSelectT.Item>(
  props: BaseSelectT.ItemProps<T>,
): JSX.Element {
  const state = useSelectContext<T>()
  const rest = omit(
    props,
    ...CONTENT_STYLE_OMIT_KEYS,
    'item',
    'ref',
    'onClick',
    'onPointerMove',
    'onPointerDown',
    'onMouseDown',
  )
  const {
    slots: { item: itemSlot },
  } = useRecipe(baseSelectRecipe, props, {
    slot: 'item',
    data: {
      item: {
        selected: () => selected(),
        highlighted: () => highlighted(),
        disabled: () => disabled(),
      },
    },
    context: state.recipeContext,
  })
  const item = () => props.item
  const selected = () => state.isSelected(item().value)
  const highlighted = () => state.isHighlighted(item().value)
  const disabled = () => state.itemDisabled(item())
  const presentation: BaseSelectT.ItemRenderProps<T> = {
    get item() {
      return item()
    },
    get selected() {
      return selected()
    },
    get highlighted() {
      return highlighted()
    },
    get disabled() {
      return disabled()
    },
  }
  const child = resolvePropsChildren(props as { children?: JSX.Element })
  const resolvedChildren = createMemo(() => {
    const value = child()
    if (value === undefined) {
      return item().label
    }
    return renderWithProps(value, presentation)
  })
  return (
    <div
      role="option"
      data-slot={state.slotName('item')}
      {...itemSlot}
      {...rest}
      ref={(element) => {
        const ref = untrack(() => props.ref)
        if (Array.isArray(ref)) {
          for (const entry of (ref as Array<unknown>).flat(Infinity)) {
            if (typeof entry === 'function') {
              entry(element)
            }
          }
        } else if (typeof ref === 'function') {
          ref(element)
        }
      }}
      id={state.itemId(item().value)}
      tabindex={-1}
      aria-selected={selected() ? 'true' : 'false'}
      aria-disabled={disabled() ? 'true' : undefined}
      onPointerMove={(event) => {
        callHandler(event, props.onPointerMove)
        if (
          event.defaultPrevented ||
          event.pointerType !== 'mouse' ||
          disabled() ||
          state.locked() ||
          (event.movementX === 0 && event.movementY === 0)
        ) {
          return
        }
        state.setHighlightedValue(item().value)
      }}
      onPointerDown={(event) => {
        callHandler(event, props.onPointerDown)
        if (
          !event.defaultPrevented &&
          event.pointerType !== 'touch' &&
          event.pointerType !== 'pen'
        ) {
          event.preventDefault()
        }
      }}
      onMouseDown={(event) => {
        callHandler(event, props.onMouseDown)
        if (!event.defaultPrevented) {
          event.preventDefault()
        }
      }}
      onClick={(event) => {
        callHandler(event, props.onClick)
        if (!event.defaultPrevented && !disabled() && !state.locked()) {
          state.setHighlightedValue(item().value)
          state.select(item())
        }
      }}
    >
      {resolvedChildren()}
    </div>
  )
}
