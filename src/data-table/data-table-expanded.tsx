import type { JSX } from '@solidjs/web'
import type { RowData } from '@tanstack/table-core'
import type { Component } from 'solid-js'
import { Show, createEffect, createSignal, dynamicComponent } from 'solid-js'

import { useRecipe } from '../provider'
import type { SlotOverrides } from '../provider'
import type { DisclosureState } from '../shared/disclosure-state'
import { createDisclosureState } from '../shared/disclosure-state'
import { toDataAttributes } from '../theme/style-contract'

import {
  DATA_TABLE_EXPANDED_BODY_CLASS,
  DATA_TABLE_EXPANDED_WRAPPER_CLASS,
  dataTableRecipe,
} from './data-table.recipe'
import type { DataTableExpandedWrapperDataAttributes } from './data-table.recipe'
import type { DataTableT } from './data-table.types'
export function createDataTableRowDisclosure(open: () => boolean): DisclosureState {
  return createDisclosureState({
    open,
    transition: true,
  })
}

export function DataTableExpandedRow<TData extends RowData>(props: {
  disclosure: DisclosureState
  initiallyExpanded: boolean
  colSpan: number
  row: DataTableT.Row<TData>
  render: Component<DataTableT.ExpandedRowRenderProps<TData>>
  slotOverrides: SlotOverrides
}): JSX.Element {
  const ExpandedContent = dynamicComponent(() => props.render)
  const {
    slots: { expandedRow: expandedRowSlot, expandedCell: expandedCellSlot },
  } = useRecipe(
    dataTableRecipe,
    {},
    {
      varsSlot: 'expandedCell',
      data: {
        expandedRow: {
          expanded: () => props.disclosure.open(),
          closed: () => props.disclosure.closed(),
        },
        expandedCell: {
          expanded: () => props.disclosure.open(),
          closed: () => props.disclosure.closed(),
        },
      },
      context: () => props.slotOverrides,
      own: {
        expandedCell: () => ({
          style: {
            '--mo-collapsible-content-height': `${props.disclosure.contentHeight()}px`,
          },
        }),
      },
    },
  )

  return (
    <Show when={props.disclosure.shouldMount()}>
      {(_mounted) => {
        const [content, setContent] = createSignal<HTMLDivElement>()
        const [body, setBody] = createSignal<HTMLDivElement>()
        createEffect(
          () => [content(), props.disclosure] as const,
          ([node, disclosure]) => {
            if (!node) {
              return
            }
            return disclosure.registerContentElement(node)
          },
        )
        createEffect(
          () => [body(), props.disclosure] as const,
          ([node, disclosure]) => {
            if (!node) {
              return
            }
            return disclosure.registerMeasureElement(node)
          },
        )
        return (
          <tr data-slot="data-table-expanded-row" {...expandedRowSlot}>
            <td data-slot="data-table-expanded-cell" colspan={props.colSpan} {...expandedCellSlot}>
              <div
                ref={setContent}
                data-slot="data-table-expanded-content"
                hidden={props.disclosure.hidden()}
                {...{ 'prop:inert': props.disclosure.inert() }}
                aria-hidden={props.disclosure.ariaHidden()}
                class={DATA_TABLE_EXPANDED_WRAPPER_CLASS}
                style={{
                  animation:
                    props.initiallyExpanded && props.disclosure.initialOpen() ? 'none' : undefined,
                  height:
                    props.initiallyExpanded && props.disclosure.initialOpen() ? 'auto' : undefined,
                }}
                // oxlint-disable-next-line moraine/data-attributes-in-slot-binding -- The wrapper is a private host with a static class constant and no recipe slot.
                {...toDataAttributes<DataTableExpandedWrapperDataAttributes>({
                  expanded: props.disclosure.open,
                  closed: props.disclosure.closed,
                  transition: true,
                })}
              >
                <div ref={setBody} class={DATA_TABLE_EXPANDED_BODY_CLASS}>
                  <ExpandedContent row={props.row} />
                </div>
              </div>
            </td>
          </tr>
        )
      }}
    </Show>
  )
}
