import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Field as UiField } from '@subf/ui/field'
import { createMemo, createSignal, Show, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { hasContent } from '../../shared/jsx-content'
import { FORM_CONTROL_OMIT_KEYS, POLYMORPHIC_ROOT_CONTENT_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import { createId } from '../../shared/utils'

import type { FieldBinding, FieldContextOptions, FieldPath } from './field-context'
import { FieldProvider } from './field-context'
import { fieldRecipe } from './field.recipe'
import type { FieldProps } from './field.types'
/**
 * Layout and accessibility wrapper that associates a control with its label, description, help,
 * and error text. It registers the nested Moraine control, inherits `size` and disabled state
 * into it, and wires the ARIA relationships; it does not validate or submit values. For schema
 * binding use `form.Field` from `createForm`, and for local validation pass the message to `error`.
 *
 * @example
 * ```tsx
 * import { Field, Input } from 'moraine'

 *
 * <Field label="Email" description="We never share it." help="Use your work address.">
 *   <Input name="email" type="email" />
 * </Field>
 * ```
 */
export function Field<T extends ValidComponent = 'div'>(
  props: FieldProps<T> & { binding?: FieldBinding },
): JSX.Element {
  const rest = omit(
    props,
    ...POLYMORPHIC_ROOT_CONTENT_OMIT_KEYS,
    ...FORM_CONTROL_OMIT_KEYS,
    'binding',
    'id',
    'label',
    'hiddenLabel',
    'description',
    'help',
    'error',
    'hint',
    'orientation',
    'size',
  )
  const isRequired = () => Boolean(props.required)
  const rawLabel = createMemo(() => props.label)
  const rawHiddenLabel = createMemo(() => props.hiddenLabel)
  const labelHidden = () => !hasContent(rawLabel()) && Boolean(rawHiddenLabel())
  const label = () => (hasContent(rawLabel()) ? rawLabel() : rawHiddenLabel())
  const description = createMemo(() => props.description)
  const hint = createMemo(() => props.hint)
  const help = createMemo(() => props.help)
  const error = createMemo(() => props.error)

  const showLabel = () => hasContent(label())
  const showHint = () => showLabel() && hasContent(hint())
  const showDescription = () => hasContent(description())
  const hasLabelText = () => (showLabel() && !labelHidden()) || showHint()
  const hasText = () => hasLabelText() || showDescription()
  const {
    slots: {
      root: rootSlot,
      wrapper: wrapperSlot,
      labelWrapper: labelWrapperSlot,
      label: labelSlot,
      hint: hintSlot,
      description: descriptionSlot,
      container: containerSlot,
      help: helpSlot,
      error: errorSlot,
    },
    variants,
  } = useRecipe(fieldRecipe, props, {
    data: {
      label: { required: isRequired },
      container: { hasText },
    },
    context: () => ({
      variants: {
        labelHidden: labelHidden(),
        hasLabelText: hasLabelText(),
        hasText: hasText(),
      },
    }),
  })

  const ariaId = createId(() => props.id, 'field')
  const [registeredControls, setRegisteredControls] = createSignal<
    Array<{ id: () => string; labelFor: () => boolean; key: symbol }>
  >([])

  const standalonePath = createMemo<FieldPath | undefined>(() => {
    const name = props.name
    if (Array.isArray(name)) {
      return name.length > 0 ? name : undefined
    }
    return typeof name === 'string' && name ? [name] : undefined
  })

  const registerControl: NonNullable<FieldContextOptions['registerControl']> = (entry) => {
    const key = Symbol('field-control')
    setRegisteredControls((previous) => [...previous, { ...entry, key }])
    return () => {
      setRegisteredControls((previous) => previous.filter((control) => control.key !== key))
    }
  }

  function selectedControlId(): string | undefined {
    const controls = registeredControls()
    for (let index = controls.length - 1; index >= 0; index -= 1) {
      const control = controls[index]
      if (control && control.labelFor()) {
        return control.id()
      }
    }
    return undefined
  }

  const resolvedError = createMemo(() => {
    const value = error()
    if (value === false) {
      return false
    }
    if (value !== undefined && value !== null) {
      return value
    }
    return props.binding?.error
  })

  const shouldShowError = () => hasContent(resolvedError())
  const showError = () => error() !== false && shouldShowError()
  const showHelp = () => !showError() && hasContent(help())
  const fieldAriaAttrs = createMemo<Record<string, string | boolean | undefined>>(
    () => {
      const describedBy = [
        ...new Set(
          [
            showHint() ? `${ariaId()}-hint` : undefined,
            showDescription() ? `${ariaId()}-description` : undefined,
            showError() ? `${ariaId()}-error` : undefined,
            showHelp() ? `${ariaId()}-help` : undefined,
          ].filter((id): id is string => Boolean(id)),
        ),
      ]
      const attrs: Record<string, string | boolean | undefined> = {}
      if (hasContent(resolvedError())) {
        attrs['aria-invalid'] = 'true'
      }
      if (showLabel()) {
        attrs['aria-labelledby'] = `${ariaId()}-label`
      }
      if (describedBy.length > 0) {
        attrs['aria-describedby'] = describedBy.join(' ')
      }
      return attrs
    },
    {
      equals: (prev, next) => {
        const keys = Object.keys(next)
        return Object.keys(prev).length === keys.length && keys.every((k) => prev[k] === next[k])
      },
    },
  )

  const fieldContextValue: FieldContextOptions = {
    get error() {
      return resolvedError()
    },
    get name() {
      return props.name
    },
    get path() {
      return standalonePath()
    },
    get binding() {
      return props.binding
    },
    get size() {
      return variants.size
    },
    get disabled() {
      return props.disabled
    },
    get readOnly() {
      return props.readOnly
    },
    get required() {
      return isRequired()
    },
    ariaAttrs: fieldAriaAttrs,
    registerControl,
  }

  const Root = dynamic<ValidComponent>(() => props.as ?? 'div')

  function RenderFieldInternal(): JSX.Element {
    // Read the children getter in its own memo so mounted components are created once, then call
    // function values tracked so Solid control-flow accessors, such as `Show`, stay reactive.
    const fieldChild = createMemo(() => props.children)
    const fieldChildren = createMemo(() => {
      const child = fieldChild()
      if (typeof child !== 'function') {
        return child
      }
      return child({
        get error() {
          return resolvedError()
        },
      })
    })

    return (
      <UiField.Root
        data-slot="field"
        {...rootSlot}
        {...(rest as Record<string, unknown>)}
        disabled={props.disabled}
        invalid={shouldShowError()}
        name={typeof props.name === 'string' ? props.name : undefined}
        render={
          props.as ? (rootProps) => <Root {...(rootProps as Record<string, unknown>)} /> : undefined
        }
      >
        <div data-slot="field-wrapper" {...wrapperSlot}>
          <Show when={showLabel()}>
            <div data-slot="field-label-wrapper" {...labelWrapperSlot}>
              <UiField.Label
                id={`${ariaId()}-label`}
                for={selectedControlId()}
                data-slot="field-label"
                {...labelSlot}
              >
                {label()}
              </UiField.Label>
              <Show when={showHint()}>
                <span id={`${ariaId()}-hint`} data-slot="field-hint" {...hintSlot}>
                  {hint()}
                </span>
              </Show>
            </div>
          </Show>
          <Show when={showDescription()}>
            <UiField.Description
              id={`${ariaId()}-description`}
              data-slot="field-description"
              {...descriptionSlot}
            >
              {description()}
            </UiField.Description>
          </Show>
        </div>
        <div data-slot="field-container" {...containerSlot}>
          {fieldChildren()}
          <Show
            when={showError()}
            fallback={
              <Show when={showHelp()}>
                <div id={`${ariaId()}-help`} data-slot="field-help" {...helpSlot}>
                  {help()}
                </div>
              </Show>
            }
          >
            <UiField.Error
              forceShow
              id={`${ariaId()}-error`}
              data-slot="field-error"
              {...errorSlot}
            >
              {resolvedError()}
            </UiField.Error>
          </Show>
        </div>
      </UiField.Root>
    )
  }

  return (
    <FieldProvider value={fieldContextValue}>
      <RenderFieldInternal />
    </FieldProvider>
  )
}
