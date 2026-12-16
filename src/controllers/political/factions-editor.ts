import { Controllers } from "@/controllers";
import { ALIGNMENTS, type Alignment } from "@/data/culture-traits";
import { getAllFactionArchetypes, getFactionArchetype } from "@/data/factions-catalog";
import {
  getPfBuilding,
  getPfRoom,
  getPfTeam,
  PF_BUILDINGS_CATALOG,
  PF_MANAGERS_CATALOG,
  PF_ROOMS_CATALOG,
  PF_TEAMS_CATALOG
} from "@/data/pathfinder-downtime";
import {
  buildingName,
  capitalLabel,
  factionCategoryLabel,
  managerName,
  roomName,
  scaleLabel,
  teamName
} from "@/data/settings/terms";
import { Living } from "@/model/physical/living-generator";
import {
  buildingCreateCost,
  CAPITAL_TYPES,
  computeBuildingBreakdown,
  createRoomInstance,
  createTeamInstance,
  nextDowntimeId,
  resolveDowntimeDay,
  zeroCapitalPool
} from "@/model/political/downtime-engine";
import { FACTION_SCALE_WORDS, FACTION_SCALES, normalizeFactionScale } from "@/model/political/faction-scale";
import {
  Factions,
  factionDowntimeMetrics,
  nodeBuildings,
  syncFactionState
} from "@/model/political/factions-generator";
import { formatPrice } from "@/model/units";
import { Layers } from "@/renderers/layers";
import { isAstralView } from "@/renderers/view-mode";
import { Csv } from "@/services/io/csv";
import type {
  Faction,
  FactionAllegiance,
  FactionCategory,
  FactionHq,
  FactionOutpost,
  FactionYieldBreakdown
} from "@/types/factions";
import type { BurgBuilding, DowntimeScale } from "@/types/pathfinder-downtime";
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
import { zoomTo } from "@/ui/map/zoom";
import { t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";
import { rn } from "@/utils/number-utils";
import { capitalize, escapeHtml } from "@/utils/string-utils";

const dialogId = "factionsEditor" as const;
const position = { my: "right top", at: "right-10 top+10", of: window } as const;

const CSV_COLUMNS = [
  "Id",
  "Name",
  "Category",
  "Type",
  "Allegiance",
  "Alignment",
  "HQ Cell",
  "HQ Burg",
  "Branches",
  "Scale",
  "Staff",
  "Buildings",
  "Rooms",
  "Treasury (gp)",
  "Goods",
  "Influence",
  "Labor",
  "Magic",
  "Take 10 / d (gp)",
  "Corruption (%)",
  "Stability (%)",
  "Color"
];

let filterState: { search: string; category: string; allegiance: string; alignment: string };
const lastCheckLogs = new Map<number, string>();

function bldBonus(bonus: number, hasBuilding: boolean): number {
  return hasBuilding ? bonus : Math.floor(bonus / 2);
}

function siteHeadcount(node: FactionHq | FactionOutpost, scale: DowntimeScale): number {
  let headcount = 0;
  for (const team of node.teams ?? []) {
    const def = getPfTeam(team.teamId);
    if (!def) continue;
    headcount += def.sizePeople * scale * (team.count ?? 1);
  }
  return headcount;
}

function stabilityTone(stabilityPct: number): string {
  if (stabilityPct >= 70) return "positive";
  if (stabilityPct < 40) return "negative";
  return "";
}

function formatCheckResults(
  mode: "take10" | "roll",
  outcome: ReturnType<typeof resolveDowntimeDay>,
  scale: DowntimeScale
): string {
  const parts = outcome.results.map(res => {
    const earned =
      res.capitalType === "gp"
        ? formatPrice(res.earned)
        : `${res.earned} ${capitalLabel(res.capitalType)}${res.earnedCost > 0 ? ` (${formatPrice(res.earnedCost)})` : ""}`;
    return `${capitalLabel(res.capitalType)}: ${res.roll}+${res.modifier}=${res.total} → ${earned}`;
  });
  const label = mode === "take10" ? t("Take 10 Day") : t("Roll Day");
  const summary = parts.length ? parts.join(" · ") : t("No earnings checks");
  const deltaSign = outcome.netGpDelta >= 0 ? "+" : "";
  return `${label} (${scale}×): ${summary} · Wages ${formatPrice(outcome.managerWageGp)} · Net ${deltaSign}${formatPrice(outcome.netGpDelta)}`;
}

const OVERVIEW_COL_WIDTH = "6.5em";

const columns: EditorColumn<Faction>[] = [
  { key: "locate", width: "1.4em", permanent: true },
  { key: "color", width: "1.4em", permanent: true },
  {
    key: "name",
    label: t("Organization"),
    width: OVERVIEW_COL_WIDTH,
    permanent: true,
    sortBy: f => f.name || "",
    sortType: "alpha"
  },
  { key: "icon", width: "1.8em" },
  {
    key: "category",
    label: t("Category"),
    width: OVERVIEW_COL_WIDTH,
    sortBy: f => f.category || "",
    sortType: "alpha"
  },
  {
    key: "allegiance",
    label: t("Allegiance"),
    width: OVERVIEW_COL_WIDTH,
    sortBy: f => f.allegiance || "",
    sortType: "alpha"
  },
  {
    key: "alignment",
    label: t("Alignment"),
    width: OVERVIEW_COL_WIDTH,
    sortBy: f => f.alignment || "",
    sortType: "alpha"
  },
  {
    key: "hq",
    label: t("HQ"),
    width: OVERVIEW_COL_WIDTH,
    sortBy: f => (f.hq.burgId ? pack.burgs?.[f.hq.burgId]?.name || "" : `Cell ${f.hq.cell}`),
    sortType: "alpha"
  },
  {
    key: "outposts",
    label: t("Branches"),
    width: OVERVIEW_COL_WIDTH,
    sortBy: f => f.outposts?.length || 0,
    sortType: "number"
  },
  {
    key: "scale",
    label: t("Scale"),
    width: OVERVIEW_COL_WIDTH,
    tip: t("Multiplier for staff, buildings and gp"),
    sortBy: f => factionDowntimeMetrics(f).scale,
    sortType: "number"
  },
  {
    key: "headcount",
    label: t("Staff"),
    width: OVERVIEW_COL_WIDTH,
    sortBy: f => factionDowntimeMetrics(f).headcount,
    sortType: "number"
  },
  {
    key: "buildings",
    label: t("Buildings"),
    width: OVERVIEW_COL_WIDTH,
    sortBy: f => Living.getFactionYieldBreakdown(f).buildingCount,
    sortType: "number"
  },
  {
    key: "rooms",
    label: t("Rooms"),
    width: OVERVIEW_COL_WIDTH,
    sortBy: f => Living.getFactionYieldBreakdown(f).roomCount,
    sortType: "number"
  },
  {
    key: "capitalGp",
    label: t("Treasury"),
    width: OVERVIEW_COL_WIDTH,
    sortBy: f => f.capital?.gp ?? f.treasury ?? 0,
    sortType: "number"
  },
  {
    key: "income",
    label: t("Take 10 / d"),
    width: OVERVIEW_COL_WIDTH,
    tip: t("Pathfinder 1e Downtime net daily gp taking 10 (after manager wages)"),
    sortBy: f => Living.getFactionYieldBreakdown(f).dailyIncome,
    sortType: "number"
  },
  {
    key: "corruption",
    label: t("Corruption"),
    width: OVERVIEW_COL_WIDTH,
    tip: t("User-tracked internal corruption (%)"),
    sortBy: f => Living.getFactionYieldBreakdown(f).corruption,
    sortType: "number"
  },
  {
    key: "stability",
    label: t("Stability"),
    width: OVERVIEW_COL_WIDTH,
    tip: t("User-tracked organizational stability (%)"),
    sortBy: f => Living.getFactionYieldBreakdown(f).stability,
    sortType: "number"
  },
  { key: "details", width: "1.4em" },
  { key: "remove", width: "1.4em", permanent: true }
];

const factionsTable = initEditorTable<Faction>({ dialogId, getData: getFactionsData, onUpdate: renderFactionsPage });

function open(focusId?: number): void {
  Dialog.closeAll("#factionsEditor, .stable");
  Layers.show("factions");

  filterState = dialogState.get(dialogId, "filters", () => ({
    search: "",
    category: "all",
    allegiance: "all",
    alignment: "all"
  }));
  filterState.search ??= "";
  filterState.category ??= "all";
  filterState.allegiance ??= "all";
  filterState.alignment ??= "all";

  renderDialog();
  updateFilters();
  factionsTable.reset();

  Dialog.open("factionsEditor", {
    title: isAstralView() ? t("Sector Organizations (100×)") : t("Organizations Overview (10×)"),
    onClose: closeFactionsEditor,
    position
  });

  if (focusId) {
    setTimeout(() => {
      const row = findEl(`factionRow-${focusId}`);
      if (row) {
        row.scrollIntoView({ block: "center", behavior: "smooth" });
        row.style.outline = "2px solid #38bdf8";
        setTimeout(() => {
          row.style.outline = "";
        }, 1500);
      }
    }, 100);
  }
}

function closeFactionsEditor(): void {
  const view = factionsTable.view();
  view.rows = [];
  view.all = [];
}

function getFactionsData(): Faction[] {
  if (!pack.factions) return [];
  const search = filterState.search.toLowerCase().trim();
  const categoryFilter = filterState.category;
  const allegianceFilter = filterState.allegiance;
  const alignmentFilter = filterState.alignment;

  let list = Factions.active();

  if (categoryFilter !== "all") list = list.filter(f => f.category === categoryFilter);
  if (allegianceFilter !== "all") list = list.filter(f => f.allegiance === allegianceFilter);
  if (alignmentFilter !== "all") list = list.filter(f => f.alignment === alignmentFilter);
  if (search) {
    list = list.filter(f => {
      const burgName = f.hq.burgId ? (pack.burgs?.[f.hq.burgId]?.name?.toLowerCase() ?? "") : "";
      return (
        f.name.toLowerCase().includes(search) ||
        f.type.toLowerCase().includes(search) ||
        f.category.toLowerCase().includes(search) ||
        f.allegiance.toLowerCase().includes(search) ||
        f.alignment.toLowerCase().includes(search) ||
        burgName.includes(search)
      );
    });
  }

  if (!findEl(`${dialogId}Header`)) return list;
  return sortDataByColumns(dialogId, list, columns);
}

function renderDialog(): void {
  Dialog.destroy("factionsEditor");
  const archetypes = getAllFactionArchetypes();
  const categories: FactionCategory[] = [
    "commercial",
    "underworld",
    "religious",
    "political",
    "adventuring",
    "martial"
  ];
  const archetypeOptions = categories
    .map(category => {
      const options = archetypes
        .filter(archetype => archetype.category === category)
        .map(archetype => `<option value="${archetype.type}">${escapeHtml(archetype.name)}</option>`)
        .join("");
      return options ? `<optgroup label="${escapeHtml(factionCategoryLabel(category))}">${options}</optgroup>` : "";
    })
    .join("");
  const hqOptions = (pack.burgs ?? [])
    .filter(burg => burg?.i && !burg.removed)
    .map(burg => `<option value="${burg.i}">${escapeHtml(burg.name ?? `Burg ${burg.i}`)}</option>`)
    .join("");
  const editorHtml = /* html */ `
    <div id="factionsEditor" class="dialog stable editorDialog">
      <style>
        #factionsEditor .header,
        #factionsEditor .states {
          column-gap: 0.45em;
          padding: 0.15em 0.35em;
        }
      </style>
      <div id="factionsAddRow" style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; width:100%; max-width:none; margin-bottom:6px; padding-bottom:6px; border-bottom:1px solid var(--ac-border, #334155);">
        <input id="newFactionName" type="text" placeholder="${t("Organization name")}" style="flex:1 1 11em; min-width:0;" />
        <select id="newFactionType" style="flex:1.5 1 13em; min-width:0;">${archetypeOptions}</select>
        <select id="newFactionHq" style="flex:1.5 1 14em; min-width:0;">
          ${hqOptions || `<option value="">${t("No settlement")}</option>`}
        </select>
        <button id="createFactionButton" type="button" class="astral-btn astral-btn--primary">${t("+ Create")}</button>
      </div>
      <div id="factionsBodySection" class="table">
        ${renderEditorHeader({ dialogId, columns })}
        <div id="factionsRows"></div>
      </div>
      <div id="factionsFilters" data-tip="${t("Apply a filter")}" class="editorFilters">
        <label for="factionsSearch" data-tip="${t("Filter by name, type, category, allegiance, alignment, or HQ burg")}"
          >${t("Search")}: <input id="factionsSearch" type="search"
        /></label>
        <label for="factionsCategoryFilter"
          >${t("Category")}:
          <select id="factionsCategoryFilter">
            <option value="all">${t("All")}</option>
            <option value="commercial">${escapeHtml(factionCategoryLabel("commercial"))}</option>
            <option value="adventuring">${escapeHtml(factionCategoryLabel("adventuring"))}</option>
            <option value="underworld">${escapeHtml(factionCategoryLabel("underworld"))}</option>
            <option value="religious">${escapeHtml(factionCategoryLabel("religious"))}</option>
            <option value="political">${escapeHtml(factionCategoryLabel("political"))}</option>
            <option value="martial">${escapeHtml(factionCategoryLabel("martial"))}</option>
          </select>
        </label>
        <label for="factionsAllegianceFilter"
          >${t("Allegiance")}:
          <select id="factionsAllegianceFilter">
            <option value="all">${t("All")}</option>
            <option value="state_arm">${t("State-Arm")}</option>
            <option value="chartered">${t("Chartered")}</option>
            <option value="autonomous">${t("Autonomous")}</option>
            <option value="clandestine">${t("Clandestine")}</option>
            <option value="hostile">${t("Hostile")}</option>
          </select>
        </label>
        <label for="factionsAlignmentFilter"
          >${t("Alignment")}:
          <select id="factionsAlignmentFilter">
            <option value="all">${t("All")}</option>
            <option value="good">${t("Good")}</option>
            <option value="lawful">${t("Lawful")}</option>
            <option value="neutral">${t("Neutral")}</option>
            <option value="chaotic">${t("Chaotic")}</option>
            <option value="evil">${t("Evil")}</option>
          </select>
        </label>
      </div>
      <div id="factionsFooter" class="totalLine">
        <div data-tip="${t("Organizations displayed")}" style="margin-left: 5px">
          ${t("Organizations")}:&nbsp;<span id="factionsFooterCount">${t("{{shown}} of {{total}}", { shown: 0, total: 0 })}</span>
        </div>
        <div data-tip="${t("Average Take 10 daily gp across displayed organizations")}" style="margin-left: 12px">
          ${t("Avg Take 10 / d")}:&nbsp;<span id="factionsFooterIncome">0</span>
        </div>
        <div data-tip="${t("Total branches")}" style="margin-left: 12px">
          ${t("Branches")}:&nbsp;<span id="factionsFooterOutposts">0</span>
        </div>
      </div>
      <div id="factionsBottom" class="editorToolbar">
        <button id="factionsRefresh" data-tip="${t("Refresh")}" class="icon-cw"></button>
        <button id="regenerateFactionsButton" data-tip="${t("Regenerate all procedural organizations")}" class="icon-retweet"></button>
        <button id="exportFactionsCsv" data-tip="${t("Save data as a CSV file")}" class="icon-download"></button>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML("beforeend", editorHtml);
  initColumnVisibility({
    dialogId,
    columns,
    onUpdate: () => factionsTable.refresh()
  });
  bindColumnSorting(dialogId, factionsTable.reset);

  ensureEl<HTMLInputElement>("factionsSearch").addEventListener("input", function () {
    filterState.search = this.value;
    factionsTable.refresh();
  });

  ensureEl<HTMLSelectElement>("factionsCategoryFilter").addEventListener("change", function () {
    filterState.category = this.value;
    factionsTable.refresh();
  });

  ensureEl<HTMLSelectElement>("factionsAllegianceFilter").addEventListener("change", function () {
    filterState.allegiance = this.value;
    factionsTable.refresh();
  });

  ensureEl<HTMLSelectElement>("factionsAlignmentFilter").addEventListener("change", function () {
    filterState.alignment = this.value;
    factionsTable.refresh();
  });

  ensureEl("factionsRefresh").addEventListener("click", () => {
    updateFilters();
    factionsTable.reset();
  });
  ensureEl("createFactionButton").addEventListener("click", createFactionFromForm);
  ensureEl("regenerateFactionsButton").addEventListener("click", regenerateAllFactions);
  ensureEl("exportFactionsCsv").addEventListener("click", exportCsv);

  const rowsBody = ensureEl("factionsRows");
  rowsBody.addEventListener("click", handleTableClick);
  rowsBody.addEventListener("change", handleTableChange);
}

function updateFilters(): void {
  ensureEl<HTMLInputElement>("factionsSearch").value = filterState.search;
  ensureEl<HTMLSelectElement>("factionsCategoryFilter").value = filterState.category;
  ensureEl<HTMLSelectElement>("factionsAllegianceFilter").value = filterState.allegiance;
  ensureEl<HTMLSelectElement>("factionsAlignmentFilter").value = filterState.alignment;
}

function renderFactionsPage(view: TableView<Faction>): void {
  const container = findEl("factionsRows");
  if (!container) return;

  const totalOutposts = view.all.reduce((sum, f) => sum + (f.outposts?.length ?? 0), 0);
  const validCount = pack.factions?.filter(f => f && f.i > 0 && !f.removed).length ?? view.all.length;
  const breakdowns = view.all.map(faction => ({ faction, breakdown: Living.getFactionYieldBreakdown(faction) }));
  const avgIncome = breakdowns.length
    ? breakdowns.reduce((sum, entry) => sum + entry.breakdown.dailyIncome, 0) / breakdowns.length
    : 0;

  ensureEl("factionsFooterCount").innerHTML = t("{{shown}} of {{total}}", {
    shown: view.all.length,
    total: validCount
  });
  ensureEl("factionsFooterIncome").textContent = formatPrice(avgIncome);
  ensureEl("factionsFooterOutposts").textContent = String(totalOutposts);

  const categories: FactionCategory[] = [
    "commercial",
    "adventuring",
    "underworld",
    "religious",
    "political",
    "martial"
  ];
  const allegiances: FactionAllegiance[] = ["state_arm", "chartered", "autonomous", "clandestine", "hostile"];
  const alignments = ALIGNMENTS;

  const rows = view.rows
    .map(f => {
      syncFactionState(f);
      const hqName = f.hq.burgId
        ? (pack.burgs?.[f.hq.burgId]?.name ?? `Burg ${f.hq.burgId}`)
        : f.hq.markerId !== undefined
          ? ((pack.markers?.[f.hq.markerId] as { legend?: string; name?: string } | undefined)?.legend ??
            pack.markers?.[f.hq.markerId]?.name ??
            `Marker ${f.hq.markerId}`)
          : `Cell ${f.hq.cell}`;

      const catOptions = categories
        .map(
          c =>
            `<option value="${c}" ${f.category === c ? "selected" : ""}>${escapeHtml(factionCategoryLabel(c))}</option>`
        )
        .join("");
      const allgOptions = allegiances
        .map(a => `<option value="${a}" ${f.allegiance === a ? "selected" : ""}>${capitalize(a)}</option>`)
        .join("");
      const alignmentOptions = alignments
        .map(a => `<option value="${a}" ${f.alignment === a ? "selected" : ""}>${capitalize(a)}</option>`)
        .join("");

      const breakdown = Living.getFactionYieldBreakdown(f);
      const gp = f.capital?.gp ?? f.treasury ?? 0;
      const corruptionPct = Math.round(breakdown.corruption);
      const stabilityPct = Math.round(breakdown.stability * 100);
      const note = f.note?.replace(/\s+/g, " ").trim();
      const noteExcerpt = note ? ` — ${note.slice(0, 60)}${note.length > 60 ? "…" : ""}` : "";

      return /* html */ `
      <div id="factionRow-${f.i}" class="states" data-id="${f.i}">
        <div data-col="locate" class="pointer icon-dot-circled" data-action="locate" data-tip="${t("Locate HQ on map")}"></div>
        <fill-box fill="${f.color}" data-col="color" data-action="color" data-tip="${t("Change color")}"></fill-box>
        <input class="name" value="${escapeHtml(f.name)}" data-col="name" data-action="rename" data-tip="${t("Click to rename")}" />
        <span data-col="icon" class="pointer" data-action="icon" data-tip="${t("Change icon")}" style="text-align: center; font-size: 1.1em;">${f.icon || "⚔️"}</span>
        <select data-col="category" data-action="category">${catOptions}</select>
        <select data-col="allegiance" data-action="allegiance">${allgOptions}</select>
        <select data-col="alignment" data-action="alignment">${alignmentOptions}</select>
        <span data-col="hq" class="pointer" data-action="locate" data-tip="${t("Click to zoom to HQ")}${escapeHtml(noteExcerpt)}" style="text-decoration: underline;">${escapeHtml(hqName)}</span>
        <span data-col="outposts" class="badge pointer" data-action="outposts" data-tip="${t("Click to manage branches, teams and buildings")}">${f.outposts?.length || 0}</span>
        <select data-col="scale" data-action="scale" data-tip="${t("Multiplier for staff, buildings and gp")}">${FACTION_SCALES.map(step => `<option value="${step}" ${step === breakdown.scale ? "selected" : ""}>${step}×</option>`).join("")}</select>
        <span data-col="headcount" style="text-align: center;" data-tip="${t("Scaled personnel ({{scale}}×) across {{n}} buildings", { scale: breakdown.scale, n: breakdown.buildingCount })}">${breakdown.headcount}</span>
        <span data-col="buildings" style="text-align: center;">${breakdown.buildingCount}</span>
        <span data-col="rooms" style="text-align: center;">${breakdown.roomCount}</span>
        <span data-col="capitalGp" style="text-align: center;">${formatPrice(gp)}</span>
        <span data-col="income" class="${breakdown.dailyIncome >= 0 ? "positive" : "negative"}" style="text-align: center;">${formatPrice(breakdown.dailyIncome)}</span>
        <span data-col="corruption" style="text-align: center;"><input type="number" class="factionCorruptionInput" data-action="corruption" min="0" max="100" step="1" value="${corruptionPct}" style="width: 3.4em; text-align: right;" />%</span>
        <span data-col="stability" class="${stabilityTone(stabilityPct)}" style="text-align: center;"><input type="number" class="factionStabilityInput" data-action="stability" min="0" max="100" step="1" value="${stabilityPct}" style="width: 3.4em; text-align: right;" />%</span>
        <div data-col="details" class="pointer icon-pencil" data-action="details" data-tip="${t("Manage branches, teams and buildings")}"></div>
        <div data-col="remove" class="pointer icon-trash" data-action="remove" data-tip="${t("Remove faction")}"></div>
      </div>
    `;
    })
    .join("");

  container.innerHTML = rows;
  renderEditorPagination(ensureEl("factionsFooter"), view, factionsTable.goto);
}

function handleTableClick(event: MouseEvent): void {
  const target = (event.target as HTMLElement)?.closest<HTMLElement>("[data-action]");
  if (!target) return;

  const row = target.closest<HTMLElement>("[data-id]");
  const id = Number(row?.dataset.id);
  if (!id || !pack.factions?.[id]) return;
  const faction = pack.factions[id];
  const action = target.dataset.action;

  if (action === "locate") {
    zoomToFaction(faction);
  } else if (action === "color") {
    const current = (target as FillBoxElement).fill || faction.color;
    void Controllers.ColorPicker.open(current, newColor => {
      faction.color = newColor;
      (target as FillBoxElement).fill = newColor;
      Layers.draw("factions");
    });
  } else if (action === "icon") {
    void Controllers.IconPicker.open({
      current: faction.icon || "⚔️",
      onPick: newIcon => {
        if (newIcon) {
          faction.icon = newIcon;
          target.textContent = newIcon;
          Layers.draw("factions");
        }
      }
    });
  } else if (action === "outposts" || action === "details") {
    openOutpostsDialog(faction.i);
  } else if (action === "remove") {
    Dialog.confirm({
      message: `${t("Are you sure you want to remove")} ${faction.name}?`,
      onConfirm: () => {
        Factions.remove(faction.i);
        Layers.draw("factions");
        factionsTable.refresh();
      }
    });
  }
}

function handleTableChange(event: Event): void {
  const target = event.target as HTMLElement;
  const row = target.closest<HTMLElement>("[data-id]");
  const id = Number(row?.dataset.id);
  if (!id || !pack.factions?.[id]) return;
  const faction = pack.factions[id];
  const action = target.dataset.action;

  if (action === "rename") {
    const val = (target as HTMLInputElement).value.trim();
    if (val) {
      faction.name = val;
      Layers.draw("factions");
    }
  } else if (action === "category") {
    faction.category = (target as HTMLSelectElement).value as FactionCategory;
    Layers.draw("factions");
  } else if (action === "allegiance") {
    faction.allegiance = (target as HTMLSelectElement).value as FactionAllegiance;
    Layers.draw("factions");
  } else if (action === "alignment") {
    faction.alignment = (target as HTMLSelectElement).value as Alignment;
    Layers.draw("factions");
  } else if (action === "scale") {
    const scale = normalizeFactionScale((target as HTMLSelectElement).value);
    if (scale) {
      Factions.setScale(id, scale);
      Layers.draw("factions");
      factionsTable.refresh();
    }
  } else if (action === "corruption") {
    const val = Number((target as HTMLInputElement).value);
    Factions.setCorruption(id, val);
    factionsTable.refresh();
  } else if (action === "stability") {
    const val = Number((target as HTMLInputElement).value);
    Factions.setStability(id, val);
    factionsTable.refresh();
  }
}

function zoomToFaction(faction: Faction): void {
  if (faction.hq.burgId && pack.burgs?.[faction.hq.burgId]) {
    const b = pack.burgs[faction.hq.burgId];
    zoomTo(b.x, b.y, 6, 1400);
    return;
  }
  if (faction.hq.markerId !== undefined && pack.markers?.[faction.hq.markerId]) {
    const m = pack.markers[faction.hq.markerId];
    zoomTo(m.x, m.y, 6, 1400);
    return;
  }
  if (pack.cells?.p?.[faction.hq.cell]) {
    const [cx, cy] = pack.cells.p[faction.hq.cell];
    zoomTo(cx, cy, 6, 1400);
  }
}

function createFactionFromForm(): void {
  const nameInput = findEl<HTMLInputElement>("newFactionName");
  const typeSelect = findEl<HTMLSelectElement>("newFactionType");
  const hqSelect = findEl<HTMLSelectElement>("newFactionHq");
  const archetype = getFactionArchetype(typeSelect?.value ?? "") ?? getAllFactionArchetypes()[0];
  const burgId = Number(hqSelect?.value) || undefined;
  const burg = burgId ? pack.burgs?.[burgId] : undefined;
  const fallbackCell = pack.states?.find(state => state?.i && !state.removed)?.center ?? 0;
  const cell = burg?.cell ?? fallbackCell;

  const newFaction = Factions.add({
    name: nameInput?.value.trim() || t("New Organization"),
    category: archetype?.category ?? "commercial",
    type: archetype?.type ?? "merchant_consortium",
    allegiance: archetype?.defaultAllegiance ?? "autonomous",
    alignment: archetype?.defaultAlignment ?? "neutral",
    values: archetype ? [...archetype.defaultValues] : ["honor"],
    expansionScope: archetype?.defaultExpansionScope ?? "state",
    sovereignAmbition: archetype?.sovereignAmbition ?? false,
    stateForm: archetype?.stateForm,
    stateRosterId: archetype?.stateRosterId,
    hq: {
      cell,
      ...(burgId !== undefined ? { burgId } : {}),
      fortified: false,
      secrecy: 0
    },
    treasury: 150,
    influence: 30
  });

  Layers.draw("factions");
  factionsTable.refresh();
  open(newFaction.i);
}

function regenerateAllFactions(): void {
  Dialog.confirm({
    message: t("Regenerate all organizations? Custom organizations will be replaced with new procedural ones."),
    onConfirm: () => {
      Factions.generate();
      Layers.draw("factions");
      factionsTable.refresh();
    }
  });
}

function exportCsv(): void {
  const list = Factions.active();
  const rows = list.map(f => {
    syncFactionState(f);
    const b = Living.getFactionYieldBreakdown(f);
    const cap = f.capital ?? zeroCapitalPool();
    return [
      f.i,
      f.name,
      f.category,
      f.type,
      f.allegiance,
      f.alignment,
      f.hq.cell,
      f.hq.burgId ?? "",
      f.outposts?.length ?? 0,
      b.scale,
      b.headcount,
      b.buildingCount,
      b.roomCount,
      rn(cap.gp, 2),
      rn(cap.goods, 2),
      rn(cap.influence, 2),
      rn(cap.labor, 2),
      rn(cap.magic, 2),
      rn(b.dailyIncome, 2),
      rn(b.corruption),
      rn(b.stability * 100),
      f.color
    ];
  });
  Csv.download("Factions", CSV_COLUMNS, rows);
}

function renderDowntimeSummaryPanel(faction: Faction, breakdown: FactionYieldBreakdown): string {
  const cap = faction.capital ?? zeroCapitalPool();
  const dt = breakdown.downtime;
  const scale = breakdown.scale;
  const log = lastCheckLogs.get(faction.i);

  const earningsHtml = dt.earnings
    .map(entry => {
      const hasCheck = entry.modifier > 0;
      const take10 =
        entry.capitalType === "gp"
          ? formatPrice(entry.take10)
          : entry.take10 > 0
            ? `${entry.take10} (${formatPrice(entry.earnedCost)})`
            : "0";
      return `<div class="boBadge ${hasCheck ? "good" : ""}" style="display:inline-flex; gap:4px; align-items:center;">
        <strong>${escapeHtml(capitalLabel(entry.capitalType))}</strong>
        <span>+${entry.modifier}</span>
        <span class="muted">· T10: ${take10}</span>
      </div>`;
    })
    .join("");

  return `<div class="boCard" id="pfDowntimePanel" style="margin-bottom: 10px;">
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
      <div class="boIncomeTitle" style="margin:0;">${t("Pathfinder 1e Downtime")} (${scale}×)</div>
      <div style="display:flex; gap:6px; align-items:center;">
        <button type="button" class="btn pfTake10DayBtn" data-tip="${t("Resolve a Downtime day taking 10 on all earnings checks and paying manager wages")}">▶ ${t("Take 10 Day")}</button>
        <button type="button" class="btn pfRollDayBtn" data-tip="${t("Roll d20 on all earnings checks for one Downtime day and update capitals")}">🎲 ${t("Roll Day")}</button>
      </div>
    </div>
    <div class="boTreasuryRow" style="margin-bottom: 6px; flex-wrap: wrap;">
      ${CAPITAL_TYPES.map(
        tp =>
          `<label>${escapeHtml(capitalLabel(tp))} <input type="number" class="pfCapInput" data-cap="${tp}" value="${rn(cap[tp] ?? 0, 2)}" step="${tp === "gp" ? "1" : "1"}" style="width: 5.5em; text-align: right;" /></label>`
      ).join("")}
    </div>
    <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-bottom:4px;">
      ${earningsHtml}
      <span class="boBadge" style="margin-left:auto;">${t("Wages")}: ${formatPrice(dt.dailyManagerWageGp)}/d</span>
      <span class="boBadge ${dt.netTake10GpPerDay >= 0 ? "good" : "bad"}">${t("Net Take 10")}: ${formatPrice(dt.netTake10GpPerDay)}/d</span>
    </div>
    <div id="pfDayLog" class="muted" style="font-size: 0.85em; min-height: 1.2em;">${log ? escapeHtml(log) : t("Take 10 Day or Roll Day to resolve daily checks into Capitals.")}</div>
  </div>`;
}

/** Open the outposts, teams, and buildings dialog for a single organization. */
export function openOutpostsDialog(factionId: number, activeTab: "outposts" | "crews" = "outposts"): void {
  const faction = pack.factions?.[factionId];
  if (!faction) return;

  syncFactionState(faction);
  const breakdown = Living.getFactionYieldBreakdown(faction);

  const dialogDomId = "factionOutpostsDialog";
  Dialog.destroy(dialogDomId);

  let currentTab = activeTab;

  const scale = breakdown.scale;
  const scaleWords = FACTION_SCALE_WORDS[scale];
  const buildingWord = scaleLabel(`building_${scale}`, t(scaleWords.building));
  const buildingsWord = scaleLabel(`buildings_${scale}`, t(scaleWords.buildings));

  const hqBurg = faction.hq.burgId ? pack.burgs?.[faction.hq.burgId] : null;
  const hqName = hqBurg?.name ?? (faction.hq.markerId ? `Marker ${faction.hq.markerId}` : `Cell ${faction.hq.cell}`);

  const burgOptions = (pack.burgs ?? [])
    .filter(b => b?.i && !b.removed && b.i !== faction.hq.burgId && !faction.outposts.some(o => o.burgId === b.i))
    .map(b => `<option value="${b.i}">${escapeHtml(b.name ?? "")} (Pop: ${b.population || 0})</option>`)
    .join("");

  const nodeBurgNameHtml = (node: FactionHq | FactionOutpost, name: string): string => {
    const tipText = isAstralView() ? t("Click to open the System Editor") : t("Click to open the Burg Editor");
    return node.burgId
      ? `<span class="openBurgBtn pointer" data-burg="${node.burgId}" data-tip="${tipText}" style="text-decoration: underline;">${escapeHtml(name)}</span>`
      : escapeHtml(name);
  };

  const renderSiteRow = (node: FactionHq | FactionOutpost, key: string, label: string, isHq: boolean, idx?: number) => {
    const buildings = nodeBuildings(node);
    const buildingSummary = buildings.length ? `${buildings.length} (${buildings.map(b => b.name).join(", ")})` : "—";
    const headcount = siteHeadcount(node, scale);
    const managerCount = (node.managers?.length ?? 0) + buildings.reduce((s, b) => s + (b.managers?.length ?? 0), 0);
    return /* html */ `
      <div class="states" style="${isHq ? "background: rgba(255, 255, 255, 0.03);" : ""}">
        <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${isHq ? "⭐ " : ""}<b>${nodeBurgNameHtml(node, label)}</b></div>
        <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(buildingSummary)}">${escapeHtml(buildingSummary)}</div>
        <div style="justify-content: center; text-align: center;">👥 ${headcount} (${node.teams?.length ?? 0})</div>
        <div style="justify-content: center; text-align: center;">👔 ${managerCount}</div>
        <div style="justify-content: center; text-align: center;">
          <button type="button" class="boTogglePill broken togglePillagedBtn" data-node="${key}">${node.pillaged ? t("Pillaged") : t("Active")}</button>
        </div>
        <div style="justify-content: flex-end; text-align: right; white-space: nowrap;">
          ${isHq ? "" : `<button type="button" class="btn icon-trash removeOutpostBtn" data-index="${idx}" data-tip="${t("Remove branch")}"></button>`}
        </div>
      </div>
    `;
  };

  const locationsTableRows =
    renderSiteRow(faction.hq, "hq", hqName, true) +
    faction.outposts
      .map((op, idx) =>
        renderSiteRow(op, `outpost:${idx}`, pack.burgs?.[op.burgId]?.name ?? `Burg ${op.burgId}`, false, idx)
      )
      .join("");

  const pfTeamsList = Object.values(PF_TEAMS_CATALOG).filter(team => !team.hidden);
  const pfBuildingsList = Object.values(PF_BUILDINGS_CATALOG);
  const pfManagersList = Object.values(PF_MANAGERS_CATALOG);

  const pfNodeEntries = [
    { node: faction.hq as FactionHq | FactionOutpost, key: "hq", label: `⭐ ${hqName} (HQ)`, isHq: true },
    ...faction.outposts.map((node, index) => ({
      node: node as FactionHq | FactionOutpost,
      key: `outpost:${index}`,
      label: pack.burgs?.[node.burgId]?.name ?? `${t("Branch")} ${index + 1}`,
      isHq: false
    }))
  ].filter(entry => !entry.node.pillaged);

  const nodeOptions = (selectedKey: string) =>
    pfNodeEntries
      .map(
        entry =>
          `<option value="${entry.key}" ${entry.key === selectedKey ? "selected" : ""}>${escapeHtml(entry.label)}</option>`
      )
      .join("");

  const teamRows = pfNodeEntries
    .flatMap(({ node, key }) =>
      (node.teams ?? []).map(team => {
        const def = getPfTeam(team.teamId);
        if (!def) return "";
        const count = team.count ?? 1;
        const outOpts = [
          ...def.earningsTypes.map(
            type =>
              `<option value="${type}" ${!team.private && team.targetCapital === type ? "selected" : ""}>${escapeHtml(capitalLabel(type))}</option>`
          ),
          `<option value="internal" ${team.private ? "selected" : ""}>${t("Internal")}</option>`
        ].join("");
        const hasBuilding = nodeBuildings(node).length > 0;
        return `<div class="states" data-team-id="${escapeHtml(team.id)}">
          <div data-col="team"><select class="pfTeamTypeSelect" data-node="${key}" data-team-id="${escapeHtml(team.id)}">${pfTeamsList
            .map(
              tm =>
                `<option value="${tm.id}" ${tm.id === team.teamId ? "selected" : ""}>${escapeHtml(teamName(tm.id, tm.name))} (${tm.sizePeople})</option>`
            )
            .join("")}</select></div>
          <div data-col="location"><select class="pfTeamNodeSelect" data-node="${key}" data-team-id="${escapeHtml(team.id)}">${nodeOptions(key)}</select></div>
          <div data-col="count"><input type="number" class="pfTeamCountInput" data-node="${key}" data-team-id="${escapeHtml(team.id)}" min="1" step="1" value="${count}" style="text-align: center;" /></div>
          <div data-col="size" style="justify-content: center; text-align: center;">${def.sizePeople * scale * count}</div>
          <div data-col="output"><select class="pfTeamCapitalSelect" data-node="${key}" data-team-id="${escapeHtml(team.id)}">${outOpts}</select></div>
          <div data-col="bonus" style="justify-content: center; text-align: center;">+${bldBonus(def.earningsBonus, hasBuilding)}</div>
          <div data-col="actions" style="justify-content: flex-end;"><button type="button" class="icon-trash pfRemoveTeamBtn" data-node="${key}" data-team-id="${escapeHtml(team.id)}"></button></div>
        </div>`;
      })
    )
    .join("");

  const buildingRows = pfNodeEntries
    .flatMap(({ node, key }) =>
      nodeBuildings(node).map(bld => {
        const bldCost = buildingCreateCost(bld, scale);
        return `<div class="states" data-building-node="${key}" data-building-id="${escapeHtml(bld.id)}">
          <div data-col="building">
            <button type="button" class="pfEditBuildingBtn" data-node="${key}" data-building-id="${escapeHtml(bld.id)}" style="background:none;border:0;padding:0;text-align:left;cursor:pointer;font-weight:600;color:var(--ac-accent, #38bdf8);">${escapeHtml(bld.name)}</button>
          </div>
          <div data-col="location"><select class="pfBuildingNodeSelect" data-node="${key}" data-building-id="${escapeHtml(bld.id)}">${nodeOptions(key)}</select></div>
          <div data-col="type"><select class="pfSwapBuildingSelect" data-node="${key}" data-building-id="${escapeHtml(bld.id)}">
            <option value="">${t("Custom / Template...")}</option>
            ${pfBuildingsList
              .map(
                b =>
                  `<option value="${b.id}" ${bld.templateId === b.id ? "selected" : ""}>${escapeHtml(buildingName(b.id, b.name))}</option>`
              )
              .join("")}
          </select></div>
          <div data-col="value">${formatPrice(bldCost.gp)}</div>
          <div data-col="rooms">
            <button type="button" class="pfEditBuildingBtn" data-node="${key}" data-building-id="${escapeHtml(bld.id)}" data-tip="${t("Edit rooms")}">${bld.rooms.length}</button>
          </div>
          <div data-col="actions">
            <button type="button" class="icon-trash pfRemoveBuildingBtn" data-node="${key}" data-building-id="${escapeHtml(bld.id)}" data-tip="${t("Remove building")}"></button>
          </div>
        </div>`;
      })
    )
    .join("");

  const allBuildingsForMgr = pfNodeEntries.flatMap(entry => nodeBuildings(entry.node).map(bld => ({ entry, bld })));
  const managerEntries: {
    targetLabel: string;
    kind: "node" | "building";
    nodeKey: string;
    buildingId?: string;
    mgr: NonNullable<FactionHq["managers"]>[number];
  }[] = [];
  for (const entry of pfNodeEntries) {
    for (const mgr of entry.node.managers ?? []) {
      managerEntries.push({ targetLabel: entry.label, kind: "node", nodeKey: entry.key, mgr });
    }
    for (const bld of nodeBuildings(entry.node)) {
      for (const mgr of bld.managers ?? []) {
        managerEntries.push({
          targetLabel: `${entry.label} · ${bld.name}`,
          kind: "building",
          nodeKey: entry.key,
          buildingId: bld.id,
          mgr
        });
      }
    }
  }

  const managerTargetOptions = [
    ...pfNodeEntries.map(entry => `<option value="node|${entry.key}">${escapeHtml(entry.label)}</option>`),
    ...allBuildingsForMgr.map(
      ({ entry, bld }) =>
        `<option value="building|${entry.key}|${escapeHtml(bld.id)}">${escapeHtml(`${entry.label} · ${bld.name}`)}</option>`
    )
  ].join("");

  const managersHtml = `<div class="boManagersCard">
    <div class="boIncomeTitle">${t("Managers")}</div>
    <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:6px;">
      ${
        managerEntries.length
          ? managerEntries
              .map(({ targetLabel, kind, nodeKey, buildingId, mgr }) => {
                const md = PF_MANAGERS_CATALOG[mgr.managerId];
                const charName =
                  typeof mgr.characterId === "number" ? pack.history?.figures?.[mgr.characterId]?.name : undefined;
                const wage = (mgr.wageGp ?? md?.wageGp ?? 0) * scale;
                const mgrTitle = md ? managerName(md.id, md.name) : mgr.managerId;
                return `<span class="boBadge ${mgr.active ? "good" : ""}">
                  <button type="button" class="pfToggleMgrBtn" data-mgr-kind="${kind}" data-node="${nodeKey}" ${buildingId ? `data-building-id="${escapeHtml(buildingId)}"` : ""} data-mgr-id="${escapeHtml(mgr.id)}" style="border:0;background:none;color:inherit;cursor:pointer;padding:0 2px;" data-tip="${t("Toggle active")}">${mgr.active ? "🛡️" : "⏸"}</button>
                  ${escapeHtml(mgrTitle)} (${escapeHtml(targetLabel)} · ${formatPrice(wage)}/d)${charName ? ` · ${escapeHtml(charName)}` : ""}
                  <button type="button" class="pfRemoveMgrBtn" data-mgr-kind="${kind}" data-node="${nodeKey}" ${buildingId ? `data-building-id="${escapeHtml(buildingId)}"` : ""} data-mgr-id="${escapeHtml(mgr.id)}" style="border:0;background:none;color:inherit;cursor:pointer;padding:0 2px;">×</button>
                </span>`;
              })
              .join("")
          : `<span class="muted">${t("No active managers (unmanaged attrition applies after 14 days)")}</span>`
      }
    </div>
    <div class="boQuickInline">
      <select class="pfAddMgrTarget">${managerTargetOptions}</select>
      <select class="pfAddMgrSelect">${pfManagersList.map(m => `<option value="${m.id}">${escapeHtml(managerName(m.id, m.name))} (${formatPrice(m.wageGp * scale)}/d)</option>`).join("")}</select>
      <button type="button" class="pfAddMgrBtn">${t("+ Manager")}</button>
    </div>
  </div>`;

  const renderHeaderBadges = (b: FactionYieldBreakdown) => {
    const corrPct = Math.round(b.corruption);
    const stabPct = Math.round(b.stability * 100);
    return /* html */ `
      <select class="factionScaleSelect" data-tip="${t("Multiplier for staff, buildings and gp")}" style="font-size: 0.9em; margin-right: 4px; padding: 0 2px;">
        ${FACTION_SCALES.map(step => `<option value="${step}" ${step === scale ? "selected" : ""}>${step}×</option>`).join("")}
      </select>
      <span class="badge" style="margin-right: 4px;">${escapeHtml(factionCategoryLabel(faction.category))}</span>
      <span class="badge" style="margin-right: 4px;">${capitalize(faction.allegiance)}</span>
      <span class="badge" style="margin-right: 4px;">👥 ${b.headcount} ${t("staff")}</span>
      <span class="badge" style="margin-right: 4px;">🏢 ${b.buildingCount} ${escapeHtml(buildingsWord)} · ${b.roomCount} ${t("rooms")}</span>
      <span class="badge" style="margin-right: 4px;">${b.downtime.attritionStatus === "protected" ? `🛡️ ${t("Protected")}` : `⚠ ${t("Unmanaged")}`}</span>
      <span class="badge" style="margin-right: 4px;" data-tip="${t("User-tracked internal corruption (%)")}">
        ${t("Corruption")}: <input type="number" class="factionCorruptionInput" min="0" max="100" step="1" value="${corrPct}" style="width: 3.2em; text-align: right;" />%
      </span>
      <span class="badge" data-tip="${t("User-tracked organizational stability (%)")}">
        ${t("Stability")}: <input type="number" class="factionStabilityInput" min="0" max="100" step="1" value="${stabPct}" style="width: 3.2em; text-align: right;" />%
      </span>
    `;
  };

  const markup = /* html */ `
    <div id="${dialogDomId}" class="dialog stable editorDialog" style="width: 100%; min-width: 960px; max-width: 95vw; max-height: 82vh; overflow-y: auto; overflow-x: hidden;">
      <style>
        #${dialogDomId} .dialogTabs {
          display: flex;
          gap: 4px;
          border-bottom: 2px solid var(--ac-border, rgba(0, 0, 0, 0.1));
          margin-bottom: 12px;
          padding: 0 4px;
        }
        #${dialogDomId} .tabBtn {
          padding: 6px 14px;
          cursor: pointer;
          border: 1px solid transparent;
          border-bottom: none;
          border-radius: 4px 4px 0 0;
          background: none;
          font-size: 0.95em;
          color: inherit;
          margin-bottom: -2px;
        }
        #${dialogDomId} .tabBtn.active {
          font-weight: bold;
          background-color: var(--ac-raised, rgba(94, 79, 162, 0.12));
          border-color: var(--ac-border, rgba(94, 79, 162, 0.4));
          border-bottom: 2px solid var(--ac-accent, #5e4fa2);
          color: var(--ac-accent, #5e4fa2);
        }
        #${dialogDomId} .table .header,
        #${dialogDomId} .table .states {
          column-gap: 0.6em;
          padding: 0.25em 0.45em;
        }
        #${dialogDomId} .table .header > div,
        #${dialogDomId} .table .states > div {
          min-width: 0;
        }
        #${dialogDomId} .table .states select,
        #${dialogDomId} .table .states input {
          width: 100%;
          min-width: 0;
          box-sizing: border-box;
        }
        #${dialogDomId} .table > .states:nth-child(even) {
          background-image: none;
          background-color: var(--ac-well-soft, rgba(0, 0, 0, 0.04));
        }
        #${dialogDomId} .table > .states:nth-child(odd) {
          background-image: none;
          background-color: transparent;
        }
      </style>

      <div style="font-size: 1.1em; font-weight: bold; margin-bottom: 4px;">
        <span style="color: ${faction.color};">${faction.icon || "⚔️"}</span> ${escapeHtml(faction.name)}
      </div>
      <div id="factionHeaderBadges" style="font-size: 0.9em; opacity: 0.95; margin-bottom: 8px; display:flex; flex-wrap:wrap; gap:4px; align-items:center;">
        ${renderHeaderBadges(breakdown)}
      </div>

      ${renderDowntimeSummaryPanel(faction, breakdown)}

      <div class="dialogTabs">
        <button type="button" class="tabBtn ${activeTab === "outposts" ? "active" : ""}" data-tab="outposts">
          🏛️ ${t("HQ & Branches")} (${1 + faction.outposts.length})
        </button>
        <button type="button" class="tabBtn ${activeTab === "crews" ? "active" : ""}" data-tab="crews">
          👥 ${escapeHtml(buildingsWord)} & ${t("Teams")} (${breakdown.buildingCount})
        </button>
      </div>

      <div class="tabPanel" data-panel="outposts" style="display: ${activeTab === "outposts" ? "block" : "none"}; width: 0; min-width: 100%; margin-bottom: 12px;">
        <div id="outpostsTable" class="table" style="--table-columns: repeat(5, minmax(8em, 1fr)) 2.5em; width: 0; min-width: 100%;">
          <div class="header">
            <div>${isAstralView() ? t("System") : t("Burg")}</div>
            <div>${escapeHtml(buildingsWord)}</div>
            <div style="justify-content: center; text-align: center;">${t("Teams")}</div>
            <div style="justify-content: center; text-align: center;">${t("Managers")}</div>
            <div style="justify-content: center; text-align: center;">${t("Status")}</div>
            <div></div>
          </div>
          ${locationsTableRows}
        </div>
        <div style="width: 0; min-width: 100%; display: flex; gap: 4px; margin-top: 6px;">
          <select id="newOutpostBurgSelect" style="flex-grow: 1;">${burgOptions}</select>
          <button id="addOutpostBtn" class="btn">${t("+ Branch")}</button>
        </div>
      </div>

      <div class="tabPanel" data-panel="crews" style="display: ${activeTab === "crews" ? "block" : "none"}; width: 0; min-width: 100%; margin-bottom: 12px;">
        <div class="boCard">
          <div class="boIncomeTitle">${t("Teams")}</div>
          <div id="pfTeamsTable" class="table" style="--table-columns: repeat(6, minmax(7.5em, 1fr)) 2.5em;">
            <div class="header">
              <div data-col="team"><span>${t("Team")}</span></div>
              <div data-col="location"><span>${t("Site")}</span></div>
              <div data-col="count" style="justify-content: center;"><span>${t("Count")}</span></div>
              <div data-col="size" style="justify-content: center;"><span>${t("Staff")}</span></div>
              <div data-col="output"><span>${t("Output")}</span></div>
              <div data-col="bonus" style="justify-content: center;"><span>${t("Bonus")}</span></div>
              <div data-col="actions"></div>
            </div>
            ${teamRows || `<div class="boEmpty">${t("No teams")}</div>`}
          </div>
          <div class="boQuickInline">
            <select id="pfAddTeamSelect">${pfTeamsList.map(tm => `<option value="${tm.id}">${escapeHtml(teamName(tm.id, tm.name))} (${tm.sizePeople})</option>`).join("")}</select>
            <select id="pfAddTeamNode">${pfNodeEntries.map(entry => `<option value="${entry.key}">${escapeHtml(entry.label)}</option>`).join("")}</select>
            <button type="button" class="pfAddTeamBtn">${t("+ Team")}</button>
          </div>
        </div>

        <div class="boCard">
          <div class="boIncomeTitle">${escapeHtml(buildingsWord)}</div>
          <div id="pfBuildingsTable" class="table" style="--table-columns: repeat(5, minmax(8em, 1fr)) 2.5em;">
            <div class="header">
              <div data-col="building"><span>${escapeHtml(buildingWord)}</span></div>
              <div data-col="location"><span>${t("Site")}</span></div>
              <div data-col="type"><span>${t("Template")}</span></div>
              <div data-col="value"><span>${t("Cost")}</span></div>
              <div data-col="rooms"><span>${t("Rooms")}</span></div>
              <div data-col="actions"></div>
            </div>
            ${buildingRows || `<div class="boEmpty">${t("No buildings")}</div>`}
          </div>
          <div class="boQuickInline">
            <select id="pfAddBuildingTemplateSelect">
              <option value="">${t("Empty {{item}}", { item: buildingWord })}</option>
              ${pfBuildingsList.map(b => `<option value="${b.id}">${escapeHtml(buildingName(b.id, b.name))}</option>`).join("")}
            </select>
            <select id="pfAddBuildingNode">${pfNodeEntries.map(entry => `<option value="${entry.key}">${escapeHtml(entry.label)}</option>`).join("")}</select>
            <button type="button" class="pfAddBuildingBtn">${t("+ {{item}}", { item: buildingWord })}</button>
          </div>
        </div>

        ${managersHtml}
      </div>

      <div style="width: 0; min-width: 100%; margin-top: 4px;">
        <textarea id="factionNotesInput" placeholder="${t("Free-hand notes about this organization")}" style="width: 100%; min-height: 3.4em; resize: vertical;">${escapeHtml(faction.note ?? "")}</textarea>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML("beforeend", markup);

  Dialog.open(dialogDomId, {
    title: `${t("Manage Organization")} - ${faction.name}`,
    width: "auto",
    minWidth: 960,
    maxWidth: Math.round((window.innerWidth || 1200) * 0.95),
    maxHeight: Math.round((window.innerHeight || 800) * 0.85),
    resizable: true,
    position: { my: "center", at: "center", of: window },
    onClose: () => Dialog.destroy(dialogDomId)
  });

  const resolvePfNode = (key?: string): FactionHq | FactionOutpost | undefined =>
    key === "hq" ? faction.hq : key?.startsWith("outpost:") ? faction.outposts[Number(key.split(":")[1])] : undefined;

  const findBuildingAt = (
    node: FactionHq | FactionOutpost | undefined,
    buildingId?: string
  ): BurgBuilding | undefined => {
    if (!node || !buildingId) return undefined;
    return nodeBuildings(node).find(b => b.id === buildingId);
  };

  const reopenPf = () => {
    syncFactionState(faction);
    Layers.draw("factions");
    openOutpostsDialog(factionId, currentTab);
    factionsTable.refresh();
  };

  const dlg = ensureEl(dialogDomId);

  dlg?.querySelectorAll<HTMLElement>(".openBurgBtn").forEach(element => {
    element.addEventListener("click", () => {
      const burgId = Number(element.dataset.burg);
      if (!burgId) return;
      if (isAstralView()) void Controllers.AstralSystemEditor.open(burgId);
      else void Controllers.BurgEditor.open(burgId);
    });
  });

  findEl<HTMLTextAreaElement>("factionNotesInput")?.addEventListener("input", event => {
    faction.note = (event.target as HTMLTextAreaElement).value;
  });

  dlg?.addEventListener("change", event => {
    const target = event.target as HTMLElement;
    if (target.classList.contains("factionScaleSelect")) {
      const nextScale = normalizeFactionScale((target as HTMLSelectElement).value);
      if (nextScale) {
        Factions.setScale(factionId, nextScale);
        reopenPf();
      }
      return;
    }
    if (target.classList.contains("factionCorruptionInput")) {
      Factions.setCorruption(factionId, Number((target as HTMLInputElement).value));
      reopenPf();
      return;
    }
    if (target.classList.contains("factionStabilityInput")) {
      Factions.setStability(factionId, Number((target as HTMLInputElement).value));
      reopenPf();
      return;
    }
    if (target.classList.contains("pfCapInput")) {
      const tp = target.dataset.cap as keyof NonNullable<Faction["capital"]> | undefined;
      const val = (target as HTMLInputElement).valueAsNumber;
      if (tp && Number.isFinite(val)) {
        faction.capital ??= zeroCapitalPool();
        faction.capital[tp] = val;
        if (tp === "gp") faction.treasury = val;
        factionsTable.refresh();
      }
      return;
    }
    if (target.classList.contains("pfSwapBuildingSelect")) {
      const select = target as HTMLSelectElement;
      const node = resolvePfNode(select.dataset.node);
      const bld = findBuildingAt(node, select.dataset.buildingId);
      const tpl = select.value ? getPfBuilding(select.value) : undefined;
      if (node && bld && tpl) {
        bld.name = buildingName(tpl.id, tpl.name);
        bld.templateId = tpl.id;
        bld.rooms = [];
        bld.roomsSeeded = true;
        for (const r of tpl.rooms) {
          for (let k = 0; k < r.count; k++) bld.rooms.push(createRoomInstance(bld.rooms, r.roomId, r));
        }
        reopenPf();
      }
      return;
    }
    if (target.classList.contains("pfTeamTypeSelect")) {
      const select = target as HTMLSelectElement;
      const node = resolvePfNode(select.dataset.node);
      const team = node?.teams?.find(item => item.id === select.dataset.teamId);
      const def = getPfTeam(select.value);
      if (team && def) {
        team.teamId = def.id;
        team.targetCapital = def.earningsTypes.includes(team.targetCapital as never)
          ? team.targetCapital
          : ((def.earningsTypes[0] ?? "gp") as typeof team.targetCapital);
        reopenPf();
      }
      return;
    }
    if (target.classList.contains("pfTeamCapitalSelect")) {
      const select = target as HTMLSelectElement;
      const node = resolvePfNode(select.dataset.node);
      const team = node?.teams?.find(item => item.id === select.dataset.teamId);
      if (team) {
        if (select.value === "internal") {
          team.private = true;
        } else {
          team.private = false;
          team.targetCapital = select.value as typeof team.targetCapital;
        }
        reopenPf();
      }
      return;
    }
    if (target.classList.contains("pfTeamNodeSelect")) {
      const select = target as HTMLSelectElement;
      const source = resolvePfNode(select.dataset.node);
      const targetNode = resolvePfNode(select.value);
      const team = source?.teams?.find(item => item.id === select.dataset.teamId);
      if (source && targetNode && team && source !== targetNode) {
        source.teams = (source.teams ?? []).filter(item => item.id !== team.id);
        targetNode.teams ??= [];
        targetNode.teams.push({
          ...createTeamInstance(targetNode.teams, team.teamId),
          targetCapital: team.targetCapital,
          count: team.count,
          ...(team.private ? { private: true } : {})
        });
        reopenPf();
      }
      return;
    }
    if (target.classList.contains("pfBuildingNodeSelect")) {
      const select = target as HTMLSelectElement;
      const source = resolvePfNode(select.dataset.node);
      const targetNode = resolvePfNode(select.value);
      const bldId = select.dataset.buildingId;
      if (source && targetNode && bldId && source !== targetNode) {
        const srcList = nodeBuildings(source);
        const moving = srcList.find(b => b.id === bldId);
        if (!moving) return;
        source.buildings = srcList.filter(b => b.id !== bldId);
        source.building = source.buildings[0];
        const dstList = nodeBuildings(targetNode);
        dstList.push(moving);
        targetNode.buildings = dstList;
        targetNode.building = targetNode.buildings[0];
        reopenPf();
      }
      return;
    }
    if (target.classList.contains("pfTeamCountInput")) {
      const input = target as HTMLInputElement;
      const node = resolvePfNode(input.dataset.node);
      const team = node?.teams?.find(item => item.id === input.dataset.teamId);
      const count = Math.max(1, Math.round(input.valueAsNumber || 1));
      if (team) {
        team.count = count;
        reopenPf();
      }
    }
  });

  dlg?.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const actionBtn = target.closest<HTMLElement>(
      ".pfTake10DayBtn, .pfRollDayBtn, .togglePillagedBtn, .pfAddTeamBtn, .pfRemoveTeamBtn, .pfAddBuildingBtn, .pfRemoveBuildingBtn, .pfEditBuildingBtn, .pfAddMgrBtn, .pfRemoveMgrBtn, .pfToggleMgrBtn"
    );
    if (!actionBtn) return;

    if (actionBtn.classList.contains("pfTake10DayBtn") || actionBtn.classList.contains("pfRollDayBtn")) {
      const mode = actionBtn.classList.contains("pfTake10DayBtn") ? "take10" : "roll";
      const nextBreakdown = Living.getFactionYieldBreakdown(faction);
      faction.capital ??= zeroCapitalPool();
      const outcome = resolveDowntimeDay(nextBreakdown.downtime, faction.capital, mode, nextBreakdown.scale);
      faction.treasury = faction.capital.gp;
      lastCheckLogs.set(faction.i, formatCheckResults(mode, outcome, nextBreakdown.scale));
      reopenPf();
      return;
    }

    if (actionBtn.classList.contains("togglePillagedBtn")) {
      const node = resolvePfNode(actionBtn.dataset.node);
      if (node) {
        node.pillaged = !node.pillaged;
        reopenPf();
      }
      return;
    }

    if (actionBtn.classList.contains("pfAddTeamBtn")) {
      const key = ensureEl<HTMLSelectElement>("pfAddTeamNode")?.value;
      const node = resolvePfNode(key);
      const sel = ensureEl<HTMLSelectElement>("pfAddTeamSelect")?.value;
      if (node && sel) {
        node.teams ??= [];
        node.teams.push(createTeamInstance(node.teams, sel));
        reopenPf();
      }
      return;
    }

    if (actionBtn.classList.contains("pfRemoveTeamBtn")) {
      const node = resolvePfNode(actionBtn.dataset.node);
      const tid = actionBtn.dataset.teamId;
      if (node?.teams && tid) {
        node.teams = node.teams.filter(tm => tm.id !== tid);
        reopenPf();
      }
      return;
    }

    if (actionBtn.classList.contains("pfAddBuildingBtn")) {
      const key = ensureEl<HTMLSelectElement>("pfAddBuildingNode")?.value;
      const node = resolvePfNode(key);
      const tplId = ensureEl<HTMLSelectElement>("pfAddBuildingTemplateSelect")?.value;
      if (!node) return;
      const list = nodeBuildings(node);
      const tpl = tplId ? getPfBuilding(tplId) : undefined;
      const prefix = key === "hq" ? "hq-bld" : `op-bld-${node.burgId ?? node.cell}`;
      const newBld: BurgBuilding = {
        id: nextDowntimeId(prefix, list),
        name: tpl ? buildingName(tpl.id, tpl.name) : buildingWord,
        ...(tpl ? { templateId: tpl.id } : {}),
        rooms: [],
        roomsSeeded: true
      };
      if (tpl) {
        for (const r of tpl.rooms) {
          for (let k = 0; k < r.count; k++) newBld.rooms.push(createRoomInstance(newBld.rooms, r.roomId, r));
        }
      }
      list.push(newBld);
      node.buildings = list;
      node.building = list[0];
      reopenPf();
      return;
    }

    if (actionBtn.classList.contains("pfRemoveBuildingBtn")) {
      const node = resolvePfNode(actionBtn.dataset.node);
      const bldId = actionBtn.dataset.buildingId;
      if (node && bldId) {
        node.buildings = nodeBuildings(node).filter(b => b.id !== bldId);
        node.building = node.buildings[0];
        reopenPf();
      }
      return;
    }

    if (actionBtn.classList.contains("pfEditBuildingBtn")) {
      openFactionBuildingEditor(factionId, actionBtn.dataset.node, actionBtn.dataset.buildingId);
      return;
    }

    if (actionBtn.classList.contains("pfAddMgrBtn")) {
      const targetSpec = dlg.querySelector<HTMLSelectElement>(".pfAddMgrTarget")?.value ?? "node|hq";
      const sel = dlg.querySelector<HTMLSelectElement>(".pfAddMgrSelect")?.value;
      if (!sel) return;
      const [, nodeKey, bldId] = targetSpec.split("|");
      const node = resolvePfNode(nodeKey);
      if (!node) return;
      if (targetSpec.startsWith("building|")) {
        const bld = findBuildingAt(node, bldId);
        if (!bld) return;
        bld.managers ??= [];
        bld.managers.push({ id: nextDowntimeId("m", bld.managers), managerId: sel, active: true });
      } else {
        node.managers ??= [];
        node.managers.push({ id: nextDowntimeId("m", node.managers), managerId: sel, active: true });
      }
      reopenPf();
      return;
    }

    if (actionBtn.classList.contains("pfRemoveMgrBtn") || actionBtn.classList.contains("pfToggleMgrBtn")) {
      const node = resolvePfNode(actionBtn.dataset.node);
      const mid = actionBtn.dataset.mgrId;
      if (!node || !mid) return;
      const list =
        actionBtn.dataset.mgrKind === "building"
          ? findBuildingAt(node, actionBtn.dataset.buildingId)?.managers
          : node.managers;
      if (!list) return;
      if (actionBtn.classList.contains("pfToggleMgrBtn")) {
        const item = list.find(m => m.id === mid);
        if (item) item.active = !item.active;
      } else {
        const filtered = list.filter(m => m.id !== mid);
        if (actionBtn.dataset.mgrKind === "building") {
          const bld = findBuildingAt(node, actionBtn.dataset.buildingId);
          if (bld) bld.managers = filtered;
        } else {
          node.managers = filtered;
        }
      }
      reopenPf();
    }
  });

  dlg?.querySelectorAll(".tabBtn").forEach(btn => {
    btn.addEventListener("click", e => {
      const target = e.currentTarget as HTMLElement;
      const tab = target.dataset.tab as "outposts" | "crews";
      if (!tab) return;
      currentTab = tab;
      dlg.querySelectorAll(".tabBtn").forEach(b => {
        b.classList.remove("active");
      });
      target.classList.add("active");
      dlg.querySelectorAll(".tabPanel").forEach(p => {
        (p as HTMLElement).style.display = (p as HTMLElement).dataset.panel === tab ? "block" : "none";
      });
    });
  });

  ensureEl("addOutpostBtn")?.addEventListener("click", () => {
    const sel = ensureEl<HTMLSelectElement>("newOutpostBurgSelect");
    const burgId = Number(sel.value);
    if (burgId && pack.burgs?.[burgId]) {
      const b = pack.burgs[burgId];
      const newOutpost: FactionOutpost = {
        burgId,
        cell: b.cell,
        tier: 1,
        influence: 35,
        secrecy: faction.allegiance === "clandestine" ? 50 : 0,
        establishedYear: options?.map?.lore?.calendar?.year ?? 1000
      };
      faction.outposts.push(newOutpost);
      reopenPf();
    }
  });

  dlg?.querySelectorAll(".removeOutpostBtn").forEach(btn => {
    btn.addEventListener("click", e => {
      const idx = Number((e.currentTarget as HTMLElement).dataset.index);
      faction.outposts.splice(idx, 1);
      reopenPf();
    });
  });
}

