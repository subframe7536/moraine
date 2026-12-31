export type TextDirection = 'ltr' | 'rtl'

function toTextDirection(value: string | null | undefined): TextDirection | undefined {
  const normalized = value?.toLowerCase()
  return normalized === 'ltr' || normalized === 'rtl' ? normalized : undefined
}

/**
 * Reads the text direction an element renders with: the closest `[dir]` ancestor (including the
 * element and `<html>`), then the computed `direction` style. Returns `undefined` when neither
 * resolves, such as before mount or on the server.
 */
export function readElementDirection(
  element: Element | null | undefined,
): TextDirection | undefined {
  if (!element) {
    return undefined
  }
  const attribute = toTextDirection(element.closest('[dir]')?.getAttribute('dir'))
  if (attribute) {
    return attribute
  }
  return toTextDirection(element.ownerDocument.defaultView?.getComputedStyle(element).direction)
}

/**
 * Resolves a component's text direction: an explicit `dir` prop, then the nearest
 * `MoraineProvider` direction, then the direction the element renders with, defaulting to `ltr`.
 */
export function resolveTextDirection(
  explicit: string | null | undefined,
  provider: string | null | undefined,
  element: Element | null | undefined,
): TextDirection {
  return (
    toTextDirection(explicit) ??
    toTextDirection(provider) ??
    readElementDirection(element) ??
    toTextDirection(
      typeof document === 'undefined' ? undefined : document.documentElement.getAttribute('dir'),
    ) ??
    'ltr'
  )
}
