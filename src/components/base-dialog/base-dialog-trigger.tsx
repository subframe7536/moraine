import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Dialog as UiDialog } from '@subf/ui/dialog'
import { merge, onSettled, omit } from 'solid-js'

import { createPolymorphicRoot } from '../../shared/create-polymorphic-root'
import type { ValidComponent } from '../../shared/types'
import { useButtonInteraction } from '../../shared/use-button-interaction'
import { toDataAttributes } from '../../theme/style-contract'
import { validateOverlayTrigger } from '../shared/overlay/trigger'
import type { OverlayTriggerDataAttributes } from '../shared/overlay/trigger.recipe'

import { useBaseDialogContext } from './base-dialog-context'
import type { BaseDialogT } from './base-dialog.types'

function invokeRef(ref: unknown, el: HTMLElement | undefined): void {
  if (!el) {
    return
  }
  if (Array.isArray(ref)) {
    for (const item of ref) {
      invokeRef(item, el)
    }
  } else if (typeof ref === 'function') {
    ;(ref as (node: HTMLElement) => void)(el)
  }
}

/**
 * Element that opens the surrounding `BaseDialog`; when `modal` is `false` it toggles the open state
 * instead. Renders a `button`; pass `as` to render another component such as `Button`.
 *
 * @example
 * ```tsx
 * import { Button, BaseDialog } from 'moraine'
 *
 * <BaseDialog>
 *   <BaseDialog.Trigger as={Button}>Open</BaseDialog.Trigger>
 *   <BaseDialog.Portal>
 *     <BaseDialog.Content aria-label="Details">Modal content</BaseDialog.Content>
 *   </BaseDialog.Portal>
 * </BaseDialog>
 * ```
 */
export function BaseDialogTrigger<T extends ValidComponent = 'button'>(
  props: BaseDialogT.TriggerProps<T>,
): JSX.Element {
  const local = props as BaseDialogT.TriggerProps
  const rest = omit(props as BaseDialogT.TriggerProps, 'as', 'disabled', 'ref')
  const context = useBaseDialogContext()
  const tag = () => local.as ?? 'button'
  let uiRefTarget: unknown
  const root = createPolymorphicRoot({
    tag,
    bridgeClick: true,
    ref: () => (el: HTMLElement) => {
      invokeRef(uiRefTarget, el)
      invokeRef(local.ref, el)
    },
    registration: { element: context.triggerElement, setElement: context.setTriggerElement },
  })
  const disabled = () => Boolean(local.disabled)
  const interactionProps = useButtonInteraction(
    {
      disabled,
      disabledForComponent: true,
      element: root.element,
      onPress: () => {
        if (!context.isModal()) {
          context.updateOpen(!context.open())
        } else {
          context.updateOpen(true)
        }
      },
      tag,
    },
    rest,
  )
  const binding = root.bind(interactionProps)

  onSettled(() => {
    let active = true
    queueMicrotask(() => {
      if (active) {
        validateOverlayTrigger(root.element(), 'BaseDialog')
      }
    })
    return () => {
      active = false
    }
  })

  const Root = dynamic<ValidComponent>(tag)

  return (
    <UiDialog.Trigger
      nativeButton={tag() === 'button'}
      disabled={disabled()}
      render={(uiProps) => {
        uiRefTarget = uiProps.ref
        const uiRest = omit(
          uiProps,
          'children',
          'ref',
          'id',
          'type',
          'role',
          'tabindex',
          'disabled',
          'aria-disabled',
          'aria-haspopup',
          'aria-controls',
          'aria-expanded',
          'data-popup-open',
          'data-disabled',
          'onClick',
          'onKeyDown',
          'onKeyUp',
        )
        const mergedProps = merge(uiRest, binding)
        return (
          <Root
            data-slot="base-dialog-trigger"
            aria-haspopup="dialog"
            aria-controls={
              context.contentElement()
                ? context.contentElement()?.id || context.contentId()
                : undefined
            }
            aria-expanded={context.open() ? 'true' : 'false'}
            // oxlint-disable-next-line moraine/data-attributes-in-slot-binding -- The trigger has no recipe slot to carry its data.
            {...toDataAttributes<OverlayTriggerDataAttributes>({
              expanded: context.open,
              closed: () => !context.open(),
              disabled,
            })}
            {...mergedProps}
          />
        )
      }}
    />
  )
}
