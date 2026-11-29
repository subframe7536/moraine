---
name: solidjs-2-usage-guide
description: 'Solid 2.0 component conventions for Moraine, distilled from the official Solid 2 agent skills and Kobalte 2.0 (the Solid 2 port of a mature headless UI library). Use when implementing or reviewing controlled state, ids and ARIA wiring, effects, refs, context, form controls, overlays and popper positioning, collections and keyboard navigation, tabs, menus, tooltips, or toasts, and whenever a Solid 1.x or React habit might not hold in Solid 2.'
argument-hint: [component, hook, or behavior to implement or review]
---

# Solid 2 Usage Guide

Solid 2.0 is not Solid 1.x and not React. This guide states the rules and patterns to apply, taken
from the official Solid 2 skills and from Kobalte 2.0, which has already been migrated to Solid 2 and
carries years of interaction fixes.

Principles:

- Kobalte is the reference for **behavior** and **Solid 2 technique**. Moraine's helpers are where
  that lands, not a ceiling: when a helper lacks a behavior below, extend it once with tests instead of
  patching each component.
- Port behavior, not API shape. Moraine is recipe-styled with no polymorphism and keeps its own prop
  names. `AGENTS.md` governs public API, naming, and breaking changes (prefer additive).
- `build-ssr-safe-component` governs `children`, JSX-valued props, render props, overlays, portals,
  and hydration. Load it with this guide for those.

Authority order: `AGENTS.md` → installed runtime (`node_modules/solid-js`, `node_modules/@solidjs/web`)
→ official skills in `node_modules/solid-js/skills/` (`solid-2.0`, `solid-2.0-cheatsheet`,
`reactivity-diagnostics`) → Kobalte. To read Kobalte directly, see
[references/study-kobalte.md](references/study-kobalte.md).

Verified against `solid-js@2.0.3`, `@solidjs/web@2.0.3`, Kobalte `2.0.0`.

## 1. Solid 2 rules

**Three rules.** Props are read, not destructured, and call sites pass values, not accessors
(`<C value={count()} />`). `createEffect(compute, apply)` is the only form (the one-argument form is
an error in Solid 2; Moraine no longer has a lint rule for it). Stores are written through the draft
(`setStore(s => { s.user.name = 'B' })`).

**Names.**

| Solid 1.x | Solid 2.0 |
| --- | --- |
| `solid-js/web`, `solid-js/store` | `@solidjs/web`, `solid-js` (`JSX`, `ValidComponent`, `ComponentProps` from `@solidjs/web`) |
| `mergeProps` / `splitProps` | `merge` / `omit` |
| `onMount` | `onSettled(() => { setup(); return cleanup })` |
| `createComputed`, `batch`, `createResource` | `createMemo` / split `createEffect`; none; async memo under `<Loading>` |
| `Suspense` / `ErrorBoundary` / `Index` | `Loading` / `Errored` / `<For keyed={false}>` |
| `<Ctx.Provider value>` | `<Ctx value>` |
| `classList`, `use:`, `on:`, `attr:`, `tabIndex`, `readOnly` (DOM) | `class={[...]}`, `ref={dir(x)}`, `onClick`, `tabindex`, `readonly` |

Native attributes are lowercase (`tabindex`, `readonly`, `autocomplete`, `spellcheck`, `enterkeyhint`,
`inputmode`, `contenteditable`); event props stay camelCase. Boolean attributes are presence/absence:
`false` removes it, the string `"false"` keeps it. This applies to every `*RenderProps` shape and every
forwarded prop. Moraine's own prop names stay camelCase (`readOnly`, `autoFocus`).

**Reactivity.**

- Reads lag writes: `setX(1); x()` is the old value until the microtask or `flush()`. Tests `flush()`
  before asserting (use `src/test-util/testing-library.ts`).
- No writes in owned scope (memo, effect compute, component body). Write in handlers, effect apply,
  `onSettled`, or actions. `untrack` does not exempt a write. `{ ownedWrite: true }` is a narrow opt-in
  for internal state (Moraine uses it only in `data-table/solid-table.ts`).
- No reactive read at the top of a component body. Read in JSX, a memo, an effect compute, a handler, or
  hand a hook an accessor (`useThing(() => props.id)`). Seed local state with `createSignal(() => props.x)`.
  Exception: a `default*` prop (or a handle the owning root creates once) is read once with
  `untrack` at the top of the body, because seeding must not follow later changes; comment why.
