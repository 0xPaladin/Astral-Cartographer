// Sector Megastructures Editor: aggregates all stations, Orbitals, Ringworlds, and Dyson structures
// across every star system in the sector into one editable, filterable, sortable table.

import "@/ui/elements/fill-box";
import { listSystemNodes, resolveNodeOrbitAU } from "@/bridge/system/system-nodes";
import { Controllers } from "@/controllers";
import { STRUCTURE_KINDS, type StructureKind, type SystemStructure } from "@/model/system/system-structures";
import { Csv } from "@/services/io/csv";
import { type AstralShellController, astralShell, type SectorStructureEntry } from "@/shell/shell-state";
import {
  applyStructureChangePatch,
  applyStructureInputPatch,
  DYSON_VARIANTS,
  renderStructureAnchorCell,
  STATION_GRAVITIES,
  STATION_ROLES,
  STATION_TIERS,
  STRUCTURE_ATMOSPHERES,
  STRUCTURE_KIND_LABELS,
  STRUCTURE_STATUSES,
  STRUCTURE_SWATCH,
  structureAnchorLabel,
  structureSpecsSummary
} from "@/shell/tabs/structure-editor-helpers";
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
import { zoomTo } from "@/ui/map/zoom";
import { t } from "@/utils/i18n";
import { ensureEl } from "@/utils/node-utils";
import { rn, si } from "@/utils/number-utils";
import { escapeHtml } from "@/utils/string-utils";

const dialogId = "astralMegastructures" as const;
const position = { my: "right top", at: "right-10 top+10", of: window, collision: "fit" } as const;

const CSV_COLUMNS = [
  "Id",
  "Structure",
  "Kind",
  "Status",
  "System",
  "Star Class",
  "Empire",
  "Sector",
  "Anchor",
  "Orbit (AU)",
  "Specs",
  "Atmosphere",
  "Hydrographics %",
  "HI",
  "Population",
  "Pop Share %",
  "Area (km2)",
  "Settled %",
  "Claims",
  "Cultures",
  "Notes",
  "Locked"
];

interface MegastructureRow {
  entry: SectorStructureEntry;
  anchorLabel: string;
  orbitAU: number;
  specsSummary: string;
  atmosphere: string;
  hydrographics: number | null;
  hi: number | null;
  population: number;
  populationShare: number;
  areaKm2: number;
  settledFraction: number;
  politiesLabel: string;
  culturesLabel: string;
}

type FilterState = {
  search: string;
  kind: string;
  status: string;
  burgId: number;
  stateId: number;
};

const formatPeople = (people: number): string => (people > 0 ? si(people) : "—");
const formatArea = (areaKm2: number): string => (areaKm2 > 0 ? `${si(areaKm2)} km²` : "—");

function ensureDialogsHost(): HTMLElement {
  let host = document.getElementById("dialogs");
  if (!host) {
    host = document.createElement("div");
    host.id = "dialogs";
    document.body.append(host);
  }
  return host;
}

function lockCellHtml(locked?: boolean): string {
  const tip = locked ? "Locked: kept in sector saves. Click to unlock" : "Unlocked: click to lock";
  return `<span data-col="lock" data-tip="${tip}" class="${locked ? "icon-lock" : "icon-lock-open inactive"} pointer"></span>`;
}

