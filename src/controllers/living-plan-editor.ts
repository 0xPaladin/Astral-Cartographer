// The Living World action plan editor: next season's intents as an editable table,
// with the dispatches ticker docked below it.
// See docs/plans/living-action-plan.md (phases 3-4)
import { Controllers } from "@/controllers";
import { SCHEME_GOAL_BY_ID, SCHEME_VERB_LABELS } from "@/data/scheme-goals";
import { Living } from "@/model/physical/living-generator";
import { FactionArmies } from "@/model/political/faction-armies";
import { Factions } from "@/model/political/factions-generator";
import { getCellPoint } from "@/model/story/journeys/journey-places";
import { clearLivingToasts, drawLivingOverlay, removeLivingOverlay } from "@/renderers/draw-living-overlay";
import { Layers } from "@/renderers/layers";
import { Csv } from "@/services/io/csv";
import type {
  LivingNewsItem,
  PlanActor,
  PlanEditPatch,
  PlannedRow,
  PlanStatus,
  PlanTargetOption
} from "@/types/living";
import { SEASON_NAMES } from "@/types/living";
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
import { ensureEl, findEl } from "@/utils/node-utils";
import { notify } from "@/utils/notices";
import { capitalize, escapeHtml } from "@/utils/string-utils";

const dialogId = "livingPlanEditor";
const position = { my: "center center", at: "center center", of: "svg" };
const MAX_NEWS = 8;

interface PlanFilters {
  search: string;
  type: string;
  standby: boolean;
  armies: boolean;
  lastSeason: boolean;
}

const DEFAULT_FILTERS: PlanFilters = { search: "", type: "all", standby: false, armies: true, lastSeason: false };

const columns: EditorColumn<PlannedRow>[] = [
  { key: "locate", width: "1.2em", permanent: true, sortBy: row => actorName(row), sortType: "alpha" },
  { key: "actor", label: t("Actor"), width: "13em", permanent: true, sortBy: actorName, sortType: "alpha" },
  { key: "type", label: t("Type"), width: "10em", sortBy: actorType, sortType: "alpha" },
  { key: "action", label: t("Action"), width: "13em", sortBy: row => row.action, sortType: "alpha" },
  { key: "target", label: t("Target"), width: "13em", sortBy: row => row.label, sortType: "alpha" },
  {
    key: "progress",
    label: t("Progress"),
    width: "4.5em",
    sortBy: row => progressShare(row),
    sortType: "number",
    align: "right"
  },
  {
    key: "priority",
    label: t("Priority"),
    width: "4em",
    sortBy: row => row.score,
    sortType: "number",
    defaultSort: "desc",
    align: "right"
  },
  { key: "origin", label: t("Origin"), width: "5em", sortBy: row => row.origin, sortType: "alpha" },
  { key: "status", label: t("Status"), width: "3.5em", sortBy: row => row.status ?? "", sortType: "alpha" },
  { key: "edit", width: "3em", sortBy: row => row.action, sortType: "alpha" },
  { key: "actions", width: "1.4em", permanent: true, sortBy: row => row.score }
];

const table = initEditorTable<PlannedRow>({ dialogId, getData: getRows, onUpdate: renderPage });

let filterState: PlanFilters;
let playing = 0;
let timer: number | null = null;
/** rows whose Action select changed but still wait for a target pick */
const pendingKinds = new Map<string, string>();

function open(): void {
  if (findEl(dialogId)) {
    refresh();
    return;
  }

  Living.ensurePlan();
  filterState = dialogState.get(dialogId, "filters", () => ({ ...DEFAULT_FILTERS }));
  filterState = { ...DEFAULT_FILTERS, ...filterState };

  renderDialog();
  table.reset();
  Dialog.open(dialogId, {
    title: t("Living World — Action Plan"),
    width: 1000,
    resizable: false,
    onClose: close,
    position
  });
  drawLivingOverlay();
}

function close(): void {
  pauseClock();
  removeLivingOverlay();
  pendingKinds.clear();
  const view = table.view();
  view.rows = [];
  view.all = [];
}

function refresh(): void {
  if (!findEl(dialogId)) return;
  table.refresh();
}

/** A god-mode intervention changed the world: resync and redraw everything. */
function refreshWorld(): void {
  if (!findEl(dialogId)) return;
  Living.syncWorld();
  redrawMap();
  refresh();
  drawLivingOverlay();
  clearLivingToasts();
}

// ---------------------------------------------------------------- view

