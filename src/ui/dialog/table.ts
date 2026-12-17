import { isMobile } from "@/utils/environment";
import { t } from "@/utils/i18n";
import { findEl } from "@/utils/node-utils";
import { capitalize } from "@/utils/string-utils";
import { Dialog } from "./dialog";
import { dialogState } from "./state";

const EDITOR_PAGE_SIZE = 100;
const EDITOR_PAGE_SIZE_MOBILE = 20;

const defaultPageSize = () => (isMobile() ? EDITOR_PAGE_SIZE_MOBILE : EDITOR_PAGE_SIZE);

export type TableView<T> = { rows: T[]; all: T[]; page: number; totalPages: number; total: number };

type EditorTable<T> = {
  view: () => TableView<T>;
  goto: (page: number) => void;
  refresh: () => void;
  reset: () => void;
};

/** A table holds its data for the dialog `dialogId` and forgets it when the dialog closes */
export function initEditorTable<T>({
  dialogId,
  getData,
  onUpdate,
  pageSize
}: {
  dialogId: string;
  getData: () => T[];
  onUpdate: (view: TableView<T>) => void;
  pageSize?: number;
}): EditorTable<T> {
  let page = 1;
  const empty = (): TableView<T> => ({ rows: [], all: [], page: 1, totalPages: 1, total: 0 });
  let current = empty();
  let watched: HTMLElement | null = null;

  const forget = () => {
    current = empty();
    watched = null;
  };

  const refresh = () => {
    const size = pageSize ?? defaultPageSize();
    const all = getData();
    const total = all.length;
    const totalPages = Math.max(1, Math.ceil(total / size));
    page = Math.min(Math.max(1, page), totalPages);
    const start = (page - 1) * size;
    current = { rows: all.slice(start, start + size), all, page, totalPages, total };
    onUpdate(current);
    syncTableEditorColumns(dialogId);
    const dialog = findEl(dialogId);
    if (dialog && dialog !== watched) {
      watched = dialog;
      dialog.addEventListener("dialog:close", forget, { once: true });
    }
  };

  return {
    view: () => current,
    goto: (p: number) => {
      page = p;
      refresh();
    },
    refresh,
    reset: () => {
      page = 1;
      refresh();
    }
  };
}

export const getRowId = (el: HTMLElement): number => +(el.closest<HTMLElement>("[data-id]")?.dataset.id ?? "-1");

export function renderEditorPagination(
  footer: HTMLElement,
  view: { page: number; totalPages: number },
  onGoto: (page: number) => void
): void {
  let nav = footer.querySelector<HTMLElement>(":scope > .editorPagination");
  if (!nav) {
    footer.style.display = "flex";
    footer.style.flexWrap = "wrap";
    footer.style.alignItems = "center";
    footer.style.width = "0";
    footer.style.minWidth = "100%";
    nav = document.createElement("div");
    nav.className = "editorPagination";
    nav.style.cssText = "margin-left: auto; display: inline-flex; gap: 0.3em; align-items: center;";
    footer.appendChild(nav);
  }

  if (view.totalPages <= 1) {
    nav.style.display = "none";
    nav.innerHTML = "";
    return;
  }
  nav.style.display = "inline-flex";
  nav.innerHTML = /* html */ `
    <button class="icon-left-open editorPagePrev" data-tip="${t("Previous page")}" style="padding: 0 4px;" ${view.page <= 1 ? "disabled" : ""}></button>
    <span>${t("Page {{- page}} of {{total}}", { page: `<input class="editorPageInput" type="number" min="1" max="${view.totalPages}" value="${view.page}" style="width: 3.5em" data-tip="${t("Jump to page")}" />`, total: view.totalPages })}</span>
    <button class="icon-right-open editorPageNext" data-tip="${t("Next page")}" style="padding: 0 4px;" ${view.page >= view.totalPages ? "disabled" : ""}></button>`;
  nav.querySelector<HTMLElement>(".editorPagePrev")?.addEventListener("click", () => onGoto(view.page - 1));
  nav.querySelector<HTMLElement>(".editorPageNext")?.addEventListener("click", () => onGoto(view.page + 1));
  nav.querySelector<HTMLInputElement>(".editorPageInput")?.addEventListener("change", event => {
    onGoto(Number((event.target as HTMLInputElement).value));
  });
}

