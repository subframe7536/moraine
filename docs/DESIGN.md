# Moraine documentation design contract

This document is the visual and interaction contract for the Moraine documentation site. The
preset supplies core colors, while `docs/unocss.config.ts` supplies documentation fonts and shadows;
route and component work must use those tokens instead of introducing a parallel docs system.

## Information architecture and page writing

The landing is independent. Header links lead to Docs (`/docs/getting-started`) and Components
(`/components`); these are navigation anchors, not ARIA tabs. The mobile Sheet starts with fixed,
vertically stacked Docs and Components links, separated from the independently scrolling directory
by a rule. Each link is 48 px tall, with sans-serif, 14 px, medium-weight text and a Lucide icon in a
24 px rounded tile. Start the links 16 px below the Sheet's top edge. Highlight Components for paths
starting with `/component` and Docs otherwise, using a muted surface, a thin border, and a short
2 px indicator at the start edge. Mark the selected section with `aria-current="location"`.
Ordinary section clicks navigate to their landing pages and close the Sheet; modified clicks preserve
browser behavior. Mobile and desktop directories show only the current surface, with all categories
expanded and no repeated surface heading. Previous/Next stays within the current surface; search
spans both.
Do not add a title or close-button row above the section links. Brand identity and the home link stay
in the page header. Dismiss the Sheet through its backdrop, Escape, or ordinary navigation; preserve
focus restoration to its trigger.
Docs groups are Overview, Guides, Styling, and Utils. Components groups are Overview,
General, Form, Navigation, and Overlay.

The Components overview is a grouped text-link directory: alphabetical within each category,
three or four columns on desktop and one or two on mobile. Use small badge labels when available.
No preview grid, card wall, or repeated description accompanies each link. Route descriptions
continue to support search, SEO, and agent Markdown.

Component pages lead with PageHeader, then Playground for simple visual changes. Optional annotated
Anatomy follows Playground. Usage is text and fenced code only: it teaches when to use the component
and how to compose it. Examples follow Usage with feature-oriented headings, realistic scenarios, and copyable Preview source.
Generated API tables are grouped under API Reference as Attributes, then Props. Keep a single source
for web and agent output.
Render Anatomy as a copyable text code block using the same tree as agent Markdown.
Do not re-list props, create a separate Import/Features/Related section, repeat native browser
keyboard behavior, or add examples only to show every variant and size. Simple components stay simple;
complex components explain their state and composition model.

## Product Character and Copy

The documentation is a calm, dense technical workbench: ruled surfaces, clear hierarchy, and
useful detail take priority over promotional treatment. It keeps the navigation rail, sticky
content header, readable article column, and contextual table of contents as the default shell.

Write direct, factual copy that explains component behavior, inputs, and constraints. Describe the
project lifecycle as **pre-1.0; breaking changes may occur**. Do not invent metrics, testimonials,
accessibility guarantees, browser-compatibility claims, or performance claims. State a limitation
when it is known rather than implying support that the source does not demonstrate.

Use `Usage` to explain choices, state models, composition, and consequences that a generated API table
cannot convey. Keep accessibility guidance beside the behavior it explains. Avoid standalone feature
lists and repeating native keyboard behavior where Moraine adds no special rule.

## Semantic Surfaces and Color Roles

Use the semantic variables configured in `docs/unocss.config.ts`; no raw documentation color
palette is allowed.

