# AC Dialogs

A plan to give every dialog that opens under the Astral Cartographer shell an AC look — dark, token-driven, draggable and resizable — and to convert editor dialog content to shell components progressively.

## Decisions

1. **Scope**: AC chrome for all dialogs — editors, tools, prompts, pickers, message/confirm boxes, the Assistant.
2. **Surface**: opaque chrome and body (no translucency or blur) for table readability.
3. **Placement**: dialogs always open centered on the globe; positions are not remembered.
4. **Content**: ship on a legacy theme bridge (Phase 2) and convert editors to shell components progressively (Phase 3).
5. Each phase commits and pushes to `ui` when done; `main` receives the work through a `ui → main` PR.

## Current architecture (what we build on)

- **One chrome.** `src/ui/dialog/dialog.ts` (`DialogManager`) builds the titlebar, content, button pane, resize handles and modal overlay for every dialog: ~120 `Dialog.open` call sites across ~70 controller files. Drag (title bar), 8-way resize, minimize/reset/close, stacking and geometry options all already exist there, with a per-dialog `className` option.
- **One chrome stylesheet.** `src/ui/dialog/dialog.css` owns the chrome look; its contract is that nothing outside it styles its classes — documented custom properties are the extension point.
- **Editor content paint** comes from `index.css` rules over the dialogs' markup, using a mix of legacy theme variables and hard-coded light colors.
- **The legacy theme variables** (`--bg-opacity`, `--bg-main`, `--bg-lighter`, `--bg-light`, `--light-solid`, `--dark-solid`, `--header`, `--header-active`, `--bg-disabled`, `--bg-dialogs`) are set on `:root` by `options-tab.ts` from the user's UI color, so they can be overridden on any subtree — including inside a dialog.

## Approach