const columns: EditorColumn<MegastructureRow>[] = [
  { key: "color", width: "1.2em", permanent: true },
  { key: "locate", width: "1.1em", permanent: true },
  {
    key: "name",
    label: t("Structure"),
    width: "8.5em",
    permanent: true,
    sortBy: r => r.entry.structure.name,
    sortType: "alpha"
  },
  {
    key: "system",
    label: t("System"),
    width: "7.5em",
    sortBy: r => r.entry.systemName,
    sortType: "alpha"
  },
  {
    key: "state",
    label: t("Empire"),
    width: "6.5em",
    mobileHidden: true,
    sortBy: r => r.entry.stateName,
    sortType: "alpha"
  },
  {
    key: "province",
    label: t("Sector"),
    width: "6.5em",
    hidden: true,
    mobileHidden: true,
    sortBy: r => r.entry.provinceName,
    sortType: "alpha"
  },
  {
    key: "kind",
    label: t("Kind"),
    width: "5em",
    sortBy: r => r.entry.structure.kind,
    sortType: "alpha"
  },
  {
    key: "status",
    label: t("Status"),
    width: "6em",
    sortBy: r => r.entry.structure.status,
    sortType: "alpha"
  },
  {
    key: "anchor",
    label: t("Anchor / Orbit"),
    width: "11em",
    defaultSort: "asc",
    sortBy: r => r.orbitAU
  },
  {
    key: "specs",
    label: t("Specs"),
    width: "13em",
    sortBy: r => r.specsSummary,
    sortType: "alpha"
  },
  {
    key: "environment",
    label: t("Environment"),
    width: "10.5em",
    mobileHidden: true,
    sortBy: r => r.hi ?? 99
  },
  {
    key: "population",
    label: t("Population"),
    width: "5.5em",
    sortBy: r => r.population
  },
  {
    key: "populationShare",
    label: "% Pop",
    width: "4.2em",
    sortBy: r => r.populationShare
  },
  {
    key: "area",
    label: t("Area"),
    width: "5.5em",
    mobileHidden: true,
    sortBy: r => r.areaKm2
  },
  {
    key: "settledFraction",
    label: "Settled %",
    width: "4.5em",
    hidden: true,
    mobileHidden: true,
    sortBy: r => r.settledFraction
  },
  {
    key: "polities",
    label: t("Claims"),
    width: "8em",
    mobileHidden: true,
    sortBy: r => r.politiesLabel,
    sortType: "alpha"
  },
  {
    key: "cultures",
    label: t("Cultures"),
    width: "7em",
    hidden: true,
    mobileHidden: true,
    sortBy: r => r.culturesLabel,
    sortType: "alpha"
  },
  {
    key: "notes",
    label: t("Notes"),
    width: "8em",
    mobileHidden: true,
    sortBy: r => r.entry.structure.notes ?? "",
    sortType: "alpha"
  },
  { key: "editSystem", width: "1.2em" },
  { key: "lock", width: "1.4em", permanent: true },
  { key: "remove", width: "1.4em", permanent: true }
];

let activeController: AstralShellController = astralShell;
let filterState: FilterState = { search: "", kind: "all", status: "all", burgId: -1, stateId: -1 };
let unsubscribeShell: (() => void) | null = null;
const suppressRef = { active: false };
let searchTimer: ReturnType<typeof setTimeout> | undefined;

function buildRow(entry: SectorStructureEntry): MegastructureRow {
  const { model, structure, society } = entry;
  const names = new Map(listSystemNodes(model).map(node => [node.id, node.name]));
  const cultureNames = new Map((model.society?.cultures ?? []).map(c => [c.id, c.name]));
  const politiesLabel = society?.polities.length
    ? society.polities.map(p => `${p.name} (${Math.round(p.share * 100)}%)`).join(", ")
    : "";
  const culturesLabel = society?.cultures.length
    ? society.cultures
        .map(c => `${cultureNames.get(c.cultureId) ?? c.cultureId} (${Math.round(c.share * 100)}%)`)
        .join(", ")
    : "";
  const habitable = structure.kind === "orbital" || structure.kind === "ringworld";
  return {
    entry,
    anchorLabel: structureAnchorLabel(model, structure, names),
    orbitAU: resolveNodeOrbitAU(model, structure.id) ?? 0,
    specsSummary: structureSpecsSummary(structure),
    atmosphere: habitable ? structure.atmosphere : "",
    hydrographics: habitable ? structure.hydrographics : null,
    hi: habitable ? structure.HI : null,
    population: society?.population ?? 0,
    populationShare: society?.populationShare ?? 0,
    areaKm2: society?.areaKm2 ?? 0,
    settledFraction: society?.settledFraction ?? 0,
    politiesLabel,
    culturesLabel
  };
}

