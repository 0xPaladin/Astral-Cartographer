import "@/ui/elements/fill-box";
import { bodySwatchColor } from "@/bridge/system/system-look";
import { type BodyParamOverride, isLandable, type SystemModel, type SystemPortal } from "@/bridge/system/system-model";
import { Controllers } from "@/controllers";
import { ALIGNMENT_COLORS, ALIGNMENTS, type Alignment } from "@/data/culture-traits";
import { CULTURE_TYPES, type CultureType } from "@/data/culture-types";
import type { CelestialBody } from "@/model/system/solar-system";
import { hohmannTransfer, type SystemRoute } from "@/model/system/system-routes";
import type {
  BeltSociety,
  BodySociety,
  SystemCultureRecord,
  SystemPolityKind,
  SystemPolityRecord
} from "@/model/system/system-society";
import type { PlanetaryArchetype } from "@/types/planetary";
import { Dialog } from "@/ui/dialog/dialog";
import { bindColumnSorting, sortDataByColumns } from "@/ui/dialog/sorting";
import { dialogState } from "@/ui/dialog/state";
import {
  type EditorColumn,
  initColumnVisibility,
  initEditorTable,
  renderEditorHeader,
  renderEditorPagination,
  type TableView
} from "@/ui/dialog/table";
import type { FillBoxElement } from "@/ui/elements/fill-box";
import { ensureEl } from "@/utils/node-utils";
import { escapeHtml } from "@/utils/string-utils";
import type { AstralShellController, ShellState } from "../shell-state";

const DIALOG_POSITION = { my: "right top", at: "right-10 top+10", of: window } as const;

const POLITY_KINDS: readonly SystemPolityKind[] = ["nation", "house", "charter", "freehold", "syndicate", "possession"];

const CULTURE_COLORS = ["#38bdf8", "#f97316", "#a855f7", "#22c55e", "#eab308", "#ec4899", "#14b8a6"];

const LANDABLE_ARCHETYPES: readonly PlanetaryArchetype[] = [
  "terran",
  "lunar",
  "martian",
  "icy_moon",
  "titan",
  "volcanic"
];

const ATMOSPHERES = ["Breathable", "Filterable", "Inert", "Corrosive", "Toxic", "Trace", "Crushing"] as const;

function formatPatronLabel(model: SystemModel, originBodyId: string, cultureId: string): string {
  const worldName = model.bodies.find(b => b.id === originBodyId)?.name ?? originBodyId;
  const polities = model.society?.bodies[originBodyId]?.polities ?? [];
  const originPolity = polities.find(p => p.cultureId === cultureId) ?? polities[0];
  return originPolity ? `${originPolity.name} (${worldName})` : worldName;
}

function ensureDialogsHost(): HTMLElement {
  let host = document.getElementById("dialogs");
  if (!host) {
    host = document.createElement("div");
    host.id = "dialogs";
    document.body.append(host);
  }
  return host;
}

function clearTableRows(body: HTMLElement): void {
  for (const el of Array.from(body.querySelectorAll(":scope > .states"))) {
    el.remove();
  }
}

function bodyNameMap(model: SystemModel): Map<string, string> {
  return new Map(model.bodies.map(body => [body.id, body.name]));
}

function bodyOptionsHtml(model: SystemModel, selectedId: string): string {
  return model.bodies
    .map(
      body =>
        `<option value="${escapeHtml(body.id)}"${body.id === selectedId ? " selected" : ""}>${escapeHtml(body.name)}</option>`
    )
    .join("");
}

function lockCellHtml(locked: boolean | undefined): string {
  return `<span data-col="lock" data-tip="Lock (pin for save)" class="icon-lock${locked ? "" : "-open"} pointer"></span>`;
}

function subscribeDialogLifecycle(
  controller: AstralShellController,
  dialogId: string,
  suppressRef: { active: boolean },
  onSystemUpdate: () => void,
  onExtraClose?: () => void
): () => void {
  const unsub = controller.subscribe(state => {
    if (suppressRef.active) return;
    if (!document.getElementById(dialogId)) {
      unsub();
      return;
    }
    if (!state.system) {
      Dialog.close(dialogId);
      return;
    }
    onSystemUpdate();
  });
  return () => {
    unsub();
    onExtraClose?.();
    Dialog.destroy(dialogId);
  };
}

function withSuppressed(suppressRef: { active: boolean }, fn: () => void): void {
  suppressRef.active = true;
  try {
    fn();
  } finally {
    suppressRef.active = false;
  }
}

export interface EditorPanelMount {
  refresh(): void;
  destroy(): void;
}

// ============================================================================
// System Cultures Editor
// ============================================================================

const culturesDialogId = "systemCulturesEditor" as const;

interface SystemCultureRow {
  culture: SystemCultureRecord;
  homeName: string;
  lineageText: string;
  claims: number;
}

const cultureColumns: EditorColumn<SystemCultureRow>[] = [
  { key: "color", width: "1.2em", permanent: true },
  {
    key: "name",
    label: "Culture",
    width: "9.5em",
    permanent: true,
    sortBy: r => r.culture.name,
    sortType: "alpha"
  },
  {
    key: "home",
    label: "Homeworld",
    width: "8em",
    sortBy: r => r.homeName,
    sortType: "alpha"
  },
  {
    key: "lineage",
    label: "Lineage",
    width: "8.5em",
    sortBy: r => r.lineageText,
    sortType: "alpha"
  },
  {
    key: "type",
    label: "Type",
    width: "6.5em",
    sortBy: r => r.culture.type,
    sortType: "alpha"
  },
  {
    key: "alignment",
    label: "Alignment",
    width: "6.5em",
    sortBy: r => r.culture.alignment,
    sortType: "alpha"
  },
  {
    key: "development",
    label: "Dev",
    width: "4.5em",
    defaultSort: "desc",
    sortBy: r => r.culture.development
  },
  {
    key: "claims",
    label: "Claims",
    width: "4.5em",
    sortBy: r => r.claims
  },
  { key: "lock", width: "1.4em", permanent: true },
  { key: "remove", width: "1.4em", permanent: true }
];

