# UI scope

`src\shell\` defines the UI for this repo/project. All UI work lives here; do not change generator logic, data structures, or other non-UI code as part of it.

## Modular CSS

In all things, write modular, reusable CSS. The emphasis is on components that can be reused across the app, not one-off styling.

- **Component classes, not page selectors.** Style reusable building blocks (buttons, panels, dialogs, toolbars, lists, inputs, tabs) as self-contained classes. Never key styles off a specific tab, page, or DOM position.
- **One component, one place.** A component's styles live in one file and are shared. If the same rule appears twice, extract it into a component instead of copying it.
- **No location-specific overrides.** If a component needs to vary, add a modifier (`astral-btn--primary`) rather than re-styling it in context.
- **Keep components independent.** A component must look right wherever it renders: no reliance on a parent's markup, on inherited color or font, or on the legacy global rules (see below).
- **Before adding new CSS, check what exists.** Reuse or extend an existing component first; add a new one only when nothing fits.
- **When editing existing UI CSS**, prefer refactoring duplicated or page-specific rules into shared components over adding more.

## Layout

- `src/shell/styles/` holds one component per file (`button.css`, `panel.css`, `tabs.css`…). `src/shell/shell.css` imports them and holds only layout: the viewport, the root, and the seam with the legacy chrome.
- Import order is part of the contract: a file may only refine the blocks of files imported before it, so `shell.css` imports in dependency order.

## Naming

Namespaced BEM: `.astral-block`, `.astral-block__element`, `.astral-block--modifier`.

- Elements are flat: `.astral-topbar__dot`, never a nested block.
- State is a modifier on the element it changes: `.astral-tabs__tab--active`, `.astral-chip--active`. Never the legacy global `.active`, `.pressed` or `.hidden`.
- Compose by mixing blocks on one node instead of coupling them: `<button class="astral-btn astral-btn--ghost astral-tabs__tab">`. The mixed-in block adds only what differs; everything shared comes from the base block.

## Tokens

- `src/shell/styles/tokens.css` is the only place that defines `--ac-*` values: colors, spacing, radii, type, shadows, z-index and layout. They sit on `:root`, so components resolve them anywhere.
- Components reference tokens for everything shared. A value that belongs to one component alone (a dot's size, a track's height) may stay literal.

## Legacy rules that leak in

`index.css` still loads and styles elements globally, so a component must own every property it relies on:

- Set `font-family`, `font-size` and `color` on controls: the browser and `index.css` set their own for `button`, `input` and `select`.
- `index.css` hides every checkbox lacking `.native` and removes focus outlines. `.astral-check` out-specifies the first; every interactive block sets its own `:focus-visible`.
- A block that sets `display` beats the browser's `[hidden]` rule. `shell.css` restores it for everything inside `.astral-shell`, so render components inside the shell.

## Dialogs

- **Chrome lives in `src/ui/dialog`.** The `Dialog` component builds every window — titlebar, resize handles, button pane, overlay — and owns its look through the `--dialog-*` tokens declared in `dialog.css`. Never restyle `.dialog-*` classes from the shell; theme them by overriding the tokens in `src/shell/styles/dialog.css` (scoped to `body.astral-shell-active`).
- **Dragging, resizing, minimize and stacking stay in the Dialog component.** The AC theme changes the skin, not the behavior.
- **New dialog content uses shell components** (`astral-*` classes): the overview editors' table tree is themed by `table.css`, the record editors by `form.css`.
- **`legacy-content.css`** themes the legacy classes that not-yet-converted editors render. It shrinks as editors convert and is deleted when the conversion is done (see `docs/plans/ac-dialogs.md`).

## Table-Editors

Data-table overview dialogs (`.dialog.editorDialog.tableEditorDialog`) follow a uniform layout and behavior implemented across `src/ui/dialog/table.ts`, `src/ui/dialog/dialog.ts`, `src/index.css`, and `src/shell/styles/table.css`:

- **Window & sizing**: Add `.tableEditorDialog` to the dialog root (`Dialog` toggles `.dialog-table-editor` on `.dialog-window`). Window width is fixed at `1000px` (`max-width: calc(100vw - 16px)`), non-resizable (no resize handles), and capped at `max-height: 75vh` with thin custom scrollbars.
- **Section order** (top to bottom inside `.tableEditorDialog`):
  1. `.editorTopBar` *(only when add/remove has option controls)*: full width, wrapping, `justify-content: space-around`. If adding/removing is only a `+` or action icon with no extra inputs/selects, omit `.editorTopBar` and keep the button in `.editorToolbar`.
  2. `.table`: `width: 100%`, `overflow-x: auto`, `overflow-y: auto`. Holds `${dialogId}Header` (via `renderEditorHeader`) and `.states` rows (directly or inside `[id$="Rows"]`).
  3. `.editorFilters`: full width inline `flex-wrap: wrap`; search and each filter child cap at `max-width: 33%`.
  4. `.totalLine`: full width summary counts and pagination (`renderEditorPagination`).
  5. `.editorToolbar`: full width bottom icon strip; include at minimum refresh and save/export (`.icon-cw`, `.icon-download`) buttons plus any optionless add/remove actions.
- **Columns & alignment**:
  - Use `renderEditorHeader` + `initColumnVisibility` + `bindColumnSorting` so every column is sortable (where applicable) and `${dialogId}ColumnsButton` stays anchored at the right edge of the header.
  - Keep column `minPx` sizing automatic via `syncTableEditorColumns(dialogId)` (`min-content` measurement across header and rows — including `<input>` value width and `<select>` option width — resolved into pure `${px}px` `--table-columns` tracks so headers and every row align identically). Do not impose arbitrary width minimums or rely on per-row `fr` sizing.
  - Emit one `.states > [data-col="<key>"]` element per column in the exact column order; `.states > [data-col]` clips overflow (`overflow: hidden; text-overflow: ellipsis`).
  - Place any star column (`icon-star-empty`, e.g. `capital`) and other clickable/status icon columns (`port`, `market`, `edit`, `lock`, `remove`) together at the end of the column list and row template.