function renderDialog(): void {
  Dialog.destroy(dialogId);
  document.body.insertAdjacentHTML(
    "beforeend",
    /* html */ `
    <style>
      #${dialogId} #livingPlanBand {
        display: flex;
        flex-direction: column;
        gap: 0.4em;
        max-height: 22vh;
        overflow-y: auto;
        border-top: 1px solid rgba(0, 0, 0, 0.15);
        padding: 0.45em;
      }
      #${dialogId} .livingBandTitle { font-weight: bold; font-size: 0.85em; color: #5e4fa2; margin: 0.1em 0; }
      #${dialogId} .livingNews {
        display: flex;
        flex-direction: column;
        max-height: 9em;
        overflow-y: auto;
        border: 1px solid rgba(0, 0, 0, 0.16);
        border-radius: 4px;
        background: #ffffff;
        box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.05);
      }
      #${dialogId} .livingNewsItem {
        display: block;
        width: 100%;
        text-align: left;
        border: none;
        border-bottom: 1px solid #e1e4e8;
        padding: 6px 12px;
        min-height: 30px;
        line-height: 1.5;
        font-size: 13px;
        font-family: var(--sans-serif);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        cursor: pointer;
        box-sizing: border-box;
        color: #1f2328;
      }
      #${dialogId} .livingNewsItem:nth-child(even) { background: #f0f4f9; }
      #${dialogId} .livingNewsItem:nth-child(odd) { background: #ffffff; }
      #${dialogId} .livingNewsItem:hover { background: #e2eafc; color: #000; }
      #${dialogId} .livingNewsDate { font-family: var(--monospace); font-size: 0.95em; font-weight: bold; color: #5e4fa2; margin-right: 0.5em; }
      #${dialogId} .livingNewsEmpty { color: #666; font-style: italic; padding: 0.7em 1em; background: #ffffff; }
      #${dialogId} .livingStatus { color: #5e4fa2; font-size: 0.85em; }
    </style>
    <div id="${dialogId}" class="dialog stable editorDialog tableEditorDialog">
      <div id="livingPlanTopBar" class="editorTopBar">
        <select id="livingPlanAddActor" data-tip="${t("Who acts")}" style="max-width: 14em;"></select>
        <select id="livingPlanAddKind" data-tip="${t("What they do")}"></select>
        <select id="livingPlanAddTarget" data-tip="${t("Aim of the action")}"></select>
        <button id="livingPlanAdd" type="button" class="btn" data-tip="${t("Queue the action for the coming season")}">${t("+ Order")}</button>
      </div>
      <div id="livingPlanBody" class="table" data-type="absolute">${renderEditorHeader({ dialogId, columns })}</div>
      <div id="livingPlanFilters" class="editorFilters" data-tip="${t("Apply a filter")}">
        <label for="livingPlanSearch">${t("Search")}: <input id="livingPlanSearch" type="search" /></label>
        <label for="livingPlanTypeFilter">${t("Type")}:
          <select id="livingPlanTypeFilter">
            <option value="all">${t("All")}</option>
            <option value="state">${t("States")}</option>
            <option value="faction">${t("Factions")}</option>
            <option value="army">${t("Armies")}</option>
            <option value="province">${t("Provinces")}</option>
            <option value="world">${t("World")}</option>
          </select>
        </label>
        <label for="livingPlanArmies" class="checkbox-label" data-tip="${t("Show the army rows marching, sieging and holding")}"><input id="livingPlanArmies" class="native" type="checkbox" /> ${t("Show army rows")}</label>
        <label for="livingPlanStandby" class="checkbox-label" data-tip="${t("Rows waiting on the bench: promote one to act this season")}"><input id="livingPlanStandby" class="native" type="checkbox" /> ${t("Show standby rows")}</label>
        <label for="livingPlanLastSeason" class="checkbox-label" data-tip="${t("Include the season that just resolved, with its outcomes")}"><input id="livingPlanLastSeason" class="native" type="checkbox" /> ${t("Show last season")}</label>
      </div>
      <div id="livingPlanFooter" class="totalLine" style="justify-content: space-between; gap: 6px;">
        <button id="livingPlanDate" type="button" data-tip="${t("Open the Legends browser")}"></button>
        <span id="livingPlanEschaton" style="font-weight: bold; color: #6a4c93; cursor: default;"></span>
      </div>
      <div id="livingPlanBottom" class="editorToolbar" style="justify-content: space-between;">
        <div style="display: flex; gap: 4px; align-items: center;">
          <button id="livingPlanRefresh" type="button" class="icon-cw" data-tip="${t("Refresh")}"></button>
          <button id="livingPlanExport" type="button" class="icon-download" data-tip="${t("Save data as a CSV file")}"></button>
          <button id="livingPlanPause" type="button" class="pressed" data-tip="${t("Pause the seasons")}">❚❚</button>
          <button id="livingPlanStep" type="button" data-tip="${t("Step one season")}">⏵</button>
          <button id="livingPlanStepYear" type="button" data-tip="${t("Step one year")}">⏩</button>
          <button id="livingPlanPlay" type="button" data-tip="${t("Play one season per second")}">▶</button>
          <button id="livingPlanPlay4" type="button" data-tip="${t("Play four seasons per second")}">▶▶</button>
        </div>
        <div style="display: flex; gap: 4px; align-items: center;">
          <label for="livingPlanBeats" data-tip="${t("Notable actions the director may plan per season")}">${t("Beats per season")}:
            <input id="livingPlanBeats" type="number" min="1" max="8" step="1" style="width: 3em" />
          </label>
          <button id="livingPlanReplan" type="button" class="btn" data-tip="${t("Ask the director to plan the season again")}">${t("Re-plan")}</button>
          <button id="livingPlanScripts" type="button" class="btn" data-tip="${t("Open the Living World phase scripts")}">${t("Scripts")}</button>
        </div>
      </div>
      <div id="livingPlanBand">
        <div class="livingBandTitle">${t("Dispatches")}</div>
        <div id="livingPlanNews" class="livingNews"></div>
      </div>
    </div>`
  );

  initColumnVisibility({ dialogId, columns, onUpdate: () => table.refresh() });
  bindColumnSorting(dialogId, () => table.reset());
  ensureEl("livingPlanRefresh").addEventListener("click", refresh);
  ensureEl("livingPlanExport").addEventListener("click", () => {
    const rows = getRows().map(row => [
      actorName(row),
      actorType(row),
      row.action,
      row.label,
      Math.round(progressShare(row) * 100),
      row.score,
      row.origin,
      row.status ?? ""
    ]);
    Csv.download(
      "Living_Action_Plan",
      ["Actor", "Type", "Action", "Target", "Progress %", "Priority", "Origin", "Status"],
      rows
    );
  });

  ensureEl<HTMLInputElement>("livingPlanSearch").addEventListener("input", function () {
    filterState.search = this.value;
    table.refresh();
  });
  ensureEl<HTMLSelectElement>("livingPlanTypeFilter").addEventListener("change", function () {
    filterState.type = this.value;
    table.reset();
  });
  ensureEl<HTMLInputElement>("livingPlanStandby").addEventListener("change", function () {
    filterState.standby = this.checked;
    table.reset();
  });
  ensureEl<HTMLInputElement>("livingPlanLastSeason").addEventListener("change", function () {
    filterState.lastSeason = this.checked;
    table.reset();
  });
  ensureEl<HTMLInputElement>("livingPlanArmies").addEventListener("change", function () {
    filterState.armies = this.checked;
    table.reset();
  });

  ensureEl("livingPlanPause").addEventListener("click", pauseClock);
  ensureEl("livingPlanStep").addEventListener("click", () => step(1));
  ensureEl("livingPlanStepYear").addEventListener("click", () => step(4));
  ensureEl("livingPlanPlay").addEventListener("click", () => play(1));
  ensureEl("livingPlanPlay4").addEventListener("click", () => play(4));
  ensureEl("livingPlanReplan").addEventListener("click", replan);
  ensureEl("livingPlanDate").addEventListener("click", () => void Controllers.LegendsOverview.open());
  ensureEl("livingPlanScripts").addEventListener("click", () => {
    document.dispatchEvent(new CustomEvent("astral:open-script-studio", { detail: { id: "living/classic" } }));
  });
  ensureEl<HTMLInputElement>("livingPlanBeats").addEventListener("change", function () {
    setBeatBudget(Number(this.value));
  });
  ensureEl<HTMLSelectElement>("livingPlanAddActor").addEventListener("change", updateAddKindOptions);
  ensureEl<HTMLSelectElement>("livingPlanAddKind").addEventListener("change", updateAddTargetOptions);
  ensureEl("livingPlanAdd").addEventListener("click", addOrder);

  const body = ensureEl("livingPlanBody");
  body.addEventListener("click", handleTableClick);
  body.addEventListener("change", handleTableChange);
  renderEditorPagination(ensureEl("livingPlanFooter"), table.view(), page => table.goto(page));

  updateFilterControls();
  updateAddActorOptions();
  renderControls();
}

