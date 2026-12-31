import { fireEvent, render } from '@solidjs/testing-library'
import type { JSX } from '@solidjs/web'
import { createSignal, flush } from 'solid-js'
import { describe, expect, vi, it } from 'vitest'

import { Pagination } from './pagination'
function ItemLink(props: JSX.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a data-custom-item="" {...props} />
}

function ControlLink(props: JSX.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a data-custom-control="" {...props} />
}

describe('pagination', () => {
  it('forwards ref to root nav element', () => {
    let navRef: HTMLElement | undefined
    render(() => <Pagination ref={(el) => (navRef = el)} total={30} pageSize={10} />)
    expect(navRef).toBeInstanceOf(HTMLElement)
    expect(navRef?.tagName).toBe('NAV')
  })
  it('renders semantic root attributes by default', () => {
    const screen = render(() => <Pagination total={30} pageSize={10} />)
    const root = screen.container.querySelector('[data-slot="pagination"]')

    expect(root?.getAttribute('aria-label')).toBe('Pagination')
    expect(root?.getAttribute('role')).toBe('navigation')
  })

  it('derives page count from total and pageSize', () => {
    const screen = render(() => (
      <Pagination total={42} pageSize={10} siblingCount={1} controls={false} />
    ))

    expect(screen.getByText('1')).not.toBeNull()
    expect(screen.getByText('5')).not.toBeNull()
  })

  it('normalizes non-finite pagination inputs to finite defaults', () => {
    const screen = render(() => (
      <Pagination
        total={Number.POSITIVE_INFINITY}
        pageSize={Number.NaN}
        siblingCount={Number.NEGATIVE_INFINITY}
        page={Number.POSITIVE_INFINITY}
      />
    ))

    const status = screen.container.querySelector('[data-slot="pagination-status"]')
    expect(status?.textContent?.replaceAll(/\s+/g, ' ').trim()).toBe('Page 1 of 1')
    expect(screen.container.textContent).not.toContain('Infinity')
    expect(screen.container.textContent).not.toContain('NaN')
  })

  it.each([
    [{ total: -5 }, 'Page 1 of 1'],
    [{ total: 42.9, pageSize: 10.9, page: 3.9 }, 'Page 3 of 5'],
    [{ total: 3, pageSize: 0, defaultPage: -4 }, 'Page 1 of 3'],
    [{ total: 30, pageSize: Number.POSITIVE_INFINITY }, 'Page 1 of 3'],
  ] as const)('normalizes fractional and out-of-range inputs %#', (input, expected) => {
    const screen = render(() => <Pagination {...input} />)
    const status = screen.container.querySelector('[data-slot="pagination-status"]')

    expect(status?.textContent?.replaceAll(/\s+/g, ' ').trim()).toBe(expected)
  })

  it('bounds very large finite sibling counts without allocating an unbounded range', () => {
    const screen = render(() => (
      <Pagination
        total={Number.MAX_SAFE_INTEGER}
        pageSize={1}
        page={4_000_000_000}
        siblingCount={Number.MAX_SAFE_INTEGER}
        controls={false}
      />
    ))

    expect(
      screen.container.querySelectorAll('[data-slot="pagination-item"]').length,
    ).toBeLessThanOrEqual(205)
    expect(
      screen.getByLabelText('Page 4000000000 of 9007199254740991, current page'),
    ).not.toBeNull()
  })

  it('retains the requested page while the reactive page domain temporarily shrinks', () => {
    const [total, setTotal] = createSignal(100)
    const onPageChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Pagination defaultPage={8} total={total()} pageSize={10} onPageChange={onPageChange} />
    ))
    const status = () =>
      screen.container
        .querySelector('[data-slot="pagination-status"]')
        ?.textContent?.replaceAll(/\s+/g, ' ')
        .trim()

    expect(status()).toBe('Page 8 of 10')
    flush(() => setTotal(20))
    expect(status()).toBe('Page 2 of 2')
    flush(() => setTotal(100))
    expect(status()).toBe('Page 8 of 10')
    expect(onPageChange).not.toHaveBeenCalled()
  })

  it('clamps a controlled request without publishing during page-domain changes', () => {
    const [total, setTotal] = createSignal(20)
    const onPageChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Pagination page={8} total={total()} pageSize={10} onPageChange={onPageChange} />
    ))
    const status = () =>
      screen.container
        .querySelector('[data-slot="pagination-status"]')
        ?.textContent?.replaceAll(/\s+/g, ' ')
        .trim()

    expect(status()).toBe('Page 2 of 2')
    flush(() => setTotal(100))
    expect(status()).toBe('Page 8 of 10')
    expect(onPageChange).not.toHaveBeenCalled()
  })

  it('supports controlled page changes', async () => {
    const onPageChange = vi.fn<(...args: Array<any>) => void>()

    const screen = render(() => (
      <Pagination page={2} onPageChange={onPageChange} total={50} pageSize={10} controls={false} />
    ))

    fireEvent.click(screen.getByText('3'))

    expect(onPageChange).toHaveBeenCalledWith(3)

    const current = screen.container.querySelector(
      '[data-slot="pagination-item"][aria-current="page"]',
    )
    expect(current?.textContent).toBe('2')
  })

  it('changes pages even when a caller default-prevents the click during capture', async () => {
    const onPageChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Pagination
        defaultPage={2}
        onPageChange={onPageChange}
        ref={(el: HTMLElement) =>
          el.addEventListener('click', (event) => event.preventDefault(), true)
        }
        total={50}
        pageSize={10}
        controls={false}
      />
    ))

    fireEvent.click(screen.getByText('3'))

    expect(onPageChange).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('Page 3 of 5, current page')).not.toBeNull()
  })

  it('toggles controls visibility', () => {
    const withControls = render(() => <Pagination total={30} pageSize={10} controls />)

    expect(withControls.container.querySelector('[data-slot="pagination-prev"]')).not.toBeNull()
    expect(withControls.container.querySelector('[data-slot="pagination-next"]')).not.toBeNull()

    const withoutControls = render(() => <Pagination total={30} pageSize={10} controls={false} />)

    expect(withoutControls.container.querySelector('[data-slot="pagination-prev"]')).toBeNull()
    expect(withoutControls.container.querySelector('[data-slot="pagination-next"]')).toBeNull()
  })

  it('renders icon-only controls with icons in Button children', () => {
    const screen = render(() => <Pagination total={30} pageSize={10} controls />)
    const prev = screen.container.querySelector('[data-slot="pagination-prev"]')
    const next = screen.container.querySelector('[data-slot="pagination-next"]')

    expect(prev?.querySelector('[data-slot="button-leading"]')).toBeNull()
    expect(next?.querySelector('[data-slot="button-trailing"]')).toBeNull()
    expect(prev?.querySelector('[data-slot="button-label"] > [aria-hidden="true"]')).not.toBeNull()
    expect(next?.querySelector('[data-slot="button-label"] > [aria-hidden="true"]')).not.toBeNull()
  })

  it('renders text controls with icons in their leading and trailing slots', () => {
    const screen = render(() => (
      <Pagination total={30} pageSize={10} prevText="Previous" nextText="Next" controls />
    ))
    const prev = screen.container.querySelector('[data-slot="pagination-prev"]')
    const next = screen.container.querySelector('[data-slot="pagination-next"]')

    expect(prev?.querySelector('[data-slot="button-leading"]')).not.toBeNull()
    expect(next?.querySelector('[data-slot="button-trailing"]')).not.toBeNull()
    expect(prev?.querySelector('[data-slot="button-label"]')?.textContent).toBe('Previous')
    expect(next?.querySelector('[data-slot="button-label"]')?.textContent).toBe('Next')
  })

  it('forwards control label classes and styles to Button-owned labels', () => {
    const screen = render(() => (
      <Pagination
        total={30}
        prevText="Previous"
        nextText="Next"
        classes={{ controlLabel: 'pagination-label' }}
        styles={{ controlLabel: { 'letter-spacing': '2px' } }}
      />
    ))
    const labels = screen.container.querySelectorAll<HTMLElement>(
      '[data-slot="pagination-prev"] [data-slot="button-label"], [data-slot="pagination-next"] [data-slot="button-label"]',
    )

    expect(labels).toHaveLength(2)
    for (const label of labels) {
      expect(label.className).toContain('pagination-label')
      expect(label.style.letterSpacing).toBe('2px')
    }
  })

  it('renders page items and controls as links when `getPageHref` is provided', () => {
    const screen = render(() => (
      <Pagination page={2} total={30} pageSize={10} getPageHref={(page) => `/page/${page}`} />
    ))

    const prev = screen.container.querySelector('[data-slot="pagination-prev"]')
    const pageLink = screen.getByText('3').closest('[data-slot="pagination-item"]')
    const next = screen.container.querySelector('[data-slot="pagination-next"]')

    expect(prev?.tagName).toBe('A')
    expect(prev?.getAttribute('rel')).toBe('prev')
    expect(prev?.getAttribute('href')).toBe('/page/1')
    expect(pageLink?.tagName).toBe('A')
    expect(pageLink?.getAttribute('href')).toBe('/page/3')
    expect(next?.tagName).toBe('A')
    expect(next?.getAttribute('rel')).toBe('next')
    expect(next?.getAttribute('href')).toBe('/page/3')
  })

  it('keeps itemRender and controlRender independent while forwarding destinations', () => {
    const screen = render(() => (
      <Pagination
        page={2}
        total={30}
        pageSize={10}
        itemRender={ItemLink}
        controlRender={ControlLink}
        getPageHref={(page) => `/page/${page}`}
      />
    ))

    const item = screen.getByText('3').closest('[data-slot="pagination-item"]')
    const prev = screen.container.querySelector('[data-slot="pagination-prev"]')
    const next = screen.container.querySelector('[data-slot="pagination-next"]')

    expect(item?.hasAttribute('data-custom-item')).toBe(true)
    expect(item?.hasAttribute('data-custom-control')).toBe(false)
    expect(item?.getAttribute('href')).toBe('/page/3')
    expect(prev?.hasAttribute('data-custom-control')).toBe(true)
    expect(prev?.hasAttribute('data-custom-item')).toBe(false)
    expect(prev?.getAttribute('href')).toBe('/page/1')
    expect(prev?.getAttribute('rel')).toBe('prev')
    expect(next?.hasAttribute('data-custom-control')).toBe(true)
    expect(next?.getAttribute('href')).toBe('/page/3')
    expect(next?.getAttribute('rel')).toBe('next')
  })

  it('honors explicit itemRender without a destination', () => {
    const screen = render(() => (
      <Pagination total={30} pageSize={10} itemRender={ItemLink} controls={false} />
    ))

    const items = screen.container.querySelectorAll('[data-slot="pagination-item"]')
    expect(items).toHaveLength(3)
    for (const item of items) {
      expect(item.tagName).toBe('A')
      expect(item.hasAttribute('data-custom-item')).toBe(true)
      expect(item.hasAttribute('href')).toBe(false)
    }
  })

  it('renders unavailable custom controls as native disabled buttons', () => {
    const firstPage = render(() => (
      <Pagination
        page={1}
        total={30}
        pageSize={10}
        controlRender={ControlLink}
        getPageHref={(page) => `/page/${page}`}
      />
    ))
    const prevAtStart = firstPage.container.querySelector('[data-slot="pagination-prev"]')
    const nextAtStart = firstPage.container.querySelector('[data-slot="pagination-next"]')
    expect(prevAtStart?.tagName).toBe('BUTTON')
    expect(prevAtStart?.hasAttribute('disabled')).toBe(true)
    expect(prevAtStart?.hasAttribute('data-custom-control')).toBe(false)
    expect(nextAtStart?.hasAttribute('data-custom-control')).toBe(true)

    const lastPage = render(() => (
      <Pagination
        page={3}
        total={30}
        pageSize={10}
        controlRender={ControlLink}
        getPageHref={(page) => `/page/${page}`}
      />
    ))
    const nextAtEnd = lastPage.container.querySelector('[data-slot="pagination-next"]')
    expect(nextAtEnd?.tagName).toBe('BUTTON')
    expect(nextAtEnd?.hasAttribute('disabled')).toBe(true)
    expect(nextAtEnd?.hasAttribute('data-custom-control')).toBe(false)

    const disabled = render(() => (
      <Pagination
        page={2}
        total={30}
        pageSize={10}
        controlRender={ControlLink}
        getPageHref={(page) => `/page/${page}`}
        disabled
      />
    ))
    for (const control of ['prev', 'next']) {
      const element = disabled.container.querySelector(`[data-slot="pagination-${control}"]`)
      expect(element?.tagName).toBe('BUTTON')
      expect(element?.hasAttribute('disabled')).toBe(true)
      expect(element?.hasAttribute('data-custom-control')).toBe(false)
    }
  })

  it('keeps current-page activation a no-op when destinations are provided', async () => {
    const href = vi.fn<(page: number) => any>((page) => `/page/${page}`)
    const onPageChange = vi.fn<(...args: Array<any>) => void>()
    const screen = render(() => (
      <Pagination
        page={2}
        total={30}
        pageSize={10}
        getPageHref={href}
        onPageChange={onPageChange}
        ref={(el: HTMLElement) =>
          el.addEventListener('click', (event) => event.preventDefault(), true)
        }
      />
    ))

    const currentPage = screen.getByLabelText('Page 2 of 3, current page')
    expect(currentPage.tagName).toBe('BUTTON')
    expect(currentPage.hasAttribute('href')).toBe(false)

    fireEvent.click(currentPage)
    expect(onPageChange).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Go to page 3 of 3').getAttribute('href')).toBe('/page/3')
  })

  it('uses disabled buttons when boundary is reached or `getPageHref` is absent', () => {
    const firstPage = render(() => (
      <Pagination
        page={1}
        total={30}
        pageSize={10}
        getPageHref={(page) => `/page/${page}`}
        controls
      />
    ))

    const prevAtStart = firstPage.container.querySelector('[data-slot="pagination-prev"]')
    const nextAtStart = firstPage.container.querySelector('[data-slot="pagination-next"]')

    expect(prevAtStart?.tagName).toBe('BUTTON')
    expect(prevAtStart?.getAttribute('disabled')).not.toBeNull()
    expect(nextAtStart?.tagName).toBe('A')
    expect(nextAtStart?.getAttribute('href')).toBe('/page/2')

    const withoutTo = render(() => (
      <Pagination page={2} total={30} pageSize={10} controls={false} />
    ))

    const pageControl = withoutTo.getByText('3').closest('[data-slot="pagination-item"]')
    expect(pageControl?.tagName).toBe('BUTTON')
  })

  it('keeps focus on a page that stays visible when the current page changes', () => {
    const [page, setPage] = createSignal(5)
    const screen = render(() => (
      <Pagination page={page()} total={100} pageSize={10} siblingCount={1} controls={false} />
    ))
    const first = screen.getByLabelText('Go to page 1 of 10')

    first.focus()
    expect(document.activeElement).toBe(first)
    flush(() => setPage(6))
    expect(screen.getByLabelText('Go to page 1 of 10')).toBe(first)
    expect(document.activeElement).toBe(first)
  })

  it('releases focus when a reactive boundary link becomes a disabled button', () => {
    const [page, setPage] = createSignal(2)
    const screen = render(() => (
      <Pagination
        page={page()}
        total={30}
        pageSize={10}
        getPageHref={(target) => `/page/${target}`}
      />
    ))
    const nextLink = screen.container.querySelector('[data-slot="pagination-next"]') as HTMLElement

    nextLink.focus()
    expect(document.activeElement).toBe(nextLink)
    expect(nextLink.tagName).toBe('A')
    flush(() => setPage(3))
    const nextButton = screen.container.querySelector(
      '[data-slot="pagination-next"]',
    ) as HTMLElement
    expect(nextButton.tagName).toBe('BUTTON')
    expect(nextButton.hasAttribute('disabled')).toBe(true)
    expect(document.activeElement).toBe(document.body)
  })

  it('applies current-page aria attributes and labels', () => {
    const screen = render(() => (
      <Pagination page={5} total={100} pageSize={10} siblingCount={1} controls />
    ))

    const currentPage = screen.getByLabelText('Page 5 of 10, current page')
    const anotherPage = screen.getByLabelText('Go to page 4 of 10')

    expect(currentPage?.getAttribute('aria-current')).toBe('page')
    expect(anotherPage?.getAttribute('aria-current')).toBeNull()
  })

  it('renders ellipsis in `li[data-slot=list-item][aria-hidden]`', () => {
    const screen = render(() => (
      <Pagination page={5} total={100} pageSize={10} siblingCount={1} controls={false} />
    ))

    const ellipsisNodes = screen.container.querySelectorAll(
      'li[data-slot="pagination-list-item"][aria-hidden] > [data-slot="pagination-ellipsis"]',
    )

    expect(ellipsisNodes.length).toBe(2)
  })

  it('keeps the slot count constant so an ellipsis never stands for a single page', () => {
    const [page, setPage] = createSignal(4)
    const screen = render(() => (
      <Pagination page={page()} total={200} pageSize={10} siblingCount={1} controls={false} />
    ))
    const entries = () =>
      Array.from(
        screen.container.querySelectorAll('li[data-slot="pagination-list-item"]'),
        (node) => (node.hasAttribute('aria-hidden') ? '…' : node.textContent),
      ).join(',')

    expect(entries()).toBe('1,2,3,4,5,…,20')
    flush(() => setPage(10))
    expect(entries()).toBe('1,…,9,10,11,…,20')
  })

  it('announces current page via a polite live region', async () => {
    const [page, setPage] = createSignal(1)

    const screen = render(() => (
      <Pagination page={page()} onPageChange={setPage} total={50} pageSize={10} controls={false} />
    ))

    const status = screen.container.querySelector('[data-slot="pagination-status"]')
    expect(status).not.toBeNull()
    expect(status?.getAttribute('role')).toBe('status')
    expect(status?.getAttribute('aria-live')).toBe('polite')
    expect(status?.getAttribute('aria-atomic')).toBe('true')
    expect(status?.textContent?.replaceAll(/\s+/g, ' ').trim()).toBe('Page 1 of 5')

    fireEvent.click(screen.getByText('3'))

    expect(status?.textContent?.replaceAll(/\s+/g, ' ').trim()).toBe('Page 3 of 5')
  })

  it('exposes target page in previous and next labels', () => {
    const middle = render(() => <Pagination page={3} total={50} pageSize={10} controls />)

    expect(middle.getByLabelText('Go to previous page, page 2')).not.toBeNull()
    expect(middle.getByLabelText('Go to next page, page 4')).not.toBeNull()

    const start = render(() => <Pagination page={1} total={50} pageSize={10} controls />)

    expect(start.getByLabelText('Go to previous page')).not.toBeNull()
    expect(start.getByLabelText('Go to next page, page 2')).not.toBeNull()

    const end = render(() => <Pagination page={5} total={50} pageSize={10} controls />)

    expect(end.getByLabelText('Go to previous page, page 4')).not.toBeNull()
    expect(end.getByLabelText('Go to next page')).not.toBeNull()
  })

  it('applies classes overrides to root, list, list item, item, prev, next and ellipsis', () => {
    const screen = render(() => (
      <Pagination
        page={5}
        total={100}
        pageSize={10}
        siblingCount={0}
        classes={{
          root: 'root-override',
          list: 'list-override',
          listItem: 'list-item-override',
          item: 'item-override',
          prev: 'prev-override',
          next: 'next-override',
          ellipsis: 'ellipsis-override',
        }}
      />
    ))

    const root = screen.container.querySelector('[data-slot="pagination"]')
    const list = screen.container.querySelector('[data-slot="pagination-list"]')
    const currentPage = screen.getByLabelText('Page 5 of 10, current page')
    const pageItem = currentPage.closest('li[data-slot="pagination-list-item"]')
    const prev = screen.container.querySelector('[data-slot="pagination-prev"]')
    const next = screen.container.querySelector('[data-slot="pagination-next"]')
    const ellipsis = screen.container.querySelector('[data-slot="pagination-ellipsis"]')

    expect(root?.className).toContain('root-override')
    expect(list?.className).toContain('list-override')
    expect(pageItem?.className).toContain('list-item-override')
    expect(currentPage?.className).toContain('item-override')
    expect(prev?.className).toContain('prev-override')
    expect(next?.className).toContain('next-override')
    expect(ellipsis?.className).toContain('ellipsis-override')
  })
})