function getAllRows(): MegastructureRow[] {
  return activeController.listSectorStructures().map(buildRow);
}

function getFilteredRows(): MegastructureRow[] {
  const query = filterState.search.trim().toLowerCase();
  return getAllRows().filter(row => {
    const { entry } = row;
    const { structure } = entry;
    if (filterState.kind !== "all" && structure.kind !== filterState.kind) return false;
    if (filterState.status !== "all" && structure.status !== filterState.status) return false;
    if (filterState.burgId !== -1 && entry.burgId !== filterState.burgId) return false;
    if (filterState.stateId !== -1 && entry.stateId !== filterState.stateId) return false;
    if (!query) return true;
    const haystack = [
      structure.name,
      structure.kind,
      structure.status,
      entry.systemName,
      entry.starClass,
      entry.stateName,
      entry.provinceName,
      row.anchorLabel,
      row.specsSummary,
      row.atmosphere,
      row.politiesLabel,
      row.culturesLabel,
      structure.notes ?? ""
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });
}

function renderSpecsCell(structure: SystemStructure): string {
  switch (structure.kind) {
    case "station":
      return `<div data-col="specs" style="display:flex;align-items:center;gap:0.25em">
        <select data-col="role" title="Role" style="min-width:4.5em">${STATION_ROLES.map(
          r => `<option value="${r}"${r === structure.role ? " selected" : ""}>${r.replace("_", " ")}</option>`
        ).join("")}</select>
        <select data-col="tier" title="Tier" style="min-width:4em">${STATION_TIERS.map(
          tier => `<option value="${tier}"${tier === structure.tier ? " selected" : ""}>${tier}</option>`
        ).join("")}</select>
        <select data-col="gravity" title="Gravity" style="min-width:4em">${STATION_GRAVITIES.map(
          g => `<option value="${g}"${g === structure.gravity ? " selected" : ""}>${g.replace("_", "-")}</option>`
        ).join("")}</select>
      </div>`;
    case "orbital":
      return `<div data-col="specs" style="display:flex;align-items:center;gap:0.25em">
        <input data-col="diameterKm" type="number" min="100" step="10000" value="${Math.round(structure.diameterKm)}" title="Diameter (km)" style="width: 5.2em" />
        <input data-col="widthKm" type="number" min="10" step="100" value="${Math.round(structure.widthKm)}" title="Width (km)" style="width: 4em" />
        <input data-col="gravityG" type="number" min="0.05" max="5" step="0.05" value="${structure.gravityG}" title="Gravity (g)" style="width: 3em" />
      </div>`;
    case "ringworld":
      return `<div data-col="specs" style="display:flex;align-items:center;gap:0.25em">
        <input data-col="widthKm" type="number" min="100" step="10000" value="${Math.round(structure.widthKm)}" title="Width (km)" style="width: 5.4em" />
        <input data-col="rimWallKm" type="number" min="10" step="100" value="${Math.round(structure.rimWallKm)}" title="Rim wall (km)" style="width: 4em" />
        <label title="Shadow squares" style="display:inline-flex;align-items:center;gap:0.15em;cursor:pointer;flex:0 0 auto">
          <input class="native" data-col="shadowSquares" type="checkbox"${structure.shadowSquares ? " checked" : ""} />
          <span>SS</span>
        </label>
      </div>`;
    case "dyson":
      return `<div data-col="specs" style="display:flex;align-items:center;gap:0.25em">
        <select data-col="variant" title="Variant" style="width: 5.6em">${DYSON_VARIANTS.map(
          v => `<option value="${v}"${v === structure.variant ? " selected" : ""}>${v}</option>`
        ).join("")}</select>
        <input data-col="completionPct" type="number" min="0" max="100" step="5" value="${structure.completionPct}" title="Completion %" style="width: 3.4em" />
      </div>`;
  }
}

function renderEnvironmentCell(structure: SystemStructure): string {
  if (structure.kind !== "orbital" && structure.kind !== "ringworld") {
    return `<div data-col="environment" class="astral-caption">—</div>`;
  }
  return `<div data-col="environment" style="display:flex;align-items:center;gap:0.25em">
    <select data-col="atmosphere" title="Atmosphere" style="min-width:4.8em">${STRUCTURE_ATMOSPHERES.map(
      atm => `<option value="${atm}"${atm === structure.atmosphere ? " selected" : ""}>${atm}</option>`
    ).join("")}</select>
    <input data-col="hydrographics" type="number" min="0" max="100" step="5" value="${Math.round(structure.hydrographics)}" title="Hydrographics %" style="width: 3.1em" />
    <input data-col="hi" type="number" min="1" max="6" step="1" value="${structure.HI}" title="Habitability Index (1–6)" style="width: 2.5em" />
  </div>`;
}

const megastructuresTable = initEditorTable<MegastructureRow>({
  dialogId,
  getData: () => sortDataByColumns(dialogId, getFilteredRows(), columns),
  onUpdate: renderRows
});

function open(controller: AstralShellController = astralShell): void {
  if (options.app.mode) return;
  if (!controller.getState().hasSector) return;
  activeController = controller;
  filterState = dialogState.get(dialogId, "filters", () => ({
    search: "",
    kind: "all",
    status: "all",
    burgId: -1,
    stateId: -1
  }));
  Dialog.closeAll(`#${dialogId}, .stable`);

  renderDialog();
  updateFilterOptions();
  updateAddSystemOptions();
  megastructuresTable.reset();

  unsubscribeShell?.();
  unsubscribeShell = activeController.subscribe(() => {
    if (suppressRef.active || !document.getElementById(dialogId)) return;
    updateFilterOptions();
    megastructuresTable.refresh();
  });

  Dialog.open(dialogId, {
    title: t("Megastructures"),
    width: "fit-content",
    resizable: true,
    onClose: closeDialog,
    position
  });
}

function renderDialog(): void {
  Dialog.destroy(dialogId);

  const html = /* html */ `<div id="${dialogId}" class="dialog stable editorDialog">
    <div id="sectorMegastructBody" class="table">${renderEditorHeader({ dialogId, columns })}</div>
    <div id="sectorMegastructFilters" class="editorFilters" data-tip="${t("Apply a filter")}">
      <label for="sectorMegastructSearch">${t("Search")}: <input id="sectorMegastructSearch" type="search" autocomplete="off" /></label>
      <label for="sectorMegastructKind">${t("Kind")}: <select id="sectorMegastructKind">
        <option value="all">${t("All")}</option>
        ${STRUCTURE_KINDS.map(k => `<option value="${k}">${STRUCTURE_KIND_LABELS[k]}</option>`).join("")}
      </select></label>
      <label for="sectorMegastructStatus">${t("Status")}: <select id="sectorMegastructStatus">
        <option value="all">${t("All")}</option>
        ${STRUCTURE_STATUSES.map(s => `<option value="${s}">${s}</option>`).join("")}
      </select></label>
      <label for="sectorMegastructSystem">${t("System")}: <select id="sectorMegastructSystem"></select></label>
      <label for="sectorMegastructState">${t("Empire")}: <select id="sectorMegastructState"></select></label>
    </div>
    <div id="sectorMegastructFooter" class="totalLine">
      <div style="margin-left: 5px">${t("Megastructures")}:&nbsp;<span id="sectorMegastructCount">0</span></div>
      <div style="margin-left: 12px">${t("Systems")}:&nbsp;<span id="sectorMegastructSystemsCount">0</span></div>
      <div style="margin-left: 12px" data-col="population">${t("Population")}:&nbsp;<span id="sectorMegastructPop">—</span></div>
      <div style="margin-left: 12px" data-col="area">${t("Area")}:&nbsp;<span id="sectorMegastructArea">—</span></div>
    </div>
    <div id="sectorMegastructBottom" class="editorToolbar" style="display:flex;align-items:center;gap:0.35em">
      <button id="sectorMegastructRefresh" data-tip="${t("Refresh")}" class="icon-cw"></button>
      <button id="sectorMegastructExport" data-tip="${t("Save data as a CSV file")}" class="icon-download"></button>
      <select id="sectorMegastructAddSystem" aria-label="Target star system"></select>
      <select id="sectorMegastructAddKind" aria-label="Megastructure kind to add">
        ${STRUCTURE_KINDS.map(k => `<option value="${k}">${STRUCTURE_KIND_LABELS[k]}</option>`).join("")}
      </select>
      <button id="sectorMegastructAdd" data-tip="${t("Add megastructure to selected system")}" class="icon-plus"></button>
    </div>
  </div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);

  ensureEl<HTMLInputElement>("sectorMegastructSearch").value = filterState.search;
  ensureEl<HTMLSelectElement>("sectorMegastructKind").value = filterState.kind;
  ensureEl<HTMLSelectElement>("sectorMegastructStatus").value = filterState.status;

  bindColumnSorting(dialogId, megastructuresTable.reset);
  initColumnVisibility({
    dialogId,
    columns,
    onUpdate: () => Dialog.update(dialogId, { position })
  });

  const bodyEl = ensureEl("sectorMegastructBody");
  bodyEl.addEventListener("input", onRowInput);
  bodyEl.addEventListener("change", onRowChange);
  bodyEl.addEventListener("click", onRowClick);
  bodyEl.addEventListener("mouseover", onRowHover);
  bodyEl.addEventListener("mouseout", onRowHoverOut);

  ensureEl("sectorMegastructSearch").addEventListener("input", onSearchInput);
  ensureEl("sectorMegastructKind").addEventListener("change", onFilterChange);
  ensureEl("sectorMegastructStatus").addEventListener("change", onFilterChange);
  ensureEl("sectorMegastructSystem").addEventListener("change", onFilterChange);
  ensureEl("sectorMegastructState").addEventListener("change", onFilterChange);
  ensureEl("sectorMegastructRefresh").addEventListener("click", refresh);
  ensureEl("sectorMegastructExport").addEventListener("click", downloadCsv);
  ensureEl("sectorMegastructAdd").addEventListener("click", addMegastructure);
}

function closeDialog(): void {
  clearTimeout(searchTimer);
  searchTimer = undefined;
  unsubscribeShell?.();
  unsubscribeShell = null;
  activeController = astralShell;
  clearLabelHighlight();
  Dialog.destroy(dialogId);
}

function refresh(): void {
  updateFilterOptions();
  updateAddSystemOptions();
  megastructuresTable.refresh();
}

function updateFilterOptions(): void {
  const entries = activeController.listSectorStructures();
  const sysSelect = ensureEl<HTMLSelectElement>("sectorMegastructSystem");
  const systemsMap = new Map<number, string>();
  for (const entry of entries) systemsMap.set(entry.burgId, entry.systemName);
  if (filterState.burgId !== -1 && !systemsMap.has(filterState.burgId)) filterState.burgId = -1;

  sysSelect.options.length = 0;
  sysSelect.options.add(new Option(t("All"), "-1", false, filterState.burgId === -1));
  Array.from(systemsMap.entries())
    .sort((a, b) => a[1].localeCompare(b[1]))
    .forEach(
      ([id, name]) => void sysSelect.options.add(new Option(name, String(id), false, id === filterState.burgId))
    );

  const stateSelect = ensureEl<HTMLSelectElement>("sectorMegastructState");
  const validStates = new Set(
    (typeof pack !== "undefined" ? pack.states : []).filter(s => s && !s.removed).map(s => s.i)
  );
  if (filterState.stateId !== -1 && !validStates.has(filterState.stateId)) filterState.stateId = -1;
  stateSelect.options.length = 0;
  stateSelect.options.add(new Option(t("All"), "-1", false, filterState.stateId === -1));
  if (typeof pack !== "undefined" && pack.states?.[0]) {
    stateSelect.options.add(new Option(pack.states[0].name, "0", false, filterState.stateId === 0));
    pack.states
      .filter(s => Boolean(s?.i && !s.removed))
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach(s => void stateSelect.options.add(new Option(s.name, String(s.i), false, s.i === filterState.stateId)));
  }
}

function updateAddSystemOptions(): void {
  const select = ensureEl<HTMLSelectElement>("sectorMegastructAddSystem");
  const prev = Number(select.value);
  const selectedBurg =
    activeController.getState().selectedSystemBurgId ?? activeController.getState().activeSystemBurgId;
  select.options.length = 0;
  const burgs =
    typeof pack !== "undefined" && pack.burgs?.length
      ? pack.burgs.filter(b => Boolean(b?.i && !b.removed)).sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""))
      : [];
  const preferred = burgs.some(b => b.i === prev)
    ? prev
    : selectedBurg && burgs.some(b => b.i === selectedBurg)
      ? selectedBurg
      : burgs[0]?.i;
  for (const b of burgs) {
    select.options.add(new Option(b.name || `System #${b.i}`, String(b.i), false, b.i === preferred));
  }
  ensureEl<HTMLButtonElement>("sectorMegastructAdd").disabled = burgs.length === 0;
}

