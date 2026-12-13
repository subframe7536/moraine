import { createContext, useContext } from 'solid-js'

import type { UseRecipeResult } from '../../provider'

import type { resizableRecipe } from './resizable.recipe'

export interface ResizableStyleContextValue {
  slotWith: UseRecipeResult<typeof resizableRecipe>['slotWith']
}

export const ResizableStyleContext = createContext<ResizableStyleContextValue>()

export function useResizableStyleContext(): ResizableStyleContextValue {
  const context = useContext(ResizableStyleContext)
  if (!context) {
    throw new Error('Resizable subcomponents must be used within a Resizable component.')
  }
  return context
}