- `untrack` is for a deliberate snapshot the author has decided must not become a dependency: for
  example an imperative `focus()`/`dispatchEvent`/measure on a ref inside an effect apply. If the value
  should re-run the effect, read it in the compute. Never use `untrack` to clear `STRICT_READ_UNTRACKED`,
  and never in a component body.
- Effects never compare: apply and the previous cleanup rerun whenever compute reruns. Skip unchanged
  values by reading a memo in compute. Cleanup is the function returned from apply.
- Land a write on its own (close before a user callback that may navigate) with `onFlush`, from
  handlers or effect applies only.
- `<For>`: default gives raw item + index accessor; `keyed={false}` gives item accessor + number.
  `<Show>`/`<Match>` callbacks and `<For>` factories are owners, not tracking scopes: read accessors in
  JSX or in a memo created inside, not at the top. A `<Show>` render callback needs a required parameter.
- Event props bind once: `onClick={cond() ? a : b}` never re-evaluates. Decide inside a stable handler.
- Inputs are not strictly controlled: `value={x()}` writes only when its binding re-runs, and any other
  dynamic attribute in the template re-runs it. Keep typing in a draft signal, commit on change, and set
  `e.currentTarget.value = next` when rejecting input.
- Refs run before attachment (`el.isConnected === false`). Assign only
  (`moraine/ref-callback-assign-only`); react from `createEffect`/`createRenderEffect`/`onSettled`.
- Context holds subtree state; module scope is shared across SSR requests, so keep it to constants and to
  state touched only from handlers and effects. A default-less context throws outside its provider; do not
  wrap it in a re-throwing hook (Moraine: `createContextProvider`).
- Async lives in computations: `createMemo(() => fetchX(id()))` under `<Loading>`, `<Errored>` for
  failures, `isPending(() => x())` for in-flight indicators, `refresh()` after writes. Never return JSX
  from an async memo (`ASYNC_MEMO_ELEMENT`).

## 2. Component architecture

- **One owner of cross-part state.** The root builds ids, merged props, and a single `context` object of
  accessors and actions (`open`, `close`, `generateId`, `registerContentId`, `disabled`, `orientation`).
  Parts read `context.x()` in JSX or effects and never own shared state. An accessor outside a provider
  throws a readable error naming the root.
- **Defaults.** `merge({ id: defaultId, orientation: 'horizontal' }, props)`, then `omit` the consumed
  keys and spread the rest on the host. `merge` treats an explicit `undefined` as a value; use
  `mergeDefinedProps` (undefined falls back) or re-read with `?? default`.
- **Controlled/uncontrolled.** `undefined` means uncontrolled. Controlled mode calls `onChange` with the
  proposed value and does not move state; uncontrolled updates and calls `onChange` only when the value
  changed. Moraine: `createControllableValue`; props follow `x` / `defaultX` / `onXChange`.
- **Ids.** Root id defaults from `createUniqueId`/`createId`; every part defaults to `${rootId}-<part>`
  (`label`, `input`, `description`, `error-message`, `content`, `trigger-${value}`). A part that carries
  an ARIA association registers its id from an effect:
  `createEffect(() => id(), id => context.registerContentId(id))`, where register returns the unregister
  function, so custom ids keep `aria-labelledby`/`aria-describedby`/`for`/`aria-controls` correct.
- **Server fallback for associations.** Effects do not run on the server and a first render may precede
  registration, so readers fall back to the deterministic id while no id is registered:
  `registered() ?? (isServer ? generateId(part) : undefined)`; the error-message id only when invalid.
  Registered ids that other parts read live in signals (`createSignal(new Map(), { equals: false })`).
  Test that every association is present on the first render and in SSR HTML.
- **State attributes** are one derived object per host (`data-checked`, `data-indeterminate`,
  `data-expanded`/`data-closed`, `data-disabled`, `data-valid`/`data-invalid`, `data-highlighted`,
  `data-selected`, `data-orientation`), each `''` or `undefined`. Moraine: `*DataAttributes` via
  `useRecipe({ data })`; style with `data-*:` and `aria-*:` utilities.