function onSearchInput(): void {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(onFilterChange, 120);
}

function onFilterChange(): void {
  clearTimeout(searchTimer);
  searchTimer = undefined;
  filterState.search = ensureEl<HTMLInputElement>("sectorMegastructSearch").value;
  filterState.kind = ensureEl<HTMLSelectElement>("sectorMegastructKind").value;
  filterState.status = ensureEl<HTMLSelectElement>("sectorMegastructStatus").value;
  filterState.burgId = Number(ensureEl<HTMLSelectElement>("sectorMegastructSystem").value);
  filterState.stateId = Number(ensureEl<HTMLSelectElement>("sectorMegastructState").value);
  dialogState.set(dialogId, "filters", filterState);
  megastructuresTable.reset();
}

function renderRows(view: TableView<MegastructureRow>): void {
  const body = ensureEl("sectorMegastructBody");
  for (const el of Array.from(body.querySelectorAll(":scope > .states, :scope > .empty"))) el.remove();

  if (!view.rows.length) {
    body.insertAdjacentHTML(
      "beforeend",
      `<div class="empty astral-caption" style="padding: 0.6em">${escapeHtml(
        t("No megastructures found in this sector. Add one below or create one in a system's Structures editor.")
      )}</div>`
    );
  } else {
    body.insertAdjacentHTML(
      "beforeend",
      view.rows
        .map(row => {
          const { entry, population, populationShare, areaKm2, settledFraction, politiesLabel, culturesLabel } = row;
          const { burgId, systemName, starClass, stateName, provinceName, model, structure } = entry;
          return /* html */ `<div class="states" data-id="${escapeHtml(structure.id)}" data-burg="${burgId}">
            <fill-box fill="${STRUCTURE_SWATCH[structure.kind]}" data-col="color" disabled></fill-box>
            <span data-col="locate" data-tip="${t("Click to zoom to system")}" class="icon-dot-circled pointer"></span>
            <input data-col="name" value="${escapeHtml(structure.name)}" />
            <div data-col="system" title="${escapeHtml(`${systemName}${starClass ? ` (${starClass})` : ""}`)}">
              <span>${escapeHtml(systemName)}</span>${
                starClass ? `<span class="astral-caption">(${escapeHtml(starClass)})</span>` : ""
              }
            </div>
            <div data-col="state" title="${escapeHtml(stateName)}">${escapeHtml(stateName || "—")}</div>
            <div data-col="province" title="${escapeHtml(provinceName)}">${escapeHtml(provinceName || "—")}</div>
            <div data-col="kind">${STRUCTURE_KIND_LABELS[structure.kind]}</div>
            <select data-col="status">${STRUCTURE_STATUSES.map(
              s => `<option value="${s}"${s === structure.status ? " selected" : ""}>${s}</option>`
            ).join("")}</select>
            ${renderStructureAnchorCell(model, structure)}
            ${renderSpecsCell(structure)}
            ${renderEnvironmentCell(structure)}
            <div data-col="population">${formatPeople(population)}</div>
            <input data-col="populationShare" type="number" min="0" max="100" step="0.1" value="${(populationShare * 100).toFixed(1)}" />
            <div data-col="area">${formatArea(areaKm2)}</div>
            <div data-col="settledFraction">${settledFraction > 0 ? `${rn(settledFraction * 100, 1)}%` : "—"}</div>
            <div data-col="polities" title="${escapeHtml(politiesLabel)}">${escapeHtml(politiesLabel || "Unclaimed")}</div>
            <div data-col="cultures" title="${escapeHtml(culturesLabel)}">${escapeHtml(culturesLabel || "—")}</div>
            <input data-col="notes" placeholder="${t("Notes...")}" value="${escapeHtml(structure.notes ?? "")}" />
            <span data-col="editSystem" data-tip="${t("Open the System Editor")}" class="icon-pencil pointer"></span>
            ${lockCellHtml(structure.lock)}
            <span data-col="remove" data-tip="${t("Remove structure")}" class="icon-trash-empty pointer"></span>
          </div>`;
        })
        .join("")
    );
  }

  const totalCount = activeController.listSectorStructures().length;
  const distinctSystems = new Set(view.all.map(r => r.entry.burgId)).size;
  const totalPop = view.all.reduce((sum, r) => sum + r.population, 0);
  const totalArea = view.all.reduce((sum, r) => sum + r.areaKm2, 0);

  ensureEl("sectorMegastructCount").textContent =
    view.all.length === totalCount ? String(totalCount) : `${view.all.length} of ${totalCount}`;
  ensureEl("sectorMegastructSystemsCount").textContent = String(distinctSystems);
  ensureEl("sectorMegastructPop").textContent = formatPeople(totalPop);
  ensureEl("sectorMegastructArea").textContent = formatArea(totalArea);
  renderEditorPagination(ensureEl("sectorMegastructFooter"), view, page => megastructuresTable.goto(page));
}

