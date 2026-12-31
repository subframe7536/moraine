import type { JSX } from '@solidjs/web'
import { CSPProvider } from 'brace-ui/csp-provider'
import { useDirection } from 'brace-ui/direction-provider'
import { ScrollArea as UiScrollArea } from 'brace-ui/scroll-area'
import type { Ref } from 'solid-js'
import { For, Show, omit, untrack } from 'solid-js'

import { useRecipe } from '../../provider'
import { ROOT_CONTENT_OMIT_KEYS } from '../../shared/omit-keys'

import {
  SCROLL_AREA_SCROLLBAR_CLASS,
  SCROLL_AREA_SHADOW_STYLE,
  scrollAreaRecipe,
} from './scroll-area.recipe'
import type { ScrollAreaProps, ScrollAreaT } from './scroll-area.types'
type Orientation = NonNullable<ScrollAreaT.Variants['orientation']>
type ScrollbarWidth = NonNullable<ScrollAreaT.Variants['scrollbarWidth']>
type ScrollbarMode = NonNullable<ScrollAreaT.Variants['scrollbarMode']>

const AXES = {
  vertical: ['vertical'],
  horizontal: ['horizontal'],
  both: ['vertical', 'horizontal'],
} as const

/**
 * Native scroll container that constrains overflowing content and draws custom scrollbars over
 * it. Scrolling stays native (wheel, touch, keyboard), so give the root a height or maximum height
 * for vertical scrolling and a width for horizontal scrolling. When the area is a landmark of
 * its own, label it with `role="region"` and `aria-label`.
 *
 * @example
 * ```tsx
 * import { For } from 'solid-js'
 * import { ScrollArea } from 'moraine'
 *
 * <ScrollArea class="h-48 w-full" role="region" aria-label="Recent activity">
 *   <For each={Array.from({ length: 12 }, (_, index) => index + 1)}>
 *     {(entry) => <p class="py-2 text-sm">Activity entry {entry}</p>}
 *   </For>
 * </ScrollArea>
 * ```
 */
