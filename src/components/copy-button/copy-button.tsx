import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Button as UiButton } from 'brace-ui/button'
import type { ComponentProps } from 'solid-js'
import { Show, createMemo, merge, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { useMessages } from '../../provider/locale/locale-context'
import { createPolymorphicRoot } from '../../shared/create-polymorphic-root'
import { hasContent } from '../../shared/jsx-content'
import {
  POLYMORPHIC_ROOT_CONTENT_OMIT_KEYS,
  VARIANT_SIZE_TONE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { omitUndefinedType } from '../../shared/omit-undefined-type'
import { renderWithProps } from '../../shared/render-with-props'
import type { ValidComponent } from '../../shared/types'
import { callHandler, resolvePropsChildren } from '../../shared/utils'
import { useButtonGroupContext } from '../button-group/button-group-context'
import { Icon } from '../icon'

import { defaultCopyButtonMessages } from './copy-button.messages'
import { copyButtonRecipe } from './copy-button.recipe'
import type { CopyButtonStyleVariants } from './copy-button.style-types'
import type { CopyButtonProps, CopyButtonT } from './copy-button.types'
import { createCopy } from './create-copy'

/** Message used as the default `aria-label` of an icon-only button in each copy status. */
const STATUS_MESSAGE_KEYS = {
  idle: 'copy',
  copied: 'copied',
  error: 'failed',
} as const satisfies Record<CopyButtonT.Status, keyof typeof defaultCopyButtonMessages>

/**
 * Button that copies a string or `ClipboardItem` (`value`) to the clipboard and briefly shows a
 * copied state. It writes through `navigator.clipboard` and falls back to
 * `document.execCommand('copy')` when the API is missing or fails. Pass children for a labeled
 * button; without children it renders a square icon-only button. It renders a `button` by default
 * and accepts `as`.
 *
 * @example
 * ```tsx
 * import { CopyButton } from 'moraine'

 *
 * <CopyButton value="npm i moraine">Copy install command</CopyButton>
 * ```
 */
export function CopyButton<T extends ValidComponent = 'button'>(
  props: CopyButtonProps<T>,
): JSX.Element {
  const group = useButtonGroupContext()

  const local = props as CopyButtonProps<T> & {
    ref?: unknown
    onClick?: JSX.EventHandlerUnion<HTMLElement, MouseEvent>
    'aria-label'?: string
  }
  const rest = omit(
    props as CopyButtonProps<T> & {
      ref?: unknown
      onClick?: JSX.EventHandlerUnion<HTMLElement, MouseEvent>
      'aria-label'?: string
    },
    ...POLYMORPHIC_ROOT_CONTENT_OMIT_KEYS,
    ...VARIANT_SIZE_TONE_OMIT_KEYS,
    'ref',
    'value',
    'resetDelay',
    'disabled',
    'icon',
    'copiedIcon',
    'iconPosition',
    'onCopySuccess',
    'onCopyError',
    'onStatusChange',
    'onClick',
    'aria-label',
    'translations',
  )

  const messages = useMessages('copyButton', defaultCopyButtonMessages, () => local.translations)

  const clipboard = createCopy({
    ownerDocument: () => root.element()?.ownerDocument,
    value: () => (typeof local.value === 'function' ? local.value() : local.value),
    resetDelay: () => local.resetDelay,
    onCopySuccess: (data) => local.onCopySuccess?.(data),
    onCopyError: (err) => local.onCopyError?.(err),
    onStatusChange: (status) => local.onStatusChange?.(status),
  })

  const tag = createMemo<ValidComponent>(() => local.as ?? 'button')
  const root = createPolymorphicRoot({ tag, ref: () => local.ref })

  const child = resolvePropsChildren(local as { children?: JSX.Element })
  const resolvedChildren = createMemo(() => {
    const value = child() as CopyButtonT.Base['children']
    if (typeof value !== 'function') {
      return value
    }
    return renderWithProps(value, {
      get copied() {
        return clipboard.isCopied()
      },
      get error() {
        return clipboard.isError()
      },
      get status() {
        return clipboard.status()
      },
      get copy() {
        return clipboard.copy
      },
      get supported() {
        return clipboard.isSupported()
      },
    })
  })

  const hasIcon = () => local.icon !== false && local.icon !== null
  const hasLabel = () => hasContent(resolvedChildren())
  const size = (): CopyButtonStyleVariants['size'] => {
    const base = (local.size ?? group?.size ?? 'md').replace(/^icon-/, '')
    return (hasIcon() && !hasLabel() ? `icon-${base}` : base) as CopyButtonStyleVariants['size']
  }

  const recipeProps = {
    get variant() {
      return local.variant
    },
    get tone() {
      return local.tone
    },
    get size() {
      return size()
    },
    get class() {
      return local.class
    },
    get style() {
      return local.style
    },
    get classes() {
      return local.classes
    },
    get styles() {
      return local.styles
    },
  }
  const {
    slots: { root: rootSlot, icon: iconSlot, label: labelSlot },
  } = useRecipe(copyButtonRecipe, recipeProps, {
    data: {
      root: {
        copied: () => clipboard.isCopied(),
        disabled: () => local.disabled,
      },
      icon: {
        copied: () => clipboard.isCopied(),
      },
    },
    context: () => ({
      variants: {
        variant: group?.variant !== 'link' ? group?.variant : undefined,
        tone: group?.tone,
      },
    }),
  })

  async function handleClick(event: MouseEvent & { currentTarget: HTMLElement }): Promise<unknown> {
    const { defaultPrevented, result } = callHandler(event, local.onClick)
    if (!defaultPrevented && !local.disabled) {
      await clipboard.copy()
    }
    return result
  }

  const binding = root.bind(
    merge(rest, {
      onClick: handleClick,
    }),
  ) as unknown as ComponentProps<typeof UiButton>

  function Indicator(): JSX.Element {
    const icon = createMemo(() =>
      clipboard.isCopied()
        ? (local.copiedIcon ?? 'icon-check')
        : local.icon === true || local.icon === undefined
          ? 'icon-copy'
          : local.icon,
    )

    return <Icon name={icon()} data-slot="copy-button-icon" {...iconSlot} />
  }

  const isNativeButton = () => tag() === 'button'
  const Root = dynamic(tag)

  return (
    <UiButton
      data-slot="copy-button"
      disabled={Boolean(local.disabled)}
      nativeButton={isNativeButton()}
      render={
        isNativeButton()
          ? undefined
          : (renderProps) => {
              const rootProps = omitUndefinedType(renderProps)
              return <Root {...rootProps} />
            }
      }
      {...rootSlot}
      {...binding}
      aria-invalid={clipboard.isError() ? 'true' : undefined}
      aria-label={
        local['aria-label'] ??
        (hasLabel() ? undefined : messages()[STATUS_MESSAGE_KEYS[clipboard.status()]])
      }
    >
      <Show when={hasIcon() && local.iconPosition !== 'trailing'}>
        <Indicator />
      </Show>

      <Show when={hasLabel()}>
        <span data-slot="copy-button-label" {...labelSlot}>
          {resolvedChildren()}
        </span>
      </Show>

      <Show when={hasIcon() && local.iconPosition === 'trailing'}>
        <Indicator />
      </Show>
    </UiButton>
  )
}
