import type { Accessor } from 'solid-js'
import { createEffect, createSignal } from 'solid-js'

export const DOCS_HEADER_OFFSET = 24

export interface OnThisPageEntry {
  id: string
  label: string
  level: number
}

export function decodeHashAnchor(hash: string): string {
  try {
    return decodeURIComponent(hash.startsWith('#') ? hash.slice(1) : hash)
  } catch {
    return ''
  }
}

/**
 * Tracks which entries are in view inside the docs scroll container that contains `getElement`.
 * The page tree is built detached and attached later (after hydration or when a client navigation
 * commits), so the scroll root and heading targets resolve only once the element is connected.
 */
export function useTableOfContents(
  getEntries: Accessor<Array<OnThisPageEntry>>,
  getHash: Accessor<string>,
  getElement: Accessor<HTMLElement | undefined>,
) {
  const [activeIds, setActiveIds] = createSignal<Array<string>>([])
  const [entryIds, setEntryIds] = createSignal<Set<string>>(new Set())
  const [scrollRoot, setScrollRoot] = createSignal<HTMLElement>()

  createEffect(getElement, (element) => {
    if (!element) {
      return
    }
    let frame = 0
    const resolve = () => {
      if (element.isConnected) {
        setScrollRoot(element.closest<HTMLElement>('[data-slot="sidebar-inset"]') ?? undefined)
      } else {
        frame = requestAnimationFrame(resolve)
      }
    }
    resolve()
    return () => cancelAnimationFrame(frame)
  })

  const update = (next: Array<string>) => {
    setActiveIds((current) =>
      current.length === next.length && current.every((id, index) => id === next[index])
        ? current
        : next,
    )
  }

  createEffect(
    () => [getEntries(), scrollRoot()] as const,
    ([entries, root]) => {
      const ids = new Set(entries.map((entry) => entry.id))
      setEntryIds(ids)
      update([])
      if (!root || typeof IntersectionObserver !== 'function') {
        return
      }

      const targets = entries.map((entry) => document.getElementById(entry.id))
      const intersecting = new Set<string>()
      let fallbackFrame = 0

      const sync = () => {
        const visible = entries
          .filter((entry) => intersecting.has(entry.id))
          .map((entry) => entry.id)
        if (visible.length) {
          update(visible)
          return
        }

        const top = root.getBoundingClientRect().top + DOCS_HEADER_OFFSET
        let nearest: { id: string; distance: number } | undefined
        for (const [index, entry] of entries.entries()) {
          const target = targets[index]
          if (!target) {
            continue
          }
          const distance = Math.abs(target.getBoundingClientRect().top - top)
          if (!nearest || distance < nearest.distance) {
            nearest = { id: entry.id, distance }
          }
        }
        update(nearest ? [nearest.id] : [])
      }

      const observer = new IntersectionObserver(
        (changes) => {
          for (const change of changes) {
            const id = (change.target as HTMLElement).id
            if (!ids.has(id)) {
              continue
            }
            if (change.isIntersecting && change.intersectionRatio >= 0.9) {
              intersecting.add(id)
            } else {
              intersecting.delete(id)
            }
          }
          sync()
        },
        { root, rootMargin: `-${DOCS_HEADER_OFFSET}px 0px 0px 0px`, threshold: 0.9 },
      )
      for (const target of targets) {
        if (target) {
          observer.observe(target)
        }
      }

      // Between headings the observer has no threshold crossing at the midpoint.
      // Measure only while using the fallback, coalesced to one read per frame.
      const onScroll = () => {
        if (intersecting.size || fallbackFrame) {
          return
        }
        fallbackFrame = requestAnimationFrame(() => {
          fallbackFrame = 0
          sync()
        })
      }
      root.addEventListener('scroll', onScroll, { passive: true })
      return () => {
        observer.disconnect()
        root.removeEventListener('scroll', onScroll)
        cancelAnimationFrame(fallbackFrame)
      }
    },
  )

  const primaryActiveId = () => {
    const observed = activeIds()[0]
    if (observed) {
      return observed
    }
    const hash = decodeHashAnchor(getHash())
    return entryIds().has(hash) ? hash : ''
  }

  const progress = () => {
    const entries = getEntries()
    if (entries.length === 0) {
      return 0
    }
    const activeId = primaryActiveId()
    if (!activeId) {
      return 0
    }
    const index = entries.findIndex((entry) => entry.id === activeId)
    return index >= 0 ? (index + 1) / entries.length : 0
  }

  return {
    activeIds,
    primaryActiveId,
    progress,
    scrollRoot,
  }
}
