import type { PinInputT } from './pin-input.types'

const CHAR_PATTERNS: Record<PinInputT.ValidationType, RegExp> = {
  number: /^\d$/,
  alpha: /^[a-zA-Z]$/,
  alphanumeric: /^[a-zA-Z0-9]$/,
  text: /^\S$/,
}

function isValidChar(char: string, type: PinInputT.ValidationType): boolean {
  return CHAR_PATTERNS[type]?.test(char) ?? (char.length === 1 && !/\s/.test(char))
}

/**
 * The characters of `before` that did not make it into `after`, joined; each output character
 * cancels one equal input character. Empty while no character was lost, so a `normalizeValue`
 * that only transforms characters (such as upper-casing) reports nothing.
 */
function droppedChars(before: Array<string>, after: Array<string>): string {
  if (after.length >= before.length) {
    return ''
  }
  const remaining = [...before]
  for (const char of after) {
    const at = remaining.indexOf(char)
    if (at >= 0) {
      remaining.splice(at, 1)
    }
  }
  return remaining.join('')
}

/**
 * Splits entered text into the characters a slot keeps and the refused characters, joined.
 * Whitespace is dropped silently; `normalizeValue` runs on the valid characters, which are then
 * filtered again.
 */
export function splitPinInputText(
  text: string,
  type: PinInputT.ValidationType,
  normalizeValue?: (value: string) => string,
): [chars: Array<string>, refused: string] {
  const nonWhitespace = Array.from(text).filter((char) => !/\s/.test(char))
  let chars = nonWhitespace.filter((char) => isValidChar(char, type))
  if (normalizeValue) {
    chars = Array.from(normalizeValue(chars.join(''))).filter((char) => isValidChar(char, type))
  }
  return [chars, droppedChars(nonWhitespace, chars)]
}

/** Pasted codes are often grouped with dashes (`123-456`); those are dropped without a report. */
export function stripPastedSeparators(text: string): string {
  return text.replaceAll(/[\s-]+/g, '')
}
