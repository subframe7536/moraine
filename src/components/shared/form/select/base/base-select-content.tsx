import type { JSX } from '@solidjs/web'
import { Portal } from '@solidjs/web'
import { createEffect, createSignal, Show, omit } from 'solid-js'

import { useRecipe } from '../../../../../provider'
import { STYLE_OMIT_KEYS } from '../../../../../shared/omit-keys'
import { createTransitionPresence } from '../../../../../shared/transition-presence'
import { useFloatingPosition } from '../../../overlay/floating'
import { useOverlayInteraction } from '../../../overlay/interaction'
import { resolveFloatingPlacement } from '../../../overlay/placement'
import { acquireBodyScrollLock } from '../../../overlay/scroll-lock'

import { useSelectContext } from './base-select-context'
import { BASE_SELECT_POSITIONER_CLASS, baseSelectRecipe } from './base-select.recipe'
import type { BaseSelectT } from './base-select.types'
/**
 * Floating popup panel of `BaseSelect`. It mounts in a portal only while the select is open, is
 * positioned against `BaseSelect.Control` (or the focus owner when there is none), and dismisses
 * on Escape or an outside press. Place it as a sibling of the control, inside `BaseSelect`, and
 * put `BaseSelect.Listbox` and optionally `BaseSelect.Empty` in it. Renders a `div`.
 *
 * @example
 * ```tsx
 * import { BaseSelect } from 'moraine'

 *
 * <BaseSelect items={[{ label: 'Option A', value: 'a' }]}>
 *   <BaseSelect.Trigger>Choose an option</BaseSelect.Trigger>
 *   <BaseSelect.Content>
 *     <BaseSelect.Listbox>
 *       <BaseSelect.Item item={{ label: 'Option A', value: 'a' }} />
 *     </BaseSelect.Listbox>
 *   </BaseSelect.Content>
 * </BaseSelect>
 * ```
 */
export function BaseSelectContent(props: BaseSelectT.ContentProps): JSX.Element {
  const state = useSelectContext()
  const rest = omit(props, ...STYLE_OMIT_KEYS, 'ref')
  const {
    slots: { content: contentSlot },
  } = useRecipe(baseSelectRecipe, props, {
    slot: 'content',
    data: {
      content: {
        expanded: () => state.open(),
        closed: () => !state.open(),
        side: () => side(),
      },
    },
    context: state.recipeContext,
  })
  const presence = createTransitionPresence({
    open: state.open,
    onExitComplete: () => {
      state.setHighlightedValue(undefined)
      state.props.onExitComplete?.()
    },
  })
  const [content, setContent] = createSignal<HTMLDivElement>()
  const [positioner, setPositioner] = createSignal<HTMLDivElement>()
  const activeContent = () => (presence.present() ? content() : undefined)
  const activePositioner = () => (presence.present() ? positioner() : undefined)
  const [side, setSide] = createSignal('bottom')
  createEffect(activeContent, (node) => {
    if (!node) {
      return
    }
    return presence.registerElement(node)
  })
  useFloatingPosition({
    contentElement: activeContent,
    floatingElement: activePositioner,
    getReferenceElement: () => state.anchor() ?? state.focusOwner(),
    flip: () => state.props.flip ?? true,
    gutter: () => state.props.gutter ?? 4,
    onPositionedChange: () => undefined,
    onPlacementChange: (placement) => setSide(placement.split('-')[0] ?? 'bottom'),
    open: presence.present,
    overflowPadding: () => state.props.overflowPadding ?? 4,
    placement: () =>
      resolveFloatingPlacement(state.props.placement ?? 'bottom', state.props.align ?? 'start'),
    shift: () => state.props.shift ?? 0,
    slide: () => state.props.slide ?? true,
  })
  createEffect(
    () =>
      [
        presence.present(),
        state.props.preventScroll ?? true,
        state.anchor() ?? state.focusOwner(),
      ] as const,
    ([present, preventScroll, reference]) => {
      if (!present) {
        return
      }
      if (preventScroll) {
        return acquireBodyScrollLock(reference)
      }
    },
  )
  useOverlayInteraction({
    containsTarget: (node) =>
      Boolean(
        state.anchor()?.contains(node) ||
        state.focusOwner()?.contains(node) ||
        activePositioner()?.contains(node),
      ),
    onPointerOutside: (event) => {
      if (state.open() && !event.defaultPrevented) {
        state.dismiss(state.props.closeOnOutsideClick)
      }
    },
    onFocusOutside: (event) => {
      if (state.open() && !event.defaultPrevented) {
        state.dismiss(state.props.closeOnOutsideClick)
      }
    },
    onEscape: (event) => {
      if (state.open() && !event.defaultPrevented) {
        event.preventDefault()
        state.dismiss(state.props.closeOnEscape)
      }
    },
    contentElement: content,
    enabled: presence.present,
    requireContent: true,
    triggerElement: () => state.anchor() ?? state.focusOwner(),
  })
  return (
    <Show when={presence.present()}>
      <Portal mount={(state.anchor() ?? state.focusOwner())?.ownerDocument.body}>
        <div
          data-slot={state.slotName('positioner')}
          ref={setPositioner}
          class={BASE_SELECT_POSITIONER_CLASS}
        >
          <div
            data-slot={state.slotName('content')}
            {...contentSlot}
            {...rest}
            ref={[setContent, props.ref]}
          />
        </div>
      </Portal>
    </Show>
  )
}
