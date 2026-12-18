import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Collapsible as UiCollapsible } from 'brace-ui/collapsible'
import type { Accessor } from 'solid-js'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { POLYMORPHIC_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'

import { useCollapsibleContext } from './collapsible-context'
import { collapsibleRecipe } from './collapsible.recipe'
import type { CollapsibleT } from './collapsible.types'
/**
 * Button inside `Collapsible` that toggles its content and exposes `aria-expanded` and
 * `aria-controls`. Place it inside `Collapsible`; it renders a `button` by default (an `a` when
 * `href` is given), or pass `as` to render another element or component. `disabled` blocks only
 * this trigger.
 *
 * @example
 * ```tsx
 * import { Collapsible } from 'moraine'

 *
 * <Collapsible>
 *   <Collapsible.Trigger>Details</Collapsible.Trigger>
 *   <Collapsible.Content>More information</Collapsible.Content>
 * </Collapsible>
 * ```
 */
export function CollapsibleTrigger<T extends ValidComponent = 'button'>(
  props: CollapsibleT.TriggerProps<T>,
): JSX.Element {
  const local = props as CollapsibleT.TriggerProps
  const rest = omit(
    props as CollapsibleT.TriggerProps,
    ...POLYMORPHIC_OMIT_KEYS,
    'disabled',
    'ref',
    'onClick',
    'data-disabled',
  )
  const context = useCollapsibleContext()
  if (!context) {
    throw new Error('Collapsible.Trigger must be used within Collapsible')
  }
  const disclosure = context.disclosure
  const {
    slots: { trigger: triggerSlot },
  } = useRecipe(collapsibleRecipe, local, {
    slot: 'trigger',
    data: {
      trigger: {
        expanded: () => disclosure.open(),
        closed: () => disclosure.closed(),
        disabled: () => disabled(),
      },
    },
    context: () => context.slotOverrides,
  })
  const tag: Accessor<ValidComponent> = () => {
    const href = (rest as { href?: unknown }).href
    return local.as ?? (href !== undefined && href !== null ? 'a' : 'button')
  }
  const disabled = () => Boolean(disclosure.disabled() || local.disabled)
  const isNativeButton = () => tag() === 'button'
  const Root = dynamic(tag)

  return (
    <UiCollapsible.Trigger
      data-slot="collapsible-trigger"
      id={context.triggerId()}
      disabled={disabled()}
      nativeButton={isNativeButton()}
      aria-controls={context.contentId()}
      render={isNativeButton() ? undefined : (renderProps) => <Root {...renderProps} />}
      ref={[
        local.ref,
        (el: HTMLElement) => {
          disclosure.setTriggerElement(el)
        },
      ]}
      onClick={(event) => {
        const userOnClick = local.onClick
        if (typeof userOnClick === 'function') {
          userOnClick(event)
        } else if (Array.isArray(userOnClick)) {
          userOnClick[0](userOnClick[1], event)
        }
        if (event.defaultPrevented) {
          event.preventBaseUIHandler()
        }
      }}
      {...triggerSlot}
      {...rest}
    />
  )
}
