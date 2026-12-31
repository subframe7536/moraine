/** Copies `override` keys that are not `undefined` onto `base`. `null` and `false` are kept. */
export function mergeDefined<T extends object>(base: T, override: Partial<T>): T {
  const next = { ...base }
  for (const key of Object.keys(override) as Array<keyof T>) {
    const value = override[key]
    if (value !== undefined) {
      next[key] = value
    }
  }
  return next
}

/** Writes `override` keys that are not `undefined` onto `target` in place, such as a store draft. */
export function assignDefined<T extends object>(target: T, override: Partial<T>): void {
  for (const key of Object.keys(override) as Array<keyof T>) {
    const value = override[key]
    if (value !== undefined) {
      target[key] = value
    }
  }
}

export function mergeDefinedOptional<T extends object>(
  fallback: T | undefined,
  override: T | undefined,
): T | undefined {
  if (fallback === undefined) {
    return override
  }
  if (override === undefined) {
    return fallback
  }
  return mergeDefined(fallback, override)
}

export function pickDefined<T>(override: T | undefined, fallback: T | undefined): T | undefined {
  return override !== undefined ? override : fallback
}
