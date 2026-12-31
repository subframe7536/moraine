import type { JSX } from '@solidjs/web'
import { FileField as UiFileField } from 'brace-ui/file-field'
import type { FileFieldRoot } from 'brace-ui/file-field'
import { Show, createEffect, createMemo, createSignal, omit, onCleanup, untrack } from 'solid-js'

import { useRecipe } from '../../provider'
import { useMessages } from '../../provider/locale/locale-context'
import {
  CONTROLLABLE_VALUE_OMIT_KEYS,
  FOCUS_EVENT_OMIT_KEYS,
  FORM_CONTROL_OMIT_KEYS,
  ROOT_STYLE_OMIT_KEYS,
  VARIANT_SIZE_OMIT_KEYS,
} from '../../shared/omit-keys'
import { callHandler, createId, invokeRef, mergeDefinedProps } from '../../shared/utils'
import { useFieldContext, useFormField } from '../field/field-context'
import { Icon } from '../icon'
import { useFormReset } from '../shared/form/use-form-reset'
import { useFormValue } from '../shared/form/use-form-value'
import { useHiddenInputValidation } from '../shared/form/use-hidden-input-validation'

import { defaultFileUploadMessages } from './file-upload.messages'
import { fileUploadRecipe } from './file-upload.recipe'
import type { FileUploadProps, FileUploadT } from './file-upload.types'

function isSameFileValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((file, i) => file === b[i])
  }
  return a === b
}

function toFileArray(value: File | Array<File> | null | undefined): Array<File> {
  if (!value) {
    return []
  }
  return Array.isArray(value) ? value : [value]
}

/** Object URL of an image file for `itemRender`, revoked when the entry unmounts. */
function createPreviewUrl(file: () => File): () => string | undefined {
  // Created on first read, so entries whose `itemRender` ignores `previewUrl` allocate no URL.
  let memo: (() => string | undefined) | undefined
  return () => (memo ??= createLazyPreviewUrl(file))()
}

function createLazyPreviewUrl(file: () => File): () => string | undefined {
  return createMemo(() => {
    const current = file()
    if (
      !current.type.startsWith('image/') ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function'
    ) {
      return undefined
    }
    const url = URL.createObjectURL(current)
    onCleanup(() => {
      if (typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(url)
      }
    })
    return url
  })
}

function mapRejectionReason(reason: FileFieldRoot.RejectionReason): FileUploadT.Reason | undefined {
  switch (reason) {
    case 'file-too-large':
      return 'rangeOverflow'

    case 'file-too-small':
      return 'rangeUnderflow'

    case 'file-invalid-type':
      return 'typeMismatch'

    case 'too-many-files':
      return 'tooLong'

    case 'duplicate':
      return 'duplicate'

    default:
      return undefined
  }
}

/** brace reports one reason per file, so each rejected file maps to a single moraine reason. */
function toRejections(
  rejections: ReadonlyArray<FileFieldRoot.FileRejection>,
): Array<FileUploadT.Rejection> {
  return rejections.flatMap((entry) => {
    const reason = mapRejectionReason(entry.reason)
    return reason ? [{ file: entry.file, reasons: [reason] }] : []
  })
}

/**
 * Drag-and-drop file upload control that collects local files, validates them, and lists the
 * selection. Selection and validation (`accept`, `minSize`, `maxSize`, `maxFiles`) are delegated to
 * `brace-ui/file-field`.
 */
