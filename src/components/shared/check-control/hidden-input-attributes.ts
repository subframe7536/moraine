import { createEffect } from 'solid-js'
import type { Accessor } from 'solid-js'

import { PEER_CLASS } from '../../../theme/recipe-common.recipe'

/**
 * Applies the Moraine hidden-input contract (`id`, `data-slot`, and the `peer` class) to the
 * native input that a brace check control renders beside its button. brace does not forward
 * attributes to that input (no prop, and refs do not run on the server), so they are written once
 * the input exists and kept in sync with `id`. The server markup therefore lacks them until
 * hydration; nothing in Moraine's recipes depends on them for first paint.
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
