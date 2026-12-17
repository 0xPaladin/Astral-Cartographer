// Sector Megastructures Editor: aggregates all stationary structures (stations, Orbitals,
// Ringworlds, Dyson) and mobile megaships across the sector into one editable table.

import { select } from "d3";
import "@/ui/elements/fill-box";
import { listSystemNodes, resolveNodeOrbitAU } from "@/bridge/system/system-nodes";
import { Controllers } from "@/controllers";
import {
  type SectorVessel,
  VESSEL_CAPABILITIES,
  VESSEL_CLASSES,
  VESSEL_GOVERNANCES,
  type VesselCapability,
  type VesselClass,
  type VesselGovernance
} from "@/model/astral/sector-vessels";
import { STRUCTURE_KINDS, type StructureKind, type SystemStructure } from "@/model/system/system-structures";
import { Layers } from "@/renderers/layers";
import { Csv } from "@/services/io/csv";
import { type AstralShellController, astralShell, type SectorMegastructureEntry } from "@/shell/shell-state";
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
import { applyDefaultViewboxEvents, resolveStarSystemId } from "@/ui/map/viewbox-events";
import { zoomTo } from "@/ui/map/zoom";
import { clearMainTip, tip } from "@/ui/tooltips";
import { t } from "@/utils/i18n";
import { ensureEl, findEl, getPointer } from "@/utils/node-utils";
import { rn, si } from "@/utils/number-utils";
import { escapeHtml } from "@/utils/string-utils";

const dialogId = "astralMegastructures" as const;
const position = { my: "right top", at: "right-10 top+10", of: window, collision: "fit" } as const;

const VESSEL_SWATCH = "#a855f7";

const VESSEL_CLASS_LABELS: Record<VesselClass, string> = {
  worldship: "Worldship",
  ark: "Habitat Ark",
  foundry: "Mobile Foundry",
  fleet_carrier: "Fleet Carrier",
  dreadnought: "Dreadnought",
  survey_cruiser: "Survey Cruiser"
};

const VESSEL_GOVERNANCE_LABELS: Record<VesselGovernance, string> = {
  autonomous_ai: "Autonomous AI",
  council: "Civic Council",
  command_crew: "Command Crew",
  collective: "Collective",
  automated: "Automated"
};

const VESSEL_CAPABILITY_LABELS: Record<VesselCapability, string> = {
  habitat: "Habitat",
  shipyard: "Shipyard",
  foundry: "Foundry",
  trade_hub: "Trade Hub",
  diplomatic: "Diplomatic",
  military: "Military",
  research: "Research"
};

const CSV_COLUMNS = [
  "Id",
  "Structure",
  "Kind",
  "Status",
  "System",
  "Star Class",
  "State",
  "Sector",
  "Anchor / Location",
  "Orbit (AU)",
  "Specs",
  "Env / Command",
  "Hydrographics %",
  "HI",
  "Population",
  "Pop Share %",
  "Area (km2)",
  "Settled %",
  "Claims / Capabilities",
  "Cultures",
  "Notes",
  "Locked"
];

