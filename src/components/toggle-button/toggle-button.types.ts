import type { JSX } from '@solidjs/web'
import type { Component } from 'solid-js'

import type { BaseProps, ValidComponent } from '../../shared/types'
import type { SlotClassValue, SlotStyleValue } from '../../theme/style-types'
import type { ButtonT } from '../button'

import type { ToggleButtonStyleSlot, ToggleButtonStyleVariants } from './toggle-button.style-types'
export namespace ToggleButtonT {
  export type Kind = 'single'
  export type Slot<T = unknown> = ToggleButtonStyleSlot<T>
  export type Variants = ToggleButtonStyleVariants
  export type Classes = Slot<SlotClassValue>
  export type Styles = Slot<SlotStyleValue>

  export interface ChildrenRenderProps {
    /** Whether the button is currently pressed. */
    pressed: boolean
    /** Whether the button is currently in loading state. */
    loading: boolean
  }

  export type Base<T extends ValidComponent = 'button'> = Omit<ButtonT.Base<T>, 'children'> & {
    /** Controlled pressed state. Leave it `undefined` for uncontrolled usage; when set, clicks only call `onPressedChange` and the button follows what you pass back. */
    pressed?: boolean
    /** Initial uncontrolled toggle state. @default false */
    defaultPressed?: boolean
    /**
     * Called with the new pressed state when the user activates the button, unless an `onClick`
     * handler calls `event.preventBaseUIHandler()`. It does not fire for programmatic changes to `pressed`.
     */
    onPressedChange?: (pressed: boolean) => void
    /**
     * Content or render function receiving reactive toggle and loading states.
     * A render function must declare its parameter, even when unused. A zero-argument
     * function is called as an accessor and is not mounted as a component.
     */
    children?: JSX.Element | Component<ChildrenRenderProps>
    /** Pressed semantics are owned by the component. */
    'aria-pressed'?: never
  }

  export type Props<T extends ValidComponent = 'button'> = BaseProps<
    T,
    Base<T>,
    Variants,
    Classes,
    Styles,
    'button'
  >
}

export type ToggleButtonProps<T extends ValidComponent = 'button'> = ToggleButtonT.Props<T>
