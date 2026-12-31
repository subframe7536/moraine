import { fireEvent, render } from '@solidjs/testing-library'
import type { JSX } from '@solidjs/web'
import { dynamic } from '@solidjs/web'
import { Button as UiButton } from 'brace-ui/button'
import type { ComponentProps } from 'solid-js'
import { Show, createSignal, flush, merge, omit, untrack } from 'solid-js'
import { describe, expect, vi, it } from 'vitest'

import { Button } from '../components/button'
import type { ButtonProps } from '../components/button'

import { createPolymorphicRoot } from './create-polymorphic-root'
import { omitUndefinedType } from './omit-undefined-type'
import type { ValidComponent } from './types'
import { callHandler } from './utils'
const NativeButton = (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...props} />
const NativeLink = (props: JSX.AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...props} />
const NativeSpan = (props: JSX.HTMLAttributes<HTMLSpanElement>) => <span {...props} />
const CancelingButton = (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button
    {...props}
    onClick={(event) => {
      event.preventDefault()
      callHandler(event, props.onClick)
    }}
  />
)

function Root(
  props: Omit<JSX.HTMLAttributes<HTMLElement>, 'ref'> & {
    as?: ValidComponent
    href?: string
    type?: string
    disabled?: boolean
    focusableWhenDisabled?: boolean
    ref?: (element: HTMLElement) => void
    onPress?: () => void
    bridgeClick?: boolean
  },
) {
  const rest = omit(
    props,
    'as',
    'disabled',
    'focusableWhenDisabled',
    'ref',
    'onPress',
    'bridgeClick',
  )
  const tag = () => props.as ?? 'button'
  const root = createPolymorphicRoot({
    tag,
    bridgeClick: untrack(() => props.bridgeClick),
    ref: () => props.ref,
  })
  const binding = root.bind(
    merge(rest, {
      onClick: (event: MouseEvent) => {
        const { defaultPrevented } = callHandler<MouseEvent>(
          event,
          (rest as { onClick?: JSX.EventHandlerUnion<HTMLElement, MouseEvent> }).onClick,
        )
        if (!defaultPrevented) {
          props.onPress?.()
        }
      },
    }),
  ) as unknown as ComponentProps<typeof UiButton>
  const isNative = () => tag() === 'button'
  const RootEl = dynamic(tag)
  return (
    <UiButton
      disabled={Boolean(props.disabled)}
      focusableWhenDisabled={Boolean(props.focusableWhenDisabled)}
      nativeButton={isNative()}
      render={
        isNative()
          ? undefined
          : (renderProps) => {
              const rootProps = omitUndefinedType(renderProps)
              return <RootEl {...rootProps} />
            }
      }
      {...binding}
    />
  )
}