interface MegastructureRow {
  entry: SectorMegastructureEntry;
  id: string;
  name: string;
  kindKey: string;
  kindLabel: string;
  status: SystemStructure["status"];
  anchorLabel: string;
  orbitAU: number;
  specsSummary: string;
  envCommandLabel: string;
  atmosphere: string;
  hydrographics: number | null;
  hi: number | null;
  population: number;
  populationShare: number;
  areaKm2: number;
  settledFraction: number;
  politiesLabel: string;
  culturesLabel: string;
  notes: string;
  locked: boolean;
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

function livingBurgs() {
  if (typeof pack === "undefined" || !pack.burgs?.length) return [];
  return pack.burgs.filter(b => Boolean(b?.i && !b.removed)).sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
}

const columns: EditorColumn<MegastructureRow>[] = [
  { key: "color", width: "1.2em", permanent: true, sortBy: r => r.kindKey, sortType: "alpha" },
  { key: "locate", width: "1.1em", permanent: true, sortBy: r => r.id, sortType: "alpha" },
  {
    key: "name",
    label: t("Structure"),
    width: "8.5em",
    permanent: true,
    sortBy: r => r.name,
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
    label: t("State"),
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
    width: "6em",
    sortBy: r => r.kindLabel,
    sortType: "alpha"
  },
  {
    key: "status",
    label: t("Status"),
    width: "6em",
    sortBy: r => r.status,
    sortType: "alpha"
  },
  {
    key: "anchor",
    label: t("Anchor / Location"),
    width: "12.5em",
    defaultSort: "asc",
    sortBy: r => r.orbitAU
  },
  {
    key: "specs",
    label: t("Specs"),
    width: "14em",
    sortBy: r => r.specsSummary,
    sortType: "alpha"
  },
  {
    key: "environment",
    label: t("Env / Command"),
    width: "11em",
    mobileHidden: true,
    sortBy: r => r.hi ?? 99
  },
  {
    key: "population",
    label: t("Population"),
    width: "6em",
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
    label: t("Claims / Roles"),
    width: "8.5em",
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
    sortBy: r => r.notes,
    sortType: "alpha"
  },
  { key: "plot", width: "1.2em", sortBy: r => r.id, sortType: "alpha" },
  { key: "editSystem", width: "1.2em", sortBy: r => r.entry.systemName, sortType: "alpha" },
  { key: "lock", width: "1.4em", permanent: true, sortBy: r => (r.locked ? 1 : 0) },
  { key: "remove", width: "1.4em", permanent: true, sortBy: r => r.id, sortType: "alpha" }
];

let activeController: AstralShellController = astralShell;
let filterState: FilterState = { search: "", kind: "all", status: "all", burgId: -1, stateId: -1 };
let unsubscribeShell: (() => void) | null = null;
const suppressRef = { active: false };
let searchTimer: ReturnType<typeof setTimeout> | undefined;
let plottingVesselId: string | null = null;

function vesselAnchorLabel(vessel: SectorVessel): string {
  const { location } = vessel;
  if (location.kind === "sector") return `(${Math.round(location.x)}, ${Math.round(location.y)})`;
  if (location.kind === "transit") {
    const fromName =
      (typeof pack !== "undefined" ? pack.burgs?.[location.fromBurgId]?.name : undefined) ?? `#${location.fromBurgId}`;
    const toName =
      (typeof pack !== "undefined" ? pack.burgs?.[location.toBurgId]?.name : undefined) ?? `#${location.toBurgId}`;
    return `${fromName} → ${toName} (${Math.round(location.progress * 100)}%)`;
  }
  if (location.anchor.type === "star") return `Star ${location.anchor.orbitAU.toFixed(2)} AU`;
  if (location.anchor.type === "body") return `${location.anchor.parentId} (${location.anchor.zone})`;
  return location.anchor.beltId;
}

function vesselSpecsSummary(vessel: SectorVessel): string {
  return `${VESSEL_CLASS_LABELS[vessel.vesselClass]} · ${vessel.lengthKm}×${vessel.widthKm} km · ${vessel.bays} bays · ${vessel.speedLyPerDay} ly/d`;
}

function buildRow(entry: SectorMegastructureEntry): MegastructureRow {
  if (entry.entryKind === "vessel") {
    const { vessel } = entry;
    const caps = vessel.capabilities.map(c => VESSEL_CAPABILITY_LABELS[c]).join(", ");
    const cultureName =
      vessel.cultureId && typeof pack !== "undefined" ? (pack.cultures?.[vessel.cultureId]?.name ?? "") : "";
    const govLabel = VESSEL_GOVERNANCE_LABELS[vessel.governance];
    return {
      entry,
      id: vessel.id,
      name: vessel.name,
      kindKey: "vessel",
      kindLabel: VESSEL_CLASS_LABELS[vessel.vesselClass],
      status: vessel.status,
      anchorLabel: vesselAnchorLabel(vessel),
      orbitAU:
        vessel.location.kind === "system" && vessel.location.anchor.type === "star"
          ? vessel.location.anchor.orbitAU
          : 0,
      specsSummary: vesselSpecsSummary(vessel),
      envCommandLabel: vessel.commandName ? `${govLabel} (${vessel.commandName})` : govLabel,
      atmosphere: "",
      hydrographics: null,
      hi: null,
      population: vessel.population,
      populationShare: 0,
      areaKm2: 0,
      settledFraction: 0,
      politiesLabel: caps,
      culturesLabel: cultureName,
      notes: vessel.notes ?? "",
      locked: Boolean(vessel.lock)
    };
  }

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
    id: structure.id,
    name: structure.name,
    kindKey: structure.kind,
    kindLabel: STRUCTURE_KIND_LABELS[structure.kind],
    status: structure.status,
    anchorLabel: structureAnchorLabel(model, structure, names),
    orbitAU: resolveNodeOrbitAU(model, structure.id) ?? 0,
    specsSummary: structureSpecsSummary(structure),
    envCommandLabel: habitable ? `${structure.atmosphere} · ${structure.hydrographics}% · HI ${structure.HI}` : "",
    atmosphere: habitable ? structure.atmosphere : "",
    hydrographics: habitable ? structure.hydrographics : null,
    hi: habitable ? structure.HI : null,
    population: society?.population ?? 0,
    populationShare: society?.populationShare ?? 0,
    areaKm2: society?.areaKm2 ?? 0,
    settledFraction: society?.settledFraction ?? 0,
    politiesLabel,
    culturesLabel,
    notes: structure.notes ?? "",
    locked: Boolean(structure.lock)
  };
}

function getAllRows(): MegastructureRow[] {
  return activeController.listSectorMegastructures().map(buildRow);
}