function rowIdsOf(target: Element): { burgId: number; id: string } | null {
  const row = target.closest<HTMLElement>(".states");
  const id = row?.dataset.id;
  const burgId = Number(row?.dataset.burg);
  if (!id || !Number.isInteger(burgId) || burgId <= 0) return null;
  return { burgId, id };
}

function withSuppressed(run: () => void): void {
  suppressRef.active = true;
  try {
    run();
  } finally {
    suppressRef.active = false;
  }
}

function onRowInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  const ids = rowIdsOf(target);
  const col = target.dataset.col;
  if (!ids || !col) return;

  if (col === "name") {
    withSuppressed(() => activeController.updateSectorStructure(ids.burgId, ids.id, { name: target.value }));
    return;
  }
  if (col === "notes") {
    const notes = target.value.trim();
    withSuppressed(() =>
      activeController.updateSectorStructure(ids.burgId, ids.id, cur => {
        if (!notes) {
          const { notes: _dropped, ...rest } = cur;
          return rest;
        }
        return { ...cur, notes: target.value };
      })
    );
    return;
  }

  const val = target.valueAsNumber;
  if (!Number.isFinite(val)) return;
  withSuppressed(() =>
    activeController.updateSectorStructure(ids.burgId, ids.id, cur => applyStructureInputPatch(cur, col, val))
  );
}