/** Open the FMG table-based System Cultures Editor for the active star system. */
export function openSystemCulturesEditor(controller: AstralShellController): void {
  if (!controller.getState().system?.society) return;
  Dialog.close(culturesDialogId); // runs onClose so a previously mounted panel unsubscribes
  Dialog.destroy(culturesDialogId);
  const html = /* html */ `<div id="${culturesDialogId}" class="dialog stable editorDialog" style="width: fit-content"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(culturesDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemCulturesEditorPanel(controller, mountEl);
  Dialog.open(culturesDialogId, {
    title: "System Cultures Editor",
    width: "fit-content",
    resizable: false,
    position: DIALOG_POSITION,
    onClose: () => panel.destroy()
  });
}

/** Embed the System Cultures Editor table in `container`; refresh or tear it down via the returned handle. */
export function mountSystemCulturesEditorPanel(
  controller: AstralShellController,
  container: HTMLElement
): EditorPanelMount {
  if (!controller.getState().system?.society) return { refresh() {}, destroy() {} };
  const filterState = dialogState.get(culturesDialogId, "filters", () => ({ search: "" }));
  // embedded inside the System Editor dialog: close only this editor's standalone twin, never the host
  if (Dialog.isOpen(culturesDialogId)) Dialog.close(culturesDialogId);

  const suppressRef = { active: false };
  const getRows = (): SystemCultureRow[] => {
    const model = controller.getState().system;
    const society = model?.society;
    if (!model || !society) return [];
    const names = bodyNameMap(model);
    const cultNames = new Map(society.cultures.map(c => [c.id, c.name]));
    const claimCounts = new Map<string, number>();
    for (const body of Object.values(society.bodies)) {
      for (const polity of body.polities)
        claimCounts.set(polity.cultureId, (claimCounts.get(polity.cultureId) ?? 0) + 1);
    }
    for (const belt of Object.values(society.belts)) {
      for (const polity of belt.polities)
        claimCounts.set(polity.cultureId, (claimCounts.get(polity.cultureId) ?? 0) + 1);
    }
    const query = filterState.search.trim().toLowerCase();
    return society.cultures
      .map(culture => {
        const p1 = culture.parentCultureId ? cultNames.get(culture.parentCultureId) : undefined;
        const p2 = culture.coParentCultureId ? cultNames.get(culture.coParentCultureId) : undefined;
        const lineageText = p1 ? (p2 ? `${p1} + ${p2}` : p1) : "Root";
        return {
          culture,
          homeName: names.get(culture.homeBodyId) ?? culture.homeBodyId,
          lineageText,
          claims: claimCounts.get(culture.id) ?? 0
        };
      })
      .filter(row => {
        if (!query) return true;
        return `${row.culture.name} ${row.homeName} ${row.lineageText} ${row.culture.type} ${row.culture.alignment}`
          .toLowerCase()
          .includes(query);
      });
  };

  const renderRows = (view: TableView<SystemCultureRow>) => {
    const body = ensureEl("sysCulturesBody");
    const model = controller.getState().system;
    clearTableRows(body);
    if (!model?.society) return;
    const canDelete = model.society.cultures.length > 1;
    let lines = "";
    for (const { culture, homeName, claims } of view.rows) {
      const lineageOptions = [
        `<option value=""${!culture.parentCultureId ? " selected" : ""}>Root</option>`,
        ...model.society.cultures
          .filter(other => other.id !== culture.id)
          .map(
            other =>
              `<option value="${escapeHtml(other.id)}"${other.id === culture.parentCultureId ? " selected" : ""}>${escapeHtml(other.name)}</option>`
          )
      ].join("");
      lines += /* html */ `<div class="states" data-id="${escapeHtml(culture.id)}">
        <fill-box fill="${escapeHtml(culture.color)}" data-col="color" data-tip="Click to change color"></fill-box>
        <input data-col="name" class="cultureName" data-tip="Culture name" value="${escapeHtml(culture.name)}" />
        <select data-col="home" class="cultureHome" data-tip="Home world (${escapeHtml(homeName)})">${bodyOptionsHtml(model, culture.homeBodyId)}</select>
        <select data-col="lineage" class="cultureLineage" data-tip="Parent culture lineage">${lineageOptions}</select>
        <select data-col="type" class="cultureType">${CULTURE_TYPES.map(
          type => `<option value="${type}"${type === culture.type ? " selected" : ""}>${type}</option>`
        ).join("")}</select>
        <select data-col="alignment" class="cultureAlignment" style="color:${ALIGNMENT_COLORS[culture.alignment]}">${ALIGNMENTS.map(
          al => `<option value="${al}"${al === culture.alignment ? " selected" : ""}>${al}</option>`
        ).join("")}</select>
        <input data-col="development" class="cultureDev" type="number" min="0" max="100" step="1" value="${Math.round(culture.development)}" />
        <div data-col="claims" class="cultureClaims pointer" data-tip="Click to edit claims for this culture">${claims}</div>
        ${lockCellHtml(culture.lock)}
        <span data-col="remove" data-tip="Remove culture" class="icon-trash-empty pointer${canDelete ? "" : " placeholder"}"></span>
      </div>`;
    }
    body.insertAdjacentHTML("beforeend", lines);

    const footer = ensureEl("sysCulturesFooter");
    const avgDev = view.all.length
      ? Math.round(view.all.reduce((s, r) => s + r.culture.development, 0) / view.all.length)
      : 0;
    ensureEl("sysCulturesCount").textContent = String(view.all.length);
    ensureEl("sysCulturesAvgDev").textContent = String(avgDev);
    renderEditorPagination(footer, view, page => table.goto(page));
  };

  const table = initEditorTable<SystemCultureRow>({
    dialogId: culturesDialogId,
    getData: () => sortDataByColumns(culturesDialogId, getRows(), cultureColumns),
    onUpdate: renderRows
  });

  container.innerHTML = /* html */ `
    <div id="sysCulturesBody" class="table">${renderEditorHeader({ dialogId: culturesDialogId, columns: cultureColumns })}</div>
    <div id="sysCulturesFilters" class="editorFilters">
      <label for="sysCulturesSearch">Search: <input id="sysCulturesSearch" type="search" autocomplete="off" /></label>
    </div>
    <div id="sysCulturesFooter" class="totalLine">
      <div style="margin-left: 5px">Cultures:&nbsp;<span id="sysCulturesCount">0</span></div>
      <div style="margin-left: 12px" data-col="development">Avg Dev:&nbsp;<span id="sysCulturesAvgDev">0</span></div>
    </div>
    <div id="sysCulturesBottom" class="editorToolbar">
      <button id="sysCulturesRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysCulturesAdd" data-tip="Add culture" class="icon-plus"></button>
      <button id="sysCulturesReset" data-tip="Reset system society" class="icon-retweet"></button>
    </div>`;
  ensureEl<HTMLInputElement>("sysCulturesSearch").value = filterState.search;

  bindColumnSorting(culturesDialogId, table.reset);
  initColumnVisibility({
    dialogId: culturesDialogId,
    columns: cultureColumns,
    onUpdate: () => {
      if (document.getElementById(culturesDialogId)) Dialog.update(culturesDialogId, { position: DIALOG_POSITION });
    }
  });

  const updateCulture = (id: string, patch: Partial<SystemCultureRecord>, keepFocus: boolean) => {
    const cultures = controller.getState().system?.society?.cultures;
    if (!cultures) return;
    const next = cultures.map(c => (c.id === id ? { ...c, ...patch } : c));
    if (keepFocus) withSuppressed(suppressRef, () => controller.setSystemCultures(next));
    else controller.setSystemCultures(next);
  };

  const bodyEl = ensureEl("sysCulturesBody");
  bodyEl.addEventListener("input", event => {
    const target = event.target as HTMLInputElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    if (!id) return;
    if (target.dataset.col === "name") {
      updateCulture(id, { name: target.value }, true);
    } else if (target.dataset.col === "development" && Number.isFinite(target.valueAsNumber)) {
      const dev = Math.min(100, Math.max(0, Math.round(target.valueAsNumber)));
      updateCulture(id, { development: dev }, true);
    }
  });
  bodyEl.addEventListener("change", event => {
    const target = event.target as HTMLSelectElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    if (!id) return;
    if (target.dataset.col === "home") updateCulture(id, { homeBodyId: target.value }, false);
    else if (target.dataset.col === "lineage") {
      updateCulture(
        id,
        {
          parentCultureId: target.value || undefined,
          coParentCultureId: undefined
        },
        false
      );
    } else if (target.dataset.col === "type") updateCulture(id, { type: target.value as CultureType }, false);
    else if (target.dataset.col === "alignment") updateCulture(id, { alignment: target.value as Alignment }, false);
  });
  bodyEl.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const row = target.closest<HTMLElement>(".states");
    const id = row?.dataset.id;
    if (!row || !id) return;
    if (target.tagName === "FILL-BOX") {
      const box = target as FillBoxElement;
      void Controllers.ColorPicker.open(box.getAttribute("fill") || "#ffffff", nextFill => {
        box.fill = nextFill;
        updateCulture(id, { color: nextFill }, true);
      });
    } else if (target.classList.contains("cultureClaims")) {
      openCultureClaimsEditor(controller, id);
    } else if (target.dataset.col === "lock") {
      const culture = controller.getState().system?.society?.cultures.find(c => c.id === id);
      if (culture) updateCulture(id, { lock: !culture.lock }, false);
    } else if (target.classList.contains("icon-trash-empty")) {
      const cultures = controller.getState().system?.society?.cultures;
      if (!cultures || cultures.length <= 1) return;
      controller.setSystemCultures(cultures.filter(c => c.id !== id));
    }
  });

  ensureEl("sysCulturesSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(culturesDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysCulturesRefresh").addEventListener("click", () => table.refresh());
  ensureEl("sysCulturesAdd").addEventListener("click", () => {
    const model = controller.getState().system;
    const cultures = model?.society?.cultures;
    if (!model || !cultures) return;
    const idx = cultures.length + 1;
    const next: SystemCultureRecord = {
      id: `sys-cult-${Date.now().toString(36)}-${idx}`,
      name: `Culture ${idx}`,
      base: cultures[0]?.base ?? "Terran",
      color: CULTURE_COLORS[idx % CULTURE_COLORS.length]!,
      type: "Generic",
      alignment: "neutral",
      values: [],
      development: cultures[0]?.development ?? 50,
      shield: cultures[0]?.shield ?? "heater",
      homeBodyId: model.homeworldId
    };
    controller.setSystemCultures([...cultures, next]);
  });
  ensureEl("sysCulturesReset").addEventListener("click", () => controller.rerollSystemSociety());

  table.reset();
  const unsub = controller.subscribe(state => {
    if (suppressRef.active) return;
    if (!state.system) return;
    table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
      void Controllers.ColorPicker.close();
    }
  };
}

// ============================================================================
// Culture Claims Sub-Dialog (opened by clicking Claims count in Cultures Editor)
// ============================================================================

const cultureClaimsDialogId = "systemCultureClaimsEditor" as const;

interface CultureClaimRow {
  id: string;
  scope: "body" | "belt";
  targetId: string;
  targetName: string;
  polity: SystemPolityRecord;
}

const cultureClaimColumns: EditorColumn<CultureClaimRow>[] = [
  { key: "color", width: "1.2em", permanent: true },
  {
    key: "name",
    label: "Polity",
    width: "10.5em",
    permanent: true,
    sortBy: r => r.polity.name,
    sortType: "alpha"
  },
  {
    key: "target",
    label: "World / Belt",
    width: "8.5em",
    sortBy: r => r.targetName,
    sortType: "alpha"
  },
  {
    key: "kind",
    label: "Kind",
    width: "6.5em",
    sortBy: r => r.polity.kind,
    sortType: "alpha"
  },
  {
    key: "share",
    label: "Share %",
    width: "5em",
    defaultSort: "desc",
    sortBy: r => r.polity.share
  },
  { key: "lock", width: "1.4em", permanent: true },
  { key: "remove", width: "1.4em", permanent: true }
];

/** Open the FMG table-based claims editor filtered to a single culture, with live share % editing. */
export function openCultureClaimsEditor(controller: AstralShellController, cultureId: string): void {
  const initialSociety = controller.getState().system?.society;
  const initialCulture = initialSociety?.cultures.find(c => c.id === cultureId);
  if (!initialCulture) return;
  const filterState = dialogState.get(cultureClaimsDialogId, "filters", () => ({ search: "" }));
  Dialog.closeAll(`#${culturesDialogId}, #${cultureClaimsDialogId}, .stable`);

  const suppressRef = { active: false };
  const getRows = (): CultureClaimRow[] => {
    const model = controller.getState().system;
    const society = model?.society;
    if (!model || !society) return [];
    const bodyNames = bodyNameMap(model);
    const beltNames = new Map(model.belts.map(b => [b.id, b.name]));
    const rows: CultureClaimRow[] = [];
    for (const [bodyId, bodySoc] of Object.entries(society.bodies)) {
      const targetName = bodyNames.get(bodyId) ?? bodyId;
      for (const polity of bodySoc.polities) {
        if (polity.cultureId === cultureId) {
          rows.push({ id: polity.id, scope: "body", targetId: bodyId, targetName, polity });
        }
      }
    }
    for (const [beltId, beltSoc] of Object.entries(society.belts)) {
      const targetName = `${beltNames.get(beltId) ?? beltId} (Belt)`;
      for (const polity of beltSoc.polities) {
        if (polity.cultureId === cultureId) {
          rows.push({ id: polity.id, scope: "belt", targetId: beltId, targetName, polity });
        }
      }
    }
    const query = filterState.search.trim().toLowerCase();
    return rows.filter(row => {
      if (!query) return true;
      return `${row.polity.name} ${row.targetName} ${row.polity.kind}`.toLowerCase().includes(query);
    });
  };

  const renderRows = (view: TableView<CultureClaimRow>) => {
    const body = ensureEl("sysCultClaimsBody");
    clearTableRows(body);
    let lines = "";
    for (const row of view.rows) {
      const p = row.polity;
      lines += /* html */ `<div class="states" data-id="${escapeHtml(p.id)}" data-scope="${row.scope}" data-target="${escapeHtml(row.targetId)}">
        <fill-box fill="${escapeHtml(p.color)}" data-col="color" disabled></fill-box>
        <input data-col="name" class="polityName" value="${escapeHtml(p.name)}" />
        <div data-col="target">${escapeHtml(row.targetName)}</div>
        <select data-col="kind" class="polityKind">${POLITY_KINDS.map(
          kind => `<option value="${kind}"${kind === p.kind ? " selected" : ""}>${kind}</option>`
        ).join("")}</select>
        <input data-col="share" class="polityShare" type="number" min="1" max="100" step="1" value="${Math.round(p.share * 100)}" />
        ${lockCellHtml(p.lock)}
        <span data-col="remove" data-tip="Remove claim" class="icon-trash-empty pointer"></span>
      </div>`;
    }
    body.insertAdjacentHTML("beforeend", lines);

    const footer = ensureEl("sysCultClaimsFooter");
    const avgShare = view.all.length
      ? Math.round((view.all.reduce((s, r) => s + r.polity.share, 0) / view.all.length) * 100)
      : 0;
    ensureEl("sysCultClaimsCount").textContent = String(view.all.length);
    ensureEl("sysCultClaimsAvgShare").textContent = `${avgShare}%`;
    renderEditorPagination(footer, view, page => table.goto(page));
  };

  const table = initEditorTable<CultureClaimRow>({
    dialogId: cultureClaimsDialogId,
    getData: () => sortDataByColumns(cultureClaimsDialogId, getRows(), cultureClaimColumns),
    onUpdate: renderRows
  });

  Dialog.destroy(cultureClaimsDialogId);
  const html = /* html */ `<div id="${cultureClaimsDialogId}" class="dialog stable editorDialog">
    <div id="sysCultClaimsBody" class="table">${renderEditorHeader({ dialogId: cultureClaimsDialogId, columns: cultureClaimColumns })}</div>
    <div id="sysCultClaimsFilters" class="editorFilters">
      <label for="sysCultClaimsSearch">Search: <input id="sysCultClaimsSearch" type="search" autocomplete="off" /></label>
    </div>
    <div id="sysCultClaimsFooter" class="totalLine">
      <div style="margin-left: 5px">Claims:&nbsp;<span id="sysCultClaimsCount">0</span></div>
      <div style="margin-left: 12px" data-col="share">Avg share:&nbsp;<span id="sysCultClaimsAvgShare">0%</span></div>
    </div>
    <div id="sysCultClaimsBottom" class="editorToolbar">
      <button id="sysCultClaimsRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysCultClaimsAdd" data-tip="Add claim for this culture" class="icon-plus"></button>
    </div>
  </div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  ensureEl<HTMLInputElement>("sysCultClaimsSearch").value = filterState.search;

  bindColumnSorting(cultureClaimsDialogId, table.reset);
  initColumnVisibility({
    dialogId: cultureClaimsDialogId,
    columns: cultureClaimColumns,
    onUpdate: () =>
      Dialog.update(cultureClaimsDialogId, { position: { my: "left top", at: "left+10 top+10", of: window } })
  });

  const mutate = (
    scope: "body" | "belt",
    targetId: string,
    fn: (list: SystemPolityRecord[]) => SystemPolityRecord[],
    keepFocus: boolean
  ) => {
    const society = controller.getState().system?.society;
    if (!society) return;
    const apply = () => {
      if (scope === "body") {
        const cur = society.bodies[targetId];
        if (!cur) return;
        controller.setSystemPolities({ bodies: { [targetId]: { ...cur, polities: fn(cur.polities) } } });
      } else {
        const cur = society.belts[targetId] ?? { beltId: targetId, polities: [] };
        controller.setSystemPolities({ belts: { [targetId]: { beltId: targetId, polities: fn(cur.polities) } } });
      }
    };
    if (keepFocus) withSuppressed(suppressRef, apply);
    else apply();
  };

  const bodyEl = ensureEl("sysCultClaimsBody");
  bodyEl.addEventListener("input", event => {
    const target = event.target as HTMLInputElement;
    const row = target.closest<HTMLElement>(".states");
    const id = row?.dataset.id;
    const scope = row?.dataset.scope as "body" | "belt" | undefined;
    const targetId = row?.dataset.target;
    if (!id || !scope || !targetId) return;
    if (target.dataset.col === "name") {
      mutate(scope, targetId, list => list.map(p => (p.id === id ? { ...p, name: target.value } : p)), true);
    } else if (target.dataset.col === "share" && Number.isFinite(target.valueAsNumber)) {
      const share = Math.min(1, Math.max(0.01, Math.round(target.valueAsNumber) / 100));
      mutate(scope, targetId, list => list.map(p => (p.id === id ? { ...p, share } : p)), true);
    }
  });
  bodyEl.addEventListener("change", event => {
    const target = event.target as HTMLSelectElement;
    const row = target.closest<HTMLElement>(".states");
    const id = row?.dataset.id;
    const scope = row?.dataset.scope as "body" | "belt" | undefined;
    const targetId = row?.dataset.target;
    if (!id || !scope || !targetId || target.dataset.col !== "kind") return;
    mutate(
      scope,
      targetId,
      list => list.map(p => (p.id === id ? { ...p, kind: target.value as SystemPolityKind } : p)),
      false
    );
  });
  bodyEl.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const row = target.closest<HTMLElement>(".states");
    const id = row?.dataset.id;
    const scope = row?.dataset.scope as "body" | "belt" | undefined;
    const targetId = row?.dataset.target;
    if (!id || !scope || !targetId) return;
    if (target.dataset.col === "lock") {
      mutate(scope, targetId, list => list.map(p => (p.id === id ? { ...p, lock: !p.lock } : p)), false);
    } else if (target.classList.contains("icon-trash-empty")) {
      mutate(scope, targetId, list => list.filter(p => p.id !== id), false);
    }
  });

  ensureEl("sysCultClaimsSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(cultureClaimsDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysCultClaimsRefresh").addEventListener("click", () => table.refresh());
  ensureEl("sysCultClaimsAdd").addEventListener("click", () => {
    const model = controller.getState().system;
    const cult = model?.society?.cultures.find(c => c.id === cultureId);
    if (!model || !cult) return;
    const targetBody =
      model.bodies.find(
        b => isLandable(b) && !(model.society?.bodies[b.id]?.polities ?? []).some(p => p.cultureId === cultureId)
      ) ??
      model.bodies.find(b => isLandable(b)) ??
      model.bodies[0];
    if (!targetBody) return;
    mutate(
      "body",
      targetBody.id,
      list => [
        ...list,
        {
          id: `pol-${targetBody.id}-${Date.now().toString(36)}`,
          name: `${cult.name} Charter`,
          kind: "charter",
          cultureId: cult.id,
          originBodyId: cult.homeBodyId,
          share: 0.2,
          color: cult.color
        }
      ],
      false
    );
  });

  table.reset();
  const onClose = subscribeDialogLifecycle(controller, cultureClaimsDialogId, suppressRef, () => table.refresh());
  Dialog.open(cultureClaimsDialogId, {
    title: `${initialCulture.name} — Claims`,
    width: "fit-content",
    resizable: false,
    position: { my: "left top", at: "left+10 top+10", of: window },
    onClose
  });
}

// ============================================================================
// System Polities & Claims Editor
// ============================================================================

const politiesDialogId = "systemPolitiesEditor" as const;

interface PolityClaimRow {
  id: string;
  scope: "body" | "belt";
  targetId: string;
  targetName: string;
  cultureName: string;
  patronName: string;
  polity: SystemPolityRecord;
}

const polityColumns: EditorColumn<PolityClaimRow>[] = [
  { key: "color", width: "1.2em", permanent: true },
  {
    key: "name",
    label: "Polity",
    width: "10.5em",
    permanent: true,
    sortBy: r => r.polity.name,
    sortType: "alpha"
  },
  {
    key: "target",
    label: "World / Belt",
    width: "8.5em",
    sortBy: r => r.targetName,
    sortType: "alpha"
  },
  {
    key: "kind",
    label: "Kind",
    width: "7em",
    sortBy: r => r.polity.kind,
    sortType: "alpha"
  },
  {
    key: "patron",
    label: "Charter (Patron)",
    width: "8.5em",
    sortBy: r => r.patronName,
    sortType: "alpha"
  },
  {
    key: "culture",
    label: "Culture",
    width: "8.5em",
    sortBy: r => r.cultureName,
    sortType: "alpha"
  },
  {
    key: "share",
    label: "Share %",
    width: "5em",
    defaultSort: "desc",
    sortBy: r => r.polity.share
  },
  { key: "lock", width: "1.4em", permanent: true },
  { key: "remove", width: "1.4em", permanent: true }
];

/** Open the FMG table-based System Polities & Claims Editor. */
export function openSystemPolitiesEditor(controller: AstralShellController): void {
  if (!controller.getState().system?.society) return;
  Dialog.close(politiesDialogId); // runs onClose so a previously mounted panel unsubscribes
  Dialog.destroy(politiesDialogId);
  const html = /* html */ `<div id="${politiesDialogId}" class="dialog stable editorDialog" style="width: fit-content"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(politiesDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemPolitiesEditorPanel(controller, mountEl);
  Dialog.open(politiesDialogId, {
    title: "System Polities & Claims Editor",
    width: "fit-content",
    resizable: false,
    position: DIALOG_POSITION,
    onClose: () => panel.destroy()
  });
}

/** Embed the System Polities & Claims Editor table in `container`; refresh or tear it down via the returned handle. */
export function mountSystemPolitiesEditorPanel(
  controller: AstralShellController,
  container: HTMLElement
): EditorPanelMount {
  if (!controller.getState().system?.society) return { refresh() {}, destroy() {} };
  const filterState = dialogState.get(politiesDialogId, "filters", () => ({ search: "", target: "all" }));
  if (Dialog.isOpen(politiesDialogId)) Dialog.close(politiesDialogId);

  const suppressRef = { active: false };

  const targetOptionsHtml = (model: SystemModel): string => {
    const bodyOpts = model.bodies
      .filter(b => isLandable(b) || (model.society?.bodies[b.id]?.polities.length ?? 0) > 0)
      .map(
        b =>
          `<option value="body:${escapeHtml(b.id)}"${filterState.target === `body:${b.id}` ? " selected" : ""}>${escapeHtml(b.name)}</option>`
      );
    const beltOpts = model.belts.map(
      belt =>
        `<option value="belt:${escapeHtml(belt.id)}"${filterState.target === `belt:${belt.id}` ? " selected" : ""}>${escapeHtml(belt.name)} (Belt)</option>`
    );
    return `<option value="all"${filterState.target === "all" ? " selected" : ""}>All</option>${bodyOpts.join("")}${beltOpts.join("")}`;
  };

  const getRows = (): PolityClaimRow[] => {
    const model = controller.getState().system;
    const society = model?.society;
    if (!model || !society) return [];
    const bodyNames = bodyNameMap(model);
    const beltNames = new Map(model.belts.map(b => [b.id, b.name]));
    const cultureNames = new Map(society.cultures.map(c => [c.id, c.name]));
    const rows: PolityClaimRow[] = [];

    for (const [bodyId, bodySoc] of Object.entries(society.bodies)) {
      const targetName = bodyNames.get(bodyId) ?? bodyId;
      for (const polity of bodySoc.polities) {
        const isNative = polity.kind === "nation" || polity.originBodyId === bodyId || !polity.originBodyId;
        const patronName = isNative ? "none" : formatPatronLabel(model, polity.originBodyId, polity.cultureId);
        rows.push({
          id: polity.id,
          scope: "body",
          targetId: bodyId,
          targetName,
          cultureName: cultureNames.get(polity.cultureId) ?? polity.cultureId,
          patronName,
          polity
        });
      }
    }
    for (const [beltId, beltSoc] of Object.entries(society.belts)) {
      const targetName = `${beltNames.get(beltId) ?? beltId} (Belt)`;
      for (const polity of beltSoc.polities) {
        const isNative = polity.kind === "nation" || polity.originBodyId === beltId || !polity.originBodyId;
        const patronName = isNative ? "none" : formatPatronLabel(model, polity.originBodyId, polity.cultureId);
        rows.push({
          id: polity.id,
          scope: "belt",
          targetId: beltId,
          targetName,
          cultureName: cultureNames.get(polity.cultureId) ?? polity.cultureId,
          patronName,
          polity
        });
      }
    }

    const query = filterState.search.trim().toLowerCase();
    return rows.filter(row => {
      if (filterState.target !== "all" && `${row.scope}:${row.targetId}` !== filterState.target) return false;
      if (!query) return true;
      return `${row.polity.name} ${row.targetName} ${row.polity.kind} ${row.patronName} ${row.cultureName}`
        .toLowerCase()
        .includes(query);
    });
  };

  const renderRows = (view: TableView<PolityClaimRow>) => {
    const body = ensureEl("sysPolitiesBody");
    const model = controller.getState().system;
    const society = model?.society;
    clearTableRows(body);
    if (!model || !society) return;
    let lines = "";
    for (const row of view.rows) {
      const p = row.polity;
      const pct = Math.round(p.share * 100);
      const isNative = p.kind === "nation" || p.originBodyId === row.targetId || !p.originBodyId;
      const patronOptions = [
        `<option value=""${isNative ? " selected" : ""}>none</option>`,
        ...model.bodies
          .filter(b => b.id !== row.targetId)
          .map(
            b =>
              `<option value="${escapeHtml(b.id)}"${!isNative && p.originBodyId === b.id ? " selected" : ""}>${escapeHtml(formatPatronLabel(model, b.id, p.cultureId))}</option>`
          )
      ].join("");
      lines += /* html */ `<div class="states" data-id="${escapeHtml(p.id)}" data-scope="${row.scope}" data-target="${escapeHtml(row.targetId)}">
        <fill-box fill="${escapeHtml(p.color)}" data-col="color" disabled></fill-box>
        <input data-col="name" class="polityName" value="${escapeHtml(p.name)}" />
        <div data-col="target">${escapeHtml(row.targetName)}</div>
        <select data-col="kind" class="polityKind">${POLITY_KINDS.map(
          kind => `<option value="${kind}"${kind === p.kind ? " selected" : ""}>${kind}</option>`
        ).join("")}</select>
        <select data-col="patron" class="polityPatron">${patronOptions}</select>
        <select data-col="culture" class="polityCulture">${society.cultures
          .map(
            c =>
              `<option value="${escapeHtml(c.id)}"${c.id === p.cultureId ? " selected" : ""}>${escapeHtml(c.name)}</option>`
          )
          .join("")}</select>
        <input data-col="share" class="polityShare" type="number" min="1" max="100" step="1" value="${pct}" />
        ${lockCellHtml(p.lock)}
        <span data-col="remove" data-tip="Remove claim" class="icon-trash-empty pointer"></span>
      </div>`;
    }
    body.insertAdjacentHTML("beforeend", lines);

    const footer = ensureEl("sysPolitiesFooter");
    const avgShare = view.all.length
      ? Math.round((view.all.reduce((s, r) => s + r.polity.share, 0) / view.all.length) * 100)
      : 0;
    ensureEl("sysPolitiesCount").textContent = String(view.all.length);
    ensureEl("sysPolitiesAvgShare").textContent = `${avgShare}%`;
    renderEditorPagination(footer, view, page => table.goto(page));
  };

  const table = initEditorTable<PolityClaimRow>({
    dialogId: politiesDialogId,
    getData: () => sortDataByColumns(politiesDialogId, getRows(), polityColumns),
    onUpdate: renderRows
  });

  const modelNow = controller.getState().system!;
  container.innerHTML = /* html */ `
    <div id="sysPolitiesBody" class="table">${renderEditorHeader({ dialogId: politiesDialogId, columns: polityColumns })}</div>
    <div id="sysPolitiesFilters" class="editorFilters">
      <label for="sysPolitiesSearch">Search: <input id="sysPolitiesSearch" type="search" autocomplete="off" /></label>
      <label for="sysPolitiesTarget">World / Belt: <select id="sysPolitiesTarget">${targetOptionsHtml(modelNow)}</select></label>
    </div>
    <div id="sysPolitiesFooter" class="totalLine">
      <div style="margin-left: 5px">Claims:&nbsp;<span id="sysPolitiesCount">0</span></div>
      <div style="margin-left: 12px" data-col="share">Avg share:&nbsp;<span id="sysPolitiesAvgShare">0%</span></div>
    </div>
    <div id="sysPolitiesBottom" class="editorToolbar">
      <button id="sysPolitiesRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysPolitiesAdd" data-tip="Add claim to selected world or belt (defaults to homeworld)" class="icon-plus"></button>
      <button id="sysPolitiesReset" data-tip="Reset system society" class="icon-retweet"></button>
    </div>`;
  ensureEl<HTMLInputElement>("sysPolitiesSearch").value = filterState.search;

  bindColumnSorting(politiesDialogId, table.reset);
  initColumnVisibility({
    dialogId: politiesDialogId,
    columns: polityColumns,
    onUpdate: () => {
      if (document.getElementById(politiesDialogId)) Dialog.update(politiesDialogId, { position: DIALOG_POSITION });
    }
  });

  const mutatePolities = (
    scope: "body" | "belt",
    targetId: string,
    fn: (list: SystemPolityRecord[], cultures: SystemCultureRecord[]) => SystemPolityRecord[],
    keepFocus: boolean
  ) => {
    const society = controller.getState().system?.society;
    if (!society) return;
    const apply = () => {
      if (scope === "body") {
        const current = society.bodies[targetId];
        if (!current) return;
        const updated: BodySociety = { ...current, polities: fn(current.polities, society.cultures) };
        controller.setSystemPolities({ bodies: { [targetId]: updated } });
      } else {
        const current = society.belts[targetId] ?? { beltId: targetId, polities: [] };
        const updated: BeltSociety = { beltId: targetId, polities: fn(current.polities, society.cultures) };
        controller.setSystemPolities({ belts: { [targetId]: updated } });
      }
    };
    if (keepFocus) withSuppressed(suppressRef, apply);
    else apply();
  };

  const bodyEl = ensureEl("sysPolitiesBody");
  bodyEl.addEventListener("input", event => {
    const target = event.target as HTMLInputElement;
    const row = target.closest<HTMLElement>(".states");
    const id = row?.dataset.id;
    const scope = row?.dataset.scope as "body" | "belt" | undefined;
    const targetId = row?.dataset.target;
    if (!id || !scope || !targetId) return;
    if (target.dataset.col === "name") {
      mutatePolities(scope, targetId, list => list.map(p => (p.id === id ? { ...p, name: target.value } : p)), true);
    } else if (target.dataset.col === "share" && Number.isFinite(target.valueAsNumber)) {
      const share = Math.min(1, Math.max(0.01, Math.round(target.valueAsNumber) / 100));
      mutatePolities(scope, targetId, list => list.map(p => (p.id === id ? { ...p, share } : p)), true);
    }
  });
  bodyEl.addEventListener("change", event => {
    const target = event.target as HTMLSelectElement;
    const row = target.closest<HTMLElement>(".states");
    const id = row?.dataset.id;
    const scope = row?.dataset.scope as "body" | "belt" | undefined;
    const targetId = row?.dataset.target;
    if (!id || !scope || !targetId) return;
    if (target.dataset.col === "kind") {
      const nextKind = target.value as SystemPolityKind;
      mutatePolities(
        scope,
        targetId,
        list =>
          list.map(p =>
            p.id === id
              ? {
                  ...p,
                  kind: nextKind,
                  ...(nextKind === "nation" ? { originBodyId: targetId } : {})
                }
              : p
          ),
        false
      );
    } else if (target.dataset.col === "patron") {
      mutatePolities(
        scope,
        targetId,
        list =>
          list.map(p =>
            p.id === id
              ? {
                  ...p,
                  originBodyId: target.value || targetId
                }
              : p
          ),
        false
      );
    } else if (target.dataset.col === "culture") {
      mutatePolities(
        scope,
        targetId,
        (list, cultures) =>
          list.map(p => {
            if (p.id !== id) return p;
            const cult = cultures.find(c => c.id === target.value);
            return cult ? { ...p, cultureId: cult.id, originBodyId: cult.homeBodyId, color: cult.color } : p;
          }),
        false
      );
    }
  });
  bodyEl.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const row = target.closest<HTMLElement>(".states");
    const id = row?.dataset.id;
    const scope = row?.dataset.scope as "body" | "belt" | undefined;
    const targetId = row?.dataset.target;
    if (!id || !scope || !targetId) return;
    if (target.dataset.col === "lock") {
      mutatePolities(scope, targetId, list => list.map(p => (p.id === id ? { ...p, lock: !p.lock } : p)), false);
    } else if (target.classList.contains("icon-trash-empty")) {
      mutatePolities(scope, targetId, list => list.filter(p => p.id !== id), false);
    }
  });

  ensureEl("sysPolitiesSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(politiesDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysPolitiesTarget").addEventListener("change", event => {
    filterState.target = (event.target as HTMLSelectElement).value;
    dialogState.set(politiesDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysPolitiesRefresh").addEventListener("click", () => table.refresh());
  ensureEl("sysPolitiesAdd").addEventListener("click", () => {
    const model = controller.getState().system;
    if (!model?.society) return;
    const picked = filterState.target !== "all" ? filterState.target.split(":") : ["body", model.homeworldId];
    const scope = (picked[0] === "belt" ? "belt" : "body") as "body" | "belt";
    const targetId = picked[1] ?? model.homeworldId;
    mutatePolities(
      scope,
      targetId,
      (list, cultures) => {
        const cult = cultures[0];
        if (!cult) return list;
        const next: SystemPolityRecord = {
          id: `pol-${targetId}-${Date.now().toString(36)}`,
          name: scope === "belt" ? `${cult.name} Syndicate` : `${cult.name} Charter`,
          kind: scope === "belt" ? "syndicate" : "charter",
          cultureId: cult.id,
          originBodyId: cult.homeBodyId,
          share: 0.2,
          color: cult.color
        };
        return [...list, next];
      },
      false
    );
  });
  ensureEl("sysPolitiesReset").addEventListener("click", () => controller.rerollSystemSociety());

  table.reset();
  const unsub = controller.subscribe(state => {
    if (suppressRef.active) return;
    if (!state.system) return;
    const m = controller.getState().system;
    if (m) ensureEl("sysPolitiesTarget").innerHTML = targetOptionsHtml(m);
    table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
      void Controllers.ColorPicker.close();
    }
  };
}

// ============================================================================
// System Routes Editor
// ============================================================================

const routesDialogId = "systemRoutesEditor" as const;

interface SystemRouteRow {
  route: SystemRoute;
  fromName: string;
  toName: string;
}

const routeColumns: EditorColumn<SystemRouteRow>[] = [
  {
    key: "from",
    label: "From",
    width: "8.5em",
    permanent: true,
    sortBy: r => r.fromName,
    sortType: "alpha"
  },
  {
    key: "to",
    label: "To",
    width: "8.5em",
    permanent: true,
    sortBy: r => r.toName,
    sortType: "alpha"
  },
  {
    key: "kind",
    label: "Kind",
    width: "6.5em",
    sortBy: r => r.route.kind,
    sortType: "alpha"
  },
  {
    key: "deltaV",
    label: "Δv (m/s)",
    width: "6em",
    defaultSort: "asc",
    sortBy: r => r.route.deltaVMs
  },
  {
    key: "transfer",
    label: "Transit (d)",
    width: "5.5em",
    sortBy: r => r.route.transferDays
  },
  {
    key: "synodic",
    label: "Window (d)",
    width: "5.5em",
    hidden: true,
    sortBy: r => r.route.synodicDays
  },
  { key: "lock", width: "1.4em", permanent: true },
  { key: "remove", width: "1.4em", permanent: true }
];

/** Open the FMG table-based System Routes (Delta-V Lanes) Editor. */
export function openSystemRoutesEditor(controller: AstralShellController): void {
  if (!controller.getState().system) return;
  Dialog.close(routesDialogId); // runs onClose so a previously mounted panel unsubscribes
  Dialog.destroy(routesDialogId);
  const html = /* html */ `<div id="${routesDialogId}" class="dialog stable editorDialog" style="width: fit-content"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(routesDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemRoutesEditorPanel(controller, mountEl);
  Dialog.open(routesDialogId, {
    title: "System Routes Editor",
    width: "fit-content",
    resizable: false,
    position: DIALOG_POSITION,
    onClose: () => panel.destroy()
  });
}

/** Embed the System Routes (Delta-V Lanes) Editor table in `container`; refresh or tear it down via the returned handle. */
export function mountSystemRoutesEditorPanel(
  controller: AstralShellController,
  container: HTMLElement
): EditorPanelMount {
  if (!controller.getState().system) return { refresh() {}, destroy() {} };
  const filterState = dialogState.get(routesDialogId, "filters", () => ({ search: "" }));
  if (Dialog.isOpen(routesDialogId)) Dialog.close(routesDialogId);

  const suppressRef = { active: false };
  const getRows = (): SystemRouteRow[] => {
    const model = controller.getState().system;
    if (!model) return [];
    const names = bodyNameMap(model);
    const query = filterState.search.trim().toLowerCase();
    return model.routes
      .map(route => ({
        route,
        fromName: names.get(route.fromBodyId) ?? route.fromBodyId,
        toName: names.get(route.toBodyId) ?? route.toBodyId
      }))
      .filter(row => {
        if (!query) return true;
        return `${row.fromName} ${row.toName} ${row.route.kind}`.toLowerCase().includes(query);
      });
  };

  const renderRows = (view: TableView<SystemRouteRow>) => {
    const body = ensureEl("sysRoutesBody");
    const model = controller.getState().system;
    clearTableRows(body);
    if (!model) return;
    let lines = "";
    for (const { route } of view.rows) {
      lines += /* html */ `<div class="states" data-id="${escapeHtml(route.id)}">
        <select data-col="from" class="routeFrom">${bodyOptionsHtml(model, route.fromBodyId)}</select>
        <select data-col="to" class="routeTo">${bodyOptionsHtml(model, route.toBodyId)}</select>
        <select data-col="kind" class="routeKind">
          <option value="trunk"${route.kind === "trunk" ? " selected" : ""}>Trunk</option>
          <option value="feeder"${route.kind === "feeder" ? " selected" : ""}>Feeder</option>
        </select>
        <div data-col="deltaV">${route.deltaVMs}</div>
        <div data-col="transfer">${route.transferDays} d</div>
        <div data-col="synodic">${route.synodicDays} d</div>
        ${lockCellHtml(route.lock)}
        <span data-col="remove" data-tip="Remove route" class="icon-trash-empty pointer"></span>
      </div>`;
    }
    body.insertAdjacentHTML("beforeend", lines);

    const footer = ensureEl("sysRoutesFooter");
    const avgDv = view.all.length
      ? Math.round(view.all.reduce((s, r) => s + r.route.deltaVMs, 0) / view.all.length)
      : 0;
    ensureEl("sysRoutesCount").textContent = String(view.all.length);
    ensureEl("sysRoutesAvgDv").textContent = `${avgDv} m/s`;
    renderEditorPagination(footer, view, page => table.goto(page));
  };

  const table = initEditorTable<SystemRouteRow>({
    dialogId: routesDialogId,
    getData: () => sortDataByColumns(routesDialogId, getRows(), routeColumns),
    onUpdate: renderRows
  });

  container.innerHTML = /* html */ `
    <div id="sysRoutesBody" class="table">${renderEditorHeader({ dialogId: routesDialogId, columns: routeColumns })}</div>
    <div id="sysRoutesFilters" class="editorFilters">
      <label for="sysRoutesSearch">Search: <input id="sysRoutesSearch" type="search" autocomplete="off" /></label>
    </div>
    <div id="sysRoutesFooter" class="totalLine">
      <div style="margin-left: 5px">Routes:&nbsp;<span id="sysRoutesCount">0</span></div>
      <div style="margin-left: 12px" data-col="deltaV">Avg Δv:&nbsp;<span id="sysRoutesAvgDv">0 m/s</span></div>
    </div>
    <div id="sysRoutesBottom" class="editorToolbar">
      <button id="sysRoutesRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysRoutesAdd" data-tip="Add delta-V route" class="icon-plus"></button>
      <button id="sysRoutesReset" data-tip="Reset auto delta-V lanes" class="icon-retweet"></button>
    </div>`;
  ensureEl<HTMLInputElement>("sysRoutesSearch").value = filterState.search;

  bindColumnSorting(routesDialogId, table.reset);
  initColumnVisibility({
    dialogId: routesDialogId,
    columns: routeColumns,
    onUpdate: () => {
      if (document.getElementById(routesDialogId)) Dialog.update(routesDialogId, { position: DIALOG_POSITION });
    }
  });

  const bodyEl = ensureEl("sysRoutesBody");
  bodyEl.addEventListener("change", event => {
    const target = event.target as HTMLSelectElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    const model = controller.getState().system;
    if (!id || !model) return;
    const next = model.routes.map(route => {
      if (route.id !== id) return route;
      if (target.dataset.col === "kind") {
        return { ...route, kind: target.value as "trunk" | "feeder" };
      }
      const fromBodyId = target.dataset.col === "from" ? target.value : route.fromBodyId;
      const toBodyId = target.dataset.col === "to" ? target.value : route.toBodyId;
      if (fromBodyId === toBodyId) return route;
      const fromBody = model.bodies.find(b => b.id === fromBodyId);
      const toBody = model.bodies.find(b => b.id === toBodyId);
      if (!fromBody || !toBody) return route;
      const stats = hohmannTransfer(
        fromBody.orbit.semiMajorAxisAU,
        toBody.orbit.semiMajorAxisAU,
        model.star?.primary.mass ?? 1
      );
      return { ...route, fromBodyId, toBodyId, ...stats };
    });
    controller.setSystemRoutes(next);
  });
  bodyEl.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    const model = controller.getState().system;
    if (!id || !model) return;
    if (target.dataset.col === "lock") {
      controller.setSystemRoutes(model.routes.map(r => (r.id === id ? { ...r, lock: !r.lock } : r)));
    } else if (target.classList.contains("icon-trash-empty")) {
      controller.setSystemRoutes(model.routes.filter(r => r.id !== id));
    }
  });

  ensureEl("sysRoutesSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(routesDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysRoutesRefresh").addEventListener("click", () => table.refresh());
  ensureEl("sysRoutesAdd").addEventListener("click", () => {
    const model = controller.getState().system;
    if (!model || model.bodies.length < 2) return;
    const bodies = model.bodies;
    let pair: [string, string] | null = null;
    for (let i = 0; i < bodies.length && !pair; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i]!.id;
        const b = bodies[j]!.id;
        const exists = model.routes.some(
          r => (r.fromBodyId === a && r.toBodyId === b) || (r.fromBodyId === b && r.toBodyId === a)
        );
        if (!exists) {
          pair = [a, b];
          break;
        }
      }
    }
    if (!pair) pair = [bodies[0]!.id, bodies[1]!.id];
    const fromBody = bodies.find(b => b.id === pair![0])!;
    const toBody = bodies.find(b => b.id === pair![1])!;
    const stats = hohmannTransfer(
      fromBody.orbit.semiMajorAxisAU,
      toBody.orbit.semiMajorAxisAU,
      model.star?.primary.mass ?? 1
    );
    const lane: SystemRoute = {
      id: `lane-${pair[0]}-${pair[1]}-${Date.now().toString(36)}`,
      fromBodyId: pair[0],
      toBodyId: pair[1],
      kind: "feeder",
      ...stats
    };
    controller.setSystemRoutes([...model.routes, lane]);
  });
  ensureEl("sysRoutesReset").addEventListener("click", () => controller.setSystemRoutes(null));

  table.reset();
  const unsub = controller.subscribe(state => {
    if (suppressRef.active) return;
    if (!state.system) return;
    table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
    }
  };
}

// ============================================================================
// System Portals Editor
// ============================================================================

const portalsDialogId = "systemPortalsEditor" as const;

interface SystemPortalRow {
  portal: SystemPortal;
  fromName: string;
  toName: string;
  label: string;
}

const portalColumns: EditorColumn<SystemPortalRow>[] = [
  {
    key: "name",
    label: "Portal",
    width: "11em",
    permanent: true,
    sortBy: r => r.label,
    sortType: "alpha"
  },
  {
    key: "from",
    label: "From",
    width: "8.5em",
    sortBy: r => r.fromName,
    sortType: "alpha"
  },
  {
    key: "to",
    label: "To",
    width: "8.5em",
    sortBy: r => r.toName,
    sortType: "alpha"
  },
  { key: "locate", width: "1.1em" },
  { key: "lock", width: "1.4em", permanent: true },
  { key: "remove", width: "1.4em", permanent: true }
];

/** Open the FMG table-based System Portals Editor. */
export function openSystemPortalsEditor(controller: AstralShellController): void {
  if (!controller.getState().system) return;
  Dialog.close(portalsDialogId); // runs onClose so a previously mounted panel unsubscribes
  Dialog.destroy(portalsDialogId);
  const html = /* html */ `<div id="${portalsDialogId}" class="dialog stable editorDialog" style="width: fit-content"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(portalsDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemPortalsEditorPanel(controller, mountEl);
  Dialog.open(portalsDialogId, {
    title: "System Portals Editor",
    width: "fit-content",
    resizable: false,
    position: DIALOG_POSITION,
    onClose: () => panel.destroy()
  });
}

/** Embed the System Portals Editor table in `container`; refresh or tear it down via the returned handle. */
export function mountSystemPortalsEditorPanel(
  controller: AstralShellController,
  container: HTMLElement
): EditorPanelMount {
  if (!controller.getState().system) return { refresh() {}, destroy() {} };
  const filterState = dialogState.get(portalsDialogId, "filters", () => ({ search: "" }));
  if (Dialog.isOpen(portalsDialogId)) Dialog.close(portalsDialogId);

  const suppressRef = { active: false };
  const getRows = (): SystemPortalRow[] => {
    const model = controller.getState().system;
    if (!model) return [];
    const names = bodyNameMap(model);
    const query = filterState.search.trim().toLowerCase();
    return model.portals
      .map(portal => {
        const fromName = names.get(portal.fromBodyId) ?? portal.fromBodyId;
        const toName = names.get(portal.toBodyId) ?? portal.toBodyId;
        const label = portal.name || `${fromName} ↔ ${toName}`;
        return { portal, fromName, toName, label };
      })
      .filter(row => {
        if (!query) return true;
        return `${row.label} ${row.fromName} ${row.toName}`.toLowerCase().includes(query);
      });
  };

  const syncToolbar = (state: ShellState) => {
    const pickBtn = document.getElementById("sysPortalsPick") as HTMLButtonElement | null;
    if (!pickBtn) return;
    pickBtn.disabled = state.mode !== "chart2d" || state.generating;
    pickBtn.classList.toggle("pressed", state.portalPlacing);
  };

  const renderRows = (view: TableView<SystemPortalRow>) => {
    const body = ensureEl("sysPortalsBody");
    const state = controller.getState();
    const model = state.system;
    clearTableRows(body);
    if (!model) return;
    let lines = "";
    for (const { portal, fromName, toName } of view.rows) {
      lines += /* html */ `<div class="states" data-id="${escapeHtml(portal.id)}">
        <input data-col="name" class="portalName" value="${escapeHtml(portal.name ?? "")}" placeholder="${escapeHtml(`${fromName} ↔ ${toName}`)}" />
        <select data-col="from" class="portalFrom">${bodyOptionsHtml(model, portal.fromBodyId)}</select>
        <select data-col="to" class="portalTo">${bodyOptionsHtml(model, portal.toBodyId)}</select>
        <span data-col="locate" data-tip="Inspect portal" class="icon-dot-circled pointer"></span>
        ${lockCellHtml(portal.lock)}
        <span data-col="remove" data-tip="Remove portal" class="icon-trash-empty pointer"></span>
      </div>`;
    }
    body.insertAdjacentHTML("beforeend", lines);

    const footer = ensureEl("sysPortalsFooter");
    ensureEl("sysPortalsCount").textContent = String(view.all.length);
    renderEditorPagination(footer, view, page => table.goto(page));
    syncToolbar(state);
  };

  const table = initEditorTable<SystemPortalRow>({
    dialogId: portalsDialogId,
    getData: () => sortDataByColumns(portalsDialogId, getRows(), portalColumns),
    onUpdate: renderRows
  });

  container.innerHTML = /* html */ `
    <div id="sysPortalsBody" class="table">${renderEditorHeader({ dialogId: portalsDialogId, columns: portalColumns })}</div>
    <div id="sysPortalsFilters" class="editorFilters">
      <label for="sysPortalsSearch">Search: <input id="sysPortalsSearch" type="search" autocomplete="off" /></label>
    </div>
    <div id="sysPortalsFooter" class="totalLine">
      <div style="margin-left: 5px">Portals:&nbsp;<span id="sysPortalsCount">0</span></div>
    </div>
    <div id="sysPortalsBottom" class="editorToolbar">
      <button id="sysPortalsRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysPortalsAdd" data-tip="Add portal between two bodies" class="icon-plus"></button>
      <button id="sysPortalsPick" data-tip="Pick two worlds on the 2D Chart" class="icon-map-pin"></button>
    </div>`;
  ensureEl<HTMLInputElement>("sysPortalsSearch").value = filterState.search;

  bindColumnSorting(portalsDialogId, table.reset);
  initColumnVisibility({
    dialogId: portalsDialogId,
    columns: portalColumns,
    onUpdate: () => {
      if (document.getElementById(portalsDialogId)) Dialog.update(portalsDialogId, { position: DIALOG_POSITION });
    }
  });

  const bodyEl = ensureEl("sysPortalsBody");
  bodyEl.addEventListener("input", event => {
    const target = event.target as HTMLInputElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    if (!id || target.dataset.col !== "name") return;
    withSuppressed(suppressRef, () => controller.renamePortal(id, target.value));
  });
  bodyEl.addEventListener("change", event => {
    const target = event.target as HTMLSelectElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    if (!id) return;
    if (target.dataset.col === "from") controller.updatePortal(id, { fromBodyId: target.value });
    else if (target.dataset.col === "to") controller.updatePortal(id, { toBodyId: target.value });
  });
  bodyEl.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    if (!id) return;
    if (target.classList.contains("icon-dot-circled")) controller.setSelectedPortal(id);
    else if (target.dataset.col === "lock") {
      const portal = controller.getState().system?.portals.find(p => p.id === id);
      if (portal) controller.updatePortal(id, { lock: !portal.lock });
    } else if (target.classList.contains("icon-trash-empty")) controller.removePortal(id);
  });

  ensureEl("sysPortalsSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(portalsDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysPortalsRefresh").addEventListener("click", () => table.refresh());
  ensureEl("sysPortalsAdd").addEventListener("click", () => {
    const model = controller.getState().system;
    if (!model || model.bodies.length < 2) return;
    const bodies = model.bodies;
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i]!.id;
        const b = bodies[j]!.id;
        const duplicate = model.portals.some(
          p => (p.fromBodyId === a && p.toBodyId === b) || (p.fromBodyId === b && p.toBodyId === a)
        );
        if (!duplicate) {
          controller.addPortal(a, b, { lock: false });
          return;
        }
      }
    }
  });
  ensureEl("sysPortalsPick").addEventListener("click", () => {
    controller.setPortalPlacing(!controller.getState().portalPlacing);
  });

  table.reset();
  const unsub = controller.subscribe(state => {
    if (suppressRef.active) return;
    if (!state.system) return;
    table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
    }
  };
}

