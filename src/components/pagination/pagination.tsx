import type { JSX } from '@solidjs/web'
import { Pagination as UiPagination } from 'brace-ui/pagination'
import { For, Show, createMemo, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { useMessages } from '../../provider/locale/locale-context'
import { ROOT_STYLE_OMIT_KEYS, VARIANT_SIZE_TONE_OMIT_KEYS } from '../../shared/omit-keys'
import type { ValidComponent } from '../../shared/types'
import { bridgePrevented, mergeDefinedProps } from '../../shared/utils'
import { VISUALLY_HIDDEN_CLASS } from '../../theme/recipe-common.recipe'
import { Button } from '../button'
import type { ButtonProps } from '../button'
import { Icon } from '../icon'

import { defaultPaginationMessages } from './pagination.messages'
import { paginationRecipe } from './pagination.recipe'
import type { PaginationProps } from './pagination.types'
interface InteractiveProps {
  as?: ValidComponent
  href?: string
  rel?: string
  type?: 'button'
  disabled?: boolean
}

const MAX_SIBLING_COUNT = 100

function normalizeInteger(value: number | undefined, fallback: number, min: number, max: number) {
  if (value === undefined || !Number.isFinite(value)) {
    return fallback
  }

  return Math.min(Math.max(Math.trunc(value), min), max)
}

function getSize(size: string | null | undefined, text?: string): ButtonProps['size'] {
  if (size === null || size === undefined) {
    return size
  }
  return (text ? size : `icon-${size}`) as ButtonProps['size']
}

/**
 * Page navigation for a result set with a known page count, rendered as a `nav` with Previous
 * and Next controls and numbered pages. `total` is the number of records; the page count is
 * derived from `pageSize`. The application owns data fetching: the current page is uncontrolled
 * with `defaultPage` or controlled through `page` and `onPageChange`. Use `Stepper` rather than
 * `Pagination` for a fixed sequence of steps.
 *
 * @example
 * ```tsx
 * import { createSignal } from 'solid-js'

 * import { Pagination } from 'moraine'

 *
 * const [page, setPage] = createSignal(1)
 *
 * <Pagination total={100} pageSize={10} page={page()} onPageChange={setPage} />
 * ```
 */
export function Pagination(props: PaginationProps): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    ...VARIANT_SIZE_TONE_OMIT_KEYS,
    'ref',
    'page',
    'defaultPage',
    'onPageChange',
    'pageSize',
    'total',
    'siblingCount',
    'controls',
    'disabled',
    'activeVariant',
    'controlVariant',
    'prevIcon',
    'prevText',
    'nextIcon',
    'nextText',
    'ellipsisIcon',
    'getPageHref',
    'itemRender',
    'controlRender',
    'aria-label',
    'translations',
  )
  const {
    slots: {
      root: rootSlot,
      list: listSlot,
      listItem: listItemSlot,
      prev: prevSlot,
      next: nextSlot,
      ellipsis: ellipsisSlot,
    },
    slotWith,
    variants,
    overrides,
  } = useRecipe(paginationRecipe, props, {
    data: {
      prev: {
        disabled: undefined,
        loading: undefined,
        text: () => Boolean(merged.prevText),
      },
      next: {
        disabled: undefined,
        loading: undefined,
        text: () => Boolean(merged.nextText),
      },
    },
  })
  const messages = useMessages('pagination', defaultPaginationMessages, () => props.translations)

  const merged = mergeDefinedProps(
    {
      role: 'navigation' as const,
      pageSize: 10,
      total: 0,
      siblingCount: 2,
      controls: true,

      prevIcon: 'icon-chevron-left' as const,
      nextIcon: 'icon-chevron-right' as const,
      ellipsisIcon: 'icon-ellipsis' as const,
      defaultPage: 1,
    },

    props,
  )

  const getItemProps = (target: number, currentPage: number): InteractiveProps => {
    if (merged.disabled) {
      return { as: 'button', type: 'button', disabled: true }
    }

    const isCurrent = target === currentPage
    const href = isCurrent ? undefined : merged.getPageHref?.(target)
    if (merged.itemRender) {
      return href ? { as: merged.itemRender, href } : { as: merged.itemRender }
    }
    return href ? { as: 'a', href } : { as: 'button', type: 'button' }
  }

  const getControlProps = (target: number, isEdge: boolean, rel?: string): InteractiveProps => {
    if (merged.disabled || isEdge) {
      return { as: 'button', type: 'button', disabled: true }
    }

    const href = merged.getPageHref?.(target)
    if (merged.controlRender) {
      return href ? { as: merged.controlRender, href, rel } : { as: merged.controlRender }
    }
    return href ? { as: 'a', href, rel } : { as: 'button', type: 'button' }
  }

  const getPageLabel = (page: number, pageCount: number, isCurrent: boolean): string => {
    const pagination = messages()
    return isCurrent
      ? pagination.currentPage({ page, pageCount })
      : pagination.page({ page, pageCount })
  }

  const getPrevLabel = (current: number): string =>
    messages().prev({ page: current <= 1 ? undefined : current - 1 })

  const getNextLabel = (current: number, total: number): string =>
    messages().next({ page: current >= total ? undefined : current + 1 })

  const pageCount = createMemo(() => {
    const total = normalizeInteger(merged.total, 0, 0, Number.MAX_SAFE_INTEGER)
    const pageSize = normalizeInteger(merged.pageSize, 10, 1, Number.MAX_SAFE_INTEGER)
    return Math.max(1, Math.ceil(total / pageSize))
  })

  return (
    <UiPagination.Root
      pageCount={pageCount()}
      page={merged.page}
      defaultPage={merged.defaultPage}
      siblingCount={normalizeInteger(merged.siblingCount, 2, 0, MAX_SIBLING_COUNT)}
      boundaryCount={1}
      disabled={merged.disabled}
      onPageChange={(nextPage) => merged.onPageChange?.(nextPage)}
      data-slot="pagination"
      role={merged.role}
      {...rootSlot}
      {...rest}
      ref={props.ref}
      aria-label={props['aria-label'] ?? messages().label}
      render={(navProps, rootState) => (
        <nav {...navProps}>
          {navProps.children}
          <div
            data-slot="pagination-status"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            class={VISUALLY_HIDDEN_CLASS}
          >
            {messages().status({ page: rootState.page, pageCount: rootState.pageCount })}
          </div>
        </nav>
      )}
    >
      <UiPagination.List
        data-slot="pagination-list"
        {...listSlot}
        render={(listProps, listState) => {
          return (
            <ul {...listProps}>
              <Show when={merged.controls}>
                <li data-slot="pagination-list-item" {...listItemSlot}>
                  <UiPagination.Previous
                    onClick={(event) => {
                      bridgePrevented(event)
                    }}
                    render={(prevProps) => (
                      <Button
                        data-slot="pagination-prev"
                        variant={variants.controlVariant}
                        tone={variants.tone}
                        size={getSize(variants.size, merged.prevText)}
                        aria-label={merged.prevText ? undefined : getPrevLabel(listState.page)}
                        {...prevSlot}
                        {...(merged.prevText ? overrides({ label: 'controlLabel' }) : undefined)}
                        onClick={
                          prevProps.onClick as JSX.EventHandlerUnion<HTMLElement, MouseEvent>
                        }
                        {...getControlProps(listState.page - 1, listState.page <= 1, 'prev')}
                        leading={merged.prevText ? merged.prevIcon : undefined}
                      >
                        <Show when={merged.prevText} fallback={<Icon name={merged.prevIcon} />}>
                          {merged.prevText}
                        </Show>
                      </Button>
                    )}
                  />
                </li>
              </Show>

              <For each={listState.items}>
                {(item) => {
                  const isEllipsis = () => typeof item !== 'number'
                  const itemListItemSlot = slotWith('listItem', {
                    data: {
                      ellipsis: isEllipsis,
                    },
                  })
                  return (
                    <li
                      data-slot="pagination-list-item"
                      aria-hidden={isEllipsis() ? 'true' : undefined}
                      {...itemListItemSlot}
                    >
                      <Show
                        when={typeof item === 'number' ? item : undefined}
                        fallback={
                          <UiPagination.Ellipsis
                            render={() => (
                              <Icon
                                data-slot="pagination-ellipsis"
                                name={merged.ellipsisIcon}
                                {...ellipsisSlot}
                              />
                            )}
                          />
                        }
                      >
                        {(pageNumber) => {
                          const isActive = () => pageNumber() === listState.page
                          const itemSlot = slotWith('item', {
                            data: {
                              current: isActive,
                              disabled: undefined,
                              loading: undefined,
                            },
                          })
                          return (
                            <UiPagination.Item
                              page={pageNumber()}
                              onClick={(event) => {
                                bridgePrevented(event)
                              }}
                              render={(itemProps) => (
                                <Button
                                  data-slot="pagination-item"
                                  variant={isActive() ? variants.activeVariant : variants.variant}
                                  tone={variants.tone}
                                  size={getSize(variants.size)}
                                  aria-current={isActive() ? 'page' : undefined}
                                  aria-label={getPageLabel(
                                    pageNumber(),
                                    listState.pageCount,
                                    isActive(),
                                  )}
                                  pressEffect="none"
                                  {...itemSlot}
                                  onClick={
                                    itemProps.onClick as JSX.EventHandlerUnion<
                                      HTMLElement,
                                      MouseEvent
                                    >
                                  }
                                  {...getItemProps(pageNumber(), listState.page)}
                                >
                                  {pageNumber()}
                                </Button>
                              )}
                            />
                          )
                        }}
                      </Show>
                    </li>
                  )
                }}
              </For>

              <Show when={merged.controls}>
                <li data-slot="pagination-list-item" {...listItemSlot}>
                  <UiPagination.Next
                    onClick={(event) => {
                      bridgePrevented(event)
                    }}
                    render={(nextProps) => (
                      <Button
                        data-slot="pagination-next"
                        variant={variants.controlVariant}
                        tone={variants.tone}
                        size={getSize(variants.size, merged.nextText)}
                        aria-label={
                          merged.nextText
                            ? undefined
                            : getNextLabel(listState.page, listState.pageCount)
                        }
                        {...nextSlot}
                        {...(merged.nextText ? overrides({ label: 'controlLabel' }) : undefined)}
                        onClick={
                          nextProps.onClick as JSX.EventHandlerUnion<HTMLElement, MouseEvent>
                        }
                        trailing={merged.nextText ? merged.nextIcon : undefined}
                        {...getControlProps(
                          listState.page + 1,
                          listState.page >= listState.pageCount,
                          'next',
                        )}
                      >
                        <Show when={merged.nextText} fallback={<Icon name={merged.nextIcon} />}>
                          {merged.nextText}
                        </Show>
                      </Button>
                    )}
                  />
                </li>
              </Show>
            </ul>
          )
        }}
      />
    </UiPagination.Root>
  )
}
