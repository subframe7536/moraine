import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Button as UiButton } from 'brace-ui/button'
import type { ComponentProps } from 'solid-js'
import { Show, omit } from 'solid-js'

import { useMessages } from '../../provider/locale/locale-context'
import { POLYMORPHIC_OMIT_KEYS } from '../../shared/omit-keys'
import { omitUndefinedType } from '../../shared/omit-undefined-type'
import type { ValidComponent } from '../../shared/types'
import { callHandler } from '../../shared/utils'

import { useSidebarContext, useSidebarStyles } from './sidebar-context'
import { defaultSidebarMessages } from './sidebar.messages'
import type { SidebarT } from './sidebar.types'

/**
 * Interactive rail between `Sidebar.Panel` and `Sidebar.Inset` that toggles the desktop sidebar
 * on click or keyboard activation; it renders nothing on mobile. Its default name is the `toggle`
 * message, which an unlabeled `Sidebar.Trigger` shares, so give one of them an `aria-label` when both
 * are visible.
 *
 * @example
 * ```tsx
 * import { Sidebar } from 'moraine'
 *
 * <Sidebar>
 *   <Sidebar.Panel>
 *     <Sidebar.Content>Navigation</Sidebar.Content>
 *   </Sidebar.Panel>
 *   <Sidebar.Rail />
 *   <Sidebar.Inset>Content</Sidebar.Inset>
 * </Sidebar>
 * ```
 */
export function SidebarRail<T extends ValidComponent = 'button'>(
  props: SidebarT.RailProps<T>,
): JSX.Element {
  const context = useSidebarContext()
  const local = props as SidebarT.RailProps<T> & {
    'aria-label'?: string
    onClick?: JSX.EventHandlerUnion<HTMLElement, MouseEvent>
  }
  const rest = omit(
    local,
    ...POLYMORPHIC_OMIT_KEYS,
    'disabled',
    'aria-label',
    'ref',
    'onClick',
  ) as unknown as ComponentProps<typeof UiButton>
  const messages = useMessages('sidebar', defaultSidebarMessages, () => context.translations?.())

  const disabled = () => local.disabled === true
  const tag = () => local.as ?? 'button'

  const { slotWith } = useSidebarStyles('rail', local)
  const railSlot = slotWith('rail', {
    data: {
      closed: () => !context.open(),
    },
  })

  const Root = dynamic<ValidComponent>(tag)

  // brace-ui's Button owns activation (click, Enter, Space), `role`, `tabindex` and the disabled
  // state; the rail only toggles the sidebar.
  return (
    <Show when={!context.mobile()}>
      <UiButton
        data-slot="sidebar-rail"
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
        {...railSlot}
        {...rest}
        aria-controls={context.panelId()}
        aria-expanded={context.open() ? 'true' : 'false'}
        aria-label={local['aria-label'] ?? messages().toggle}
        ref={local.ref as never}
        onClick={(event: MouseEvent) => {
          if (!callHandler(event, local.onClick).defaultPrevented) {
            context.toggle()
          }
        }}
      />
    </Show>
  )
}
