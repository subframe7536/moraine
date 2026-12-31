import type { JSX } from '@solidjs/web'
import { Dynamic } from '@solidjs/web'
import { ContextMenu as UiContextMenu } from 'brace-ui/context-menu'
import type { Ref } from 'solid-js'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { useCn } from '../../provider/cn-context'
import { mergeUiSlotProps } from '../../shared/merge-ui-slot-props'
import { POLYMORPHIC_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'

import { useContextMenuContext } from './context-menu-context'
import { CONTEXT_MENU_TRIGGER_CLASS, contextMenuRecipe } from './context-menu.recipe'
import type { ContextMenuT } from './context-menu.types'

/**
 * Surface that opens the surrounding `ContextMenu` from a context-menu gesture, the keyboard
 * context-menu keys (`ContextMenu` or `Shift+F10`, which also highlight the first item), or a
 * 500ms touch or pen long press. Place it inside `ContextMenu`; it renders a `div` by default, so
 * pass `as` to use another element. Disable it with `disabled` on `ContextMenu`.
 */
export function ContextMenuTrigger<T extends ValidComponent = 'div'>(
  props: ContextMenuT.TriggerProps<T>,
): JSX.Element {
  const cn = useCn()
  const local = props as ContextMenuT.TriggerProps
  const rest = omit(
    props as ContextMenuT.TriggerProps,
    ...POLYMORPHIC_OMIT_KEYS,
    'ref',
    'onKeyDown',
    'onContextMenu',
    'onTouchStart',
    'onTouchMove',
    'onTouchEnd',
    'onTouchCancel',
    'onPointerDown',
    'onPointerMove',
    'onPointerUp',
    'onPointerCancel',
  )
  const context = useContextMenuContext()
  const disabled = () => context.disabled()
  const isNativeButton = () => (local.as as ValidComponent | undefined) === 'button'
  // `aria-expanded` is not allowed on a generic element, so the default `div` (or `span`) carries
  // the state only through `data-expanded`. Other hosts (links, buttons, components) keep it.
  const isGeneric = () => {
    const tag = local.as as ValidComponent | undefined
    return tag === undefined || tag === 'div' || tag === 'span'
  }

  const {
    slots: { trigger: triggerSlot },
  } = useRecipe(contextMenuRecipe, local, {
    slot: 'trigger',
    context: () => context.slotOverrides,
    own: { trigger: () => ({ class: CONTEXT_MENU_TRIGGER_CLASS }) },
  })

  return (
    <UiContextMenu.Trigger
      onKeyDown={local.onKeyDown}
      onContextMenu={local.onContextMenu}
      onTouchStart={local.onTouchStart}
      onTouchMove={local.onTouchMove}
      onTouchEnd={local.onTouchEnd}
      onTouchCancel={local.onTouchCancel}
      onPointerDown={local.onPointerDown}
      onPointerMove={local.onPointerMove}
      onPointerUp={local.onPointerUp}
      onPointerCancel={local.onPointerCancel}
      render={(uiProps, state) => {
        const uiRest = omit(uiProps, 'ref', 'class', 'style', 'id')
        return (
          <Dynamic
            component={(local.as ?? 'div') as ValidComponent}
            data-slot="context-menu-trigger"
            {...uiRest}
            id={context.id()}
            aria-expanded={isGeneric() ? undefined : state.open ? 'true' : 'false'}
            aria-disabled={!isNativeButton() && disabled() ? 'true' : undefined}
            tabindex={!isNativeButton() ? (disabled() ? -1 : 0) : undefined}
            {...rest}
            {...mergeUiSlotProps(uiProps, triggerSlot, cn, {
              expanded: () => state.open,
              closed: () => !state.open,
              disabled,
            })}
            disabled={isNativeButton() ? disabled() : undefined}
            ref={[uiProps.ref as Ref<HTMLDivElement>, context.setTriggerElement, local.ref]}
          >
            {local.children}
          </Dynamic>
        )
      }}
    />
  )
}