export type EditorColumn<T = never> = {
  key: string;
  label?: string;
  icon?: string;
  width?: string;
  tip?: string;
  sortBy?: (item: T) => string | number;
  sortType?: "alpha" | "number";
  defaultSort?: "asc" | "desc";
  permanent?: boolean;
  hidden?: boolean;
  mobileHidden?: boolean;
  align?: "left" | "right";
  marginLeft?: string;
};

const isStretchableColumn = (column: EditorColumn): boolean => Boolean(column.label && !column.icon);

export function buildTracks(
  columns: EditorColumn[],
  hidden: Set<string>,
  minPx?: Map<string, number> | boolean,
  stretchToFill = true
): string {
  const ignoreWidth = minPx === true || minPx instanceof Map;
  const pxMap = minPx instanceof Map ? minPx : undefined;
  return columns
    .filter(column => !hidden.has(column.key))
    .map(column => {
      const px = pxMap?.get(column.key);
      const stretchable = isStretchableColumn(column);
      if (px && px > 0) return stretchable && stretchToFill ? `minmax(${px}px, ${px}fr)` : `${px}px`;
      if (ignoreWidth) return stretchable ? "minmax(min-content, 1fr)" : "min-content";
      if (!column.width) return "minmax(min-content, 1fr)";
      return stretchable ? `minmax(${column.width}, 1fr)` : `minmax(${column.width}, ${column.width})`;
    })
    .join(" ");
}

export function getLastVisibleIndex(columns: EditorColumn[], hidden: Set<string>): number {
  return columns.findLastIndex(column => !hidden.has(column.key));
}

export function renderEditorHeader({ dialogId, columns }: { dialogId: string; columns: EditorColumn[] }) {
  const defaultHidden = new Set(columns.filter(column => column.hidden).map(column => column.key));
  const lastVisibleIndex = getLastVisibleIndex(columns, defaultHidden);
  const cells = columns.map((column, index) => {
    const classes: string[] = [];
    if (column.sortBy) {
      classes.push("sortable");
      if (column.sortType === "alpha") classes.push("alphabetically");
      if (column.defaultSort) {
        const type = column.sortType === "alpha" ? "name" : "number";
        classes.push(`icon-sort-${type}-${column.defaultSort === "desc" ? "down" : "up"}`);
      }
    }
    const tip =
      column.tip ?? (column.sortBy && column.label ? t("Click to sort by {{column}}", { column: column.label }) : "");
    const attributes = [
      `data-col="${column.key}"`,
      classes.length ? `class="${classes.join(" ")}"` : "",
      column.sortBy ? `data-sortby="${column.key}"` : "",
      tip ? `data-tip="${tip}"` : ""
    ]
      .filter(Boolean)
      .join(" ");

    const style = [
      column.align === "right" ? "justify-content:flex-end" : "",
      column.marginLeft ? `margin-left:${column.marginLeft}` : ""
    ]
      .filter(Boolean)
      .join("; ");

    const button =
      index === lastVisibleIndex
        ? `<button id="${dialogId}ColumnsButton" data-tip="${t("Show or hide columns")}" class="icon-sliders" style="line-height: 0; padding: 0 .2em; margin-left: auto; flex-shrink: 0;"></button>`
        : "";
    const label = column.icon
      ? `<span class="${column.icon}"></span>`
      : column.label
        ? `<span>${column.label}</span>`
        : "";
    return `<div ${attributes}${style ? ` style="${style}"` : ""}>${label}${button}</div>`;
  });
  return `<div id="${dialogId}Header" class="header">${cells.join("")}</div>`;
}

type ColumnVisibilityState = { hidden: string[]; shown: string[] };

export function loadHiddenColumns(dialogId: string, columns: EditorColumn[]): Set<string> {
  const configurable = new Set(columns.filter(column => !column.permanent).map(column => column.key));
  const defaults = columns.filter(column => column.hidden).map(column => column.key);
  const saved = dialogState.get<ColumnVisibilityState | null>(dialogId, "columns", () => null);
  if (saved === null) {
    if (isMobile()) defaults.push(...columns.filter(column => column.mobileHidden).map(column => column.key));
  }

  const hidden = new Set(defaults.filter(key => configurable.has(key)));
  for (const key of saved?.hidden ?? []) if (configurable.has(key)) hidden.add(key);
  for (const key of saved?.shown ?? []) hidden.delete(key);
  return hidden;
}

export function saveHiddenColumns(dialogId: string, hidden: Set<string>, columns: EditorColumn[]): void {
  const configurable = columns.filter(column => !column.permanent).map(column => column.key);
  const saved = {
    hidden: configurable.filter(key => hidden.has(key)),
    shown: configurable.filter(key => !hidden.has(key))
  };
  dialogState.set(dialogId, "columns", saved);
}