- **Presence.** Content mounts under `<Show when={present()}>`; presence is
  `forceMount || open || undefined` and keeps content through exit animation. Overlay modal pieces are
  separate release-returning effects: focus trap, aria-hide outside, scroll lock, outside interaction.
- **Item registration and order.** Items register from an effect and return the unregister; the root
  sorts by DOM position (`compareDocumentPosition`, scanning from the end since inserts usually append)
  after registration. Notify outside listeners at the registration site with
  `untrack(() => onItemsChange?.(latest(items)))`, not from an effect mirroring state (`EFFECT_TEAR`).
- **Collections and focus.** A list state owns `selectedKey`, `focusedKey`, and `isFocused`. An item
  reads `focusedKey()` for `data-highlighted`, has `tabindex` `0` only on the focused key and `-1`
  otherwise (none under virtual focus), and focuses itself in an effect when `focusedKey` and
  `isFocused` match, calling `el.focus({ preventScroll: true })` untracked. Scroll the focused item with
  `nearest` semantics.
- **Events.** Run the user handler first, then the internal one, and let the internal one respect
  `defaultPrevented` (`composeEventHandlers([props.onKeyDown, internal.onKeyDown])`). Handlers may be the
  `[fn, data]` tuple (`callHandler`). Compose refs as `ref={[setRef, props.ref]}`; keep the element in a
  signal and react in an effect.
- **Effects returning data.** Compute returns one object of dependencies, apply acts on it and `prev`.
  `{ defer: true }` skips the initial run when a dispatch would fire on mount. `createTrackedEffect` only
  where a library cleanup depends on tracked reads (Floating UI `autoUpdate`); otherwise split form.
  Layout reads after first paint: `onSettled(() => queueMicrotask(measure))`.
- **User callbacks never run inside a memo.** A memo derives a value; call `onCollapse`/`onExpand`/
  `onChange` from a handler or from `createEffect(compute, apply)` comparing with `prev`, wrapped in
  `untrack`, because the callback usually writes a signal. Test that callbacks can set a signal.
- **Per-item state in `<For>` factories** is derived with `createMemo` created inside the factory.
- **Stores.** Draft setters (`setState(s => { s.list.push(x) })`); replace an item (`s.list[i] = {...}`)
  when array-level reactivity matters.

## 3. Pitfalls and fixes recorded in Kobalte's migration

| Symptom | Cause | Fix |
| --- | --- | --- |
| `STRICT_READ_UNTRACKED` from `ref()`/`isOpen()` in an effect apply | Imperative read inside apply | Put it in the compute if it must retrigger; otherwise `untrack` as a deliberate snapshot (`untrack(ref)?.dispatchEvent(...)`) |
| Throw from a user callback that sets a signal | Callback called inside `createMemo` | Pure memo + effect for the callback (`fb335cef`) |
| `EFFECT_TEAR` from an effect mirroring `items()` outward | Effect reading state it also feeds | Notify at the registration site with `latest(items)` (`2cc3f4b1`) |
| Missing `aria-labelledby` on first render and server | Ids registered in an effect | Deterministic fallback id; registry in a signal (`317383ef`, `form-control`) |
| Per-item reads never update in `<For>` | Factory is an untracked owner | `createMemo` inside the factory (`select/hidden-select-base.tsx`) |
| Effect reads a ref signal that is not set yet | Ref assigned after render | Track the ref signal in compute so the effect reruns on mount (`dialog-content.tsx`) |
| A parent handler sees stale open state after a nested handler closed it | The nested write is queued until the microtask flush | Do not branch on state a sibling handler just wrote; use event state (`e.defaultPrevented`) to know it was handled (`menu-content-base.tsx`) |
| Dependency primitive hydrates asymmetrically | Third-party primitive allocates differently per side | Fix upstream or replace; keep owners symmetric (`37164458`) |

## 4. Behavior requirements by family

Each item is something Kobalte does that a Moraine component of that family must also do (and test).

**Selectable item** (`selection/create-selectable-item.ts`)
- Selection timing by pointer type: mouse selects on `pointerdown` (primary button) unless
  `shouldSelectOnPressUp`; touch/pen select on `click`; keyboard selects on `keydown` of Enter or Space.
  Menus select on press up so the UI does not disappear mid-press.
