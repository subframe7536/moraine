import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Button as UiButton } from '@subf/ui/button'
import { Show, createEffect, createMemo, createSignal, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { createPolymorphicRoot } from '../../shared/create-polymorphic-root'
import { hasContent } from '../../shared/jsx-content'
import {
  POLYMORPHIC_ROOT_CONTENT_OMIT_KEYS,
  VARIANT_SIZE_TONE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { renderWithProps } from '../../shared/render-with-props'
import type { ValidComponent } from '../../shared/types'
import { useAutoLoadingClick } from '../../shared/use-auto-loading'
import { useButtonInteraction } from '../../shared/use-button-interaction'
import { resolvePropsChildren } from '../../shared/utils'
import { useButtonGroupContext } from '../button-group/button-group-context'
import { Icon } from '../icon'

import { BUTTON_LOADING_ICON_CLASS, buttonRecipe } from './button.recipe'
import type { ButtonProps } from './button.types'
/**
 * Button for commands and explicit navigation, with optional leading and trailing icons and a
 * loading state. It renders a native `button`; pass `as="a"` with `href` for a destination, and
 * use `ToggleButton` when the control stays pressed. Icon-only buttons need an `aria-label`.
 * Inside a `ButtonGroup` it inherits the group's `size`, `variant`, and `tone`. Set `loading`
 * from state, or `autoLoading` to show loading while an async `onClick` is pending.
 *
 * @example
 * ```tsx
 * import { Button } from 'moraine'

 *
 * <Button
 *   leading="i-lucide:save"
 *   autoLoading
 *   onClick={() => new Promise((resolve) => setTimeout(resolve, 1000))}
 * >
 *   Save
 * </Button>
 * ```
 */
export function Button<T extends ValidComponent = 'button'>(props: ButtonProps<T>): JSX.Element {
  const group = useButtonGroupContext()
  const local = props as ButtonProps<T> & { ref?: unknown }
  const rest = omit(
    props as ButtonProps<T> & { ref?: unknown },
    ...POLYMORPHIC_ROOT_CONTENT_OMIT_KEYS,
    ...VARIANT_SIZE_TONE_OMIT_KEYS,
    'pressEffect',
    'ref',
    'disabled',
    'loading',
    'autoLoading',
    'loadingIcon',
    'leading',
    'trailing',
  )

  const { isLoading, onClick } = useAutoLoadingClick<HTMLElement>({
    loading: () => local.loading,
    autoLoading: () => local.autoLoading,
    get onClick() {
      return rest.onClick as JSX.EventHandlerUnion<HTMLElement, MouseEvent> | undefined
    },
  })

  const tag = createMemo<ValidComponent>(() => local.as ?? 'button')
  const root = createPolymorphicRoot({ tag, ref: () => local.ref })

  // Effects run after the root's attributes are applied, so `pressEffect` reads the caller's
  // attributes even though the class binding is spread before them.
  const [effectElement, setEffectElement] = createSignal<HTMLElement | undefined>(undefined)
  createEffect(
    () => (typeof local.pressEffect === 'function' ? root.element() : undefined),
    (element) => {
      setEffectElement(element)
    },
  )

  function customPressEffectClass() {
    const effect = local.pressEffect
    if (typeof effect !== 'function') {
      return
    }
    const el = effectElement()
    return el ? effect(el) : undefined
  }

  const isDisabledOrLoading = () => isLoading() || Boolean(local.disabled)
  const leading = createMemo(() => local.leading)
  const trailing = createMemo(() => local.trailing)

  const isLeadingLoading = createMemo(() => isLoading() && (leading() || !trailing()))
  const isTrailingLoading = createMemo(() => isLoading() && (!leading() || !trailing()))

  const {
    slots: { root: rootSlot, leading: leadingSlot, label: labelSlot, trailing: trailingSlot },
  } = useRecipe(buttonRecipe, local, {
    data: {
      root: {
        loading: isLoading,
        disabled: () => local.disabled,
      },
    },
    context: () => ({ variants: group ?? undefined }),
    own: {
      root: () => ({ class: customPressEffectClass() }),
      leading: () => ({ class: isLeadingLoading() ? BUTTON_LOADING_ICON_CLASS : undefined }),
      trailing: () => ({ class: isTrailingLoading() ? BUTTON_LOADING_ICON_CLASS : undefined }),
    },
  })

  const resolvedLeading = createMemo(() => {
    if (!isLoading()) {
      return leading()
    }

    if (leading() || !trailing()) {
      return local.loadingIcon ?? 'icon-loading'
    }

    return undefined
  })

  const resolvedTrailing = createMemo(() => {
    if (!isLoading()) {
      return trailing()
    }

    if (!leading() && trailing()) {
      return local.loadingIcon ?? 'icon-loading'
    }

    return trailing()
  })

  const interactionProps = useButtonInteraction(
    {
      disabled: isDisabledOrLoading,
      disabledForComponent: true,
      element: root.element,
      focusableWhenDisabled: () => isLoading() && !local.disabled,
      onClickOverride: onClick,
      tag,
    },
    rest,
  )

  const binding = root.bind(interactionProps)
  const child = resolvePropsChildren(local as { children?: JSX.Element })
  const resolvedChildren = createMemo(() =>
    renderWithProps(child(), {
      get loading() {
        return isLoading()
      },
    }),
  )
  const hasChildren = () => hasContent(resolvedChildren())

  const isNativeButton = () => tag() === 'button'
  const Root = dynamic(tag)

  return (
    <UiButton
      data-slot="button"
      aria-busy={isLoading() ? 'true' : undefined}
      disabled={isDisabledOrLoading()}
      focusableWhenDisabled={isLoading() && !local.disabled}
      nativeButton={isNativeButton()}
      render={
        isNativeButton()
          ? undefined
          : (renderProps) => {
              const cleanRenderProps = omit(renderProps, 'type')
              const bindingType = (binding as { type?: string }).type
              return (
                <Root
                  {...cleanRenderProps}
                  {...binding}
                  role={(binding as { role?: string }).role}
                  {...(bindingType !== undefined ? { type: bindingType } : undefined)}
                  tabindex={(binding as { tabindex?: number | string }).tabindex}
                  disabled={(binding as { disabled?: boolean }).disabled}
                  aria-disabled={
                    (binding as { 'aria-disabled'?: 'true' | undefined })['aria-disabled']
                  }
                />
              )
            }
      }
      {...rootSlot}
      {...(isNativeButton() ? (binding as Record<string, unknown>) : undefined)}
    >
      <Show when={resolvedLeading()}>
        {(leading) => (
          <Icon
            name={leading()}
            data-slot="button-leading"
            aria-hidden={isLeadingLoading() ? 'true' : undefined}
            {...leadingSlot}
          />
        )}
      </Show>

      <Show when={hasChildren()}>
        <span data-slot="button-label" {...labelSlot}>
          {resolvedChildren()}
        </span>
      </Show>

      <Show when={resolvedTrailing()}>
        {(trailing) => (
          <Icon
            name={trailing()}
            data-slot="button-trailing"
            aria-hidden={isTrailingLoading() ? 'true' : undefined}
            {...trailingSlot}
          />
        )}
      </Show>
    </UiButton>
  )
}
