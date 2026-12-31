import type { JSX } from '@solidjs/web'

import type { BaseProps, ValidComponent } from '../../../shared/types'

import { isHTMLElement } from './dom'
export interface OverlayTriggerBase<T extends ValidComponent = 'button'> {
  /** Element or component to render as. */
  as?: T
  /** Whether this trigger is disabled. */
  disabled?: boolean
  /** Trigger label and visual content. */
  children?: JSX.Element
}

export type OverlayTriggerComponentProps<T extends ValidComponent = 'button'> = BaseProps<
  T,
  OverlayTriggerBase<T>,
  never,
  never,
  never,
  'button'
>

export interface OverlayCloseBase<T extends ValidComponent = 'button'> {
  /** Element or component to render as. */
  as?: T
  /** Whether this close control is disabled; pressing it then leaves the overlay open. */
  disabled?: boolean
  /** Label or icon of the close control. */
  children?: JSX.Element
}

export type OverlayCloseComponentProps<T extends ValidComponent = 'button'> = BaseProps<
  T,
  OverlayCloseBase<T>,
  never,
  never,
  never,
  'button'
>

export function validateOverlayTrigger(
  element: HTMLElement | undefined,
  overlayName: string,
): void {
  if (isHTMLElement(element)) {
    return
  }

  throw new Error(
    `${overlayName} trigger render prop must forward the provided props to a single HTMLElement root.`,
  )
}
