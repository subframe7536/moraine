import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Popover as UIPopover } from 'brace-ui/popover'
import type { Accessor } from 'solid-js'
import { omit } from 'solid-js'

import { createPolymorphicRoot } from '../../shared/create-polymorphic-root'
import { omitUndefinedType } from '../../shared/omit-undefined-type'
import type { ValidComponent } from '../../shared/types'

import type { PopoverT } from './popover.types'

/**
 * Element that closes the surrounding `Popover` when pressed. Compose it inside
 * `Popover.Content`. Renders a `button`; pass `as` to render another component such as `Button`.
 *
 * @example
 * ```tsx
 * import { Button, Popover } from 'moraine'
 *
 * <Popover>
 *   <Popover.Trigger as={Button}>Details</Popover.Trigger>
 *   <Popover.Content>
 *     More information
 *     <Popover.Close as={Button}>Close</Popover.Close>
 *   </Popover.Content>
 * </Popover>
 * ```
 */
export function PopoverClose<T extends ValidComponent = 'button'>(
  props: PopoverT.CloseProps<T>,
): JSX.Element {
  const refKey = 'ref' as keyof PopoverT.CloseProps<T>
  const rest = omit(props, 'as', 'disabled', refKey)
  const tag: Accessor<ValidComponent> = () => props.as ?? 'button'
  const root = createPolymorphicRoot({
    tag,
    ref: () => (props as { ref?: (el: HTMLElement) => void }).ref,
  })
  const binding = root.bind(rest)
  const Root = dynamic(tag)

  return (
    <UIPopover.Close
      {...binding}
      disabled={Boolean(props.disabled)}
      nativeButton={tag() === 'button'}
      render={(uiProps) => {
        const rootProps = omitUndefinedType(uiProps)
        return <Root data-slot="popover-close" {...rootProps} />
      }}
    />
  )
}
