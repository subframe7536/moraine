# Studying Kobalte (reference)

Open this only when the distilled guidance in `../SKILL.md` does not cover a behavior and you need
to read Kobalte directly. Verified against Kobalte `2.0.0` (`e3b56972`). The `kobalte/` checkout is
gitignored; clone `kobaltedev/kobalte` there if it is missing.

## Where things are

- `kobalte/packages/core/src/<component>/`: components. `kobalte/packages/utils/src/`: events,
  scroll, polygon helpers. `kobalte/MIGRATION.md`: the Solid 1.x → 2.0 changes Kobalte itself applied.
- Layers: `utils` → `primitives` (disclosure/toggle state, register-id, DOM collection, tag name) →
  shared infrastructure (`form-control`, `popper`, `dismissable-layer`, `selection`, `list`, `i18n`) →
  components.
- Largest families (lines): select 6.4k, combobox 6k, calendar 4.7k, menu 3k, resizable 2.7k,
  radio-group 2.7k, toast 2.4k. The big ones are built on `selection` + `list` + `popper` +
  `dismissable-layer` + `form-control`.

## Reading a component

1. `*-context.tsx` (what the root shares), `*-root.tsx` (state, ids, merged props), the parts
   (`*-trigger`, `*-content`, `*-item`), then `*.test.tsx`.
2. File header comments credit the original implementation: react-spectrum (`@react-aria/*`:
   selection, checkbox, toggle, radio), radix-ui (dialog, dismissable layer), ariakit (collection,
   tag name), zag (layer stack). Open the original when intent is unclear.
3. Inline comments usually record the browser quirk or bug behind a non-obvious line (Safari focus,
   iOS VoiceOver, `movementX` returning `0`, key events bubbling through portals, a queued signal write
   not visible until the next microtask flush).
4. `git -C kobalte log --oneline -- packages/core/src/<component>` then `git show <sha>`. Each `fix:`
   commit is a bug a user hit, usually with a regression test. Solid 2 migration commits worth reading:
   `217cba2a`, `e8c2a10d`, `d3f8b4d7`, `fb335cef`, `2cc3f4b1`, `317383ef`.
5. Useful files: `dialog/dialog-content.tsx`, `menu/menu-content-base.tsx`, `menu/menu-sub-trigger.tsx`,
   `tooltip/tooltip-root.tsx`, `popper/popper-root.tsx`, `selection/create-selectable-item.ts`,
   `selection/create-selectable-collection.ts`, `list/list-keyboard-delegate.ts`,
   `primitives/create-dom-collection/*`, `form-control/create-form-control.tsx`,
   `select/hidden-select-base.tsx`, `tabs/*`, `toast/toast-store.ts`.

## Porting a behavior

1. Name the behavior, not the component ("close on Escape in nested layers", "tabs always have a
   selected tab").
2. Locate it in Kobalte (above) and read the test that locks it.
3. Reproduce the gap in Moraine with a failing test using the flushing wrapper in
   `src/test-util/testing-library.ts` (`flush()` before asserting; writes lag reads).
4. Implement in the existing owner of that behavior, following the rules in `../SKILL.md`.
5. Check the server: associations present in SSR HTML via deterministic fallback ids, same owner order
   on both sides (`hydrateFixture` in `src/test-util/ssr-test.ts`; see `build-ssr-safe-component`).
6. Run the validation commands in `../SKILL.md`, then summarize what was adopted, what diverged and
   why, and what remains. `parity-port` has the full audit checklist.