// ============================================================================
// System Planets & Moons Editors
// ============================================================================

interface CelestialRow {
  body: CelestialBody;
  planetName: string;
}

const planetsDialogId = "systemPlanetsEditor" as const;

const planetColumns: EditorColumn<CelestialRow>[] = [
  { key: "color", width: "1.2em", permanent: true },
  { key: "name", label: "Planet", width: "9.5em", permanent: true, sortBy: r => r.body.name, sortType: "alpha" },
  {
    key: "archetype",
    label: "Type",
    width: "7em",
    sortBy: r => r.body.archetype,
    sortType: "alpha"
  },
  {
    key: "orbit",
    label: "Orbit (AU)",
    width: "5.5em",
    defaultSort: "asc",
    sortBy: r => r.body.orbit.semiMajorAxisAU
  },
  {
    key: "eccentricity",
    label: "Ecc",
    width: "4.5em",
    hidden: true,
    sortBy: r => r.body.orbit.eccentricity
  },
  {
    key: "radius",
    label: "Radius (km)",
    width: "6em",
    sortBy: r => r.body.astro.radius
  },
  {
    key: "density",
    label: "Density",
    width: "5em",
    hidden: true,
    sortBy: r => r.body.astro.density
  },
  {
    key: "hydro",
    label: "Hydro %",
    width: "5em",
    sortBy: r => r.body.astro.hydrographics
  },
  {
    key: "atmosphere",
    label: "Atmosphere",
    width: "7em",
    sortBy: r => r.body.astro.atmosphere,
    sortType: "alpha"
  },
  { key: "hi", label: "HI", width: "3.5em", sortBy: r => r.body.astro.HI },
  { key: "gravity", label: "g", width: "4em", hidden: true, sortBy: r => Number(r.body.astro.g) || 0 },
  { key: "temp", label: "Temp", width: "4.5em", hidden: true, sortBy: r => Number(r.body.astro.tempC) || 0 },
  { key: "locate", width: "1.1em" },
  { key: "lock", width: "1.4em", permanent: true }
];

