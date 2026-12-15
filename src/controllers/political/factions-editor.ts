import { Controllers } from "@/controllers";
import { ALIGNMENTS, type Alignment } from "@/data/culture-traits";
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
import {
  factionHostEffects,
  factionNodeCrew,
  factionNodeHostPresence,
  nodeEconomyMode
} from "@/model/physical/living-faction-economy";
import { Living } from "@/model/physical/living-generator";
import { factionStashSummary } from "@/model/physical/living-stash";
import {
  buildingCreateCost,
  CAPITAL_TYPES,
  computeBuildingBreakdown,
  createRoomInstance,
  createTeamInstance,
  nextDowntimeId,
  zeroCapitalPool
} from "@/model/political/downtime-engine";
import { FACTION_SCALE_WORDS, FACTION_SCALES, normalizeFactionScale } from "@/model/political/faction-scale";
import { Factions, factionDowntimeMetrics, syncFactionState } from "@/model/political/factions-generator";
import { formatCapacity, formatFactionValue, formatPrice } from "@/model/units";
import { Layers } from "@/renderers/layers";
import { isAstralView } from "@/renderers/view-mode";
import { Csv } from "@/services/io/csv";
import type { EconomyMode } from "@/types/economy";
import type {
  Faction,
  FactionAllegiance,
  FactionCategory,
  FactionExpenseBucket,
  FactionHq,
  FactionOutpost,
  FactionYieldBreakdown
} from "@/types/factions";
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
import {
  budgetBackground,
  ECONOMY_COLORS,
  EconomyTerms,
  mountAdjustments,
  renderProsperityPercent,
  tone
} from "@/ui/economy-view";
import type { FillBoxElement } from "@/ui/elements/fill-box";
import { zoomTo } from "@/ui/map/zoom";
import { t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";
import { minmax, rn } from "@/utils/number-utils";
import { capitalize, escapeHtml } from "@/utils/string-utils";

const dialogId = "factionsEditor" as const;
const position = { my: "right top", at: "right-10 top+10", of: window } as const;

const CSV_COLUMNS = [
  "Id",
  "Name",
  "Category",
  "Type",
  "Allegiance",
  "Mode",
  "Alignment",
  "HQ Cell",
  "HQ Burg",
  "Outposts Count",
  "Income",
  "Influence / Day",
  "Gross",
  "Friction",
  "Upkeep",
  "Net",
  "Tithe",
  "Reserve",
  "Credit Reserve",
  "Shortage",
  "Unrest (%)",
  "Prosperity (%)",
  "Stability (%)",
  "Expansionism",
  "Color"
];

/** Daily credit or influence a node or faction draws from the economy, before internal expenses */
function formatDailyIncome(value: number | undefined, mode: EconomyMode = "market"): string {
  return value ? formatFactionValue(value, mode) : "—";
}

function provisionColor(provision: number): string {
  if (provision >= 0.8) return ECONOMY_COLORS.positive;
  if (provision >= 0.4) return "#d97706";
  return ECONOMY_COLORS.negative;
}

function factionLeader(faction: Faction) {
  return faction.leaderId === undefined
    ? undefined
    : pack.history?.figures?.find(
        figure => figure.i === faction.leaderId && !figure.removed && figure.death === undefined
      );
}

function factionStash(faction: Faction, breakdown: FactionYieldBreakdown) {
  return factionStashSummary(faction, breakdown.economy.dayBalance, factionLeader(faction));
}

function renderExpensesPanel(faction: Faction, breakdown: FactionYieldBreakdown): string {
  const econ = breakdown.economy;
  const money = (value: number) => formatFactionValue(value, breakdown.mode);
  const expRow = (name: string, share: number, bar: string, value: number, tipText: string, rowTone: string) =>
    `<div ${tipText ? `data-tip="${escapeHtml(tipText)}"` : ""} class="row budget"><span class="name">${name}</span><span class="right">${share}%</span>${bar}<span class="right ${rowTone}">${money(value)}</span></div>`;

  const expensesHtml = econ.expenses
    .map(exp => {
      const pctMet = Math.round(exp.provision * 100);
      const heads =
        exp.bucket === "military"
          ? t("{{n}} guards", { n: econ.personnel.guards })
          : t("{{n}} staff", { n: econ.personnel.staff });
      const tipText = `${t("Spent: {{spent}} (effective {{effective}}) / Required: {{req}} · {{pct}}% met", {
        spent: money(exp.daily),
        effective: money(exp.effectiveDaily),
        req: money(exp.requiredDaily),
        pct: pctMet
      })} · ${heads}`;
      return `<div class="row budget" data-bucket-row="${exp.bucket}" data-tip="${escapeHtml(tipText)}">
        <span class="name">
          <span>${escapeHtml(t(exp.label))}</span>
          <span class="muted" style="color: ${provisionColor(exp.provision)}; font-size: 0.8em;">(${pctMet}% · ${t("req")} ${money(exp.requiredDaily)})</span>
        </span>
        <span class="right" style="display: inline-flex; align-items: center; justify-content: flex-end; gap: 1px;">
          <input type="number" class="factionBudgetInput" data-bucket="${exp.bucket}" min="0" max="100" step="1" value="${exp.targetShare}" style="width: 3.1em; text-align: right; margin: 0;" />%
        </span>
        <div class="bar" data-exp-bar="${exp.bucket}" style="background: ${budgetBackground(Math.min(100, exp.provision * 100), econ.corruptionRate)}"></div>
        <span class="right negative" data-exp-daily="${exp.bucket}">${money(-exp.daily)}</span>
      </div>`;
    })
    .join("");

  const corruptionRow = `<div class="row budget muted" data-tip="${t("Corruption: share of faction revenue lost to skimming and overhead (curbed by Administration)")}"><span class="name"><span class="swatch" style="background: ${ECONOMY_COLORS.pocketed}"></span>${t("Corruption")}: ${econ.corruptionRate}%</span><span></span><span></span><span class="right negative">${money(-econ.corruptionDaily)}</span></div>`;

  const chartered = faction.allegiance === "chartered" || faction.allegiance === "state_arm";
  const titheRow = chartered
    ? `<div class="row budget muted" data-tip="${t("Charter tithe paid daily to the patron state (0..100%)")}"><span class="name"><span class="swatch" style="background: ${ECONOMY_COLORS.spent}"></span>${t("Charter tithe")}</span><span class="right" style="display: inline-flex; align-items: center; justify-content: flex-end; gap: 1px;"><input type="number" class="factionRevenueInput" data-rate-key="charterTithe" min="0" max="100" step="1" value="${econ.charterTitheRate}" style="width: 3.1em; text-align: right; margin: 0;" />%</span><span></span><span class="right negative">${money(-econ.charterTitheDaily)}</span></div>`
    : "";

  const burdenNote =
    econ.burdenPenalty > 0
      ? `<div class="muted" style="color: ${ECONOMY_COLORS.negative}; margin-top: 2px;">${t("Exaction burden: -{{pct}}% faction stability", { pct: rn(econ.burdenPenalty * 100, 1) })}</div>`
      : "";

  const stash = factionStash(faction, breakdown);
  const stashMonths = stash.hasStash && stash.months > 0 ? EconomyTerms.stashMonths(stash.months) : t("empty");
  const stashText = stash.hasStash
    ? t("Stash: {{value}} · {{months}} · {{nature}}", {
        value: money(stash.value),
        months: stashMonths,
        nature: t(stash.nature)
      })
    : t("Stash: no patrimony yet; the first Living World tick seeds it");
  const stashTip = `${EconomyTerms.stash()} ${
    stash.hasStash
      ? `${t("Nature: {{nature}}, about {{months}} months of surplus", {
          nature: t(stash.nature),
          months: rn(stash.targetMonths, 1)
        })} ${t("Splendor: {{splendor}} years of surplus", {
          splendor: rn(stash.splendor, 1)
        })} ${EconomyTerms.stashComposition(stash.mix)}`
      : ""
  }`;
  const stashButton =
    stash.hasStash && stash.value > 0
      ? `<button type="button" class="btn icon-bank factionSellStashBtn" data-tip="${t(
          "Sell a quarter of the stash for half its value"
        )}"></button>`
      : "";

  return /* html */ `
    ${expensesHtml}
    <div class="total">${expRow(breakdown.mode === "market" ? t("Day Balance") : t("Daily influence"), econ.dayBalanceShare, "<span></span>", econ.dayBalance, t("Net daily balance (×90 per season)"), tone(econ.dayBalance))}</div>
    ${corruptionRow}
    <div class="muted" data-tip="${escapeHtml(stashTip)}" style="margin-top: 2px;">${escapeHtml(stashText)} ${stashButton}</div>
    ${titheRow}
    <div class="muted" style="margin-top: 2px;">${t("Required upkeep: {{req}}/day · Allocated: {{share}}%", { req: money(econ.requiredTotalDaily), share: econ.spentShare })}</div>
    <div class="muted">${t("Personnel: {{staff}} staff · {{guards}} guards", econ.personnel)}</div>
    ${burdenNote}
  `;
}

function renderRevenueStreamsHtml(breakdown: FactionYieldBreakdown): string {
  const econ = breakdown.economy;
  const money = (value: number) => formatFactionValue(value, breakdown.mode);
  if (!econ.revenueLines.length) {
    return `<div class="row plain muted"><span class="name">${t("No active revenue streams")}</span><span class="right">—</span></div>`;
  }
  const rateTip = t(
    "Adjustable extraction rate; raising above category defaults boosts revenue at the cost of host economy and stability"
  );
  return econ.revenueLines
    .map(line => {
      if (line.rateKey) {
        return `<div class="row revenueRate" data-tip="${escapeHtml(rateTip)}">
          <span class="name">${escapeHtml(t(line.label))}</span>
          <span class="right" style="display: inline-flex; align-items: center; justify-content: flex-end; gap: 1px;">
            <input type="number" class="factionRevenueInput" data-rate-key="${line.rateKey}" min="0" max="100" step="1" value="${line.rate ?? 0}" style="width: 3.1em; text-align: right; margin: 0;" />%
          </span>
          <span class="right positive">${money(line.daily)}</span>
        </div>`;
      }
      return `<div class="row plain"><span class="name">${escapeHtml(t(line.label))}</span><span class="right positive">${money(line.daily)}</span></div>`;
    })
    .join("");
}

function renderFactionCapacityLedger(faction: Faction, breakdown: FactionYieldBreakdown): string {
  const ledger = breakdown.ledger!;
  const row = (label: string, value: number, formatter = formatCapacity, tipText = "") =>
    `<div ${tipText ? `data-tip="${escapeHtml(tipText)}"` : ""} class="row plain"><span class="name">${escapeHtml(label)}</span><span class="right ${tone(value)}">${formatter(value)}</span></div>`;
  const outputRows = Object.entries(ledger.output)
    .filter(([, value]) => value >= 0.005)
    .map(([kind, value]) => row(capitalize(kind), value, v => `${rn(v * 100)}%`))
    .join("");
  const hostRows = factionHostEffects(faction, ledger)
    .flatMap(effect =>
      effect.lines.map(line => {
        const formatted =
          line.kind === "capacity"
            ? formatCapacity(line.value)
            : line.kind === "stability"
              ? `${line.value > 0 ? "+" : ""}${rn(line.value, 1)}%`
              : `${line.value > 0 ? "+" : ""}${rn(line.value * 100, 1)}%`;
        return row(
          `${effect.nodeKey === "tithe" ? t("Patron") : effect.nodeKey === "hq" ? t("HQ") : t("Outpost")} · ${line.label}`,
          line.value,
          () => formatted
        );
      })
    )
    .join("");

  const upkeepScale = ledger.upkeep.total > 0 ? Math.min(1, ledger.upkeepPaid / ledger.upkeep.total) : 1;
  const upkeepRow = (label: string, required: number) => {
    const paid = required * upkeepScale;
    const rowTone = ledger.shortage > 0 && paid < required ? "negative" : "";
    return `<div class="row plain"><span class="name">${escapeHtml(label)}</span><span class="right ${rowTone}">${formatCapacity(paid)} / ${rn(required, 2)}</span></div>`;
  };
  const metricRow = (label: string, display: string, rowTone = "", tipText = "") =>
    `<div ${tipText ? `data-tip="${escapeHtml(tipText)}"` : ""} class="row plain"><span class="name">${escapeHtml(label)}</span><span class="right ${rowTone}">${display}</span></div>`;
  const stabTone = breakdown.stability >= 0.7 ? "positive" : breakdown.stability < 0.4 ? "negative" : "";

  return /* html */ `
    <div class="factionLedger columns" id="factionCapacityLedger">
      <div>
        <h4>${t("Capacity")}</h4>
        ${row(t("Gross"), ledger.gross, formatCapacity, t("Crew and building production before friction"))}
        ${row(t("Friction ({{rate}}%)", { rate: rn(ledger.frictionRate * 100, 1) }), -ledger.friction, formatCapacity, t("Reach, secrecy and hostile friction"))}
        ${row(t("Corruption ({{rate}}%)", { rate: rn(ledger.corruptionRate, 1) }), -ledger.corruption, formatCapacity, t("Capacity diverted by category and alignment"))}
        <div class="total">${row(t("Distributable"), ledger.distributable, formatCapacity)}</div>
        <h4 style="margin-top: 6px;">${t("Upkeep")}</h4>
        ${upkeepRow(t("Buildings"), ledger.upkeep.buildings)}
        ${upkeepRow(t("Forces"), ledger.upkeep.forces)}
        ${upkeepRow(t("Administration"), ledger.upkeep.administration)}
        ${upkeepRow(t("Court"), ledger.upkeep.court)}
        <div class="total">${row(t("Net"), ledger.net, formatCapacity, t("Capacity left after upkeep"))}</div>
        ${ledger.tithe > 0 ? row(t("Charter tithe"), -ledger.tithe, formatCapacity, t("Capacity share paid to the patron")) : ""}
        ${ledger.mixed ? row(t("Credit net"), breakdown.dailyIncome, formatPrice, t("Daily credits from market nodes")) : ""}
        ${ledger.shortage > 0 ? row(t("Shortage"), ledger.shortage, formatCapacity, t("Local unmet need")) : ""}
        <h4 style="margin-top: 6px;">${t("Cohesion")}</h4>
        ${metricRow(t("Prosperity"), renderProsperityPercent(breakdown.prosperity))}
        ${metricRow(t("Stability"), `${rn(breakdown.stability * 100)}%`, stabTone)}
        ${metricRow(t("Unrest"), `${rn(ledger.unrest * 100)}%`, ledger.unrest > 0.25 ? "negative" : "", t("Shortage, size and secrecy pressure"))}
      </div>
      <div>
        <h4>${t("Output")}</h4>
        ${outputRows || `<div class="muted">${t("No output yet")}</div>`}
        <h4 style="margin-top: 6px;">${t("Host impact")}</h4>
        ${hostRows || `<div class="muted">${t("No host effect")}</div>`}
      </div>
    </div>
  `;
}

function renderFactionEconomyLedger(faction: Faction, breakdown: FactionYieldBreakdown): string {
  if (breakdown.ledger) return renderFactionCapacityLedger(faction, breakdown);
  const econ = breakdown.economy;
  const money = (value: number) => formatFactionValue(value, breakdown.mode);
  const revRow = (label: string, value: number, tipText = "", rowTone = "positive", id = "") =>
    `<div ${tipText ? `data-tip="${escapeHtml(tipText)}"` : ""} class="row plain"><span class="name">${escapeHtml(label)}</span><span ${id ? `id="${id}"` : ""} class="right ${rowTone}">${money(value)}</span></div>`;

  const nodeCount = breakdown.nodes.length;
  const subNote =
    econ.hostProductShare > 0
      ? `${nodeCount} ${nodeCount === 1 ? t("active node") : t("active nodes")} · ${t("{{share}}% of host product", { share: econ.hostProductShare })}`
      : `${nodeCount} ${nodeCount === 1 ? t("active node") : t("active nodes")}`;

  return /* html */ `
    <div class="factionLedger columns">
      <div>
        <h4 data-tip="${t("Daily revenue streams across active HQ and outposts; tune rates or add adjustments")}">
          <span>${t("Revenue")}</span>
          <span style="display: inline-flex; align-items: center; gap: 4px;">
            <button type="button" id="resetFactionRevenueBtn" class="btn icon-cw" style="padding: 0 3px; font-size: 0.78em; line-height: 1.1;" data-tip="${t("Reset revenue rates to category defaults")}"></button>
            <span>🏛️</span>
          </span>
        </h4>
        <div id="factionRevenueStreams">${renderRevenueStreamsHtml(breakdown)}</div>
        <div id="factionRevenueAdjustments"></div>
        <div class="total">${revRow(t("Collected"), econ.collectedDaily, t("Total daily revenue before expenses"), tone(econ.collectedDaily), "factionRevenueCollected")}</div>
        <div class="muted" id="factionRevenueSubnote">${subNote}</div>
      </div>
      <div>
        <h4 data-tip="${t("Configurable daily expense shares and required upkeep fulfillment")}">
          <span>${t("Expenses")}</span>
          <span style="display: inline-flex; align-items: center; gap: 4px;">
            <button type="button" id="resetFactionBudgetBtn" class="btn icon-cw" style="padding: 0 3px; font-size: 0.78em; line-height: 1.1;" data-tip="${t("Reset expense shares to category defaults")}"></button>
            <span>🏛️</span>
          </span>
        </h4>
        <div id="factionLedgerExpenses">${renderExpensesPanel(faction, breakdown)}</div>
      </div>
    </div>
  `;
}

let filterState: { search: string; category: string; allegiance: string; alignment: string };

/** A team earns its full bonus only when the node has a building. */
function bldBonus(bonus: number, hasBuilding: boolean): number {
  return hasBuilding ? bonus : Math.floor(bonus / 2);
}

function factionRoomCount(faction: Faction): number {
  return [faction.hq, ...(faction.outposts ?? [])].reduce((sum, node) => sum + (node.building?.rooms.length ?? 0), 0);
}

const columns: EditorColumn<Faction>[] = [
  { key: "locate", width: "1.2em", permanent: true },
  { key: "color", width: "1.2em", permanent: true },
  {
    key: "name",
    label: t("Organization"),
    width: "10em",
    permanent: true,
    sortBy: f => f.name || "",
    sortType: "alpha"
  },
  { key: "icon", width: "1.6em" },
  {
    key: "category",
    label: t("Category"),
    width: "7.5em",
    sortBy: f => f.category || "",
    sortType: "alpha"
  },
  {
    key: "allegiance",
    label: t("Allegiance"),
    width: "7em",
    sortBy: f => f.allegiance || "",
    sortType: "alpha"
  },
  {
    key: "alignment",
    label: t("Alignment"),
    width: "7em",
    sortBy: f => f.alignment || "",
    sortType: "alpha"
  },
  {
    key: "hq",
    label: t("HQ"),
    width: "7.5em",
    sortBy: f => (f.hq.burgId ? pack.burgs?.[f.hq.burgId]?.name || "" : `Cell ${f.hq.cell}`),
    sortType: "alpha"
  },
  {
    key: "outposts",
    label: t("Branches"),
    width: "5em",
    sortBy: f => f.outposts?.length || 0,
    sortType: "number"
  },
  {
    key: "scale",
    label: t("Scale"),
    width: "5.2em",
    tip: t("Multiplier for staff, facilities and gold"),
    sortBy: f => factionDowntimeMetrics(f).scale,
    sortType: "number"
  },
  {
    key: "headcount",
    label: t("Staff"),
    width: "5em",
    sortBy: f => factionDowntimeMetrics(f).headcount,
    sortType: "number"
  },
  {
    key: "income",
    label: t("Net"),
    width: "5.5em",
    tip: EconomyTerms.influence(),
    sortBy: f => Living.getFactionYieldBreakdown(f).ledger?.net ?? Living.getFactionYieldBreakdown(f).dailyIncome,
    sortType: "number"
  },
  {
    key: "reserve",
    label: t("Reserve"),
    width: "5em",
    sortBy: f => Living.getFactionYieldBreakdown(f).ledger?.reserve ?? 0,
    sortType: "number"
  },
  {
    key: "unrest",
    label: t("Unrest"),
    width: "4.5em",
    sortBy: f => Living.getFactionYieldBreakdown(f).ledger?.unrest ?? 0,
    sortType: "number"
  },
  {
    key: "stash",
    label: t("Stash"),
    width: "5.5em",
    hidden: true,
    mobileHidden: true,
    tip: EconomyTerms.stash(),
    sortBy: f => f.stash || 0,
    sortType: "number"
  },
  {
    key: "prosperity",
    label: t("Prosperity"),
    width: "5.2em",
    sortBy: f => Living.getFactionYieldBreakdown(f).prosperity,
    sortType: "number"
  },
  {
    key: "stability",
    label: t("Stability"),
    width: "5em",
    sortBy: f => Living.getFactionYieldBreakdown(f).stability,
    sortType: "number"
  },
  {
    key: "rooms",
    label: t("Rooms"),
    width: "4em",
    sortBy: f => factionRoomCount(f),
    sortType: "number"
  },
  { key: "details", width: "1.2em" },
  { key: "remove", width: "1.2em", permanent: true }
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

  if (categoryFilter !== "all") {
    list = list.filter(f => f.category === categoryFilter);
  }
  if (allegianceFilter !== "all") {
    list = list.filter(f => f.allegiance === allegianceFilter);
  }
  if (alignmentFilter !== "all") {
    list = list.filter(f => f.alignment === alignmentFilter);
  }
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
  const editorHtml = /* html */ `
    <div id="factionsEditor" class="dialog stable editorDialog">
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
        <div data-tip="${t("Average daily income across displayed organizations")}" style="margin-left: 12px">
          ${t("Avg daily income")}:&nbsp;<span id="factionsFooterIncome">0</span>
        </div>
        <div data-tip="${t("Total outposts")}" style="margin-left: 12px">
          ${t("Outposts")}:&nbsp;<span id="factionsFooterOutposts">0</span>
        </div>
      </div>
      <div id="factionsBottom" class="editorToolbar">
        <button id="factionsRefresh" data-tip="${t("Refresh")}" class="icon-cw"></button>
        <button id="addFactionButton" data-tip="${t("Add a new custom organization")}" class="icon-plus"></button>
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
  ensureEl("addFactionButton").addEventListener("click", addNewFaction);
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
  const marketIncome = breakdowns.filter(entry => entry.breakdown.mode === "market");
  const capacityIncome = breakdowns.filter(entry => entry.breakdown.mode !== "market");
  const average = (entries: typeof breakdowns) =>
    entries.length ? entries.reduce((sum, entry) => sum + entry.breakdown.dailyIncome, 0) / entries.length : 0;
  const averageCapacity = (entries: typeof breakdowns) =>
    entries.length ? entries.reduce((sum, entry) => sum + (entry.breakdown.ledger?.net ?? 0), 0) / entries.length : 0;
  ensureEl("factionsFooterCount").innerHTML = t("{{shown}} of {{total}}", {
    shown: view.all.length,
    total: validCount
  });
  ensureEl("factionsFooterIncome").textContent = [
    marketIncome.length ? formatPrice(average(marketIncome)) : "",
    capacityIncome.length ? formatCapacity(averageCapacity(capacityIncome)) : ""
  ]
    .filter(Boolean)
    .join(" · ");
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
      const pf = factionDowntimeMetrics(f);
      const stash = factionStash(f, breakdown);
      const stabTone = breakdown.stability >= 0.7 ? "positive" : breakdown.stability < 0.4 ? "negative" : "";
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
        <span data-col="outposts" class="badge pointer" data-action="outposts" data-tip="${t("Click to manage branches and Pathfinder facilities")}">${f.outposts?.length || 0}</span>
        <select data-col="scale" data-action="scale" data-tip="${t("Multiplier for staff, facilities and gold")}">${FACTION_SCALES.map(step => `<option value="${step}" ${step === pf.scale ? "selected" : ""}>${step}×</option>`).join("")}</select>
        <span data-col="headcount" style="text-align: center;" data-tip="${t("Pathfinder staff ({{scale}}× scale) across {{n}} facilities", { scale: pf.scale, n: pf.buildingCount })}">${pf.headcount}</span>
        <span data-col="income" style="text-align: center;">${
          breakdown.ledger
            ? `${formatCapacity(breakdown.ledger.net)}${breakdown.ledger.mixed ? ` · ${formatPrice(breakdown.dailyIncome)}` : ""}`
            : formatDailyIncome(breakdown.dailyIncome, breakdown.mode)
        }</span>
        <span data-col="reserve" style="text-align: center;">${
          breakdown.ledger
            ? `${formatCapacity(breakdown.ledger.reserve)}${breakdown.ledger.mixed ? ` · ${formatPrice(f.treasury ?? 0)}` : ""}`
            : "—"
        }</span>
        <span data-col="unrest" style="text-align: center;">${breakdown.ledger ? `${rn(breakdown.ledger.unrest * 100)}%` : "—"}</span>
        <span data-col="stash" style="text-align: center;" data-tip="${escapeHtml(
          stash.hasStash
            ? `${t("{{nature}}: about {{months}} months of surplus", {
                nature: t(stash.nature),
                months: rn(stash.targetMonths, 1)
              })} ${t("Splendor: {{splendor}} years of surplus", {
                splendor: rn(stash.splendor, 1)
              })} ${EconomyTerms.stashComposition(stash.mix)}`
            : t("No stash yet")
        )}">${stash.hasStash ? formatFactionValue(stash.value, breakdown.mode) : "-"}</span>
        <span data-col="prosperity" style="text-align: center;">${renderProsperityPercent(breakdown.prosperity)}</span>
        <span data-col="stability" class="${stabTone}" style="text-align: center;">${rn(breakdown.stability * 100)}%</span>
        <span data-col="rooms" style="text-align: center;">${factionRoomCount(f)}</span>
        <div data-col="details" class="pointer icon-pencil" data-action="details" data-tip="${t("Manage outposts, crews and buildings")}"></div>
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
      Living.syncFactionEffects();
      Layers.draw("factions");
      factionsTable.refresh();
    }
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

function addNewFaction(): void {
  const firstBurg = pack.burgs?.find(b => b?.i && !b.removed);
  const firstState = pack.states?.find(s => s?.i && !s.removed);
  const defaultCell = firstBurg?.cell ?? firstState?.center ?? 0;
  const defaultBurg = firstBurg?.i;

  const newFaction = Factions.add({
    name: "New Faction",
    category: "commercial",
    type: "merchant_consortium",
    allegiance: "autonomous",
    hq: {
      cell: defaultCell,
      ...(defaultBurg !== undefined ? { burgId: defaultBurg } : {}),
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
    message: t("Regenerate all factions? Custom factions will be replaced with new procedural organizations."),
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
    const b = Living.getFactionYieldBreakdown(f);
    return [
      f.i,
      f.name,
      f.category,
      f.type,
      f.allegiance,
      b.mode,
      f.alignment,
      f.hq.cell,
      f.hq.burgId ?? "",
      f.outposts?.length ?? 0,
      rn(b.dailyIncome, 2),
      b.mode === "market" ? "" : rn(b.influenceDaily, 2),
      b.ledger ? rn(b.ledger.gross, 2) : "",
      b.ledger ? rn(b.ledger.friction, 2) : "",
      b.ledger ? rn(b.ledger.upkeep.total, 2) : "",
      b.ledger ? rn(b.ledger.net, 2) : "",
      b.ledger ? rn(b.ledger.tithe, 2) : "",
      b.ledger ? rn(b.ledger.reserve, 2) : "",
      b.ledger?.mixed ? rn(f.treasury ?? 0, 2) : "",
      b.ledger ? rn(b.ledger.shortage, 2) : "",
      b.ledger ? rn(b.ledger.unrest * 100) : "",
      rn(b.prosperity * 100),
      rn(b.stability * 100),
      f.expansionism,
      f.color
    ];
  });
  Csv.download("Factions", CSV_COLUMNS, rows);
}

/** Open the outposts, crews and buildings dialog for a single Faction. */
export function openOutpostsDialog(factionId: number, activeTab: "outposts" | "crews" = "outposts"): void {
  const faction = pack.factions?.[factionId];
  if (!faction) return;

  const breakdown = Living.getFactionYieldBreakdown(faction);

  const dialogDomId = "factionOutpostsDialog";
  Dialog.destroy(dialogDomId);

  let currentTab = activeTab;

  const hqBurg = faction.hq.burgId ? pack.burgs?.[faction.hq.burgId] : null;
  const hqName = hqBurg?.name ?? (faction.hq.markerId ? `Marker ${faction.hq.markerId}` : `Cell ${faction.hq.cell}`);
  const hqStatusText = faction.hq.pillaged
    ? `<span style="opacity: 0.7; font-size: 0.85em; margin-left: 4px;">(Pillaged)</span>`
    : "";
  const hqIncome = formatDailyIncome(breakdown.hq?.dailyIncome, breakdown.mode);

  const burgOptions = (pack.burgs ?? [])
    .filter(b => b?.i && !b.removed && b.i !== faction.hq.burgId && !faction.outposts.some(o => o.burgId === b.i))
    .map(b => `<option value="${b.i}">${escapeHtml(b.name ?? "")} (Pop: ${b.population || 0})</option>`)
    .join("");

  const renderHostImpactHtml = (node: FactionHq | FactionOutpost, isHq: boolean, prosperity: number) => {
    const impact = factionNodeHostPresence(faction, node, isHq, prosperity);
    const parts: string[] = [];
    if (Math.abs(impact.goldDaily) >= 0.01) {
      const sign = impact.goldDaily > 0 ? "+" : "";
      parts.push(`<span class="${tone(impact.goldDaily)}">${sign}${formatPrice(impact.goldDaily)}/d</span>`);
    }
    if (Math.abs(impact.stabilityDelta) >= 0.05) {
      const sign = impact.stabilityDelta > 0 ? "+" : "";
      parts.push(`<span class="${tone(impact.stabilityDelta)}">${sign}${impact.stabilityDelta}% stab</span>`);
    }
    const tipText = t("Presence: {{pGold}}/day, {{pStab}}% stability", {
      pGold: formatPrice(impact.presenceGoldDaily),
      pStab: impact.presenceStabilityDelta
    });
    return parts.length
      ? `<span data-tip="${escapeHtml(tipText)}">${parts.join(" · ")}</span>`
      : `<span class="muted">—</span>`;
  };

  const nodeBurgNameHtml = (node: FactionHq | FactionOutpost, name: string): string => {
    const tipText = isAstralView() ? t("Click to open the System Editor") : t("Click to open the Burg Editor");
    return node.burgId
      ? `<span class="openBurgBtn pointer" data-burg="${node.burgId}" data-tip="${tipText}" style="text-decoration: underline;">${escapeHtml(name)}</span>`
      : escapeHtml(name);
  };

  const nodeStaffHtml = (node: FactionHq | FactionOutpost): string => {
    const crew = factionNodeCrew(faction, node);
    return `<div data-tip="${escapeHtml(t("Crews on this node; edit them in the Crews tab"))}" style="justify-content: center; text-align: center;">👥 ${crew.staff}</div>`;
  };

  const nodeGuardsHtml = (node: FactionHq | FactionOutpost): string => {
    const crew = factionNodeCrew(faction, node);
    return `<div data-tip="${escapeHtml(t("Martial crews on this node"))}" style="justify-content: center; text-align: center;">⚔️ ${crew.guards}</div>`;
  };

  const nodeHostAdjustHtml = (node: FactionHq | FactionOutpost, kind: "hq" | number): string => {
    const dataNode = kind === "hq" ? 'data-node="hq"' : `data-node="outpost" data-index="${kind}"`;
    const disabled = node.pillaged ? "disabled" : "";
    const market = nodeEconomyMode(node) === "market";
    const tip = market
      ? t("Flat host impact on top of the scaled presence")
      : t("Flat capacity and stability on top of the host effect");
    return `<div class="muted" data-tip="${escapeHtml(tip)}" style="justify-content: center; text-align: center;">${market ? "🪙" : "⚙"}<input type="number" class="nodeHostGoldInput nodePersonnelInput" ${dataNode} step="0.5" value="${node.hostAdjustments?.gold ?? 0}" ${disabled} style="width: 3.2em; text-align: right; margin: 0;" /> %<input type="number" class="nodeHostStabInput nodePersonnelInput" ${dataNode} step="0.5" value="${node.hostAdjustments?.stability ?? 0}" ${disabled} style="width: 2.8em; text-align: right; margin: 0;" /></div>`;
  };

  const hqRowHtml = /* html */ `
    <div class="states" style="background: rgba(255, 255, 255, 0.03);">
      <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">⭐ <b>${nodeBurgNameHtml(faction.hq, hqName)}</b></div>
      <div style="justify-content: center; text-align: center; gap: 2px;">
        <input type="number" class="nodeInfluenceInput" data-node="hq" min="0" max="100" step="1" value="${Math.round(faction.hq.influence ?? 70)}" style="width: 4em; text-align: right; margin: 0;" />%${hqStatusText}
      </div>
      <div data-node-income="hq" style="justify-content: center; text-align: center;">${hqIncome}</div>
      ${nodeStaffHtml(faction.hq)}
      ${nodeGuardsHtml(faction.hq)}
      <div data-node-impact="hq" style="justify-content: center; text-align: center; font-size: 0.9em;">${renderHostImpactHtml(faction.hq, true, breakdown.prosperity)}</div>
      ${nodeHostAdjustHtml(faction.hq, "hq")}
      <div></div>
    </div>
  `;

  const outpostsRowsHtml = faction.outposts
    .map((op, idx) => {
      const burg = pack.burgs?.[op.burgId];
      const burgName = burg?.name ?? `Burg ${op.burgId}`;
      const nodeBreakdown = breakdown.outposts.find(b => b.node === op);
      const income = formatDailyIncome(nodeBreakdown?.dailyIncome, breakdown.mode);
      const statusText = op.pillaged
        ? `<span style="opacity: 0.7; font-size: 0.85em; margin-left: 4px;">(Pillaged)</span>`
        : "";
      return /* html */ `
      <div class="states">
        <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"><b>${nodeBurgNameHtml(op, burgName)}</b></div>
        <div style="justify-content: center; text-align: center; gap: 2px;">
          <input type="number" class="nodeInfluenceInput" data-node="outpost" data-index="${idx}" min="0" max="100" step="1" value="${Math.round(op.influence ?? 0)}" style="width: 4em; text-align: right; margin: 0;" />%${statusText}
        </div>
        <div data-node-income="outpost:${idx}" style="justify-content: center; text-align: center;">${income}</div>
        ${nodeStaffHtml(op)}
        ${nodeGuardsHtml(op)}
        <div data-node-impact="outpost:${idx}" style="justify-content: center; text-align: center; font-size: 0.9em;">${renderHostImpactHtml(op, false, breakdown.prosperity)}</div>
        ${nodeHostAdjustHtml(op, idx)}
        <div style="justify-content: flex-end; text-align: right; white-space: nowrap;">
          <button class="btn icon-trash removeOutpostBtn" data-index="${idx}" data-tip="${t("Abandon outpost")}"></button>
        </div>
      </div>
    `;
    })
    .join("");

  const locationsTableRows = hqRowHtml + outpostsRowsHtml;

  syncFactionState(faction);
  const pf = factionDowntimeMetrics(faction);
  const scale = pf.scale;
  const scaleWords = FACTION_SCALE_WORDS[scale];
  const buildingWord = scaleLabel(`building_${scale}`, t(scaleWords.building));
  const buildingsWord = scaleLabel(`buildings_${scale}`, t(scaleWords.buildings));

  const pfTeamsList = Object.values(PF_TEAMS_CATALOG).filter(team => !team.hidden);
  const pfBuildingsList = Object.values(PF_BUILDINGS_CATALOG);
  const pfManagersList = Object.values(PF_MANAGERS_CATALOG);

  const pfNodeEntries = [
    { node: faction.hq, key: "hq" as const, label: `⭐ ${hqName} (HQ)`, isHq: true },
    ...faction.outposts.map((node, index) => ({
      node,
      key: `outpost:${index}` as const,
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
        return `<div class="states" data-team-id="${escapeHtml(team.id)}">
          <div data-col="team"><select class="pfTeamTypeSelect" data-node="${key}" data-team-id="${escapeHtml(team.id)}">${pfTeamsList
            .map(
              tm =>
                `<option value="${tm.id}" ${tm.id === team.teamId ? "selected" : ""}>${escapeHtml(teamName(tm.id, tm.name))} (${tm.sizePeople * scale})</option>`
            )
            .join("")}</select></div>
          <div data-col="location"><select class="pfTeamNodeSelect" data-node="${key}" data-team-id="${escapeHtml(team.id)}">${nodeOptions(key)}</select></div>
          <div data-col="count"><input type="number" class="pfTeamCountInput" data-node="${key}" data-team-id="${escapeHtml(team.id)}" min="1" step="1" value="${count}" style="width: 4em; text-align: right;" /></div>
          <div data-col="size">${def.sizePeople * scale * count}</div>
          <div data-col="output"><select class="pfTeamCapitalSelect" data-node="${key}" data-team-id="${escapeHtml(team.id)}">${outOpts}</select></div>
          <div data-col="bonus">+${bldBonus(def.earningsBonus, Boolean(node.building))}</div>
          <div data-col="actions"><button type="button" class="icon-trash pfRemoveTeamBtn" data-node="${key}" data-team-id="${escapeHtml(team.id)}"></button></div>
        </div>`;
      })
    )
    .join("");

  const buildingRows = pfNodeEntries
    .map(({ node, key }) => {
      const bld = node.building;
      const bldCost = bld ? buildingCreateCost(bld, scale) : zeroCapitalPool();
      return `<div class="states" data-building-node="${key}">
        <div data-col="building">${
          bld
            ? `<button type="button" class="pfEditBuildingBtn" data-node="${key}" style="background:none;border:0;padding:0;text-align:left;cursor:pointer;font-weight:600;color:var(--ac-accent, #38bdf8);">${escapeHtml(bld.name)}</button>`
            : `<span class="boMuted">${t("None")}</span>`
        }</div>
        <div data-col="location"><select class="pfBuildingNodeSelect" data-node="${key}">${nodeOptions(key)}</select></div>
        <div data-col="type"><select class="pfSwapBuildingSelect" data-node="${key}">
          <option value="">${bld ? t("Switch {{item}}...", { item: buildingWord }) : t("Choose {{item}}...", { item: buildingWord })}</option>
          ${pfBuildingsList
            .map(
              b =>
                `<option value="${b.id}" ${bld?.templateId === b.id ? "selected" : ""}>${escapeHtml(buildingName(b.id, b.name))}</option>`
            )
            .join("")}
        </select></div>
        <div data-col="value">${bld ? formatPrice(bldCost.gp) : "—"}</div>
        <div data-col="rooms">${
          bld
            ? `<button type="button" class="pfEditBuildingBtn" data-node="${key}" data-tip="${t("Edit rooms")}">${bld.rooms.length}</button>`
            : "—"
        }</div>
      </div>`;
    })
    .join("");

  const managersHtml = `<div class="boManagersCard">
    <div class="boIncomeTitle">${t("HQ Managers")}</div>
    <div class="boQuickInline">
      ${(faction.hq.managers ?? [])
        .map(m => {
          const md = PF_MANAGERS_CATALOG[m.managerId];
          const charName = typeof m.characterId === "number" ? pack.history?.figures?.[m.characterId]?.name : undefined;
          return `<span class="boBadge good">${escapeHtml(md ? managerName(md.id, md.name) : m.managerId)}${charName ? ` · ${escapeHtml(charName)}` : ""} <button type="button" class="pfRemoveMgrBtn" data-mgr-id="${escapeHtml(m.id)}" style="border:0;background:none;color:inherit;cursor:pointer;padding:0 2px;">×</button></span>`;
        })
        .join("")}
      <select class="pfAddMgrSelect">${pfManagersList.map(m => `<option value="${m.id}">${escapeHtml(managerName(m.id, m.name))}</option>`).join("")}</select>
      <button type="button" class="pfAddMgrBtn">${t("+ Manager")}</button>
    </div>
  </div>`;

  const renderHeaderBadges = (b: FactionYieldBreakdown) => /* html */ `
    <select class="factionScaleSelect" data-tip="${t("Multiplier for staff, facilities and gold")}" style="font-size: 0.9em; margin-right: 4px; padding: 0 2px;">
      ${FACTION_SCALES.map(step => `<option value="${step}" ${step === scale ? "selected" : ""}>${step}×</option>`).join("")}
    </select>
    <span class="badge" style="margin-right: 4px;">${escapeHtml(factionCategoryLabel(faction.category))}</span>
    <span class="badge" style="margin-right: 4px;">${capitalize(faction.allegiance)}</span>
    ${b.mode === "market" ? "" : `<span class="badge" style="margin-right: 4px;">${EconomyTerms.modeLabel(b.mode)}</span>`}
    <span class="badge" style="margin-right: 4px;">👥 ${pf.headcount} ${t("staff")}</span>
    <span class="badge" style="margin-right: 4px;">🏢 ${pf.buildingCount} ${escapeHtml(buildingsWord)}</span>
    <span class="badge" style="margin-right: 4px;">📈 ${b.ledger ? `${formatCapacity(b.ledger.net)}/day` : `${formatFactionValue(b.dailyIncome, b.mode)}/day`}</span>
    <span class="badge" style="margin-right: 4px;">🏙️ ${renderProsperityPercent(b.prosperity)} prosperity</span>
    <span class="badge" style="margin-right: 4px;">⚖️ ${rn(b.stability * 100)}% stability</span>
    ${b.ledger && b.ledger.tithe > 0 ? `<span class="badge">🏛️ ${formatCapacity(b.ledger.tithe)}/day tithe</span>` : b.economy.charterTitheDaily > 0 ? `<span class="badge">🏛️ ${formatFactionValue(b.economy.charterTitheDaily, b.mode)}/day tithe</span>` : ""}
  `;

  const markup = /* html */ `
    <div id="${dialogDomId}" class="dialog stable editorDialog" style="width: 100%; min-width: 860px; max-width: 95vw; max-height: 80vh; overflow-y: auto; overflow-x: hidden;">
      <style>
        #${dialogDomId}::-webkit-scrollbar {
          width: 8px;
        }
        #${dialogDomId}::-webkit-scrollbar-track {
          background: rgba(0, 0, 0, 0.05);
        }
        #${dialogDomId}::-webkit-scrollbar-thumb {
          background-color: rgba(94, 79, 162, 0.35);
          border-radius: 4px;
        }
        #${dialogDomId}::-webkit-scrollbar-thumb:hover {
          background-color: rgba(94, 79, 162, 0.6);
        }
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
          transition: all 0.15s ease;
        }
        #${dialogDomId} .tabBtn:hover {
          background-color: var(--ac-accent-tint, rgba(94, 79, 162, 0.06));
        }
        #${dialogDomId} .tabBtn.active {
          font-weight: bold;
          background-color: var(--ac-raised, rgba(94, 79, 162, 0.12));
          border-color: var(--ac-border, rgba(94, 79, 162, 0.4));
          border-bottom: 2px solid var(--ac-accent, #5e4fa2);
          color: var(--ac-accent, #5e4fa2);
        }
        #${dialogDomId} .table > .states:nth-child(even) {
          background-image: none;
          background-color: var(--ac-well-soft, rgba(0, 0, 0, 0.04));
        }
        #${dialogDomId} .table > .states:nth-child(odd) {
          background-image: none;
          background-color: transparent;
        }
        #${dialogDomId} .table > .states:hover {
          background-image: none;
          background-color: var(--ac-accent-tint, rgba(94, 79, 162, 0.08));
          border-color: var(--ac-accent, #c4c4c4);
        }
        #${dialogDomId} .header {
          position: sticky;
          top: 0;
          z-index: 1;
          width: auto;
          line-height: 2em;
          background: var(--ac-well, #f3f4f7);
          border: 1px solid transparent;
          padding: 0 0.2em;
          font-weight: 600;
        }
        #${dialogDomId} .factionLedger.columns {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
          align-items: start;
          width: 100%;
          column-gap: 1.8em;
          margin-bottom: 10px;
          font-size: 0.92em;
        }
        #${dialogDomId} .factionLedger h4 {
          margin: 0.2em 0 0.3em;
          border-bottom: 1px solid var(--ac-border, var(--dark-solid));
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 1em;
        }
        #${dialogDomId} .factionLedger .row {
          display: grid;
          align-items: center;
          column-gap: 0.4em;
          line-height: 1.5;
        }
        #${dialogDomId} .factionLedger .row.plain {
          grid-template-columns: minmax(0, 1fr) minmax(6em, max-content);
        }
        #${dialogDomId} .factionLedger .row.revenueRate {
          grid-template-columns: minmax(0, 1fr) 4.2em minmax(5.5em, max-content);
        }
        #${dialogDomId} .factionLedger .row.budget {
          grid-template-columns: minmax(0, 2.2fr) 4.2em minmax(1em, 1fr) minmax(5em, max-content);
        }
        #${dialogDomId} .factionLedger .row .name {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          display: inline-flex;
          align-items: center;
          gap: 0.2em;
        }
        #${dialogDomId} .factionLedger .bar {
          height: 0.7em;
          background: var(--ac-well, #eee);
        }
        #${dialogDomId} .factionLedger .right {
          text-align: right;
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }
        #${dialogDomId} .factionLedger .total {
          font-weight: bold;
          border-top: 1px solid var(--ac-border, #ccc);
        }
        #${dialogDomId} .factionLedger .muted {
          font-size: 0.85em;
          color: var(--ac-muted, #666);
        }
        #${dialogDomId} .factionLedger .swatch {
          display: inline-block;
          width: 0.8em;
          height: 0.8em;
          margin-right: 0.25em;
          vertical-align: middle;
        }
      </style>

      <div style="font-size: 1.1em; font-weight: bold; margin-bottom: 4px;">
        <span style="color: ${faction.color};">${faction.icon || "⚔️"}</span> ${escapeHtml(faction.name)}
      </div>
      <div id="factionHeaderBadges" style="font-size: 0.9em; opacity: 0.9; margin-bottom: 8px;">
        ${renderHeaderBadges(breakdown)}
      </div>

      ${renderFactionEconomyLedger(faction, breakdown)}

      <!-- Tab Buttons -->
      <div class="dialogTabs">
        <button type="button" class="tabBtn ${activeTab === "outposts" ? "active" : ""}" data-tab="outposts">
          🏛️ ${t("HQ & Branches")} (${1 + faction.outposts.length})
        </button>
        <button type="button" class="tabBtn ${activeTab === "crews" ? "active" : ""}" data-tab="crews">
          👥 ${escapeHtml(buildingsWord)} & ${t("Teams")} (${pf.buildingCount})
        </button>
      </div>

      <!-- Tab 1: HQ & Outposts -->
      <div class="tabPanel" data-panel="outposts" style="display: ${activeTab === "outposts" ? "block" : "none"}; width: 0; min-width: 100%; margin-bottom: 12px;">
        <div id="outpostsTable" class="table" style="--table-columns: minmax(9em, 1.4fr) 6em 5.5em 6.9em 6.9em minmax(8em, 1fr) 9.5em 2.5em; width: 0; min-width: 100%;">
          <div class="header">
            <div>${isAstralView() ? t("System") : t("Burg")}</div>
            <div style="justify-content: center; text-align: center;">${t("Influence")}</div>
            <div style="justify-content: center; text-align: center;" data-tip="${t("Daily credits in market states, influence in command and post-scarcity ones")}">${t("Income")}</div>
            <div style="justify-content: center; text-align: center;" data-tip="${t("Staff paid by administration, court and infrastructure")}">${t("Staff")}</div>
            <div style="justify-content: center; text-align: center;" data-tip="${t("Guards paid by military")}">${t("Guards")}</div>
            <div style="justify-content: center; text-align: center;" data-tip="${t("Net daily economy and provincial stability impact on the host")}">${t("Host Impact")}</div>
            <div style="justify-content: center; text-align: center;" data-tip="${t("Flat host impact on top of the scaled presence")}">${t("Host Adj.")}</div>
            <div></div>
          </div>
          ${locationsTableRows}
        </div>
        <div style="width: 0; min-width: 100%; display: flex; gap: 4px; margin-top: 4px;">
          <select id="newOutpostBurgSelect" style="flex-grow: 1;">${burgOptions}</select>
          <button id="addOutpostBtn" class="btn">${t("+ Outpost")}</button>
        </div>
      </div>

      <!-- Tab 2: Installations and Teams -->
      <div class="tabPanel" data-panel="crews" style="display: ${activeTab === "crews" ? "block" : "none"}; width: 0; min-width: 100%; margin-bottom: 12px;">
        <div class="boTreasuryRow" style="margin-bottom: 6px;">
          <strong>${t("Capitals Pool")} (${scale}×):</strong>
          ${CAPITAL_TYPES.map(
            tp =>
              `<label>${escapeHtml(capitalLabel(tp))} <input type="number" class="pfCapInput" data-cap="${tp}" value="${faction.capital?.[tp] ?? 0}" step="1" /></label>`
          ).join("")}
          <span class="boBadge good" style="margin-left:auto;">Take 10: ${formatPrice(pf.netTake10GpPerDay)}/d</span>
        </div>

        <div class="boCard">
          <div class="boIncomeTitle">${t("Teams")}</div>
          <div class="table" style="--table-columns: minmax(9em, 1.4fr) minmax(7em, 1.1fr) 4.5em 5em 6em 3.5em 2.3em;">
            <div class="header">
              <div data-col="team"><span>${t("Team")}</span></div>
              <div data-col="location"><span>${t("Location")}</span></div>
              <div data-col="count"><span>${t("Count")}</span></div>
              <div data-col="size"><span>${t("Size")}</span></div>
              <div data-col="output"><span>${t("Output")}</span></div>
              <div data-col="bonus"><span>${t("Bonus")}</span></div>
              <div data-col="actions"></div>
            </div>
            ${teamRows || `<div class="boEmpty">${t("No teams")}</div>`}
          </div>
          <div class="boQuickInline">
            <select id="pfAddTeamSelect">${pfTeamsList.map(tm => `<option value="${tm.id}">${escapeHtml(teamName(tm.id, tm.name))} (${tm.sizePeople * scale})</option>`).join("")}</select>
            <select id="pfAddTeamNode">${pfNodeEntries.map(entry => `<option value="${entry.key}">${escapeHtml(entry.label)}</option>`).join("")}</select>
            <button type="button" class="pfAddTeamBtn">${t("+ Team")}</button>
          </div>
        </div>

        <div class="boCard">
          <div class="boIncomeTitle">${escapeHtml(buildingsWord)}</div>
          <div class="table" style="--table-columns: minmax(9em, 1.4fr) minmax(7em, 1.1fr) minmax(8em, 1.3fr) 6em 4em;">
            <div class="header">
              <div data-col="building"><span>${escapeHtml(buildingWord)}</span></div>
              <div data-col="location"><span>${t("Location")}</span></div>
              <div data-col="type"><span>${t("Type")}</span></div>
              <div data-col="value"><span>${t("Value")}</span></div>
              <div data-col="rooms"><span>${t("Rooms")}</span></div>
            </div>
            ${buildingRows || `<div class="boEmpty">${t("No installations")}</div>`}
          </div>
        </div>

        ${managersHtml}
      </div>

      <div style="width: 0; min-width: 100%; margin-top: 4px;">
        <textarea id="factionNotesInput" placeholder="${t("Free-hand notes about this faction")}" style="width: 100%; min-height: 3.4em; resize: vertical;">${escapeHtml(faction.note ?? "")}</textarea>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML("beforeend", markup);

  Dialog.open(dialogDomId, {
    title: `${t("Manage Organization")} - ${faction.name}`,
    width: "auto",
    minWidth: 860,
    maxHeight: Math.round((window.innerHeight || 800) * 0.85),
    position: { my: "center", at: "center", of: window },
    onClose: () => Dialog.destroy(dialogDomId)
  });

  const refreshHostImpacts = (next: FactionYieldBreakdown) => {
    const dlg = ensureEl(dialogDomId);
    const hqIncEl = dlg?.querySelector<HTMLElement>('[data-node-income="hq"]');
    if (hqIncEl) hqIncEl.textContent = formatDailyIncome(next.hq?.dailyIncome, next.mode);
    const hqImpactEl = dlg?.querySelector<HTMLElement>('[data-node-impact="hq"]');
    if (hqImpactEl) hqImpactEl.innerHTML = renderHostImpactHtml(faction.hq, true, next.prosperity);
    faction.outposts.forEach((op, idx) => {
      const incEl = dlg?.querySelector<HTMLElement>(`[data-node-income="outpost:${idx}"]`);
      const nodeBreakdown = next.outposts.find(b => b.node === op);
      if (incEl) incEl.textContent = formatDailyIncome(nodeBreakdown?.dailyIncome, next.mode);
      const el = dlg?.querySelector<HTMLElement>(`[data-node-impact="outpost:${idx}"]`);
      if (el) el.innerHTML = renderHostImpactHtml(op, false, next.prosperity);
    });
  };

  const refreshLedgerAndCrews = (preserveFocusSelector?: string) => {
    const next = Living.getFactionYieldBreakdown(faction);
    const econ = next.economy;
    const dlg = ensureEl(dialogDomId);
    const badgesEl = findEl("factionHeaderBadges");
    if (badgesEl) badgesEl.innerHTML = renderHeaderBadges(next);
    const streamsEl = findEl("factionRevenueStreams");
    if (streamsEl) streamsEl.innerHTML = renderRevenueStreamsHtml(next);
    const collectedEl = findEl("factionRevenueCollected");
    if (collectedEl) {
      collectedEl.textContent = formatFactionValue(econ.collectedDaily, next.mode);
      collectedEl.className = `right ${tone(econ.collectedDaily)}`;
    }
    const subnoteEl = findEl("factionRevenueSubnote");
    if (subnoteEl) {
      const n = next.nodes.length;
      subnoteEl.textContent =
        econ.hostProductShare > 0
          ? `${n} ${n === 1 ? t("active node") : t("active nodes")} · ${t("{{share}}% of host product", { share: econ.hostProductShare })}`
          : `${n} ${n === 1 ? t("active node") : t("active nodes")}`;
    }
    const capacityEl = findEl("factionCapacityLedger");
    if (capacityEl && next.ledger) capacityEl.outerHTML = renderFactionCapacityLedger(faction, next);
    const expEl = findEl("factionLedgerExpenses");
    if (expEl) expEl.innerHTML = renderExpensesPanel(faction, next);
    if (preserveFocusSelector && dlg) {
      dlg.querySelector<HTMLInputElement>(preserveFocusSelector)?.focus();
    }
    refreshHostImpacts(next);
    factionsTable.refresh();
  };

  ensureEl(dialogDomId)?.addEventListener("input", event => {
    const target = event.target as HTMLElement;
    const budgetInput = target?.closest<HTMLInputElement>(".factionBudgetInput");
    if (budgetInput?.dataset.bucket) {
      const bucket = budgetInput.dataset.bucket as FactionExpenseBucket;
      const val = Number.isFinite(budgetInput.valueAsNumber) ? budgetInput.valueAsNumber : 0;
      Factions.setBudget(factionId, { [bucket]: val });
      refreshLedgerAndCrews(`.factionBudgetInput[data-bucket="${bucket}"]`);
      return;
    }

    const revInput = target?.closest<HTMLInputElement>(".factionRevenueInput");
    if (revInput?.dataset.rateKey) {
      const key = revInput.dataset.rateKey as "primary" | "secondary" | "charterTithe";
      const val = Number.isFinite(revInput.valueAsNumber) ? revInput.valueAsNumber : 0;
      Factions.setRevenue(factionId, { [key]: val });
      Living.syncFactionEffects();
      refreshLedgerAndCrews(`.factionRevenueInput[data-rate-key="${key}"]`);
    }
  });

  ensureEl(dialogDomId)?.addEventListener("click", event => {
    const target = (event.target as HTMLElement)?.closest<HTMLElement>(".factionSellStashBtn");
    if (!target) return;
    Dialog.confirm({
      title: t("Sell treasures"),
      message: t("Sell a quarter of the stash for half its value? The proceeds go to the treasury."),
      confirm: t("Sell"),
      event,
      onConfirm: () => {
        Living.sellFactionTreasure(factionId);
        refreshLedgerAndCrews();
      }
    });
  });

  findEl("resetFactionRevenueBtn")?.addEventListener("click", () => {
    Factions.resetRevenue(factionId);
    Living.syncFactionEffects();
    refreshLedgerAndCrews();
  });

  findEl("resetFactionBudgetBtn")?.addEventListener("click", () => {
    Factions.resetBudget(factionId);
    Living.syncFactionEffects();
    refreshLedgerAndCrews();
  });

  const adjContainer = findEl("factionRevenueAdjustments");
  if (adjContainer) {
    mountAdjustments(adjContainer, faction.adjustments ?? [], EconomyTerms.adjustments(), lines => {
      Factions.setAdjustments(factionId, lines);
      Living.syncFactionEffects();
      refreshLedgerAndCrews();
    });
  }

  ensureEl(dialogDomId)
    ?.querySelectorAll<HTMLElement>(".openBurgBtn")
    .forEach(element => {
      element.addEventListener("click", () => {
        const burgId = Number(element.dataset.burg);
        if (!burgId) return;
        if (isAstralView()) void Controllers.AstralSystemEditor.open(burgId);
        else void Controllers.BurgEditor.open(burgId);
      });
    });

  ensureEl(dialogDomId)
    ?.querySelectorAll<HTMLInputElement>(".nodeInfluenceInput")
    .forEach(input => {
      input.addEventListener("change", () => {
        const clamped = minmax(Math.round(Number(input.value) || 0), 0, 100);
        input.value = String(clamped);
        if (input.dataset.node === "hq") {
          faction.hq.influence = clamped;
        } else {
          const idx = Number(input.dataset.index);
          if (faction.outposts[idx]) faction.outposts[idx].influence = clamped;
        }
        Living.syncFactionEffects();
        openOutpostsDialog(factionId, currentTab);
        factionsTable.refresh();
      });
    });

  ensureEl(dialogDomId)
    ?.querySelectorAll<HTMLInputElement>(".nodePersonnelInput")
    .forEach(input => {
      input.addEventListener("change", () => {
        const node = input.dataset.node === "hq" ? faction.hq : faction.outposts[Number(input.dataset.index)];
        if (!node) return;
        if (input.classList.contains("nodeHostGoldInput"))
          node.hostAdjustments = { ...node.hostAdjustments, gold: rn(input.valueAsNumber || 0, 2) };
        else node.hostAdjustments = { ...node.hostAdjustments, stability: rn(input.valueAsNumber || 0, 1) };
        Living.syncFactionEffects();
        openOutpostsDialog(factionId, currentTab);
        factionsTable.refresh();
      });
    });

  findEl<HTMLTextAreaElement>("factionNotesInput")?.addEventListener("input", event => {
    faction.note = (event.target as HTMLTextAreaElement).value;
  });

  // Pathfinder Teams / Facilities / Managers listeners
  const resolvePfNode = (key?: string): FactionHq | FactionOutpost | undefined =>
    key === "hq" ? faction.hq : key?.startsWith("outpost:") ? faction.outposts[Number(key.split(":")[1])] : undefined;

  const reopenPf = () => {
    syncFactionState(faction);
    Living.syncFactionEffects();
    Layers.draw("factions");
    openOutpostsDialog(factionId, currentTab);
    factionsTable.refresh();
  };

  ensureEl(dialogDomId)?.addEventListener("change", event => {
    const target = event.target as HTMLElement;
    if (target.classList.contains("factionScaleSelect")) {
      const scale = normalizeFactionScale((target as HTMLSelectElement).value);
      if (scale) {
        Factions.setScale(factionId, scale);
        Living.syncFactionEffects();
        Layers.draw("factions");
        openOutpostsDialog(factionId, currentTab);
        factionsTable.refresh();
      }
      return;
    }
    if (target.classList.contains("pfCapInput")) {
      const tp = target.dataset.cap as keyof NonNullable<Faction["capital"]> | undefined;
      const val = (target as HTMLInputElement).valueAsNumber;
      if (tp && Number.isFinite(val)) {
        faction.capital ??= zeroCapitalPool();
        faction.capital[tp] = val;
      }
      return;
    }
    if (target.classList.contains("pfSwapBuildingSelect")) {
      const select = target as HTMLSelectElement;
      const node = resolvePfNode(select.dataset.node);
      const tpl = select.value ? getPfBuilding(select.value) : undefined;
      if (node && tpl) {
        const isHq = select.dataset.node === "hq";
        const bld = {
          id: isHq ? "hq-bld" : `op-bld-${node.burgId ?? node.cell}`,
          name: buildingName(tpl.id, tpl.name),
          templateId: tpl.id,
          rooms: [] as ReturnType<typeof createRoomInstance>[],
          roomsSeeded: true
        };
        for (const r of tpl.rooms) {
          for (let k = 0; k < r.count; k++) bld.rooms.push(createRoomInstance(bld.rooms, r.roomId, r));
        }
        node.building = bld;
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
      if (source && targetNode && source !== targetNode) {
        const building = source.building;
        source.building = targetNode.building;
        targetNode.building = building;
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
      return;
    }
  });

  ensureEl(dialogDomId)?.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const nodeBtn = target.closest<HTMLElement>(
      ".pfAddTeamBtn, .pfRemoveTeamBtn, .pfEditBuildingBtn, .pfAddRoomBtn, .pfRemoveRoomBtn, .pfRoomAugBtn, .pfAddMgrBtn, .pfRemoveMgrBtn"
    );
    if (!nodeBtn) return;

    if (nodeBtn.classList.contains("pfAddTeamBtn")) {
      const key = ensureEl<HTMLSelectElement>("pfAddTeamNode")?.value;
      const node = resolvePfNode(key);
      const sel = ensureEl<HTMLSelectElement>("pfAddTeamSelect")?.value;
      if (node && sel) {
        node.teams ??= [];
        node.teams.push(createTeamInstance(node.teams, sel));
        reopenPf();
      }
    } else if (nodeBtn.classList.contains("pfRemoveTeamBtn")) {
      const node = resolvePfNode(nodeBtn.dataset.node);
      const tid = nodeBtn.dataset.teamId;
      if (node?.teams && tid) {
        node.teams = node.teams.filter(tm => tm.id !== tid);
        reopenPf();
      }
    } else if (nodeBtn.classList.contains("pfEditBuildingBtn")) {
      openFactionBuildingEditor(factionId, nodeBtn.dataset.node);
    } else if (nodeBtn.classList.contains("pfAddRoomBtn")) {
      const key = nodeBtn.dataset.node;
      const node = resolvePfNode(key);
      const sel = ensureEl(dialogDomId).querySelector<HTMLSelectElement>(`.pfAddRoomSelect[data-node="${key}"]`)?.value;
      if (node && sel) {
        node.building ??= {
          id: key === "hq" ? "hq-bld" : `op-bld-${node.burgId ?? node.cell}`,
          name: buildingWord,
          rooms: []
        };
        node.building.rooms.push(createRoomInstance(node.building.rooms, sel));
        reopenPf();
      }
    } else if (nodeBtn.classList.contains("pfRemoveRoomBtn")) {
      const node = resolvePfNode(nodeBtn.dataset.node);
      const rid = nodeBtn.dataset.roomId;
      if (node?.building && rid) {
        node.building.rooms = node.building.rooms.filter(r => r.id !== rid);
        reopenPf();
      }
    } else if (nodeBtn.classList.contains("pfRoomAugBtn")) {
      const node = resolvePfNode(nodeBtn.dataset.node);
      const rid = nodeBtn.dataset.roomId;
      const aug = nodeBtn.dataset.aug as "furnished" | "fortified" | "broken" | undefined;
      const rm = node?.building?.rooms.find(r => r.id === rid);
      if (rm && aug) {
        rm[aug] = !rm[aug];
        reopenPf();
      }
    } else if (nodeBtn.classList.contains("pfAddMgrBtn")) {
      const sel = ensureEl(dialogDomId).querySelector<HTMLSelectElement>(".pfAddMgrSelect")?.value;
      if (sel) {
        faction.hq.managers ??= [];
        faction.hq.managers.push({ id: nextDowntimeId("m", faction.hq.managers), managerId: sel, active: true });
        reopenPf();
      }
    } else if (nodeBtn.classList.contains("pfRemoveMgrBtn")) {
      const mid = nodeBtn.dataset.mgrId;
      if (faction.hq.managers && mid) {
        faction.hq.managers = faction.hq.managers.filter(m => m.id !== mid);
        reopenPf();
      }
    }
  });

  // Tab switching listener
  ensureEl(dialogDomId)
    ?.querySelectorAll(".tabBtn")
    .forEach(btn => {
      btn.addEventListener("click", e => {
        const target = e.currentTarget as HTMLElement;
        const tab = target.dataset.tab as "outposts" | "crews";
        if (!tab) return;
        currentTab = tab;
        ensureEl(dialogDomId)
          ?.querySelectorAll(".tabBtn")
          .forEach(b => {
            b.classList.remove("active");
          });
        target.classList.add("active");
        ensureEl(dialogDomId)
          ?.querySelectorAll(".tabPanel")
          .forEach(p => {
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
      syncFactionState(faction);
      Living.syncFactionEffects();
      Layers.draw("factions");
      openOutpostsDialog(factionId, currentTab);
      factionsTable.refresh();
    }
  });

  ensureEl(dialogDomId)
    ?.querySelectorAll(".removeOutpostBtn")
    .forEach(btn => {
      btn.addEventListener("click", e => {
        const target = e.currentTarget as HTMLElement;
        const idx = Number(target.dataset.index);
        faction.outposts.splice(idx, 1);
        syncFactionState(faction);
        Living.syncFactionEffects();
        Layers.draw("factions");
        openOutpostsDialog(factionId, currentTab);
        factionsTable.refresh();
      });
    });
}

const BUILDING_EDITOR_ID = "factionBuildingEditor";
const BUILDING_ROOM_COLUMNS: EditorColumn[] = [
  { key: "room", label: t("Rooms"), width: "9em" },
  { key: "output", label: t("Output"), width: "6em" },
  { key: "augments", label: t("Augments"), width: "7em" },
  { key: "bonus", label: t("Bonus"), width: "4em" },
  { key: "actions", width: "2.3em", permanent: true }
];

/** Edit one node's building rooms; the main organization dialog stays open behind it. */
function openFactionBuildingEditor(factionId: number, nodeKey?: string): void {
  const faction = pack.factions?.[factionId];
  const node =
    nodeKey === "hq"
      ? faction?.hq
      : nodeKey?.startsWith("outpost:")
        ? faction?.outposts[Number(nodeKey.split(":")[1])]
        : undefined;
  const building = node?.building;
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
    Living.syncFactionEffects();
    Layers.draw("factions");
    renderRows();
    openOutpostsDialog(factionId, "crews");
    factionsTable.refresh();
  };

  const render = () => {
    const root = findEl(BUILDING_EDITOR_ID);
    if (!root) return;
    root.innerHTML = `<div class="boCard">
      <div class="boOrgHead">
        <div class="boOrgIdentity"><strong>${escapeHtml(building.name)}</strong><span class="boBadge">${escapeHtml(buildingWord)}</span></div>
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
    minWidth: 420,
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
