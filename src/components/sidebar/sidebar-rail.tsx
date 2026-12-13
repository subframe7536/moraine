import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Show, omit } from 'solid-js'

import { useMessages } from '../../provider/locale/locale-context'
import { createKeyDownHandler } from '../../shared/keyboard'
import { POLYMORPHIC_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import { callHandler } from '../../shared/utils'

import { useSidebarContext, useSidebarStyles } from './sidebar-context'
import { defaultSidebarMessages } from './sidebar.messages'
import type { SidebarT } from './sidebar.types'

function callRailEvent<E extends Event>(
  event: E,
  handler: unknown,
  internal: (event: E) => void,
): void {
  const result = callHandler(event, handler)
  if (!result.defaultPrevented) {
    internal(event)
  }
}

/**
 * Interactive rail between `Sidebar.Panel` and `Sidebar.Inset` that toggles the desktop sidebar
 * on click or keyboard activation; it renders nothing on mobile.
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
    onKeyDown?: JSX.EventHandlerUnion<HTMLElement, KeyboardEvent>
  }
  const rest = omit(
    props as SidebarT.RailProps<T> & {
      'aria-label'?: string
      onClick?: JSX.EventHandlerUnion<HTMLElement, MouseEvent>
      onKeyDown?: JSX.EventHandlerUnion<HTMLElement, KeyboardEvent>
    },
    ...POLYMORPHIC_OMIT_KEYS,
    'disabled',
    'aria-label',
    'ref',
    'onClick',
    'onKeyDown',
  )
  const messages = useMessages('sidebar', defaultSidebarMessages, () => context.translations?.())

  const disabled = () => local.disabled === true
  const isButton = () => (local.as ?? 'button') === 'button'

  const dispatchKeyDown = createKeyDownHandler({
    keys: {
      Enter: () => {
        if (!disabled()) {
          context.toggle()
        }
      },
      ' ': () => {
        if (!disabled() && !isButton()) {
          context.toggle()
        }
      },
    },
  })

  const { slotWith } = useSidebarStyles('rail', local)
  const railSlot = slotWith('rail', {
    data: {
      closed: () => !context.open(),
    },
  })

  function onClick(): void {
    if (disabled()) {
      return
    }
    context.toggle()
  }

  const Root = dynamic<ValidComponent>(() => local.as ?? 'button')

  return (
    <Show when={!context.mobile()}>
      <Root
        type={isButton() ? 'button' : undefined}
        role={isButton() ? undefined : 'button'}
        data-slot="sidebar-rail"
        {...railSlot}
        {...rest}
        aria-controls={context.panelId()}
        aria-expanded={context.open() ? 'true' : 'false'}
        aria-label={local['aria-label'] ?? messages().resize}
        disabled={isButton() ? disabled() : undefined}
        aria-disabled={disabled() ? 'true' : undefined}
        tabindex={disabled() ? -1 : 0}
        ref={local.ref}
        onClick={(event: MouseEvent) => callRailEvent(event, local.onClick, onClick)}
        onKeyDown={(event: KeyboardEvent) =>
          callRailEvent(event, local.onKeyDown, (e) => {
            if (!disabled()) {
              dispatchKeyDown(e)
            }
          })
        }
      />
    </Show>
  )
}