function updateFilterControls(): void {
  ensureEl<HTMLInputElement>("livingPlanSearch").value = filterState.search;
  ensureEl<HTMLSelectElement>("livingPlanTypeFilter").value = filterState.type;
  ensureEl<HTMLInputElement>("livingPlanArmies").checked = filterState.armies;
  ensureEl<HTMLInputElement>("livingPlanStandby").checked = filterState.standby;
  ensureEl<HTMLInputElement>("livingPlanLastSeason").checked = filterState.lastSeason;
}

function renderPage(view: TableView<PlannedRow>): void {
  const container = findEl("livingPlanBody");
  if (!container) return;

  ensureEl("livingPlanDate").textContent = Living.formatSeasonDate();
  ensureEl<HTMLInputElement>("livingPlanBeats").value = String(Living.beatBudget());
  renderEditorPagination(ensureEl("livingPlanFooter"), view, page => table.goto(page));
  renderNews(Living.getState().recentNews ?? []);
  renderEschaton();

  container.querySelectorAll(":scope > .states").forEach(el => {
    el.remove();
  });
  container.insertAdjacentHTML("beforeend", view.rows.map(renderRow).join(""));
}

// ---------------------------------------------------------------- bottom band

function renderEschaton(): void {
  const el = findEl("livingPlanEschaton");
  if (!el) return;

  const eschaton = Living.getEschaton?.() ?? 0;
  const wheelReady = eschaton >= 100;
  el.textContent = `⏳ ${eschaton}`;
  el.title = `${t("The eschaton clock: how close this age is to its finale")} (${eschaton}/100).${
    wheelReady ? ` ${t("The Wheel of Ages may be turned!")}` : ` ${t("Reach eschaton 100 to turn it.")}`
  }`;
}

