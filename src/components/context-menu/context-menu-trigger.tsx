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

/**
 * Surface that opens the surrounding `ContextMenu` from a context-menu gesture, the keyboard
 * context-menu keys, or a touch or pen long press. Place it inside `ContextMenu`; it renders a
 * `div` by default, so pass `as` to use another element, and `disabled` prevents opening.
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

  function handleKeyDown(event: KeyboardEvent & { currentTarget: HTMLElement }): void {
    if (disabled()) {
      return
    }
    const isContextKey = event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')
    if (!isContextKey) {
      return
    }
    event.preventDefault()
    const rect = event.currentTarget.getBoundingClientRect()
    event.currentTarget.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
      }),
    )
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
          'onContextMenu',
          'onTouchStart',
          'onTouchMove',
          'onTouchEnd',
          'onTouchCancel',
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
            onContextMenu={(event: MouseEvent & { currentTarget: HTMLElement }) => {
              callHandler(event, local.onContextMenu)
              if (!disabled() && !event.defaultPrevented) {
                callHandler(event, uiProps.onContextMenu)
              }
            }}
            onTouchStart={(event: TouchEvent & { currentTarget: HTMLElement }) => {
              callHandler(event, local.onTouchStart)
              if (!disabled() && !event.defaultPrevented) {
                callHandler(event, uiProps.onTouchStart)
              }
            }}
            onTouchMove={(event: TouchEvent & { currentTarget: HTMLElement }) => {
              callHandler(event, local.onTouchMove)
              callHandler(event, uiProps.onTouchMove)
            }}
            onTouchEnd={(event: TouchEvent & { currentTarget: HTMLElement }) => {
              callHandler(event, local.onTouchEnd)
              callHandler(event, uiProps.onTouchEnd)
            }}
            onTouchCancel={(event: TouchEvent & { currentTarget: HTMLElement }) => {
              callHandler(event, local.onTouchCancel)
              callHandler(event, uiProps.onTouchCancel)
            }}
            onKeyDown={(event: KeyboardEvent & { currentTarget: HTMLElement }) => {
              callHandler(event, local.onKeyDown)
              if (!event.defaultPrevented) {
                handleKeyDown(event)
              }
            }}
            ref={[uiProps.ref as Ref<HTMLDivElement>, local.ref]}
          >
            {local.children}
          </Dynamic>
        )
      }}
    />
  )
}