export function FileUpload<TMultiple extends boolean = false>(
  props: FileUploadProps<TMultiple>,
): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    ...VARIANT_SIZE_OMIT_KEYS,
    ...CONTROLLABLE_VALUE_OMIT_KEYS,
    ...FORM_CONTROL_OMIT_KEYS,
    ...FOCUS_EVENT_OMIT_KEYS,
    'id',
    'form',
    'ref',
    'inputRef',
    'onClick',
    'onKeyDown',
    'onDragOver',
    'onDragLeave',
    'onDrop',
    'accept',
    'multiple',
    'dropzone',
    'fileList',
    'label',
    'description',
    'icon',
    'fileIcon',
    'maxFiles',
    'minSize',
    'maxSize',
    'onValueInvalid',
    'itemRender',
    'aria-label',
    'translations',
  )
  const messages = useMessages('fileUpload', defaultFileUploadMessages, () => props.translations)
  const themeField = useFieldContext()

  const merged = mergeDefinedProps(
    {
      accept: '*',
      multiple: false,
      dropzone: true,
      fileList: true,
      icon: 'icon-upload' as const,
      fileIcon: 'icon-file' as const,
    },
    props,
  )
  const label = createMemo(() => merged.label)
  const description = createMemo(() => merged.description)
  const dropzone = createMemo(() => merged.dropzone)
  const fileList = createMemo(() => merged.fileList)

  const initialDefaultValue = untrack(() => {
    if (props.defaultValue !== undefined) {
      return props.defaultValue
    }
    return (merged.multiple ? [] : null) as FileUploadT.Value<TMultiple>
  })

  const generatedId = createId(() => merged.id, 'file-upload')
  const [controlElement, setControlElement] = createSignal<HTMLElement | undefined>(undefined)
  const [hiddenInput, setHiddenInput] = createSignal<HTMLInputElement | undefined>(undefined)

  const { nativeInvalid, resetNativeInvalid, onInvalid } = useHiddenInputValidation({
    focusTarget: controlElement,
  })

  const {
    slots: {
      root: rootSlot,
      control: controlSlot,
      wrapper: wrapperSlot,
      icon: iconSlot,
      label: labelSlot,
      description: descriptionSlot,
      files: filesSlot,
      file: fileSlot,
      filePreview: filePreviewSlot,
      fileMeta: fileMetaSlot,
      fileName: fileNameSlot,
      fileSize: fileSizeSlot,
      fileRemove: fileRemoveSlot,
    },
    variants,
  } = useRecipe(fileUploadRecipe, props, {
    data: {
      root: { invalid: () => invalid() },
      control: { invalid: () => invalid() },
    },
    context: () => ({ variants: { size: themeField?.size } }),
  })

  const field = useFormField(
    {
      get id() {
        return merged.id
      },
      get name() {
        return merged.name
      },
      get size() {
        return variants.size
      },
      get disabled() {
        return merged.disabled
      },
      get required() {
        return props.required
      },
      get readOnly() {
        return merged.readOnly
      },
    },
    {
      get defaultId() {
        return generatedId()
      },
      initialValue: initialDefaultValue,
    },
  )

  const [formValue, setFormValue, resetFormValue] = useFormValue<FileUploadT.Value<TMultiple>>({
    value: () => props.value,
    defaultValue: () => initialDefaultValue,
    onValueChange: (val) => merged.onValueChange?.(val),
    field,
    isEqual: isSameFileValue,
  })

  const selectedFiles = createMemo(() => toFileArray(formValue()))
  const interactive = () => !field.disabled() && !field.readOnly()

  useFormReset(
    () => hiddenInput()?.form,
    () => {
      resetNativeInvalid()
      resetFormValue()
    },
  )

  // brace's hidden input does not reflect read-only state; keep the native attribute in sync.
  createEffect(
    () => ({ input: hiddenInput(), readOnly: field.readOnly() }),
    ({ input, readOnly }) => {
      if (input) {
        input.readOnly = readOnly
      }
    },
  )

  const labelId = () => `${field.id()}-label`
  const descriptionId = () => (description() ? `${field.id()}-description` : undefined)
  const invalid = createMemo(() => field.invalid() || nativeInvalid())

  const labelling = createMemo<{ 'aria-labelledby'?: string; 'aria-label'?: string }>(() => {
    const labelledBy = field.ariaAttrs()['aria-labelledby'] || (label() ? labelId() : undefined)
    return labelledBy
      ? { 'aria-labelledby': labelledBy }
      : { 'aria-label': props['aria-label'] || messages().label }
  })

  const controlAriaAttrs = createMemo(() => {
    const attrs = { ...field.ariaAttrs() }
    const describedBy = [attrs['aria-describedby'], descriptionId()].filter(Boolean).join(' ')
    if (describedBy) {
      attrs['aria-describedby'] = describedBy
    }
    Object.assign(attrs, labelling())
    if (invalid()) {
      attrs['aria-invalid'] = 'true'
    }
    return attrs
  })

  function removeFileAt(index: number): void {
    if (!interactive()) {
      return
    }
    const next = selectedFiles().filter((_, i) => i !== index)
    resetNativeInvalid()
    setFormValue((merged.multiple ? next : (next[0] ?? null)) as FileUploadT.Value<TMultiple>)
  }

  return (
    <UiFileField.Root
      id={field.id()}
      name={field.name()}
      form={props.form}
      value={selectedFiles()}
      accept={merged.accept === '*' ? undefined : merged.accept}
      multiple={merged.multiple}
      maxFiles={merged.maxFiles}
      minSize={merged.minSize}
      maxSize={merged.maxSize}
      disabled={field.disabled()}
      readOnly={field.readOnly()}
      required={field.required()}
      announcement={() => null}
      onValueChange={(files, details) => {
        resetNativeInvalid()
        if (details.reason === 'form-reset') {
          resetFormValue()
          return
        }
        setFormValue((merged.multiple ? files : (files[0] ?? null)) as FileUploadT.Value<TMultiple>)
      }}
      onReject={(rejections) => {
        const grouped = toRejections(rejections)
        if (grouped.length > 0) {
          merged.onValueInvalid?.({ rejections: grouped })
        }
      }}
      render={(uiRootProps) => (
        <div
          role="group"
          data-slot="file-upload"
          {...uiRootProps}
          {...rootSlot}
          {...rest}
          id={`${field.id()}-root`}
          ref={(el) => {
            invokeRef(uiRootProps.ref, el)
            invokeRef(
              untrack(() => props.ref),
              el,
            )
          }}
          aria-labelledby={labelling()['aria-labelledby']}
          aria-label={labelling()['aria-label']}
          aria-disabled={field.disabled() ? 'true' : undefined}
        >
          <UiFileField.Dropzone
            nativeButton
            noDrag={!dropzone()}
            onClick={merged.onClick as never}
            onKeyDown={merged.onKeyDown as never}
            onDragOver={merged.onDragOver as never}
            onDragLeave={merged.onDragLeave as never}
            onDrop={merged.onDrop as never}
            onFocus={(event) => {
              callHandler(event as unknown as FocusEvent, props.onFocus)
              field.emit('focus', event)
            }}
            onBlur={(event) => {
              callHandler(event as unknown as FocusEvent, props.onBlur)
              field.emit('blur', event)
            }}
            render={(dropzoneProps) => (
              <button
                type="button"
                data-slot="file-upload-control"
                {...dropzoneProps}
                {...controlSlot}
                {...controlAriaAttrs()}
                ref={(el) => {
                  invokeRef(dropzoneProps.ref, el)
                  setControlElement(el)
                  field.setControlRef(el)
                }}
                disabled={field.disabled()}
              >
                <div data-slot="file-upload-wrapper" {...wrapperSlot}>
                  <Icon name={merged.icon} data-slot="file-upload-icon" {...iconSlot} />

                  <Show when={label()}>
                    <span id={labelId()} data-slot="file-upload-label" {...labelSlot}>
                      {label()}
                    </span>
                  </Show>

                  <Show when={description()}>
                    <span
                      id={descriptionId()}
                      data-slot="file-upload-description"
                      {...descriptionSlot}
                    >
                      {description()}
                    </span>
                  </Show>
                </div>
              </button>
            )}
          />

          <UiFileField.HiddenInput
            onInvalid={onInvalid}
            ref={(el) => {
              setHiddenInput(el)
              invokeRef(
                untrack(() => props.inputRef),
                el,
              )
            }}
          />

          <Show when={fileList() && selectedFiles().length > 0}>
            <UiFileField.ItemList data-slot="file-upload-files" {...filesSlot}>
              {(file, index) => (
                <Show
                  when={merged.itemRender}
                  keyed
                  fallback={
                    <UiFileField.Item
                      file={file}
                      index={index()}
                      data-slot="file-upload-file"
                      {...fileSlot}
                    >
                      <UiFileField.ItemPreview
                        data-slot="file-upload-file-preview"
                        {...filePreviewSlot}
                        fallback={
                          <Icon name={merged.fileIcon} data-slot="file-upload-icon" {...iconSlot} />
                        }
                      />

                      <div data-slot="file-upload-file-meta" {...fileMetaSlot}>
                        <UiFileField.ItemName data-slot="file-upload-file-name" {...fileNameSlot} />
                        <UiFileField.ItemSize data-slot="file-upload-file-size" {...fileSizeSlot} />
                      </div>

                      <UiFileField.ItemDelete
                        aria-label={messages().remove({ name: file.name })}
                        data-slot="file-upload-file-remove"
                        {...fileRemoveSlot}
                      >
                        <Icon name="icon-close" />
                      </UiFileField.ItemDelete>
                    </UiFileField.Item>
                  }
                >
                  {(ItemRender) => {
                    const previewUrl = createPreviewUrl(() => file)
                    return (
                      <ItemRender
                        file={file}
                        index={index()}
                        previewUrl={previewUrl()}
                        remove={() => removeFileAt(index())}
                        disabled={!interactive()}
                      />
                    )
                  }}
                </Show>
              )}
            </UiFileField.ItemList>
          </Show>
        </div>
      )}
    />
  )
}
