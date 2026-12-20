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
import { createContentAnatomy } from '../shared/overlay/content-anatomy'
import { DialogShellClose, useDialogShellContext } from '../shared/overlay/dialog-shell'
import { createKeyboardInset } from '../shared/overlay/keyboard-inset'
import { createShorthandContent } from '../shared/overlay/shorthand-content'

import { SheetProvider, useSheetContext } from './sheet-context'
import { SheetDescription } from './sheet-description'
import { SheetShorthandHeader } from './sheet-header'
import { SheetTitle } from './sheet-title'
import { defaultSheetMessages } from './sheet.messages'
import { sheetRecipe } from './sheet.recipe'
import type { SheetT } from './sheet.types'

/**
 * Portaled surface of the surrounding `Sheet`, rendered with `role="dialog"` together with its
 * overlay. Pass `title` and `description` for the default header, or compose `Sheet.Header`,
 * `Sheet.Body`, and `Sheet.Footer` yourself; children may also be a function receiving `close`.
 */
export function SheetContent<T extends ValidComponent = 'div'>(
  props: SheetT.ContentProps<T>,
): JSX.Element {
  const local = props as SheetT.ContentProps<T> & { ref?: unknown; dir?: unknown }
  const rest = omit(
    props as SheetT.ContentProps<T> & { ref?: unknown; dir?: unknown },
    ...POLYMORPHIC_CONTENT_OMIT_KEYS,
    'ref',
    'title',
    'description',
    'dir',
  )
  const sheet = useSheetContext()
  const messages = useMessages('sheet', defaultSheetMessages, () => sheet.translations)
  const direction = useLocale().dir
  const shell = useDialogShellContext()
  const merged = mergeDefinedProps(
    { overlay: true, closable: true, closeIcon: 'icon-close' as const },
    sheet,
  )
  const isOverlay = () => merged.overlay !== false
  const keyboardInset = createKeyboardInset(shell.open, shell.contentElement)
  const {
    slots: { content: contentSlot, contentClose: contentCloseSlot, overlay: overlaySlot },
    variants,
  } = useRecipe(sheetRecipe, local, {
    slot: 'content',
    data: {
      content: {
        closed: () => !shell.open(),
        expanded: shell.open,
        transition: shell.transition,
      },
      overlay: {
        overlayScroll: undefined,
        expanded: shell.open,
        closed: () => !shell.open(),
        transition: shell.transition,
      },
    },
    context: () => ({ variants: { side: sheet.side, inset: sheet.inset }, ...sheet.slotOverrides }),
    own: { content: () => ({ style: { '--sheet-keyboard-inset': `${keyboardInset()}px` } }) },
  })
  const registration = createContentAnatomy()

  const ariaLabel = () => (rest as { 'aria-label'?: string })['aria-label']
  const ariaLabelledBy = () =>
    ariaLabel() === undefined ? registration.titleIds().join(' ') || undefined : undefined
  const ariaDescribedBy = () => registration.descriptionIds().join(' ') || undefined

  function RenderSheetContent(): JSX.Element {
    onCleanup(() => shell.setContentElement(undefined))
    const contentShorthand = createShorthandContent(local)
    const child = resolvePropsChildren(local as { children?: JSX.Element })
    const explicitChildren = createMemo(() =>
      renderWithProps(child(), {
        close: () => shell.updateOpen(false),
      }),
    )
    const tag = (): ValidComponent => local.as ?? 'div'
    const Root = dynamic(tag)

    return (
      <UiDialog.Popup
        id={(rest as { id?: string }).id ?? shell.contentId()}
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
              data-slot="sheet-content"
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
                <SheetShorthandHeader>
                  <Show when={hasContent(contentShorthand.title())}>
                    <SheetTitle>{contentShorthand.title()}</SheetTitle>
                  </Show>
                  <Show when={hasContent(contentShorthand.description())}>
                    <SheetDescription>{contentShorthand.description()}</SheetDescription>
                  </Show>
                </SheetShorthandHeader>
              </Show>
              <Show when={merged.closable}>
                <DialogShellClose
                  data-slot="sheet-content-close"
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

  const sheetWithContent = merge(sheet, {
    content: {
      ...registration,
      get variants() {
        return variants
      },
    },
  })

  return (
    <SheetProvider value={sheetWithContent}>
      <Show when={isServer || shell.isSettled()}>
        <UiDialog.Portal container={shell.mount()}>
          <UiDialog.Backdrop
            forceRender
            render={(backdropUiProps) => (
              <div
                data-slot={isOverlay() ? 'sheet-overlay' : undefined}
                {...(isOverlay() ? overlaySlot : undefined)}
                ref={(el: HTMLDivElement) => {
                  if (isOverlay()) {
                    invokeRef(backdropUiProps.ref, el)
                  }
                }}
              >
                <RenderSheetContent />
              </div>
            )}
          />
        </UiDialog.Portal>
      </Show>
    </SheetProvider>
  )
}
