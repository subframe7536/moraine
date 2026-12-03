import type { Accessor } from 'solid-js'
import { Show, createEffect, createMemo, createSignal, onCleanup } from 'solid-js'

import { Button, Collapsible, Icon, Popover, cn } from '../../../../../src'
import { createEventListener, createMediaQuery } from '../../../../../src/utils'
import { DOCS_FOCUS_RING_CLASS } from '../../../../shared/docs-focus.recipe'
import { DOCS_MOBILE_QUERY } from '../../../../shared/docs-layout'
import { revealHashTarget } from '../../../hooks/use-hash-scrolling'
import type { OnThisPageEntry } from '../../../hooks/use-table-of-contents'

import { useDocsToc } from './docs-toc.context'
import { EntryLabel, TocList } from './toc-list'
import { TocProgressCircle } from './toc-progress-circle'

const TOC_EXPAND_SETTLE_MS = 280

export interface CompactOnThisPageProps {
  pageTitle?: string
  entries: Array<OnThisPageEntry>
  activeIds: Accessor<Array<string>>
  primaryActiveId: Accessor<string>
  progress: Accessor<number>
  scrollRoot: Accessor<HTMLElement | undefined>
  class?: string
}

function createTocItemClickHandler(
  scrollRoot: Accessor<HTMLElement | undefined>,
  close: () => void,
) {
  return (event: MouseEvent) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return
    }
    close()
    // Popover content renders in a portal outside `#main-content`, so mirror the shell's anchor
    // reveal adjustment directly for compact TOC navigation.
    const anchor =
      event.currentTarget instanceof HTMLAnchorElement
        ? event.currentTarget
        : event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>('a[data-toc-id]')
          : null
    const root = scrollRoot()
    const tocId = anchor?.dataset.tocId
    if (!root || !tocId) {
      return
    }
    requestAnimationFrame(() => {
      const target = root.ownerDocument.getElementById(tocId)
      if (root.isConnected && target && root.contains(target)) {
        revealHashTarget(root, target)
      }
    })
  }
}

function TocCurrentLabel(props: { current: OnThisPageEntry | undefined }) {
  return (
    <Show
      when={props.current}
      keyed
      fallback={<span class="text-muted-foreground min-w-0 truncate">On this page</span>}
    >
      {(entry) => (
        <span class="text-foreground font-medium min-w-0 truncate animate-docs-page-slide-up motion-reduce:animate-none">
          <EntryLabel label={entry.label} />
        </span>
      )}
    </Show>
  )
}

/**
 * Mobile (`< lg`) table of contents: a full-width sticky collapsible bar prefixed with a circular
 * reading progress indicator, displaying `{pageTitle} > {currentSection}` and capped at 1/3 height.
 */