function onRowChange(event: Event): void {
  const target = event.target as HTMLInputElement | HTMLSelectElement;
  const ids = rowIdsOf(target);
  const col = target.dataset.col;
  if (!ids || !col) return;

  if (col === "populationShare") {
    const share = (target as HTMLInputElement).valueAsNumber;
    if (Number.isFinite(share)) {
      activeController.setSectorStructurePopulationShare(ids.burgId, ids.id, Math.min(1, Math.max(0, share / 100)));
    }
    return;
  }
  if (target instanceof HTMLInputElement && target.type === "number") {
    megastructuresTable.refresh();
    return;
  }
  if (target instanceof HTMLInputElement && target.type === "text") return;
  activeController.updateSectorStructure(ids.burgId, ids.id, cur => applyStructureChangePatch(cur, col, target));
}

function onRowClick(event: Event): void {
  const target = event.target as HTMLElement;
  const ids = rowIdsOf(target);
  if (!ids) return;
  const col = target.dataset.col;

  if (col === "locate") {
    const burg = typeof pack !== "undefined" ? pack.burgs?.[ids.burgId] : undefined;
    if (burg) zoomTo(burg.x, burg.y, 8, 2000);
  } else if (col === "editSystem") {
    const burg = typeof pack !== "undefined" ? pack.burgs?.[ids.burgId] : undefined;
    if (burg && !burg.removed) Controllers.AstralSystemEditor.open(ids.burgId);
  } else if (col === "lock") {
    const match = activeController
      .listSectorStructures()
      .find(e => e.burgId === ids.burgId && e.structure.id === ids.id);
    if (match) activeController.updateSectorStructure(ids.burgId, ids.id, { lock: !match.structure.lock });
  } else if (col === "remove") {
    activeController.removeSectorStructure(ids.burgId, ids.id);
  }
}

