import type { Accessor } from 'solid-js'
import { createContext, useContext } from 'solid-js'

import type { OnThisPageEntry } from '../../../hooks/use-table-of-contents'

export interface DocsTocState {
  pageTitle: Accessor<string>
  entries: Accessor<Array<OnThisPageEntry>>
  activeIds: Accessor<Array<string>>
  primaryActiveId: Accessor<string>
  progress: Accessor<number>
  scrollRoot: Accessor<HTMLElement | undefined>
}

export interface DocsTocContextValue {
  toc: Accessor<DocsTocState | undefined>
  registerToc: (state: DocsTocState) => VoidFunction
}

export const DocsTocContext = createContext<DocsTocContextValue | null>(null)

export function useDocsToc(): DocsTocContextValue | null {
  return useContext(DocsTocContext)
}
