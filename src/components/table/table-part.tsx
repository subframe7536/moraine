import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import type { FlowComponent } from 'solid-js'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import type { SlotValue, UseRecipeResult } from '../../provider'
import { STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import type { DataAttributeState } from '../../theme/style-contract'
import type { SlotClassValue, SlotStyleValue } from '../../theme/style-types'

import { useTableContext } from './table-context'
import type { TableDataAttributes } from './table.recipe'
import { tableRecipe } from './table.recipe'
import type { TableStyleSlot } from './table.style-types'
export type TablePartSlot = Exclude<keyof TableStyleSlot, 'root' | 'container'>

interface TablePartProps {
  class?: SlotClassValue
  style?: SlotStyleValue
}

/** Resolves a table part slot with the root's variants and slot overrides. */
export function useTablePart<S extends TablePartSlot>(
  slot: S,
  props: TablePartProps,
  options: {
    own?: () => SlotValue
    data?: S extends keyof TableDataAttributes ? DataAttributeState<TableDataAttributes[S]> : never
  } = {},
): UseRecipeResult<typeof tableRecipe>['slots'] {
  const context = useTableContext()
  const { slots } = useRecipe(tableRecipe, props, {
    slot,
    context: () => ({ variants: context.variants, ...context.slotOverrides }),
    ...(options.own ? { own: { [slot]: options.own } } : {}),
    ...(options.data ? { data: { [slot]: options.data } } : {}),
  })
  return slots
}

/** Fixed-tag table part with no configuration of its own. */
export function createTablePart<P extends TablePartProps>(
  slot: TablePartSlot,
  tag: ValidComponent,
): FlowComponent<P> {
  const Tag = dynamic(() => tag)
  return function TablePartComponent(props): JSX.Element {
    const rest = omit(props, ...STYLE_OMIT_KEYS)
    const slots = useTablePart(slot, props)

    return <Tag data-slot={`table-${slot}`} {...slots[slot]} {...rest} />
  }
}
