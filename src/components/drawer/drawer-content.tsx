import type { JSX } from '@solidjs/web'
import { dynamic, isServer } from '@solidjs/web'
import { Drawer as UiDrawer } from 'brace-ui/drawer'
import { Show, createMemo, createSignal, merge, omit, onCleanup } from 'solid-js'

import { useRecipe } from '../../provider'
import { useLocale, useMessages } from '../../provider/locale/locale-context'
import { hasContent } from '../../shared/jsx-content'
import { POLYMORPHIC_CONTENT_OMIT_KEYS } from '../../shared/omit-keys'
import { renderWithProps } from '../../shared/render-with-props'
import type { ValidComponent } from '../../shared/types'
import { invokeRef, mergeDefinedProps, resolvePropsChildren } from '../../shared/utils'
import { Icon } from '../icon'
import { createKeyboardInset } from '../shared/overlay/keyboard-inset'
import type { ResolvedOverlayInitialFocus } from '../shared/overlay/owner-mount'
import { createShorthandContent } from '../shared/overlay/shorthand-content'

import { createDrawerContentRegistration, DrawerProvider, useDrawerContext } from './drawer-context'
import { DrawerDescription } from './drawer-description'
import { DrawerShorthandHeader } from './drawer-header'
import { DrawerTitle } from './drawer-title'
import { defaultDrawerMessages } from './drawer.messages'
import { DRAWER_MOTION, drawerRecipe } from './drawer.recipe'
import type { DrawerT } from './drawer.types'

function resolveFocusTarget(target: ResolvedOverlayInitialFocus) {
  if (typeof target === 'boolean') {
    return target
  }
  if (typeof target === 'function') {
    return () => target() ?? null
  }
  return target ?? undefined
}

/**
 * Portaled surface of the surrounding `Drawer`, rendered with `role="dialog"` together with its
 * overlay and, for `top` and `bottom` sides, a grab handle. Pass `title` and `description` for the
 * default header, or compose `Drawer.Header`, `Drawer.Body`, and `Drawer.Footer` yourself; children
 * may also be a function receiving `close`. It handles the swipe gesture and renders a `div` by
 * default; pass `as` to change the element.
 *
 * @example
 * ```tsx
 * import { Button, Drawer } from 'moraine'
 *
 * <Drawer>
 *   <Drawer.Trigger as={Button}>Open</Drawer.Trigger>
 *   <Drawer.Content title="Settings" description="Update your account.">
 *     <Drawer.Body>Preferences</Drawer.Body>
 *   </Drawer.Content>
 * </Drawer>
 * ```
 */