export function restoreDefaultColumnVisibility(dialogId: string, columns: EditorColumn[]): Set<string> {
  dialogState.remove(dialogId, "columns");
  return loadHiddenColumns(dialogId, columns);
}

export function invertColumnVisibility(dialogId: string, columns: EditorColumn[]): Set<string> {
  const hidden = loadHiddenColumns(dialogId, columns);
  const inverted = new Set(
    columns.filter(column => !column.permanent && !hidden.has(column.key)).map(column => column.key)
  );
  saveHiddenColumns(dialogId, inverted, columns);
  return inverted;
}

const dialogColumnsRegistry = new Map<string, { columns: EditorColumn[]; modeHidden: Set<string> }>();

function effectiveHidden(dialogId: string): Set<string> {
  const entry = dialogColumnsRegistry.get(dialogId);
  if (!entry) return new Set();
  const hidden = loadHiddenColumns(dialogId, entry.columns);
  for (const key of entry.modeHidden) hidden.add(key);
  return hidden;
}

/** Measure each visible column's max min-content width across header and rows, then align all tracks */
export function syncTableEditorColumns(dialogId: string): void {
  const dialog = findEl(dialogId);
  if (!dialog?.classList?.contains("tableEditorDialog")) return;
  const entry = dialogColumnsRegistry.get(dialogId);
  const header = findEl(`${dialogId}Header`);
  if (!entry || !header) return;

  const hidden = effectiveHidden(dialogId);
  const visible = entry.columns.filter(column => !hidden.has(column.key));
  if (!visible.length) return;

  // Measure using pure min-content tracks so neither 1fr stretching nor row differences pollute cell widths
  dialog.style.setProperty("--table-columns", visible.map(() => "min-content").join(" "));

  // Temporarily size inputs to their value width and un-shrink selects so min-content fits real content
  const savedControls: Array<{ el: HTMLInputElement | HTMLSelectElement; styleAttr: string | null }> = [];
  for (const input of dialog.querySelectorAll<HTMLInputElement>(
    '.states [data-col] input:not([type="checkbox"]):not([type="color"]):not([type="radio"]), .states > input[data-col]:not([type="checkbox"]):not([type="color"]):not([type="radio"])'
  )) {
    savedControls.push({ el: input, styleAttr: input.getAttribute("style") });
    input.style.flex = "0 0 auto";
    input.style.width = "1px";
    input.style.minWidth = "0";
    const valueWidth = Math.ceil(input.scrollWidth);
    if (valueWidth > 0) input.style.width = `${Math.max(12, valueWidth + 6)}px`;
  }
  for (const select of dialog.querySelectorAll<HTMLSelectElement>(
    ".states [data-col] select, .states > select[data-col]"
  )) {
    savedControls.push({ el: select, styleAttr: select.getAttribute("style") });
    select.style.flex = "0 0 auto";
    select.style.minWidth = "0";
    select.style.width = "auto";
    if (!select.style.maxWidth) select.style.maxWidth = "14em";
  }

  const measureCell = (el: HTMLElement) => {
    const rectWidth = typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect().width : 0;
    return Math.ceil(Math.max(el.scrollWidth || 0, rectWidth || 0));
  };

  const minPx = new Map<string, number>();
  for (const column of visible) {
    const escaped =
      typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(column.key) : column.key;
    let needed = 0;
    const headerCell = header.querySelector<HTMLElement>(`:scope > [data-col="${escaped}"]`);
    if (headerCell) needed = Math.max(needed, measureCell(headerCell));
    for (const cell of dialog.querySelectorAll<HTMLElement>(`.states > [data-col="${escaped}"]`)) {
      needed = Math.max(needed, measureCell(cell));
    }
    if (needed > 0) minPx.set(column.key, needed);
  }

  for (const { el, styleAttr } of savedControls) {
    if (styleAttr === null) el.removeAttribute("style");
    else el.setAttribute("style", styleAttr);
  }

  // Always emit exact px tracks once measured (expanding stretchable columns in JS) so header and rows never diverge
  const tableEl = dialog.querySelector<HTMLElement>(":scope > .table");
  const containerWidth = tableEl && tableEl.clientWidth > 0 && tableEl.clientWidth <= 1000 ? tableEl.clientWidth : 980;
  const overhead = Math.max(0, visible.length - 1) * 6 + 10;
  const measuredTotal = Array.from(minPx.values()).reduce((sum, w) => sum + w, 0) + overhead;
  const finalPx = new Map(minPx);
  if (finalPx.size > 0 && measuredTotal < containerWidth - 2) {
    const stretchCols = visible.filter(col => isStretchableColumn(col) && (finalPx.get(col.key) ?? 0) > 0);
    const weightSum = stretchCols.reduce((sum, col) => sum + (finalPx.get(col.key) ?? 0), 0);
    const extra = containerWidth - 2 - measuredTotal;
    if (weightSum > 0 && extra > 0) {
      let distributed = 0;
      for (const col of stretchCols) {
        const base = finalPx.get(col.key)!;
        const add = Math.floor((extra * base) / weightSum);
        finalPx.set(col.key, base + add);
        distributed += add;
      }
      for (let i = 0, rem = extra - distributed; i < stretchCols.length && rem > 0; i++, rem--) {
        finalPx.set(stretchCols[i].key, finalPx.get(stretchCols[i].key)! + 1);
      }
    }
  }

  dialog.style.setProperty("--table-columns", buildTracks(entry.columns, hidden, finalPx, false));
}

