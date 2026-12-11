import type { JSX } from '@solidjs/web'
import { Breadcrumbs as UiBreadcrumbs } from '@subf/ui/breadcrumbs'
import { For, Show, createMemo, omit } from 'solid-js'

import { useRecipe } from '../../provider'
import { useMessages } from '../../provider/locale/locale-context'
import { hasContent } from '../../shared/jsx-content'
import { ROOT_STYLE_OMIT_KEYS } from '../../shared/omit-keys'
import { Icon } from '../icon'

import { defaultBreadcrumbMessages } from './breadcrumb.messages'
import { breadcrumbRecipe } from './breadcrumb.recipe'
import type { BreadcrumbProps } from './breadcrumb.types'
/**
 * Breadcrumb navigation trail with separator icons and optional wrapping, showing where a
 * resource sits in a navigation hierarchy. Keep ancestors as links with `href`; the last item is
 * the current page by default (or mark another with `active`) and renders as a non-link `span`
 * with `aria-current="page"`. Use `Tabs` for in-page section switching. It renders a `nav`.
 *
 * @example
 * ```tsx
 * import { Breadcrumb } from 'moraine'

 *
 * <Breadcrumb
 *   items={[
 *     { label: 'Home', href: '/', icon: 'i-lucide:home' },
 *     { label: 'Components', href: '/button' },
 *     { label: 'Breadcrumb' },
 *   ]}
 * />
 * ```
 */
export function Breadcrumb(props: BreadcrumbProps): JSX.Element {
  const rest = omit(
    props,
    ...ROOT_STYLE_OMIT_KEYS,
    'ref',
    'items',
    'separator',
    'size',
    'itemRender',
    'wrap',
    'aria-label',
    'translations',
  )
  const {
    slots: {
      root: rootSlot,
      list: listSlot,
      item: itemSlot,
      page: pageSlot,
      leading: leadingSlot,
      label: labelSlot,
      separator: separatorSlot,
    },
    slotWith,
  } = useRecipe(breadcrumbRecipe, props, {
    data: { page: { current: true } },
  })
  const messages = useMessages('breadcrumb', defaultBreadcrumbMessages, () => props.translations)

  const separator = () => props.separator ?? 'icon-chevron-right'

  const items = createMemo(() => props.items ?? [])
  const currentIndex = createMemo(() => {
    const resolvedItems = items()
    const explicitIndex = resolvedItems.findIndex((item) => item.active)

    return explicitIndex >= 0 ? explicitIndex : resolvedItems.length - 1
  })

  return (
    <UiBreadcrumbs.Root
      data-slot="breadcrumb"
      {...rootSlot}
      {...rest}
      ref={props.ref}
      aria-label={props['aria-label'] ?? messages().label}
    >
      <UiBreadcrumbs.List data-slot="breadcrumb-list" {...listSlot}>
        <For each={items()}>
          {(item, index) => {
            const isCurrent = createMemo(() => index() === currentIndex())
            const isDisabled = () => Boolean(item.disabled)
            const isDisabledLink = () => !isCurrent() && isDisabled()
            const isInteractive = () => !isCurrent() && !isDisabled()

            const leading = createMemo(() => item.icon)
            const label = createMemo(() => item.label)
            const hasLabel = () => hasContent(label())
            const linkSlot = slotWith('link', {
              data: { disabled: isDisabledLink },
            })

            return (
              <>
                <UiBreadcrumbs.Item data-slot="breadcrumb-item" {...itemSlot}>
                  <Show
                    when={props.itemRender}
                    keyed
                    fallback={
                      <UiBreadcrumbs.Link
                        current={isCurrent()}
                        disabled={isDisabledLink()}
                        render={
                          isInteractive() ? undefined : (renderProps) => <span {...renderProps} />
                        }
                        data-slot={isCurrent() ? 'breadcrumb-page' : 'breadcrumb-link'}
                        {...(isCurrent() ? pageSlot : linkSlot)}
                        href={isInteractive() ? item.href : undefined}
                        target={isInteractive() ? item.target : undefined}
                        rel={isInteractive() ? item.rel : undefined}
                        onClick={isInteractive() ? item.onClick : undefined}
                      >
                        <Show when={leading()}>
                          {(icon) => (
                            <Icon name={icon()} data-slot="breadcrumb-leading" {...leadingSlot} />
                          )}
                        </Show>
                        <Show when={hasLabel()}>
                          <span data-slot="breadcrumb-label" {...labelSlot}>
                            {label()}
                          </span>
                        </Show>
                      </UiBreadcrumbs.Link>
                    }
                  >
                    {(ItemRender) => (
                      <ItemRender
                        item={item}
                        index={index()}
                        active={isCurrent()}
                        disabled={isDisabled()}
                      />
                    )}
                  </Show>
                </UiBreadcrumbs.Item>

                <Show when={index() < items().length - 1}>
                  <UiBreadcrumbs.Separator data-slot="breadcrumb-separator" {...separatorSlot}>
                    <Icon name={separator()} />
                  </UiBreadcrumbs.Separator>
                </Show>
              </>
            )
          }}
        </For>
      </UiBreadcrumbs.List>
    </UiBreadcrumbs.Root>
  )
}