export function ScrollArea(props: ScrollAreaProps): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_CONTENT_OMIT_KEYS,
    'ref',
    'viewportRef',
    'orientation',
    'scrollbarMode',
    'scrollbarWidth',
    'fade',
    'fadeSize',
    'scrollThreshold',
    'scrollHideDelay',
    'onOverflowChange',
    'onTopReached',
    'onBottomReached',
    'onLeftReached',
    'onRightReached',
    'onScroll',
    'onPointerEnter',
    'onPointerLeave',
    'tabindex',
  )

  const {
    slots: {
      root: rootSlot,
      viewport: viewportSlot,
      content: contentSlot,
      thumb: thumbSlot,
      corner: cornerSlot,
    },
    variants,
    slotWith,
  } = useRecipe(scrollAreaRecipe, props, {
    data: {
      root: {
        orientation: () => orientation(),
      },
    },
    own: {
      viewport: () => (fade() ? { style: SCROLL_AREA_SHADOW_STYLE } : undefined),
      root: () =>
        props.fadeSize === undefined
          ? undefined
          : { style: { '--scroll-area-shadow-size': `${Math.max(0, props.fadeSize)}px` } },
    },
  })

  const orientation = (): Orientation => variants.orientation ?? 'vertical'
  const fade = (): boolean => variants.fade ?? false
  const scrollbarWidth = (): ScrollbarWidth => variants.scrollbarWidth ?? 'normal'
  const scrollbarMode = (): ScrollbarMode => variants.scrollbarMode ?? 'hover'
  const customScrollbar = () => scrollbarMode() !== 'native' && scrollbarMode() !== 'hidden'

  // The same source brace-ui measures with: the DirectionProvider value, then the computed style.
  const providerDirection = useDirection()
  // brace-ui reports edge changes only; the reached callbacks derive from them.
  let previous: ScrollAreaT.OverflowDetails | undefined
  let viewportElement: HTMLDivElement | undefined
  function handleOverflowChange(details: ScrollAreaT.OverflowDetails): void {
    props.onOverflowChange?.(details)
    if (previous && details.hasOverflowY) {
      if (previous.overflowYStart && !details.overflowYStart) {
        props.onTopReached?.()
      }
      if (previous.overflowYEnd && !details.overflowYEnd) {
        props.onBottomReached?.()
      }
    }
    if (previous && details.hasOverflowX) {
      // On x, start and end follow the text direction; the callbacks name the physical edge.
      const rtl =
        untrack(providerDirection) === 'rtl' ||
        (viewportElement ? getComputedStyle(viewportElement).direction === 'rtl' : false)
      if (previous.overflowXStart && !details.overflowXStart) {
        ;(rtl ? props.onRightReached : props.onLeftReached)?.()
      }
      if (previous.overflowXEnd && !details.overflowXEnd) {
        ;(rtl ? props.onLeftReached : props.onRightReached)?.()
      }
    }
    previous = details
  }

  return (
    <CSPProvider disableStyleElements>
      <UiScrollArea.Root
        scrollHideDelay={props.scrollHideDelay}
        scrollbarMode={scrollbarMode() === 'native' ? 'native' : 'custom'}
        overflowEdgeThreshold={props.scrollThreshold}
        onOverflowChange={handleOverflowChange}
        onPointerEnter={props.onPointerEnter}
        onPointerLeave={props.onPointerLeave}
        render={(uiRootProps) => {
          const uiRootRest = omit(uiRootProps, 'children', 'class', 'style', 'ref', 'role')
          return (
            <div
              data-slot="scroll-area"
              {...rootSlot}
              {...uiRootRest}
              {...rest}
              ref={[uiRootProps.ref as Ref<HTMLDivElement>, props.ref]}
            >
              <UiScrollArea.Viewport
                onScroll={props.onScroll}
                render={(uiViewportProps) => {
                  const uiViewportRest = omit(
                    uiViewportProps,
                    'children',
                    'class',
                    'style',
                    'ref',
                    'tabindex',
                  )
                  return (
                    <div
                      data-slot="scroll-area-viewport"
                      {...viewportSlot}
                      {...uiViewportRest}
                      tabindex={props.tabindex ?? uiViewportProps.tabindex}
                      ref={[
                        uiViewportProps.ref as Ref<HTMLDivElement>,
                        (element) => {
                          viewportElement = element
                        },
                        props.viewportRef,
                      ]}
                    >
                      <UiScrollArea.Content
                        render={(uiContentProps) => {
                          const uiContentRest = omit(
                            uiContentProps,
                            'children',
                            'class',
                            'style',
                            'ref',
                            'role',
                          )
                          return (
                            <div
                              data-slot="scroll-area-content"
                              {...contentSlot}
                              {...uiContentRest}
                              ref={uiContentProps.ref as Ref<HTMLDivElement>}
                            >
                              {props.children}
                            </div>
                          )
                        }}
                      />
                    </div>
                  )
                }}
              />
              <Show when={customScrollbar()}>
                <For each={AXES[orientation()]}>
                  {(axis) => {
                    const scrollbarSlot = slotWith('scrollbar', {
                      own: () => ({
                        class: SCROLL_AREA_SCROLLBAR_CLASS[axis][scrollbarWidth()],
                      }),
                    })
                    return (
                      <UiScrollArea.Scrollbar
                        orientation={axis}
                        data-slot="scroll-area-scrollbar"
                        {...scrollbarSlot}
                      >
                        <UiScrollArea.Thumb data-slot="scroll-area-thumb" {...thumbSlot} />
                      </UiScrollArea.Scrollbar>
                    )
                  }}
                </For>
                <Show when={orientation() === 'both'}>
                  <UiScrollArea.Corner data-slot="scroll-area-corner" {...cornerSlot} />
                </Show>
              </Show>
            </div>
          )
        }}
      />
    </CSPProvider>
  )
}
