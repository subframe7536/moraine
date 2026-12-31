import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { createMemo, createSignal, flush } from 'solid-js'
import * as v from 'valibot'
import { describe, expect, vi, it } from 'vitest'

import { renderWithOwner } from '../../test-util/owner-render'
import { Field } from '../field'
import { createForm } from '../form'

import { FileUpload } from './file-upload'
function createFile(
  name: string,
  type = 'text/plain',
  content = 'content',
  lastModified = 1,
): File {
  return new File([content], name, { type, lastModified })
}

function getFileInput(container: HTMLElement): HTMLInputElement {
  const input = container.querySelector('input[type="file"]')

  if (!input) {
    throw new Error('File input not found')
  }

  return input as HTMLInputElement
}

async function setInputFiles(input: HTMLInputElement, files: Array<File>): Promise<void> {
  fireEvent.change(input, {
    target: { files },
    currentTarget: { files },
  })
}

async function dropFiles(target: HTMLElement, files: Array<File>): Promise<void> {
  let dataTransfer:
    | DataTransfer
    | {
        files: Array<File> | FileList
        items: Array<{ kind: string; type: string; getAsFile: () => File }>
        types: Array<string>
        dropEffect: string
      }

  if (typeof DataTransfer !== 'undefined') {
    const transfer = new DataTransfer()
    for (const file of files) {
      transfer.items.add(file)
    }
    dataTransfer = transfer
  } else {
    dataTransfer = {
      files,
      items: files.map((file) => ({
        kind: 'file',
        type: file.type,
        getAsFile: () => file,
      })),
      types: ['Files'],
      dropEffect: 'none',
    }
  }

  fireEvent.dragOver(target, { dataTransfer })
  fireEvent.drop(target, { dataTransfer })
}