const moonsDialogId = "systemMoonsEditor" as const;

const moonColumns: EditorColumn<CelestialRow>[] = [
  { key: "color", width: "1.2em", permanent: true },
  { key: "name", label: "Moon", width: "9.5em", permanent: true, sortBy: r => r.body.name, sortType: "alpha" },
  { key: "planet", label: "Planet", width: "7.5em", sortBy: r => r.planetName, sortType: "alpha" },
  { key: "archetype", label: "Type", width: "7em", sortBy: r => r.body.archetype, sortType: "alpha" },
  { key: "orbit", label: "Orbit", width: "5em", sortBy: r => r.body.orbit.semiMajorAxisAU },
  { key: "eccentricity", label: "Ecc", width: "4.5em", hidden: true, sortBy: r => r.body.orbit.eccentricity },
  { key: "radius", label: "Radius (km)", width: "6em", defaultSort: "desc", sortBy: r => r.body.astro.radius },
  { key: "density", label: "Density", width: "5em", hidden: true, sortBy: r => r.body.astro.density },
  { key: "hydro", label: "Hydro %", width: "5em", sortBy: r => r.body.astro.hydrographics },
  { key: "atmosphere", label: "Atmosphere", width: "7em", sortBy: r => r.body.astro.atmosphere, sortType: "alpha" },
  { key: "hi", label: "HI", width: "3.5em", sortBy: r => r.body.astro.HI },
  { key: "gravity", label: "g", width: "4em", hidden: true, sortBy: r => Number(r.body.astro.g) || 0 },
  { key: "temp", label: "Temp", width: "4.5em", hidden: true, sortBy: r => Number(r.body.astro.tempC) || 0 },
  { key: "locate", width: "1.1em" },
  { key: "lock", width: "1.4em", permanent: true }
];

