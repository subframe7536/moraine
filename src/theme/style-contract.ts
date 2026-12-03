import type { Accessor } from 'solid-js'

export type DataAttributeValue = string | number | boolean | null | undefined
type MaybeAccessor<T> = T | Accessor<T>

export type AttributeNameWithoutDataPrefix<Name extends string = string> =
  Name extends `data-${string}` ? never : Name

type CamelCase<Name extends string> = Name extends `${infer Head}-${infer Tail}`
  ? `${Head}${Capitalize<CamelCase<Tail>>}`
  : Name

/** Validated map from recipe slots to their allowed `data-*` attribute name unions (without `data-`). */
export type DefineDataAttributes<
  Slot extends string,
  Map extends {
    [K in keyof Map]: K extends Slot
      ? Map[K] extends string
        ? AttributeNameWithoutDataPrefix<Map[K]>
        : never
      : never
  },
> = Map

export type DataAttributeContract<Slot extends string = string> = Partial<Record<Slot, string>>

export type DataAttributeState<Names extends string> = {
  readonly [Name in Names as CamelCase<Name>]: MaybeAccessor<DataAttributeValue>
}

export type PartialDataAttributeState<Names extends string> = {
  readonly [Name in Names as CamelCase<Name>]?: MaybeAccessor<DataAttributeValue>
}

export type DataAttributeInput = Readonly<Record<string, MaybeAccessor<DataAttributeValue>>>

export type DataAttributeResult<Names extends string> = {
  readonly [Name in Names as `data-${Name}`]: string | number | undefined
}

/** Resolved `data-*` getters, as returned by `toDataAttributes`. */
export type DataAttributeBag = { readonly [key: `data-${string}`]: string | number | undefined }

function readSource(source: MaybeAccessor<DataAttributeValue>): DataAttributeValue {
  return typeof source === 'function' ? source() : source
}

function normalizeStyleContractValue(value: DataAttributeValue): string | number | undefined {
  if (value === true) {
    return ''
  }
  if (value === false || value === null || value === undefined) {
    return undefined
  }
  return value
}

function toKebabCase(name: string): string {
  return name.replaceAll(/[A-Z]/gu, (character) => `-${character.toLowerCase()}`)
}

/** Defines normalized `data-*` getters from a camelCase state object directly onto `target`. */
export function defineDataAttributes(
  target: object,
  state: DataAttributeInput,
  configurable = false,
): void {
  for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(state))) {
    if (!descriptor.enumerable) {
      continue
    }
    const getter = descriptor.get
    const source = getter ? undefined : (descriptor.value as MaybeAccessor<DataAttributeValue>)
    Object.defineProperty(target, `data-${toKebabCase(key)}`, {
      enumerable: true,
      configurable,
      get: () => {
        const value = getter ? (getter.call(state) as MaybeAccessor<DataAttributeValue>) : source
        return normalizeStyleContractValue(readSource(value))
      },
    })
  }
}

/**
 * Resolves a fixed set of `data-*` getters from a typed camelCase state object.
 * Each property is read lazily on attribute access and normalized (`true` -> `''`, `false`/`null`/`undefined` -> `undefined`).
 */
export function toDataAttributes<Names extends string>(
  state: Names extends `data-${string}` ? never : DataAttributeState<Names>,
): DataAttributeResult<AttributeNameWithoutDataPrefix<Names>> {
  const result = {} as DataAttributeResult<AttributeNameWithoutDataPrefix<Names>>
  defineDataAttributes(result, state)
  return result
}
