import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { omit } from 'solid-js'

import { POLYMORPHIC_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'

import { useSidebarStyles } from './sidebar-context'
import type { SidebarT } from './sidebar.types'
/**
 * Section heading placed first inside a `Sidebar.Group`. Renders a `div` by default; pass
 * `as="h2"` or another tag when the page needs a real heading.
 *
 * @example
 * ```tsx
 * import { Sidebar } from 'moraine'
 *
 * <Sidebar>
 *   <Sidebar.Panel>
 *     <Sidebar.Group>
 *       <Sidebar.GroupLabel as="h2">Navigation</Sidebar.GroupLabel>
 *     </Sidebar.Group>
 *   </Sidebar.Panel>
 * </Sidebar>
 * ```
 */
export function SidebarGroupLabel<T extends ValidComponent = 'div'>(
  props: SidebarT.GroupLabelProps<T>,
): JSX.Element {
  const rest = omit(props, ...POLYMORPHIC_OMIT_KEYS)
  const {
    slots: { groupLabel: groupLabelSlot },
  } = useSidebarStyles('groupLabel', props)
  const Root = dynamic<ValidComponent>(() => props.as ?? 'div')

  return (
    <Root
      data-slot="sidebar-group-label"
      {...groupLabelSlot}
      {...(rest as Record<string, unknown>)}
    />
  )
}