function renderNews(news: LivingNewsItem[]): void {
  const wrap = findEl("livingPlanNews");
  if (!wrap) return;

  const items = news.slice(0, MAX_NEWS);
  if (items.length === 0) {
    wrap.innerHTML = `<span class="livingNewsEmpty">${t("No dispatches yet - step a season.")}</span>`;
    return;
  }

  wrap.innerHTML = items
    .map(item => {
      const date = `${item.year} ${SEASON_NAMES[item.season] ?? ""}`.trim();
      const burgAttr = item.burgId ? ` data-burg="${item.burgId}"` : "";
      const stateAttr = item.stateId ? ` data-state="${item.stateId}"` : "";
      const cellAttr = item.cell !== undefined ? ` data-cell="${item.cell}"` : "";
      return `<button type="button" class="livingNewsItem"${burgAttr}${stateAttr}${cellAttr}>
        <span class="livingNewsDate">${date}</span>${escapeHtml(item.text)}
      </button>`;
    })
    .join("");

  for (const row of wrap.querySelectorAll<HTMLElement>(".livingNewsItem")) {
    row.addEventListener("click", focusNews);
  }
}

function focusNews(this: HTMLElement): void {
  const burgId = Number(this.dataset.burg ?? 0);
  const stateId = Number(this.dataset.state ?? 0);
  if (burgId) zoomToLocation(undefined, burgId);
  else if (stateId) zoomToState(stateId);
  const cell = Number(this.dataset.cell ?? Number.NaN);
  if (!Number.isFinite(cell)) return;
  const point = getCellPoint(cell);
  if (point) zoomTo(point[0], point[1], 8, 1000);
}

function zoomToLocation(cell?: number, burgId?: number): void {
  if (burgId && pack.burgs[burgId]) {
    const burg = pack.burgs[burgId];
    if (Number.isFinite(burg.x) && Number.isFinite(burg.y)) {
      zoomTo(burg.x, burg.y, 8, 1000);
      return;
    }
    if (burg.cell !== undefined) {
      const point = getCellPoint(burg.cell);
      if (point) {
        zoomTo(point[0], point[1], 8, 1000);
        return;
      }
    }
  }
  if (cell !== undefined && Number.isFinite(cell)) {
    const point = getCellPoint(cell);
    if (point) zoomTo(point[0], point[1], 8, 1000);
  }
}

function zoomToState(stateId: number): void {
  const state = pack.states[stateId];
  if (!state || state.removed) return;
  if (state.pole) {
    zoomTo(state.pole[0], state.pole[1], 4, 1500);
    return;
  }
  if (state.capital && pack.burgs[state.capital]) {
    const burg = pack.burgs[state.capital];
    if (Number.isFinite(burg.x) && Number.isFinite(burg.y)) {
      zoomTo(burg.x, burg.y, 6, 1500);
      return;
    }
  }
  if (state.center !== undefined) {
    const point = getCellPoint(state.center) ?? pack.cells.p?.[state.center];
    if (point) zoomTo(point[0], point[1], 4, 1500);
  }
}

// ---------------------------------------------------------------- rows

function getRows(): PlannedRow[] {
  const living = Living.getState();
  const visible = (row: PlannedRow): boolean =>
    (row.origin !== "standby" || filterState.standby) && (actorGroup(row) !== "army" || filterState.armies);

  const rows = (living.plan ?? []).filter(visible);
  if (filterState.lastSeason) {
    for (const row of living.lastPlan ?? []) {
      if (visible(row) && !rows.some(entry => entry.id === row.id)) rows.push(row);
    }
  }

  let filtered = rows;
  if (filterState.type !== "all") filtered = filtered.filter(row => actorGroup(row) === filterState.type);
  const search = filterState.search.toLowerCase().trim();
  if (search) {
    filtered = filtered.filter(row => `${actorName(row)} ${row.label}`.toLowerCase().includes(search));
  }

  return findEl(`${dialogId}Header`) ? sortDataByColumns(dialogId, filtered, columns) : filtered;
}

const STATUS_GLYPHS: Record<PlanStatus, string> = { done: "✓", failed: "✗", skipped: "⏸" };

/** Short verbs for the forecast rows: the Action cell stays scannable. */
const ACTION_LABELS: Record<string, string> = {
  ignite: "Uprising",
  spread: "Spreads",
  crush: "Crushed",
  defect: "Defects",
  secede: "Secession",
  collapse: "Collapse",
  border_drift: "Drift",
  diplomacy: "Diplomacy",
  religion: "Conversions",
  fiscal_dispatch: "Fiscal turn",
  succession: "Succession",
  march: "March",
  hold: "Hold",
  engage: "Engage",
  siege: "Siege",
  conquer: "Attack",
  pacify: "Pacify",
  build_work: "Build",
  muster: "Muster",
  suppress_faction: "Suppress",
  expand_network: "Outpost",
  subvert: "Subvert",
  crusade_or_raid: "Raid",
  ascend: "Ascend"
};

function shortAction(row: PlannedRow): string {
  if (row.actor.kind === "villain") {
    const scheme = (pack.history?.schemes ?? []).find(entry => entry?.i === row.actor.id);
    const verb = scheme?.steps.find(step => step.status === "active")?.verb ?? row.action;
    return (SCHEME_VERB_LABELS as Record<string, string>)[verb] ?? capitalize(verb);
  }
  return ACTION_LABELS[row.action] ?? capitalize(row.action);
}

