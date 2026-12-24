import type { JSX } from '@solidjs/web'
import { FileField as UiFileField } from 'brace-ui/file-field'
import type { FileFieldRoot } from 'brace-ui/file-field'
import { For, Show, createEffect, createMemo, createSignal, omit, untrack } from 'solid-js'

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

import { createFilePreviews } from './create-file-previews'
import { FileUploadItem } from './file-upload-item'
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

/**
 * brace stops at the first failed check, so a file rejected for its type is checked against the
 * size limits here to report `typeMismatch` together with a size reason.
 */
function getRejectionReasons(
  entry: FileFieldRoot.FileRejection,
  limits: { minSize: number | undefined; maxSize: number | undefined },
): Array<FileUploadT.Reason> {
  const mapped = mapRejectionReason(entry.reason)
  if (!mapped) {
    return []
  }
  if (mapped !== 'typeMismatch') {
    return [mapped]
  }
  const size = entry.file.size
  if (limits.minSize !== undefined && size < limits.minSize) {
    return [mapped, 'rangeUnderflow']
  }
  if (limits.maxSize !== undefined && size > limits.maxSize) {
    return [mapped, 'rangeOverflow']
  }
  return [mapped]
}

function groupRejections(
  rejections: ReadonlyArray<FileFieldRoot.FileRejection>,
  limits: { minSize: number | undefined; maxSize: number | undefined },
): Array<FileUploadT.Rejection> {
  const byFile = new Map<File, Array<FileUploadT.Reason>>()
  for (const entry of rejections) {
    for (const reason of getRejectionReasons(entry, limits)) {
      const list = byFile.get(entry.file)
      if (list) {
        if (!list.includes(reason)) {
          list.push(reason)
        }
      } else {
        byFile.set(entry.file, [reason])
      }
    }
  }
  return [...byFile.entries()].map(([file, reasons]) => ({ file, reasons }))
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
  const previewUrls = createFilePreviews({ files: selectedFiles, enabled: fileList })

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

  const itemSlots = {
    file: fileSlot,
    filePreview: filePreviewSlot,
    icon: iconSlot,
    fileMeta: fileMetaSlot,
    fileName: fileNameSlot,
    fileSize: fileSizeSlot,
    fileRemove: fileRemoveSlot,
  }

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
        const grouped = groupRejections(rejections, {
          minSize: merged.minSize,
          maxSize: merged.maxSize,
        })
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
            onClick={(event) => {
              callHandler(event as unknown as MouseEvent, merged.onClick)
              if (event.defaultPrevented) {
                event.preventBaseUIHandler()
              }
            }}
            onKeyDown={(event) => {
              callHandler(event as unknown as KeyboardEvent, merged.onKeyDown)
              if (event.defaultPrevented) {
                event.preventBaseUIHandler()
              }
            }}
            onDragOver={(event) => {
              callHandler(event as unknown as DragEvent, merged.onDragOver)
              if (event.defaultPrevented) {
                event.preventBaseUIHandler()
              }
            }}
            onDragLeave={(event) => {
              callHandler(event as unknown as DragEvent, merged.onDragLeave)
            }}
            onDrop={(event) => {
              callHandler(event as unknown as DragEvent, merged.onDrop)
              if (event.defaultPrevented) {
                event.preventBaseUIHandler()
              }
            }}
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
            <ul data-slot="file-upload-files" {...filesSlot}>
              <For each={selectedFiles()}>
                {(file, index) => (
                  <Show
                    when={merged.itemRender}
                    keyed
                    fallback={
                      <FileUploadItem
                        file={file}
                        previewUrl={previewUrls().get(file)}
                        fileIcon={merged.fileIcon}
                        removeLabel={messages().remove({ name: file.name })}
                        disabled={!interactive()}
                        slots={itemSlots}
                        onRemove={() => removeFileAt(index())}
                      />
                    }
                  >
                    {(ItemRender) => (
                      <ItemRender
                        file={file}
                        index={index()}
                        previewUrl={previewUrls().get(file)}
                        remove={() => removeFileAt(index())}
                        disabled={!interactive()}
                      />
                    )}
                  </Show>
                )}
              </For>
            </ul>
          </Show>
        </div>
      )}
    />
  )
}
