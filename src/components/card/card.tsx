import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { ROOT_STYLE_OMIT_KEYS, VARIANT_SIZE_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'

import { CardAction } from './card-action'
import { CardBody } from './card-body'
import { CardProvider } from './card-context'
import { CardDescription } from './card-description'
import { CardFooter } from './card-footer'
import { CardHeader } from './card-header'
import { CardTitle } from './card-title'
import { cardRecipe } from './card.recipe'
import type { CardT } from './card.types'
/**
 * Static surface that groups related content and actions, composed from `Card.Header`,
 * `Card.Body`, `Card.Footer`, and other parts. The parts are structural and add no interactive
 * behavior or ARIA relationships; `Card.Title` renders a `div` by default, so pass `as` to use a
 * heading element when the page needs one.
 *
 * @example
 * ```tsx
 * import { Card } from 'moraine'
 *
 * <Card>
 *   <Card.Header>
 *     <Card.Title>Project</Card.Title>
 *     <Card.Description>Summary of your project.</Card.Description>
 *   </Card.Header>
 *   <Card.Body>Project details</Card.Body>
 *   <Card.Footer>Updated today</Card.Footer>
 * </Card>
 * ```
 */
export function Card<T extends ValidComponent = 'div'>(props: CardT.Props<T>): JSX.Element {
  const rest = omit(props, ...ROOT_STYLE_OMIT_KEYS, ...VARIANT_SIZE_OMIT_KEYS, 'as')
  const {
    slots: { root: rootSlot },
    variants,
  } = useRecipe(cardRecipe, props)

  const Root = dynamic<ValidComponent>(() => props.as ?? 'div')

  return (
    <CardProvider
      value={{
        get variant() {
          return variants.variant
        },
        get size() {
          return variants.size
        },
        get slotOverrides() {
          return { classes: props.classes, styles: props.styles }
        },
      }}
    >
      <Root data-slot="card" {...rootSlot} {...(rest as Record<string, unknown>)} />
    </CardProvider>
  )
}

Card.Header = CardHeader
Card.Title = CardTitle
Card.Description = CardDescription
Card.Action = CardAction
Card.Body = CardBody
Card.Footer = CardFooter
