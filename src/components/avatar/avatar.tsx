import type { JSX } from '@solidjs/web'
import { Avatar as UiAvatar } from 'brace-ui/avatar'
import { Show, createMemo, createSignal, omit, untrack } from 'solid-js'

import { useRecipe } from '../../provider'
import { ROOT_STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { Icon } from '../icon'

import { AVATAR_BADGE_ICON_CLASS, avatarRecipe } from './avatar.recipe'
import type { AvatarProps, AvatarT } from './avatar.types'
function resolveFallbackText(text: string | undefined, alt: string | undefined): string {
  const preferredText = text?.trim()
  if (preferredText) {
    return preferredText
  }

  const initials = (alt ?? '')
    .trim()
    .split(/\s+/u)
    .filter(Boolean)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase()
  const resolvedInitials = Array.from(initials).slice(0, 2).join('')

  return resolvedInitials || '\u00A0'
}

/**
 * Compact identity cue for a person or resource: an image with a fallback while it loads or when
 * it fails. Supply a meaningful `alt` for identity images; the fallback shows `text` (or initials
 * derived from `alt`), or an `icon` instead. Use `AvatarGroup` to stack several people. It renders
 * a `span` and uses the native image load and error events, so the `<img>` is present when
 * rendered on the server.
 *
 * @example
 * ```tsx
 * import { Avatar } from 'moraine'

 *
 * <Avatar
 *   src="/alex.png"
 *   alt="Alex Rivera"
 *   text="AR"
 *   badge="i-lucide:check"
 *   badgePosition="bottom-right"
 * />
 * ```
 */
export function Avatar(props: AvatarProps): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    'src',
    'alt',
    'badge',
    'badgePosition',
    'text',
    'icon',
    'onStatusChange',
    'size',
  )
  const {
    slots: {
      root: rootSlot,
      image: imageSlot,
      fallback: fallbackSlot,
      fallbackIcon: fallbackIconSlot,
      badge: badgeSlot,
    },
  } = useRecipe(avatarRecipe, props, {
    data: {
      root: {
        status: () => status(),
      },
      image: {
        status: () => status(),
      },
      fallback: {
        status: () => status(),
      },
    },
  })

  const source = createMemo(() => props.src?.trim() || undefined)
  const fallbackText = createMemo(() => resolveFallbackText(props.text, props.alt))
  const fallbackAccessibleLabel = createMemo(
    () => props.alt?.trim() || props.text?.trim() || undefined,
  )
  const rootAriaLabel = () => (rest as JSX.AriaAttributes)['aria-label']
  const [status, setStatus] = createSignal<AvatarT.Status>(() => (source() ? 'loading' : 'error'))

  return (
    <UiAvatar.Root
      render={(uiRootProps) => {
        const uiRootRest = omit(uiRootProps, 'children', 'class', 'style')
        return (
          <span
            data-slot="avatar"
            role={rootAriaLabel() !== undefined ? 'img' : undefined}
            {...rootSlot}
            {...uiRootRest}
            {...rest}
          >
            <UiAvatar.Image
              keepMounted
              src={source()}
              alt={props.alt ?? ''}
              onLoadingStatusChange={(uiStatus) => {
                // A blank `src` renders an `<img>` without a source, which brace-ui (keepMounted)
                // reads as `loading` until the element completes; moraine reports `error` at once.
                const nextStatus = untrack(source) ? uiStatus : 'error'
                if (nextStatus !== 'idle') {
                  setStatus(nextStatus)
                  untrack(() => props.onStatusChange)?.(nextStatus)
                }
              }}
              render={(uiImageProps) => {
                const uiImageRest = omit(
                  uiImageProps,
                  'children',
                  'class',
                  'style',
                  'data-loading',
                  'data-error',
                  'data-starting-style',
                  'data-ending-style',
                  'aria-hidden',
                )
                return (
                  <img
                    data-slot="avatar-image"
                    {...imageSlot}
                    {...uiImageRest}
                    aria-hidden={
                      rootAriaLabel() !== undefined || status() !== 'loaded' ? 'true' : undefined
                    }
                  />
                )
              }}
            />

            <UiAvatar.Fallback
              keepMounted
              render={(uiFallbackProps) => {
                const uiFallbackRest = omit(uiFallbackProps, 'children', 'class', 'style', 'hidden')
                return (
                  <span
                    data-slot="avatar-fallback"
                    {...fallbackSlot}
                    {...uiFallbackRest}
                    role={
                      status() !== 'loaded' &&
                      rootAriaLabel() === undefined &&
                      fallbackAccessibleLabel()
                        ? 'img'
                        : undefined
                    }
                    aria-label={
                      status() !== 'loaded' && rootAriaLabel() === undefined
                        ? fallbackAccessibleLabel()
                        : undefined
                    }
                    aria-hidden={
                      rootAriaLabel() !== undefined || status() === 'loaded' ? 'true' : undefined
                    }
                  >
                    <Show when={props.icon} fallback={fallbackText()}>
                      {(fallbackIcon) => (
                        <Icon
                          name={fallbackIcon()}
                          data-slot="avatar-fallback-icon"
                          {...fallbackIconSlot}
                        />
                      )}
                    </Show>
                  </span>
                )
              }}
            />

            <Show when={props.badge}>
              {(badge) => (
                <span data-slot="avatar-badge" {...badgeSlot}>
                  <Icon name={badge()} class={AVATAR_BADGE_ICON_CLASS} />
                </span>
              )}
            </Show>
          </span>
        )
      }}
    />
  )
}