- **Chrome = the existing Dialog component, re-skinned by tokens.** Never forked. Variable-ize `dialog.css` (`--dialog-*`, today's values as defaults), then let the shell override those tokens when it is mounted. All ~120 call sites convert at once; drag/resize/stacking code paths are untouched.
- **Content = bridge now, components progressively.** A bridge stylesheet themes the shared legacy editor classes under AC dialogs so every editor is usable dark immediately; per-editor conversion to shell components follows, deleting bridge rules as it lands.

## Phase 1 — AC chrome

- [x] `dialog.css`: declare the `--dialog-*` tokens on `.dialog-window` with today's values as defaults (list below) and replace the literals.
- [x] `src/shell/styles/dialog.css`: under `body.astral-shell-active .dialog-window`, map the tokens to the AC palette (`--ac-*`), opaque body and titlebar, AC radius and shadow.
- [x] Verify: drag, all 8 resize handles, minimize/reset/close, stacked dialogs, modal overlay, message/prompt/confirm helpers, Assistant.

Token list (default → becomes under AC): `--dialog-bg` (inherit / `--bg-dialogs`), `--dialog-border` (`#5e4fa2`), `--dialog-fg` (`#333333`), `--dialog-link` (`#333333`), `--dialog-titlebar-bg` (`var(--header)`), `--dialog-titlebar-border` (`var(--dark-solid)`), `--dialog-titlebar-fg` (`#ffffff`), `--dialog-titlebar-button-border` (`#c5c5c5`), `--dialog-titlebar-button-active` (`#5d4651`), `--dialog-buttonpane-border` (`#dddddd`), `--dialog-button-bg` (`#f6f6f6`), `--dialog-button-fg` (`#454545`), `--dialog-button-border` (`#c5c5c5`), `--dialog-button-active` (`#5d4651`), `--dialog-pressed-bg` (`#ecd8d8`), `--dialog-pressed-border` (`#a6a6da`), `--dialog-range-track` (`#d4d4d4`), `--dialog-range-thumb` (`#e9e9e9`), `--dialog-range-thumb-border` (`#9b9b9b`), `--dialog-scrollbar` (`#aaaaaa`), `--dialog-scrollbar-hover` (`#666666`), `--dialog-overlay` (`rgba(170,170,170,0.3)`), and new `--dialog-radius` (none → AC radius) and `--dialog-shadow` (none → AC shadow).

## Phase 2 — Legacy content bridge

- [x] `src/shell/styles/legacy-content.css`, scoped to AC dialogs:
  - [x] Remap the legacy theme variables inside dialogs to AC values (`--header`, `--header-active`, `--dark-solid`, `--light-solid`, `--bg-main`, `--bg-light`, `--bg-lighter`, `--bg-disabled`, `--bg-dialogs`).
  - [x] Restyle the shared overview kit once: `.table`, `.header`, `div.states` (+ `.hovered`/`.selected`/`.active`/`.Self`), `.totalLine`, `.sortable`, `.editorDialog`, `.editorFilters`, `.editorToolbar`, `.compact`, `.burgsFilterButton`, `.editorLine`, `.unitsHeader`, `.hiddenIcon`, `.info-line`, `.separator`, `.drag-trigger`, `.coaIcon`, `.checkbox`/`.checkbox-label`, `fieldset`, dialog `input`/`select`/`textarea`, scrollbars.
  - [x] Quill (Notes editor) dark overrides.
- [ ] Verify: open every entry of the Editors tab over a bright globe; text legible, inputs visible, nothing light-flashing.

## Phase 3 — Component conversion (incremental)

- [x] `astral-table`: the overview editors' table tree (`.editorDialog` → `.table` → `.header` → rows → `.totalLine`) is themed by `src/shell/styles/table.css`; the column-visibility picker in `src/ui/dialog/table.ts` follows the AC tokens. Legacy class names stay until editors convert. Feedback applied: the table surface is a step lighter (`--ac-raised`) and rows are zebra-striped; the editor toolbar is an AC icon-button strip. Table dialogs size to their columns: `initColumnVisibility` marks the content `data-editor-table`, and the Dialog component opens or resizes it at `fit-content`, so every overview gets the width without a per-editor option.
- [ ] New shell components as further gaps appear: `astral-toolbar`, `astral-icon-button`, `astral-badge`, editor form rows, editor sub-tabs.
- [x] Conversion order: States/Burgs/Provinces (they share the table builder — one conversion covers every overview editor) → Cultures/Religions/Routes/Markets/Military overviews → form editors (burg, river, lake, route, regiment, zone, biome, units — themed by `src/shell/styles/form.css`) → specials: Heightmap brushes/template editor, Emblems and Battle screen (dark-native already).
- [x] Each conversion deletes the bridge rules it obsoletes and updates that editor's tests.
- [ ] **TBD — Style suite**: its Editors-tab chip is removed for now (the suite needs a proper AC entry point); revisit when one exists.
- [x] **Removed — World Configurator**: superseded by Orogen; its Editors-tab chip is gone. The core dialog stays for non-AC use and remains reachable under AC (map commands, lifecycle restore, the 3D options dialog) — so its bridge rules stay too.
- [x] **Removed — Wrap Tool, Villain Schemes**: their Editors-tab chips are gone; the dialogs remain for legacy/core use.
- [ ] **OBE — Assistant**: a complete redo is planned; skip conversion until then.

## Phase 4 — Cleanup

- [x] `AGENTS.md`: dialog rules — chrome contract stays in `src/ui/dialog`; AC themes it via `--dialog-*`; new content uses shell components; `legacy-content.css` documented as the shrinking exception.
- [x] `CONTEXT.md`: point at the plan.
- [ ] `legacy-content.css`: delete when nothing uses it. **Not yet** — it still themes the legacy classes the Phase 3 conversions haven't replaced (form controls, spot fixes, Quill, scrollbars). Revisit as each editor converts; the file's rules are grouped so dead sections can be dropped per conversion.

## Phase 0 audit

### Chrome literals → tokens

`dialog.css` hard-codes: window border `#5e4fa2`; text `#333333` (window, content, links); titlebar text `#ffffff`; titlebar-button border `#c5c5c5`, active `#5d4651`; pressed button `#ecd8d8` / `#a6a6da`; range track `#d4d4d4`, thumb `#e9e9e9` / `#9b9b9b`; scrollbars `#aaaaaa` / `#666666`; button pane border `#dddddd`, text `#333333`; buttons `#f6f6f6` / `#454545` / `#c5c5c5`, active `#5d4651`; overlay `#aaaaaa` at 0.3. The window background is `inherit` from `#dialogs` (`var(--bg-dialogs)`). The window has no radius or shadow today. See the Phase 1 token list for the mapping.

### Legacy variable set

All ten variables above are set on `document.documentElement` by `options-tab.ts` from the user's UI color (`themeColor` HSL). Overriding them on the dialog subtree re-themes every rule in `index.css` that uses them.

### Content class inventory

- **Shared overview kit** (Phase 2 bridge targets — one pass covers ~20 overview editors): `.table`, `.header`, `div.states` and its state classes, `.totalLine`, `.sortable`, `.editorDialog`, `.editorFilters`, `.editorToolbar`, `.compact`, `.burgsFilterButton`, `.editorLine`, `.unitsHeader`, `.hiddenIcon`, `.info-line`, `.separator`, `.drag-trigger`, `.coaIcon`, `.placeholder`, `.burgFeature`, `.checkbox`/`.checkbox-label`, `div.textual`, `div.label`, dialog `fieldset`, `input.paired`/`.long`, `.biome*` fields, `.unitsBottom`.
- **Bespoke per editor** (Phase 3): battle screen + regiment selector, relief editor + pool/rules, template editor + brushes, world controls, military options, diplomacy `.matrix-table`, color swatches (`.colorsContainer`, `.color-div`), emblem editor, Notes (Quill), charts, elevation profile, hierarchy trees, share buttons, delve screens, pointmap editor, icon picker.
- **Out of scope** (map layers and page chrome, not dialog content): `#map` internals, `#labels`, rulers, `#options`/`#subtabs` (legacy panel, hidden under AC), tooltips, tour.

### Inline paint audit

79 inline `style="…color/background/fill/stroke…"` attributes and 20 JS paint assignments (`color` 9, `background` 7, `backgroundColor` 2, `stroke` 1, `fill` 1) across controllers. Most are **data-driven** (state, province, faction, burg colors) and must stay data-driven — on dark they need a contrast outline rather than a theme color. Any that encode *theme* colors get fixed during Phase 2/3 conversions. 24 `className:` literals feed titlebar buttons and controls and keep working through `dialog.css`.

### Call-site inventory

~120 `Dialog.open` call sites across ~70 controller files, plus the `Dialog` helpers (`message`, `prompt`, `confirm`) and the Assistant. All convert with the chrome.

## Risks

- Inline data-driven colors can't be bridged by CSS — contrast fixes land per editor in Phase 3.
- Canvas/SVG previews (heightmap, emblems, charts) and Quill need bespoke dark handling in Phase 2/3.
- Unit tests that assert editor markup move in Phase 3 (CSS-only in Phases 1–2); e2e locators (`.dialog-window` etc.) survive all phases because the DOM structure does not change.
- Dark themes can hide "disabled" and "readonly" states — each conversion checks them.