| Role           | Variables                                                                   | Use                                                                 |
| -------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Background     | `--background`, `--foreground`, with hover/active                           | Page canvas and default readable text.                              |
| Raised surface | `--card` / `--card-foreground` or `--popover` / `--popover-foreground`      | Examples, transient surfaces, and grouped content.                  |
| Border         | `--border`, `--input`                                                       | Rules, field boundaries, and quiet structural separation.           |
| Muted          | `--muted` / `--muted-foreground`, with hover/active                         | Quiet static surfaces, metadata, and secondary explanation.         |
| Accent         | `--accent` / `--accent-foreground`, with hover and active states            | Hover, highlight, and other interactive emphasis.                   |
| Action         | `--primary` / `--primary-foreground`, with hover/active and `--primary-ink` | Primary links, selected navigation, and deliberate calls to action. |
| Focus          | `--ring` with `--background` offset                                         | Keyboard focus treatment through `docs-focus-visible`.              |
| Secondary      | `--secondary` / `--secondary-foreground`, with hover/active and ink         | Co-equal brand anchor tone (slate default).                         |
| Neutral        | `--neutral` / `--neutral-foreground`, with hover/active and ink             | Monochrome anchor tone for soft badges and neutral actions.         |
| Info           | `--info` / `--info-foreground`, with hover/active and ink                   | Informational status.                                               |
| Success        | `--success` / `--success-foreground`, with hover/active and ink             | Confirmed completion and positive status.                           |
| Warning        | `--warning` / `--warning-foreground`, with hover/active and ink             | Caution paired with explicit text or an icon.                       |
| Danger         | `--danger` / `--danger-foreground`, with hover/active and ink               | Destructive actions, errors, and failure feedback.                  |

The built-in info, success, warning, and danger values use Moraine's tuned status palette; warning is
orange rather than yellow.

Form surfaces use `--control`, independently of `--input` boundaries and neutral tracks/separators.
Outline fields, unchecked choices, and upload controls use `control`; subtle fields use `muted`.
Both text-field variants retain the same boundary and shadow. Grouped containers own their surface;
child inputs stay transparent. Ordinary field text uses global `foreground`, with
`muted-foreground` for placeholders. There is no control foreground or state-token family.

The built-in light/dark control values are opaque RGB (255, 255, 255) / (23, 23, 23), while input
uses opaque RGB (229, 229, 229) / (47, 47, 47). Dark border uses opaque RGB (35, 35, 35).
The dark border and input values composite shadcn/ui's white alpha colors over the default dark
background. Opaque fills and boundaries keep their colors independent of the parent surface;
the backdrop retains its alpha. shadcn/ui's input-derived alpha treatment is intentional and
semantic; this is a Moraine theme extension and visual change. External palettes must define `--control` in
both themes. Primitive references and custom alpha remain valid; verify foreground, placeholder,
focus, validation, and field identification against the rendered surface. Dark control and card
share a value, so their boundary needs particular scrutiny; no blanket accessibility claim follows.

FileUpload's entire visible control, whether the drop area or the button variant, is the action and focus target. Its default and readonly
backgrounds use control; hover/active retain the existing background state colors, and dragging
retains muted fill. Border, focus, validation, and state selectors retain their existing behavior.
Previews and removal actions remain outside the picker hit area.

## Typography

Use the existing `font-sans` stack for page titles, section titles, body copy, metadata, and compact
controls. Use the existing `font-mono` stack only for code, API names, command lines, and other
literal values.

The scale is restrained: page titles are `text-2xl` on narrow screens and `sm:text-3xl`; section
titles follow the existing `docs-h2` through `docs-h5` hierarchy; body copy is `text-sm` with
`sm:text-base` only where readability needs it; metadata and compact UI are `text-xs` or
`text-sm`. Do not introduce one-off display sizes or decorative font treatments.

## Spacing and layout

The docs use the existing 4-point rhythm (`--spacing: 0.25rem`). Prefer spacing values that are
multiples of four pixels, and use a rule or surface change when sections need stronger separation.

| Token or area           | Contract                                                                     |
| ----------------------- | ---------------------------------------------------------------------------- |
| `docs-shell-width`      | Full viewport width for the shell and header content.                        |
| `docs-shell-header`     | 52 px (`h-13`) sticky header height.                                         |
| Header desktop inset    | 24 px at the start edge, aligned with navigation category text.              |
| `docs-anchor-offset`    | 24 px (`scroll-mt-6`) anchor margin; 64 px below `xl` to clear the TOC bar.  |
| `docs-content-gutter`   | 20 px on narrow screens and 32 px from `sm` upward.                          |
| `docs-article-measure`  | Maximum article width of 896 px (`max-w-4xl`).                               |
| `docs-navigation-width` | Desktop navigation rail width of 256 px (`w-64`).                            |
| `docs-toc-width`        | Desktop contextual TOC width of 240 px (`w-60`).                             |
| TOC sticky boundary     | Align below the 52 px header; its scrollable height accounts for the header. |

