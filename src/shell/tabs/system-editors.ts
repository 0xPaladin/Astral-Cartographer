import "@/ui/elements/fill-box";
import { bodySwatchColor } from "@/bridge/system/system-look";
import { type BodyParamOverride, isLandable, type SystemModel, type SystemPortal } from "@/bridge/system/system-model";
import { listSystemNodes, resolveNodeOrbitAU } from "@/bridge/system/system-nodes";
import { Controllers } from "@/controllers";
import { ALIGNMENT_COLORS, ALIGNMENTS, type Alignment } from "@/data/culture-traits";
import { CULTURE_TYPES, type CultureType } from "@/data/culture-types";
import { DEMAND_CATEGORY_ICONS, DEMAND_PRIORITY } from "@/model/economy/demand";
import type { Belt } from "@/model/physical/astral-system/system";
import { regionGood, regionGoodsForRegime } from "@/model/system/region-goods";
import type { CelestialBody } from "@/model/system/solar-system";
import { developmentsForAnchor } from "@/model/system/system-developments";
import { usesSystemEconomy } from "@/model/system/system-economy";
import { isTopDownPopulation } from "@/model/system/system-population";
import { hohmannTransfer, type SystemRoute } from "@/model/system/system-routes";
import type {
  BeltSociety,
  BodySociety,
  StructureSociety,
  SystemCultureRecord,
  SystemPolityKind,
  SystemPolityRecord,
  SystemSociety
} from "@/model/system/system-society";
import {
  beltClaimReadout,
  bodyClaimReadout,
  cultureTotals,
  societyTotals,
  structureClaimReadout
} from "@/model/system/system-society-readout";
import type { StatProfile } from "@/model/system/system-stats";
import {
  BELT_COMPOSITIONS,
  BELT_DENSITIES,
  type BeltComposition,
  type BeltDensity,
  DYSON_VARIANTS,
  STATION_ROLES,
  STRUCTURE_KINDS,
  STRUCTURE_STATUSES,
  type StructureKind,
  type SystemStructure
} from "@/model/system/system-structures";
import type { OffworldGateway } from "@/model/system/wildland-economy";
import type { RegionDetail, WorldRegion } from "@/model/system/world-regions";
import { Tags } from "@/model/tags";
import { goodBadge } from "@/renderers/draw-goods";
import { Csv } from "@/services/io/csv";
import type { OriginGoodFlow, OriginGoodRecord, PlanetaryArchetype } from "@/types/planetary";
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
import { BADGE_COLORS } from "@/ui/economy-view";
import type { FillBoxElement } from "@/ui/elements/fill-box";
import { ensureEl } from "@/utils/node-utils";
import { rn, si } from "@/utils/number-utils";
import { escapeHtml } from "@/utils/string-utils";
import type { AstralShellController, ShellState } from "../shell-state";
import {
  applyStructureChangePatch,
  applyStructureInputPatch,
  defaultStructureAnchor,
  renderStructureAnchorCell,
  STRUCTURE_KIND_LABELS,
  STRUCTURE_SWATCH,
  structureAnchorLabel
} from "./structure-editor-helpers";
import {
  mountSystemCharactersEditorPanel,
  openSystemCharacterDetails,
  openSystemCharactersEditor
} from "./system-characters-editor";
import { mountSystemDevelopmentsEditorPanel, openSystemDevelopmentsEditor } from "./system-developments-editor";
import {
  mountSystemFactionsEditorPanel,
  mountSystemOrganizationsEditorPanel,
  openSystemFactionDetails,
  openSystemFactionsEditor,
  openSystemOrganizationDetails,
  openSystemOrganizationsEditor
} from "./system-organizations-editor";
import { openSystemNodeView, openWorldRegions } from "./world-regions";

export {
  mountSystemCharactersEditorPanel,
  mountSystemFactionsEditorPanel,
  mountSystemOrganizationsEditorPanel,
  openSystemCharacterDetails,
  openSystemCharactersEditor,
  openSystemFactionDetails,
  openSystemFactionsEditor,
  openSystemOrganizationDetails,
  openSystemOrganizationsEditor
};

const DIALOG_POSITION = { my: "right top", at: "right-10 top+10", of: window } as const;

const formatPeople = (people: number): string => (people > 0 ? si(people) : "—");
const formatArea = (areaKm2: number): string => (areaKm2 > 0 ? `${si(areaKm2)} km²` : "—");
const shareLabel = (people: number, total: number): string =>
  total > 0 ? `${((people / total) * 100).toFixed(1)}%` : "—";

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
  const worldName = nodeNameMap(model).get(originBodyId) ?? originBodyId;
  const polities =
    model.society?.bodies[originBodyId]?.polities ??
    model.society?.structures?.[originBodyId]?.polities ??
    model.society?.belts[originBodyId]?.polities ??
    [];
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
  for (const el of Array.from(body.querySelectorAll(":scope > .states, :scope > .empty"))) {
    el.remove();
  }
}

function nodeNameMap(model: SystemModel): Map<string, string> {
  return new Map(listSystemNodes(model).map(node => [node.id, node.name]));
}

function bodyNameMap(model: SystemModel): Map<string, string> {
  return nodeNameMap(model);
}

function nodeOptionsHtml(model: SystemModel, selectedId: string, opts?: { routeableOnly?: boolean }): string {
  const nodes = listSystemNodes(model).filter(node => !opts?.routeableOnly || node.routeable);
  const groups: Array<{ label: string; items: typeof nodes }> = [
    { label: "Planets", items: nodes.filter(n => n.nodeKind === "planet") },
    { label: "Moons", items: nodes.filter(n => n.nodeKind === "moon") },
    { label: "Belts", items: nodes.filter(n => n.nodeKind === "belt") },
    {
      label: "Structures",
      items: nodes.filter(
        n =>
          n.nodeKind === "station" || n.nodeKind === "orbital" || n.nodeKind === "ringworld" || n.nodeKind === "dyson"
      )
    }
  ];
  return groups
    .filter(group => group.items.length > 0)
    .map(
      group =>
        `<optgroup label="${group.label}">${group.items
          .map(
            node =>
              `<option value="${escapeHtml(node.id)}"${node.id === selectedId ? " selected" : ""}>${escapeHtml(node.name)}</option>`
          )
          .join("")}</optgroup>`
    )
    .join("");
}

type ClaimScope = "body" | "belt" | "structure";

function claimTargetOptionsHtml(model: SystemModel, selectedValue: string): string {
  const nodes = listSystemNodes(model).filter(
    node =>
      node.claimable ||
      `${node.nodeKind === "belt" ? "belt" : node.nodeKind === "planet" || node.nodeKind === "moon" ? "body" : "structure"}:${node.id}` ===
        selectedValue
  );
  const groups: Array<{ label: string; scope: ClaimScope; items: typeof nodes }> = [
    { label: "Planets", scope: "body", items: nodes.filter(n => n.nodeKind === "planet") },
    { label: "Moons", scope: "body", items: nodes.filter(n => n.nodeKind === "moon") },
    { label: "Belts", scope: "belt", items: nodes.filter(n => n.nodeKind === "belt") },
    {
      label: "Structures",
      scope: "structure",
      items: nodes.filter(
        n =>
          n.nodeKind === "station" || n.nodeKind === "orbital" || n.nodeKind === "ringworld" || n.nodeKind === "dyson"
      )
    }
  ];
  return groups
    .filter(group => group.items.length > 0)
    .map(
      group =>
        `<optgroup label="${group.label}">${group.items
          .map(node => {
            const val = `${group.scope}:${node.id}`;
            return `<option value="${escapeHtml(val)}"${val === selectedValue ? " selected" : ""}>${escapeHtml(node.name)}</option>`;
          })
          .join("")}</optgroup>`
    )
    .join("");
}

function movePolityClaim(
  controller: AstralShellController,
  polityId: string,
  fromScope: ClaimScope,
  fromTargetId: string,
  toScope: ClaimScope,
  toTargetId: string
): void {
  const society = controller.getState().system?.society;
  if (!society || (fromScope === toScope && fromTargetId === toTargetId)) return;

  const getList = (scope: ClaimScope, id: string): SystemPolityRecord[] =>
    scope === "body"
      ? (society.bodies[id]?.polities ?? [])
      : scope === "belt"
        ? (society.belts[id]?.polities ?? [])
        : (society.structures?.[id]?.polities ?? []);

  const sourceList = getList(fromScope, fromTargetId);
  const moved = sourceList.find(p => p.id === polityId);
  if (!moved) return;

  const nextPolity: SystemPolityRecord =
    moved.kind === "nation" ? { ...moved, originBodyId: toTargetId } : { ...moved };
  const nextSource = sourceList.filter(p => p.id !== polityId);
  const nextDest = [...getList(toScope, toTargetId), nextPolity];

  const bodies: Record<string, BodySociety> = {};
  const belts: Record<string, BeltSociety> = {};
  const structures: Record<string, StructureSociety> = {};

  const writeScope = (scope: ClaimScope, id: string, polities: SystemPolityRecord[]) => {
    if (scope === "body") {
      const cur = society.bodies[id];
      if (cur) bodies[id] = { ...cur, polities };
    } else if (scope === "belt") {
      const cur = society.belts[id] ?? { beltId: id, population: 0, polities: [] };
      belts[id] = { ...cur, polities };
    } else {
      const cur = society.structures?.[id] ?? {
        structureId: id,
        role: "outpost" as const,
        cultures: [],
        polities: [],
        population: 0,
        areaKm2: 0,
        summary: ""
      };
      structures[id] = { ...cur, polities };
    }
  };

  writeScope(fromScope, fromTargetId, nextSource);
  writeScope(toScope, toTargetId, nextDest);
  controller.setSystemPolities({
    ...(Object.keys(bodies).length ? { bodies } : {}),
    ...(Object.keys(belts).length ? { belts } : {}),
    ...(Object.keys(structures).length ? { structures } : {})
  });
}

function ownerPolityFor(
  society: SystemSociety,
  scope: "belt" | "structure",
  targetId: string,
  defaultName: string,
  current: SystemPolityRecord | undefined,
  patch: { name?: string; cultureId?: string }
): SystemPolityRecord {
  const cultureId = patch.cultureId ?? current?.cultureId ?? society.cultures[0]?.id ?? "";
  const culture = society.cultures.find(entry => entry.id === cultureId);
  return {
    id: current?.id ?? `pol-${targetId}-owner`,
    name: patch.name ?? current?.name ?? defaultName,
    kind: current?.kind ?? (scope === "belt" ? "syndicate" : "charter"),
    cultureId,
    originBodyId: current?.originBodyId ?? culture?.homeBodyId ?? targetId,
    share: current?.share ?? 1,
    color: culture?.color ?? current?.color ?? "#94a3b8",
    ...(current?.lock !== undefined ? { lock: current.lock } : {})
  };
}

function setBeltOwner(
  controller: AstralShellController,
  beltId: string,
  defaultName: string,
  patch: { name?: string; cultureId?: string }
): void {
  const society = controller.getState().system?.society;
  if (!society) return;
  const belt = society.belts[beltId] ?? { beltId, population: 0, polities: [] };
  const current = belt.polities[0];
  const owner = ownerPolityFor(society, "belt", beltId, defaultName, current, patch);
  const polities = current ? [owner, ...belt.polities.slice(1)] : [owner, ...belt.polities];
  controller.setSystemPolities({ belts: { [beltId]: { ...belt, polities } } });
}

function setStructureOwner(
  controller: AstralShellController,
  structureId: string,
  defaultName: string,
  patch: { name?: string; cultureId?: string }
): void {
  const society = controller.getState().system?.society;
  if (!society) return;
  const entry = society.structures?.[structureId] ?? {
    structureId,
    role: "outpost" as const,
    cultures: [],
    polities: [],
    population: 0,
    areaKm2: 0,
    summary: ""
  };
  const current = entry.polities[0];
  const owner = ownerPolityFor(society, "structure", structureId, defaultName, current, patch);
  const polities = current ? [owner, ...entry.polities.slice(1)] : [owner, ...entry.polities];
  controller.setSystemPolities({ structures: { [structureId]: { ...entry, polities } } });
}

function cultureOptionsHtml(society: SystemSociety, selectedId: string | undefined): string {
  return society.cultures
    .map(
      culture =>
        `<option value="${escapeHtml(culture.id)}"${culture.id === selectedId ? " selected" : ""}>${escapeHtml(
          culture.name
        )}</option>`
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
  people: number;
  areaKm2: number;
}

const cultureColumns: EditorColumn<SystemCultureRow>[] = [
  { key: "color", width: "1.2em", permanent: true, sortBy: r => r.culture.color, sortType: "alpha" },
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
    key: "claims",
    label: "Claims",
    width: "4.5em",
    sortBy: r => r.claims
  },
  {
    key: "people",
    label: "Population",
    width: "6.5em",
    sortBy: r => r.people
  },
  {
    key: "peopleShare",
    label: "% Pop",
    width: "5em",
    sortBy: r => r.people
  },
  {
    key: "area",
    label: "Area",
    width: "7em",
    sortBy: r => r.areaKm2
  },
  { key: "lock", width: "1.4em", permanent: true, sortBy: r => (r.culture.lock ? 1 : 0) },
  { key: "remove", width: "1.4em", permanent: true, sortBy: r => r.culture.id, sortType: "alpha" }
];

/** Open the FMG table-based System Cultures Editor for the active star system. */
export function openSystemCulturesEditor(controller: AstralShellController): void {
  if (!controller.getState().system?.society) return;
  Dialog.close(culturesDialogId); // runs onClose so a previously mounted panel unsubscribes
  Dialog.destroy(culturesDialogId);
  const html = /* html */ `<div id="${culturesDialogId}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(culturesDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemCulturesEditorPanel(controller, mountEl);
  Dialog.open(culturesDialogId, {
    title: "System Cultures Editor",
    width: 1000,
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
    for (const structure of Object.values(society.structures ?? {})) {
      for (const polity of structure.polities)
        claimCounts.set(polity.cultureId, (claimCounts.get(polity.cultureId) ?? 0) + 1);
    }
    const query = filterState.search.trim().toLowerCase();
    const totals = cultureTotals(society);
    return society.cultures
      .map(culture => {
        const p1 = culture.parentCultureId ? cultNames.get(culture.parentCultureId) : undefined;
        const p2 = culture.coParentCultureId ? cultNames.get(culture.coParentCultureId) : undefined;
        const lineageText = p1 ? (p2 ? `${p1} + ${p2}` : p1) : "Root";
        const total = totals.get(culture.id);
        return {
          culture,
          homeName: names.get(culture.homeBodyId) ?? culture.homeBodyId,
          lineageText,
          claims: claimCounts.get(culture.id) ?? 0,
          people: Math.round(total?.people ?? 0),
          areaKm2: total?.areaKm2 ?? 0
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
    const systemPeople = societyTotals(model.society).people;
    const canDelete = model.society.cultures.length > 1;
    let lines = "";
    for (const { culture, homeName, claims, people, areaKm2 } of view.rows) {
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
        <select data-col="home" class="cultureHome" data-tip="Home world (${escapeHtml(homeName)})">${nodeOptionsHtml(model, culture.homeBodyId)}</select>
        <select data-col="lineage" class="cultureLineage" data-tip="Parent culture lineage">${lineageOptions}</select>
        <select data-col="type" class="cultureType">${CULTURE_TYPES.map(
          type => `<option value="${type}"${type === culture.type ? " selected" : ""}>${type}</option>`
        ).join("")}</select>
        <select data-col="alignment" class="cultureAlignment" style="color:${ALIGNMENT_COLORS[culture.alignment]}">${ALIGNMENTS.map(
          al => `<option value="${al}"${al === culture.alignment ? " selected" : ""}>${al}</option>`
        ).join("")}</select>
        <div data-col="claims" class="cultureClaims pointer" data-tip="Click to edit claims for this culture">${claims}</div>
        <div data-col="people" data-tip="People living under this culture">${formatPeople(people)}</div>
        <div data-col="peopleShare" data-tip="Share of the system population">${shareLabel(people, systemPeople)}</div>
        <div data-col="area" data-tip="Land held by this culture">${formatArea(areaKm2)}</div>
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
    ensureEl("sysCulturesPeople").textContent = formatPeople(view.all.reduce((sum, row) => sum + row.people, 0));
    ensureEl("sysCulturesArea").textContent = formatArea(view.all.reduce((sum, row) => sum + row.areaKm2, 0));
    renderEditorPagination(footer, view, page => table.goto(page));
  };

  const table = initEditorTable<SystemCultureRow>({
    dialogId: culturesDialogId,
    getData: () => sortDataByColumns(culturesDialogId, getRows(), cultureColumns),
    onUpdate: renderRows
  });

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="sysCulturesTopBar" class="editorTopBar">
      <button id="sysCulturesAdd" data-tip="Add culture" class="icon-plus"></button>
    </div>
    <div id="sysCulturesBody" class="table">${renderEditorHeader({ dialogId: culturesDialogId, columns: cultureColumns })}</div>
    <div id="sysCulturesFilters" class="editorFilters">
      <label for="sysCulturesSearch">Search: <input id="sysCulturesSearch" type="search" autocomplete="off" /></label>
    </div>
    <div id="sysCulturesFooter" class="totalLine">
      <div style="margin-left: 5px">Cultures:&nbsp;<span id="sysCulturesCount">0</span></div>
      <div style="margin-left: 12px" data-col="development">Avg Dev:&nbsp;<span id="sysCulturesAvgDev">0</span></div>
      <div style="margin-left: 12px" data-col="people">Population:&nbsp;<span id="sysCulturesPeople">—</span></div>
      <div style="margin-left: 12px" data-col="area">Area:&nbsp;<span id="sysCulturesArea">—</span></div>
    </div>
    <div id="sysCulturesBottom" class="editorToolbar">
      <button id="sysCulturesRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysCulturesReset" data-tip="Reset system society" class="icon-retweet"></button>
      <button id="sysCulturesExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>`;
  ensureEl("sysCulturesExport").addEventListener("click", () => {
    Csv.download(
      "System_Cultures",
      ["Id", "Culture", "Type", "Population", "Area"],
      getRows().map(r => [r.culture.id, r.culture.name, r.culture.type, r.people, r.areaKm2])
    );
  });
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
  scope: "body" | "belt" | "structure";
  targetId: string;
  targetName: string;
  polity: SystemPolityRecord;
  people: number;
  areaKm2: number;
}

