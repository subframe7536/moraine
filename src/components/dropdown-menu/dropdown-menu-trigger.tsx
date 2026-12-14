import type { JSX } from '@solidjs/web'
import { Dynamic } from '@solidjs/web'
import { Menu as UiMenu } from '@subf/ui/menu'
import type { Ref } from 'solid-js'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { useCn } from '../../provider/cn-context'
import { POLYMORPHIC_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import { mergeUiSlotProps } from '../shared/overlay/menu'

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

  return (
    <UiMenu.Trigger
      disabled={disabled()}
      nativeButton={isNativeButton()}
      render={(uiProps, state) => {
        const uiRest = omit(uiProps, 'ref', 'class', 'style', 'id', 'aria-controls', 'disabled')
        return (
          <Dynamic
            component={local.as ?? 'button'}
            data-slot="dropdown-menu-trigger"
            {...uiRest}
            id={context.id()}
            aria-controls={state.open ? context.contentId() : undefined}
            data-expanded={state.open ? '' : undefined}
            data-closed={!state.open ? '' : undefined}
            tabindex={!isNativeButton() ? (disabled() ? -1 : 0) : undefined}
            data-disabled={state.disabled ? '' : undefined}
            {...rest}
            {...mergeUiSlotProps(uiProps, triggerSlot, cn)}
            disabled={isNativeButton() ? disabled() : undefined}
            ref={[uiProps.ref as Ref<HTMLButtonElement>, local.ref]}
          >
            {local.children}
          </Dynamic>
        )
      }}
    />
  )
}
