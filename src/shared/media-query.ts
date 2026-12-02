import { createSignal, onFlush, onSettled } from 'solid-js'
import type { Accessor } from 'solid-js'

import { attachEventListener } from './event-listener'

const MEDIA_PREFIX = /^@media\s*/

export function createMediaQuery(query: string, defaultValue = false): Accessor<boolean> {
  const [matches, setMatches] = createSignal(defaultValue)
  const resolvedQuery = query.replace(MEDIA_PREFIX, '')

  onSettled(() => {
    if (typeof globalThis.matchMedia !== 'function') {
      return
    }

    const media = globalThis.matchMedia(resolvedQuery)
    let active = true
    // Land the client match after the hydration flush so the first render keeps `defaultValue`.
    onFlush(() => active && setMatches(media.matches))
    const detach = attachEventListener(media, 'change', (event) => setMatches(event.matches))

    return () => {
      active = false
      detach()
    }
  })

  return matches
}
