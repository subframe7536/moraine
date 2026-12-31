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

  it('collapsible mode toggles when the focused trigger is activated', async () => {
    const screen = render(() => <Accordion items={BASE_ITEMS} collapsible defaultValue={['one']} />)

    const triggerOne = screen.getByRole('button', { name: 'One' })

    triggerOne.focus()

    // A native button turns Enter/Space into click in browsers, so activation is a click.
    fireEvent.click(triggerOne)
    expect(triggerOne.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(triggerOne)
    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')
  })

  it('multiple mode toggles once per activation of the focused trigger', async () => {
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Accordion items={BASE_ITEMS} multiple defaultValue={['one']} onValueChange={onValueChange} />
    ))

    const triggerOne = screen.getByRole('button', { name: 'One' })

    triggerOne.focus()

    fireEvent.click(triggerOne)
    expect(triggerOne.getAttribute('aria-expanded')).toBe('false')
    expect(onValueChange).toHaveBeenCalledTimes(1)

    fireEvent.click(triggerOne)
    expect(triggerOne.getAttribute('aria-expanded')).toBe('true')
    expect(onValueChange).toHaveBeenCalledTimes(2)
  })

  it('keeps trigger elements and state stable through reorder', async () => {
    const first: AccordionT.Item = { value: 'first', label: 'First', content: 'First content' }
    const second: AccordionT.Item = { value: 'second', label: 'Second', content: 'Second content' }
    const [items, setItems] = createSignal([first, second])
    const screen = render(() => <Accordion items={items()} multiple />)

    const secondTrigger = screen.getByRole('button', { name: 'Second' })
    fireEvent.click(secondTrigger)

    expect(secondTrigger.getAttribute('aria-expanded')).toBe('true')
    const secondContentId = secondTrigger.getAttribute('aria-controls')
    expect(secondContentId).toBeTruthy()

    flush(() => setItems([second, first]))
    await Promise.resolve()

    const reorderedSecondTrigger = screen.getByRole('button', { name: 'Second' })
    expect(reorderedSecondTrigger).toBe(secondTrigger)
    expect(reorderedSecondTrigger.getAttribute('aria-controls')).toBe(secondContentId)
    expect(reorderedSecondTrigger.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: 'First' }).getAttribute('aria-expanded')).toBe(
      'false',
    )
  })
  it('does not move focus when the focused trigger is disabled', async () => {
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
    const screen = render(() => <Accordion items={[first, second, third]} />)

    const secondTrigger = screen.getByRole('button', { name: 'Second' })
    const thirdTrigger = screen.getByRole('button', { name: 'Third' })
    secondTrigger.focus()

    flush(() => setSecondDisabled(true))
    await Promise.resolve()

    expect(document.activeElement).not.toBe(thirdTrigger)
  })
  it('does not move focus between nested accordion triggers with arrow keys', async () => {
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

    expect(document.activeElement).toBe(outerOne)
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

  it('keeps business values out of DOM ids and closed panels out of the DOM', () => {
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
      expect(trigger.hasAttribute('aria-controls')).toBe(false)
      expect(trigger.id).not.toMatch(/billing|中文|⚙️|\s|\//u)
      fireEvent.click(trigger)
      const contentId = trigger.getAttribute('aria-controls')!
      const panel = document.getElementById(contentId)
      expect(panel?.getAttribute('aria-labelledby')).toBe(trigger.id)
      expect(contentId).not.toMatch(/billing|中文|⚙️|\s|\//u)
    }
    expect(screen.container.querySelectorAll('[data-slot="accordion-content"]')).toHaveLength(1)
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

  it('leaves ArrowDown, ArrowUp, Home, and End to the browser (brace-ui)', async () => {
    const screen = render(() => <Accordion items={BASE_ITEMS} />)

    const triggerOne = screen.getByRole('button', { name: 'One' })
    const triggerThree = screen.getByRole('button', { name: 'Three' })

    triggerOne.focus()

    for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key })
      triggerOne.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(false)
      expect(document.activeElement).toBe(triggerOne)
    }

    triggerThree.focus()
    fireEvent.keyDown(triggerThree, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(triggerThree)
  })

  it('still toggles an item whose value changes', () => {
    const [valueB, setValueB] = createSignal('two')
    const onValueChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Accordion
        onValueChange={onValueChange}
        items={[
          { value: 'one', label: 'One' },
          {
            get value() {
              return valueB()
            },
            label: 'Two',
          },
        ]}
      />
    ))

    const triggerTwo = screen.getByRole('button', { name: 'Two' })

    flush(() => setValueB('two-renamed'))

    fireEvent.click(triggerTwo)
    expect(onValueChange).toHaveBeenCalledWith(['two-renamed'])
  })

  it('does not throw for arrow keys on disabled triggers', async () => {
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

  it('sets aria-controls only while brace-ui mounts the panel', async () => {
    const screen = render(() => <Accordion id="settings" items={BASE_ITEMS} />)

    const triggerOne = screen.getByRole('button', { name: 'One' })

    expect(triggerOne.hasAttribute('aria-controls')).toBe(false)

    fireEvent.click(triggerOne)

    const contentOne = screen.getByRole('region', { name: 'One' })
    expect(triggerOne.getAttribute('aria-controls')).toBe(contentOne.id)

    fireEvent.click(triggerOne)

    await waitFor(() => expect(triggerOne.hasAttribute('aria-controls')).toBe(false))
    expect(screen.queryByRole('region', { name: 'One' })).toBeNull()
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

    expect(content.getAttribute('hidden')).toBe('until-found')
    expect(screen.queryByRole('textbox', { name: 'Panel input' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Panel link' })).toBeNull()

    fireEvent.click(trigger)
    await Promise.resolve()

    expect(content.hasAttribute('hidden')).toBe(false)
    expect(screen.getByRole('textbox', { name: 'Panel input' })).not.toBeNull()
    expect(screen.getByRole('link', { name: 'Panel link' })).not.toBeNull()

    fireEvent.click(trigger)

    await waitFor(() => expect(content.getAttribute('hidden')).toBe('until-found'))
    expect(screen.queryByRole('textbox', { name: 'Panel input' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Panel link' })).toBeNull()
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

  it('leaves focus in place when a controlled update closes its panel', async () => {
    const [value, setValue] = createSignal<Array<string>>(['one'])
    const screen = render(() => (
      <Accordion
        items={[{ value: 'one', label: 'One', content: <input aria-label="Panel input" /> }]}
        value={value()}
        onValueChange={setValue}
        forceMount
      />
    ))
    const trigger = screen.getByRole('button', { name: 'One' })
    const input = screen.getByRole('textbox', { name: 'Panel input' })

    input.focus()
    flush(() => setValue([]))
    await Promise.resolve()

    // brace-ui does not move focus back to the trigger when a panel closes.
    expect(document.activeElement).not.toBe(trigger)
  })
  it('exposes the brace-ui panel height variable on open content', () => {
    const screen = render(() => (
      <Accordion items={[{ value: 'one', label: 'One', content: 'Body' }]} defaultValue={['one']} />
    ))
    const content = screen.getByRole('region', { name: 'One' })

    expect(content.style.getPropertyValue('--accordion-panel-height')).toBe('auto')
  })

  it('maps the panel height to the keyframe variable and clips only while animating', () => {
    const screen = render(() => (
      <Accordion items={[{ value: 'one', label: 'One', content: 'Body' }]} defaultValue={['one']} />
    ))
    const content = screen.getByRole('region', { name: 'One' })

    expect(content.style.getPropertyValue('--mo-collapsible-content-height')).toBe(
      'var(--accordion-panel-height)',
    )
    expect(content.classList.contains('overflow-hidden')).toBe(false)
    expect(content.classList.contains('data-closed:overflow-hidden')).toBe(true)
  })

  it('disables the height animation when transition is false', () => {
    const screen = render(() => (
      <Accordion
        transition={false}
        items={[{ value: 'one', label: 'One', content: 'Body' }]}
        defaultValue={['one']}
      />
    ))

    expect(screen.getByRole('region', { name: 'One' }).style.animation).toBe('none')
  })
  it('controlled item opens from empty value and unmounts after closing', async () => {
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
    expect(contentOne.getAttribute('data-expanded')).toBe('')

    fireEvent.click(triggerOne)
    await Promise.resolve()

    expect(screen.getByTestId('open-value').textContent).toBe('none')
    await waitFor(() => expect(screen.queryByRole('region', { name: 'One' })).toBeNull())
  })
  it('expands the next item while closing the previous one', async () => {
    const screen = render(() => (
      <Accordion id="settings" items={BASE_ITEMS} defaultValue={['one']} />
    ))

    fireEvent.click(screen.getByRole('button', { name: 'Two' }))
    await Promise.resolve()

    expect(screen.getByRole('region', { name: 'Two' }).getAttribute('data-expanded')).toBe('')
    await waitFor(() => expect(screen.queryByRole('region', { name: 'One' })).toBeNull())
  })
  it('unmounts closed content once brace-ui finds no running animation', async () => {
    const screen = render(() => (
      <Accordion id="settings" items={BASE_ITEMS} defaultValue={['one']} forceMount={false} />
    ))

    const triggerOne = screen.getByRole('button', { name: 'One' })
    expect(screen.getByText('Content one')).not.toBeNull()

    fireEvent.click(triggerOne)

    // jsdom has no Web Animations, so brace-ui finishes the exit at once.
    await waitFor(() => expect(screen.queryByText('Content one')).toBeNull())
    expect(triggerOne.hasAttribute('aria-controls')).toBe(false)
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
        forceMount
        items={[{ value: 'custom', label: 'Custom', content: CustomContent }]}
      />
    ))

    const content = screen.getByTestId('custom-content')
    expect(content.textContent).toBe('Value: custom, Expanded: true')

    fireEvent.click(screen.getByRole('button', { name: 'Custom' }))
    expect(content.textContent).toBe('Value: custom, Expanded: false')
  })
})