const cultureClaimColumns: EditorColumn<CultureClaimRow>[] = [
  { key: "color", width: "1.2em", permanent: true, sortBy: r => r.polity.color, sortType: "alpha" },
  {
    key: "name",
    label: "State",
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
  { key: "people", label: "Population", width: "6.5em", sortBy: r => r.people },
  { key: "area", label: "Area", width: "7em", sortBy: r => r.areaKm2 },
  { key: "lock", width: "1.4em", permanent: true, sortBy: r => (r.polity.lock ? 1 : 0) },
  { key: "remove", width: "1.4em", permanent: true, sortBy: r => r.polity.id, sortType: "alpha" }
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
    const structNames = new Map(model.structures.map(s => [s.id, s.name]));
    const rows: CultureClaimRow[] = [];
    for (const [bodyId, bodySoc] of Object.entries(society.bodies)) {
      const targetName = bodyNames.get(bodyId) ?? bodyId;
      const claims = new Map(bodyClaimReadout(bodySoc).polities.map(row => [row.polity.id, row]));
      for (const polity of bodySoc.polities) {
        if (polity.cultureId === cultureId) {
          const claim = claims.get(polity.id);
          rows.push({
            id: polity.id,
            scope: "body",
            targetId: bodyId,
            targetName,
            polity,
            people: claim?.people ?? 0,
            areaKm2: claim?.areaKm2 ?? 0
          });
        }
      }
    }
    for (const [beltId, beltSoc] of Object.entries(society.belts)) {
      const targetName = `${beltNames.get(beltId) ?? beltId} (Belt)`;
      const claims = new Map(beltClaimReadout(beltSoc).polities.map(row => [row.polity.id, row]));
      for (const polity of beltSoc.polities) {
        if (polity.cultureId === cultureId) {
          const claim = claims.get(polity.id);
          rows.push({
            id: polity.id,
            scope: "belt",
            targetId: beltId,
            targetName,
            polity,
            people: claim?.people ?? 0,
            areaKm2: claim?.areaKm2 ?? 0
          });
        }
      }
    }
    for (const [structureId, structSoc] of Object.entries(society.structures ?? {})) {
      const targetName = `${structNames.get(structureId) ?? structureId} (Structure)`;
      const claims = new Map(structureClaimReadout(structSoc).polities.map(row => [row.polity.id, row]));
      for (const polity of structSoc.polities) {
        if (polity.cultureId === cultureId) {
          const claim = claims.get(polity.id);
          rows.push({
            id: polity.id,
            scope: "structure",
            targetId: structureId,
            targetName,
            polity,
            people: claim?.people ?? 0,
            areaKm2: claim?.areaKm2 ?? 0
          });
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
    const model = controller.getState().system;
    clearTableRows(body);
    if (!model) return;
    let lines = "";
    for (const row of view.rows) {
      const p = row.polity;
      lines += /* html */ `<div class="states" data-id="${escapeHtml(p.id)}" data-scope="${row.scope}" data-target="${escapeHtml(row.targetId)}">
        <fill-box fill="${escapeHtml(p.color)}" data-col="color" disabled></fill-box>
        <input data-col="name" class="polityName" value="${escapeHtml(p.name)}" />
        <select data-col="target" class="polityTarget">${claimTargetOptionsHtml(model, `${row.scope}:${row.targetId}`)}</select>
        <select data-col="kind" class="polityKind">${POLITY_KINDS.map(
          kind => `<option value="${kind}"${kind === p.kind ? " selected" : ""}>${kind}</option>`
        ).join("")}</select>
        <input data-col="share" class="polityShare" type="number" min="1" max="100" step="1" value="${Math.round(p.share * 100)}" />
        <div data-col="people">${formatPeople(row.people)}</div>
        <div data-col="area">${formatArea(row.areaKm2)}</div>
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
    ensureEl("sysCultClaimsPeople").textContent = formatPeople(view.all.reduce((sum, row) => sum + row.people, 0));
    ensureEl("sysCultClaimsArea").textContent = formatArea(view.all.reduce((sum, row) => sum + row.areaKm2, 0));
    renderEditorPagination(footer, view, page => table.goto(page));
  };

  const table = initEditorTable<CultureClaimRow>({
    dialogId: cultureClaimsDialogId,
    getData: () => sortDataByColumns(cultureClaimsDialogId, getRows(), cultureClaimColumns),
    onUpdate: renderRows
  });

  Dialog.destroy(cultureClaimsDialogId);
  const html = /* html */ `<div id="${cultureClaimsDialogId}" class="dialog stable editorDialog tableEditorDialog">
    <div id="sysCultClaimsTopBar" class="editorTopBar">
      <button id="sysCultClaimsAdd" data-tip="Add claim for this culture" class="icon-plus"></button>
    </div>
    <div id="sysCultClaimsBody" class="table">${renderEditorHeader({ dialogId: cultureClaimsDialogId, columns: cultureClaimColumns })}</div>
    <div id="sysCultClaimsFilters" class="editorFilters">
      <label for="sysCultClaimsSearch">Search: <input id="sysCultClaimsSearch" type="search" autocomplete="off" /></label>
    </div>
    <div id="sysCultClaimsFooter" class="totalLine">
      <div style="margin-left: 5px">Claims:&nbsp;<span id="sysCultClaimsCount">0</span></div>
      <div style="margin-left: 12px" data-col="share">Avg share:&nbsp;<span id="sysCultClaimsAvgShare">0%</span></div>
      <div style="margin-left: 12px" data-col="people">Population:&nbsp;<span id="sysCultClaimsPeople">—</span></div>
      <div style="margin-left: 12px" data-col="area">Area:&nbsp;<span id="sysCultClaimsArea">—</span></div>
    </div>
    <div id="sysCultClaimsBottom" class="editorToolbar">
      <button id="sysCultClaimsRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysCultClaimsExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>
  </div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  ensureEl("sysCultClaimsExport").addEventListener("click", () => {
    Csv.download(
      "System_Culture_Claims",
      ["State", "Target", "Share", "Population", "Area"],
      getRows().map(r => [r.polity.name, r.targetName, r.polity.share, r.people, r.areaKm2])
    );
  });
  ensureEl<HTMLInputElement>("sysCultClaimsSearch").value = filterState.search;

  bindColumnSorting(cultureClaimsDialogId, table.reset);
  initColumnVisibility({
    dialogId: cultureClaimsDialogId,
    columns: cultureClaimColumns,
    onUpdate: () =>
      Dialog.update(cultureClaimsDialogId, { position: { my: "left top", at: "left+10 top+10", of: window } })
  });

  const mutate = (
    scope: "body" | "belt" | "structure",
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
      } else if (scope === "belt") {
        const cur = society.belts[targetId] ?? { beltId: targetId, population: 0, polities: [] };
        controller.setSystemPolities({ belts: { [targetId]: { ...cur, polities: fn(cur.polities) } } });
      } else {
        const cur = society.structures?.[targetId] ?? {
          structureId: targetId,
          role: "outpost" as const,
          cultures: [],
          polities: [],
          population: 0,
          areaKm2: 0,
          summary: ""
        };
        controller.setSystemPolities({
          structures: { [targetId]: { ...cur, polities: fn(cur.polities) } }
        });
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
    const scope = row?.dataset.scope as "body" | "belt" | "structure" | undefined;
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
    const scope = row?.dataset.scope as ClaimScope | undefined;
    const targetId = row?.dataset.target;
    if (!id || !scope || !targetId) return;
    if (target.dataset.col === "target") {
      const [nextScope, nextTargetId] = target.value.split(":") as [ClaimScope?, string?];
      if (nextScope && nextTargetId) movePolityClaim(controller, id, scope, targetId, nextScope, nextTargetId);
    } else if (target.dataset.col === "kind") {
      mutate(
        scope,
        targetId,
        list => list.map(p => (p.id === id ? { ...p, kind: target.value as SystemPolityKind } : p)),
        false
      );
    }
  });
  bodyEl.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const row = target.closest<HTMLElement>(".states");
    const id = row?.dataset.id;
    const scope = row?.dataset.scope as "body" | "belt" | "structure" | undefined;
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
    width: 1000,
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
  scope: "body" | "belt" | "structure";
  targetId: string;
  targetName: string;
  cultureName: string;
  patronName: string;
  polity: SystemPolityRecord;
  people: number;
  areaKm2: number;
  profile?: StatProfile;
}

const polityColumns: EditorColumn<PolityClaimRow>[] = [
  { key: "color", width: "1.2em", permanent: true, sortBy: r => r.polity.color, sortType: "alpha" },
  {
    key: "name",
    label: "State",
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
  {
    key: "people",
    label: "Population",
    width: "6.5em",
    sortBy: r => r.people
  },
  {
    key: "peopleShare",
    label: "% Pop",
    width: "5em",
    sortBy: r => r.people
  },
  {
    key: "area",
    label: "Area",
    width: "7em",
    sortBy: r => r.areaKm2
  },
  ...profileStatColumns<PolityClaimRow>(),
  { key: "lock", width: "1.4em", permanent: true, sortBy: r => (r.polity.lock ? 1 : 0) },
  { key: "remove", width: "1.4em", permanent: true, sortBy: r => r.polity.id, sortType: "alpha" }
];

/** Open the FMG table-based System Polities & Claims Editor. */
export function openSystemPolitiesEditor(controller: AstralShellController): void {
  if (!controller.getState().system?.society) return;
  Dialog.close(politiesDialogId); // runs onClose so a previously mounted panel unsubscribes
  Dialog.destroy(politiesDialogId);
  const html = /* html */ `<div id="${politiesDialogId}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(politiesDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemPolitiesEditorPanel(controller, mountEl);
  Dialog.open(politiesDialogId, {
    title: "System States & Claims Editor",
    width: 1000,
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
    const structOpts = model.structures.map(
      structure =>
        `<option value="structure:${escapeHtml(structure.id)}"${filterState.target === `structure:${structure.id}` ? " selected" : ""}>${escapeHtml(structure.name)} (${escapeHtml(structure.kind)})</option>`
    );
    return `<option value="all"${filterState.target === "all" ? " selected" : ""}>All</option>${bodyOpts.join("")}${beltOpts.join("")}${structOpts.join("")}`;
  };

  const getRows = (): PolityClaimRow[] => {
    const model = controller.getState().system;
    const society = model?.society;
    if (!model || !society) return [];
    const bodyNames = bodyNameMap(model);
    const beltNames = new Map(model.belts.map(b => [b.id, b.name]));
    const structNames = new Map(model.structures.map(s => [s.id, s.name]));
    const cultureNames = new Map(society.cultures.map(c => [c.id, c.name]));
    const rows: PolityClaimRow[] = [];

    for (const [bodyId, bodySoc] of Object.entries(society.bodies)) {
      const targetName = bodyNames.get(bodyId) ?? bodyId;
      const claims = new Map(bodyClaimReadout(bodySoc).polities.map(row => [row.polity.id, row]));
      for (const polity of bodySoc.polities) {
        const isNative = polity.kind === "nation" || polity.originBodyId === bodyId || !polity.originBodyId;
        const patronName = isNative ? "none" : formatPatronLabel(model, polity.originBodyId, polity.cultureId);
        const claim = claims.get(polity.id);
        rows.push({
          id: polity.id,
          scope: "body",
          targetId: bodyId,
          targetName,
          cultureName: cultureNames.get(polity.cultureId) ?? polity.cultureId,
          patronName,
          polity,
          people: claim?.people ?? 0,
          areaKm2: claim?.areaKm2 ?? 0,
          profile: polity.profile
        });
      }
    }
    for (const [beltId, beltSoc] of Object.entries(society.belts)) {
      const targetName = `${beltNames.get(beltId) ?? beltId} (Belt)`;
      const claims = new Map(beltClaimReadout(beltSoc).polities.map(row => [row.polity.id, row]));
      for (const polity of beltSoc.polities) {
        const isNative = polity.kind === "nation" || polity.originBodyId === beltId || !polity.originBodyId;
        const patronName = isNative ? "none" : formatPatronLabel(model, polity.originBodyId, polity.cultureId);
        const claim = claims.get(polity.id);
        rows.push({
          id: polity.id,
          scope: "belt",
          targetId: beltId,
          targetName,
          cultureName: cultureNames.get(polity.cultureId) ?? polity.cultureId,
          patronName,
          polity,
          people: claim?.people ?? 0,
          areaKm2: claim?.areaKm2 ?? 0,
          profile: polity.profile
        });
      }
    }
    for (const [structureId, structSoc] of Object.entries(society.structures ?? {})) {
      const targetName = `${structNames.get(structureId) ?? structureId} (Structure)`;
      const claims = new Map(structureClaimReadout(structSoc).polities.map(row => [row.polity.id, row]));
      for (const polity of structSoc.polities) {
        const isNative = polity.kind === "nation" || polity.originBodyId === structureId || !polity.originBodyId;
        const patronName = isNative ? "none" : formatPatronLabel(model, polity.originBodyId, polity.cultureId);
        const claim = claims.get(polity.id);
        rows.push({
          id: polity.id,
          scope: "structure",
          targetId: structureId,
          targetName,
          cultureName: cultureNames.get(polity.cultureId) ?? polity.cultureId,
          patronName,
          polity,
          people: claim?.people ?? 0,
          areaKm2: claim?.areaKm2 ?? 0,
          profile: polity.profile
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
    const systemPeople = societyTotals(society).people;
    let lines = "";
    for (const row of view.rows) {
      const p = row.polity;
      const pct = Math.round(p.share * 100);
      const isNative = p.kind === "nation" || p.originBodyId === row.targetId || !p.originBodyId;
      const patronOptions = [
        `<option value=""${isNative ? " selected" : ""}>none</option>`,
        ...listSystemNodes(model)
          .filter(node => node.id !== row.targetId && node.claimable)
          .map(
            node =>
              `<option value="${escapeHtml(node.id)}"${!isNative && p.originBodyId === node.id ? " selected" : ""}>${escapeHtml(formatPatronLabel(model, node.id, p.cultureId))}</option>`
          )
      ].join("");
      lines += /* html */ `<div class="states" data-id="${escapeHtml(p.id)}" data-scope="${row.scope}" data-target="${escapeHtml(row.targetId)}">
        <fill-box fill="${escapeHtml(p.color)}" data-col="color" disabled></fill-box>
        <input data-col="name" class="polityName" value="${escapeHtml(p.name)}" />
        <select data-col="target" class="polityTarget">${claimTargetOptionsHtml(model, `${row.scope}:${row.targetId}`)}</select>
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
        <div data-col="people" data-tip="People in this holding">${formatPeople(row.people)}</div>
        <div data-col="peopleShare" data-tip="Share of the system population">${shareLabel(
          row.people,
          systemPeople
        )}</div>
        <div data-col="area" data-tip="Land claimed by this holding">${formatArea(row.areaKm2)}</div>
        ${statCells(row.profile)}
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
    ensureEl("sysPolitiesPeople").textContent = formatPeople(view.all.reduce((sum, row) => sum + row.people, 0));
    ensureEl("sysPolitiesArea").textContent = formatArea(view.all.reduce((sum, row) => sum + row.areaKm2, 0));
    renderEditorPagination(footer, view, page => table.goto(page));
  };

  const table = initEditorTable<PolityClaimRow>({
    dialogId: politiesDialogId,
    getData: () => sortDataByColumns(politiesDialogId, getRows(), polityColumns),
    onUpdate: renderRows
  });

  container.classList.add("tableEditorDialog");
  const modelNow = controller.getState().system!;
  container.innerHTML = /* html */ `
    <div id="sysPolitiesTopBar" class="editorTopBar">
      <button id="sysPolitiesAdd" data-tip="Add claim to selected world or belt (defaults to homeworld)" class="icon-plus"></button>
    </div>
    <div id="sysPolitiesBody" class="table">${renderEditorHeader({ dialogId: politiesDialogId, columns: polityColumns })}</div>
    <div id="sysPolitiesFilters" class="editorFilters">
      <label for="sysPolitiesSearch">Search: <input id="sysPolitiesSearch" type="search" autocomplete="off" /></label>
      <label for="sysPolitiesTarget">World / Belt: <select id="sysPolitiesTarget">${targetOptionsHtml(modelNow)}</select></label>
    </div>
    <div id="sysPolitiesFooter" class="totalLine">
      <div style="margin-left: 5px">Claims:&nbsp;<span id="sysPolitiesCount">0</span></div>
      <div style="margin-left: 12px" data-col="share">Avg share:&nbsp;<span id="sysPolitiesAvgShare">0%</span></div>
      <div style="margin-left: 12px" data-col="people">Population:&nbsp;<span id="sysPolitiesPeople">—</span></div>
      <div style="margin-left: 12px" data-col="area">Area:&nbsp;<span id="sysPolitiesArea">—</span></div>
    </div>
    <div id="sysPolitiesBottom" class="editorToolbar">
      <button id="sysPolitiesRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysPolitiesReset" data-tip="Reset system society" class="icon-retweet"></button>
      <button id="sysPolitiesExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>`;
  ensureEl("sysPolitiesExport").addEventListener("click", () => {
    Csv.download(
      "System_Polities",
      ["State", "Target", "Kind", "Share", "Population", "Area"],
      getRows().map(r => [r.polity.name, r.targetName, r.polity.kind ?? "nation", r.polity.share, r.people, r.areaKm2])
    );
  });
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
    scope: "body" | "belt" | "structure",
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
      } else if (scope === "belt") {
        const current = society.belts[targetId] ?? { beltId: targetId, population: 0, polities: [] };
        const updated: BeltSociety = { ...current, polities: fn(current.polities, society.cultures) };
        controller.setSystemPolities({ belts: { [targetId]: updated } });
      } else {
        const current = society.structures?.[targetId] ?? {
          structureId: targetId,
          role: "outpost" as const,
          cultures: [],
          polities: [],
          population: 0,
          areaKm2: 0,
          summary: ""
        };
        const updated: StructureSociety = {
          ...current,
          polities: fn(current.polities, society.cultures)
        };
        controller.setSystemPolities({ structures: { [targetId]: updated } });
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
    const scope = row?.dataset.scope as "body" | "belt" | "structure" | undefined;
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
    const scope = row?.dataset.scope as "body" | "belt" | "structure" | undefined;
    const targetId = row?.dataset.target;
    if (!id || !scope || !targetId) return;
    if (target.dataset.col === "target") {
      const [nextScope, nextTargetId] = target.value.split(":") as [ClaimScope?, string?];
      if (nextScope && nextTargetId) movePolityClaim(controller, id, scope, targetId, nextScope, nextTargetId);
    } else if (target.dataset.col === "kind") {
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
    const scope = row?.dataset.scope as "body" | "belt" | "structure" | undefined;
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
    const scope = (picked[0] === "belt" ? "belt" : picked[0] === "structure" ? "structure" : "body") as
      | "body"
      | "belt"
      | "structure";
    const targetId = picked[1] ?? model.homeworldId;
    mutatePolities(
      scope,
      targetId,
      (list, cultures) => {
        const cult = cultures[0];
        if (!cult) return list;
        const next: SystemPolityRecord = {
          id: `pol-${targetId}-${Date.now().toString(36)}`,
          name:
            scope === "belt"
              ? `${cult.name} Syndicate`
              : scope === "structure"
                ? `${cult.name} Outpost`
                : `${cult.name} Charter`,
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
  { key: "lock", width: "1.4em", permanent: true, sortBy: r => (r.route.lock ? 1 : 0) },
  { key: "remove", width: "1.4em", permanent: true, sortBy: r => r.route.id, sortType: "alpha" }
];

/** Open the FMG table-based System Routes (Delta-V Lanes) Editor. */
export function openSystemRoutesEditor(controller: AstralShellController): void {
  if (!controller.getState().system) return;
  Dialog.close(routesDialogId); // runs onClose so a previously mounted panel unsubscribes
  Dialog.destroy(routesDialogId);
  const html = /* html */ `<div id="${routesDialogId}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(routesDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemRoutesEditorPanel(controller, mountEl);
  Dialog.open(routesDialogId, {
    title: "System Routes Editor",
    width: 1000,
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
        <select data-col="from" class="routeFrom">${nodeOptionsHtml(model, route.fromBodyId, { routeableOnly: true })}</select>
        <select data-col="to" class="routeTo">${nodeOptionsHtml(model, route.toBodyId, { routeableOnly: true })}</select>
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

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="sysRoutesTopBar" class="editorTopBar">
      <button id="sysRoutesAdd" data-tip="Add delta-V route" class="icon-plus"></button>
    </div>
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
      <button id="sysRoutesReset" data-tip="Reset auto delta-V lanes" class="icon-retweet"></button>
      <button id="sysRoutesExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>`;
  ensureEl("sysRoutesExport").addEventListener("click", () => {
    Csv.download(
      "System_Routes",
      ["From", "To", "Kind", "DeltaV(m/s)", "Transit(d)"],
      getRows().map(r => [r.fromName, r.toName, r.route.kind, r.route.deltaVMs, r.route.transferDays])
    );
  });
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
      const fromOrbit = resolveNodeOrbitAU(model, fromBodyId);
      const toOrbit = resolveNodeOrbitAU(model, toBodyId);
      if (fromOrbit === null || toOrbit === null) return route;
      const stats = hohmannTransfer(fromOrbit, toOrbit, model.star?.primary.mass ?? 1);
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
    if (!model) return;
    const nodes = listSystemNodes(model).filter(n => n.routeable);
    if (nodes.length < 2) return;
    let pair: [string, string] | null = null;
    for (let i = 0; i < nodes.length && !pair; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]!.id;
        const b = nodes[j]!.id;
        const exists = model.routes.some(
          r => (r.fromBodyId === a && r.toBodyId === b) || (r.fromBodyId === b && r.toBodyId === a)
        );
        if (!exists) {
          pair = [a, b];
          break;
        }
      }
    }
    if (!pair) pair = [nodes[0]!.id, nodes[1]!.id];
    const fromOrbit = resolveNodeOrbitAU(model, pair[0]) ?? 1;
    const toOrbit = resolveNodeOrbitAU(model, pair[1]) ?? 1;
    const stats = hohmannTransfer(fromOrbit, toOrbit, model.star?.primary.mass ?? 1);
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
  { key: "locate", width: "1.1em", sortBy: r => r.portal.id, sortType: "alpha" },
  { key: "lock", width: "1.4em", permanent: true, sortBy: r => (r.portal.lock ? 1 : 0) },
  { key: "remove", width: "1.4em", permanent: true, sortBy: r => r.portal.id, sortType: "alpha" }
];

/** Open the FMG table-based System Portals Editor. */
export function openSystemPortalsEditor(controller: AstralShellController): void {
  if (!controller.getState().system) return;
  Dialog.close(portalsDialogId); // runs onClose so a previously mounted panel unsubscribes
  Dialog.destroy(portalsDialogId);
  const html = /* html */ `<div id="${portalsDialogId}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(portalsDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemPortalsEditorPanel(controller, mountEl);
  Dialog.open(portalsDialogId, {
    title: "System Portals Editor",
    width: 1000,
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
        <select data-col="from" class="portalFrom">${nodeOptionsHtml(model, portal.fromBodyId)}</select>
        <select data-col="to" class="portalTo">${nodeOptionsHtml(model, portal.toBodyId)}</select>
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

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="sysPortalsTopBar" class="editorTopBar">
      <button id="sysPortalsAdd" data-tip="Add portal between two bodies" class="icon-plus"></button>
    </div>
    <div id="sysPortalsBody" class="table">${renderEditorHeader({ dialogId: portalsDialogId, columns: portalColumns })}</div>
    <div id="sysPortalsFilters" class="editorFilters">
      <label for="sysPortalsSearch">Search: <input id="sysPortalsSearch" type="search" autocomplete="off" /></label>
    </div>
    <div id="sysPortalsFooter" class="totalLine">
      <div style="margin-left: 5px">Portals:&nbsp;<span id="sysPortalsCount">0</span></div>
    </div>
    <div id="sysPortalsBottom" class="editorToolbar">
      <button id="sysPortalsRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysPortalsPick" data-tip="Pick two worlds on the 2D Chart" class="icon-map-pin"></button>
      <button id="sysPortalsExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>`;
  ensureEl("sysPortalsExport").addEventListener("click", () => {
    Csv.download(
      "System_Portals",
      ["Portal", "From", "To"],
      getRows().map(r => [r.label, r.fromName, r.toName])
    );
  });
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
    if (!model) return;
    const nodes = listSystemNodes(model);
    if (nodes.length < 2) return;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]!.id;
        const b = nodes[j]!.id;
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
// System Goods Editors
// ============================================================================

const goodsDialogId = "systemGoodsEditor" as const;
const goodDialogId = "systemGoodEditor" as const;

interface SystemGoodRow {
  good: OriginGoodRecord;
  regions: number;
}

const flowBadge = (flow: OriginGoodFlow): string => {
  const [background, color] = BADGE_COLORS[flow.toLowerCase() as keyof typeof BADGE_COLORS];
  return `<span style="background:${background};color:${color};border-radius:3px;padding:0 .35em;font-size:.85em;font-weight:bold">${flow}</span>`;
};

const amount = (value: number): string => (value ? rn(value, 2).toLocaleString() : "—");

const coverageText = (demand: OriginGoodRecord["demand"]): string =>
  DEMAND_PRIORITY.flatMap(category => {
    const share = demand?.[category];
    return share ? [`${DEMAND_CATEGORY_ICONS[category]} ${rn(share, 2)}`] : [];
  }).join(" ");

const goodColumns: EditorColumn<SystemGoodRow>[] = [
  { key: "display", width: "1.6em", sortBy: row => row.good.name, sortType: "alpha" },
  { key: "name", label: "Good", width: "12em", permanent: true, sortBy: row => row.good.name, sortType: "alpha" },
  { key: "type", label: "Type", width: "5.5em", permanent: true, sortBy: row => row.good.flow, sortType: "alpha" },
  { key: "unit", label: "Unit", width: "5.5em", sortBy: row => row.good.unit, sortType: "alpha" },
  {
    key: "produced",
    label: "Produced",
    width: "7em",
    defaultSort: "desc",
    sortBy: row => row.good.produced
  },
  { key: "bought", label: "Bought", width: "6em", sortBy: row => row.good.bought },
  { key: "sold", label: "Sold", width: "6em", sortBy: row => row.good.sold },
  { key: "stock", label: "Stock", width: "6em", hidden: true, sortBy: row => row.good.stock ?? 0 },
  {
    key: "price",
    label: "Price",
    width: "5.5em",
    sortBy: row => row.good.price ?? row.good.value
  },
  {
    key: "deposits",
    label: "Deposits",
    width: "6em",
    hidden: true,
    sortBy: row => row.good.deposits ?? 0
  },
  {
    key: "coverage",
    label: "Demand Coverage",
    width: "9em",
    hidden: true,
    sortBy: row => Object.values(row.good.demand ?? {}).reduce((sum, share) => sum + (share ?? 0), 0)
  },
  {
    key: "tags",
    label: "Tags",
    width: "9em",
    hidden: true,
    sortBy: row => Tags.format(row.good.tags),
    sortType: "alpha"
  },
  { key: "regions", label: "Regions", width: "5em", hidden: true, sortBy: row => row.regions }
];

function systemGoods(controller: AstralShellController): OriginGoodRecord[] {
  const model = controller.getState().system;
  if (!model) return [];
  if (model.society && !usesSystemEconomy(model.society.regime)) return [];
  return model.originEconomy?.goods ?? model.originContext?.economy?.goods ?? [];
}

function isWildlandGoodsMode(controller: AstralShellController): boolean {
  const society = controller.getState().system?.society;
  return Boolean(society && !usesSystemEconomy(society.regime));
}

interface WildlandGoodRow {
  id: string;
  name: string;
  unit: string;
  kind: "raw" | "manufactured";
  value: number;
  icon: string;
  color: string;
  tags: string[];
  status: "Active" | "Gated" | "Local";
  producers: number;
  importers: number;
  routes: number;
  measured: boolean;
}

const wildlandGoodColumns: EditorColumn<WildlandGoodRow>[] = [
  { key: "display", width: "1.6em", sortBy: row => row.name, sortType: "alpha" },
  { key: "name", label: "Good", width: "12em", permanent: true, sortBy: row => row.name, sortType: "alpha" },
  { key: "status", label: "Status", width: "5.5em", permanent: true, sortBy: row => row.status, sortType: "alpha" },
  { key: "unit", label: "Unit", width: "5.5em", sortBy: row => row.unit, sortType: "alpha" },
  { key: "producers", label: "Producers", width: "6em", sortBy: row => row.producers },
  { key: "importers", label: "Importers", width: "6em", sortBy: row => row.importers },
  { key: "routes", label: "Routes", width: "5.5em", defaultSort: "desc", sortBy: row => row.routes },
  { key: "value", label: "Value", width: "5em", sortBy: row => row.value },
  { key: "source", label: "Source", width: "6em", sortBy: row => (row.measured ? "Measured" : "Estimated") },
  {
    key: "tags",
    label: "Tags",
    width: "9em",
    hidden: true,
    sortBy: row => Tags.format(row.tags),
    sortType: "alpha"
  }
];

function statusBadge(status: WildlandGoodRow["status"]): string {
  const tone = status === "Active" ? BADGE_COLORS.sell : status === "Gated" ? BADGE_COLORS.buy : BADGE_COLORS.local;
  return `<span style="background:${tone[0]};color:${tone[1]};border-radius:3px;padding:0 .35em;font-size:.85em;font-weight:bold">${status}</span>`;
}

function wildlandSystemGoodRows(controller: AstralShellController): WildlandGoodRow[] {
  const society = controller.getState().system?.society;
  if (!society) return [];
  const offworld = society.offworld;
  const gateways = Object.values(offworld?.gateways ?? {});
  const routes = offworld?.routes ?? [];
  const activeIds = new Set<string>();
  for (const gateway of gateways) {
    for (const id of gateway.exports) activeIds.add(id);
    for (const id of gateway.imports) activeIds.add(id);
  }
  for (const route of routes) activeIds.add(route.goodId);

  return regionGoodsForRegime(society.regime)
    .filter(good => good.offworld || activeIds.has(good.id))
    .map(good => {
      const producerNodes = gateways.filter(gw => gw.exports.includes(good.id));
      const importerNodes = gateways.filter(gw => gw.imports.includes(good.id));
      const goodRoutes = routes.filter(route => route.goodId === good.id);
      const blocked = [...producerNodes, ...importerNodes].some(gw => !gw.offworldCapable);
      const status: WildlandGoodRow["status"] = goodRoutes.length > 0 ? "Active" : blocked ? "Gated" : "Local";
      const measured = [...producerNodes, ...importerNodes].some(gw => gw.measured);
      return {
        id: good.id,
        name: good.name,
        unit: good.unit,
        kind: good.kind,
        value: good.value,
        icon: good.icon,
        color: good.color,
        tags: good.tags,
        status,
        producers: producerNodes.length,
        importers: importerNodes.length,
        routes: goodRoutes.length,
        measured
      };
    });
}

function goodRegionCounts(controller: AstralShellController): Map<string, number> {
  const counts = new Map<string, number>();
  for (const body of Object.values(controller.getState().system?.society?.bodies ?? {})) {
    for (const region of body.regionMap?.regions ?? []) {
      const keys = new Set([
        ...Object.keys(region.production ?? {}),
        ...Object.keys(region.imports ?? {}),
        ...Object.keys(region.exports ?? {})
      ]);
      for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

/** Open the tier-wide System Goods Editor: one row per good in the system snapshot. */
export function openSystemGoodsEditor(controller: AstralShellController): void {
  if (!controller.getState().system) return;
  Dialog.close(goodsDialogId);
  Dialog.destroy(goodsDialogId);
  const html = /* html */ `<div id="${goodsDialogId}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(goodsDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemGoodsEditorPanel(controller, mountEl);
  Dialog.open(goodsDialogId, {
    title: "System Goods Editor",
    width: 1000,
    resizable: false,
    position: DIALOG_POSITION,
    onClose: () => panel.destroy()
  });
}

/** Embed the System Goods table in `container`; refresh or tear it down via the returned handle. */
export function mountSystemGoodsEditorPanel(
  controller: AstralShellController,
  container: HTMLElement
): EditorPanelMount {
  if (!controller.getState().system) return { refresh() {}, destroy() {} };
  if (isWildlandGoodsMode(controller)) return mountWildlandGoodsPanel(controller, container);
  const filterState = dialogState.get(goodsDialogId, "filters", () => ({ search: "", flow: "all" }));
  if (Dialog.isOpen(goodsDialogId)) Dialog.close(goodsDialogId);

  const getRows = (): SystemGoodRow[] => {
    const counts = goodRegionCounts(controller);
    const query = filterState.search.trim().toLowerCase();
    return systemGoods(controller)
      .map(good => ({ good, regions: counts.get(good.key) ?? 0 }))
      .filter(row => filterState.flow === "all" || row.good.flow === filterState.flow)
      .filter(row => !query || `${row.good.name} ${row.good.tags.join(" ")}`.toLowerCase().includes(query));
  };

  const emptyMessage = (): string => {
    const model = controller.getState().system;
    if (model?.society && !usesSystemEconomy(model.society.regime)) {
      return "System goods are a top-down snapshot for Auto systems.";
    }
    return "No economy snapshot. Run the sector economy, then re-enter this system.";
  };

  const renderRows = (view: TableView<SystemGoodRow>) => {
    const body = ensureEl("sysGoodsBody");
    for (const entry of Array.from(body.querySelectorAll(":scope > .states, :scope > .empty"))) entry.remove();
    if (!view.rows.length) {
      body.insertAdjacentHTML("beforeend", `<div class="empty astral-caption">${escapeHtml(emptyMessage())}</div>`);
    } else {
      body.insertAdjacentHTML(
        "beforeend",
        view.rows
          .map(
            ({
              good,
              regions
            }) => /* html */ `<div class="states pointer" data-id="${escapeHtml(good.key)}" data-good="${escapeHtml(good.key)}">
              <div data-col="display"><svg width="18" height="18">${goodBadge(good)}</svg></div>
              <div data-col="name">${escapeHtml(good.name)}</div>
              <div data-col="type">${flowBadge(good.flow)}</div>
              <div data-col="unit">${escapeHtml(good.unit)}</div>
              <div data-col="produced">${amount(good.produced)}</div>
              <div data-col="bought">${amount(good.bought)}</div>
              <div data-col="sold">${amount(good.sold)}</div>
              <div data-col="stock">${amount(good.stock ?? 0)}</div>
              <div data-col="price">${amount(good.price ?? good.value)}</div>
              <div data-col="deposits">${good.deposits ?? "—"}</div>
              <div data-col="coverage">${escapeHtml(coverageText(good.demand))}</div>
              <div data-col="tags">${escapeHtml(Tags.format(good.tags))}</div>
              <div data-col="regions">${regions}</div>
            </div>`
          )
          .join("")
      );
    }
    const sum = (pick: (row: SystemGoodRow) => number) => view.all.reduce((total, row) => total + pick(row), 0);
    ensureEl("sysGoodsCount").textContent = String(view.all.length);
    ensureEl("sysGoodsProduced").textContent = amount(sum(row => row.good.produced));
    ensureEl("sysGoodsBought").textContent = amount(sum(row => row.good.bought));
    ensureEl("sysGoodsSold").textContent = amount(sum(row => row.good.sold));
    renderEditorPagination(ensureEl("sysGoodsFooter"), view, page => table.goto(page));
  };

  const table = initEditorTable<SystemGoodRow>({
    dialogId: goodsDialogId,
    getData: () => sortDataByColumns(goodsDialogId, getRows(), goodColumns),
    onUpdate: renderRows
  });

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="sysGoodsBody" class="table">${renderEditorHeader({ dialogId: goodsDialogId, columns: goodColumns })}</div>
    <div id="sysGoodsFilters" class="editorFilters">
      <label for="sysGoodsSearch">Search: <input id="sysGoodsSearch" type="search" autocomplete="off" /></label>
      <label for="sysGoodsFlow">Type: <select id="sysGoodsFlow">
        <option value="all">All</option>
        <option value="LOCAL">LOCAL</option>
        <option value="MFG">MFG</option>
        <option value="BUY">BUY</option>
        <option value="SELL">SELL</option>
      </select></label>
    </div>
    <div id="sysGoodsFooter" class="totalLine">
      <div style="margin-left: 5px">Goods:&nbsp;<span id="sysGoodsCount">0</span></div>
      <div style="margin-left: 12px" data-col="produced">Produced:&nbsp;<span id="sysGoodsProduced">—</span></div>
      <div style="margin-left: 12px" data-col="bought">Bought:&nbsp;<span id="sysGoodsBought">—</span></div>
      <div style="margin-left: 12px" data-col="sold">Sold:&nbsp;<span id="sysGoodsSold">—</span></div>
    </div>
    <div id="sysGoodsBottom" class="editorToolbar">
      <button id="sysGoodsRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysGoodsExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>`;
  ensureEl("sysGoodsExport").addEventListener("click", () => {
    Csv.download(
      "System_Goods",
      ["Good", "Type", "Unit", "Produced", "Bought", "Sold", "Price"],
      getRows().map(r => [
        r.good.name,
        r.good.flow,
        r.good.unit,
        r.good.produced,
        r.good.bought,
        r.good.sold,
        r.good.price ?? r.good.value
      ])
    );
  });
  ensureEl<HTMLInputElement>("sysGoodsSearch").value = filterState.search;
  ensureEl<HTMLSelectElement>("sysGoodsFlow").value = filterState.flow;

  bindColumnSorting(goodsDialogId, table.reset);
  initColumnVisibility({
    dialogId: goodsDialogId,
    columns: goodColumns,
    onUpdate: () => {
      if (document.getElementById(goodsDialogId)) Dialog.update(goodsDialogId, { position: DIALOG_POSITION });
    }
  });

  ensureEl("sysGoodsBody").addEventListener("click", event => {
    const row = (event.target as HTMLElement).closest<HTMLElement>(".states[data-good]");
    const key = row?.dataset.good;
    if (key) openSystemGoodEditor(controller, key);
  });
  ensureEl("sysGoodsSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(goodsDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysGoodsFlow").addEventListener("change", event => {
    filterState.flow = (event.target as HTMLSelectElement).value;
    dialogState.set(goodsDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysGoodsRefresh").addEventListener("click", () => table.refresh());

  table.reset();
  const unsub = controller.subscribe(state => {
    if (state.system) table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
    }
  };
}

function mountWildlandGoodsPanel(controller: AstralShellController, container: HTMLElement): EditorPanelMount {
  const filterState = dialogState.get(goodsDialogId, "filters", () => ({ search: "", status: "all" }));
  const currentStatus = filterState.status ?? "all";
  if (Dialog.isOpen(goodsDialogId)) Dialog.close(goodsDialogId);

  const getRows = (): WildlandGoodRow[] => {
    const query = filterState.search.trim().toLowerCase();
    const status = filterState.status ?? "all";
    return wildlandSystemGoodRows(controller)
      .filter(row => status === "all" || row.status === status)
      .filter(row => !query || `${row.name} ${row.tags.join(" ")}`.toLowerCase().includes(query));
  };

  const renderRows = (view: TableView<WildlandGoodRow>) => {
    const body = ensureEl("sysGoodsBody");
    clearTableRows(body);
    if (!view.rows.length) {
      body.insertAdjacentHTML(
        "beforeend",
        `<div class="empty astral-caption">${escapeHtml("No offworld big-ticket goods in this system")}</div>`
      );
    } else {
      body.insertAdjacentHTML(
        "beforeend",
        view.rows
          .map(
            row => /* html */ `<div class="states pointer" data-id="${escapeHtml(row.id)}" data-good="${escapeHtml(row.id)}">
              <div data-col="display"><svg width="18" height="18">${goodBadge(row)}</svg></div>
              <div data-col="name">${escapeHtml(row.name)}</div>
              <div data-col="status">${statusBadge(row.status)}</div>
              <div data-col="unit">${escapeHtml(row.unit)}</div>
              <div data-col="producers">${row.producers}</div>
              <div data-col="importers">${row.importers}</div>
              <div data-col="routes">${row.routes}</div>
              <div data-col="value">${amount(row.value)}</div>
              <div data-col="source">${row.measured ? "Measured" : "Estimated"}</div>
              <div data-col="tags">${escapeHtml(Tags.format(row.tags))}</div>
            </div>`
          )
          .join("")
      );
    }
    ensureEl("sysGoodsCount").textContent = String(view.all.length);
    ensureEl("sysGoodsRoutes").textContent = String(view.all.reduce((sum, row) => sum + row.routes, 0));
    ensureEl("sysGoodsActive").textContent = String(view.all.filter(row => row.status === "Active").length);
    renderEditorPagination(ensureEl("sysGoodsFooter"), view, page => table.goto(page));
  };

  const table = initEditorTable<WildlandGoodRow>({
    dialogId: goodsDialogId,
    getData: () => sortDataByColumns(goodsDialogId, getRows(), wildlandGoodColumns),
    onUpdate: renderRows
  });

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="sysGoodsBody" class="table">${renderEditorHeader({ dialogId: goodsDialogId, columns: wildlandGoodColumns })}</div>
    <div id="sysGoodsFilters" class="editorFilters">
      <label for="sysGoodsSearch">Search: <input id="sysGoodsSearch" type="search" autocomplete="off" /></label>
      <label for="sysGoodsStatus">Status: <select id="sysGoodsStatus">
        <option value="all">All</option>
        <option value="Active">Active</option>
        <option value="Gated">Gated</option>
        <option value="Local">Local</option>
      </select></label>
    </div>
    <div id="sysGoodsFooter" class="totalLine">
      <div style="margin-left: 5px">Goods:&nbsp;<span id="sysGoodsCount">0</span></div>
      <div style="margin-left: 12px">Routes:&nbsp;<span id="sysGoodsRoutes">0</span></div>
      <div style="margin-left: 12px">Active:&nbsp;<span id="sysGoodsActive">0</span></div>
    </div>
    <div id="sysGoodsBottom" class="editorToolbar">
      <button id="sysGoodsRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysGoodsExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>`;
  ensureEl("sysGoodsExport").addEventListener("click", () => {
    Csv.download(
      "System_Wildland_Goods",
      ["Good", "Status", "Unit", "Producers", "Importers", "Routes", "Value"],
      getRows().map(r => [r.name, r.status, r.unit, r.producers, r.importers, r.routes, r.value])
    );
  });
  ensureEl<HTMLInputElement>("sysGoodsSearch").value = filterState.search;
  ensureEl<HTMLSelectElement>("sysGoodsStatus").value = currentStatus;

  bindColumnSorting(goodsDialogId, table.reset);
  initColumnVisibility({
    dialogId: goodsDialogId,
    columns: wildlandGoodColumns,
    onUpdate: () => {
      if (document.getElementById(goodsDialogId)) Dialog.update(goodsDialogId, { position: DIALOG_POSITION });
    }
  });

  ensureEl("sysGoodsBody").addEventListener("click", event => {
    const row = (event.target as HTMLElement).closest<HTMLElement>(".states[data-good]");
    const key = row?.dataset.good;
    if (key) openSystemGoodEditor(controller, key);
  });
  ensureEl("sysGoodsSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(goodsDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysGoodsStatus").addEventListener("change", event => {
    filterState.status = (event.target as HTMLSelectElement).value;
    dialogState.set(goodsDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysGoodsRefresh").addEventListener("click", () => table.refresh());

  table.reset();
  const unsub = controller.subscribe(state => {
    if (state.system) table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
    }
  };
}

interface GoodRegionRow {
  id: string;
  region: WorldRegion;
  location: string;
  produced: number;
  deposits: number;
  direction?: "import" | "export";
}

const goodRegionColumns: EditorColumn<GoodRegionRow>[] = [
  {
    key: "region",
    label: "Region",
    width: "12em",
    permanent: true,
    sortBy: row => row.region.name ?? row.region.id,
    sortType: "alpha"
  },
  { key: "location", label: "Location", width: "9em", sortBy: row => row.location, sortType: "alpha" },
  { key: "produced", label: "Produced", width: "7em", defaultSort: "desc", sortBy: row => row.produced },
  { key: "deposits", label: "Deposits", width: "6em", sortBy: row => row.deposits }
];

/** Open one good's split: the regions producing it, or the ports/gateways trading it. */
export function openSystemGoodEditor(controller: AstralShellController, key: string): void {
  if (isWildlandGoodsMode(controller)) {
    const good = regionGood(key);
    if (!good) return;
    Dialog.close(goodDialogId);
    Dialog.destroy(goodDialogId);
    const html = /* html */ `<div id="${goodDialogId}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`;
    ensureDialogsHost().insertAdjacentHTML("beforeend", html);
    const mountEl = ensureEl(goodDialogId).querySelector<HTMLElement>(".editorMount")!;
    const panel = mountWildlandGoodEditorPanel(controller, mountEl, good.id, good.name);
    Dialog.open(goodDialogId, {
      title: `${good.name} Gateways`,
      width: 1000,
      resizable: false,
      position: DIALOG_POSITION,
      onClose: () => panel.destroy()
    });
    return;
  }
  const good = systemGoods(controller).find(entry => entry.key === key);
  if (!good) return;
  Dialog.close(goodDialogId);
  Dialog.destroy(goodDialogId);
  const html = /* html */ `<div id="${goodDialogId}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(goodDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemGoodEditorPanel(controller, mountEl, good);
  Dialog.open(goodDialogId, {
    title: `${good.name} Editor`,
    width: 1000,
    resizable: false,
    position: DIALOG_POSITION,
    onClose: () => panel.destroy()
  });
}

/** Embed one good's region split table; refresh or tear it down via the returned handle. */
export function mountSystemGoodEditorPanel(
  controller: AstralShellController,
  container: HTMLElement,
  good: OriginGoodRecord
): EditorPanelMount {
  const filterState = dialogState.get(goodDialogId, "filters", () => ({ search: "" }));
  if (Dialog.isOpen(goodDialogId)) Dialog.close(goodDialogId);

  const getRows = (): GoodRegionRow[] => {
    const model = controller.getState().system;
    if (!model) return [];
    const names = nodeNameMap(model);
    const query = filterState.search.trim().toLowerCase();
    const rows: GoodRegionRow[] = [];
    for (const body of Object.values(model.society?.bodies ?? {})) {
      const location = names.get(body.bodyId) ?? body.bodyId;
      for (const region of body.regionMap?.regions ?? []) {
        if (good.produced > 0) {
          const produced = region.production?.[good.key] ?? 0;
          if (produced <= 0) continue;
          rows.push({ id: region.id, region, location, produced, deposits: region.deposits?.[good.key] ?? 0 });
        } else {
          const imported = region.imports?.[good.key] ?? 0;
          const exported = region.exports?.[good.key] ?? 0;
          if (imported > 0)
            rows.push({
              id: `import-${region.id}`,
              region,
              location,
              produced: imported,
              deposits: 0,
              direction: "import"
            });
          if (exported > 0)
            rows.push({
              id: `export-${region.id}`,
              region,
              location,
              produced: exported,
              deposits: 0,
              direction: "export"
            });
        }
      }
    }
    return rows.filter(
      row => !query || `${row.region.name ?? row.region.id} ${row.location}`.toLowerCase().includes(query)
    );
  };

  const renderRows = (view: TableView<GoodRegionRow>) => {
    const body = ensureEl("sysGoodRegionBody");
    for (const entry of Array.from(body.querySelectorAll(":scope > .states, :scope > .empty"))) entry.remove();
    if (!view.rows.length) {
      const message = good.produced > 0 ? "No region produces this good" : "No port trades this good";
      body.insertAdjacentHTML("beforeend", `<div class="empty astral-caption">${escapeHtml(message)}</div>`);
    } else {
      body.insertAdjacentHTML(
        "beforeend",
        view.rows
          .map(({ id, region, location, produced, deposits, direction }) => {
            const [background, color] = direction === "import" ? BADGE_COLORS.buy : BADGE_COLORS.sell;
            const badge = direction
              ? `<span style="background:${background};color:${color};border-radius:3px;padding:0 .35em;font-size:.8em;margin-left:.35em">${direction === "import" ? "Import" : "Export"}</span>`
              : "";
            return /* html */ `<div class="states" data-id="${escapeHtml(id)}">
              <div data-col="region">${escapeHtml(region.name ?? region.id)}${badge}</div>
              <div data-col="location">${escapeHtml(location)}</div>
              <div data-col="produced">${amount(produced)}</div>
              <div data-col="deposits">${deposits ? deposits : "—"}</div>
            </div>`;
          })
          .join("")
      );
    }
    const produced = view.all.reduce((sum, row) => sum + row.produced, 0);
    const deposits = view.all.reduce((sum, row) => sum + row.deposits, 0);
    ensureEl("sysGoodRegionCount").textContent = String(view.all.length);
    ensureEl("sysGoodRegionProduced").textContent = amount(produced);
    ensureEl("sysGoodRegionDeposits").textContent = deposits ? String(deposits) : "—";
    renderEditorPagination(ensureEl("sysGoodRegionFooter"), view, page => table.goto(page));
  };

  const table = initEditorTable<GoodRegionRow>({
    dialogId: goodDialogId,
    getData: () => sortDataByColumns(goodDialogId, getRows(), goodRegionColumns),
    onUpdate: renderRows
  });

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="sysGoodRegionBody" class="table">${renderEditorHeader({ dialogId: goodDialogId, columns: goodRegionColumns })}</div>
    <div id="sysGoodRegionFilters" class="editorFilters">
      <label for="sysGoodRegionSearch">Search: <input id="sysGoodRegionSearch" type="search" autocomplete="off" /></label>
    </div>
    <div id="sysGoodRegionFooter" class="totalLine">
      <div style="margin-left: 5px">Regions:&nbsp;<span id="sysGoodRegionCount">0</span></div>
      <div style="margin-left: 12px" data-col="produced">Produced:&nbsp;<span id="sysGoodRegionProduced">—</span></div>
      <div style="margin-left: 12px" data-col="deposits">Deposits:&nbsp;<span id="sysGoodRegionDeposits">—</span></div>
    </div>
    <div id="sysGoodRegionBottom" class="editorToolbar">
      <button id="sysGoodRegionRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysGoodRegionExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>`;
  ensureEl("sysGoodRegionExport").addEventListener("click", () => {
    Csv.download(
      `${good.name}_Regions`,
      ["Region", "Node", "Produced", "Deposits"],
      getRows().map(r => [r.region.name ?? r.region.id, r.location, r.produced, r.deposits ?? 0])
    );
  });
  ensureEl<HTMLInputElement>("sysGoodRegionSearch").value = filterState.search;

  bindColumnSorting(goodDialogId, table.reset);
  initColumnVisibility({
    dialogId: goodDialogId,
    columns: goodRegionColumns,
    onUpdate: () => {
      if (document.getElementById(goodDialogId)) Dialog.update(goodDialogId, { position: DIALOG_POSITION });
    }
  });

  ensureEl("sysGoodRegionSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(goodDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysGoodRegionRefresh").addEventListener("click", () => table.refresh());

  table.reset();
  const unsub = controller.subscribe(state => {
    if (state.system) table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
    }
  };
}

interface WildlandGatewayRow {
  id: string;
  gateway: OffworldGateway;
  direction: "Export" | "Import";
  routeCost: number | null;
}

const wildlandGatewayColumns: EditorColumn<WildlandGatewayRow>[] = [
  {
    key: "node",
    label: "Hub",
    width: "12em",
    permanent: true,
    sortBy: row => row.gateway.name,
    sortType: "alpha"
  },
  { key: "kind", label: "Kind", width: "6em", sortBy: row => row.gateway.kind, sortType: "alpha" },
  { key: "direction", label: "Role", width: "5.5em", sortBy: row => row.direction, sortType: "alpha" },
  { key: "orbit", label: "Orbit", width: "5.5em", defaultSort: "asc", sortBy: row => row.gateway.orbitAU },
  { key: "gate", label: "Gate", width: "11em", sortBy: row => row.gateway.gateReason, sortType: "alpha" },
  { key: "cost", label: "Route cost", width: "6em", sortBy: row => row.routeCost ?? 999 }
];

function mountWildlandGoodEditorPanel(
  controller: AstralShellController,
  container: HTMLElement,
  goodId: string,
  goodName: string
): EditorPanelMount {
  const filterState = dialogState.get(goodDialogId, "filters", () => ({ search: "" }));
  if (Dialog.isOpen(goodDialogId)) Dialog.close(goodDialogId);

  const getRows = (): WildlandGatewayRow[] => {
    const offworld = controller.getState().system?.society?.offworld;
    if (!offworld) return [];
    const query = filterState.search.trim().toLowerCase();
    const rows: WildlandGatewayRow[] = [];
    for (const gateway of Object.values(offworld.gateways)) {
      if (gateway.exports.includes(goodId)) {
        const route = offworld.routes.find(r => r.goodId === goodId && r.fromId === gateway.nodeId);
        rows.push({ id: `exp-${gateway.nodeId}`, gateway, direction: "Export", routeCost: route?.cost ?? null });
      }
      if (gateway.imports.includes(goodId)) {
        const route = offworld.routes.find(r => r.goodId === goodId && r.toId === gateway.nodeId);
        rows.push({ id: `imp-${gateway.nodeId}`, gateway, direction: "Import", routeCost: route?.cost ?? null });
      }
    }
    return rows.filter(
      row => !query || `${row.gateway.name} ${row.gateway.gateReason} ${row.direction}`.toLowerCase().includes(query)
    );
  };

  const renderRows = (view: TableView<WildlandGatewayRow>) => {
    const body = ensureEl("sysGoodRegionBody");
    clearTableRows(body);
    if (!view.rows.length) {
      body.insertAdjacentHTML(
        "beforeend",
        `<div class="empty astral-caption">${escapeHtml(`No gateway produces or imports ${goodName}`)}</div>`
      );
    } else {
      body.insertAdjacentHTML(
        "beforeend",
        view.rows
          .map(({ id, gateway, direction, routeCost }) => {
            const [background, color] = direction === "Import" ? BADGE_COLORS.buy : BADGE_COLORS.sell;
            const gateText = gateway.offworldCapable ? "Open" : `Gated (${gateway.gateReason})`;
            return /* html */ `<div class="states" data-id="${escapeHtml(id)}">
              <div data-col="node">${escapeHtml(gateway.name)}</div>
              <div data-col="kind">${escapeHtml(gateway.kind)}</div>
              <div data-col="direction"><span style="background:${background};color:${color};border-radius:3px;padding:0 .35em;font-size:.85em">${direction}</span></div>
              <div data-col="orbit">${rn(gateway.orbitAU, 2)} AU</div>
              <div data-col="gate">${escapeHtml(gateText)}</div>
              <div data-col="cost">${routeCost !== null ? rn(routeCost, 2) : "—"}</div>
            </div>`;
          })
          .join("")
      );
    }
    ensureEl("sysGoodRegionCount").textContent = String(view.all.length);
    ensureEl("sysGoodRegionActive").textContent = String(view.all.filter(row => row.routeCost !== null).length);
    renderEditorPagination(ensureEl("sysGoodRegionFooter"), view, page => table.goto(page));
  };

  const table = initEditorTable<WildlandGatewayRow>({
    dialogId: goodDialogId,
    getData: () => sortDataByColumns(goodDialogId, getRows(), wildlandGatewayColumns),
    onUpdate: renderRows
  });

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="sysGoodRegionBody" class="table">${renderEditorHeader({ dialogId: goodDialogId, columns: wildlandGatewayColumns })}</div>
    <div id="sysGoodRegionFilters" class="editorFilters">
      <label for="sysGoodRegionSearch">Search: <input id="sysGoodRegionSearch" type="search" autocomplete="off" /></label>
    </div>
    <div id="sysGoodRegionFooter" class="totalLine">
      <div style="margin-left: 5px">Gateways:&nbsp;<span id="sysGoodRegionCount">0</span></div>
      <div style="margin-left: 12px">Active:&nbsp;<span id="sysGoodRegionActive">0</span></div>
    </div>
    <div id="sysGoodRegionBottom" class="editorToolbar">
      <button id="sysGoodRegionRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysGoodRegionExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>`;
  ensureEl("sysGoodRegionExport").addEventListener("click", () => {
    Csv.download(
      `${goodName}_Gateways`,
      ["Gateway", "Direction", "Route Cost"],
      getRows().map(r => [r.gateway.name, r.direction, r.routeCost ?? ""])
    );
  });
  ensureEl<HTMLInputElement>("sysGoodRegionSearch").value = filterState.search;

  bindColumnSorting(goodDialogId, table.reset);
  initColumnVisibility({
    dialogId: goodDialogId,
    columns: wildlandGatewayColumns,
    onUpdate: () => {
      if (document.getElementById(goodDialogId)) Dialog.update(goodDialogId, { position: DIALOG_POSITION });
    }
  });

  ensureEl("sysGoodRegionSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(goodDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysGoodRegionRefresh").addEventListener("click", () => table.refresh());

  table.reset();
  const unsub = controller.subscribe(state => {
    if (state.system) table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
    }
  };
}

// ============================================================================
// System Regions Editor
// ============================================================================

const regionsDialogId = "systemRegionsEditor" as const;

interface SystemRegionRow {
  id: string;
  bodyId: string;
  region: WorldRegion;
  location: string;
  culture: string;
  state: string;
  burg: string;
  offworld: string;
  developments: number;
  developmentNames: string;
}

const regionColumns: EditorColumn<SystemRegionRow>[] = [
  { key: "map", width: "1.1em", sortBy: row => row.location, sortType: "alpha" },
  {
    key: "region",
    label: "Region",
    width: "11em",
    permanent: true,
    sortBy: row => row.region.name ?? row.region.id,
    sortType: "alpha"
  },
  { key: "location", label: "Location", width: "9em", sortBy: row => row.location, sortType: "alpha" },
  { key: "terrain", label: "Terrain", width: "6.5em", sortBy: row => row.region.terrain, sortType: "alpha" },
  { key: "culture", label: "Culture", width: "9em", sortBy: row => row.culture, sortType: "alpha" },
  { key: "state", label: "State", width: "9em", sortBy: row => row.state, sortType: "alpha" },
  { key: "burg", label: "Burg", width: "9em", sortBy: row => row.burg, sortType: "alpha" },
  {
    key: "population",
    label: "Population",
    width: "7em",
    defaultSort: "desc",
    sortBy: row => row.region.population
  },
  {
    key: "populationShare",
    label: "% Pop",
    width: "5em",
    sortBy: row => row.region.populationShare ?? 0
  },
  { key: "area", label: "Area", width: "7em", sortBy: row => row.region.areaKm2 },
  {
    key: "role",
    label: "Role",
    width: "5.5em",
    hidden: true,
    sortBy: row => row.region.economyRole ?? "",
    sortType: "alpha"
  },
  {
    key: "prosperity",
    label: "Prosperity",
    width: "6em",
    hidden: true,
    sortBy: row => row.region.prosperity ?? -1
  },
  {
    key: "corruption",
    label: "Corruption",
    width: "6em",
    hidden: true,
    sortBy: row => row.region.corruption ?? -1
  },
  {
    key: "offworld",
    label: "Offworld",
    width: "6em",
    hidden: true,
    sortBy: row => row.offworld,
    sortType: "alpha"
  },
  {
    key: "developments",
    label: "Developments",
    width: "7em",
    sortBy: row => row.developments
  }
];

function regionWorldOptions(controller: AstralShellController): Array<{ id: string; name: string }> {
  const model = controller.getState().system;
  if (!model?.society) return [];
  const names = nodeNameMap(model);
  return Object.entries(model.society.bodies)
    .filter(([, body]) => Boolean(body.regionMap?.regions.length))
    .map(([id]) => ({ id, name: names.get(id) ?? id }));
}

/** Open the tier-wide System Regions Editor. */
export function openSystemRegionsEditor(controller: AstralShellController): void {
  if (!controller.getState().system) return;
  Dialog.close(regionsDialogId);
  Dialog.destroy(regionsDialogId);
  const html = /* html */ `<div id="${regionsDialogId}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(regionsDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemRegionsEditorPanel(controller, mountEl);
  Dialog.open(regionsDialogId, {
    title: "System Regions Editor",
    width: 1000,
    resizable: false,
    position: DIALOG_POSITION,
    onClose: () => panel.destroy()
  });
}

/** Embed the System Regions table in `container`; refresh or tear it down via the returned handle. */
export function mountSystemRegionsEditorPanel(
  controller: AstralShellController,
  container: HTMLElement
): EditorPanelMount {
  if (!controller.getState().system) return { refresh() {}, destroy() {} };
  const filterState = dialogState.get(regionsDialogId, "filters", () => ({ search: "", bodyId: "all" }));
  if (Dialog.isOpen(regionsDialogId)) Dialog.close(regionsDialogId);

  const getRows = (): SystemRegionRow[] => {
    const model = controller.getState().system;
    if (!model?.society) return [];
    const names = nodeNameMap(model);
    const cultures = new Map(model.society.cultures.map(culture => [culture.id, culture.name]));
    const polities = new Map<string, string>();
    for (const body of Object.values(model.society.bodies)) {
      for (const polity of body.polities) polities.set(polity.id, polity.name);
    }
    for (const belt of Object.values(model.society.belts ?? {})) {
      for (const polity of belt.polities) polities.set(polity.id, polity.name);
    }
    for (const structure of Object.values(model.society.structures ?? {})) {
      for (const polity of structure.polities) polities.set(polity.id, polity.name);
    }
    const query = filterState.search.trim().toLowerCase();
    return Object.entries(model.society.bodies)
      .filter(([, body]) => Boolean(body.regionMap?.regions.length))
      .filter(([bodyId]) => filterState.bodyId === "all" || filterState.bodyId === bodyId)
      .flatMap(([bodyId, body]) => {
        const location = names.get(bodyId) ?? bodyId;
        const burgs = new Map((body.regionMap?.burgs ?? []).map(burg => [burg.id, burg.name]));
        const gateway = model.society?.offworld?.gateways[bodyId];
        return (body.regionMap?.regions ?? []).map(region => {
          const offworld =
            region.economyRole !== "port"
              ? "—"
              : !gateway
                ? "Port"
                : gateway.offworldCapable
                  ? `Port (${region.offworldLinks?.length ?? 0})`
                  : "Gated";
          const developments = developmentsForAnchor(model, { type: "region", bodyId, regionId: region.id });
          return {
            id: `${bodyId}:${region.id}`,
            bodyId,
            region,
            location,
            culture: region.cultureId ? (cultures.get(region.cultureId) ?? region.cultureId) : "—",
            state: region.stateId ? (polities.get(region.stateId) ?? region.stateId) : "—",
            burg: region.burgId ? (burgs.get(region.burgId) ?? region.burgId) : "—",
            offworld,
            developments: developments.length,
            developmentNames: developments.map(development => development.name ?? development.defId).join(", ")
          };
        });
      })
      .filter(
        row =>
          !query ||
          `${row.region.name ?? row.region.id} ${row.location} ${row.region.terrain} ${row.culture} ${row.state} ${row.burg} ${row.developmentNames}`
            .toLowerCase()
            .includes(query)
      );
  };

  const renderRows = (view: TableView<SystemRegionRow>) => {
    const body = ensureEl("sysRegionsBody");
    const topDown = isTopDownPopulation(
      controller.getState().system?.coreWorlds,
      controller.getState().system?.society?.requestedRegime
    );
    clearTableRows(body);
    if (!view.rows.length) {
      body.insertAdjacentHTML(
        "beforeend",
        `<div class="empty astral-caption">${escapeHtml("No regions for this system")}</div>`
      );
    } else {
      body.insertAdjacentHTML(
        "beforeend",
        view.rows
          .map(
            row => /* html */ `<div class="states" data-id="${escapeHtml(row.id)}" data-body="${escapeHtml(
              row.bodyId
            )}" data-region="${escapeHtml(row.region.id)}">
              <span data-col="map" data-tip="Edit regions" class="icon-globe pointer"></span>
              <div data-col="region">${escapeHtml(row.region.name ?? row.region.id)}</div>
              <div data-col="location">${escapeHtml(row.location)}</div>
              <div data-col="terrain">${escapeHtml(row.region.terrain)}</div>
              <div data-col="culture">${escapeHtml(row.culture)}</div>
              <div data-col="state">${escapeHtml(row.state)}</div>
              <div data-col="burg">${escapeHtml(row.burg)}</div>
              <div data-col="population">${
                topDown
                  ? formatPeople(row.region.population)
                  : `<input type="number" min="0" step="1" data-region-population value="${Math.round(
                      row.region.population
                    )}" />`
              }</div>
              <div data-col="populationShare">${
                topDown
                  ? `<input type="number" min="0" max="100" step="0.1" data-region-population-share value="${(
                      (row.region.populationShare ?? 0) * 100
                    ).toFixed(1)}" />`
                  : `${((row.region.populationShare ?? 0) * 100).toFixed(1)}%`
              }</div>
              <div data-col="area">${formatArea(row.region.areaKm2)}</div>
              <div data-col="role">${escapeHtml(row.region.economyRole ?? "—")}</div>
              <div data-col="prosperity">${row.region.prosperity !== undefined ? `${rn(row.region.prosperity * 100, 0)}%` : "—"}</div>
              <div data-col="corruption">${row.region.corruption !== undefined ? `${rn(row.region.corruption * 100, 0)}%` : "—"}</div>
              <div data-col="offworld">${escapeHtml(row.offworld)}</div>
              <div data-col="developments" data-tip="${escapeHtml(
                row.developmentNames || "Add or edit developments"
              )}" class="pointer">${row.developments || "+"}</div>
            </div>`
          )
          .join("")
      );
    }
    const sum = (pick: (row: SystemRegionRow) => number) => view.all.reduce((total, row) => total + pick(row), 0);
    ensureEl("sysRegionsCount").textContent = String(view.all.length);
    ensureEl("sysRegionsPeople").textContent = formatPeople(sum(row => row.region.population));
    ensureEl("sysRegionsArea").textContent = formatArea(sum(row => row.region.areaKm2));
    renderEditorPagination(ensureEl("sysRegionsFooter"), view, page => table.goto(page));
  };

  const table = initEditorTable<SystemRegionRow>({
    dialogId: regionsDialogId,
    getData: () => sortDataByColumns(regionsDialogId, getRows(), regionColumns),
    onUpdate: renderRows
  });

  const bodyOptions = regionWorldOptions(controller)
    .map(world => `<option value="${escapeHtml(world.id)}">${escapeHtml(world.name)}</option>`)
    .join("");

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="sysRegionsBody" class="table">${renderEditorHeader({ dialogId: regionsDialogId, columns: regionColumns })}</div>
    <div id="sysRegionsFilters" class="editorFilters">
      <label for="sysRegionsSearch">Search: <input id="sysRegionsSearch" type="search" autocomplete="off" /></label>
      <label for="sysRegionsWorld">World: <select id="sysRegionsWorld"><option value="all">All</option>${bodyOptions}</select></label>
    </div>
    <div id="sysRegionsFooter" class="totalLine">
      <div style="margin-left: 5px">Regions:&nbsp;<span id="sysRegionsCount">0</span></div>
      <div style="margin-left: 12px" data-col="population">Population:&nbsp;<span id="sysRegionsPeople">—</span></div>
      <div style="margin-left: 12px" data-col="area">Area:&nbsp;<span id="sysRegionsArea">—</span></div>
    </div>
    <div id="sysRegionsBottom" class="editorToolbar">
      <button id="sysRegionsRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysRegionsExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>`;
  ensureEl("sysRegionsExport").addEventListener("click", () => {
    Csv.download(
      "System_Regions",
      ["Region", "Location", "Terrain", "Culture", "State", "Burg", "Population"],
      getRows().map(r => [
        r.region.name ?? r.region.id,
        r.location,
        r.region.terrain,
        r.culture,
        r.state,
        r.burg,
        r.region.population
      ])
    );
  });
  ensureEl<HTMLInputElement>("sysRegionsSearch").value = filterState.search;
  ensureEl<HTMLSelectElement>("sysRegionsWorld").value = filterState.bodyId;

  bindColumnSorting(regionsDialogId, table.reset);
  initColumnVisibility({
    dialogId: regionsDialogId,
    columns: regionColumns,
    onUpdate: () => {
      if (document.getElementById(regionsDialogId)) Dialog.update(regionsDialogId, { position: DIALOG_POSITION });
    }
  });

  ensureEl("sysRegionsBody").addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const row = target.closest<HTMLElement>(".states[data-body]");
    if (target.dataset.col === "developments") {
      const bodyId = row?.dataset.body;
      const regionId = row?.dataset.region;
      if (bodyId && regionId)
        openSystemDevelopmentsEditor(controller, {
          anchorType: "region",
          hostId: bodyId,
          regionId,
          burgId: controller.getState().activeSystemBurgId ?? undefined
        });
      return;
    }
    if (!target.classList.contains("icon-globe")) return;
    const bodyId = row?.dataset.body;
    if (bodyId) openWorldRegions(controller, bodyId);
  });
  ensureEl("sysRegionsBody").addEventListener("change", event => {
    const target = event.target as HTMLInputElement;
    const row = target.closest<HTMLElement>(".states[data-body]");
    const bodyId = row?.dataset.body;
    const regionId = row?.dataset.region;
    if (!bodyId || !regionId) return;
    if (target.dataset.regionPopulation !== undefined) {
      const people = target.valueAsNumber;
      if (Number.isFinite(people)) controller.setSystemRegionPopulation(bodyId, regionId, Math.max(0, people));
      return;
    }
    if (target.dataset.regionPopulationShare === undefined) return;
    const share = target.valueAsNumber;
    if (!Number.isFinite(share)) return;
    controller.setSystemRegionPopulationShare(bodyId, regionId, Math.min(1, Math.max(0, share / 100)));
  });
  ensureEl("sysRegionsSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(regionsDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysRegionsWorld").addEventListener("change", event => {
    filterState.bodyId = (event.target as HTMLSelectElement).value;
    dialogState.set(regionsDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysRegionsRefresh").addEventListener("click", () => table.refresh());

  table.reset();
  const unsub = controller.subscribe(state => {
    if (state.system) table.refresh();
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
  population: number;
  populationShare: number;
  profile?: StatProfile;
  detail?: RegionDetail;
  targetBurgs: number;
}

const planetsDialogId = "systemPlanetsEditor" as const;

function profileStatColumns<T extends { profile?: StatProfile }>(withDevelopment = true): EditorColumn<T>[] {
  return [
    ...(withDevelopment
      ? [{ key: "development", label: "Dev", width: "4.5em", sortBy: (r: T) => r.profile?.development ?? -1 }]
      : []),
    { key: "stability", label: "Stability", width: "5.5em", sortBy: r => r.profile?.stability ?? -1 },
    { key: "prosperity", label: "Prosperity", width: "5.5em", sortBy: r => r.profile?.prosperity ?? -1 },
    { key: "product", label: "Product", width: "5.5em", sortBy: r => r.profile?.product ?? -1 },
    { key: "wealth", label: "Wealth", width: "5.5em", sortBy: r => r.profile?.productPerPerson ?? -1 },
    { key: "tax", label: "Tax", width: "4.5em", hidden: true, sortBy: r => r.profile?.taxBurden ?? -1 },
    { key: "corruption", label: "Corruption", width: "5.5em", hidden: true, sortBy: r => r.profile?.corruption ?? -1 },
    {
      key: "authority",
      label: "Source",
      width: "6em",
      hidden: true,
      sortBy: r => r.profile?.authority ?? "",
      sortType: "alpha"
    }
  ];
}

function celestialProfileStatColumns(): EditorColumn<CelestialRow>[] {
  return [
    { key: "development", label: "Dev", width: "4.5em", sortBy: r => r.profile?.development ?? -1 },
    {
      key: "authority",
      label: "Source",
      width: "6em",
      hidden: true,
      sortBy: r => r.profile?.authority ?? "",
      sortType: "alpha"
    }
  ];
}

const celestialStatColumns: EditorColumn<CelestialRow>[] = [
  {
    key: "detail",
    label: "Regions",
    width: "6.5em",
    sortBy: r => r.detail ?? "",
    sortType: "alpha",
    tip: "Region map detail for this world"
  },
  {
    key: "burgs",
    label: "Burgs",
    width: "4.5em",
    sortBy: r => r.targetBurgs,
    tip: "Target burg count for the region map"
  },
  ...celestialProfileStatColumns()
];

const planetColumns: EditorColumn<CelestialRow>[] = [
  { key: "locate", width: "1.1em", sortBy: r => r.body.orbit.semiMajorAxisAU },
  { key: "globe", width: "1.1em", sortBy: r => r.body.name, sortType: "alpha" },
  { key: "color", width: "1.2em", permanent: true, sortBy: r => bodySwatchColor(r.body), sortType: "alpha" },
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
  { key: "population", label: "Population", width: "7em", sortBy: r => r.population },
  { key: "populationShare", label: "% Pop", width: "5em", sortBy: r => r.populationShare },
  ...celestialStatColumns,
  { key: "gravity", label: "g", width: "4em", hidden: true, sortBy: r => Number(r.body.astro.g) || 0 },
  { key: "temp", label: "Temp", width: "4.5em", hidden: true, sortBy: r => Number(r.body.astro.tempC) || 0 },
  { key: "lock", width: "1.4em", permanent: true, sortBy: r => r.body.id, sortType: "alpha" },
  { key: "remove", width: "1.4em", permanent: true, sortBy: r => r.body.id, sortType: "alpha" }
];

const moonsDialogId = "systemMoonsEditor" as const;

const moonColumns: EditorColumn<CelestialRow>[] = [
  { key: "locate", width: "1.1em", sortBy: r => r.body.orbit.semiMajorAxisAU },
  { key: "globe", width: "1.1em", sortBy: r => r.body.name, sortType: "alpha" },
  { key: "color", width: "1.2em", permanent: true, sortBy: r => bodySwatchColor(r.body), sortType: "alpha" },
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
  { key: "population", label: "Population", width: "7em", sortBy: r => r.population },
  { key: "populationShare", label: "% Pop", width: "5em", sortBy: r => r.populationShare },
  ...celestialStatColumns,
  { key: "gravity", label: "g", width: "4em", hidden: true, sortBy: r => Number(r.body.astro.g) || 0 },
  { key: "temp", label: "Temp", width: "4.5em", hidden: true, sortBy: r => Number(r.body.astro.tempC) || 0 },
  { key: "lock", width: "1.4em", permanent: true, sortBy: r => r.body.id, sortType: "alpha" },
  { key: "remove", width: "1.4em", permanent: true, sortBy: r => r.body.id, sortType: "alpha" }
];

function renderCelestialRow(
  row: CelestialRow,
  kind: "planet" | "moon",
  locked: boolean,
  canDelete: boolean,
  topDown: boolean
): string {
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
    <span data-col="locate" data-tip="Focus body" class="icon-dot-circled pointer"></span>
    <span data-col="globe" data-tip="Edit regions" class="icon-globe pointer"></span>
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
    <div data-col="population">${formatPeople(row.population)}</div>
    ${
      topDown
        ? `<input data-col="populationShare" type="number" min="0" max="100" step="0.1" value="${(row.populationShare * 100).toFixed(1)}" />`
        : `<div data-col="populationShare">${(row.populationShare * 100).toFixed(1)}%</div>`
    }
    ${regionCells(row)}
    ${celestialStatCells(row.profile)}
    <div data-col="gravity">${escapeHtml(b.astro.g)}</div>
    <div data-col="temp">${escapeHtml(b.astro.tempC)}°C</div>
    ${lockCellHtml(locked)}
    <span data-col="remove" data-tip="${canDelete ? "Remove body" : "Homeworld"}" class="icon-trash-empty${
      canDelete ? " pointer" : " placeholder"
    }"></span>
  </div>`;
}

function regionCells(row: CelestialRow): string {
  if (!row.detail) {
    return `<div data-col="detail">—</div><div data-col="burgs">—</div>`;
  }
  return `<select data-col="detail">${(["sector", "standard", "authored"] as const)
    .map(detail => `<option value="${detail}"${detail === row.detail ? " selected" : ""}>${detail}</option>`)
    .join("")}</select>
    <input data-col="burgs" type="number" min="0" max="120" step="1" value="${row.targetBurgs}"${
      row.detail === "authored" ? "" : " disabled"
    } />`;
}

function celestialStatCells(profile: StatProfile | undefined): string {
  const development = profile?.development;
  return `<div data-col="development">${
    development === undefined || development === null ? "—" : Math.round(development)
  }</div>
    <div data-col="authority">${profile?.authority ?? "—"}</div>`;
}

function statCells(profile: StatProfile | undefined, withDevelopment = true): string {
  const value = (input: number | null | undefined, format: (n: number) => string = n => String(Math.round(n))) =>
    input === null || input === undefined ? "—" : format(input);
  return `${withDevelopment ? `<div data-col="development">${value(profile?.development)}</div>` : ""}
    <div data-col="stability">${value(profile?.stability)}</div>
    <div data-col="prosperity">${value(profile?.prosperity)}</div>
    <div data-col="product">${value(profile?.product, si)}</div>
    <div data-col="wealth">${value(profile?.productPerPerson, n => n.toFixed(2))}</div>
    <div data-col="tax">${value(profile?.taxBurden, n => n.toFixed(2))}</div>
    <div data-col="corruption">${value(profile?.corruption, n => n.toFixed(2))}</div>
    <div data-col="authority">${profile?.authority ?? "—"}</div>`;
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
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    if (!id) return;
    if (target.dataset.col === "populationShare") {
      const share = (target as HTMLInputElement).valueAsNumber;
      if (Number.isFinite(share)) {
        controller.setSystemPopulationShare({ kind: "body", id, share: Math.min(1, Math.max(0, share / 100)) });
      }
    } else if (target.dataset.col === "archetype")
      patchBody(id, { archetype: target.value as PlanetaryArchetype }, false);
    else if (target.dataset.col === "atmosphere") patchBody(id, { atmosphere: target.value }, false);
    else if (target.dataset.col === "detail") {
      controller.setSystemBodyRegion(id, { detail: target.value as RegionDetail });
    } else if (target.dataset.col === "burgs") {
      const val = (target as HTMLInputElement).valueAsNumber;
      if (Number.isFinite(val)) controller.setSystemBodyRegion(id, { burgs: Math.max(0, Math.round(val)) });
    }
  });

  bodyEl.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    if (!id) return;
    if (target.classList.contains("icon-dot-circled")) {
      controller.focusBody(id);
    } else if (target.dataset.col === "globe") {
      openSystemNodeView(controller, id);
    } else if (target.classList.contains("icon-trash-empty") && target.classList.contains("pointer")) {
      controller.removeSystemBody(id);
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
  const html = /* html */ `<div id="${planetsDialogId}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(planetsDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemPlanetsEditorPanel(controller, mountEl);
  Dialog.open(planetsDialogId, {
    title: "System Planets Editor",
    width: 1000,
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
      .map(body => {
        const society = model.society?.bodies[body.id];
        return {
          body,
          planetName: body.name,
          population: society?.population ?? 0,
          populationShare: society?.populationShare ?? 0,
          profile: society?.profile,
          detail: society?.detail,
          targetBurgs: society?.targetBurgs ?? society?.requestedBurgs ?? 0
        };
      })
      .filter(r => {
        if (!query) return true;
        return `${r.body.name} ${r.body.archetype} ${r.body.astro.atmosphere}`.toLowerCase().includes(query);
      });
  };

  const renderRows = (view: TableView<CelestialRow>) => {
    const body = ensureEl("sysPlanetsBody");
    const overrides = controller.getState().system?.bodyOverrides;
    const homeworldId = controller.getState().system?.homeworldId;
    const topDown = isTopDownPopulation(
      controller.getState().system?.coreWorlds,
      controller.getState().system?.society?.requestedRegime
    );
    clearTableRows(body);
    body.insertAdjacentHTML(
      "beforeend",
      view.rows
        .map(r =>
          renderCelestialRow(r, "planet", Boolean(overrides?.[r.body.id]?.lock), r.body.id !== homeworldId, topDown)
        )
        .join("")
    );
    ensureEl("sysPlanetsCount").textContent = String(view.all.length);
    renderEditorPagination(ensureEl("sysPlanetsFooter"), view, page => table.goto(page));
  };

  const table = initEditorTable<CelestialRow>({
    dialogId: planetsDialogId,
    getData: () => sortDataByColumns(planetsDialogId, getRows(), planetColumns),
    onUpdate: renderRows
  });

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="sysPlanetsTopBar" class="editorTopBar">
      <button id="sysPlanetsAdd" data-tip="Add planet" class="icon-plus"></button>
    </div>
    <div id="sysPlanetsBody" class="table">${renderEditorHeader({ dialogId: planetsDialogId, columns: planetColumns })}</div>
    <div id="sysPlanetsFilters" class="editorFilters">
      <label for="sysPlanetsSearch">Search: <input id="sysPlanetsSearch" type="search" autocomplete="off" /></label>
    </div>
    <div id="sysPlanetsFooter" class="totalLine">
      <div style="margin-left: 5px">Planets:&nbsp;<span id="sysPlanetsCount">0</span></div>
    </div>
    <div id="sysPlanetsBottom" class="editorToolbar">
      <button id="sysPlanetsRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysPlanetsExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>`;
  ensureEl("sysPlanetsExport").addEventListener("click", () => {
    Csv.download(
      "System_Planets",
      ["Planet", "Type", "Orbit(AU)", "Radius(km)", "Population"],
      getRows().map(r => [
        r.body.name,
        r.body.archetype,
        r.body.orbit.semiMajorAxisAU,
        r.body.astro.radius,
        r.population
      ])
    );
  });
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
  ensureEl("sysPlanetsAdd").addEventListener("click", () => controller.addSystemPlanet());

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
  const html = /* html */ `<div id="${moonsDialogId}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(moonsDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemMoonsEditorPanel(controller, mountEl);
  Dialog.open(moonsDialogId, {
    title: "System Moons Editor",
    width: 1000,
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
      .map(body => {
        const society = model.society?.bodies[body.id];
        return {
          body,
          planetName: names.get(body.parentId ?? "") ?? "Unknown",
          population: society?.population ?? 0,
          populationShare: society?.populationShare ?? 0,
          profile: society?.profile,
          detail: society?.detail,
          targetBurgs: society?.targetBurgs ?? society?.requestedBurgs ?? 0
        };
      })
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
    const homeworldId = controller.getState().system?.homeworldId;
    const topDown = isTopDownPopulation(
      controller.getState().system?.coreWorlds,
      controller.getState().system?.society?.requestedRegime
    );
    clearTableRows(body);
    body.insertAdjacentHTML(
      "beforeend",
      view.rows
        .map(r =>
          renderCelestialRow(r, "moon", Boolean(overrides?.[r.body.id]?.lock), r.body.id !== homeworldId, topDown)
        )
        .join("")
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
  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="sysMoonsTopBar" class="editorTopBar">
      <button id="sysMoonsAdd" data-tip="Add moon" class="icon-plus"></button>
    </div>
    <div id="sysMoonsBody" class="table">${renderEditorHeader({ dialogId: moonsDialogId, columns: moonColumns })}</div>
    <div id="sysMoonsFilters" class="editorFilters">
      <label for="sysMoonsSearch">Search: <input id="sysMoonsSearch" type="search" autocomplete="off" /></label>
      <label for="sysMoonsPlanet">Planet: <select id="sysMoonsPlanet">${planetOptionsHtml(modelNow)}</select></label>
    </div>
    <div id="sysMoonsFooter" class="totalLine">
      <div style="margin-left: 5px">Moons:&nbsp;<span id="sysMoonsCount">0</span></div>
    </div>
    <div id="sysMoonsBottom" class="editorToolbar">
      <button id="sysMoonsRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysMoonsExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>`;
  ensureEl("sysMoonsExport").addEventListener("click", () => {
    Csv.download(
      "System_Moons",
      ["Moon", "Planet", "Type", "Orbit", "Radius(km)", "Population"],
      getRows().map(r => [
        r.body.name,
        r.planetName,
        r.body.archetype,
        r.body.orbit.semiMajorAxisAU,
        r.body.astro.radius,
        r.population
      ])
    );
  });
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
  ensureEl("sysMoonsAdd").addEventListener("click", () => {
    const model = controller.getState().system;
    if (!model) return;
    const parentId =
      filterState.planetId !== "all" ? filterState.planetId : model.bodies.find(body => body.kind === "planet")?.id;
    if (parentId) controller.addSystemMoon(parentId);
  });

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

export type SystemEditorPanelId =
  | "planets"
  | "moons"
  | "belts"
  | "structures"
  | "developments"
  | "cultures"
  | "polities"
  | "factions"
  | "characters"
  | "routes"
  | "portals";

/** Mount one of the system editors as an embedded panel in `container`. */
export function mountSystemEditorPanel(
  controller: AstralShellController,
  id: SystemEditorPanelId,
  container: HTMLElement
): EditorPanelMount {
  container.classList.add("editorDialog", "tableEditorDialog");
  switch (id) {
    case "planets":
      return mountSystemPlanetsEditorPanel(controller, container);
    case "moons":
      return mountSystemMoonsEditorPanel(controller, container);
    case "belts":
      return mountSystemBeltsEditorPanel(controller, container);
    case "structures":
      return mountSystemStructuresEditorPanel(controller, container);
    case "developments":
      return mountSystemDevelopmentsEditorPanel(
        controller,
        container,
        controller.getState().activeSystemBurgId ?? undefined
      );
    case "cultures":
      return mountSystemCulturesEditorPanel(controller, container);
    case "polities":
      return mountSystemPolitiesEditorPanel(controller, container);
    case "factions":
      return mountSystemFactionsEditorPanel(controller, container);
    case "characters":
      return mountSystemCharactersEditorPanel(controller, container);
    case "routes":
      return mountSystemRoutesEditorPanel(controller, container);
    case "portals":
      return mountSystemPortalsEditorPanel(controller, container);
  }
}

// ============================================================================
// System Belts Editor
// ============================================================================

const beltsDialogId = "systemBeltsEditor" as const;

const BELT_SWATCH: Record<BeltComposition, string> = {
  silicate: "#94a3b8",
  metallic: "#cbd5e1",
  icy: "#7dd3fc",
  debris: "#f97316"
};

interface BeltRow {
  belt: Belt;
  composition: BeltComposition;
  density: BeltDensity;
  midpointAU: number;
  population: number;
  populationShare: number;
  polity?: SystemPolityRecord;
  cultureId?: string;
  developments: number;
  developmentNames: string;
}

const beltColumns: EditorColumn<BeltRow>[] = [
  { key: "color", width: "1.2em", permanent: true, sortBy: r => BELT_SWATCH[r.composition], sortType: "alpha" },
  { key: "name", label: "Belt", width: "10em", permanent: true, sortBy: r => r.belt.name, sortType: "alpha" },
  { key: "innerAU", label: "Inner (AU)", width: "5.5em", defaultSort: "asc", sortBy: r => r.belt.innerAU },
  { key: "outerAU", label: "Outer (AU)", width: "5.5em", sortBy: r => r.belt.outerAU },
  { key: "composition", label: "Composition", width: "6.5em", sortBy: r => r.composition, sortType: "alpha" },
  { key: "density", label: "Density", width: "6em", sortBy: r => r.density, sortType: "alpha" },
  { key: "polity", label: "State", width: "10em", sortBy: r => r.polity?.name ?? "", sortType: "alpha" },
  { key: "culture", label: "Culture", width: "8em", sortBy: r => r.cultureId ?? "", sortType: "alpha" },
  { key: "population", label: "Population", width: "7em", sortBy: r => r.population },
  { key: "populationShare", label: "% Pop", width: "5em", sortBy: r => r.populationShare },
  { key: "developments", label: "Developments", width: "7em", sortBy: r => r.developments },
  { key: "locate", width: "1.1em", sortBy: r => r.belt.innerAU },
  { key: "lock", width: "1.4em", permanent: true, sortBy: r => (r.belt.lock ? 1 : 0) },
  { key: "remove", width: "1.4em", permanent: true, sortBy: r => r.belt.id, sortType: "alpha" }
];

/** Open the FMG table-based Asteroid Belts Editor. */
export function openSystemBeltsEditor(controller: AstralShellController): void {
  if (!controller.getState().system) return;
  Dialog.close(beltsDialogId);
  Dialog.destroy(beltsDialogId);
  const html = /* html */ `<div id="${beltsDialogId}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(beltsDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemBeltsEditorPanel(controller, mountEl);
  Dialog.open(beltsDialogId, {
    title: "System Belts Editor",
    width: 1000,
    resizable: false,
    position: DIALOG_POSITION,
    onClose: () => panel.destroy()
  });
}

/** Embed the System Belts Editor table in `container`; refresh or tear it down via the returned handle. */
export function mountSystemBeltsEditorPanel(
  controller: AstralShellController,
  container: HTMLElement
): EditorPanelMount {
  if (!controller.getState().system) return { refresh() {}, destroy() {} };
  const filterState = dialogState.get(beltsDialogId, "filters", () => ({ search: "" }));
  if (Dialog.isOpen(beltsDialogId)) Dialog.close(beltsDialogId);

  const suppressRef = { active: false };
  const getRows = (): BeltRow[] => {
    const model = controller.getState().system;
    if (!model) return [];
    const query = filterState.search.trim().toLowerCase();
    return model.belts
      .map(belt => {
        const developments = developmentsForAnchor(model, { type: "belt", beltId: belt.id });
        return {
          belt,
          composition: belt.composition ?? "silicate",
          density: belt.density ?? "moderate",
          midpointAU: (belt.innerAU + belt.outerAU) / 2,
          population: model.society?.belts[belt.id]?.population ?? 0,
          populationShare: model.society?.belts[belt.id]?.populationShare ?? 0,
          polity: model.society?.belts[belt.id]?.polities[0],
          cultureId: model.society?.belts[belt.id]?.polities[0]?.cultureId,
          developments: developments.length,
          developmentNames: developments.map(development => development.name ?? development.defId).join(", ")
        };
      })
      .filter(row => {
        if (!query) return true;
        return `${row.belt.name} ${row.composition} ${row.density} ${row.developmentNames}`
          .toLowerCase()
          .includes(query);
      });
  };

  const renderRows = (view: TableView<BeltRow>) => {
    const body = ensureEl("sysBeltsBody");
    const model = controller.getState().system;
    const topDown = isTopDownPopulation(model?.coreWorlds, model?.society?.requestedRegime);
    clearTableRows(body);
    body.insertAdjacentHTML(
      "beforeend",
      view.rows
        .map(
          ({
            belt,
            composition,
            density,
            population,
            populationShare,
            polity,
            cultureId,
            developments,
            developmentNames
          }) => /* html */ `<div class="states" data-id="${escapeHtml(belt.id)}">
          <fill-box fill="${BELT_SWATCH[composition]}" data-col="color" disabled></fill-box>
          <input data-col="name" class="beltName" value="${escapeHtml(belt.name)}" />
          <input data-col="innerAU" type="number" min="0.05" max="100" step="0.05" value="${belt.innerAU.toFixed(2)}" />
          <input data-col="outerAU" type="number" min="0.1" max="100" step="0.05" value="${belt.outerAU.toFixed(2)}" />
          <select data-col="composition">${BELT_COMPOSITIONS.map(
            c => `<option value="${c}"${c === composition ? " selected" : ""}>${c}</option>`
          ).join("")}</select>
          <select data-col="density">${BELT_DENSITIES.map(
            d => `<option value="${d}"${d === density ? " selected" : ""}>${d}</option>`
          ).join("")}</select>
          <input data-col="polity" class="beltPolity" value="${escapeHtml(polity?.name ?? "")}" placeholder="Unclaimed" />
          <select data-col="culture">${model?.society ? cultureOptionsHtml(model.society, cultureId) : ""}</select>
          ${
            topDown
              ? `<div data-col="population">${formatPeople(population)}</div>
          <input data-col="populationShare" type="number" min="0" max="100" step="0.1" value="${(populationShare * 100).toFixed(1)}" />`
              : `<input data-col="population" type="number" min="0" step="1" value="${Math.round(population)}" />
          <div data-col="populationShare">${(populationShare * 100).toFixed(1)}%</div>`
          }
          <div data-col="developments" data-tip="${escapeHtml(
            developmentNames || "Add or edit developments"
          )}" class="pointer">${developments || "+"}</div>
          <span data-col="locate" data-tip="Select belt" class="icon-dot-circled pointer"></span>
          ${lockCellHtml(belt.lock)}
          <span data-col="remove" data-tip="Remove belt" class="icon-trash-empty pointer"></span>
        </div>`
        )
        .join("")
    );
    ensureEl("sysBeltsCount").textContent = String(view.all.length);
    renderEditorPagination(ensureEl("sysBeltsFooter"), view, page => table.goto(page));
  };

  const table = initEditorTable<BeltRow>({
    dialogId: beltsDialogId,
    getData: () => sortDataByColumns(beltsDialogId, getRows(), beltColumns),
    onUpdate: renderRows
  });

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="sysBeltsTopBar" class="editorTopBar">
      <button id="sysBeltsAdd" data-tip="Add custom asteroid belt" class="icon-plus"></button>
    </div>
    <div id="sysBeltsBody" class="table">${renderEditorHeader({ dialogId: beltsDialogId, columns: beltColumns })}</div>
    <div id="sysBeltsFilters" class="editorFilters">
      <label for="sysBeltsSearch">Search: <input id="sysBeltsSearch" type="search" autocomplete="off" /></label>
    </div>
    <div id="sysBeltsFooter" class="totalLine">
      <div style="margin-left: 5px">Belts:&nbsp;<span id="sysBeltsCount">0</span></div>
    </div>
    <div id="sysBeltsBottom" class="editorToolbar">
      <button id="sysBeltsRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysBeltsRestore" data-tip="Restore removed procedural belts" class="icon-retweet"></button>
      <button id="sysBeltsExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>`;
  ensureEl("sysBeltsExport").addEventListener("click", () => {
    Csv.download(
      "System_Belts",
      ["Belt", "Inner(AU)", "Outer(AU)", "Composition", "Density", "Population"],
      getRows().map(r => [r.belt.name, r.belt.innerAU, r.belt.outerAU, r.composition, r.density, r.population])
    );
  });
  ensureEl<HTMLInputElement>("sysBeltsSearch").value = filterState.search;

  bindColumnSorting(beltsDialogId, table.reset);
  initColumnVisibility({
    dialogId: beltsDialogId,
    columns: beltColumns,
    onUpdate: () => {
      if (document.getElementById(beltsDialogId)) Dialog.update(beltsDialogId, { position: DIALOG_POSITION });
    }
  });

  const bodyEl = ensureEl("sysBeltsBody");
  bodyEl.addEventListener("input", event => {
    const target = event.target as HTMLInputElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    const col = target.dataset.col;
    if (!id || !col) return;
    if (col === "name") {
      withSuppressed(suppressRef, () => controller.updateSystemBelt(id, { name: target.value }));
      return;
    }
    if (col === "polity") {
      const beltName = controller.getState().system?.belts.find(belt => belt.id === id)?.name ?? "Belt";
      withSuppressed(suppressRef, () => setBeltOwner(controller, id, `${beltName} Syndicate`, { name: target.value }));
      return;
    }
    const val = target.valueAsNumber;
    if (!Number.isFinite(val)) return;
    if (col === "innerAU") {
      withSuppressed(suppressRef, () => controller.updateSystemBelt(id, { innerAU: Math.max(0.05, val) }));
    } else if (col === "outerAU") {
      withSuppressed(suppressRef, () => controller.updateSystemBelt(id, { outerAU: Math.max(0.1, val) }));
    }
  });
  bodyEl.addEventListener("change", event => {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    if (!id) return;
    if (target.dataset.col === "population") {
      const people = (target as HTMLInputElement).valueAsNumber;
      if (Number.isFinite(people)) controller.setSystemPopulations({ belts: { [id]: Math.max(0, people) } });
    } else if (target.dataset.col === "populationShare") {
      const share = (target as HTMLInputElement).valueAsNumber;
      if (Number.isFinite(share)) {
        controller.setSystemPopulationShare({ kind: "belt", id, share: Math.min(1, Math.max(0, share / 100)) });
      }
    } else if (target.dataset.col === "composition") {
      controller.updateSystemBelt(id, { composition: target.value as BeltComposition });
    } else if (target.dataset.col === "density") {
      controller.updateSystemBelt(id, { density: target.value as BeltDensity });
    } else if (target.dataset.col === "culture") {
      const beltName = controller.getState().system?.belts.find(belt => belt.id === id)?.name ?? "Belt";
      setBeltOwner(controller, id, `${beltName} Syndicate`, { cultureId: target.value });
    }
  });
  bodyEl.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    if (!id) return;
    if (target.dataset.col === "developments") {
      openSystemDevelopmentsEditor(controller, {
        anchorType: "belt",
        hostId: id,
        burgId: controller.getState().activeSystemBurgId ?? undefined
      });
    } else if (target.classList.contains("icon-dot-circled")) {
      controller.focusNode(id);
    } else if (target.dataset.col === "lock") {
      const belt = controller.getState().system?.belts.find(b => b.id === id);
      if (belt) controller.updateSystemBelt(id, { lock: !belt.lock });
    } else if (target.classList.contains("icon-trash-empty")) {
      controller.removeSystemBelt(id);
    }
  });

  ensureEl("sysBeltsSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(beltsDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysBeltsRefresh").addEventListener("click", () => table.refresh());
  ensureEl("sysBeltsAdd").addEventListener("click", () => {
    const model = controller.getState().system;
    if (!model) return;
    const maxOrbit = model.bodies
      .filter(b => b.kind === "planet")
      .reduce((max, b) => Math.max(max, b.orbit.semiMajorAxisAU), 1.5);
    const innerAU = +(maxOrbit + 0.6).toFixed(2);
    const outerAU = +(innerAU + 0.8).toFixed(2);
    controller.addSystemBelt({
      name: `Belt ${model.belts.length + 1}`,
      innerAU,
      outerAU,
      composition: "silicate",
      density: "moderate",
      lock: true
    });
  });
  ensureEl("sysBeltsRestore").addEventListener("click", () => controller.restoreSystemBelts());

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
      container.innerHTML = "";
    }
  };
}

// ============================================================================
// System Structures Editor
// ============================================================================

const structuresDialogId = "systemStructuresEditor" as const;

interface StructureRow {
  structure: SystemStructure;
  anchorLabel: string;
  orbitAU: number;
  population: number;
  populationShare: number;
  areaKm2: number;
  polity?: SystemPolityRecord;
  cultureId?: string;
  developments: number;
  developmentNames: string;
}

const structureColumns: EditorColumn<StructureRow>[] = [
  { key: "color", width: "1.2em", permanent: true, sortBy: r => STRUCTURE_SWATCH[r.structure.kind], sortType: "alpha" },
  {
    key: "name",
    label: "Structure",
    width: "9.5em",
    permanent: true,
    sortBy: r => r.structure.name,
    sortType: "alpha"
  },
  {
    key: "kind",
    label: "Kind",
    width: "5.5em",
    sortBy: r => r.structure.kind,
    sortType: "alpha"
  },
  {
    key: "anchor",
    label: "Anchor / Orbit",
    width: "12em",
    defaultSort: "asc",
    sortBy: r => r.orbitAU
  },
  { key: "detail", label: "Specs", width: "10em", sortBy: r => r.structure.kind, sortType: "alpha" },
  {
    key: "status",
    label: "Status",
    width: "6.5em",
    sortBy: r => r.structure.status,
    sortType: "alpha"
  },
  { key: "polity", label: "State", width: "10em", sortBy: r => r.polity?.name ?? "", sortType: "alpha" },
  { key: "culture", label: "Culture", width: "8em", sortBy: r => r.cultureId ?? "", sortType: "alpha" },
  { key: "population", label: "Population", width: "7em", sortBy: r => r.population },
  { key: "populationShare", label: "% Pop", width: "5em", sortBy: r => r.populationShare },
  { key: "area", label: "Area", width: "7em", sortBy: r => r.areaKm2 },
  { key: "developments", label: "Developments", width: "7em", sortBy: r => r.developments },
  { key: "locate", width: "1.1em", sortBy: r => r.orbitAU },
  { key: "lock", width: "1.4em", permanent: true, sortBy: r => (r.structure.lock ? 1 : 0) },
  { key: "remove", width: "1.4em", permanent: true, sortBy: r => r.structure.id, sortType: "alpha" }
];

function renderStructureDetailCell(structure: SystemStructure): string {
  switch (structure.kind) {
    case "station":
      return `<select data-col="role">${STATION_ROLES.map(
        r => `<option value="${r}"${r === structure.role ? " selected" : ""}>${r.replace("_", " ")}</option>`
      ).join("")}</select>`;
    case "orbital":
    case "ringworld":
      return `<div data-col="detail" style="display:flex;align-items:center;gap:0.25em">
        <input data-col="widthKm" type="number" min="10" step="100" value="${Math.round(structure.widthKm)}" title="Width (km)" style="width: 5.2em" />
        <input data-col="hi" type="number" min="1" max="6" step="1" value="${structure.HI}" title="HI" style="width: 2.8em" />
      </div>`;
    case "dyson":
      return `<div data-col="detail" style="display:flex;align-items:center;gap:0.25em">
        <select data-col="variant" style="width: 5.6em">${DYSON_VARIANTS.map(
          v => `<option value="${v}"${v === structure.variant ? " selected" : ""}>${v}</option>`
        ).join("")}</select>
        <input data-col="completionPct" type="number" min="0" max="100" step="5" value="${structure.completionPct}" title="Completion %" style="width: 3.4em" />
      </div>`;
  }
}

/** Open the FMG table-based Artificial Structures Editor (Stations, Orbitals, Ringworlds, Dyson). */
export function openSystemStructuresEditor(controller: AstralShellController): void {
  if (!controller.getState().system) return;
  Dialog.close(structuresDialogId);
  Dialog.destroy(structuresDialogId);
  const html = /* html */ `<div id="${structuresDialogId}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(structuresDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemStructuresEditorPanel(controller, mountEl);
  Dialog.open(structuresDialogId, {
    title: "System Structures Editor",
    width: 1000,
    resizable: false,
    position: DIALOG_POSITION,
    onClose: () => panel.destroy()
  });
}

/** Embed the System Structures Editor table in `container`; refresh or tear it down via the returned handle. */
export function mountSystemStructuresEditorPanel(
  controller: AstralShellController,
  container: HTMLElement
): EditorPanelMount {
  if (!controller.getState().system) return { refresh() {}, destroy() {} };
  const filterState = dialogState.get(structuresDialogId, "filters", () => ({ search: "", kind: "all" }));
  if (Dialog.isOpen(structuresDialogId)) Dialog.close(structuresDialogId);

  const suppressRef = { active: false };
  const getRows = (): StructureRow[] => {
    const model = controller.getState().system;
    if (!model) return [];
    const names = nodeNameMap(model);
    const query = filterState.search.trim().toLowerCase();
    return model.structures
      .map(structure => {
        const society = model.society?.structures?.[structure.id];
        const developments = developmentsForAnchor(model, { type: "structure", structureId: structure.id });
        return {
          structure,
          anchorLabel: structureAnchorLabel(model, structure, names),
          orbitAU: resolveNodeOrbitAU(model, structure.id) ?? 0,
          population: society?.population ?? 0,
          populationShare: society?.populationShare ?? 0,
          areaKm2: society?.areaKm2 ?? 0,
          polity: society?.polities[0],
          cultureId: society?.polities[0]?.cultureId,
          developments: developments.length,
          developmentNames: developments.map(development => development.name ?? development.defId).join(", ")
        };
      })
      .filter(row => {
        if (filterState.kind !== "all" && row.structure.kind !== filterState.kind) return false;
        if (!query) return true;
        return `${row.structure.name} ${row.structure.kind} ${row.anchorLabel} ${row.structure.status} ${row.developmentNames}`
          .toLowerCase()
          .includes(query);
      });
  };

  const renderRows = (view: TableView<StructureRow>) => {
    const body = ensureEl("sysStructsBody");
    const model = controller.getState().system;
    const topDown = isTopDownPopulation(model?.coreWorlds, model?.society?.requestedRegime);
    clearTableRows(body);
    if (!model) return;
    body.insertAdjacentHTML(
      "beforeend",
      view.rows
        .map(
          ({
            structure,
            population,
            populationShare,
            areaKm2,
            polity,
            cultureId,
            developments,
            developmentNames
          }) => /* html */ `<div class="states" data-id="${escapeHtml(structure.id)}">
          <fill-box fill="${STRUCTURE_SWATCH[structure.kind]}" data-col="color" disabled></fill-box>
          <input data-col="name" class="structName" value="${escapeHtml(structure.name)}" />
          <div data-col="kind">${STRUCTURE_KIND_LABELS[structure.kind]}</div>
          ${renderStructureAnchorCell(model, structure)}
          ${renderStructureDetailCell(structure)}
          <select data-col="status">${STRUCTURE_STATUSES.map(
            s => `<option value="${s}"${s === structure.status ? " selected" : ""}>${s}</option>`
          ).join("")}</select>
          <input data-col="polity" class="structPolity" value="${escapeHtml(polity?.name ?? "")}" placeholder="Unclaimed" />
          <select data-col="culture">${model?.society ? cultureOptionsHtml(model.society, cultureId) : ""}</select>
          ${
            topDown
              ? `<div data-col="population">${formatPeople(population)}</div>
          <input data-col="populationShare" type="number" min="0" max="100" step="0.1" value="${(populationShare * 100).toFixed(1)}" />`
              : `<input data-col="population" type="number" min="0" step="1" value="${Math.round(population)}" />
          <div data-col="populationShare">${(populationShare * 100).toFixed(1)}%</div>`
          }
          <div data-col="area">${formatArea(areaKm2)}</div>
          <div data-col="developments" data-tip="${escapeHtml(
            developmentNames || "Add or edit developments"
          )}" class="pointer">${developments || "+"}</div>
          <span data-col="locate" data-tip="Focus structure" class="icon-dot-circled pointer"></span>
          ${lockCellHtml(structure.lock)}
          <span data-col="remove" data-tip="Remove structure" class="icon-trash-empty pointer"></span>
        </div>`
        )
        .join("")
    );
    ensureEl("sysStructsCount").textContent = String(view.all.length);
    renderEditorPagination(ensureEl("sysStructsFooter"), view, page => table.goto(page));
  };

  const table = initEditorTable<StructureRow>({
    dialogId: structuresDialogId,
    getData: () => sortDataByColumns(structuresDialogId, getRows(), structureColumns),
    onUpdate: renderRows
  });

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="sysStructsTopBar" class="editorTopBar">
      <select id="sysStructsAddKind" aria-label="Structure kind to add">
        ${STRUCTURE_KINDS.map(k => `<option value="${k}">${STRUCTURE_KIND_LABELS[k]}</option>`).join("")}
      </select>
      <button id="sysStructsAdd" data-tip="Add selected structure kind" class="icon-plus"></button>
    </div>
    <div id="sysStructsBody" class="table">${renderEditorHeader({ dialogId: structuresDialogId, columns: structureColumns })}</div>
    <div id="sysStructsFilters" class="editorFilters">
      <label for="sysStructsSearch">Search: <input id="sysStructsSearch" type="search" autocomplete="off" /></label>
      <label for="sysStructsKind">Kind: <select id="sysStructsKind">
        <option value="all">All</option>
        ${STRUCTURE_KINDS.map(
          k => `<option value="${k}"${filterState.kind === k ? " selected" : ""}>${STRUCTURE_KIND_LABELS[k]}</option>`
        ).join("")}
      </select></label>
    </div>
    <div id="sysStructsFooter" class="totalLine">
      <div style="margin-left: 5px">Structures:&nbsp;<span id="sysStructsCount">0</span></div>
    </div>
    <div id="sysStructsBottom" class="editorToolbar">
      <button id="sysStructsRefresh" data-tip="Refresh" class="icon-cw"></button>
      <button id="sysStructsExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>`;
  ensureEl("sysStructsExport").addEventListener("click", () => {
    Csv.download(
      "System_Structures",
      ["Structure", "Kind", "Orbit(AU)", "Status", "State", "Population", "Area"],
      getRows().map(r => [
        r.structure.name,
        r.structure.kind,
        r.orbitAU,
        r.structure.status,
        r.polity?.name ?? "",
        r.population,
        r.areaKm2
      ])
    );
  });
  ensureEl<HTMLInputElement>("sysStructsSearch").value = filterState.search;

  bindColumnSorting(structuresDialogId, table.reset);
  initColumnVisibility({
    dialogId: structuresDialogId,
    columns: structureColumns,
    onUpdate: () => {
      if (document.getElementById(structuresDialogId)) Dialog.update(structuresDialogId, { position: DIALOG_POSITION });
    }
  });

  const bodyEl = ensureEl("sysStructsBody");
  bodyEl.addEventListener("input", event => {
    const target = event.target as HTMLInputElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    const col = target.dataset.col;
    if (!id || !col) return;
    if (col === "name") {
      withSuppressed(suppressRef, () => controller.updateSystemStructure(id, { name: target.value }));
      return;
    }
    if (col === "polity") {
      const structName =
        controller.getState().system?.structures.find(structure => structure.id === id)?.name ?? "Structure";
      withSuppressed(suppressRef, () =>
        setStructureOwner(controller, id, `${structName} Charter`, { name: target.value })
      );
      return;
    }
    const val = target.valueAsNumber;
    if (!Number.isFinite(val)) return;
    withSuppressed(suppressRef, () =>
      controller.updateSystemStructure(id, current => applyStructureInputPatch(current, col, val))
    );
  });

  bodyEl.addEventListener("change", event => {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    const col = target.dataset.col;
    if (!id || !col) return;
    if (col === "population") {
      const people = (target as HTMLInputElement).valueAsNumber;
      if (Number.isFinite(people)) controller.setSystemPopulations({ structures: { [id]: Math.max(0, people) } });
      return;
    }
    if (col === "populationShare") {
      const share = (target as HTMLInputElement).valueAsNumber;
      if (Number.isFinite(share)) {
        controller.setSystemPopulationShare({ kind: "structure", id, share: Math.min(1, Math.max(0, share / 100)) });
      }
      return;
    }
    if (col === "culture") {
      const structName =
        controller.getState().system?.structures.find(structure => structure.id === id)?.name ?? "Structure";
      setStructureOwner(controller, id, `${structName} Charter`, { cultureId: target.value });
      return;
    }
    controller.updateSystemStructure(id, current => applyStructureChangePatch(current, col, target));
  });

  bodyEl.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    if (!id) return;
    if (target.dataset.col === "developments") {
      openSystemDevelopmentsEditor(controller, {
        anchorType: "structure",
        hostId: id,
        burgId: controller.getState().activeSystemBurgId ?? undefined
      });
    } else if (target.classList.contains("icon-dot-circled")) {
      controller.focusNode(id);
    } else if (target.dataset.col === "lock") {
      const entry = controller.getState().system?.structures.find(s => s.id === id);
      if (entry) controller.updateSystemStructure(id, { lock: !entry.lock });
    } else if (target.classList.contains("icon-trash-empty")) {
      controller.removeSystemStructure(id);
    }
  });

  ensureEl("sysStructsSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(structuresDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysStructsKind").addEventListener("change", event => {
    filterState.kind = (event.target as HTMLSelectElement).value;
    dialogState.set(structuresDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysStructsRefresh").addEventListener("click", () => table.refresh());
  ensureEl("sysStructsAdd").addEventListener("click", () => {
    const model = controller.getState().system;
    if (!model) return;
    const kind = ensureEl<HTMLSelectElement>("sysStructsAddKind").value as StructureKind;
    controller.addSystemStructure({ kind, anchor: defaultStructureAnchor(model, kind), lock: true });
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
      container.innerHTML = "";
    }
  };
}