function renderCelestialRow(row: CelestialRow, kind: "planet" | "moon", locked: boolean): string {
  const b = row.body;
  const archetypeCell =
    b.archetype === "gas_giant"
      ? `<div data-col="archetype">gas_giant</div>`
      : `<select data-col="archetype">${LANDABLE_ARCHETYPES.map(
          a => `<option value="${a}"${a === b.archetype ? " selected" : ""}>${a}</option>`
        ).join("")}</select>`;
  const atmList = ATMOSPHERES.includes(b.astro.atmosphere as (typeof ATMOSPHERES)[number])
    ? ATMOSPHERES
    : ([b.astro.atmosphere, ...ATMOSPHERES] as readonly string[]);
  return /* html */ `<div class="states" data-id="${escapeHtml(b.id)}">
    <fill-box fill="${escapeHtml(bodySwatchColor(b))}" data-col="color" disabled></fill-box>
    <input data-col="name" class="bodyName" value="${escapeHtml(b.name)}" />
    ${kind === "moon" ? `<div data-col="planet">${escapeHtml(row.planetName)}</div>` : ""}
    ${archetypeCell}
    <input data-col="orbit" type="number" min="0.05" max="100" step="0.05" value="${b.orbit.semiMajorAxisAU.toFixed(2)}" />
    <input data-col="eccentricity" type="number" min="0" max="0.9" step="0.01" value="${b.orbit.eccentricity.toFixed(2)}" />
    <input data-col="radius" type="number" min="50" max="200000" step="50" value="${Math.round(b.astro.radius)}" />
    <input data-col="density" type="number" min="0.1" max="20" step="0.1" value="${b.astro.density.toFixed(2)}" />
    <input data-col="hydro" type="number" min="0" max="100" step="1" value="${Math.round(b.astro.hydrographics)}" />
    <select data-col="atmosphere">${atmList
      .map(
        atm =>
          `<option value="${escapeHtml(atm)}"${atm === b.astro.atmosphere ? " selected" : ""}>${escapeHtml(atm)}</option>`
      )
      .join("")}</select>
    <input data-col="hi" type="number" min="1" max="6" step="1" value="${b.astro.HI}" />
    <div data-col="gravity">${escapeHtml(b.astro.g)}</div>
    <div data-col="temp">${escapeHtml(b.astro.tempC)}°C</div>
    <span data-col="locate" data-tip="Focus body" class="icon-dot-circled pointer"></span>
    ${lockCellHtml(locked)}
  </div>`;
}