function getFilteredRows(): MegastructureRow[] {
  const query = filterState.search.trim().toLowerCase();
  return getAllRows().filter(row => {
    const { entry } = row;
    if (filterState.kind !== "all" && row.kindKey !== filterState.kind) return false;
    if (filterState.status !== "all" && row.status !== filterState.status) return false;
    if (filterState.burgId !== -1 && entry.burgId !== filterState.burgId) return false;
    if (filterState.stateId !== -1 && entry.stateId !== filterState.stateId) return false;
    if (!query) return true;
    const haystack = [
      row.name,
      row.kindKey,
      row.kindLabel,
      row.status,
      entry.systemName,
      entry.starClass,
      entry.stateName,
      entry.provinceName,
      row.anchorLabel,
      row.specsSummary,
      row.envCommandLabel,
      row.politiesLabel,
      row.culturesLabel,
      row.notes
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

function burgOptionsHtml(selectedId: number): string {
  return livingBurgs()
    .map(
      b => `<option value="${b.i}"${b.i === selectedId ? " selected" : ""}>${escapeHtml(b.name || `#${b.i}`)}</option>`
    )
    .join("");
}

function renderVesselLocationCell(vessel: SectorVessel): string {
  const { location } = vessel;
  if (location.kind === "system") {
    const orbitInput =
      location.anchor.type === "star"
        ? `<input data-col="dockOrbitAU" type="number" min="0.05" max="100" step="0.05" value="${location.anchor.orbitAU.toFixed(2)}" title="Orbit (AU)" style="width: 4em" />`
        : `<span class="astral-caption">${escapeHtml(vesselAnchorLabel(vessel))}</span>`;
    return `<div data-col="anchor" style="display:flex;align-items:center;gap:0.25em">
      <select data-col="dockBurgId" title="Docked star system">${burgOptionsHtml(location.burgId)}</select>
      ${orbitInput}
    </div>`;
  }
  if (location.kind === "sector") {
    return `<div data-col="anchor" style="display:flex;align-items:center;gap:0.25em">
      <input data-col="sectorX" type="number" step="1" value="${Math.round(location.x)}" title="Sector X" style="width: 4.5em" />
      <input data-col="sectorY" type="number" step="1" value="${Math.round(location.y)}" title="Sector Y" style="width: 4.5em" />
    </div>`;
  }
  return `<div data-col="anchor" style="display:flex;align-items:center;gap:0.25em">
    <select data-col="fromBurgId" title="Origin system" style="min-width:3.5em">${burgOptionsHtml(location.fromBurgId)}</select>
    <span>→</span>
    <select data-col="toBurgId" title="Destination system" style="min-width:3.5em">${burgOptionsHtml(location.toBurgId)}</select>
    <input data-col="transitProgress" type="number" min="0" max="100" step="5" value="${Math.round(location.progress * 100)}" title="Transit %" style="width: 3em" />
  </div>`;
}

function renderVesselSpecsCell(vessel: SectorVessel): string {
  return `<div data-col="specs" style="display:flex;align-items:center;gap:0.25em">
    <input data-col="lengthKm" type="number" min="0.1" step="1" value="${vessel.lengthKm}" title="Length (km)" style="width: 3.6em" />
    <input data-col="widthKm" type="number" min="0.05" step="0.5" value="${vessel.widthKm}" title="Width (km)" style="width: 3.4em" />
    <input data-col="bays" type="number" min="0" step="1" value="${vessel.bays}" title="Docking bays" style="width: 2.8em" />
    <input data-col="speedLyPerDay" type="number" min="0" step="0.5" value="${vessel.speedLyPerDay}" title="Speed (ly/day)" style="width: 3em" />
  </div>`;
}

function renderVesselRow(row: MegastructureRow): string {
  const entry = row.entry;
  if (entry.entryKind !== "vessel") return "";
  const { vessel, burgId, systemName } = entry;
  const statesList = typeof pack !== "undefined" && pack.states?.length ? pack.states.filter(s => s && !s.removed) : [];
  const stateOpts = statesList
    .map(
      s =>
        `<option value="${s.i}"${s.i === (vessel.stateId ?? 0) ? " selected" : ""}>${escapeHtml(s.name || `#${s.i}`)}</option>`
    )
    .join("");
  const culturesList =
    typeof pack !== "undefined" && pack.cultures?.length ? pack.cultures.filter(c => c && !c.removed) : [];
  const cultureOpts = `<option value="0"${!vessel.cultureId ? " selected" : ""}>None</option>${culturesList
    .map(
      c =>
        `<option value="${c.i}"${c.i === (vessel.cultureId ?? 0) ? " selected" : ""}>${escapeHtml(c.name || `#${c.i}`)}</option>`
    )
    .join("")}`;

  return /* html */ `<div class="states" data-entry-kind="vessel" data-id="${escapeHtml(vessel.id)}"${
    burgId !== null ? ` data-burg="${burgId}"` : ""
  }>
    <fill-box fill="${VESSEL_SWATCH}" data-col="color" disabled></fill-box>
    <span data-col="locate" data-tip="${t("Click to zoom to vessel")}" class="icon-dot-circled pointer"></span>
    <input data-col="name" value="${escapeHtml(vessel.name)}" />
    <select data-col="locationMode" title="${escapeHtml(systemName)}">
      <option value="system"${vessel.location.kind === "system" ? " selected" : ""}>Docked</option>
      <option value="sector"${vessel.location.kind === "sector" ? " selected" : ""}>Deep Space</option>
      <option value="transit"${vessel.location.kind === "transit" ? " selected" : ""}>Transit</option>
    </select>
    <select data-col="vesselStateId" title="Owning state">${stateOpts || `<option value="0">Independent</option>`}</select>
    <div data-col="province" title="${escapeHtml(entry.provinceName)}">${escapeHtml(entry.provinceName || "—")}</div>
    <select data-col="vesselClass" title="Vessel class">${VESSEL_CLASSES.map(
      c => `<option value="${c}"${c === vessel.vesselClass ? " selected" : ""}>${VESSEL_CLASS_LABELS[c]}</option>`
    ).join("")}</select>
    <select data-col="status">${STRUCTURE_STATUSES.map(
      s => `<option value="${s}"${s === vessel.status ? " selected" : ""}>${s}</option>`
    ).join("")}</select>
    ${renderVesselLocationCell(vessel)}
    ${renderVesselSpecsCell(vessel)}
    <div data-col="environment" style="display:flex;align-items:center;gap:0.25em">
      <select data-col="governance" title="Governance" style="min-width:5em">${VESSEL_GOVERNANCES.map(
        g => `<option value="${g}"${g === vessel.governance ? " selected" : ""}>${VESSEL_GOVERNANCE_LABELS[g]}</option>`
      ).join("")}</select>
      <input data-col="commandName" placeholder="Command..." value="${escapeHtml(vessel.commandName ?? "")}" title="Command / AI name" />
    </div>
    <input data-col="vesselPopulation" type="number" min="0" step="1000" value="${vessel.population}" title="Vessel population" />
    <div data-col="populationShare" class="astral-caption">—</div>
    <div data-col="area" class="astral-caption">—</div>
    <div data-col="settledFraction" class="astral-caption">—</div>
    <div data-col="polities" style="display:flex;align-items:center;gap:0.2em">
      <span style="overflow:hidden;text-overflow:ellipsis;flex:1" title="${escapeHtml(row.politiesLabel)}">${escapeHtml(row.politiesLabel || "None")}</span>
      <select data-col="toggleCapability" title="Toggle capability" style="width:1.6em;flex:0 0 auto">
        <option value="">+</option>
        ${VESSEL_CAPABILITIES.map(
          cap =>
            `<option value="${cap}">${vessel.capabilities.includes(cap) ? "✓ " : ""}${VESSEL_CAPABILITY_LABELS[cap]}</option>`
        ).join("")}
      </select>
    </div>
    <select data-col="vesselCultureId" title="Primary culture">${cultureOpts}</select>
    <input data-col="notes" placeholder="${t("Notes...")}" value="${escapeHtml(vessel.notes ?? "")}" />
    <span data-col="plot" data-tip="${t("Plot course or relocate on sector map (Shift+click system for transit)")}" class="icon-map-pin pointer${plottingVesselId === vessel.id ? " pressed" : ""}"></span>
    <span data-col="editSystem" data-tip="${burgId !== null ? t("Open the System Editor") : t("Not docked in a star system")}" class="icon-pencil ${burgId !== null ? "pointer" : "inactive"}"></span>
    ${lockCellHtml(vessel.lock)}
    <span data-col="remove" data-tip="${t("Remove megaship")}" class="icon-trash-empty pointer"></span>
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
    width: 1000,
    resizable: false,
    onClose: closeDialog,
    position
  });
}

function renderDialog(): void {
  Dialog.destroy(dialogId);

  const html = /* html */ `<div id="${dialogId}" class="dialog stable editorDialog tableEditorDialog">
    <div id="sectorMegastructTopBar" class="editorTopBar">
      <select id="sectorMegastructAddSystem" aria-label="Target star system"></select>
      <select id="sectorMegastructAddKind" aria-label="Megastructure kind to add">
        <optgroup label="System Structures">
          ${STRUCTURE_KINDS.map(k => `<option value="${k}">${STRUCTURE_KIND_LABELS[k]}</option>`).join("")}
        </optgroup>
        <optgroup label="Mobile Megaships">
          ${VESSEL_CLASSES.map(c => `<option value="vessel:${c}">${VESSEL_CLASS_LABELS[c]}</option>`).join("")}
        </optgroup>
      </select>
      <button id="sectorMegastructAdd" data-tip="${t("Add megastructure or megaship")}" class="icon-plus"></button>
    </div>
    <div id="sectorMegastructBody" class="table">${renderEditorHeader({ dialogId, columns })}</div>
    <div id="sectorMegastructFilters" class="editorFilters" data-tip="${t("Apply a filter")}">
      <label for="sectorMegastructSearch">${t("Search")}: <input id="sectorMegastructSearch" type="search" autocomplete="off" /></label>
      <label for="sectorMegastructKind">${t("Kind")}: <select id="sectorMegastructKind">
        <option value="all">${t("All")}</option>
        ${STRUCTURE_KINDS.map(k => `<option value="${k}">${STRUCTURE_KIND_LABELS[k]}</option>`).join("")}
        <option value="vessel">Megaship</option>
      </select></label>
      <label for="sectorMegastructStatus">${t("Status")}: <select id="sectorMegastructStatus">
        <option value="all">${t("All")}</option>
        ${STRUCTURE_STATUSES.map(s => `<option value="${s}">${s}</option>`).join("")}
      </select></label>
      <label for="sectorMegastructSystem">${t("System")}: <select id="sectorMegastructSystem"></select></label>
      <label for="sectorMegastructState">${t("State")}: <select id="sectorMegastructState"></select></label>
    </div>
    <div id="sectorMegastructFooter" class="totalLine">
      <div style="margin-left: 5px">${t("Megastructures")}:&nbsp;<span id="sectorMegastructCount">0</span></div>
      <div style="margin-left: 12px">${t("Systems")}:&nbsp;<span id="sectorMegastructSystemsCount">0</span></div>
      <div style="margin-left: 12px" data-col="population">${t("Population")}:&nbsp;<span id="sectorMegastructPop">—</span></div>
      <div style="margin-left: 12px" data-col="area">${t("Area")}:&nbsp;<span id="sectorMegastructArea">—</span></div>
    </div>
    <div id="sectorMegastructBottom" class="editorToolbar">
      <button id="sectorMegastructRefresh" data-tip="${t("Refresh")}" class="icon-cw"></button>
      <button id="sectorMegastructExport" data-tip="${t("Save data as a CSV file")}" class="icon-download"></button>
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
  ensureEl("sectorMegastructAddKind").addEventListener("change", syncAddTargetAvailability);
  ensureEl("sectorMegastructAdd").addEventListener("click", addMegastructure);
}

function closeDialog(): void {
  stopPlotVessel(false);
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
  const entries = activeController.listSectorMegastructures();
  const sysSelect = ensureEl<HTMLSelectElement>("sectorMegastructSystem");
  const systemsMap = new Map<number, string>();
  for (const entry of entries) {
    if (entry.burgId !== null) systemsMap.set(entry.burgId, entry.systemName);
  }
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

function syncAddTargetAvailability(): void {
  const sysSelect = ensureEl<HTMLSelectElement>("sectorMegastructAddSystem");
  const kindVal = ensureEl<HTMLSelectElement>("sectorMegastructAddKind").value;
  const isVessel = kindVal.startsWith("vessel:");
  const deepSpaceOpt = sysSelect.querySelector<HTMLOptionElement>('option[value="0"]');
  if (deepSpaceOpt) deepSpaceOpt.disabled = !isVessel;
  if (!isVessel && sysSelect.value === "0") {
    const firstBurg = livingBurgs()[0];
    if (firstBurg) sysSelect.value = String(firstBurg.i);
  }
  ensureEl<HTMLButtonElement>("sectorMegastructAdd").disabled = !isVessel && livingBurgs().length === 0;
}

function updateAddSystemOptions(): void {
  const select = ensureEl<HTMLSelectElement>("sectorMegastructAddSystem");
  const prev = select.value;
  const selectedBurg =
    activeController.getState().selectedSystemBurgId ?? activeController.getState().activeSystemBurgId;
  select.options.length = 0;
  select.options.add(new Option("Deep Space", "0", false, prev === "0"));
  const burgs = livingBurgs();
  const prevNum = Number(prev);
  const preferred =
    prev === "0"
      ? 0
      : burgs.some(b => b.i === prevNum)
        ? prevNum
        : selectedBurg && burgs.some(b => b.i === selectedBurg)
          ? selectedBurg
          : (burgs[0]?.i ?? 0);
  for (const b of burgs) {
    select.options.add(new Option(b.name || `System #${b.i}`, String(b.i), false, b.i === preferred));
  }
  syncAddTargetAvailability();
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

function renderStructureRow(row: MegastructureRow): string {
  const entry = row.entry;
  if (entry.entryKind !== "structure") return "";
  const { population, populationShare, areaKm2, settledFraction, politiesLabel, culturesLabel } = row;
  const { burgId, systemName, starClass, stateName, provinceName, model, structure } = entry;
  return /* html */ `<div class="states" data-entry-kind="structure" data-id="${escapeHtml(structure.id)}" data-burg="${burgId}">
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
    <span data-col="plot" class="icon-map-pin inactive"></span>
    <span data-col="editSystem" data-tip="${t("Open the System Editor")}" class="icon-pencil pointer"></span>
    ${lockCellHtml(structure.lock)}
    <span data-col="remove" data-tip="${t("Remove structure")}" class="icon-trash-empty pointer"></span>
  </div>`;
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
      view.rows.map(row => (row.entry.entryKind === "vessel" ? renderVesselRow(row) : renderStructureRow(row))).join("")
    );
  }

  const totalCount = activeController.listSectorMegastructures().length;
  const distinctSystems = new Set(view.all.map(r => r.entry.burgId).filter((id): id is number => id !== null)).size;
  const totalPop = view.all.reduce((sum, r) => sum + r.population, 0);
  const totalArea = view.all.reduce((sum, r) => sum + r.areaKm2, 0);

  ensureEl("sectorMegastructCount").textContent =
    view.all.length === totalCount ? String(totalCount) : `${view.all.length} of ${totalCount}`;
  ensureEl("sectorMegastructSystemsCount").textContent = String(distinctSystems);
  ensureEl("sectorMegastructPop").textContent = formatPeople(totalPop);
  ensureEl("sectorMegastructArea").textContent = formatArea(totalArea);
  renderEditorPagination(ensureEl("sectorMegastructFooter"), view, page => megastructuresTable.goto(page));
}

type RowTarget =
  | { entryKind: "structure"; burgId: number; id: string }
  | { entryKind: "vessel"; burgId: number | null; id: string };

function rowTargetOf(target: Element): RowTarget | null {
  const row = target.closest<HTMLElement>(".states");
  const id = row?.dataset.id;
  if (!row || !id) return null;
  const entryKind = row.dataset.entryKind === "vessel" ? "vessel" : "structure";
  const rawBurg = row.dataset.burg ? Number(row.dataset.burg) : Number.NaN;
  const burgId = Number.isInteger(rawBurg) && rawBurg > 0 ? rawBurg : null;
  if (entryKind === "structure") {
    if (burgId === null) return null;
    return { entryKind: "structure", burgId, id };
  }
  return { entryKind: "vessel", burgId, id };
}

function withSuppressed(run: () => void): void {
  suppressRef.active = true;
  try {
    run();
  } finally {
    suppressRef.active = false;
  }
}

function onVesselInput(id: string, col: string, target: HTMLInputElement): void {
  if (col === "name") {
    withSuppressed(() => activeController.updateSectorVessel(id, { name: target.value }));
    return;
  }
  if (col === "commandName") {
    withSuppressed(() => activeController.updateSectorVessel(id, { commandName: target.value }));
    return;
  }
  if (col === "notes") {
    withSuppressed(() => activeController.updateSectorVessel(id, { notes: target.value }));
    return;
  }
  const val = target.valueAsNumber;
  if (!Number.isFinite(val)) return;
  withSuppressed(() =>
    activeController.updateSectorVessel(id, cur => {
      if (col === "lengthKm") return { ...cur, lengthKm: val };
      if (col === "widthKm") return { ...cur, widthKm: val };
      if (col === "bays") return { ...cur, bays: val };
      if (col === "speedLyPerDay") return { ...cur, speedLyPerDay: val };
      if (col === "vesselPopulation") return { ...cur, population: val };
      if (col === "dockOrbitAU" && cur.location.kind === "system") {
        return { ...cur, location: { ...cur.location, anchor: { type: "star", orbitAU: val } } };
      }
      if (col === "sectorX" && cur.location.kind === "sector") {
        return { ...cur, location: { ...cur.location, x: val } };
      }
      if (col === "sectorY" && cur.location.kind === "sector") {
        return { ...cur, location: { ...cur.location, y: val } };
      }
      if (col === "transitProgress" && cur.location.kind === "transit") {
        return { ...cur, location: { ...cur.location, progress: val / 100 } };
      }
      return cur;
    })
  );
}

function onVesselChange(id: string, col: string, target: HTMLInputElement | HTMLSelectElement): void {
  if (target instanceof HTMLInputElement && (target.type === "number" || target.type === "text")) {
    if (target.type === "number") megastructuresTable.refresh();
    return;
  }
  const val = target.value;
  if (col === "locationMode") {
    const vessel = activeController.listSectorVessels().find(v => v.id === id);
    if (!vessel) return;
    const burgs = livingBurgs();
    if (val === "system") {
      const targetBurg =
        vessel.location.kind === "transit"
          ? vessel.location.toBurgId
          : vessel.location.kind === "system"
            ? vessel.location.burgId
            : (burgs[0]?.i ?? 0);
      if (targetBurg > 0) activeController.relocateVesselToSystem(id, targetBurg);
    } else if (val === "sector") {
      const pos = activeController.resolveVesselSectorPosition(vessel) ?? { x: 0, y: 0 };
      activeController.placeVesselInDeepSpace(id, Math.round(pos.x), Math.round(pos.y));
    } else if (val === "transit" && burgs.length >= 2) {
      const fromId = vessel.location.kind === "system" ? vessel.location.burgId : burgs[0]!.i;
      const toId = burgs.find(b => b.i !== fromId)?.i ?? burgs[0]!.i;
      activeController.plotVesselTransit(id, fromId, toId, 0);
    }
    return;
  }
  if (col === "dockBurgId") {
    const burgId = Number(val);
    if (burgId > 0) activeController.relocateVesselToSystem(id, burgId);
    return;
  }
  if (col === "fromBurgId" || col === "toBurgId") {
    const vessel = activeController.listSectorVessels().find(v => v.id === id);
    if (vessel?.location.kind !== "transit") return;
    const nextBurg = Number(val);
    if (nextBurg <= 0) return;
    activeController.plotVesselTransit(
      id,
      col === "fromBurgId" ? nextBurg : vessel.location.fromBurgId,
      col === "toBurgId" ? nextBurg : vessel.location.toBurgId,
      vessel.location.progress
    );
    return;
  }
  activeController.updateSectorVessel(id, cur => {
    if (col === "vesselClass") return { ...cur, vesselClass: val as VesselClass };
    if (col === "status") return { ...cur, status: val as SystemStructure["status"] };
    if (col === "governance") return { ...cur, governance: val as VesselGovernance };
    if (col === "vesselStateId") return { ...cur, stateId: Number(val) };
    if (col === "vesselCultureId") {
      const cultureId = Number(val);
      if (cultureId <= 0) {
        const { cultureId: _dropped, ...rest } = cur;
        return rest;
      }
      return { ...cur, cultureId };
    }
    if (col === "toggleCapability" && val) {
      const cap = val as VesselCapability;
      const has = cur.capabilities.includes(cap);
      return {
        ...cur,
        capabilities: has ? cur.capabilities.filter(c => c !== cap) : [...cur.capabilities, cap]
      };
    }
    return cur;
  });
}

function onRowInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  const rowTarget = rowTargetOf(target);
  const col = target.dataset.col;
  if (!rowTarget || !col) return;

  if (rowTarget.entryKind === "vessel") {
    onVesselInput(rowTarget.id, col, target);
    return;
  }

  const { burgId, id } = rowTarget;
  if (col === "name") {
    withSuppressed(() => activeController.updateSectorStructure(burgId, id, { name: target.value }));
    return;
  }
  if (col === "notes") {
    const notes = target.value.trim();
    withSuppressed(() =>
      activeController.updateSectorStructure(burgId, id, cur => {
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
    activeController.updateSectorStructure(burgId, id, cur => applyStructureInputPatch(cur, col, val))
  );
}

function onRowChange(event: Event): void {
  const target = event.target as HTMLInputElement | HTMLSelectElement;
  const rowTarget = rowTargetOf(target);
  const col = target.dataset.col;
  if (!rowTarget || !col) return;

  if (rowTarget.entryKind === "vessel") {
    onVesselChange(rowTarget.id, col, target);
    return;
  }

  const { burgId, id } = rowTarget;
  if (col === "populationShare") {
    const share = (target as HTMLInputElement).valueAsNumber;
    if (Number.isFinite(share)) {
      activeController.setSectorStructurePopulationShare(burgId, id, Math.min(1, Math.max(0, share / 100)));
    }
    return;
  }
  if (target instanceof HTMLInputElement && target.type === "number") {
    megastructuresTable.refresh();
    return;
  }
  if (target instanceof HTMLInputElement && target.type === "text") return;
  activeController.updateSectorStructure(burgId, id, cur => applyStructureChangePatch(cur, col, target));
}

function onRowClick(event: Event): void {
  const target = event.target as HTMLElement;
  const rowTarget = rowTargetOf(target);
  if (!rowTarget) return;
  const col = target.dataset.col;

  if (rowTarget.entryKind === "vessel") {
    const vessel = activeController.listSectorVessels().find(v => v.id === rowTarget.id);
    if (!vessel) return;
    if (col === "locate") {
      const pos = activeController.resolveVesselSectorPosition(vessel);
      if (pos) zoomTo(pos.x, pos.y, 8, 2000);
    } else if (col === "plot") {
      togglePlotVessel(vessel.id);
    } else if (col === "editSystem" && rowTarget.burgId !== null) {
      const burg = typeof pack !== "undefined" ? pack.burgs?.[rowTarget.burgId] : undefined;
      if (burg && !burg.removed) Controllers.AstralSystemEditor.open(rowTarget.burgId);
    } else if (col === "lock") {
      activeController.updateSectorVessel(vessel.id, { lock: !vessel.lock });
    } else if (col === "remove") {
      if (plottingVesselId === vessel.id) stopPlotVessel();
      activeController.removeSectorVessel(vessel.id);
    }
    return;
  }

  const { burgId, id } = rowTarget;
  if (col === "locate") {
    const burg = typeof pack !== "undefined" ? pack.burgs?.[burgId] : undefined;
    if (burg) zoomTo(burg.x, burg.y, 8, 2000);
  } else if (col === "editSystem") {
    const burg = typeof pack !== "undefined" ? pack.burgs?.[burgId] : undefined;
    if (burg && !burg.removed) Controllers.AstralSystemEditor.open(burgId);
  } else if (col === "lock") {
    const match = activeController.listSectorStructures().find(e => e.burgId === burgId && e.structure.id === id);
    if (match) activeController.updateSectorStructure(burgId, id, { lock: !match.structure.lock });
  } else if (col === "remove") {
    activeController.removeSectorStructure(burgId, id);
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

function stopPlotVessel(shouldRefresh = true): void {
  if (!plottingVesselId) return;
  plottingVesselId = null;
  if (findEl("viewbox")) {
    clearMainTip();
    applyDefaultViewboxEvents();
  }
  if (shouldRefresh) megastructuresTable.refresh();
}

function togglePlotVessel(vesselId: string): void {
  if (plottingVesselId === vesselId) {
    stopPlotVessel();
    return;
  }
  plottingVesselId = vesselId;
  if (findEl("vessels") && typeof Layers !== "undefined" && !Layers.isOn("vessels")) {
    Layers.show("vessels");
  }
  if (findEl("viewbox")) {
    select<SVGGElement, unknown>("#viewbox").style("cursor", "crosshair").on("click", plotOnMapClick);
    tip(
      t(
        "Click sector map to place in deep space, click a star system to dock, or Shift+click a system to plot transit"
      ),
      true
    );
  }
  megastructuresTable.refresh();
}

function plotOnMapClick(this: SVGGElement, event: MouseEvent): void {
  const vesselId = plottingVesselId;
  if (!vesselId) return;
  const vessel = activeController.listSectorVessels().find(v => v.id === vesselId);
  if (!vessel) {
    stopPlotVessel();
    return;
  }
  const targetBurgId = resolveStarSystemId(event.target as Element);
  if (targetBurgId !== null) {
    if (event.shiftKey) {
      const originCandidate =
        vessel.location.kind === "system" && vessel.location.burgId !== targetBurgId
          ? vessel.location.burgId
          : vessel.location.kind === "transit" && vessel.location.fromBurgId !== targetBurgId
            ? vessel.location.fromBurgId
            : (livingBurgs().find(b => b.i !== targetBurgId)?.i ?? null);
      if (originCandidate !== null) {
        activeController.plotVesselTransit(vesselId, originCandidate, targetBurgId, 0);
      } else {
        activeController.relocateVesselToSystem(vesselId, targetBurgId);
      }
    } else {
      activeController.relocateVesselToSystem(vesselId, targetBurgId);
    }
  } else {
    const [x, y] = getPointer(event, this);
    activeController.placeVesselInDeepSpace(vesselId, rn(x, 2), rn(y, 2));
  }
  stopPlotVessel();
}

function addMegastructure(): void {
  const burgId = Number(ensureEl<HTMLSelectElement>("sectorMegastructAddSystem").value);
  const kindVal = ensureEl<HTMLSelectElement>("sectorMegastructAddKind").value;
  if (kindVal.startsWith("vessel:")) {
    const vesselClass = kindVal.slice("vessel:".length) as VesselClass;
    const burg = burgId > 0 && typeof pack !== "undefined" ? pack.burgs?.[burgId] : undefined;
    const graph = typeof options !== "undefined" ? options?.map?.graph : undefined;
    const center = graph ? { x: Math.round(graph.width / 2), y: Math.round(graph.height / 2) } : { x: 0, y: 0 };
    activeController.addSectorVessel({
      vesselClass,
      location:
        burg && !burg.removed
          ? { kind: "system", burgId, anchor: { type: "star", orbitAU: 1 } }
          : { kind: "sector", ...center },
      ...(burg?.state ? { stateId: burg.state } : {}),
      ...(burg?.culture ? { cultureId: burg.culture } : {}),
      lock: true
    });
    return;
  }
  if (!Number.isInteger(burgId) || burgId <= 0) return;
  activeController.addSectorStructure(burgId, { kind: kindVal as StructureKind, lock: true });
}

function downloadCsv(): void {
  const rows = getAllRows().map(row => {
    const { entry } = row;
    return [
      row.id,
      row.name,
      row.kindLabel,
      row.status,
      entry.systemName,
      entry.starClass,
      entry.stateName,
      entry.provinceName,
      row.anchorLabel,
      rn(row.orbitAU, 3),
      row.specsSummary,
      row.envCommandLabel,
      row.hydrographics ?? "",
      row.hi ?? "",
      row.population,
      rn(row.populationShare * 100, 2),
      rn(row.areaKm2, 2),
      row.settledFraction > 0 ? rn(row.settledFraction * 100, 2) : "",
      row.politiesLabel,
      row.culturesLabel,
      row.notes,
      row.locked ? "yes" : "no"
    ];
  });
  Csv.download("Megastructures", CSV_COLUMNS, rows);
}

export const AstralMegastructures = { open };