export function CompactOnThisPage(props: CompactOnThisPageProps) {
  const isMobile = createMediaQuery(DOCS_MOBILE_QUERY)
  const [open, setOpen] = createSignal(false)
  const [frozenActiveIds, setFrozenActiveIds] = createSignal<Array<string>>()
  const [frozenPrimaryActiveId, setFrozenPrimaryActiveId] = createSignal<string>()
  const [frozenProgress, setFrozenProgress] = createSignal<number>()
  let containerRef: HTMLDivElement | undefined
  let unfreezeTimer: ReturnType<typeof setTimeout> | undefined

  const clearFrozen = () => {
    if (unfreezeTimer !== undefined) {
      clearTimeout(unfreezeTimer)
      unfreezeTimer = undefined
    }
    setFrozenActiveIds(undefined)
    setFrozenPrimaryActiveId(undefined)
    setFrozenProgress(undefined)
  }

  onCleanup(clearFrozen)

  const setOpenState = (nextOpen: boolean) => {
    if (nextOpen && !open()) {
      // Freeze active tracking only during the expand height transition so pushing headings
      // downward does not cause mid-animation jitter, then resume live scroll tracking.
      clearFrozen()
      setFrozenActiveIds(props.activeIds())
      setFrozenPrimaryActiveId(props.primaryActiveId())
      setFrozenProgress(props.progress())
      unfreezeTimer = setTimeout(clearFrozen, TOC_EXPAND_SETTLE_MS)
    } else if (!nextOpen) {
      clearFrozen()
    }
    setOpen(nextOpen)
  }

  const displayActiveIds = () => frozenActiveIds() ?? props.activeIds()
  const displayPrimaryActiveId = () => frozenPrimaryActiveId() ?? props.primaryActiveId()
  const displayProgress = () => frozenProgress() ?? props.progress()

  const current = createMemo(() =>
    props.entries.find((entry) => entry.id === displayPrimaryActiveId()),
  )

  createEffect(isMobile, () => {
    setOpenState(false)
  })

  createEventListener(
    () => (isMobile() ? window : undefined),
    'click',
    (event) => {
      if (!open() || !containerRef) {
        return
      }
      const target = event.target
      if (!(target instanceof Node) || !containerRef.contains(target)) {
        setOpenState(false)
      }
    },
    { capture: true },
  )

  createEventListener(
    () => (open() ? window : undefined),
    'keydown',
    (event) => {
      if (event.key === 'Escape') {
        setOpenState(false)
      }
    },
  )

  const handleItemClick = createTocItemClickHandler(
    () => props.scrollRoot(),
    () => setOpenState(false),
  )

  return (
    <Show when={props.entries.length > 0 && isMobile()}>
      <Collapsible
        open={open()}
        onOpenChange={setOpenState}
        class={cn('[overflow-anchor:none] top-0 sticky z-overlay xl:hidden', props.class)}
      >
        <div
          ref={(element) => {
            containerRef = element
          }}
          class={cn(
            'border-b border-border/60 bg-background/85 transition-colors backdrop-blur-md',
            open() && 'bg-background/95',
          )}
        >
          <Collapsible.Trigger
            class={`text-sm px-5 flex gap-2 h-10 w-full transition-colors items-center hover:text-foreground sm:px-8 ${DOCS_FOCUS_RING_CLASS}`}
          >
            <TocProgressCircle progress={displayProgress()} />
            <span class="text-start flex flex-1 gap-1.5 min-w-0 items-center overflow-hidden">
              <Show when={props.pageTitle} fallback={<TocCurrentLabel current={current()} />}>
                {(title) => (
                  <>
                    <span
                      class={
                        current()
                          ? 'text-muted-foreground shrink-0'
                          : 'text-foreground font-medium min-w-0 truncate'
                      }
                    >
                      {title()}
                    </span>
                    <Show when={current()} keyed>
                      {(entry) => (
                        <>
                          <Icon
                            name="i-lucide:chevron-right"
                            class="text-muted-foreground/70 shrink-0 size-3.5"
                          />
                          <span class="text-foreground font-medium min-w-0 truncate animate-docs-page-slide-up motion-reduce:animate-none">
                            <EntryLabel label={entry.label} />
                          </span>
                        </>
                      )}
                    </Show>
                  </>
                )}
              </Show>
            </span>
            <Icon
              name="i-lucide:chevron-down"
              class={[
                'text-muted-foreground shrink-0 size-4 transition-transform duration-200 motion-reduce:transition-none',
                open() && 'rotate-180',
              ]}
            />
          </Collapsible.Trigger>
          <Collapsible.Content
            as="nav"
            aria-label="On This Page"
            class="px-5 overscroll-contain max-h-[33dvh] overflow-x-hidden overflow-y-auto scroll-py-2 sm:px-8"
          >
            <div class="py-2">
              <TocList
                entries={props.entries}
                activeIds={displayActiveIds}
                primaryActiveId={displayPrimaryActiveId}
                itemClass={`text-sm px-2.5 py-1.5 rounded-md ${DOCS_FOCUS_RING_CLASS}`}
                onItemClick={handleItemClick}
              />
            </div>
          </Collapsible.Content>
        </div>
      </Collapsible>
    </Show>
  )
}

/**
 * Medium-wide (`lg` to `xl`) table of contents rendered as a ghost button to the left of the
 * header search box. Reads state from `DocsTocContext` when props are omitted.
 */
export function OnThisPagePopover(props: Partial<CompactOnThisPageProps>) {
  const docsToc = useDocsToc()
  const isMobile = createMediaQuery(DOCS_MOBILE_QUERY)
  const [open, setOpen] = createSignal(false)

  const entries = () => props.entries ?? docsToc?.toc()?.entries() ?? []
  const activeIds = () =>
    props.activeIds ? props.activeIds() : (docsToc?.toc()?.activeIds() ?? [])
  const primaryActiveId = () =>
    props.primaryActiveId ? props.primaryActiveId() : (docsToc?.toc()?.primaryActiveId() ?? '')
  const progress = () => (props.progress ? props.progress() : (docsToc?.toc()?.progress() ?? 0))
  const scrollRoot = () => (props.scrollRoot ? props.scrollRoot() : docsToc?.toc()?.scrollRoot())

  const current = createMemo(() => entries().find((entry) => entry.id === primaryActiveId()))

  createEffect(
    () => [isMobile(), docsToc?.toc()] as const,
    () => {
      setOpen(false)
    },
  )

  const handleItemClick = createTocItemClickHandler(scrollRoot, () => setOpen(false))

  return (
    <Show when={entries().length > 0 && !isMobile()}>
      <Popover open={open()} onOpenChange={setOpen} placement="bottom" align="start">
        <Popover.Trigger
          as={Button}
          variant="ghost"
          size="sm"
          class={cn('max-w-56 hidden lg:inline-flex xl:hidden', props.class)}
          leading={<TocProgressCircle progress={progress()} />}
        >
          <TocCurrentLabel current={current()} />
        </Popover.Trigger>
        <Popover.Content class="p-2 overscroll-contain max-h-[min(60dvh,24rem)] max-w-[calc(100vw-2rem)] w-72 overflow-x-hidden overflow-y-auto scroll-py-2">
          <nav aria-label="On This Page">
            <TocList
              entries={entries()}
              activeIds={activeIds}
              primaryActiveId={primaryActiveId}
              itemClass={`text-sm px-2.5 py-1.5 rounded-md ${DOCS_FOCUS_RING_CLASS}`}
              onItemClick={handleItemClick}
            />
          </nav>
        </Popover.Content>
      </Popover>
    </Show>
  )
}
