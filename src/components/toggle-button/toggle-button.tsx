import type { JSX } from '@solidjs/web'
import { Toggle as UiToggle } from '@subf/ui/toggle'
import { createMemo, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import {
  POLYMORPHIC_ROOT_CONTENT_OMIT_KEYS,
  VARIANT_SIZE_TONE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { renderWithProps } from '../../shared/render-with-props'
import type { ValidComponent } from '../../shared/types'
import { callHandler, resolvePropsChildren } from '../../shared/utils'
import { toDataAttributes } from '../../theme/style-contract'
import { Button } from '../button'
import { useButtonGroupContext } from '../button-group/button-group-context'

import { toggleButtonRecipe } from './toggle-button.recipe'
import type { ToggleButtonDataAttributes } from './toggle-button.recipe'
import type { ToggleButtonProps, ToggleButtonT } from './toggle-button.types'
/**
 * Toggle button with independently configurable off and on variants (`variant` and
 * `activeVariant`). Use it for persistent on/off actions such as bold formatting or bookmarking,
 * and `Button` for a one-shot command. It renders a `button` by default (pass `as` for another
 * element) and reports its state through `aria-pressed`. Uncontrolled with `defaultPressed`, or
 * controlled with `pressed` and `onPressedChange`. `ButtonGroup` only lays toggles out; it does
 * not coordinate their selection.
 *
 * @example
 * ```tsx
 * import { createSignal } from 'solid-js'
 * import { ToggleButton } from 'moraine'
 *
 * const [pinned, setPinned] = createSignal(false)
 *
 * <ToggleButton
 *   pressed={pinned()}
 *   onPressedChange={setPinned}
 *   variant="outline"
 *   activeVariant="solid"
 *   leading="i-lucide:pin"
 * >
 *   Pin conversation
 * </ToggleButton>
 * ```
 */
export function ToggleButton<T extends ValidComponent = 'button'>(
  props: ToggleButtonProps<T>,
): JSX.Element {
  const group = useButtonGroupContext()
  const local = props as ToggleButtonProps<T> & {
    ref?: unknown
    onClick?: JSX.EventHandlerUnion<HTMLElement, MouseEvent>
  }
  const rest = omit(
    props as ToggleButtonProps<T> & {
      ref?: unknown
      onClick?: JSX.EventHandlerUnion<HTMLElement, MouseEvent>
    },
    ...POLYMORPHIC_ROOT_CONTENT_OMIT_KEYS,
    ...VARIANT_SIZE_TONE_OMIT_KEYS,
    'pressed',
    'defaultPressed',
    'onPressedChange',
    'activeVariant',
    'activeTone',
    'onClick',
  )
  const { variants, overrides } = useRecipe(toggleButtonRecipe, local, {
    context: () =>
      group
        ? {
            variants: {
              get size() {
                return group.size
              },
              get variant() {
                return group.variant
              },
              get tone() {
                return group.tone
              },
              get activeTone() {
                return group.tone
              },
            },
          }
        : undefined,
  })
  const child = resolvePropsChildren(local as { children?: JSX.Element })
  let lastClickResult: unknown

  return (
    <UiToggle
      pressed={local.pressed}
      defaultPressed={local.defaultPressed}
      disabled={Boolean(local.disabled || local.loading)}
      onPressedChange={(nextPressed) => local.onPressedChange?.(nextPressed)}
      nativeButton={(local.as ?? 'button') === 'button'}
      onClick={(event) => {
        const { defaultPrevented, result } = callHandler(event, local.onClick)
        lastClickResult = result
        if (defaultPrevented) {
          event.preventBaseUIHandler()
        }
      }}
      render={(toggleProps, state) => {
        const buttonChildren = createMemo(() => {
          const value = child() as ToggleButtonT.Base['children']
          if (typeof value !== 'function') {
            return value
          }
          return (buttonState: { loading: boolean }) =>
            renderWithProps(value, {
              get pressed() {
                return state.pressed
              },
              get loading() {
                return buttonState.loading
              },
            })
        })

        return (
          <Button
            data-slot="toggle-button"
            // oxlint-disable-next-line moraine/data-attributes-in-slot-binding -- Button renders the host; presentation is forwarded through overrides, so there is no slot binding to carry data.
            {...toDataAttributes<ToggleButtonDataAttributes['root']>({
              pressed: () => state.pressed,
            })}
            {...(rest as Record<string, unknown>)}
            as={local.as as ValidComponent}
            aria-pressed={toggleProps['aria-pressed']}
            variant={state.pressed ? variants.activeVariant : variants.variant}
            tone={state.pressed ? variants.activeTone : variants.tone}
            size={variants.size}
            pressEffect="none"
            {...overrides({
              root: 'root',
              leading: 'leading',
              label: 'label',
              trailing: 'trailing',
            })}
            onClick={(event: MouseEvent & { currentTarget: HTMLElement }) => {
              lastClickResult = undefined
              callHandler(
                event,
                toggleProps.onClick as JSX.EventHandlerUnion<HTMLElement, MouseEvent>,
              )
              return lastClickResult
            }}
            children={buttonChildren()}
          />
        )
      }}
    />
  )
}