function onRowHover(event: Event): void {
  const row = (event.target as Element).closest<HTMLElement>(".states");
  const burgId = Number(row?.dataset.burg);
  if (!burgId) return;
  clearLabelHighlight();
  document.querySelector(`#labels [data-label-type='burg'][data-id='${burgId}']`)?.classList.add("drag");
}

function onRowHoverOut(event: Event): void {
  const row = (event.target as Element).closest<HTMLElement>(".states");
  const related = (event as MouseEvent).relatedTarget as Node | null;
  if (row && related && row.contains(related)) return;
  clearLabelHighlight();
}

function clearLabelHighlight(): void {
  document.querySelectorAll("text[data-label-type='burg'].drag").forEach(label => {
    label.classList.remove("drag");
  });
}

function addMegastructure(): void {
  const burgId = Number(ensureEl<HTMLSelectElement>("sectorMegastructAddSystem").value);
  const kind = ensureEl<HTMLSelectElement>("sectorMegastructAddKind").value as StructureKind;
  if (!Number.isInteger(burgId) || burgId <= 0) return;

  activeController.addSectorStructure(burgId, { kind, lock: true });
}

function downloadCsv(): void {
  const rows = getAllRows().map(row => {
    const {
      entry,
      anchorLabel,
      orbitAU,
      specsSummary,
      atmosphere,
      hydrographics,
      hi,
      population,
      populationShare,
      areaKm2,
      settledFraction,
      politiesLabel,
      culturesLabel
    } = row;
    const { structure, systemName, starClass, stateName, provinceName } = entry;
    return [
      structure.id,
      structure.name,
      STRUCTURE_KIND_LABELS[structure.kind],
      structure.status,
      systemName,
      starClass,
      stateName,
      provinceName,
      anchorLabel,
      rn(orbitAU, 3),
      specsSummary,
      atmosphere,
      hydrographics ?? "",
      hi ?? "",
      population,
      rn(populationShare * 100, 2),
      rn(areaKm2, 2),
      settledFraction > 0 ? rn(settledFraction * 100, 2) : "",
      politiesLabel,
      culturesLabel,
      structure.notes ?? "",
      structure.lock ? "yes" : "no"
    ];
  });
  Csv.download("Megastructures", CSV_COLUMNS, rows);
}

export const AstralMegastructures = { open };