- Touch toggles in multi-select (no modifiers); Shift extends; Ctrl/Cmd toggles non-contiguously; single
  mode deselects only when empty selection is allowed.
- `mousedown` on a disabled item is `preventDefault`ed so focus does not drop to `body`.

**Collection keyboard** (`selection/create-selectable-collection.ts`, `list/list-keyboard-delegate.ts`):
disabled items skipped, `Home`/`End`, wrap only with `loop`, Unicode typeahead that cycles repeated
characters, virtual focus mode, RTL flips horizontal arrows, `selectOnFocus` vs manual activation.

**Tabs**
- A tab is always selected: when the value is missing or the item was removed, choose the first enabled
  tab (first overall if all disabled), and set selection directly because replace/toggle ignore disabled.
- Focus follows the selected tab when selection changes and the list is not focused.
- Force-focus the trigger on click in WebKit; `aria-controls` only on the selected trigger.
- The indicator recomputes on selection, orientation, direction, and resize, and suppresses its transition
  while resizing. Panel `aria-labelledby` resolves on the first render.

**Dialog / modal**
- Modal: ignore focus-outside and right-click pointer-outside, aria-hide everything except the content
  and top-layer/live-announcer nodes, lock scroll, trap focus, return focus to the trigger with
  `preventScroll`.
- Non-modal: never dismiss when the target is inside the trigger (it already toggles); ignore a `focusin`
  that follows a `pointerdown` outside (Safari container with `tabindex`); skip focus return if the user
  interacted outside.
- Open/close auto-focus, escape, pointer-down-outside, focus-outside, and interact-outside are cancellable
  with `preventDefault`. Moraine exposes this through `closeOnEscape`, `closeOnOutsideClick`,
  `initialFocus`, and `onClosePrevented`.
- Only the top layer reacts to Escape and outside press; nested layers count as inside.

**Menu / submenu**
- Only the root menu is modal. Prevent `Tab`. Submenu key events bubble through portals, so ignore keys
  from other layers. Force close-on-escape when the list prevents it.
- Ignore repeating `keydown` that began on the trigger; open a submenu on `keydown`; restore visual focus
  to the parent when it closes.
- Pointer-grace polygon plus a short (about 100 ms) window before opening or closing a submenu. Do not use
  `event.movementX` (Safari reports `0`).

**Tooltip**
- Shared warm-up, cool-down, and skip-delay timers across tooltips: the first opens after `openDelay`, a
  neighbour opens immediately, and showing one closes the others.
- Hovering trigger or content cancels closing; moving through the polygon safe area between them does not
  close; a focus-only trigger mode; every timer guarded by `isServer`.

**Popper**
- Floating UI middleware order: offset (gutter plus arrow offset, shift) → flip (validate placements) →
  shift → size → hide → arrow, with `autoUpdate`, a `ResizeObserver` guard for jsdom, rounded
  `translate3d` coordinates, RTL through `platform.isRTL`, and CSS variables for anchor width, available
  size, and transform origin. The positioner copies the content's computed `z-index`.

**Hidden native controls**
- A visually hidden `<select>`/`<input>` supports autofill, native submission, and mobile next/previous
  field navigation. The companion text input is tabbable except while the trigger is focused or open, uses
  `font-size: 16px` (Safari zoom), and is `tabindex=-1` until the user has interacted.
- Dispatch native `input` then `change` (bubbling, cancelable) when selection changes, deferred past mount,
  for form libraries; ignore internal change events; restore the default on form reset.

**Checkbox / toggle**: root `preventDefault`s `pointerdown` while the input is focused so it does not
blur; indeterminate is presentational only and adds no third submitted value.

**Toast**: store-driven queue (`dismiss` flag, then `remove`), regions marked as top layer, timeouts that
pause on hover/focus and when the page is idle.

## 5. Moraine landing zone (verify it is sufficient before relying on it)

