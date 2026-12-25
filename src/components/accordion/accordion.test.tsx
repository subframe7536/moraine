import { fireEvent, render, waitFor } from '@solidjs/testing-library'
import { createSignal, flush } from 'solid-js'
import { describe, expect, vi, it } from 'vitest'

import { MoraineProvider } from '../../provider'

import { Accordion } from './accordion'
import type { AccordionT } from './accordion.types'
const BASE_ITEMS: [AccordionT.Item, AccordionT.Item, AccordionT.Item] = [
  {
    value: 'one',
    label: 'One',
    icon: 'icon-house',
    content: <span>Content one</span>,
  },
  {
    value: 'two',
    label: 'Two',
    content: <span>Content two</span>,
  },
  {
    value: 'three',
    label: 'Three',
    content: <span>Content three</span>,
  },
]

describe('accordion', () => {
  it('renders default expanded item in single mode', () => {
    const screen = render(() => <Accordion items={BASE_ITEMS} defaultValue={['one']} />)

    const triggerOne = screen.getByRole('button', { name: 'One' })
    const headings = screen.getAllByRole('heading')

    expect(headings).toHaveLength(3)
    expect(headings.every((heading) => heading.tagName === 'H3')).toBe(true)
    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('Content one')).not.toBeNull()
    expect(screen.getByText('Content one').parentElement?.dataset.slot).toBe('accordion-body')
  })

  it('single mode toggles same item and emits [] when collapsible=true', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <Accordion
        items={BASE_ITEMS}
        collapsible
        defaultValue={['one']}
        onValueChange={onValueChange}
      />
    ))

    const triggerOne = screen.getByRole('button', { name: 'One' })

    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')

    fireEvent.click(triggerOne)
    await Promise.resolve()

    expect(triggerOne.getAttribute('aria-expanded')).toBe('false')
    expect(onValueChange).toHaveBeenCalledWith([])

    fireEvent.click(triggerOne)
    await Promise.resolve()

    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')
    expect(onValueChange).toHaveBeenLastCalledWith(['one'])
  })

  it('single mode does not close same item when collapsible=false', async () => {
    const screen = render(() => (
      <Accordion items={BASE_ITEMS} collapsible={false} defaultValue={['one']} />
    ))

    const triggerOne = screen.getByRole('button', { name: 'One' })

    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')

    fireEvent.click(triggerOne)
    await Promise.resolve()

    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')
  })

  it('multiple mode closes the last open item even when collapsible=false', async () => {
    const screen = render(() => (
      <Accordion items={BASE_ITEMS} multiple collapsible={false} defaultValue={['one']} />
    ))

    const triggerOne = screen.getByRole('button', { name: 'One' })
    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')

    fireEvent.click(triggerOne)
    await Promise.resolve()

    expect(triggerOne.getAttribute('aria-expanded')).toBe('false')
  })

  it('multiple mode allows expanding multiple items', async () => {
    const screen = render(() => <Accordion items={BASE_ITEMS} multiple defaultValue={['one']} />)

    const triggerOne = screen.getByRole('button', { name: 'One' })
    const triggerTwo = screen.getByRole('button', { name: 'Two' })

    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')
    expect(triggerTwo.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(triggerTwo)
    await Promise.resolve()

    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')
    expect(triggerTwo.getAttribute('aria-expanded')).toBe('true')
  })

  it('collapsible mode toggles with Enter on the focused trigger', async () => {
    const screen = render(() => <Accordion items={BASE_ITEMS} collapsible defaultValue={['one']} />)

    const triggerOne = screen.getByRole('button', { name: 'One' })

    triggerOne.focus()

    fireEvent.keyDown(triggerOne, { key: 'Enter' })
    expect(triggerOne.getAttribute('aria-expanded')).toBe('false')

    fireEvent.keyDown(triggerOne, { key: 'Enter' })
    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')
  })

  it('multiple mode toggles with Space on the focused trigger', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Accordion items={BASE_ITEMS} multiple defaultValue={['one']} onValueChange={onValueChange} />
    ))

    const triggerOne = screen.getByRole('button', { name: 'One' })

    triggerOne.focus()

    fireEvent.keyDown(triggerOne, { key: ' ' })
    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')
    expect(onValueChange).not.toHaveBeenCalled()

    fireEvent.keyUp(triggerOne, { key: ' ' })
    expect(triggerOne.getAttribute('aria-expanded')).toBe('false')
    expect(onValueChange).toHaveBeenCalledTimes(1)

    fireEvent.keyUp(triggerOne, { key: ' ' })
    expect(onValueChange).toHaveBeenCalledTimes(1)

    fireEvent.keyDown(triggerOne, { key: 'Enter' })
    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')
    expect(onValueChange).toHaveBeenCalledTimes(2)

    fireEvent.keyDown(triggerOne, { key: 'Enter', repeat: true })
    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')
    expect(onValueChange).toHaveBeenCalledTimes(2)
  })

  it('keeps focused triggers stable through reorder', async () => {
    const first: AccordionT.Item = { value: 'first', label: 'First', content: 'First content' }
    const second: AccordionT.Item = { value: 'second', label: 'Second', content: 'Second content' }
    const [items, setItems] = createSignal([first, second])
    const screen = render(() => <Accordion items={items()} multiple />)

    const secondTrigger = screen.getByRole('button', { name: 'Second' })
    const secondContentId = secondTrigger.getAttribute('aria-controls')
    secondTrigger.focus()
    fireEvent.click(secondTrigger)

    expect(secondTrigger.getAttribute('aria-expanded')).toBe('true')

    flush(() => setItems([second, first]))
    await Promise.resolve()

    const reorderedSecondTrigger = screen.getByRole('button', { name: 'Second' })
    expect(reorderedSecondTrigger).toBe(secondTrigger)
    expect(reorderedSecondTrigger.getAttribute('aria-controls')).toBe(secondContentId)
    expect(document.activeElement).toBe(reorderedSecondTrigger)
    expect(reorderedSecondTrigger.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: 'First' }).getAttribute('aria-expanded')).toBe(
      'false',
    )
  })

  it('moves focus to the nearest enabled trigger after disablement or removal', async () => {
    const [secondDisabled, setSecondDisabled] = createSignal(false)
    const first: AccordionT.Item = { value: 'first', label: 'First' }
    const second: AccordionT.Item = {
      value: 'second',
      label: 'Second',
      content: 'Second content',
      get disabled() {
        return secondDisabled()
      },
    }
    const third: AccordionT.Item = { value: 'third', label: 'Third' }
    const [items, setItems] = createSignal([first, second, third])
    const screen = render(() => <Accordion items={items()} defaultValue={['second']} />)

    const secondTrigger = screen.getByRole('button', { name: 'Second' })
    const thirdTrigger = screen.getByRole('button', { name: 'Third' })
    secondTrigger.focus()

    flush(() => setSecondDisabled(true))
    await Promise.resolve()

    expect(document.activeElement).toBe(thirdTrigger)

    flush(() => setSecondDisabled(false))
    await Promise.resolve()
    screen.getByRole('button', { name: 'Second' }).focus()
    flush(() => setItems([first, third]))
    await Promise.resolve()

    expect(document.activeElement).toBe(thirdTrigger)
    expect(screen.queryByText('Second content')).toBeNull()
  })

  it('keeps arrow navigation scoped to the owning accordion', async () => {
    const items: Array<AccordionT.Item> = [
      {
        value: 'outer-one',
        label: 'Outer one',
        get content() {
          return <Accordion items={[{ value: 'inner', label: 'Inner' }]} />
        },
      },
      { value: 'outer-two', label: 'Outer two' },
    ]
    const screen = render(() => <Accordion defaultValue={['outer-one']} items={items} />)

    const outerOne = screen.getByRole('button', { name: 'Outer one' })
    outerOne.focus()
    fireEvent.keyDown(outerOne, { key: 'ArrowDown' })

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Outer two' }))
  })

  it('keeps duplicate values from producing duplicate part ids', () => {
    const screen = render(() => (
      <Accordion
        id="duplicate"
        defaultValue={['same']}
        items={[
          { value: 'same', label: 'First', content: 'First content' },
          { value: 'same', label: 'Second', content: 'Second content' },
        ]}
      />
    ))
    const triggers = screen.getAllByRole('button')
    const panels = screen.getAllByRole('region')
    expect(new Set(triggers.map((trigger) => trigger.id)).size).toBe(2)
    expect(new Set(panels.map((panel) => panel.id)).size).toBe(2)
    expect(triggers[0]?.getAttribute('aria-controls')).toBe(panels[0]?.id)
    expect(triggers[1]?.getAttribute('aria-controls')).toBe(panels[1]?.id)
  })

  it('warns in DEV on duplicate item values', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(() => (
      <Accordion
        items={[
          { value: 'same', label: 'First', content: 'First content' },
          { value: 'same', label: 'Second', content: 'Second content' },
        ]}
      />
    ))

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Accordion received duplicate item value "same"'),
    )
    warnSpy.mockRestore()
  })

  it('keeps business values out of DOM ids and closed shells in the DOM', () => {
    const screen = render(() => (
      <Accordion
        id="faq"
        items={[
          { value: 'billing plan / 中文?', label: 'Billing', content: 'Details' },
          { value: '⚙️ settings!', label: 'Settings', content: 'Other details' },
        ]}
      />
    ))
    for (const trigger of screen.getAllByRole('button')) {
      const contentId = trigger.getAttribute('aria-controls')!
      const shell = document.getElementById(contentId)
      expect(shell).not.toBeNull()
      expect(shell?.getAttribute('aria-labelledby')).toBe(trigger.id)
      expect(shell?.hasAttribute('hidden')).toBe(true)
      expect(contentId).not.toMatch(/billing|中文|⚙️|\s|\//u)
    }
  })

  it('renders item JSX labels and content only once the panel is expanded', () => {
    const screen = render(() => (
      <Accordion
        items={[
          {
            value: 'one',
            label: <span>One</span>,
            content: <span>Content one</span>,
          },
        ]}
      />
    ))

    expect(screen.queryByText('Content one')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'One' }))

    expect(screen.getByText('Content one')).not.toBeNull()
  })

  it('renders no headings for an empty collection and an empty expanded panel', () => {
    const emptyScreen = render(() => <Accordion items={[]} />)
    expect(emptyScreen.queryByRole('heading')).toBeNull()

    const panelScreen = render(() => (
      <Accordion items={[{ value: 'empty', label: 'Empty' }]} defaultValue={['empty']} />
    ))
    expect(panelScreen.getByRole('region', { name: 'Empty' })).not.toBeNull()
  })

  it('navigates triggers with ArrowDown, ArrowUp, Home, and End', async () => {
    const screen = render(() => <Accordion items={BASE_ITEMS} />)

    const triggerOne = screen.getByRole('button', { name: 'One' })
    const triggerTwo = screen.getByRole('button', { name: 'Two' })
    const triggerThree = screen.getByRole('button', { name: 'Three' })

    triggerOne.focus()

    fireEvent.keyDown(triggerOne, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(triggerTwo)

    fireEvent.keyDown(triggerTwo, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(triggerThree)

    fireEvent.keyDown(triggerThree, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(triggerOne)

    fireEvent.keyDown(triggerOne, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(triggerThree)

    fireEvent.keyDown(triggerThree, { key: 'Home' })
    expect(document.activeElement).toBe(triggerOne)

    fireEvent.keyDown(triggerOne, { key: 'End' })
    expect(document.activeElement).toBe(triggerThree)
  })

  it('keeps arrow-key navigation reaching an item whose value changes', () => {
    const [valueB, setValueB] = createSignal('two')
    const screen = render(() => (
      <Accordion
        items={[
          { value: 'one', label: 'One' },
          {
            get value() {
              return valueB()
            },
            label: 'Two',
          },
          { value: 'three', label: 'Three' },
        ]}
      />
    ))

    const triggerOne = screen.getByRole('button', { name: 'One' })
    const triggerTwo = screen.getByRole('button', { name: 'Two' })

    flush(() => setValueB('two-renamed'))

    triggerOne.focus()
    fireEvent.keyDown(triggerOne, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(triggerTwo)

    fireEvent.keyDown(triggerTwo, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(triggerOne)
  })

  it('does not wrap trigger focus when loop=false', async () => {
    const screen = render(() => <Accordion items={BASE_ITEMS} loop={false} />)

    const triggerOne = screen.getByRole('button', { name: 'One' })
    const triggerThree = screen.getByRole('button', { name: 'Three' })

    triggerOne.focus()

    fireEvent.keyDown(triggerOne, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(triggerOne)

    triggerThree.focus()

    fireEvent.keyDown(triggerThree, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(triggerThree)
  })

  it('keyboard navigation skips disabled triggers and tolerates all disabled items', async () => {
    const screen = render(() => (
      <Accordion
        items={[
          BASE_ITEMS[0],
          {
            ...BASE_ITEMS[1],
            disabled: true,
          },
          BASE_ITEMS[2],
        ]}
      />
    ))

    const triggerOne = screen.getByRole('button', { name: 'One' })
    const triggerThree = screen.getByRole('button', { name: 'Three' })

    triggerOne.focus()

    fireEvent.keyDown(triggerOne, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(triggerThree)

    fireEvent.keyDown(triggerThree, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(triggerOne)

    const disabledScreen = render(() => <Accordion items={BASE_ITEMS} disabled />)
    const disabledTriggerOne = disabledScreen.getByRole('button', { name: 'One' })

    expect(() => fireEvent.keyDown(disabledTriggerOne, { key: 'ArrowDown' })).not.toThrow()
  })

  it('uses stable aria ids for trigger and content relationships', () => {
    const screen = render(() => (
      <Accordion id="settings" items={BASE_ITEMS} defaultValue={['one']} />
    ))

    const triggerOne = screen.getByRole('button', { name: 'One' })
    const contentOne = screen.getByRole('region', { name: 'One' })

    expect(triggerOne.id).toMatch(/^settings-accordion-item-.*-trigger$/)
    expect(contentOne.id).toMatch(/^settings-accordion-item-.*-content$/)
    expect(triggerOne.getAttribute('aria-controls')).toBe(contentOne.id)
    expect(contentOne.getAttribute('aria-labelledby')).toBe(triggerOne.id)
  })

  it('keeps aria-controls pointing at a stable shell while closed', async () => {
    const screen = render(() => <Accordion id="settings" items={BASE_ITEMS} />)

    const triggerOne = screen.getByRole('button', { name: 'One' })

    const contentId = triggerOne.getAttribute('aria-controls')
    expect(contentId).toBeTruthy()
    expect(document.getElementById(contentId!)).not.toBeNull()

    fireEvent.click(triggerOne)

    const contentOne = screen.getByRole('region', { name: 'One' })

    expect(triggerOne.getAttribute('aria-controls')).toBe(contentId)
    expect(contentOne.id).toBe(contentId)

    fireEvent.click(triggerOne)
    await Promise.resolve()

    expect(triggerOne.getAttribute('aria-controls')).toBe(contentId)
    expect(contentOne.getAttribute('data-closed')).toBe('')

    fireEvent.animationEnd(contentOne, { animationName: 'accordion-up' })

    expect(triggerOne.getAttribute('aria-controls')).toBe(contentId)
  })

  it('single controlled mode emits onValueChange and keeps controlled UI state', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <Accordion items={BASE_ITEMS} value={['one']} onValueChange={onValueChange} />
    ))

    const triggerOne = screen.getByRole('button', { name: 'One' })
    const triggerTwo = screen.getByRole('button', { name: 'Two' })

    fireEvent.click(triggerTwo)
    await Promise.resolve()

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith(['two'])
    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')
    expect(triggerTwo.getAttribute('aria-expanded')).toBe('false')
  })

  it('multiple controlled mode emits onValueChange and keeps controlled UI state', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <Accordion items={BASE_ITEMS} multiple value={['one']} onValueChange={onValueChange} />
    ))

    const triggerOne = screen.getByRole('button', { name: 'One' })
    const triggerTwo = screen.getByRole('button', { name: 'Two' })

    fireEvent.click(triggerTwo)
    await Promise.resolve()

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith(['one', 'two'])
    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')
    expect(triggerTwo.getAttribute('aria-expanded')).toBe('false')
  })

  it('root disabled prevents toggling', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <Accordion items={BASE_ITEMS} disabled onValueChange={onValueChange} />
    ))

    const triggerOne = screen.getByRole('button', { name: 'One' })

    fireEvent.click(triggerOne)
    await Promise.resolve()

    expect(triggerOne.getAttribute('aria-expanded')).toBe('false')
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it('disabled state stays on root, item, and trigger owners', () => {
    const rootDisabledScreen = render(() => (
      <Accordion items={BASE_ITEMS} disabled defaultValue={['one']} />
    ))

    const root = rootDisabledScreen.container.querySelector('[data-slot="accordion"]')
    const item = rootDisabledScreen.container.querySelector('[data-slot="accordion-item"]')
    const header = rootDisabledScreen.container.querySelector('[data-slot="accordion-header"]')
    const trigger = rootDisabledScreen.getByRole('button', { name: 'One' })
    const content = rootDisabledScreen.getByRole('region', { name: 'One' })

    expect(root?.getAttribute('data-disabled')).toBe('')
    expect(item?.getAttribute('data-disabled')).toBe('')
    expect(header?.hasAttribute('data-disabled')).toBe(false)
    expect(trigger.getAttribute('data-disabled')).toBe('')
    expect(content.hasAttribute('data-disabled')).toBe(false)

    const itemDisabledScreen = render(() => (
      <Accordion
        items={[
          {
            ...BASE_ITEMS[0],
            disabled: true,
          },
          BASE_ITEMS[1],
        ]}
        defaultValue={['one']}
      />
    ))

    const itemNodes = itemDisabledScreen.container.querySelectorAll('[data-slot="accordion-item"]')
    const headerNodes = itemDisabledScreen.container.querySelectorAll(
      '[data-slot="accordion-header"]',
    )
    const triggerOne = itemDisabledScreen.getByRole('button', { name: 'One' })
    const triggerTwo = itemDisabledScreen.getByRole('button', { name: 'Two' })
    const contentOne = itemDisabledScreen.getByRole('region', { name: 'One' })

    expect(itemNodes[0]?.getAttribute('data-disabled')).toBe('')
    expect(headerNodes[0]?.hasAttribute('data-disabled')).toBe(false)
    expect(triggerOne.getAttribute('data-disabled')).toBe('')
    expect(contentOne.hasAttribute('data-disabled')).toBe(false)
    expect(itemNodes[1]?.hasAttribute('data-disabled')).toBe(false)
    expect(headerNodes[1]?.hasAttribute('data-disabled')).toBe(false)
    expect(triggerTwo.hasAttribute('data-disabled')).toBe(false)
  })

  it('disabled item cannot be toggled while other items still work', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <Accordion
        items={[
          BASE_ITEMS[0],
          {
            ...BASE_ITEMS[1],
            disabled: true,
          },
        ]}
        onValueChange={onValueChange}
      />
    ))

    const triggerOne = screen.getByRole('button', { name: 'One' })
    const triggerTwo = screen.getByRole('button', { name: 'Two' })

    fireEvent.click(triggerTwo)
    await Promise.resolve()

    expect(triggerTwo.getAttribute('aria-expanded')).toBe('false')
    expect(onValueChange).not.toHaveBeenCalled()

    fireEvent.click(triggerOne)
    await Promise.resolve()

    expect(onValueChange).toHaveBeenCalledWith(['one'])
  })

  it('respects forceMount', () => {
    const unmountScreen = render(() => (
      <Accordion items={BASE_ITEMS} defaultValue={undefined} forceMount={false} />
    ))

    expect(unmountScreen.queryByText('Content one')).toBeNull()

    const keepMountedScreen = render(() => (
      <Accordion items={BASE_ITEMS} defaultValue={undefined} forceMount />
    ))

    expect(keepMountedScreen.queryByText('Content one')).not.toBeNull()
  })

  it('keeps retained closed content out of tab order and the accessibility tree', async () => {
    const screen = render(() => (
      <Accordion
        items={[
          {
            value: 'one',
            label: 'One',
            content: (
              <>
                <input aria-label="Panel input" />
                <a href="#panel-link">Panel link</a>
              </>
            ),
          },
        ]}
        forceMount
      />
    ))
    const trigger = screen.getByRole('button', { name: 'One' })
    const content = screen.container.querySelector(
      '[data-slot="accordion-content"]',
    ) as HTMLDivElement

    expect(content.hidden).toBe(true)
    expect(content.getAttribute('aria-hidden')).toBe('true')
    expect((content as HTMLDivElement & { inert?: boolean }).inert).toBe(true)
    expect(screen.queryByRole('textbox', { name: 'Panel input' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Panel link' })).toBeNull()

    fireEvent.click(trigger)
    await Promise.resolve()

    expect(content.hidden).toBe(false)
    expect(content.hasAttribute('aria-hidden')).toBe(false)
    expect((content as HTMLDivElement & { inert?: boolean }).inert).toBeFalsy()
    expect(screen.getByRole('textbox', { name: 'Panel input' })).not.toBeNull()
    expect(screen.getByRole('link', { name: 'Panel link' })).not.toBeNull()

    fireEvent.click(trigger)
    await Promise.resolve()

    expect(content.getAttribute('aria-hidden')).toBe('true')
    expect((content as HTMLDivElement & { inert?: boolean }).inert).toBe(true)
    expect(screen.queryByRole('textbox', { name: 'Panel input' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Panel link' })).toBeNull()

    fireEvent.animationEnd(content, { animationName: 'accordion-up' })

    expect(content.hidden).toBe(true)
  })

  it('kept-mounted closed panels use hidden="until-found" and expand on beforematch', async () => {
    const screen = render(() => (
      <Accordion
        forceMount
        items={[
          { value: 'one', label: 'One', content: 'Panel one' },
          { value: 'two', label: 'Two', content: 'Panel two', disabled: true },
        ]}
      />
    ))
    const contents = screen.container.querySelectorAll('[data-slot="accordion-content"]')
    const triggerOne = screen.getByRole('button', { name: 'One' })

    expect(contents[0]?.getAttribute('hidden')).toBe('until-found')

    contents[0]?.dispatchEvent(new Event('beforematch'))
    await Promise.resolve()

    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')
    expect(contents[0]?.hasAttribute('hidden')).toBe(false)

    contents[1]?.dispatchEvent(new Event('beforematch'))
    await Promise.resolve()

    expect(screen.getByRole('button', { name: 'Two' }).getAttribute('aria-expanded')).toBe('false')
    expect(contents[1]?.getAttribute('hidden')).toBe('until-found')
  })

  it('keeps hidden="until-found" when a controlled panel refuses to open', async () => {
    const screen = render(() => (
      <Accordion
        forceMount
        value={[]}
        items={[{ value: 'one', label: 'One', content: 'Panel one' }]}
      />
    ))
    const content = screen.container.querySelector('[data-slot="accordion-content"]')!

    expect(content.getAttribute('hidden')).toBe('until-found')

    content.dispatchEvent(new Event('beforematch'))
    await Promise.resolve()

    expect(screen.getByRole('button', { name: 'One' }).getAttribute('aria-expanded')).toBe('false')
    expect(content.getAttribute('hidden')).toBe('until-found')
  })

  it('restores focus to the trigger when a controlled update closes its panel', async () => {
    let setValue: ((value: Array<string>) => void) | undefined
    const iframe = document.createElement('iframe')
    document.body.append(iframe)
    const ownerDocument = iframe.contentDocument

    if (!ownerDocument) {
      throw new TypeError('Expected iframe document')
    }

    const ControlledAccordion = () => {
      const [value, setControlledValue] = createSignal<Array<string>>(['one'])
      setValue = setControlledValue

      return (
        <Accordion
          items={[
            {
              value: 'one',
              label: 'One',
              content: <input aria-label="Panel input" />,
            },
          ]}
          value={value()}
          onValueChange={setControlledValue}
          forceMount
        />
      )
    }
    try {
      const screen = render(() => <ControlledAccordion />, { container: ownerDocument.body })
      const trigger = screen.getByRole('button', { name: 'One' })
      const input = screen.getByRole('textbox', { name: 'Panel input' })

      input.focus()
      setValue?.([])
      await Promise.resolve()

      expect(ownerDocument.activeElement).toBe(trigger)
    } finally {
      iframe.remove()
    }
  })

  it('remeasures natural content height when an open item grows or shrinks', async () => {
    let naturalHeight = 48
    const observers: Array<{ notify: () => void; disconnect: ReturnType<typeof vi.fn> }> = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        disconnect = vi.fn<(...args: Array<any>) => void>()
        observe = vi.fn<(...args: Array<any>) => void>()
        unobserve = vi.fn<(...args: Array<any>) => void>()

        constructor(callback: ResizeObserverCallback) {
          observers.push({ notify: () => callback([], this), disconnect: this.disconnect })
        }
      },
    )
    const scrollHeight = vi
      .spyOn(HTMLElement.prototype, 'scrollHeight', 'get')
      .mockImplementation(function (this: HTMLElement) {
        if (this.dataset.slot === 'accordion-body') {
          return naturalHeight
        }
        return Math.max(
          naturalHeight,
          Number.parseFloat(this.style.getPropertyValue('--mo-collapsible-content-height')) || 0,
        )
      })

    try {
      const [visible, setVisible] = createSignal(true)
      const screen = render(() => (
        <Accordion
          items={[
            {
              value: 'one',
              label: 'One',
              get content() {
                return visible() ? 'Resizable content' : undefined
              },
            },
          ]}
          defaultValue={['one']}
        />
      ))
      const content = screen.getByRole('region', { name: 'One' })
      const body = screen.getByText('Resizable content')
      await Promise.resolve()
      expect(content.style.getPropertyValue('--mo-collapsible-content-height')).toBe('48px')

      for (const height of [72, 24]) {
        naturalHeight = height
        observers.forEach((observer) => observer.notify())
        await waitFor(() => {
          expect(content.style.getPropertyValue('--mo-collapsible-content-height')).toBe(
            `${height}px`,
          )
        })
      }

      expect(screen.getByText('Resizable content')).toBe(body)
      flush(() => setVisible(false))
      expect(screen.queryByText('Resizable content')).toBeNull()
      expect(content.style.getPropertyValue('--mo-collapsible-content-height')).toBe('0px')
      flush(() => setVisible(true))
      await Promise.resolve()
      expect(content.style.getPropertyValue('--mo-collapsible-content-height')).toBe('24px')
      screen.unmount()
      expect(observers.every((observer) => observer.disconnect.mock.calls.length > 0)).toBe(true)
    } finally {
      scrollHeight.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it('controlled item opens from empty value with measured height', async () => {
    const scrollHeight = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(48)

    try {
      const ControlledAccordion = () => {
        const [openValue, setOpenValue] = createSignal<Array<string>>([])

        return (
          <>
            <Accordion
              id="settings"
              items={BASE_ITEMS}
              value={openValue()}
              onValueChange={setOpenValue}
            />
            <span data-testid="open-value">{openValue()[0] ?? 'none'}</span>
          </>
        )
      }

      const screen = render(() => (
        <MoraineProvider>
          <ControlledAccordion />
        </MoraineProvider>
      ))
      const triggerOne = screen.getByRole('button', { name: 'One' })

      expect(screen.getByTestId('open-value').textContent).toBe('none')
      expect(screen.queryByRole('region', { name: 'One' })).toBeNull()

      fireEvent.click(triggerOne)
      await Promise.resolve()

      const contentOne = document.getElementById(
        triggerOne.getAttribute('aria-controls')!,
      ) as HTMLDivElement

      expect(screen.getByTestId('open-value').textContent).toBe('one')
      await waitFor(() => {
        expect(contentOne.getAttribute('data-expanded')).toBe('')
        expect(contentOne.getAttribute('style')).toContain('--mo-collapsible-content-height: 48px')
      })

      fireEvent.click(triggerOne)
      await Promise.resolve()

      expect(screen.getByTestId('open-value').textContent).toBe('none')
      expect(contentOne.getAttribute('data-closed')).toBe('')

      fireEvent.animationEnd(contentOne, { animationName: 'accordion-up' })

      expect(screen.queryByRole('region', { name: 'One' })).toBeNull()
    } finally {
      scrollHeight.mockRestore()
    }
  })

  it('expands the next same-height item without a delayed collapsed frame', async () => {
    const scrollHeight = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(48)

    try {
      const screen = render(() => (
        <Accordion id="settings" items={BASE_ITEMS} defaultValue={['one']} />
      ))

      const triggerTwo = screen.getByRole('button', { name: 'Two' })

      await waitFor(() => {
        expect(screen.getByRole('region', { name: 'One' }).getAttribute('style')).toContain(
          '--mo-collapsible-content-height: 48px',
        )
      })

      fireEvent.click(triggerTwo)
      await Promise.resolve()

      const contentOne = document.getElementById(
        screen.getByRole('button', { name: 'One' }).getAttribute('aria-controls')!,
      ) as HTMLDivElement
      const contentTwo = screen.getByRole('region', { name: 'Two' })

      expect(contentOne.getAttribute('data-closed')).toBe('')
      expect(contentTwo.getAttribute('data-expanded')).toBe('')
      expect(contentTwo.getAttribute('style')).toContain('--mo-collapsible-content-height: 48px')
    } finally {
      scrollHeight.mockRestore()
    }
  })

  it('keeps content mounted until the close transition ends', async () => {
    const screen = render(() => (
      <Accordion id="settings" items={BASE_ITEMS} defaultValue={['one']} forceMount={false} />
    ))

    const triggerOne = screen.getByRole('button', { name: 'One' })
    const contentOne = screen.getByRole('region', { name: 'One' })

    fireEvent.click(triggerOne)
    await Promise.resolve()

    expect(triggerOne.getAttribute('aria-controls')).toBe(contentOne.id)
    expect(contentOne.getAttribute('data-closed')).toBe('')
    expect(screen.getByText('Content one')).not.toBeNull()

    fireEvent.animationEnd(contentOne, { animationName: 'accordion-up' })

    expect(triggerOne.getAttribute('aria-controls')).toBe(contentOne.id)
    expect(screen.queryByText('Content one')).toBeNull()
  })

  it('applies classes overrides', () => {
    const screen = render(() => (
      <Accordion
        items={[BASE_ITEMS[0]]}
        defaultValue={['one']}
        classes={{
          root: 'root-override',
          item: 'item-override',
          header: 'header-override',
          trigger: 'trigger-override',
          leading: 'leading-override',
          label: 'label-override',
          trailing: 'trailing-override',
          content: 'content-override',
        }}
      />
    ))

    const root = screen.container.querySelector('[data-slot="accordion"]')
    const item = screen.container.querySelector('[data-slot="accordion-item"]')
    const header = screen.container.querySelector('[data-slot="accordion-header"]')
    const trigger = screen.container.querySelector('[data-slot="accordion-trigger"]')
    const leading = screen.container.querySelector('[data-slot="accordion-leading"]')
    const label = screen.container.querySelector('[data-slot="accordion-label"]')
    const trailing = screen.container.querySelector('[data-slot="accordion-trailing"]')
    const content = screen.container.querySelector('[data-slot="accordion-content"]')

    expect(root?.className).toContain('root-override')
    expect(item?.className).toContain('item-override')
    expect(header?.className).toContain('header-override')
    expect(trigger?.className).toContain('trigger-override')
    expect(leading?.className).toContain('leading-override')
    expect(label?.className).toContain('label-override')
    expect(trailing?.className).toContain('trailing-override')
    expect(content?.className).toContain('content-override')
  })

  it('applies styles overrides', () => {
    const screen = render(() => (
      <Accordion
        items={[BASE_ITEMS[0]]}
        defaultValue={['one']}
        styles={{
          root: { width: '200px' },
          item: { width: '200px' },
          header: { width: '200px' },
          trigger: { width: '200px' },
          leading: { width: '200px' },
          label: { width: '200px' },
          trailing: { width: '200px' },
          content: { width: '200px' },
        }}
      />
    ))

    const root = screen.container.querySelector<HTMLElement>('[data-slot="accordion"]')
    const item = screen.container.querySelector<HTMLElement>('[data-slot="accordion-item"]')
    const header = screen.container.querySelector<HTMLElement>('[data-slot="accordion-header"]')
    const trigger = screen.container.querySelector<HTMLElement>('[data-slot="accordion-trigger"]')
    const leading = screen.container.querySelector<HTMLElement>('[data-slot="accordion-leading"]')
    const label = screen.container.querySelector<HTMLElement>('[data-slot="accordion-label"]')
    const trailing = screen.container.querySelector<HTMLElement>('[data-slot="accordion-trailing"]')
    const content = screen.container.querySelector<HTMLElement>('[data-slot="accordion-content"]')

    expect(root?.style.width).toBe('200px')
    expect(item?.style.width).toBe('200px')
    expect(header?.style.width).toBe('200px')
    expect(trigger?.style.width).toBe('200px')
    expect(leading?.style.width).toBe('200px')
    expect(label?.style.width).toBe('200px')
    expect(trailing?.style.width).toBe('200px')
    expect(content?.style.width).toBe('200px')
  })

  it('supports ariaLabel and value fallback when label is omitted', () => {
    const screen = render(() => (
      <Accordion
        items={[
          { value: 'settings', ariaLabel: 'Settings section', icon: 'icon-close' },
          { value: 'profile', icon: 'icon-close' },
        ]}
      />
    ))
    expect(screen.getByRole('button', { name: 'Settings section' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'profile' })).toBeTruthy()
  })

  it('supports configurable headingLevel', () => {
    const screen = render(() => (
      <Accordion
        headingLevel={2}
        items={[{ value: 'h2-item', label: 'H2 Item', content: 'H2 Content' }]}
      />
    ))
    expect(screen.getByRole('heading', { level: 2 })).not.toBeNull()
  })

  it('renders item content as a component receiving { expanded, disabled, value }', () => {
    const CustomContent = (props: AccordionT.ContentRenderProps) => (
      <div data-testid="custom-content">
        Value: {props.value}, Expanded: {String(props.expanded)}
      </div>
    )

    const screen = render(() => (
      <Accordion
        defaultValue={['custom']}
        items={[{ value: 'custom', label: 'Custom', content: CustomContent }]}
      />
    ))

    const content = screen.getByTestId('custom-content')
    expect(content.textContent).toBe('Value: custom, Expanded: true')

    fireEvent.click(screen.getByRole('button', { name: 'Custom' }))
    expect(content.textContent).toBe('Value: custom, Expanded: false')
  })
})
