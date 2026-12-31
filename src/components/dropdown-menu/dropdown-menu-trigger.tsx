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
    'onMouseDown',
    'onPointerDown',
    'onKeyDown',
    'onKeyUp',
    'onPointerEnter',
    'onPointerLeave',
    'onFocus',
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

  return (
    <UiMenu.Trigger
      disabled={disabled()}
      nativeButton={isNativeButton()}
      // brace-ui composes these handlers with its own, so they must not be spread afterwards.
      onClick={local.onClick}
      onMouseDown={local.onMouseDown}
      onPointerDown={local.onPointerDown}
      onKeyDown={local.onKeyDown}
      onKeyUp={local.onKeyUp}
      onPointerEnter={local.onPointerEnter}
      onPointerLeave={local.onPointerLeave}
      onFocus={local.onFocus}
      render={(uiProps, state) => {
        const uiRest = omit(uiProps, 'ref', 'class', 'style', 'id', 'disabled')
        return (
          <Dynamic
            component={local.as ?? 'button'}
            data-slot="dropdown-menu-trigger"
            {...uiRest}
            id={context.id()}
            tabindex={triggerTabIndex()}
            {...rest}
            {...mergeUiSlotProps(uiProps, triggerSlot, cn, {
              expanded: () => state.open,
              closed: () => !state.open,
              disabled: () => state.disabled,
            })}
            disabled={triggerDisabled()}
            ref={[uiProps.ref as Ref<HTMLButtonElement>, local.ref]}
          >
            {local.children}
          </Dynamic>
        )
      }}
    />
  )
}
