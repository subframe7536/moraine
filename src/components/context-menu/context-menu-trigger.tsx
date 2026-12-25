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
import { callHandler } from '../../shared/utils'

import { useContextMenuContext } from './context-menu-context'
import { CONTEXT_MENU_TRIGGER_CLASS, contextMenuRecipe } from './context-menu.recipe'
import type { ContextMenuT } from './context-menu.types'

/** Tracking events: brace-ui always sees them so a pending long press is cleared. */
function trackHandler(event: Event, userHandler: unknown, uiHandler: unknown): void {
  callHandler(event, userHandler)
  callHandler(event, uiHandler)
}

/**
 * Surface that opens the surrounding `ContextMenu` from a context-menu gesture, the keyboard
 * context-menu keys (`ContextMenu` or `Shift+F10`, which also highlight the first item), or a
 * 500ms touch or pen long press. Place it inside `ContextMenu`; it renders a `div` by default, so
 * pass `as` to use another element, and `disabled` prevents opening.
 */
export function ContextMenuTrigger<T extends ValidComponent = 'div'>(
  props: ContextMenuT.TriggerProps<T>,
): JSX.Element {
  const cn = useCn()
  const local = props as ContextMenuT.TriggerProps
  const rest = omit(
    props as ContextMenuT.TriggerProps,
    ...POLYMORPHIC_OMIT_KEYS,
    'disabled',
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
  const disabled = () => local.disabled ?? context.disabled()
  const isNativeButton = () => (local.as as ValidComponent | undefined) === 'button'

  const {
    slots: { trigger: triggerSlot },
  } = useRecipe(contextMenuRecipe, local, {
    slot: 'trigger',
    context: () => context.slotOverrides,
    own: { trigger: () => ({ class: CONTEXT_MENU_TRIGGER_CLASS }) },
  })

  /** Entry events: the caller can veto brace-ui by preventing default, and a disabled trigger ignores them. */
  function startHandler(event: Event, userHandler: unknown, uiHandler: unknown): void {
    callHandler(event, userHandler)
    if (!event.defaultPrevented && !disabled()) {
      callHandler(event, uiHandler)
    }
  }

  return (
    <UiContextMenu.Trigger
      render={(uiProps, state) => {
        const uiRest = omit(
          uiProps,
          'ref',
          'class',
          'style',
          'id',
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
        return (
          <Dynamic
            component={(local.as ?? 'div') as ValidComponent}
            data-slot="context-menu-trigger"
            {...uiRest}
            id={context.id()}
            aria-expanded={state.open ? 'true' : 'false'}
            aria-controls={state.open ? context.contentId() : undefined}
            aria-disabled={!isNativeButton() && disabled() ? 'true' : undefined}
            tabindex={!isNativeButton() ? (disabled() ? -1 : 0) : undefined}
            {...rest}
            {...mergeUiSlotProps(uiProps, triggerSlot, cn, {
              expanded: () => state.open,
              closed: () => !state.open,
              disabled,
            })}
            disabled={isNativeButton() ? disabled() : undefined}
            onContextMenu={(event: MouseEvent) =>
              startHandler(event, local.onContextMenu, uiProps.onContextMenu)
            }
            onTouchStart={(event: TouchEvent) =>
              startHandler(event, local.onTouchStart, uiProps.onTouchStart)
            }
            onTouchMove={(event: TouchEvent) =>
              trackHandler(event, local.onTouchMove, uiProps.onTouchMove)
            }
            onTouchEnd={(event: TouchEvent) =>
              trackHandler(event, local.onTouchEnd, uiProps.onTouchEnd)
            }
            onTouchCancel={(event: TouchEvent) =>
              trackHandler(event, local.onTouchCancel, uiProps.onTouchCancel)
            }
            onPointerDown={(event: PointerEvent) =>
              startHandler(event, local.onPointerDown, uiProps.onPointerDown)
            }
            onPointerMove={(event: PointerEvent) =>
              trackHandler(event, local.onPointerMove, uiProps.onPointerMove)
            }
            onPointerUp={(event: PointerEvent) =>
              trackHandler(event, local.onPointerUp, uiProps.onPointerUp)
            }
            onPointerCancel={(event: PointerEvent) =>
              trackHandler(event, local.onPointerCancel, uiProps.onPointerCancel)
            }
            onKeyDown={(event: KeyboardEvent) =>
              startHandler(event, local.onKeyDown, uiProps.onKeyDown)
            }
            ref={[uiProps.ref as Ref<HTMLDivElement>, context.setTriggerElement, local.ref]}
          >
            {local.children}
          </Dynamic>
        )
      }}
    />
  )
}
