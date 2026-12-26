import type { JSX } from '@solidjs/web'
import { dynamic, isServer } from '@solidjs/web'
import { Dialog as UiDialog } from 'brace-ui/dialog'
import { Show, createMemo, merge, omit, onCleanup } from 'solid-js'

import { useRecipe } from '../../provider'
import { useLocale, useMessages } from '../../provider/locale/locale-context'
import { hasContent } from '../../shared/jsx-content'
import { POLYMORPHIC_CONTENT_OMIT_KEYS } from '../../shared/omit-keys'
import { renderWithProps } from '../../shared/render-with-props'
import type { ValidComponent } from '../../shared/types'
import { callHandler, invokeRef, mergeDefinedProps, resolvePropsChildren } from '../../shared/utils'
import { Icon } from '../icon'
import { DialogShellClose, useDialogShellContext } from '../shared/overlay/dialog-shell'
import { DIALOG_VIEWPORT_CLASS } from '../shared/overlay/dialog-shell.recipe'
import { createShorthandContent } from '../shared/overlay/shorthand-content'

import { DialogProvider, createDialogContentRegistration, useDialogContext } from './dialog-context'
import { DialogDescription } from './dialog-description'
import { DialogShorthandHeader } from './dialog-header'
import { DialogTitle } from './dialog-title'
import { defaultDialogMessages } from './dialog.messages'
import { dialogRecipe } from './dialog.recipe'
import type { DialogT } from './dialog.types'

/**
 * Portaled surface of a `Dialog` that renders the overlay, the dialog panel, and a corner close
 * button. Pass `title` and `description` for the default header, or compose `Dialog.Header`,
 * `Dialog.Title`, and `Dialog.Description` yourself (an explicit `Dialog.Header` replaces the
 * generated one).
 */
export function DialogContent<T extends ValidComponent = 'div'>(
  props: DialogT.ContentProps<T>,
): JSX.Element {
  const local = props as DialogT.ContentProps<T> & { ref?: unknown; dir?: unknown }
  const rest = omit(
    props as DialogT.ContentProps<T> & { ref?: unknown; dir?: unknown },
    ...POLYMORPHIC_CONTENT_OMIT_KEYS,
    'ref',
    'title',
    'description',
    'dir',
  )
  const dialog = useDialogContext()
  const messages = useMessages('dialog', defaultDialogMessages, () => dialog.translations)
  const direction = useLocale().dir
  const shell = useDialogShellContext()
  const merged = mergeDefinedProps(
    { overlay: true, closable: true, closeIcon: 'icon-close' as const },
    dialog,
  )
  const isOverlay = () => merged.overlay !== false
  const {
    slots: { content: contentSlot, contentClose: contentCloseSlot, overlay: overlaySlot },
    variants,
  } = useRecipe(dialogRecipe, local, {
    slot: 'content',
    data: {
      content: {
        expanded: shell.open,
        closed: () => !shell.open(),
        transition: shell.transition,
      },
      overlay: {
        expanded: shell.open,
        closed: () => !shell.open(),
        transition: shell.transition,
      },
    },
    context: () => ({
      variants: { fullscreen: dialog.fullscreen, scrollable: dialog.scrollable },
      ...dialog.slotOverrides,
    }),
  })
  const registration = createDialogContentRegistration()
  const overlayScroll = (): boolean => variants.scrollable && isOverlay() && !variants.fullscreen

  const ariaLabel = () => (rest as { 'aria-label'?: string })['aria-label']
  const ariaLabelledBy = () =>
    ariaLabel() === undefined ? registration.titleIds().join(' ') || undefined : undefined
  const ariaDescribedBy = () => registration.descriptionIds().join(' ') || undefined

  function RenderDialogContent(): JSX.Element {
    onCleanup(() => shell.setContentElement(undefined))
    const contentShorthand = createShorthandContent(local)
    const child = resolvePropsChildren(local as { children?: JSX.Element })
    const explicitChildren = createMemo(() =>
      renderWithProps(child(), {
        close: () => shell.close(),
      }),
    )
    const tag = (): ValidComponent => local.as ?? 'div'
    const Root = dynamic(tag)

    return (
      <UiDialog.Popup
        id={(rest as { id?: string }).id}
        initialFocus={shell.isModal() ? shell.initialFocus() : false}
        finalFocus={shell.isModal() ? shell.finalFocus() : false}
        render={(uiProps) => {
          const uiRest = omit(
            uiProps,
            'children',
            'ref',
            'class',
            'style',
            'onKeyDown',
            'aria-labelledby',
            'aria-describedby',
            'data-open',
            'data-closed',
            'data-starting-style',
            'data-ending-style',
          )
          return (
            <Root
              {...uiRest}
              data-slot="dialog-content"
              dir={local.dir ?? direction()}
              aria-labelledby={ariaLabelledBy()}
              aria-describedby={ariaDescribedBy()}
              {...contentSlot}
              {...rest}
              ref={(el: HTMLElement) => {
                invokeRef(uiProps.ref, el)
                shell.setContentElement(el)
                invokeRef(
                  local.ref as ((element: HTMLElement) => void) | HTMLElement | undefined,
                  el,
                )
              }}
              onKeyDown={(event: KeyboardEvent) => {
                callHandler(
                  event,
                  rest.onKeyDown as JSX.EventHandlerUnion<HTMLElement, KeyboardEvent> | undefined,
                )
                if (!event.defaultPrevented) {
                  callHandler(event, uiProps.onKeyDown)
                }
              }}
            >
              <Show when={!registration.hasExplicitHeader() && contentShorthand.hasContent()}>
                <DialogShorthandHeader>
                  <Show when={hasContent(contentShorthand.title())}>
                    <DialogTitle>{contentShorthand.title()}</DialogTitle>
                  </Show>
                  <Show when={hasContent(contentShorthand.description())}>
                    <DialogDescription>{contentShorthand.description()}</DialogDescription>
                  </Show>
                </DialogShorthandHeader>
              </Show>
              <Show when={merged.closable}>
                <DialogShellClose
                  data-slot="dialog-content-close"
                  aria-label={messages().close}
                  {...contentCloseSlot}
                >
                  <Icon name={merged.closeIcon} />
                </DialogShellClose>
              </Show>
              {explicitChildren()}
            </Root>
          )
        }}
      />
    )
  }

  const dialogWithContent = merge(dialog, {
    content: {
      ...registration,
      get variants() {
        return variants
      },
      overlayScroll,
    },
  })

  return (
    <DialogProvider value={dialogWithContent}>
      <Show when={isServer || shell.isSettled()}>
        <UiDialog.Portal container={shell.mount()}>
          <UiDialog.Backdrop
            forceRender
            render={(backdropUiProps) => (
              <div
                data-slot={isOverlay() ? 'dialog-overlay' : undefined}
                {...(isOverlay() ? overlaySlot : undefined)}
                ref={(el: HTMLDivElement) => {
                  if (isOverlay()) {
                    invokeRef(backdropUiProps.ref, el)
                  }
                }}
              >
                {/* brace-ui exempts its Viewport from the scroll lock, so a scrollable panel can scroll
                    here. It stays mounted so toggling `scrollable` does not remount the panel. */}
                <UiDialog.Viewport class={overlayScroll() ? DIALOG_VIEWPORT_CLASS : undefined}>
                  <RenderDialogContent />
                </UiDialog.Viewport>
              </div>
            )}
          />
        </UiDialog.Portal>
      </Show>
    </DialogProvider>
  )
}
