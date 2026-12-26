import type { JSX } from '@solidjs/web'
import { Textarea as UiTextarea } from 'brace-ui/textarea'
import { onSettled, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import type { InputModifiers } from '../../shared/input-modifiers'
import {
  CONTROLLABLE_VALUE_OMIT_KEYS,
  FOCUS_EVENT_OMIT_KEYS,
  FORM_CONTROL_OMIT_KEYS,
  ROOT_STYLE_OMIT_KEYS,
  VARIANT_SIZE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { callHandler, createId, mergeDefinedProps } from '../../shared/utils'
import { useFormField, useFieldContext } from '../field/field-context'
import { useInputGroupContext } from '../input-group/input-group-context'
import { mergeFieldAriaAttributes } from '../shared/form/field-aria'
import { useFormReset } from '../shared/form/use-form-reset'
import { useTextControlValue } from '../shared/form/use-text-control-value'

import { textareaRecipe } from './textarea.recipe'
import type { TextareaProps, TextareaT } from './textarea.types'
/**
 * Multi-line text input with autoresize support and form field integration. Use it for
 * multi-line native text entry, `Input` for a single line, and `InputGroup` to place controls
 * around it. Controlled with `value` and `onValueChange`, or uncontrolled with `defaultValue`;
 * wrap it in `Field` for a label, description, and validation message.
 *
 * @example
 * ```tsx
 * import { createSignal } from 'solid-js'

 * import { Field, Textarea } from 'moraine'

 *
 * const [message, setMessage] = createSignal('')
 *
 * <Field label="Message">
 *   <Textarea
 *     value={message()}
 *     onValueChange={setMessage}
 *     placeholder="Write a message"
 *     autoResize
 *     rows={2}
 *     maxRows={6}
 *   />
 * </Field>
 * ```
 */
export function Textarea<
  TModifiers extends InputModifiers | undefined = InputModifiers | undefined,
>(props: TextareaProps<TModifiers>): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    ...VARIANT_SIZE_OMIT_KEYS,
    ...CONTROLLABLE_VALUE_OMIT_KEYS,
    ...FORM_CONTROL_OMIT_KEYS,
    ...FOCUS_EVENT_OMIT_KEYS,
    'ref',
    'id',
    'autoComplete',
    'autoFocus',
    'autoFocusDelay',
    'autoResize',
    'rows',
    'maxRows',
    'modifiers',
    'onChange',
    'onInput',
    'onCompositionStart',
    'onCompositionEnd',
  )
  const themeField = useFieldContext()
  const group = useInputGroupContext()
  const {
    slots: { root: rootSlot },
  } = useRecipe(textareaRecipe, props, {
    data: {
      root: {
        invalid: () => field.invalid(),
        disabled: () => field.disabled(),
        required: () => field.required(),
        readonly: () => field.readOnly(),
        autoresize: () => merged.autoResize,
      },
    },
    context: () => ({
      variants: {
        grouped: Boolean(group?.grouped),
        groupedOrientation: group?.orientation,
        size: group?.size ?? themeField?.size,
      },
    }),
  })

  const merged = mergeDefinedProps(
    {
      rows: 3,
      maxRows: 0,
      autoFocusDelay: 0,
      autoResize: false,
    },

    props,
  )
  const modifiers = () => merged.modifiers
  const generatedId = createId(() => merged.id, 'textarea')
  const field = useFormField(merged, {
    get defaultId() {
      return generatedId()
    },
    get initialValue() {
      return merged.defaultValue === undefined ? '' : merged.defaultValue
    },
  })

  let textareaEl: HTMLTextAreaElement | undefined

  const textControl = useTextControlValue<TextareaT.Value, TModifiers>({
    defaultValue: () => merged.defaultValue,
    getElement: () => textareaEl,
    getFormValue: field.value,
    getFormPath: field.path,
    modifiers,
    onValueChange: () => merged.onValueChange,
    setFormValue: field.setFormValue,
    value: () => merged.value,
  })
  const isLazy = textControl.isLazy
  const restoreControlledValue = textControl.restoreControlledValue

  const onInput: JSX.EventHandler<HTMLTextAreaElement, InputEvent> = (event) => {
    if (!isLazy()) {
      textControl.updateValue(event.currentTarget.value)
      field.emit('input')
    }
    callHandler(event, merged.onInput)
    if (!isLazy()) {
      restoreControlledValue()
    }
  }

  const onChange: JSX.EventHandler<HTMLTextAreaElement, Event> = (event) => {
    const value = event.currentTarget.value
    if (isLazy()) {
      textControl.updateValue(value)
      field.emit('input')
    }

    if (modifiers()?.trim) {
      event.currentTarget.value = value.trim()
    }

    field.emit('change', event)
    callHandler(event, merged.onChange)
    restoreControlledValue()
  }

  const onBlur: JSX.FocusEventHandler<HTMLTextAreaElement, FocusEvent> = (event) => {
    field.emit('blur', event)
    callHandler(event, merged.onBlur)
  }

  const onFocus: JSX.FocusEventHandler<HTMLTextAreaElement, FocusEvent> = (event) => {
    field.emit('focus', event)
    callHandler(event, merged.onFocus)
  }

  const onCompositionStart: JSX.EventHandler<HTMLTextAreaElement, CompositionEvent> = (event) => {
    textControl.onCompositionStart()
    callHandler(event, merged.onCompositionStart)
  }

  const onCompositionEnd: JSX.EventHandler<HTMLTextAreaElement, CompositionEvent> = (event) => {
    textControl.onCompositionEnd()
    callHandler(event, merged.onCompositionEnd)
  }

  useFormReset(
    () => textareaEl?.form,
    () => {
      restoreControlledValue()
    },
  )

  onSettled(() => {
    if (textareaEl) {
      if (textControl.initialDefaultValue !== undefined) {
        textareaEl.defaultValue = String(textControl.initialDefaultValue ?? '')
      }
      restoreControlledValue()
    }

    let autoFocusTimer: ReturnType<typeof setTimeout> | undefined
    if (merged.autoFocus) {
      autoFocusTimer = setTimeout(() => {
        if (!field.disabled()) {
          textareaEl?.focus()
        }
      }, merged.autoFocusDelay)
    }

    return () => {
      if (autoFocusTimer !== undefined) {
        clearTimeout(autoFocusTimer)
      }
    }
  })

  return (
    <UiTextarea
      data-slot="textarea"
      {...rootSlot}
      {...rest}
      id={field.id()}
      name={field.name()}
      rows={merged.rows ?? 3}
      autoResize={merged.autoResize}
      maxRows={merged.maxRows && merged.maxRows > 0 ? merged.maxRows : undefined}
      required={field.required()}
      disabled={field.disabled()}
      readonly={field.readOnly()}
      autocomplete={merged.autoComplete}
      {...mergeFieldAriaAttributes(rest, field.ariaAttrs())}
      {...textControl.valueProps()}
      {...textControl.controlledValueProps()}
      ref={[
        (element) => {
          textareaEl = element
        },
        field.setControlRef,
        props.ref,
      ]}
      onInput={onInput}
      onChange={onChange}
      onBlur={onBlur}
      onFocus={onFocus}
      onCompositionStart={onCompositionStart}
      onCompositionEnd={onCompositionEnd}
    />
  )
}
