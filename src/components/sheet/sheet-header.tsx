import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { omit, onSettled } from 'solid-js'

import { useRecipe } from '../../provider'
import { POLYMORPHIC_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'

import { useSheetContent, useSheetContext } from './sheet-context'
import { sheetRecipe } from './sheet.recipe'
import type { SheetT } from './sheet.types'
function createSheetHeader(headerKind: 'explicit' | 'shorthand') {
  return function SheetHeader<T extends ValidComponent = 'div'>(
    props: SheetT.HeaderProps<T>,
  ): JSX.Element {
    const rest = omit(props, ...POLYMORPHIC_OMIT_KEYS)
    const sheet = useSheetContext()
    const content = useSheetContent()
    onSettled(() => content.registerHeader(headerKind))
    const {
      slots: { header: headerSlot },
    } = useRecipe(sheetRecipe, props, {
      slot: 'header',
      context: () => ({ variants: content.variants, ...sheet.slotOverrides }),
    })
    const Root = dynamic<ValidComponent>(() => props.as ?? 'div')
    return <Root data-slot="sheet-header" {...headerSlot} {...(rest as Record<string, unknown>)} />
  }
}

/**
 * Layout group for `Sheet.Title` and `Sheet.Description` inside `Sheet.Content`. Placing it
 * explicitly replaces the header that `Content` generates from its `title` and `description` props.
 * Renders a `div` by default; pass `as` to change the element.
 *
 * @example
 * ```tsx
 * import { Button, Sheet } from 'moraine'
 *
 * <Sheet>
 *   <Sheet.Trigger as={Button}>Open</Sheet.Trigger>
 *   <Sheet.Content>
 *     <Sheet.Header>
 *       <Sheet.Title>Settings</Sheet.Title>
 *       <Sheet.Description>Update your account.</Sheet.Description>
 *     </Sheet.Header>
 *   </Sheet.Content>
 * </Sheet>
 * ```
 */
export const SheetHeader: <T extends ValidComponent = 'div'>(
  props: SheetT.HeaderProps<T>,
) => JSX.Element = /* @__PURE__ */ createSheetHeader('explicit')

export const SheetShorthandHeader: <T extends ValidComponent = 'div'>(
  props: SheetT.HeaderProps<T>,
) => JSX.Element = /* @__PURE__ */ createSheetHeader('shorthand')
