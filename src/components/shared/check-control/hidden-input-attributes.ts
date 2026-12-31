import { createEffect } from 'solid-js'
import type { Accessor } from 'solid-js'

import { PEER_CLASS } from '../../../theme/recipe-common.recipe'

/**
 * Applies the Moraine hidden-input contract (`id`, `data-slot`, and the `peer` class) to the
 * native input once it mounts. brace-ui puts the server-rendered label target ID on the
 * button for Checkbox and Switch, and on the input for RadioGroup. The input styling hooks
 * are client-only because brace-ui has no input attribute spread.
 */
export function useHiddenInputAttributes(
  input: Accessor<HTMLInputElement | undefined>,
  attributes: Accessor<{ id: string; slot: string }>,
): void {
  createEffect(
    () => ({ element: input(), ...attributes() }),
    ({ element, id, slot }) => {
      if (!element) {
        return
      }
      element.id = id
      element.setAttribute('data-slot', slot)
      element.classList.add(PEER_CLASS)
    },
  )
}