function renderRow(row: PlannedRow): string {
  const options = Living.actionOptions(row.actor);
  const pendingKind = pendingKinds.get(row.id);
  const kind = pendingKind ?? row.action;
  const targets = options.length > 0 ? Living.actionTargets(row.actor, kind) : [];
  const current = currentTargetOption(row);
  const paused = Boolean(row.paused);
  const lastSeason = row.tick < Living.getState().tick;

  return /* html */ `
    <div class="states${paused || lastSeason ? " planHeld" : ""}" data-id="${escapeHtml(row.id)}">
      <div data-col="locate" class="pointer ${row.cell === undefined ? "" : "icon-dot-circled"}" data-action="locate" data-tip="${t("Locate on map")}"></div>
      <span data-col="actor" class="pointer" data-action="locate" style="text-decoration: underline;">${escapeHtml(actorName(row))}</span>
      <span data-col="type">${escapeHtml(actorType(row))}</span>
      <span data-col="action">${renderActionCell(row, options)}</span>
      <span data-col="target" data-tip="${escapeHtml(row.label)}">${renderTargetCell(row, targets, current)}</span>
      <span data-col="progress" style="text-align: right;">${progressLabel(row)}</span>
      <span data-col="priority" style="text-align: right;" data-tip="${escapeHtml(row.reason)}">${Math.round(row.score)}</span>
      <span data-col="origin" data-tip="${originTip(row)}">${originLabel(row)}</span>
      <span data-col="status" style="text-align: center;" data-tip="${escapeHtml(statusTip(row))}">${statusGlyph(row)}</span>
      <div data-col="edit">${renderRowButtons(row)}</div>
    </div>`;
}

function renderActionCell(row: PlannedRow, options: { kind: string; label: string }[]): string {
  if (options.length === 0) return escapeHtml(shortAction(row));
  const kind = pendingKinds.get(row.id) ?? row.action;
  return `<select data-edit="kind" aria-label="${t("Action")}">
    ${options
      .map(
        option =>
          `<option value="${option.kind}" ${option.kind === kind ? "selected" : ""}>${escapeHtml(option.label)}</option>`
      )
      .join("")}
  </select>`;
}

function renderTargetCell(row: PlannedRow, targets: PlanTargetOption[], current: PlanTargetOption | undefined): string {
  if (targets.length === 0) return escapeHtml(row.targetLabel ?? current?.label ?? "—");
  const waiting = pendingKinds.has(row.id) && pendingKinds.get(row.id) !== row.action;
  const placeholder = waiting ? t("Pick a target") : (current?.label ?? t("Whole realm"));
  return `<select data-edit="target" aria-label="${t("Target")}">
    <option value="" ${current === undefined ? "selected" : ""}>${escapeHtml(placeholder)}</option>
    ${targets
      .map(
        entry =>
          `<option value="${escapeHtml(optionKey(entry))}" ${sameTarget(entry, current) ? "selected" : ""}>${escapeHtml(entry.label)}</option>`
      )
      .join("")}
  </select>`;
}

function renderRowButtons(row: PlannedRow): string {
  const buttons: string[] = [];
  if (row.paused) {
    buttons.push(`<span class="pointer icon-ccw" data-action="resume" data-tip="${t("Resume this season")}"></span>`);
  } else {
    buttons.push(
      `<span class="pointer icon-trash-empty" data-action="pause" data-tip="${t("Hold this season; the order stands")}"></span>`
    );
  }
  if (row.origin === "standby") {
    buttons.push(`<span class="pointer" data-action="promote" data-tip="${t("Act this season")}">＋</span>`);
  }
  if (row.origin === "user") {
    buttons.push(
      `<span class="pointer icon-cw" data-action="revert" data-tip="${t("Revert to the director's choice")}"></span>`
    );
  }
  if (row.actor.kind === "villain") {
    const scheme = (pack.history?.schemes ?? []).find(entry => entry?.i === row.actor.id);
    if (scheme?.status === "active") {
      buttons.push(
        `<span class="pointer" data-action="scheme" data-op="force" data-tip="${t("Force the active step")}">⚡</span>`
      );
      if (!scheme.exposed) {
        buttons.push(
          `<span class="pointer" data-action="scheme" data-op="expose" data-tip="${t("Expose the scheme")}">👁</span>`
        );
      }
      buttons.push(
        `<span class="pointer" data-action="scheme" data-op="abort" data-tip="${t("Abort the scheme")}">✖</span>`
      );
      buttons.push(
        `<span class="pointer" data-action="scheme" data-op="reroll" data-tip="${t("Re-roll the design")}">⟳</span>`
      );
    }
  }
  return buttons.join("");
}

// ---------------------------------------------------------------- row data

