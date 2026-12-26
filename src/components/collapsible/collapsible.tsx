import type { JSX } from '@solidjs/web'
import { Collapsible as UiCollapsible } from 'brace-ui/collapsible'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { createControllableValue } from '../../shared/controllable-value'
import { ROOT_STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { createId } from '../../shared/utils'

import { CollapsibleContent } from './collapsible-content'
import type { CollapsibleContext } from './collapsible-context'
import { CollapsibleProvider } from './collapsible-context'
import { CollapsibleTrigger } from './collapsible-trigger'
import { collapsibleRecipe } from './collapsible.recipe'
import type { CollapsibleProps } from './collapsible.types'
/**
 * Single disclosure whose `Collapsible.Trigger` and `Collapsible.Content` belong to the surrounding
 * layout, with optional height transitions. Use `Accordion` when several disclosures share
 * selection rules. Pair `open` with `onOpenChange` for controlled state or use `defaultOpen`; the
 * trigger's `aria-controls` points to the content while it is mounted.
 *
 * @example
 * ```tsx
 * import { createSignal } from 'solid-js'

 * import { Collapsible } from 'moraine'

 *
 * const [open, setOpen] = createSignal(false)
 *
 * <Collapsible open={open()} onOpenChange={setOpen}>
 *   <Collapsible.Trigger>Advanced settings</Collapsible.Trigger>
 *   <Collapsible.Content>Telemetry endpoints</Collapsible.Content>
 * </Collapsible>
 * ```
 */
export function Collapsible(props: CollapsibleProps): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    'id',
    'open',
    'defaultOpen',
    'onOpenChange',
    'disabled',
    'transition',
    'forceMount',
  )
  const rootId = createId(() => props.id, 'collapsible')
  const contentId = () => `${rootId()}-content`
  const triggerId = () => `${rootId()}-trigger`
  const [open, setControlledOpen] = createControllableValue<boolean>({
    value: () => props.open,
    defaultValue: () => Boolean(props.defaultOpen),
    onChange: (nextOpen) => props.onOpenChange?.(nextOpen),
  })
  const disabled = () => Boolean(props.disabled)
  const {
    slots: { root: rootSlot },
  } = useRecipe(collapsibleRecipe, props, {
    data: {
      root: {
        expanded: open,
        closed: () => !open(),
      },
    },
  })

  const context: CollapsibleContext = {
    slotOverrides: {
      get classes() {
        return props.classes
      },
      get styles() {
        return props.styles
      },
    },
    triggerId,
    contentId,
    open,
    disabled,
    transition: () => props.transition !== false,
    forceMount: () => Boolean(props.forceMount),
  }

  return (
    <CollapsibleProvider value={context}>
      <UiCollapsible.Root
        id={rootId()}
        data-slot="collapsible"
        open={open()}
        disabled={disabled()}
        onOpenChange={(nextOpen) => setControlledOpen(nextOpen)}
        {...rootSlot}
        {...rest}
      />
    </CollapsibleProvider>
  )
}

Collapsible.Trigger = CollapsibleTrigger
Collapsible.Content = CollapsibleContent