describe('fileUpload', () => {
  it('exposes native inputRef', () => {
    let ref: HTMLInputElement | undefined
    render(() => <FileUpload inputRef={(el) => (ref = el)} />)
    expect(ref).toBeInstanceOf(HTMLInputElement)
    expect(ref?.type).toBe('file')
  })
  it('supports tuple click handlers on the upload control', async () => {
    const onClick = vi.fn<(_data: string, _event: MouseEvent) => any>((_data, _event) => undefined)
    const screen = render(() => <FileUpload onClick={[onClick, 'payload']} />)
    const control = screen.container.querySelector(
      '[data-slot="file-upload-control"]',
    ) as HTMLElement

    fireEvent.click(control)

    expect(onClick).toHaveBeenCalledWith('payload', expect.any(MouseEvent))
  })

  it('calls user onFocus and onBlur when the control gains and loses focus', () => {
    const onFocus = vi.fn<(...args: Array<any>) => void>()
    const onBlur = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <FileUpload onFocus={onFocus} onBlur={onBlur} />)
    const control = screen.container.querySelector(
      '[data-slot="file-upload-control"]',
    ) as HTMLElement
    const root = screen.container.querySelector('[data-slot="file-upload"]')!

    fireEvent.focus(root)
    expect(onFocus).not.toHaveBeenCalled()

    fireEvent.focus(control)
    expect(onFocus).toHaveBeenCalledTimes(1)
    expect(onFocus.mock.calls[0]?.[0].target).toBe(control)

    fireEvent.blur(control)
    expect(onBlur).toHaveBeenCalledTimes(1)
    expect(onBlur.mock.calls[0]?.[0].target).toBe(control)
  })

  it('opens the picker from clicks and leaves Enter and Space to native button activation', async () => {
    const onKeyDown = vi.fn<(event: KeyboardEvent) => any>((event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
      }
    })
    const screen = render(() => <FileUpload label="Upload files" onKeyDown={onKeyDown} />)
    const control = screen.getByRole('button', { name: 'Upload files' })
    const input = getFileInput(screen.container)
    const inputClick = vi.spyOn(input, 'click').mockImplementation(() => undefined)

    fireEvent.click(control)
    fireEvent.click(screen.getByText('Upload files'))
    expect(inputClick).toHaveBeenCalledTimes(2)

    // The control is a native button: browsers turn Enter and Space into a `click`, which jsdom
    // does not synthesize. The keydown itself must not open the picker, or the native activation
    // click would open it a second time.
    expect(control.tagName).toBe('BUTTON')
    expect(control.getAttribute('type')).toBe('button')
    fireEvent.keyDown(control, { key: 'Enter' })
    fireEvent.keyDown(control, { key: ' ' })
    fireEvent.keyDown(control, { key: 'Escape' })
    expect(inputClick).toHaveBeenCalledTimes(2)
    expect(onKeyDown).toHaveBeenCalledTimes(3)

    // The activation click the browser dispatches after Enter or Space opens the picker.
    fireEvent.click(control)
    expect(inputClick).toHaveBeenCalledTimes(3)

    inputClick.mockRestore()

    const canceled = render(() => (
      <FileUpload
        onClick={(event) =>
          (event as MouseEvent & { preventBaseUIHandler?: () => void }).preventBaseUIHandler?.()
        }
        dropzone={false}
      />
    ))
    const canceledInput = getFileInput(canceled.container)
    const canceledClick = vi.spyOn(canceledInput, 'click').mockImplementation(() => undefined)

    fireEvent.click(canceled.getByRole('button', { name: 'File upload' }))
    expect(canceledClick).not.toHaveBeenCalled()
    canceledClick.mockRestore()

    const readOnly = render(() => <FileUpload readOnly />)
    const readOnlyInput = getFileInput(readOnly.container)
    const readOnlyClick = vi.spyOn(readOnlyInput, 'click').mockImplementation(() => undefined)
    const readOnlyControl = readOnly.getByRole('button', { name: 'File upload' })

    fireEvent.click(readOnlyControl)
    fireEvent.keyDown(readOnlyControl, { key: 'Enter' })
    expect(readOnlyClick).not.toHaveBeenCalled()
    readOnlyClick.mockRestore()
  })

  it('renders base attributes and text', () => {
    const screen = render(() => (
      <FileUpload
        id="upload-input"
        name="attachments"
        accept="image/*"
        multiple
        required
        disabled
        label="Upload files"
        description="PNG, JPG up to 2MB"
      />
    ))

    const input = getFileInput(screen.container)

    expect(input.getAttribute('id')).toBe('upload-input')
    expect(input.getAttribute('name')).toBe('attachments')
    expect(input.getAttribute('accept')).toBe('image/*')
    expect(input.multiple).toBe(true)
    expect(input.required).toBe(true)
    expect(input.disabled).toBe(true)
    expect(screen.getByText('Upload files')).not.toBeNull()
    expect(screen.getByText('PNG, JPG up to 2MB')).not.toBeNull()
  })

  it.each([true, false])(
    'keeps the visible picker as the only focus and validation target (dropzone=%s)',
    async (dropzone) => {
      const screen = render(() => <FileUpload dropzone={dropzone} required label="Attachments" />)
      const control = screen.getByRole('button', { name: 'Attachments' })
      const input = getFileInput(screen.container)

      expect(control.tabIndex).toBe(0)
      expect(input.tabIndex).toBe(-1)
      expect(input.getAttribute('aria-hidden')).toBe('true')

      fireEvent.invalid(input)

      expect(document.activeElement).toBe(control)
      expect(control.getAttribute('aria-invalid')).toBe('true')
      expect(control.getAttribute('data-invalid')).toBe('')

      await setInputFiles(input, [createFile('attachment.txt')])

      expect(control.hasAttribute('aria-invalid')).toBe(false)
      expect(control.hasAttribute('data-invalid')).toBe(false)
    },
  )

  it('single mode emits File | null', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <FileUpload onValueChange={onValueChange} />)
    const input = getFileInput(screen.container)

    const first = createFile('first.txt')
    await setInputFiles(input, [first])

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(first)
    expect(screen.container.querySelectorAll('[data-slot="file-upload-file"]').length).toBe(1)
  })

  it('multiple mode appends files and emits File[]', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <FileUpload multiple onValueChange={onValueChange} />)
    const input = getFileInput(screen.container)

    const first = createFile('first.txt')
    const second = createFile('second.txt')

    await setInputFiles(input, [first])
    await setInputFiles(input, [second])

    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(onValueChange).toHaveBeenLastCalledWith([first, second])
    expect(screen.container.querySelectorAll('[data-slot="file-upload-file"]').length).toBe(2)
  })

  it('dropzone flow accepts files when enabled', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <FileUpload multiple dropzone onValueChange={onValueChange} />)
    const base = screen.container.querySelector('[data-slot="file-upload-control"]') as HTMLElement
    const file = createFile('drop.txt')

    await dropFiles(base, [file])

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith([file])
  })

  it('variant="button" still accepts dropped files', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <FileUpload multiple variant="button" onValueChange={onValueChange} />
    ))
    const base = screen.container.querySelector('[data-slot="file-upload-control"]') as HTMLElement
    const file = createFile('drop-button.txt')

    await dropFiles(base, [file])

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith([file])
  })

  it('dropzone=false does not process drop files or mark dragging', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <FileUpload multiple dropzone={false} onValueChange={onValueChange} />
    ))
    const base = screen.container.querySelector('[data-slot="file-upload-control"]') as HTMLElement
    const file = createFile('drop-disabled.txt')

    await dropFiles(base, [file])

    expect(onValueChange).not.toHaveBeenCalled()
    expect(base.hasAttribute('data-dragging')).toBe(false)
    expect(screen.container.querySelector('[data-slot="file-upload-file"]')).toBeNull()
  })

  it('marks the dropzone as dragging while files are dragged over it', async () => {
    const screen = render(() => <FileUpload dropzone />)
    const base = screen.container.querySelector('[data-slot="file-upload-control"]') as HTMLElement

    fireEvent.dragOver(base, {
      dataTransfer: {
        files: [],
        items: [{ kind: 'file' }],
        types: ['Files'],
        dropEffect: 'none',
      },
    })

    await waitFor(() => {
      expect(base.getAttribute('data-dragging')).toBe('')
    })
  })

  it('remove file updates list and emitted value for multiple mode', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <FileUpload multiple onValueChange={onValueChange} />)
    const input = getFileInput(screen.container)

    const first = createFile('first.txt')
    const second = createFile('second.txt')
    await setInputFiles(input, [first, second])

    let removeButtons = screen.container.querySelectorAll('[data-slot="file-upload-file-remove"]')
    expect(removeButtons.length).toBe(2)

    fireEvent.click(removeButtons[0]!)
    expect(onValueChange).toHaveBeenLastCalledWith([second])

    removeButtons = screen.container.querySelectorAll('[data-slot="file-upload-file-remove"]')
    fireEvent.click(removeButtons[0]!)
    expect(onValueChange).toHaveBeenLastCalledWith([])
    expect(screen.container.querySelectorAll('[data-slot="file-upload-file"]').length).toBe(0)
  })

  it('remove file emits null in single mode', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <FileUpload onValueChange={onValueChange} />)
    const input = getFileInput(screen.container)
    const file = createFile('single.txt')

    await setInputFiles(input, [file])

    const removeButton = screen.container.querySelector(
      '[data-slot="file-upload-file-remove"]',
    ) as HTMLElement
    fireEvent.click(removeButton)

    expect(onValueChange).toHaveBeenNthCalledWith(1, file)
    expect(onValueChange).toHaveBeenNthCalledWith(2, null)
  })

  it('renders brace-ui list parts with their roles, formatted size and preview image', async () => {
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => 'blob:parts-image')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)

    try {
      const screen = render(() => <FileUpload multiple />)
      const image = createFile('image.png', 'image/png', 'x'.repeat(1536))
      const text = createFile('note.txt', 'text/plain', 'abc')

      await setInputFiles(getFileInput(screen.container), [image, text])

      const list = screen.container.querySelector('[data-slot="file-upload-files"]')!
      expect(list.getAttribute('role')).toBe('list')
      const items = list.querySelectorAll('[data-slot="file-upload-file"]')
      expect(items).toHaveLength(2)
      expect(items[0]!.getAttribute('role')).toBe('listitem')
      const previews = list.querySelectorAll('[data-slot="file-upload-file-preview"]')
      expect(previews[0]!.hasAttribute('data-image')).toBe(true)
      expect(previews[0]!.querySelector('img')?.getAttribute('src')).toBe('blob:parts-image')
      expect(previews[1]!.hasAttribute('data-fallback')).toBe(true)
      const sizes = list.querySelectorAll('[data-slot="file-upload-file-size"]')
      expect(sizes[0]!.textContent).toBe('1.5 KB')
      expect(sizes[1]!.textContent).toBe('3 B')
      expect(list.querySelector('[data-slot="file-upload-file-name"]')!.textContent).toBe(
        'image.png',
      )
    } finally {
      createObjectURL.mockRestore()
      revokeObjectURL.mockRestore()
    }
  })

  it('preview creates and revokes object URL for image files', async () => {
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => 'blob:preview-image')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)

    try {
      const screen = render(() => <FileUpload multiple />)
      const input = getFileInput(screen.container)
      const image = createFile('image.png', 'image/png', 'img')
      const text = createFile('note.txt', 'text/plain')

      await setInputFiles(input, [image, text])

      expect(createObjectURL).toHaveBeenCalledTimes(1)
      expect(screen.container.querySelector('[data-slot="file-upload-files"]')).not.toBeNull()

      const removeButtons = screen.container.querySelectorAll(
        '[data-slot="file-upload-file-remove"]',
      )
      fireEvent.click(removeButtons[0]!)

      await waitFor(() => {
        expect(revokeObjectURL).toHaveBeenCalled()
      })
    } finally {
      createObjectURL.mockRestore()
      revokeObjectURL.mockRestore()
    }
  })

  it('passes previewUrl to itemRender for image files and revokes it on removal', async () => {
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => 'blob:item-render')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)

    try {
      const screen = render(() => (
        <FileUpload
          multiple
          itemRender={(item) => (
            <div role="listitem" data-testid="entry" data-preview={item.previewUrl ?? 'none'}>
              {item.file.name}
              <button type="button" onClick={item.remove}>
                remove
              </button>
            </div>
          )}
        />
      ))
      await setInputFiles(getFileInput(screen.container), [
        createFile('image.png', 'image/png', 'img'),
        createFile('note.txt', 'text/plain'),
      ])

      const entries = screen.getAllByTestId('entry')
      expect(entries[0]!.getAttribute('data-preview')).toBe('blob:item-render')
      expect(entries[1]!.getAttribute('data-preview')).toBe('none')
      expect(createObjectURL).toHaveBeenCalledTimes(1)

      fireEvent.click(entries[0]!.querySelector('button')!)
      await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:item-render'))
    } finally {
      createObjectURL.mockRestore()
      revokeObjectURL.mockRestore()
    }
  })

  it('keeps the previewUrl alive when the computation that first read it re-runs', async () => {
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => `blob:preview-${createObjectURL.mock.calls.length}`)
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const [tick, setTick] = createSignal(0)

    try {
      const screen = render(() => (
        <FileUpload
          itemRender={(item) => {
            const reader = createMemo(() => {
              tick()
              return item.previewUrl
            })
            return <div data-testid="entry" data-preview={reader() ?? 'none'} />
          }}
        />
      ))
      await setInputFiles(getFileInput(screen.container), [
        createFile('image.png', 'image/png', 'img'),
      ])
      expect(screen.getByTestId('entry').getAttribute('data-preview')).toBe('blob:preview-1')

      flush(() => setTick(1))
      expect(revokeObjectURL).not.toHaveBeenCalled()
      expect(createObjectURL).toHaveBeenCalledTimes(1)
      expect(screen.getByTestId('entry').getAttribute('data-preview')).toBe('blob:preview-1')

      screen.unmount()
      await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview-1'))
    } finally {
      createObjectURL.mockRestore()
      revokeObjectURL.mockRestore()
    }
  })

  it('fileList=false hides the file list but keeps the selected value', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <FileUpload fileList={false} onValueChange={onValueChange} />)
    const input = getFileInput(screen.container)
    const file = createFile('file.txt')

    await setInputFiles(input, [file])

    expect(onValueChange).toHaveBeenLastCalledWith(file)
    expect(screen.container.querySelector('[data-slot="file-upload-files"]')).toBeNull()
    expect(screen.container.querySelector('[data-slot="file-upload-file"]')).toBeNull()
  })

  it('creates preview URLs only while previews are mounted and revokes each URL once', async () => {
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => 'blob:preview-image')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const [fileList, setFileList] = createSignal(false)

    try {
      const screen = render(() => <FileUpload fileList={fileList()} />)
      const image = createFile('image.png', 'image/png', 'img')

      await setInputFiles(getFileInput(screen.container), [image])
      expect(createObjectURL).not.toHaveBeenCalled()

      flush(() => setFileList(true))
      await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1))

      flush(() => setFileList(false))
      await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledTimes(1))

      screen.unmount()
      expect(revokeObjectURL).toHaveBeenCalledTimes(1)
    } finally {
      createObjectURL.mockRestore()
      revokeObjectURL.mockRestore()
    }
  })

  it('does not create a preview URL for a rejected image', async () => {
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => 'blob:rejected-image')

    try {
      const screen = render(() => <FileUpload accept="text/plain" />)

      await setInputFiles(getFileInput(screen.container), [
        createFile('image.png', 'image/png', 'img'),
      ])

      expect(createObjectURL).not.toHaveBeenCalled()
      expect(screen.container.querySelector('[data-slot="file-upload-file"]')).toBeNull()
    } finally {
      createObjectURL.mockRestore()
    }
  })

  it('replaces preview URL ownership and cleans the remaining URL on unmount', async () => {
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation((value) => `blob:${(value as File).name}`)
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)

    try {
      const screen = render(() => <FileUpload />)
      const input = getFileInput(screen.container)

      await setInputFiles(input, [createFile('first.png', 'image/png', 'first')])
      await setInputFiles(input, [createFile('second.png', 'image/png', 'second')])

      expect(createObjectURL).toHaveBeenCalledTimes(2)
      expect(revokeObjectURL).toHaveBeenCalledTimes(1)
      expect(revokeObjectURL).toHaveBeenNthCalledWith(1, 'blob:first.png')

      screen.unmount()
      expect(revokeObjectURL).toHaveBeenCalledTimes(2)
      expect(revokeObjectURL).toHaveBeenNthCalledWith(2, 'blob:second.png')
    } finally {
      createObjectURL.mockRestore()
      revokeObjectURL.mockRestore()
    }
  })

  it('ignores non-file drags, sets copy effect for files, and ignores nested dragleave', async () => {
    const screen = render(() => <FileUpload />)
    const control = screen.getByRole('button', { name: 'File upload' })
    const nonFileTransfer = {
      files: [],
      items: [],
      types: ['text/plain'],
      dropEffect: 'none',
    }
    const fileTransfer = {
      files: [],
      items: [{ kind: 'file' }],
      types: ['Files'],
      dropEffect: 'none',
    }

    fireEvent.dragOver(control, { dataTransfer: nonFileTransfer })
    expect(control.getAttribute('data-dragging')).toBeNull()
    expect(nonFileTransfer.dropEffect).toBe('none')

    fireEvent.dragEnter(control, { dataTransfer: fileTransfer })
    fireEvent.dragOver(control, { dataTransfer: fileTransfer })
    expect(control.getAttribute('data-dragging')).toBe('')
    expect(fileTransfer.dropEffect).toBe('copy')

    const nestedLeave = new Event('dragleave', { bubbles: true, cancelable: true })
    Object.defineProperty(nestedLeave, 'relatedTarget', {
      value: control.querySelector('[data-slot="file-upload-wrapper"]'),
    })
    fireEvent(control, nestedLeave)
    expect(control.getAttribute('data-dragging')).toBe('')

    fireEvent.dragLeave(control, { dataTransfer: fileTransfer, relatedTarget: document.body })
    expect(control.getAttribute('data-dragging')).toBeNull()
  })

  it('respects canceled drag handlers and does not process non-file drops', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <FileUpload
        onValueChange={onValueChange}
        onDragOver={(event) =>
          (event as DragEvent & { preventBaseUIHandler?: () => void }).preventBaseUIHandler?.()
        }
      />
    ))
    const control = screen.getByRole('button', { name: 'File upload' })
    const fileTransfer = {
      files: [createFile('blocked.txt')],
      items: [{ kind: 'file' }],
      types: ['Files'],
      dropEffect: 'none',
    }

    fireEvent.dragOver(control, { dataTransfer: fileTransfer })
    expect(control.getAttribute('data-dragging')).toBeNull()
    expect(fileTransfer.dropEffect).toBe('none')

    fireEvent.drop(control, {
      dataTransfer: { files: [], items: [], types: ['text/plain'], dropEffect: 'none' },
    })
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it('clears hidden input and supports selecting same file again after remove', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => <FileUpload onValueChange={onValueChange} />)
    const input = getFileInput(screen.container)
    const file = createFile('repeat.txt')

    await setInputFiles(input, [file])
    fireEvent.click(
      screen.container.querySelector('[data-slot="file-upload-file-remove"]') as HTMLElement,
    )
    await setInputFiles(input, [file])

    expect(onValueChange).toHaveBeenCalledTimes(3)
    expect(onValueChange).toHaveBeenNthCalledWith(1, file)
    expect(onValueChange).toHaveBeenNthCalledWith(2, null)
    expect(onValueChange).toHaveBeenNthCalledWith(3, file)
  })

  it('applies class overrides for root and file slots', async () => {
    const screen = render(() => (
      <FileUpload multiple classes={{ root: 'root-override', file: 'file-override' }} />
    ))
    const input = getFileInput(screen.container)

    await setInputFiles(input, [createFile('styled.txt')])

    const root = screen.container.querySelector('[data-slot="file-upload"]')
    const file = screen.container.querySelector('[data-slot="file-upload-file"]')

    expect(root?.classList.contains('root-override')).toBe(true)
    expect(file?.classList.contains('file-override')).toBe(true)
  })

  it('applies style overrides for root and file slots', async () => {
    const screen = render(() => (
      <FileUpload multiple styles={{ root: { width: '200px' }, file: { width: '200px' } }} />
    ))
    const input = getFileInput(screen.container)

    await setInputFiles(input, [createFile('styled.txt')])

    const root = screen.container.querySelector<HTMLElement>('[data-slot="file-upload"]')
    const file = screen.container.querySelector<HTMLElement>('[data-slot="file-upload-file"]')

    expect(root?.style.width).toBe('200px')
    expect(file?.style.width).toBe('200px')
  })

  it('accepts maxFiles only in multiple mode at the type level', () => {
    const check = (multiple: boolean) => (
      <>
        <FileUpload multiple maxFiles={2} />
        <FileUpload multiple={multiple} maxFiles={2} />
        {/* @ts-expect-error maxFiles requires multiple. */}
        <FileUpload maxFiles={2} />
        {/* @ts-expect-error maxFiles requires multiple. */}
        <FileUpload multiple={false} maxFiles={2} />
      </>
    )
    expect(check).toBeTypeOf('function')
  })

  it('calls onValueInvalid when files are rejected', async () => {
    const onValueInvalid = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <FileUpload multiple maxFiles={1} onValueInvalid={onValueInvalid} />
    ))
    const input = getFileInput(screen.container)

    await setInputFiles(input, [createFile('a.txt'), createFile('b.txt')])

    expect(onValueInvalid).toHaveBeenCalledTimes(1)
  })

  it('rejects files smaller than minSize', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const onValueInvalid = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <FileUpload
        multiple
        minSize={4}
        onValueChange={onValueChange}
        onValueInvalid={onValueInvalid}
      />
    ))
    const input = getFileInput(screen.container)
    const small = createFile('small.txt', 'text/plain', 'abc')
    const valid = createFile('valid.txt', 'text/plain', 'abcd')

    await setInputFiles(input, [small, valid])

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith([valid])
    expect(onValueInvalid).toHaveBeenCalledWith({
      rejections: [{ file: small, reasons: ['rangeUnderflow'] }],
    })
  })

  it('rejects files larger than maxSize', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const onValueInvalid = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <FileUpload
        multiple
        maxSize={4}
        onValueChange={onValueChange}
        onValueInvalid={onValueInvalid}
      />
    ))
    const input = getFileInput(screen.container)
    const valid = createFile('valid.txt', 'text/plain', 'abcd')
    const large = createFile('large.txt', 'text/plain', 'abcde')

    await setInputFiles(input, [valid, large])

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith([valid])
    expect(onValueInvalid).toHaveBeenCalledWith({
      rejections: [{ file: large, reasons: ['rangeOverflow'] }],
    })
  })

  it('rejects duplicate files from the same batch and existing list', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const onValueInvalid = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <FileUpload multiple onValueChange={onValueChange} onValueInvalid={onValueInvalid} />
    ))
    const input = getFileInput(screen.container)
    const first = createFile('same.txt', 'text/plain', 'content', 100)
    const duplicateInBatch = createFile('same.txt', 'text/plain', 'content', 100)
    const duplicateExisting = createFile('same.txt', 'text/plain', 'content', 100)

    await setInputFiles(input, [first, duplicateInBatch])
    await setInputFiles(input, [duplicateExisting])

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith([first])
    expect(onValueInvalid).toHaveBeenNthCalledWith(1, {
      rejections: [{ file: duplicateInBatch, reasons: ['duplicate'] }],
    })
    expect(onValueInvalid).toHaveBeenNthCalledWith(2, {
      rejections: [{ file: duplicateExisting, reasons: ['duplicate'] }],
    })
  })

  it('keeps accepted type and maxFiles rejection behavior', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const onValueInvalid = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <FileUpload
        multiple
        fileList={false}
        accept="image/*"
        maxFiles={1}
        onValueChange={onValueChange}
        onValueInvalid={onValueInvalid}
      />
    ))
    const input = getFileInput(screen.container)
    const image = createFile('image.png', 'image/png', 'img')
    const text = createFile('note.txt', 'text/plain', 'text')
    const extra = createFile('extra.png', 'image/png', 'extra')

    await setInputFiles(input, [image, text, extra])

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith([image])
    expect(onValueInvalid).toHaveBeenCalledWith({
      rejections: [
        { file: text, reasons: ['typeMismatch'] },
        { file: extra, reasons: ['tooLong'] },
      ],
    })
  })

  it('reports the first failed check per file and keeps one file in single mode', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const onValueInvalid = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <FileUpload
        accept="image/*"
        maxSize={2}
        onValueChange={onValueChange}
        onValueInvalid={onValueInvalid}
      />
    ))
    const invalid = createFile('note.txt', 'text/plain', 'large')
    const first = createFile('first.png', 'image/png', 'ok')
    const second = createFile('second.png', 'image/png', 'ok')

    await setInputFiles(getFileInput(screen.container), [invalid, first, second])

    expect(onValueChange).toHaveBeenCalledWith(first)
    expect(onValueInvalid).toHaveBeenCalledWith({
      rejections: [
        // brace-ui stops at the first failed check, so the size overflow is not reported.
        { file: invalid, reasons: ['typeMismatch'] },
        { file: second, reasons: ['tooLong'] },
      ],
    })
  })

  it('clears files, previews, and form value on native reset without emitting a callback', async () => {
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => 'blob:reset-image')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const onValueChange = vi.fn<(...args: Array<any>) => void>()

    try {
      const screen = render(() => (
        <form>
          <FileUpload name="attachment" onValueChange={onValueChange} />
        </form>
      ))
      const form = screen.container.querySelector('form') as HTMLFormElement
      const image = createFile('image.png', 'image/png', 'img')

      await setInputFiles(getFileInput(screen.container), [image])
      expect(screen.container.querySelector('[data-slot="file-upload-file"]')).not.toBeNull()

      form.reset()

      await waitFor(() => {
        expect(screen.container.querySelector('[data-slot="file-upload-file"]')).toBeNull()
        expect(revokeObjectURL).toHaveBeenCalledTimes(1)
      })
      expect(onValueChange).toHaveBeenCalledTimes(1)

      screen.unmount()
      expect(revokeObjectURL).toHaveBeenCalledTimes(1)
    } finally {
      createObjectURL.mockRestore()
      revokeObjectURL.mockRestore()
    }
  })

  it('synchronizes accepted files and reset state with Field submission', async () => {
    const onSubmit = vi.fn<(...args: Array<any>) => void>()
    const { screen } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({ attachment: v.any() }),
          initialInput: { attachment: null },
        }),
      (form) => (
        <form.Form onSubmit={onSubmit}>
          <form.Field name="attachment" label="Attachment">
            <FileUpload />
          </form.Field>
        </form.Form>
      ),
    )
    const formElement = screen.container.querySelector('form') as HTMLFormElement
    const file = createFile('attachment.txt')

    await setInputFiles(getFileInput(screen.container), [file])
    fireEvent.submit(formElement)
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({ attachment: file })

    formElement.reset()
    await waitFor(() =>
      expect(screen.container.querySelector('[data-slot="file-upload-file"]')).toBeNull(),
    )
    fireEvent.submit(formElement)
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2))
    expect(onSubmit.mock.calls[1]?.[0]).toEqual({ attachment: null })
  })

  it('uses the visible picker for Field validation focus and feedback', async () => {
    const { screen } = renderWithOwner(
      () =>
        createForm({
          schema: v.object({
            attachment: v.pipe(
              v.any(),
              v.check((value) => value instanceof File, 'Choose an attachment.'),
            ),
          }),
          initialInput: { attachment: null },
        }),
      (form) => (
        <form.Form>
          <form.Field name="attachment" label="Attachment">
            <FileUpload />
          </form.Field>
        </form.Form>
      ),
    )
    const formElement = screen.container.querySelector('form')!
    const control = screen.getByRole('button', { name: 'Attachment' })
    const input = getFileInput(screen.container)

    fireEvent.submit(formElement)

    await waitFor(() => expect(screen.getByText('Choose an attachment.')).not.toBeNull())
    expect(document.activeElement).toBe(control)
    expect(control.getAttribute('aria-invalid')).toBe('true')
    expect(control.getAttribute('data-invalid')).toBe('')
    expect(input.getAttribute('aria-hidden')).toBe('true')
  })

  it('provides a fallback accessible name and links label and description', () => {
    const unnamed = render(() => <FileUpload />)
    expect(unnamed.getByRole('button', { name: 'File upload' })).not.toBeNull()
    unnamed.unmount()

    const named = render(() => <FileUpload label="Attachments" description="PDF files only" />)
    const control = named.getByRole('button', { name: 'Attachments' })
    const label = named.getByText('Attachments')
    const description = named.getByText('PDF files only')

    expect(control.getAttribute('aria-labelledby')).toBe(label.id)
    expect(control.getAttribute('aria-describedby')).toContain(description.id)
  })

  it.each([
    { dropzone: true, override: undefined, locked: true },
    { dropzone: false, override: undefined, locked: true },
    { dropzone: true, override: false, locked: false },
    { dropzone: false, override: false, locked: false },
  ])(
    'resolves reactive Field readonly and explicit overrides ($dropzone, $override)',
    async ({ dropzone, override, locked }) => {
      const [readOnly, setReadOnly] = createSignal(true)
      const onValueChange = vi.fn<(...args: Array<any>) => void>()
      const initial = createFile('initial.txt')
      const screen = render(() => (
        <Field readOnly={readOnly()}>
          <FileUpload
            multiple
            dropzone={dropzone}
            readOnly={override}
            defaultValue={[initial]}
            onValueChange={onValueChange}
          />
        </Field>
      ))
      const input = getFileInput(screen.container)
      const control = screen.getByRole('button', { name: 'File upload' })
      const inputClick = vi.spyOn(input, 'click').mockImplementation(() => undefined)
      const root = screen.container.querySelector('[data-slot="file-upload"]')!
      const removal = screen.getByRole<HTMLButtonElement>('button', {
        name: 'Remove initial.txt',
      })

      expect(control.getAttribute('aria-readonly')).toBe(locked ? 'true' : null)
      expect(root.hasAttribute('data-readonly')).toBe(locked)
      expect(input.readOnly).toBe(locked)
      expect(removal.disabled).toBe(locked)
      fireEvent.click(control)
      if (dropzone) {
        fireEvent.keyDown(control, { key: 'Enter' })
        fireEvent.keyDown(control, { key: ' ' })
        await dropFiles(control, [createFile('dropped.txt')])
      }
      await setInputFiles(input, [createFile('picked.txt')])
      // Enter and Space reach the picker through native button activation (a `click`), which
      // jsdom does not synthesize, so only the explicit click counts here.
      expect(inputClick).toHaveBeenCalledTimes(locked ? 0 : 1)
      if (locked) {
        fireEvent.click(removal)
      }
      const lastFiles = (onValueChange.mock.lastCall?.[0] as Array<File> | undefined) ?? []
      expect(onValueChange.mock.calls.length > 0).toBe(!locked)
      expect(lastFiles.includes(initial)).toBe(!locked)
      expect(lastFiles.some((file) => file.name === 'picked.txt')).toBe(!locked)
      expect(screen.container.querySelectorAll('[data-slot="file-upload-file"]')).toHaveLength(
        locked ? 1 : dropzone ? 3 : 2,
      )

      flush(() => setReadOnly(false))
      expect(control.hasAttribute('aria-readonly')).toBe(false)
      expect(root.hasAttribute('data-readonly')).toBe(false)
      expect(input.readOnly).toBe(false)
      expect(removal.disabled).toBe(false)
      inputClick.mockClear()
      fireEvent.click(control)
      expect(inputClick).toHaveBeenCalledTimes(1)
      onValueChange.mockClear()
      fireEvent.click(removal)
      expect(inputClick).toHaveBeenCalledTimes(1)
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('button', { name: 'Remove initial.txt' })).toBeNull()
      flush(() => setReadOnly(true))
      expect(control.getAttribute('aria-readonly')).toBe(locked ? 'true' : null)
      inputClick.mockRestore()
    },
  )

  it('readOnly keeps selected files and disables removal', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const [readOnly, setReadOnly] = createSignal(false)
    const screen = render(() => (
      <FileUpload multiple readOnly={readOnly()} onValueChange={onValueChange} />
    ))
    const input = getFileInput(screen.container)

    await setInputFiles(input, [createFile('locked.txt')])

    flush(() => setReadOnly(true))

    await waitFor(() => {
      expect(
        screen.container.querySelector<HTMLButtonElement>('[data-slot="file-upload-file-remove"]')
          ?.disabled,
      ).toBe(true)
    })

    fireEvent.click(
      screen.container.querySelector('[data-slot="file-upload-file-remove"]') as HTMLElement,
    )
    await dropFiles(screen.getByRole('button', { name: 'File upload' }), [
      createFile('drop-blocked.txt'),
    ])
    await setInputFiles(input, [createFile('picker-blocked.txt')])

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(screen.container.querySelectorAll('[data-slot="file-upload-file"]').length).toBe(1)
    expect(
      screen.container.querySelector('[data-slot="file-upload"]')?.getAttribute('data-readonly'),
    ).toBe('')
  })

  it('supports custom itemRender renderer', () => {
    const file = createFile('custom.png', 'image/png')
    const screen = render(() => (
      <FileUpload
        defaultValue={[file]}
        multiple
        itemRender={(props) => (
          <li data-testid="custom-file-item">
            <span>Name: {props.file.name}</span>
            <button type="button" onClick={props.remove}>
              Custom Remove
            </button>
          </li>
        )}
      />
    ))

    expect(screen.getByTestId('custom-file-item')).not.toBeNull()
    expect(screen.getByText('Name: custom.png')).not.toBeNull()

    fireEvent.click(screen.getByText('Custom Remove'))
    expect(screen.queryByTestId('custom-file-item')).toBeNull()
  })
})
