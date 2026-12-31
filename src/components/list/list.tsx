import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  dynamicComponent,
  omit,
  untrack,
} from 'solid-js'

import { useRecipe } from '../../provider'
import { ROOT_STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { renderWithProps } from '../../shared/render-with-props'
import { createScrollMetrics } from '../../shared/scroll-metrics'
import type { ValidComponent } from '../../shared/types'
import { VirtualContent } from '../../virtualizer/virtual-content'

import { listRecipe } from './list.recipe'
import type { ListProps } from './list.types'
/**
 * Headless polymorphic list that renders caller-defined rows from `items` through `itemRender`,
 * with optional virtualization. Use it when you own each row's markup and need a stable collection
 * surface; rows are not passed as `children`. It renders a `ul` with `role="list"` by default, so
 * render list-item semantics in each row or change the root with `as`. `emptyRender` is shown when
 * `items` is empty, and `virtualizer` (from `moraine/virtualizer`) renders only the visible rows.
 *
 * @example
 * ```tsx
 * import { List } from 'moraine'
 *
 * const inbox = [
 *   { id: '1', title: 'Deploy failed on main' },
 *   { id: '2', title: 'Review requested on #482' },
 * ]
 *
 * <List
 *   items={inbox}
 *   emptyRender={<li>Inbox is empty</li>}
 *   itemRender={(row) => <li>{row.item.title}</li>}
 * />
 * ```
 */
export function List<TItem, T extends ValidComponent = 'ul'>(
  props: ListProps<TItem, T>,
): JSX.Element {
  const local = props as ListProps<TItem, T> & { ref?: unknown }
  const rest = omit(
    props as ListProps<TItem, T> & { ref?: unknown },
    ...ROOT_STYLE_OMIT_KEYS,
    'as',
    'items',
    'itemRender',
    'virtualizer',
    'emptyRender',
    'scrollThreshold',
    'onTopReached',
    'onBottomReached',
    'ref',
  )
  const {
    slots: { root: rootSlot },
  } = useRecipe(listRecipe, local)
  const [scrollElement, setScrollElement] = createSignal<HTMLElement>()
  // Measuring reads layout on every scroll, so it runs only while an edge callback needs it.
  const metrics = createScrollMetrics(
    () => (local.onTopReached || local.onBottomReached ? scrollElement() : undefined),
    () => {},
  )

  const edges = createMemo(
    () => {
      const { extent, position } = metrics().y
      const threshold = Math.max(0, local.scrollThreshold ?? 0)
      // Scroll positions may be fractional while client and scroll sizes are integers.
      return {
        top: extent > 0 && position <= threshold,
        bottom: extent > 0 && extent - position <= threshold + 1,
      }
    },
    { equals: (a, b) => a.top === b.top && a.bottom === b.bottom },
  )

  createEffect(
    edges,
    (current, previous) => {
      if (!previous) {
        return
      }
      if (current.top && !previous.top) {
        untrack(() => local.onTopReached)?.()
      }
      if (current.bottom && !previous.bottom) {
        untrack(() => local.onBottomReached)?.()
      }
    },
    { defer: true },
  )

  const Root = dynamic<ValidComponent>(() => local.as ?? 'ul')
  const ItemRender = dynamicComponent(() => local.itemRender)

  return (
    <Root
      role="list"
      data-slot="list"
      {...rootSlot}
      {...(rest as Record<string, unknown>)}
      ref={[(element: HTMLElement) => setScrollElement(() => element), local.ref]}
    >
      <Show
        when={'emptyRender' in props && !local.items?.length}
        fallback={
          <VirtualContent<TItem>
            virtualizer={local.virtualizer}
            entries={local.items ?? []}
            scrollElement={scrollElement()}
            render={(item, index, rowProps) => (
              <ItemRender item={item} index={index} rowProps={rowProps} />
            )}
            fallback={
              <For each={local.items}>
                {(item, index) => <ItemRender item={item} index={index()} />}
              </For>
            }
          />
        }
      >
        {renderWithProps(local.emptyRender, {})}
      </Show>
    </Root>
  )
}
