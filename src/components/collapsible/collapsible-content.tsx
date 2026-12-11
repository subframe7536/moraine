import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Collapsible as UiCollapsible } from '@subf/ui/collapsible'
import { createEffect, createSignal, Show, omit, untrack } from 'solid-js'

import { useRecipe } from '../../provider'
import { POLYMORPHIC_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import { toDataAttributes } from '../../theme/style-contract'

import { useCollapsibleContext } from './collapsible-context'
import { COLLAPSIBLE_CONTENT_WRAPPER_CLASS, collapsibleRecipe } from './collapsible.recipe'
import type { CollapsibleWrapperDataAttributes } from './collapsible.recipe'
import type { CollapsibleT } from './collapsible.types'
/**
 * Panel inside `Collapsible` holding the expandable content, labelled by the trigger. Place it
 * inside `Collapsible`; it renders a `div` by default and `as` applies to that inner element. By
 * default the content mounts on first open and unmounts after it closes; set `forceMount` on
 * `Collapsible` to keep state inside it.
 *
 * @example
 * ```tsx
 * import { Collapsible } from 'moraine'
 *
 * <Collapsible defaultOpen>
 *   <Collapsible.Trigger>Details</Collapsible.Trigger>
 *   <Collapsible.Content>More information</Collapsible.Content>
 * </Collapsible>
 * ```
 */
export function CollapsibleContent<T extends ValidComponent = 'div'>(
  props: CollapsibleT.ContentProps<T>,
): JSX.Element {
  const local = props as CollapsibleT.ContentProps
  const rest = omit(props as CollapsibleT.ContentProps, ...POLYMORPHIC_OMIT_KEYS, 'ref')
  const context = useCollapsibleContext()
  if (!context) {
    throw new Error('Collapsible.Content must be used within Collapsible')
  }
  const disclosure = context.disclosure
  const {
    slots: { content: contentSlot },
  } = useRecipe(collapsibleRecipe, local, {
    slot: 'content',
    data: {
      content: {
        expanded: disclosure.open,
        closed: disclosure.closed,
      },
    },
    context: () => context.slotOverrides,
  })

  const shouldRenderContent = () => disclosure.shouldMount()
  const [wrapper, setWrapper] = createSignal<HTMLDivElement>()
  createEffect(wrapper, (element) => {
    if (!element) {
      return
    }
    const releaseContent = disclosure.registerContentElement(element)
    const releaseMeasure = disclosure.registerMeasureElement(element)
    return () => {
      releaseMeasure()
      releaseContent()
    }
  })

  const Root = dynamic<ValidComponent>(() => local.as ?? 'div')

  return (
    <UiCollapsible.Panel
      keepMounted
      ref={setWrapper}
      id={context.contentId()}
      aria-labelledby={context.triggerId()}
      aria-hidden={disclosure.ariaHidden()}
      data-slot="collapsible-content-wrapper"
      // oxlint-disable-next-line moraine/data-attributes-in-slot-binding -- the private wrapper is not a recipe slot; it uses COLLAPSIBLE_CONTENT_WRAPPER_CLASS
      {...toDataAttributes<CollapsibleWrapperDataAttributes>({
        transition: disclosure.transition,
        expanded: disclosure.open,
        closed: disclosure.closed,
      })}
      hidden={disclosure.hidden()}
      inert={disclosure.inert()}
      style={{
        animation: disclosure.initialOpen() ? 'none' : undefined,
        height: disclosure.initialOpen() ? 'auto' : undefined,
      }}
      class={COLLAPSIBLE_CONTENT_WRAPPER_CLASS}
    >
      <Show when={shouldRenderContent()}>
        <Root
          data-slot="collapsible-content"
          {...contentSlot}
          {...rest}
          ref={(element: HTMLDivElement) => {
            const ref = untrack(() => local.ref)
            if (typeof ref === 'function') {
              ref(element)
            }
          }}
        />
      </Show>
    </UiCollapsible.Panel>
  )
}