function applyColumnVisibility(dialogId: string, hidden: Set<string>): void {
  const dialog = findEl(dialogId);
  const styleId = `${dialogId}ColumnsStyle`;
  let style = findEl<HTMLStyleElement>(styleId);
  if (!style) {
    style = document.createElement("style");
    style.id = styleId;
    document.head.appendChild(style);
  }
  style.textContent = Array.from(hidden)
    .map(key => `#${dialogId} [data-col="${key}"] {display: none}`)
    .join("\n");
  if (!dialog) return;

  const entry = dialogColumnsRegistry.get(dialogId);
  if (!entry) return;

  const isStandardTable = Boolean(dialog.classList?.contains("tableEditorDialog"));
  dialog.style.setProperty("--table-columns", buildTracks(entry.columns, hidden, isStandardTable));

  const lastVisibleIndex = getLastVisibleIndex(entry.columns, hidden);
  const header = findEl(`${dialogId}Header`);
  const lastVisibleCell = header?.querySelectorAll<HTMLElement>(":scope > [data-col]")[lastVisibleIndex];
  const button = findEl(`${dialogId}ColumnsButton`);
  if (lastVisibleCell && button) {
    lastVisibleCell.appendChild(button);
    const popup = findEl(`${dialogId}ColumnsPicker`);
    if (popup) button.insertAdjacentElement("afterend", popup);
  }
  if (isStandardTable) syncTableEditorColumns(dialogId);
}

export function setModeHiddenColumns(dialogId: string, keys: string[]): void {
  const entry = dialogColumnsRegistry.get(dialogId);
  if (!entry) return;
  entry.modeHidden = new Set(keys);
  applyColumnVisibility(dialogId, effectiveHidden(dialogId));
}