| Concern | Kobalte | Moraine today |
| --- | --- | --- |
| Controlled value | `createControllableBooleanSignal`, `createDisclosureState`, `createToggleState` | `createControllableValue` (`src/shared/controllable-value.ts`) |
| Open/mount/exit | `createDisclosureState` + `createPresence` | `createDisclosureState` (`src/shared/disclosure-state.ts`) + `createTransitionPresence` |
| Ids | `createUniqueId`, `generateId(suffix)` | `createId`, `toIdSegment` |
| Id registration | `createRegisterId` + effect | `useRegisteredContentId`, `createContentAnatomy`, `publishElement` |
| Defaults | `merge` (+ `?? default`) | `mergeDefinedProps` (`src/shared/utils.ts`) |
| Handlers | `callHandler`, `composeEventHandlers` | `callHandler` returns `{ defaultPrevented, result }` |
| Render-prop children | `children(() => fn(state))` | `resolvePropsChildren` then `renderWithProps` |
| State attributes | dataset memo | `*DataAttributes` via `useRecipe({ data })` |
| Field wiring | `createFormControl` + context | `useFormField`, `Field` context, `mergeFieldAriaAttributes` |
| Form reset / hidden input | `createFormResetListener`, `visuallyHiddenStyles` | `useFormReset`, `HiddenInput`, `useHiddenInputValidation` |
| Dismiss / outside / stack | `DismissableLayer`, `layer-stack` | `useOverlayInteraction`, `overlay-stack.ts`, `outside-press.ts` |
| Modal pieces | `createFocusTrap`, `createHideOutside`, `createPreventScroll` | `containFocusInContainer`, `acquireAriaHideOutside`, `acquireBodyScrollLock` |
| Positioning | `Popper*` | `Popper`, `useFloatingPosition`, `usePositionerZIndex` |
| Collections | `createSelectableCollection/Item`, `ListKeyboardDelegate`, `createTypeSelect` | `createSelectableCollectionNavigation`, `createTypeahead` |
| Hover timing | module timers + polygon | `hover-delay.ts`, `popper.tsx` |

Moraine does not depend on `@solid-primitives/*`. Extract a shared helper under `src/shared/` or
`components/shared/` only when more than one component family needs it.

## 6. Kobalte mechanisms that conflict with Moraine rules

Keep the behavior; change the mechanism.

- `ownedWrite: true` ref signals, and registering during render with `untrack(() => context.registerX(id))`:
  use `publishElement` or an effect plus a deterministic server fallback.
- `children(() => typeof body === 'function' ? body(state) : body)` and repeated `props.children` reads:
  use `resolvePropsChildren`/`renderWithProps`; render functions need a required parameter.
- `as`/`Polymorphic`/`ElementOf`, unstyled parts, string `style` unions: Moraine uses recipes and
  `JSX.CSSProperties` objects.
- Prop names `isOpen`, `isDisabled`, `onChange`, `validationState`, top-level `*RenderProps`: follow the
  `AGENTS.md` naming section.
- `data-kb-*` hooks: Moraine exposes `data-slot` plus recipe `data-*` state.
- Lifecycle work in ref callbacks, one-argument `createEffect`, `onMount`, `createResource`, `Suspense`,
  `classList`, `.Provider`: invalid in Solid 2 or lint-forbidden here.

## 7. Review checklist

- [ ] No destructured props; accessors passed as values.
- [ ] Every effect is `(compute, apply)`; cleanup returned from apply; no write in compute or memo.
- [ ] No user callback invoked from a memo.
- [ ] No top-level reactive read in a component body; `untrack` only as a deliberate snapshot.
- [ ] No Solid 1.x names; DOM attributes lowercase; event props camelCase; `style` is an object.
- [ ] `<Show>`/render-function callbacks declare a required parameter; per-item reads in `<For>` go through
      memos.
- [ ] Cross-part ids default deterministically, register through effects, and have server fallbacks.
- [ ] Behavior in section 4 for the touched family is covered by tests (keyboard, pointer type, disabled,
      RTL, controlled/uncontrolled, cleanup).
- [ ] Divergences from Kobalte are intentional and stated.
- [ ] No new `[CODE]` diagnostics.

## 8. Validation

```sh
pnpm vitest run <focused-test-files>   # build first when a test reads dist/
pnpm run qa                            # lint --fix, format, typecheck; review the diff
pnpm run test:diagnostics              # Solid 2 dev diagnostics must stay at or below the baseline
pnpm run test                          # full suites before merge
```

When a diagnostic fires, open its section in
`node_modules/solid-js/skills/reactivity-diagnostics/SKILL.md`, fix the cause, and rerun.