function actorName(row: PlannedRow): string {
  const { kind, id } = row.actor;
  if (kind === "state") return pack.states[id]?.name ?? `State ${id}`;
  if (kind === "faction") return pack.factions?.find(entry => entry.i === id)?.name ?? `Faction ${id}`;
  if (kind === "villain") {
    const scheme = (pack.history?.schemes ?? []).find(entry => entry?.i === id);
    return pack.history?.figures?.find(figure => figure.i === scheme?.villainFigure)?.name ?? t("A hidden hand");
  }
  if (kind === "province") {
    const province = (pack.provinces ?? [])[id];
    return id && province?.name ? province.name : t("The provinces");
  }
  if (kind === "world") return id ? (pack.states[id]?.name ?? `State ${id}`) : t("The world");
  const stateOwner = kind === "state_army" ? pack.states[id] : undefined;
  const factionOwner = kind === "state_army" ? undefined : pack.factions?.find(entry => entry.i === id);
  const regiments = stateOwner ? (stateOwner.military ?? []) : factionOwner ? FactionArmies.get(factionOwner) : [];
  const ownerName = stateOwner?.name ?? factionOwner?.name;
  const regiment = regiments.find(entry => entry.i === (row.regiment ?? 0));
  return regiment?.name ?? `${ownerName ?? "—"} · #${row.regiment ?? 0}`;
}

function actorType(row: PlannedRow): string {
  const { kind, id } = row.actor;
  if (kind === "state") {
    const state = pack.states[id];
    return `State · ${state?.formName ?? state?.form ?? "State"}`;
  }
  if (kind === "faction") {
    const faction = pack.factions?.find(entry => entry.i === id);
    return `Faction · ${capitalize(faction?.category ?? "")}`;
  }
  if (kind === "villain") {
    const scheme = (pack.history?.schemes ?? []).find(entry => entry?.i === id);
    return `Villain · ${SCHEME_GOAL_BY_ID[scheme?.goal ?? "puppeteer"]?.label ?? scheme?.goal ?? t("Villain")}`;
  }
  if (kind === "province") return t("Province");
  if (kind === "world") return t("World");
  if (kind === "state_army" || kind === "faction_army") return t("Army");
  return t("Villain");
}

function actorGroup(row: PlannedRow): string {
  const { kind } = row.actor;
  if (kind === "state_army" || kind === "faction_army") return "army";
  return kind;
}

function findRow(rowId: string): PlannedRow | undefined {
  const living = Living.getState();
  return (
    (living.plan ?? []).find(entry => entry.id === rowId) ?? (living.lastPlan ?? []).find(entry => entry.id === rowId)
  );
}

function agendaOf(row: PlannedRow): { progress: number; required: number } | undefined {
  const living = Living.getState();
  const { kind, id } = row.actor;
  if (kind === "state") return living.states[id]?.agenda ?? undefined;
  if (kind === "faction") return pack.factions?.find(entry => entry.i === id)?.agenda ?? undefined;
  return undefined;
}

function progressLabel(row: PlannedRow): string {
  const agenda = agendaOf(row);
  if (agenda) return `${agenda.progress}/${agenda.required}`;
  if (row.actor.kind === "villain") {
    const scheme = (pack.history?.schemes ?? []).find(entry => entry?.i === row.actor.id);
    const step = scheme?.steps.find(candidate => candidate.status === "active");
    if (step?.progress !== undefined) return `${step.progress}`;
    return step ? `${step.attempts ?? 0}` : "-";
  }
  return "-";
}

function progressShare(row: PlannedRow): number {
  const agenda = agendaOf(row);
  if (agenda) return agenda.progress / Math.max(1, agenda.required);
  if (row.actor.kind === "villain") {
    const scheme = (pack.history?.schemes ?? []).find(entry => entry?.i === row.actor.id);
    const step = scheme?.steps.find(candidate => candidate.status === "active");
    if (step?.progress !== undefined) return 1 - step.progress / Math.max(1, step.duration ?? 2);
  }
  return -1;
}

function currentTargetOption(row: PlannedRow): PlanTargetOption | undefined {
  const living = Living.getState();
  const { kind, id } = row.actor;
  const fromRefs = (refs: {
    targetBurgId?: number;
    targetProvinceId?: number;
    targetFactionId?: number;
    targetCell?: number;
  }): PlanTargetOption | undefined => {
    if (refs.targetBurgId !== undefined) {
      const burg = pack.burgs[refs.targetBurgId];
      return { label: burg?.name ?? `Burg ${refs.targetBurgId}`, burgId: refs.targetBurgId, cell: burg?.cell };
    }
    if (refs.targetProvinceId !== undefined) {
      const province = (pack.provinces ?? [])[refs.targetProvinceId];
      return {
        label: province?.name ?? `Province ${refs.targetProvinceId}`,
        provinceId: refs.targetProvinceId,
        cell: province?.center
      };
    }
    if (refs.targetFactionId !== undefined) {
      const faction = pack.factions?.find(entry => entry.i === refs.targetFactionId);
      return { label: faction?.name ?? `Faction ${refs.targetFactionId}`, factionId: refs.targetFactionId };
    }
    if (refs.targetCell !== undefined) return { label: placeLabel(refs.targetCell), cell: refs.targetCell };
    return undefined;
  };

  if (kind === "state") return fromRefs(living.states[id]?.agenda ?? {});
  if (kind === "faction") return fromRefs(pack.factions?.find(entry => entry.i === id)?.agenda ?? {});
  if (kind === "state_army" || kind === "faction_army") {
    if (row.targetCell !== undefined) {
      return { label: row.targetLabel ?? placeLabel(row.targetCell), cell: row.targetCell };
    }
  }
  return undefined;
}

