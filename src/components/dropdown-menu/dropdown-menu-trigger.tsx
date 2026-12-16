import type { JSX } from '@solidjs/web'
import { Dynamic } from '@solidjs/web'
import { Menu as UiMenu } from 'brace-ui/menu'
import type { Ref } from 'solid-js'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { useCn } from '../../provider/cn-context'
import { mergeUiSlotProps } from '../../shared/merge-ui-slot-props'
import { POLYMORPHIC_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import { callHandler } from '../../shared/utils'

import { useDropdownMenuContext } from './dropdown-menu-context'
import { dropdownMenuRecipe } from './dropdown-menu.recipe'
import type { DropdownMenuT } from './dropdown-menu.types'

/**
 * Element that opens and closes the surrounding `DropdownMenu`, wiring click, keyboard (Enter,
 * Space, ArrowDown, ArrowUp), and ARIA behavior. Place it inside `DropdownMenu`; it renders a
 * `button` by default, or pass `as` to render another component such as `Button`.
 */
export function DropdownMenuTrigger<T extends ValidComponent = 'button'>(
  props: DropdownMenuT.TriggerProps<T>,
): JSX.Element {
  const cn = useCn()
  const local = props as DropdownMenuT.TriggerProps
  const rest = omit(
    props as DropdownMenuT.TriggerProps,
    ...POLYMORPHIC_OMIT_KEYS,
    'disabled',
    'ref',
    'onClick',
    'onKeyDown',
    'onKeyUp',
  )
  const context = useDropdownMenuContext()

  const {
    slots: { trigger: triggerSlot },
  } = useRecipe(dropdownMenuRecipe, local, {
    slot: 'trigger',
    context: () => context.slotOverrides,
  })
  const disabled = () => local.disabled ?? context.disabled()
  const isNativeButton = () => local.as === undefined || local.as === 'button'
  const triggerTabIndex = () => (!isNativeButton() ? (disabled() ? -1 : 0) : undefined)
  const triggerDisabled = () => (isNativeButton() ? disabled() : undefined)
  let spaceCanceled = false

  return (
    <UiMenu.Trigger
      disabled={disabled()}
      nativeButton={isNativeButton()}
      onClick={(event) => {
        callHandler(event as never, local.onClick)
        if (event.defaultPrevented) {
          event.preventBaseUIHandler()
        }
      }}
      render={(uiProps, state) => {
        const uiRest = omit(
          uiProps,
          'ref',
          'class',
          'style',
          'id',
          'aria-controls',
          'disabled',
          'onKeyDown',
          'onKeyUp',
        )
        const triggerAriaControls = () => (state.open ? context.contentId() : undefined)
        return (
          <Dynamic
            component={local.as ?? 'button'}
            data-slot="dropdown-menu-trigger"
            {...uiRest}
            id={context.id()}
            aria-controls={triggerAriaControls()}
            tabindex={triggerTabIndex()}
            {...rest}
            {...mergeUiSlotProps(uiProps, triggerSlot, cn, {
              expanded: () => state.open,
              closed: () => !state.open,
              disabled: () => state.disabled,
            })}
            disabled={triggerDisabled()}
            ref={[uiProps.ref as Ref<HTMLButtonElement>, local.ref]}
            onKeyDown={(event: KeyboardEvent) => {
              if (event.key === ' ') {
                spaceCanceled = event.defaultPrevented
              }
              callHandler(event as never, local.onKeyDown)
              if (event.key === ' ' && event.defaultPrevented) {
                spaceCanceled = true
              }
              if (!event.defaultPrevented) {
                callHandler(event as never, uiProps.onKeyDown)
              }
            }}
            onKeyUp={(event: KeyboardEvent) => {
              if (event.key === ' ' && spaceCanceled) {
                spaceCanceled = false
                return
              }
              callHandler(event as never, local.onKeyUp)
              if (!event.defaultPrevented) {
                callHandler(event as never, uiProps.onKeyUp)
              }
            }}
          >
            {local.children}
          </Dynamic>
        )
      }}
    />
  )
}