export function DrawerContent<T extends ValidComponent = 'div'>(
  props: DrawerT.ContentProps<T>,
): JSX.Element {
  const local = props as DrawerT.ContentProps<T> & {
    ref?: unknown
    dir?: 'ltr' | 'rtl' | 'auto'
    id?: string
  }
  const rest = omit(
    props as DrawerT.ContentProps<T> & { ref?: unknown; dir?: 'ltr' | 'rtl' | 'auto'; id?: string },
    ...POLYMORPHIC_CONTENT_OMIT_KEYS,
    'ref',
    'title',
    'description',
    'dir',
    'id',
  )
  const drawer = useDrawerContext()
  const messages = useMessages('drawer', defaultDrawerMessages, () => drawer.translations)
  const direction = useLocale().dir
  const merged = mergeDefinedProps(
    { overlay: true, closable: true, closeIcon: 'icon-close' as const, handle: true },
    drawer,
  )
  const isOverlay = () => merged.overlay !== false
  const hasTransition = () => drawer.transition !== false
  const [contentElement, setContentElement] = createSignal<HTMLElement>()
  const keyboardInset = createKeyboardInset(drawer.open, contentElement)
  onCleanup(() => {
    if (isServer) {
      return
    }
    setContentElement(undefined)
    drawer.setContentElement?.(undefined)
  })

  const {
    slots: {
      content: contentSlot,
      contentClose: contentCloseSlot,
      overlay: overlaySlot,
      handle: handleSlot,
    },
    variants,
  } = useRecipe(drawerRecipe, local, {
    slot: 'content',
    data: {
      content: {
        handle: () => hasHandle(),
        transition: hasTransition,
      },
      overlay: {
        transition: hasTransition,
      },
    },
    context: () => ({ variants: { side: drawer.side }, ...drawer.slotOverrides }),
    own: {
      content: () => ({
        style: {
          '--drawer-keyboard-inset': `${keyboardInset()}px`,
        },
      }),
      overlay: () => ({
        style: {
          ...DRAWER_MOTION,
          opacity: 'calc(1 - var(--drawer-swipe-progress, 0))',
        },
      }),
    },
  })

  drawer.setContentSide?.(() => variants.side)
  onCleanup(() => drawer.setContentSide?.(undefined))
  const vertical = (): boolean => variants.side === 'bottom' || variants.side === 'top'
  const hasHandle = () => merged.handle !== false && vertical()
  const registration = createDrawerContentRegistration()

  const ariaLabel = () => (rest as { 'aria-label'?: string })['aria-label']
  const ariaLabelledBy = () =>
    ariaLabel() === undefined ? registration.titleIds().join(' ') || undefined : undefined
  const ariaDescribedBy = () => registration.descriptionIds().join(' ') || undefined

  function RenderDrawerPopup(): JSX.Element {
    // The portal unmounts the popup after exit motion; drop the element so the root releases
    // the scroll lock it holds while content is present.
    onCleanup(() => {
      if (!isServer) {
        setContentElement(undefined)
        drawer.setContentElement?.(undefined)
      }
    })
    const contentShorthand = createShorthandContent(local)
    // Resolve nested drawers under the Brace popup, so they register in the correct layer order.
    function ContentChildren(): JSX.Element {
      const child = resolvePropsChildren(local as { children?: JSX.Element })
      const explicitChildren = createMemo(() =>
        renderWithProps(child(), {
          close: () => drawer.close(),
        }),
      )
      return <>{explicitChildren()}</>
    }
    const tag = (): ValidComponent => local.as ?? 'div'
    const Root = dynamic(tag)

    return (
      <UiDrawer.Popup
        data-slot="drawer-content"
        dir={local.dir ?? direction()}
        id={local.id ?? (drawer.id ? `${drawer.id}-content` : undefined)}
        initialFocus={resolveFocusTarget(drawer.initialFocus)}
        finalFocus={resolveFocusTarget(drawer.finalFocus)}
        aria-labelledby={ariaLabelledBy()}
        aria-describedby={ariaDescribedBy()}
        {...contentSlot}
        {...(rest as Record<string, unknown>)}
        ref={(el: HTMLElement) => {
          setContentElement(el)
          drawer.setContentElement?.(el)
          invokeRef(local.ref, el)
        }}
        render={local.as ? (uiProps) => <Root {...uiProps} /> : undefined}
      >
        <Show when={hasHandle()}>
          <div data-slot="drawer-handle" aria-hidden="true" {...handleSlot} />
        </Show>
        <Show when={!registration.hasExplicitHeader() && contentShorthand.hasContent()}>
          <DrawerShorthandHeader>
            <Show when={hasContent(contentShorthand.title())}>
              <DrawerTitle>{contentShorthand.title()}</DrawerTitle>
            </Show>
            <Show when={hasContent(contentShorthand.description())}>
              <DrawerDescription>{contentShorthand.description()}</DrawerDescription>
            </Show>
          </DrawerShorthandHeader>
        </Show>
        <Show when={merged.closable}>
          <UiDrawer.Close
            data-slot="drawer-content-close"
            aria-label={messages().close}
            {...contentCloseSlot}
          >
            <Icon name={merged.closeIcon} />
          </UiDrawer.Close>
        </Show>
        <ContentChildren />
      </UiDrawer.Popup>
    )
  }

  const drawerWithContent = merge(drawer, {
    content: {
      ...registration,
      get variants() {
        return variants
      },
    },
  })

  return (
    <DrawerProvider value={drawerWithContent}>
      <Show when={isServer || (drawer.isSettled?.() ?? true)}>
        <UiDrawer.Portal container={drawer.mount as HTMLElement | null | undefined}>
          <Show when={isOverlay()}>
            <UiDrawer.Backdrop data-slot="drawer-overlay" forceRender {...overlaySlot} />
          </Show>
          <UiDrawer.Viewport class="contents">
            <RenderDrawerPopup />
          </UiDrawer.Viewport>
        </UiDrawer.Portal>
      </Show>
    </DrawerProvider>
  )
}