function bindCelestialTableEvents(
  controller: AstralShellController,
  bodyEl: HTMLElement,
  suppressRef: { active: boolean }
): void {
  const patchBody = (id: string, patch: BodyParamOverride, keepFocus: boolean) => {
    if (keepFocus) withSuppressed(suppressRef, () => controller.setSystemBodyParams(id, patch));
    else controller.setSystemBodyParams(id, patch);
  };

  bodyEl.addEventListener("input", event => {
    const target = event.target as HTMLInputElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    const col = target.dataset.col;
    if (!id || !col) return;
    if (col === "name") {
      patchBody(id, { name: target.value }, true);
      return;
    }
    const val = target.valueAsNumber;
    if (!Number.isFinite(val)) return;
    if (col === "orbit") patchBody(id, { orbitAU: Math.max(0.05, val) }, true);
    else if (col === "eccentricity") patchBody(id, { eccentricity: Math.min(0.9, Math.max(0, val)) }, true);
    else if (col === "radius") patchBody(id, { radius: Math.max(50, val) }, true);
    else if (col === "density") patchBody(id, { density: Math.max(0.1, val) }, true);
    else if (col === "hydro") patchBody(id, { hydrographics: Math.min(100, Math.max(0, val)) }, true);
    else if (col === "hi") patchBody(id, { HI: Math.min(6, Math.max(1, Math.round(val))) }, true);
  });

  bodyEl.addEventListener("change", event => {
    const target = event.target as HTMLSelectElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    if (!id) return;
    if (target.dataset.col === "archetype") patchBody(id, { archetype: target.value as PlanetaryArchetype }, false);
    else if (target.dataset.col === "atmosphere") patchBody(id, { atmosphere: target.value }, false);
  });

  bodyEl.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    if (!id) return;
    if (target.classList.contains("icon-dot-circled")) {
      controller.focusBody(id);
    } else if (target.dataset.col === "lock") {
      const locked = Boolean(controller.getState().system?.bodyOverrides?.[id]?.lock);
      patchBody(id, { lock: !locked }, false);
    }
  });
}

