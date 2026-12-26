import type { DefineDataAttributes } from '../../../theme/style-contract'

export interface DialogShellStyleSlot<T = unknown> {
  overlay?: T
  content?: T
}

export type DialogShellDataAttributes = DefineDataAttributes<
  keyof DialogShellStyleSlot,
  {
    overlay: 'closed' | 'expanded' | 'transition'
    content: 'closed' | 'expanded' | 'transition'
  }
>

/** Default backdrop classes for modal overlays. */
export const DIALOG_OVERLAY_CLASS =
  'bg-backdrop inset-0 fixed z-floating motion-reduce:animate-none supports-[backdrop-filter]:backdrop-blur-[4px] data-transition:data-closed:(animate-mo-exit exit-opacity-0) data-transition:data-expanded:(animate-mo-enter enter-opacity-0)'

/** Scroll container that lets a tall `scrollable` Dialog panel scroll inside the backdrop. */
export const DIALOG_VIEWPORT_CLASS = 'p-4 size-full overflow-y-auto'

/** Default transition classes for modal content. */
export const DIALOG_CONTENT_BASE_CLASS =
  'text-popover-foreground outline-none rounded-xl bg-popover w-full shadow-overlay z-floating motion-reduce:animate-none data-transition:data-closed:(animate-mo-exit exit-opacity-0 exit-scale-95) data-transition:data-expanded:(animate-mo-enter enter-opacity-0 enter-scale-95)'

export const DIALOG_CONTENT_FRAME_CLASS =
  'border border-border flex flex-col max-w-lg w-[calc(100vw-2rem)]'

const DIALOG_CONTENT_CENTERED_CLASS = 'm-auto h-fit inset-0 fixed'

export const DIALOG_CONTENT_DEFAULT_CLASS = `${DIALOG_CONTENT_FRAME_CLASS}  ${DIALOG_CONTENT_CENTERED_CLASS} max-h-[calc(100dvh-2rem)] overflow-hidden sm:max-h-[calc(100dvh-4rem)]`