describe('polymorphic root', () => {
  it.each([
    ['button', 'BUTTON', undefined],
    ['a', 'A', '/docs'],
    ['div', 'DIV', undefined],
    ['span', 'SPAN', undefined],
    [NativeButton, 'BUTTON', undefined],
    [NativeLink, 'A', '/docs'],
    [Button, 'BUTTON', undefined],
  ] as const)('applies brace-ui button semantics to %s roots and clicks once', (as, name, href) => {
    const press = vi.fn<(...args: Array<any>) => void>()
    const click = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Root as={as} href={href} onClick={click} onPress={press}>
        Action
      </Root>
    ))
    const element = screen.container.firstElementChild as HTMLElement
    expect(element.tagName).toBe(name)
    // brace-ui treats every root except the string tag `button` as non-native (role="button").
    expect(element.getAttribute('role')).toBe(as === 'button' ? null : 'button')
    expect(element.getAttribute('type')).toBe(as === 'button' || as === Button ? 'button' : null)
    fireEvent.click(element)
    expect(click).toHaveBeenCalledOnce()
    expect(press).toHaveBeenCalledOnce()
  })

  it('forwards refs on reactive root replacement and does not set undefined on unmount', () => {
    const [as, setAs] = createSignal<ValidComponent>(() => NativeButton)
    const ref = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Root as={as()} ref={ref}>
        Action
      </Root>
    ))
    const initial = screen.container.firstElementChild
    flush(() => setAs(() => NativeLink))
    const replacement = screen.container.firstElementChild
    expect(replacement).not.toBe(initial)
    expect(ref.mock.calls.map(([element]) => element)).toEqual([initial, replacement])
    screen.unmount()
    expect(ref).toHaveBeenCalledTimes(2)
  })

  it('disables a custom component root with aria-disabled because it is non-native', () => {
    const [disabled, setDisabled] = createSignal(true)
    const screen = render(() => (
      <Root as={NativeButton} disabled={disabled()}>
        Action
      </Root>
    ))
    const element = screen.getByRole<HTMLButtonElement>('button')
    expect(element.disabled).toBe(false)
    expect(element.getAttribute('aria-disabled')).toBe('true')
    flush(() => setDisabled(false))
    expect(element.hasAttribute('aria-disabled')).toBe(false)
    expect(screen.getByRole('button')).toBe(element)
  })

  it('keeps focusable disabled roots inert and preserves explicit attributes', () => {
    const press = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Root
        as={NativeButton}
        disabled
        focusableWhenDisabled
        type="submit"
        role="menuitem"
        tabindex={3}
        onPress={press}
      >
        Action
      </Root>
    ))
    const element = screen.getByRole<HTMLButtonElement>('menuitem')
    expect(element.type).toBe('submit')
    expect(element.tabIndex).toBe(3)
    expect(element.disabled).toBe(false)
    expect(element.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(element)
    fireEvent.keyDown(element, { key: 'Enter' })
    expect(press).not.toHaveBeenCalled()
  })

  it('runs consumers before activation and honors custom cancellation', () => {
    const press = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <>
        <Root as={CancelingButton} onPress={press}>
          Custom
        </Root>
        <Root
          as="div"
          onClick={(event) => event.preventDefault()}
          onKeyDown={(event) => event.preventDefault()}
          onPress={press}
        >
          Consumer
        </Root>
      </>
    ))
    fireEvent.click(screen.getByText('Custom'))
    fireEvent.click(screen.getByText('Consumer'))
    fireEvent.keyDown(screen.getByText('Consumer'), { key: 'Enter' })
    fireEvent.keyDown(screen.getByText('Consumer'), { key: ' ' })
    fireEvent.keyUp(screen.getByText('Consumer'), { key: ' ' })
    expect(press).not.toHaveBeenCalled()
  })

  it('activates non-native roots with Enter and Space independently', () => {
    const press = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Root as="span" onPress={press}>
        Action
      </Root>
    ))
    const element = screen.getByRole('button')
    fireEvent.keyDown(element, { key: 'Enter' })
    expect(press).toHaveBeenCalledOnce()
    fireEvent.keyDown(element, { key: ' ' })
    expect(press).toHaveBeenCalledOnce()
    fireEvent.keyUp(element, { key: ' ' })
    expect(press).toHaveBeenCalledTimes(2)
  })

  it.each(['button', NativeButton] as const)(
    'bridges adopted %s roots without duplicate clicks',
    (as) => {
      const iframe = document.createElement('iframe')
      document.body.append(iframe)
      const ownerDocument = iframe.contentDocument!
      const host = ownerDocument.createElement('div')
      ownerDocument.body.append(host)
      const press = vi.fn<(...args: Array<any>) => void>()
      const screen = render(
        () => (
          <Root as={as} onPress={press}>
            Foreign
          </Root>
        ),
        { container: host },
      )
      try {
        fireEvent.click(host.firstElementChild!)
        expect(press).toHaveBeenCalledOnce()
      } finally {
        screen.unmount()
        iframe.remove()
      }
    },
  )

  it('ignores clicks on a detached nested root and activates again once it returns', () => {
    const [visible, setVisible] = createSignal(true)
    const press = vi.fn<(...args: Array<any>) => void>()
    const ConditionalButton = (props: ButtonProps) => (
      <Show when={visible()}>
        <Button {...props} />
      </Show>
    )
    const screen = render(() => (
      <Root as={ConditionalButton} onPress={press} bridgeClick>
        Action
      </Root>
    ))
    const element = screen.getByRole('button')
    flush(() => setVisible(false))
    expect(element.isConnected).toBe(false)
    fireEvent.click(element)
    expect(press).not.toHaveBeenCalled()

    flush(() => setVisible(true))
    fireEvent.click(screen.getByRole('button'))
    expect(press).toHaveBeenCalledOnce()
  })

  it.each(['span', NativeSpan] as const)(
    'delegates the first keyboard event after adopting %s into an iframe',
    (as) => {
      const iframe = document.createElement('iframe')
      document.body.append(iframe)
      const ownerDocument = iframe.contentDocument!
      const press = vi.fn<(...args: Array<any>) => void>()
      const keyDown = vi.fn<(...args: Array<any>) => void>()
      const screen = render(() => (
        <Root as={as} onPress={press} onKeyDown={keyDown} bridgeClick>
          Action
        </Root>
      ))
      const element = screen.getByRole('button')
      ownerDocument.body.append(ownerDocument.adoptNode(element))
      try {
        fireEvent.keyDown(element, { key: 'Enter' })
        expect(keyDown).toHaveBeenCalledOnce()
        expect(press).toHaveBeenCalledOnce()
        fireEvent.keyDown(element, { key: ' ' })
        fireEvent.keyUp(element, { key: ' ' })
        expect(press).toHaveBeenCalledTimes(2)
      } finally {
        screen.unmount()
        iframe.remove()
      }
    },
  )
})