/** Open the FMG table-based Planet Editor for fine-grained planetary parameters. */
export function openSystemPlanetsEditor(controller: AstralShellController): void {
  if (!controller.getState().system) return;
  Dialog.close(planetsDialogId); // runs onClose so a previously mounted panel unsubscribes
  Dialog.destroy(planetsDialogId);
  const html = /* html */ `<div id="${planetsDialogId}" class="dialog stable editorDialog" style="width: fit-content"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(planetsDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemPlanetsEditorPanel(controller, mountEl);
  Dialog.open(planetsDialogId, {
    title: "System Planets Editor",
    width: "fit-content",
    resizable: false,
    position: DIALOG_POSITION,
    onClose: () => panel.destroy()
  });
}

/** Embed the System Planets Editor table in `container`; refresh or tear it down via the returned handle. */
export function mountSystemPlanetsEditorPanel(
  controller: AstralShellController,
  container: HTMLElement
): EditorPanelMount {
  if (!controller.getState().system) return { refresh() {}, destroy() {} };
  const filterState = dialogState.get(planetsDialogId, "filters", () => ({ search: "" }));
  if (Dialog.isOpen(planetsDialogId)) Dialog.close(planetsDialogId);

  const suppressRef = { active: false };
  const getRows = (): CelestialRow[] => {
    const model = controller.getState().system;
    if (!model) return [];
    const query = filterState.search.trim().toLowerCase();
    return model.bodies
      .filter(b => b.kind === "planet")
      .map(body => ({ body, planetName: body.name }))
      .filter(r => {
        if (!query) return true;
        return `${r.body.name} ${r.body.archetype} ${r.body.astro.atmosphere}`.toLowerCase().includes(query);
      });
  };

  const renderRows = (view: TableView<CelestialRow>) => {
    const body = ensureEl("sysPlanetsBody");
    const overrides = controller.getState().system?.bodyOverrides;
    clearTableRows(body);
    body.insertAdjacentHTML(
      "beforeend",
      view.rows.map(r => renderCelestialRow(r, "planet", Boolean(overrides?.[r.body.id]?.lock))).join("")
    );
    ensureEl("sysPlanetsCount").textContent = String(view.all.length);
    renderEditorPagination(ensureEl("sysPlanetsFooter"), view, page => table.goto(page));
  };

  const table = initEditorTable<CelestialRow>({
    dialogId: planetsDialogId,
    getData: () => sortDataByColumns(planetsDialogId, getRows(), planetColumns),
    onUpdate: renderRows
  });

  container.innerHTML = /* html */ `
    <div id="sysPlanetsBody" class="table">${renderEditorHeader({ dialogId: planetsDialogId, columns: planetColumns })}</div>
    <div id="sysPlanetsFilters" class="editorFilters">
      <label for="sysPlanetsSearch">Search: <input id="sysPlanetsSearch" type="search" autocomplete="off" /></label>
    </div>
    <div id="sysPlanetsFooter" class="totalLine">
      <div style="margin-left: 5px">Planets:&nbsp;<span id="sysPlanetsCount">0</span></div>
    </div>
    <div id="sysPlanetsBottom" class="editorToolbar">
      <button id="sysPlanetsRefresh" data-tip="Refresh" class="icon-cw"></button>
    </div>`;
  ensureEl<HTMLInputElement>("sysPlanetsSearch").value = filterState.search;

  bindColumnSorting(planetsDialogId, table.reset);
  initColumnVisibility({
    dialogId: planetsDialogId,
    columns: planetColumns,
    onUpdate: () => {
      if (document.getElementById(planetsDialogId)) Dialog.update(planetsDialogId, { position: DIALOG_POSITION });
    }
  });
  bindCelestialTableEvents(controller, ensureEl("sysPlanetsBody"), suppressRef);

  ensureEl("sysPlanetsSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(planetsDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysPlanetsRefresh").addEventListener("click", () => table.refresh());

  table.reset();
  const unsub = controller.subscribe(state => {
    if (suppressRef.active) return;
    if (!state.system) return;
    table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
    }
  };
}

/** Open the FMG table-based Moon Editor with a parent-planet filter placed below Search. */
export function openSystemMoonsEditor(controller: AstralShellController): void {
  if (!controller.getState().system) return;
  Dialog.close(moonsDialogId); // runs onClose so a previously mounted panel unsubscribes
  Dialog.destroy(moonsDialogId);
  const html = /* html */ `<div id="${moonsDialogId}" class="dialog stable editorDialog" style="width: fit-content"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(moonsDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemMoonsEditorPanel(controller, mountEl);
  Dialog.open(moonsDialogId, {
    title: "System Moons Editor",
    width: "fit-content",
    resizable: false,
    position: DIALOG_POSITION,
    onClose: () => panel.destroy()
  });
}

/** Embed the System Moons Editor table in `container`; refresh or tear it down via the returned handle. */
export function mountSystemMoonsEditorPanel(
  controller: AstralShellController,
  container: HTMLElement
): EditorPanelMount {
  if (!controller.getState().system) return { refresh() {}, destroy() {} };
  const filterState = dialogState.get(moonsDialogId, "filters", () => ({ search: "", planetId: "all" }));
  if (Dialog.isOpen(moonsDialogId)) Dialog.close(moonsDialogId);

  const suppressRef = { active: false };
  const planetOptionsHtml = (model: SystemModel): string => {
    const opts = model.bodies
      .filter(b => b.kind === "planet")
      .map(
        b =>
          `<option value="${escapeHtml(b.id)}"${filterState.planetId === b.id ? " selected" : ""}>${escapeHtml(b.name)}</option>`
      );
    return `<option value="all"${filterState.planetId === "all" ? " selected" : ""}>All Planets</option>${opts.join("")}`;
  };

  const getRows = (): CelestialRow[] => {
    const model = controller.getState().system;
    if (!model) return [];
    const names = bodyNameMap(model);
    const query = filterState.search.trim().toLowerCase();
    return model.bodies
      .filter(b => b.kind === "moon")
      .map(body => ({ body, planetName: names.get(body.parentId ?? "") ?? "Unknown" }))
      .filter(r => {
        if (filterState.planetId !== "all" && r.body.parentId !== filterState.planetId) return false;
        if (!query) return true;
        return `${r.body.name} ${r.planetName} ${r.body.archetype} ${r.body.astro.atmosphere}`
          .toLowerCase()
          .includes(query);
      });
  };

  const renderRows = (view: TableView<CelestialRow>) => {
    const body = ensureEl("sysMoonsBody");
    const overrides = controller.getState().system?.bodyOverrides;
    clearTableRows(body);
    body.insertAdjacentHTML(
      "beforeend",
      view.rows.map(r => renderCelestialRow(r, "moon", Boolean(overrides?.[r.body.id]?.lock))).join("")
    );
    ensureEl("sysMoonsCount").textContent = String(view.all.length);
    renderEditorPagination(ensureEl("sysMoonsFooter"), view, page => table.goto(page));
  };

  const table = initEditorTable<CelestialRow>({
    dialogId: moonsDialogId,
    getData: () => sortDataByColumns(moonsDialogId, getRows(), moonColumns),
    onUpdate: renderRows
  });

  const modelNow = controller.getState().system!;
  container.innerHTML = /* html */ `
    <div id="sysMoonsBody" class="table">${renderEditorHeader({ dialogId: moonsDialogId, columns: moonColumns })}</div>
    <div id="sysMoonsFilters" class="editorFilters" style="display: flex; flex-direction: column; align-items: flex-start; gap: 0.35em">
      <label for="sysMoonsSearch">Search: <input id="sysMoonsSearch" type="search" autocomplete="off" /></label>
      <label for="sysMoonsPlanet">Planet: <select id="sysMoonsPlanet">${planetOptionsHtml(modelNow)}</select></label>
    </div>
    <div id="sysMoonsFooter" class="totalLine">
      <div style="margin-left: 5px">Moons:&nbsp;<span id="sysMoonsCount">0</span></div>
    </div>
    <div id="sysMoonsBottom" class="editorToolbar">
      <button id="sysMoonsRefresh" data-tip="Refresh" class="icon-cw"></button>
    </div>`;
  ensureEl<HTMLInputElement>("sysMoonsSearch").value = filterState.search;

  bindColumnSorting(moonsDialogId, table.reset);
  initColumnVisibility({
    dialogId: moonsDialogId,
    columns: moonColumns,
    onUpdate: () => {
      if (document.getElementById(moonsDialogId)) Dialog.update(moonsDialogId, { position: DIALOG_POSITION });
    }
  });
  bindCelestialTableEvents(controller, ensureEl("sysMoonsBody"), suppressRef);

  ensureEl("sysMoonsSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(moonsDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysMoonsPlanet").addEventListener("change", event => {
    filterState.planetId = (event.target as HTMLSelectElement).value;
    dialogState.set(moonsDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysMoonsRefresh").addEventListener("click", () => table.refresh());

  table.reset();
  const unsub = controller.subscribe(state => {
    if (suppressRef.active) return;
    if (!state.system) return;
    const m = controller.getState().system;
    if (m) ensureEl("sysMoonsPlanet").innerHTML = planetOptionsHtml(m);
    table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
    }
  };
}

// ============================================================================
// System Editor Panel Dispatch
// ============================================================================

export type SystemEditorPanelId = "planets" | "moons" | "cultures" | "polities" | "routes" | "portals";

/** Mount one of the six system editors as an embedded panel in `container`. */
export function mountSystemEditorPanel(
  controller: AstralShellController,
  id: SystemEditorPanelId,
  container: HTMLElement
): EditorPanelMount {
  switch (id) {
    case "planets":
      return mountSystemPlanetsEditorPanel(controller, container);
    case "moons":
      return mountSystemMoonsEditorPanel(controller, container);
    case "cultures":
      return mountSystemCulturesEditorPanel(controller, container);
    case "polities":
      return mountSystemPolitiesEditorPanel(controller, container);
    case "routes":
      return mountSystemRoutesEditorPanel(controller, container);
    case "portals":
      return mountSystemPortalsEditorPanel(controller, container);
  }
}
