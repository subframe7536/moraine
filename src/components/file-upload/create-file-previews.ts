import { isServer } from '@solidjs/web'
import type { Accessor } from 'solid-js'
import { createEffect, createSignal, onSettled } from 'solid-js'

function isImageFile(file: File): boolean {
  return file.type.toLowerCase().startsWith('image/')
}

function createObjectUrl(file: File): string | undefined {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return undefined
  }
  return URL.createObjectURL(file)
}

function revokeObjectUrl(url: string): void {
  if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(url)
  }
}

export function createFilePreviews(options: {
  files: Accessor<Array<File>>
  enabled: Accessor<boolean>
}): Accessor<Map<File, string>> {
  const [previewUrls, setPreviewUrls] = createSignal<Map<File, string>>(new Map())
  let activeUrls = new Map<File, string>()

  createEffect(
    () => [options.files(), options.enabled()] as const,
    ([files, previewsEnabled]) => {
      if (isServer) {
        return
      }

      let changed = false
      const next = new Map(activeUrls)

      for (const [file, url] of activeUrls.entries()) {
        if (!previewsEnabled || !files.includes(file) || !isImageFile(file)) {
          revokeObjectUrl(url)
          next.delete(file)
          changed = true
        }
      }

      if (previewsEnabled) {
        for (const file of files) {
          if (!isImageFile(file) || next.has(file)) {
            continue
          }

          const url = createObjectUrl(file)
          if (url) {
            next.set(file, url)
            changed = true
          }
        }
      }

      if (changed) {
        activeUrls = next
        setPreviewUrls(next)
      }
    },
  )

  onSettled(() => () => {
    for (const url of activeUrls.values()) {
      revokeObjectUrl(url)
    }
    activeUrls.clear()
  })

  return previewUrls
}