function placeLabel(cell: number | undefined): string {
  if (cell === undefined) return t("the field");
  const burgId = Number(pack.cells.burg?.[cell] ?? 0);
  const burg = burgId ? pack.burgs[burgId] : undefined;
  if (burg?.i && !burg.removed) return burg.name ?? "a town";
  const provinceId = pack.cells.province?.[cell] ?? 0;
  return (pack.provinces ?? [])[provinceId]?.name ?? t("the field");
}

function optionKey(entry: PlanTargetOption): string {
  if (entry.burgId !== undefined) return `b${entry.burgId}`;
  if (entry.provinceId !== undefined) return `p${entry.provinceId}`;
  if (entry.factionId !== undefined) return `f${entry.factionId}`;
  if (entry.nodeKey) return `n${entry.nodeKey}`;
  if (entry.cell !== undefined) return `c${entry.cell}`;
  return entry.label;
}

function sameTarget(entry: PlanTargetOption, current: PlanTargetOption | undefined): boolean {
  return current !== undefined && optionKey(entry) === optionKey(current);
}

function patchFields(entry?: PlanTargetOption): Partial<PlanEditPatch> {
  if (!entry) return {};
  return {
    ...(entry.burgId !== undefined ? { targetBurgId: entry.burgId } : {}),
    ...(entry.provinceId !== undefined ? { targetProvinceId: entry.provinceId } : {}),
    ...(entry.factionId !== undefined ? { targetFactionId: entry.factionId } : {}),
    ...(entry.nodeKey ? { nodeKey: entry.nodeKey } : {}),
    ...(entry.cell !== undefined ? { targetCell: entry.cell } : {})
  };
}

function statusGlyph(row: PlannedRow): string {
  return row.status ? (STATUS_GLYPHS[row.status] ?? "—") : "—";
}

function statusTip(row: PlannedRow): string {
  if (row.paused) return t("Paused: the actor sits this season out and its order stands");
  if (row.status === "done") return t("Executed this season");
  if (row.status === "failed") return t("Failed this season");
  if (row.status === "skipped") return t("Sat this season out");
  if (row.tick < Living.getState().tick) return t("Last season");
  return t("Planned for the coming season");
}

function originLabel(row: PlannedRow): string {
  if (row.origin === "user") return t("Player");
  if (row.origin === "standby") return t("Standby");
  return t("Director");
}

function originTip(row: PlannedRow): string {
  if (row.origin === "user") return t("A player order");
  if (row.origin === "standby") return t("On the bench: promote it to act this season");
  return t("The director's pick");
}

// ---------------------------------------------------------------- events

function handleTableClick(event: MouseEvent): void {
  const target = (event.target as HTMLElement)?.closest<HTMLElement>("[data-action]");
  if (!target) return;
  const rowId = target.closest<HTMLElement>("[data-id]")?.dataset.id;
  const row = rowId ? findRow(rowId) : undefined;
  if (!row) return;

  switch (target.dataset.action) {
    case "locate":
      locateRow(row);
      break;
    case "pause": {
      Living.removeAction(row.id);
      refresh();
      break;
    }
    case "resume": {
      Living.resumeAction(row.id);
      refresh();
      break;
    }
    case "promote": {
      const result = Living.promoteStandby(row.id);
      if (!result.ok) notify(result.reason ?? "", "warn", 4000);
      refresh();
      break;
    }
    case "revert": {
      const result = Living.resetRow(row.id);
      if (!result.ok) notify(result.reason ?? "", "warn", 4000);
      refresh();
      break;
    }
    case "scheme": {
      const schemeId = row.actor.kind === "villain" ? row.actor.id : 0;
      if (!schemeId) break;
      let ok = false;
      switch (target.dataset.op) {
        case "force":
          ok = Living.forceSchemeStep(schemeId);
          break;
        case "expose":
          ok = Living.exposeScheme(schemeId);
          break;
        case "abort":
          ok = Living.abortScheme(schemeId);
          break;
        case "reroll":
          ok = Living.rerollScheme(schemeId);
          break;
      }
      if (!ok) notify(t("The scheme cannot be touched this way."), "warn", 4000);
      refreshWorld();
      break;
    }
  }
}

function handleTableChange(event: Event): void {
  const select = (event.target as HTMLElement)?.closest<HTMLSelectElement>("[data-edit]");
  if (!select) return;
  const rowId = select.closest<HTMLElement>("[data-id]")?.dataset.id;
  const row = rowId ? findRow(rowId) : undefined;
  if (!row || row.paused) return;

  if (select.dataset.edit === "kind") {
    const kind = select.value;
    if (kind === row.action) {
      pendingKinds.delete(row.id); // re-picked the applied action: nothing to change
    } else if (Living.actionTargets(row.actor, kind).length === 0) {
      const result = Living.editAction(row.id, { kind });
      if (!result.ok) notify(result.reason ?? "", "warn", 4000);
      pendingKinds.delete(row.id);
    } else {
      pendingKinds.set(row.id, kind); // wait for the target pick
    }
    refresh();
    return;
  }

  if (select.dataset.edit === "target") {
    const kind = pendingKinds.get(row.id) ?? row.action;
    const entry = Living.actionTargets(row.actor, kind).find(candidate => optionKey(candidate) === select.value);
    if (!entry) return;
    const result = Living.editAction(row.id, { kind, ...patchFields(entry) });
    if (!result.ok) notify(result.reason ?? "", "warn", 4000);
    pendingKinds.delete(row.id);
    refresh();
  }
}

