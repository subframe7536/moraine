import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Button as UiButton } from 'brace-ui/button'
import type { ComponentProps } from 'solid-js'
import { merge, omit } from 'solid-js'

import { useMessages } from '../../provider/locale/locale-context'
import { createPolymorphicRoot } from '../../shared/create-polymorphic-root'
import { omitUndefinedType } from '../../shared/omit-undefined-type'
import type { ValidComponent } from '../../shared/types'
import { callHandler } from '../../shared/utils'
import { toDataAttributes } from '../../theme/style-contract'

import { useSidebarContext } from './sidebar-context'
import { defaultSidebarMessages } from './sidebar.messages'
import type { SidebarDataAttributes } from './sidebar.recipe'
import type { SidebarT } from './sidebar.types'
/**
 * Button that toggles the surrounding `Sidebar` between expanded and collapsed, or opens and closes
 * the mobile drawer. It can be placed anywhere inside `Sidebar`, and reports through the root
 * `onOpenChange`. Renders a `button`; pass `as` to render another component such as `Button`. An
 * icon-only trigger without children, `aria-label`, or `aria-labelledby` is named from the
 * `toggle` message (`translations.toggle` or `messages.sidebar.toggle`).
 *
 * @example
 * ```tsx
 * import { Button, Sidebar } from 'moraine'
 *
 * <Sidebar>
 *   <Sidebar.Panel>
 *     <Sidebar.Content>Navigation</Sidebar.Content>
 *   </Sidebar.Panel>
 *   <Sidebar.Inset>
 *     <Sidebar.Trigger as={Button} variant="ghost" aria-label="Toggle sidebar">
 *       Menu
 *     </Sidebar.Trigger>
 *   </Sidebar.Inset>
 * </Sidebar>
 * ```
 */
export function SidebarTrigger<T extends ValidComponent = 'button'>(
  props: SidebarT.TriggerProps<T>,
): JSX.Element {
  const rest = omit(props, 'as', 'disabled', 'ref')
  const context = useSidebarContext()
  const tag = () => props.as ?? 'button'
  const root = createPolymorphicRoot({ tag, ref: () => props.ref })
  const disabled = () => Boolean(props.disabled)
  const messages = useMessages('sidebar', defaultSidebarMessages, () => context.translations?.())
  const named = () =>
    'children' in props ||
    (rest as { 'aria-label'?: string })['aria-label'] ||
    (rest as { 'aria-labelledby'?: string })['aria-labelledby']
  const defaultAriaControls = () =>
    context.mobile() && !context.open() ? undefined : context.panelId()

  const binding = root.bind(
    merge(rest, {
      onClick: (event: MouseEvent) => {
        const result = callHandler(
          event,
          (rest as { onClick?: JSX.EventHandlerUnion<HTMLElement, MouseEvent> }).onClick,
        )
        if (!result.defaultPrevented) {
          context.toggle()
        }
      },
    }),
  ) as unknown as ComponentProps<typeof UiButton>
  // The trigger has no recipe slot, so its state stays a separate bag.
  // oxlint-disable-next-line moraine/data-attributes-in-slot-binding -- no recipe slot binding on this host
  const triggerData = toDataAttributes<SidebarDataAttributes['trigger']>({
    open: context.open,
    closed: () => !context.open(),
    disabled,
  })

  const Root = dynamic<ValidComponent>(tag)

  return (
    <UiButton
      data-slot="sidebar-trigger"
      disabled={disabled()}
      nativeButton={tag() === 'button'}
      render={
        tag() === 'button'
          ? undefined
          : (renderProps) => {
              const rootProps = omitUndefinedType(renderProps)
              return <Root {...rootProps} />
            }
      }
      aria-expanded={context.open() ? 'true' : 'false'}
      aria-controls={defaultAriaControls()}
      {...triggerData}
      {...binding}
      aria-label={named() ? (rest as { 'aria-label'?: string })['aria-label'] : messages().toggle}
    />
  )
}