const BUILDING_EDITOR_ID = "factionBuildingEditor";
const BUILDING_ROOM_COL_WIDTH = "9em";
const BUILDING_ROOM_COLUMNS: EditorColumn[] = [
  { key: "room", label: t("Rooms"), width: BUILDING_ROOM_COL_WIDTH },
  { key: "output", label: t("Output"), width: BUILDING_ROOM_COL_WIDTH },
  { key: "augments", label: t("Augments"), width: BUILDING_ROOM_COL_WIDTH },
  { key: "bonus", label: t("Bonus"), width: BUILDING_ROOM_COL_WIDTH },
  { key: "actions", width: "2.5em", permanent: true }
];

/** Edit one building's rooms; the main organization dialog stays open behind it. */
function openFactionBuildingEditor(factionId: number, nodeKey?: string, buildingId?: string): void {
  const faction = pack.factions?.[factionId];
  const node =
    nodeKey === "hq"
      ? faction?.hq
      : nodeKey?.startsWith("outpost:")
        ? faction?.outposts[Number(nodeKey.split(":")[1])]
        : undefined;
  const buildings = node ? nodeBuildings(node) : [];
  const building = (buildingId ? buildings.find(b => b.id === buildingId) : buildings[0]) ?? node?.building;
  if (!faction || !node || !building) return;

  const scale = normalizeFactionScale(faction.scale) ?? factionDowntimeMetrics(faction).scale;
  const words = FACTION_SCALE_WORDS[scale];
  const roomWord = scaleLabel(`room_${scale}`, t(words.room));
  const roomsWord = scaleLabel(`rooms_${scale}`, t(words.rooms));
  const buildingWord = scaleLabel(`building_${scale}`, t(words.building));
  const location =
    (node.burgId ? pack.burgs?.[node.burgId]?.name : undefined) ?? (nodeKey === "hq" ? t("HQ") : t("Branch"));
  const rooms = Object.values(PF_ROOMS_CATALOG).filter(room => !room.augmentation);

  const renderRows = () => {
    const table = findEl("pfBldTable");
    if (!table) return;
    table.querySelectorAll(":scope > .states").forEach(row => {
      row.remove();
    });
    const breakdown = computeBuildingBreakdown([], [building], building.id, scale);
    const rows = building.rooms
      .map(room => {
        const def = getPfRoom(room.roomId);
        if (!def) return "";
        const contribution = breakdown.contributions.find(item => item.source === "room" && item.sourceId === room.id);
        const outputOptions = [
          ...(def.earningsTypes.length
            ? def.earningsTypes.map(
                type =>
                  `<option value="${type}" ${!room.private && room.targetCapital === type ? "selected" : ""}>${escapeHtml(capitalLabel(type))}</option>`
              )
            : [`<option value="">${t("None")}</option>`]),
          `<option value="internal" ${room.private ? "selected" : ""}>${t("Internal")}</option>`
        ].join("");
        return `<div class="states" data-room-id="${escapeHtml(room.id)}">
          <div data-col="room"><select class="pfBldRoomType" data-room-id="${escapeHtml(room.id)}">${rooms
            .map(
              option =>
                `<option value="${option.id}" ${option.id === room.roomId ? "selected" : ""}>${escapeHtml(roomName(option.id, option.name))}</option>`
            )
            .join("")}</select></div>
          <div data-col="output"><select class="pfBldRoomCapital" data-room-id="${escapeHtml(room.id)}">${outputOptions}</select></div>
          <div data-col="augments">
            <button type="button" class="boTogglePill pfBldRoomAug ${room.furnished ? "active" : ""}" data-room-id="${escapeHtml(room.id)}" data-aug="furnished" title="${t("Furnished (+5)")}">F</button>
            <button type="button" class="boTogglePill pfBldRoomAug ${room.fortified ? "active" : ""}" data-room-id="${escapeHtml(room.id)}" data-aug="fortified" title="${t("Fortified")}">D</button>
            <button type="button" class="boTogglePill broken pfBldRoomAug ${room.broken ? "active" : ""}" data-room-id="${escapeHtml(room.id)}" data-aug="broken" title="${t("Broken (halved)")}">B</button>
          </div>
          <div data-col="bonus">${contribution ? `+${contribution.modifier}` : "—"}</div>
          <div data-col="actions"><button type="button" class="icon-trash pfBldRemoveRoom" data-room-id="${escapeHtml(room.id)}"></button></div>
        </div>`;
      })
      .join("");
    table.insertAdjacentHTML("beforeend", rows || `<div class="boEmpty">${t("No rooms")}</div>`);
    const count = findEl("pfBldRoomCount");
    if (count) count.textContent = String(building.rooms.length);
  };

  const refresh = () => {
    Layers.draw("factions");
    renderRows();
    openOutpostsDialog(factionId, "crews");
    factionsTable.refresh();
  };

  const render = () => {
    const root = findEl(BUILDING_EDITOR_ID);
    if (!root) return;
    root.innerHTML = `<div class="boCard">
      <style>
        #${BUILDING_EDITOR_ID} .header,
        #${BUILDING_EDITOR_ID} .states {
          column-gap: 0.6em;
          padding: 0.25em 0.45em;
        }
      </style>
      <div class="boOrgHead">
        <div class="boOrgIdentity">
          <input id="pfBldNameInput" value="${escapeHtml(building.name)}" style="font-weight:bold; min-width:12em;" />
          <span class="boBadge">${escapeHtml(buildingWord)}</span>
        </div>
        <div class="boOrgMeta"><span class="boBadge">${escapeHtml(location)}</span><span class="boBadge"><span id="pfBldRoomCount">${building.rooms.length}</span> ${escapeHtml(roomsWord.toLowerCase())}</span></div>
      </div>
      <div class="table" id="pfBldTable">${renderEditorHeader({ dialogId: BUILDING_EDITOR_ID, columns: BUILDING_ROOM_COLUMNS })}</div>
      <div class="boQuickInline">
        <select id="pfBldAddRoomSelect">${rooms.map(room => `<option value="${room.id}">${escapeHtml(roomName(room.id, room.name))}</option>`).join("")}</select>
        <button type="button" class="pfBldAddRoom">${t("+ {{item}}", { item: roomWord })}</button>
      </div>
    </div>`;
    renderRows();
  };

  Dialog.destroy(BUILDING_EDITOR_ID);
  (findEl("dialogs") ?? document.body).insertAdjacentHTML(
    "beforeend",
    `<div id="${BUILDING_EDITOR_ID}" class="dialog editorDialog"></div>`
  );
  const root = ensureEl(BUILDING_EDITOR_ID);
  if (!root) return;
  render();

  root.addEventListener("change", event => {
    const target = event.target as HTMLElement;
    if (target.id === "pfBldNameInput") {
      const nextName = (target as HTMLInputElement).value.trim();
      if (nextName) {
        building.name = nextName;
        openOutpostsDialog(factionId, "crews");
        factionsTable.refresh();
      }
      return;
    }
    const room = building.rooms.find(item => item.id === target.dataset.roomId);
    if (!room) return;
    if (target.classList.contains("pfBldRoomType")) {
      const def = getPfRoom((target as HTMLSelectElement).value);
      if (!def) return;
      room.roomId = def.id;
      room.private = false;
      room.targetCapital = (def.earningsTypes[0] ?? "gp") as typeof room.targetCapital;
      refresh();
    } else if (target.classList.contains("pfBldRoomCapital")) {
      const value = (target as HTMLSelectElement).value;
      if (value === "internal") {
        room.private = true;
      } else {
        room.private = false;
        room.targetCapital = value as typeof room.targetCapital;
      }
      refresh();
    }
  });

  root.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    if (target.closest(".pfBldAddRoom")) {
      const selected = root.querySelector<HTMLSelectElement>("#pfBldAddRoomSelect")?.value;
      if (selected) {
        building.rooms.push(createRoomInstance(building.rooms, selected));
        refresh();
      }
      return;
    }
    const roomButton = target.closest<HTMLElement>(".pfBldRemoveRoom, .pfBldRoomAug");
    if (!roomButton) return;
    const room = building.rooms.find(item => item.id === roomButton.dataset.roomId);
    if (!room) return;
    if (roomButton.classList.contains("pfBldRemoveRoom")) {
      building.rooms = building.rooms.filter(item => item.id !== room.id);
    } else {
      const aug = roomButton.dataset.aug as "furnished" | "fortified" | "broken" | undefined;
      if (aug) room[aug] = !room[aug];
    }
    refresh();
  });

  Dialog.open(BUILDING_EDITOR_ID, {
    title: `${buildingWord} - ${building.name}`,
    width: "fit-content",
    minWidth: 560,
    height: "auto",
    position: { my: "center", at: "center", of: window },
    onClose: () => Dialog.destroy(BUILDING_EDITOR_ID)
  });
  initColumnVisibility({
    dialogId: BUILDING_EDITOR_ID,
    columns: BUILDING_ROOM_COLUMNS,
    onUpdate: () => Dialog.update(BUILDING_EDITOR_ID, { width: "fit-content" })
  });
}

export const FactionsEditor = {
  open,
  close: () => Dialog.close("factionsEditor"),
  openOutpostsDialog
};