function locateRow(row: PlannedRow): void {
  const cell = row.cell ?? row.targetCell;
  if (cell === undefined) return;
  const point = getCellPoint(cell) ?? pack.cells?.p?.[cell];
  if (point) zoomTo(point[0], point[1], 8, 1000);
}

// ---------------------------------------------------------------- add form

function parseActor(value: string): PlanActor {
  const [kind, rawId] = value.split(":");
  return { kind: (kind ?? "state") as PlanActor["kind"], id: Number(rawId ?? 0) };
}

function updateAddActorOptions(): void {
  const options: string[] = [];
  for (const state of pack.states) {
    if (!state?.i || state.removed) continue;
    options.push(`<option value="state:${state.i}">${escapeHtml(state.name ?? `State ${state.i}`)}</option>`);
  }
  for (const faction of Factions.active()) {
    options.push(`<option value="faction:${faction.i}">${escapeHtml(faction.name)}</option>`);
  }
  ensureEl<HTMLSelectElement>("livingPlanAddActor").innerHTML = options.join("");
  updateAddKindOptions();
}

function updateAddKindOptions(): void {
  const actor = parseActor(ensureEl<HTMLSelectElement>("livingPlanAddActor").value);
  const options = Living.actionOptions(actor);
  ensureEl<HTMLSelectElement>("livingPlanAddKind").innerHTML = options
    .map(option => `<option value="${option.kind}">${escapeHtml(option.label)}</option>`)
    .join("");
  updateAddTargetOptions();
}

function updateAddTargetOptions(): void {
  const actor = parseActor(ensureEl<HTMLSelectElement>("livingPlanAddActor").value);
  const kind = ensureEl<HTMLSelectElement>("livingPlanAddKind").value;
  const targets = Living.actionTargets(actor, kind);
  const select = ensureEl<HTMLSelectElement>("livingPlanAddTarget");
  select.disabled = targets.length === 0;
  select.innerHTML = targets
    .map(entry => `<option value="${escapeHtml(optionKey(entry))}">${escapeHtml(entry.label)}</option>`)
    .join("");
}

function addOrder(): void {
  const actor = parseActor(ensureEl<HTMLSelectElement>("livingPlanAddActor").value);
  const kind = ensureEl<HTMLSelectElement>("livingPlanAddKind").value;
  const key = ensureEl<HTMLSelectElement>("livingPlanAddTarget").value;
  const entry = Living.actionTargets(actor, kind).find(candidate => optionKey(candidate) === key);
  const result = Living.addAction(actor, { kind, ...patchFields(entry) });
  if (!result.ok) {
    notify(result.reason ?? "", "warn", 4000);
    return;
  }
  refresh();
}

// ---------------------------------------------------------------- clock

function step(seasons: number): void {
  Living.tick(seasons);
  afterTick();
}

function play(speed: number): void {
  playing = speed;
  renderControls();
  stopTimer();
  timer = window.setInterval(() => {
    Living.tick(1);
    afterTick();
  }, 1000 / speed);
}

function pauseClock(): void {
  playing = 0;
  stopTimer();
  renderControls();
}

function stopTimer(): void {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

function afterTick(): void {
  Living.syncWorld();
  redrawMap();
  refresh();
  drawLivingOverlay();
  clearLivingToasts();
}

function redrawMap(): void {
  Layers.draw("states", "borders", "provinces", "labels", "burgIcons", "military", "markers");
  drawLivingOverlay();
}

function renderControls(): void {
  const pause = findEl("livingPlanPause");
  const play1 = findEl("livingPlanPlay");
  const play4 = findEl("livingPlanPlay4");
  pause?.classList.toggle("pressed", playing === 0);
  play1?.classList.toggle("pressed", playing === 1);
  play4?.classList.toggle("pressed", playing === 4);
}

function replan(): void {
  Living.ensurePlan();
  refresh();
}

function setBeatBudget(value: number): void {
  if (!Number.isFinite(value) || value < 1) return;
  Living.getState().beatBudget = Math.min(8, Math.round(value));
  Living.ensurePlan();
  refresh();
}

/** Open the editor and zoom to an entity (used by the map and the native editors). */
function inspect(kind: "state" | "burg" | "province" | "cell" | "figure" | "marker", id: number): void {
  open();
  let cell: number | undefined;
  if (kind === "state") {
    const state = pack.states[id];
    cell = state?.capital ? pack.burgs[state.capital]?.cell : state?.center;
  } else if (kind === "burg") cell = pack.burgs[id]?.cell;
  else if (kind === "province") cell = (pack.provinces ?? [])[id]?.center;
  else if (kind === "marker") cell = (pack.markers ?? []).find(marker => marker?.i === id)?.cell;
  else if (kind === "cell") cell = id;
  if (cell === undefined) return;
  const point = getCellPoint(cell) ?? pack.cells.p?.[cell];
  if (point) zoomTo(point[0], point[1], 8, 1000);
}

export const LivingPlanEditor = { open, close, refresh, inspect };
