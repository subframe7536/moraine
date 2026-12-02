import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { POLYMORPHIC_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import type { SlotClassValue } from '../../theme/style-types'

import { useCardContext } from './card-context'
import { cardRecipe } from './card.recipe'
import type { CardStyleSlot } from './card.style-types'
export type CardPartSlot = Exclude<keyof CardStyleSlot, 'root'>

export type CardPartProps<T extends ValidComponent = 'div'> = {
  [key: string]: unknown
  as?: T
  class?: SlotClassValue
  style?: JSX.CSSProperties
  children?: JSX.Element
}

export function createCardPart<S extends CardPartSlot>(slot: S, fallback: ValidComponent = 'div') {
  return function CardPartComponent<T extends ValidComponent>(
    props: CardPartProps<T>,
  ): JSX.Element {
    const local = props as {
      as?: ValidComponent
      class?: SlotClassValue
      style?: JSX.CSSProperties
    }
    const rest = omit(
      props as { as?: ValidComponent; class?: SlotClassValue; style?: JSX.CSSProperties },
      ...POLYMORPHIC_OMIT_KEYS,
    )
    const context = useCardContext()
    const {
      slots: { [slot]: partSlot },
    } = useRecipe(cardRecipe, local, {
      slot,
      context: () => ({
        variants: { variant: context.variant, size: context.size },
        ...context.slotOverrides,
      }),
    })

    const Root = dynamic<ValidComponent>(() => local.as ?? fallback)

    return <Root data-slot={`card-${slot}`} {...partSlot} {...(rest as Record<string, unknown>)} />
  }
}