function bindColumnsPicker({
  dialogId,
  columns,
  onChange
}: {
  dialogId: string;
  columns: EditorColumn[];
  onChange: (hidden: Set<string>) => void;
}): void {
  const popupId = `${dialogId}ColumnsPicker`;
  const dialog = findEl(dialogId);
  let detachPopup: (() => void) | null = null;

  const cleanup = () => {
    detachPopup?.();
    detachPopup = null;
  };

  const button = findEl(`${dialogId}ColumnsButton`);
  if (!button) return;
  // a Dialog.destroy() close fires no dialog:close, so the mousedown handler below also cleans up
  dialog?.addEventListener("dialog:close", cleanup, { once: true });
  button.addEventListener("click", () => {
    const existing = findEl(popupId);
    if (existing) {
      cleanup();
      return;
    }
    cleanup();
    const hidden = loadHiddenColumns(dialogId, columns);
    const popup = document.createElement("div");
    popup.id = popupId;
    popup.style.cssText = /*css*/ `
      position: fixed;
      z-index: 100;
      width: max-content;
      min-width: 100px;
      max-height: 40vh;
      overflow-y: auto;
      white-space: nowrap;
      padding: 0.6em 0.4em;
      color: var(--ac-text);
      background: var(--ac-bg-solid);
      border: 1px solid var(--ac-border);
      border-radius: var(--ac-radius-sm);
      box-shadow: var(--ac-shadow);
    `;

    const getOption = (
      column: EditorColumn
    ) => /* html */ `<label style="display: flex; align-items: center; cursor: pointer;">
      <input class="native" type="checkbox" data-key="${column.key}" ${hidden.has(column.key) ? "" : "checked"} />
      ${column.label || capitalize(column.key)}
    </label>`;
    const options = columns
      .filter(column => !column.permanent)
      .map(getOption)
      .join("");
    popup.innerHTML = `${options}
      <div style="display: flex; justify-content: flex-end; gap: 0.2em; margin-top: 0.5em;">
        <button id="${popupId}Invert" type="button" class="icon-exchange" data-tip="${t("Invert columns visibility")}" aria-label="${t("Invert columns visibility")}"></button>
        <button id="${popupId}RestoreDefaults" type="button" class="icon-ccw" data-tip="${t("Restore default columns visibility")}" aria-label="${t("Restore default columns visibility")}"></button>
      </div>`;

    const updateCheckboxes = (updated: Set<string>) => {
      popup.querySelectorAll<HTMLInputElement>("input[data-key]").forEach(checkbox => {
        checkbox.checked = !updated.has(checkbox.dataset.key as string);
      });
    };

    popup.addEventListener("change", event => {
      const checkbox = event.target as HTMLInputElement;
      const updated = loadHiddenColumns(dialogId, columns);
      const key = checkbox.dataset.key as string;
      if (checkbox.checked) updated.delete(key);
      else updated.add(key);
      saveHiddenColumns(dialogId, updated, columns);
      onChange(updated);
    });

    popup.querySelector(`#${popupId}Invert`)?.addEventListener("click", () => {
      const inverted = invertColumnVisibility(dialogId, columns);
      updateCheckboxes(inverted);
      onChange(inverted);
    });

    popup.querySelector(`#${popupId}RestoreDefaults`)?.addEventListener("click", () => {
      const restored = restoreDefaultColumnVisibility(dialogId, columns);
      updateCheckboxes(restored);
      onChange(restored);
    });

    button.insertAdjacentElement("afterend", popup);
    const positionPopup = () => {
      const rect = button.getBoundingClientRect();
      const margin = 4;
      const { width: popupWidth, height: popupHeight } = popup.getBoundingClientRect();
      const fitsBelow = rect.bottom + 2 + popupHeight <= window.innerHeight - margin;
      const fitsAbove = rect.top - 2 - popupHeight >= margin;
      const top = fitsBelow || !fitsAbove ? rect.bottom + 2 : rect.top - popupHeight - 2;
      popup.style.top = `${Math.max(margin, Math.min(top, window.innerHeight - popupHeight - margin))}px`;
      popup.style.left = `${Math.max(margin, Math.min(rect.left, window.innerWidth - popupWidth - margin))}px`;
    };
    positionPopup();

    detachPopup = () => {
      popup.remove();
      document.removeEventListener("mousedown", close);
    };

    const close = (event: MouseEvent) => {
      // the owning dialog may be gone (Dialog.destroy fires no dialog:close); drop the stale handler
      if (!button.isConnected || (!popup.contains(event.target as Node) && event.target !== button)) cleanup();
    };
    document.addEventListener("mousedown", close);
  });
}

export function initColumnVisibility({
  dialogId,
  columns,
  onUpdate
}: {
  dialogId: string;
  columns: EditorColumn[];
  onUpdate?: VoidFunction;
}): void {
  const dialog = findEl(dialogId);
  const isStandardTable = Boolean(dialog?.classList?.contains("tableEditorDialog"));
  // marks a shared table dialog: the window sizes to its columns unless fixed via .tableEditorDialog
  dialog?.setAttribute?.("data-editor-table", "");
  dialogColumnsRegistry.set(dialogId, { columns, modeHidden: new Set() });
  applyColumnVisibility(dialogId, effectiveHidden(dialogId));
  if (!isStandardTable) Dialog.update(dialogId, { width: "fit-content" }); // an already-open dialog; a no-op before open

  const onChange = () => {
    applyColumnVisibility(dialogId, effectiveHidden(dialogId));
    if (!findEl(dialogId)?.classList?.contains("tableEditorDialog")) {
      Dialog.update(dialogId, { width: "fit-content" });
    }
    onUpdate?.();
  };
  if (isStandardTable) {
    dialog?.addEventListener?.("dialog:open", () => syncTableEditorColumns(dialogId));
  }
  bindColumnsPicker({ dialogId, columns, onChange });
  dialogState.onReset(dialogId, "columns", onChange);
}