Below 1024 CSS pixels, content remains in one column with a compact header and complete navigation
in its mobile Sheet. At 1024–1279 pixels, show the full header and current-surface navigation rail.
Below 1280 pixels, provide a default-closed On This Page disclosure after the page title and actions;
selecting an anchor closes it. At 1280 pixels and above, show the contextual TOC on the right with
a bounded, independently scrollable height, without widening the article measure. Navigation links
in the mobile Sheet have at least 44 px hit areas, allow long names to wrap, and keep the active page
visible when opening. Ordinary navigation and path changes close the Sheet; modified clicks preserve
browser behavior. The page must never create horizontal overflow, and
primary control labels must remain on one line; controls may wrap as groups or move below content.

## Interaction states

Navigation, search, previews, code controls, and theme controls must all expose a visible keyboard
focus state using `docs-focus-visible`; hover never substitutes for focus. Hover gives quiet
foreground or surface feedback, active gives a small color or opacity change, and selected state is
distinguished with the action or accent surface plus text contrast.

Disabled controls remain recognizable, non-interactive, and preserve their label. Loading keeps the
current context visible, announces its state where the component supports it, and does not shift the
shell. Empty states explain what is absent and the next useful action. Error states use the
danger role with explicit text, rather than color alone. Search and theme controls keep compact
hit areas using `docs-compact-control` where their component API permits it.

## Usage and examples

Every interactive Playground has a clear preview and compact controls. Playgrounds do not include a
source panel. Usage uses fenced TSX. Examples use `Preview` blocks whose TSX is the copyable source.
Controls are chosen by the author to demonstrate meaningful behavior and must wrap or move below the
preview on narrow screens; they are not a generic property editor.

Playground sits under a `## Playground` heading. Frame the panel with a muted ribbon, 8 px on narrow screens and 12 px
from `sm`, between an outer `rounded-2xl` radius and an inner `rounded-xl` radius. Use semantic borders and
background colors, without additional elevation. Both outlines use the same opaque `input` color
to stay consistent across surfaces. The preview leads, with Props and Slots stacked in
the right pane from `md` and below the preview on narrow screens. Separate Slots from Props with a
full-width top rule that meets both edges of the control pane. Narrow-screen value controls use two
columns. Group switches below value controls; use two columns when their labels fit and let long
labels occupy a full row. On desktop, stack both groups in one column. Keep switch labels on one
line and preserve the visual order in keyboard navigation. Slot badges wrap within the control pane.

Keep `Usage` free of Preview widgets. Use fenced TSX there to teach API choices. Put live Previews
only in `Examples`, using concise feature-oriented headings (e.g. `Controlled`, `With icon`,
`Virtualization`) rather than describing the demo's fictional scenario, while keeping each
Preview a realistic task, composition, state transition, or layout constraint. A Preview is the copyable TSX source; keep its data and helpers in the same file.
Prefer replacing a redundant prop demonstration with a realistic task over adding examples to reach
a count. Do not add fake application chrome or duplicate Playground controls in standalone examples.

## Landing composition

The dedicated TSX landing route explains that Moraine provides styled SolidJS components which can
adapt to an application's design system. Lead with a compact centered title and description,
followed by primary actions and a package-manager-aware install command so the interactive theme
workbench begins near the first viewport on both desktop and mobile. Follow with a full-width
multi-component live preview controlled by a preset toolbar (Popover and Dialog on desktop; sticky
preset bar and bottom Drawer on mobile `< 768px`, with single-screen scene Tabs on mobile to prevent
excessive vertical stacking), then a focused architecture section comparing composite controls with
granular primitives, ecosystem adapters, and UnoCSS/Tailwind setup, and a compact footer with
relevant documentation paths and project metadata.
Documentation search and the sidebar own full component discovery.

The landing may use a wider measure than article pages, while keeping the same semantic colors,
typography, spacing, focus treatment, and motion rules. Real Moraine components are its primary
visual content. Each visible interactive control should have a meaningful local response. Use open
sections, spacing, and quiet rules to organize the landing. Reserve card framing for actual component
previews rather than enclosing every section in another card.

Do not use equal-card hero templates, generic feature-card grids, fabricated social proof, fake
browser chrome, or decorative assets that do not explain the component library.
