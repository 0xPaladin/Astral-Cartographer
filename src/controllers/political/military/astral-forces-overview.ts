import { Controllers } from "@/controllers";
import {
  type Formation,
  formationComponentIds,
  formationTroops,
  isHeroTeam,
  type Theater
} from "@/model/political/astral-forces";
import { Military } from "@/model/political/military-generator";
import type { State } from "@/model/political/states-generator";
import { Layers } from "@/renderers/layers";
import { Csv } from "@/services/io/csv";
import { Dialog } from "@/ui/dialog/dialog";
import { bindColumnSorting, sortDataByColumns } from "@/ui/dialog/sorting";
import {
  type EditorColumn,
  initColumnVisibility,
  initEditorTable,
  renderEditorHeader,
  renderEditorPagination,
  type TableView
} from "@/ui/dialog/table";
import { tip } from "@/ui/tooltips";
import { t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";
import { si } from "@/utils/number-utils";
import { escapeHtml } from "@/utils/string-utils";
import { type FormationLocationRole, setFormationLocation, systemSelectHtml } from "./formation-location";

const dialogId = "astralForcesOverview" as const;
const position = { my: "right top", at: "right-10 top+10", of: "svg" };
let selectedState: number | null = null;
let searchQuery = "";

interface ForceRow {
  state: State;
  theater?: Theater;
  formation: Formation;
  troops: number;
  ships: number;
  power: number;
  components: number;
  readiness: number;
  posture: string;
  supply: number;
  teams: string;
}

const columns: EditorColumn<ForceRow>[] = [
  {
    key: "state",
    label: t("State"),
    width: "9em",
    permanent: true,
    sortBy: row => row.state.name || "",
    sortType: "alpha"
  },
  {
    key: "theater",
    label: t("Theater"),
    width: "8em",
    sortBy: row => row.theater?.name || "",
    sortType: "alpha"
  },
  {
    key: "formation",
    label: t("Formation"),
    width: "11em",
    permanent: true,
    sortBy: row => row.formation.name || "",
    sortType: "alpha"
  },
  {
    key: "echelon",
    label: t("Echelon"),
    width: "6em",
    sortBy: row => row.formation.echelon,
    sortType: "alpha"
  },
  {
    key: "role",
    label: t("Role"),
    width: "7em",
    sortBy: row => row.formation.role,
    sortType: "alpha"
  },
  {
    key: "posture",
    label: t("Posture"),
    width: "6.5em",
    sortBy: row => row.posture,
    sortType: "alpha"
  },
  { key: "supply", label: t("Supply"), width: "5em", sortBy: row => row.supply },
  { key: "readiness", label: t("Readiness"), width: "5.5em", sortBy: row => row.readiness },
  {
    key: "home",
    label: t("Homeport"),
    width: "9em",
    sortBy: row => systemName(row.formation.homeSystem),
    sortType: "alpha"
  },
  {
    key: "station",
    label: t("Station"),
    width: "9em",
    sortBy: row => systemName(row.formation.stationSystem),
    sortType: "alpha"
  },
  { key: "ships", label: t("Ships"), width: "5em", sortBy: row => row.ships },
  { key: "troops", label: t("Troops"), width: "5.5em", sortBy: row => row.troops },
  { key: "power", label: t("Power"), width: "5.5em", sortBy: row => row.power },
  { key: "components", label: t("Components"), width: "6em", sortBy: row => row.components },
  { key: "teams", label: t("Teams"), width: "10em", sortBy: row => row.teams, sortType: "alpha" }
];

const forcesTable = initEditorTable<ForceRow>({
  dialogId,
  getData: () => sortDataByColumns(dialogId, getFilteredRows(), columns),
  onUpdate: renderRows
});

function open(stateId?: number): void {
  if (options.app.mode) return;
  selectedState = stateId ?? null;
  searchQuery = "";
  Layers.show("military");
  renderDialog();
  forcesTable.reset();
  Dialog.open(dialogId, {
    title: t("Armed Forces"),
    width: 1000,
    resizable: false,
    position,
    onClose: () => Dialog.destroy(dialogId)
  });
}

function getRows(): ForceRow[] {
  const states = selectedState ? [pack.states[selectedState]] : pack.states;
  return (states ?? [])
    .filter((state): state is State => Boolean(state?.i && !state.removed))
    .flatMap(state => {
      const formations = state.formations ?? [];
      const military = state.military ?? [];
      const theaters = state.theaters ?? [];
      return formations
        .filter(formation => formation.parent === undefined)
        .map(formation => {
          const components = formationComponentIds(formation, formations);
          const power = components.reduce((total, id) => {
            const regiment = military.find(candidate => candidate.i === id);
            return total + (regiment ? Military.getRegimentPower(regiment) : 0);
          }, 0);
          return {
            state,
            theater: theaters.find(candidate => candidate.i === formation.theater),
            formation,
            troops: formation.echelon === "fleet" ? 0 : formationTroops(formation, formations, military),
            ships: formation.echelon === "fleet" ? Military.getFleetShips(state.i, components) : 0,
            power,
            components: components.length,
            readiness: formation.readiness ?? 1,
            posture: formation.posture ?? "—",
            supply: formation.supply ?? 1,
            teams: formations
              .filter(candidate => candidate.parent === formation.i && isHeroTeam(candidate))
              .map(team => `${team.name} (${team.characterIds?.length ?? 0})`)
              .join(", ")
          };
        });
    })
    .sort(
      (a, b) =>
        a.state.i - b.state.i ||
        (a.theater?.i ?? 0) - (b.theater?.i ?? 0) ||
        a.formation.echelon.localeCompare(b.formation.echelon) ||
        a.formation.i - b.formation.i
    );
}

function getFilteredRows(): ForceRow[] {
  const rows = getRows();
  const q = searchQuery.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter(row => {
    const fields = [
      row.state.name,
      row.theater?.name,
      row.formation.name,
      row.formation.echelon,
      row.formation.role,
      row.posture,
      systemName(row.formation.homeSystem),
      systemName(row.formation.stationSystem)
    ];
    return fields.some(value => value?.toLowerCase().includes(q));
  });
}

function renderStateOptions(): string {
  const states = (pack.states ?? [])
    .filter((state): state is State => Boolean(state?.i && !state.removed))
    .sort((a, b) => (a.name || "").localeCompare(b.name || "") || a.i - b.i);
  return [
    `<option value="">${t("All")}</option>`,
    ...states.map(
      state =>
        `<option value="${state.i}"${selectedState === state.i ? " selected" : ""}>${escapeHtml(state.name)}</option>`
    )
  ].join("");
}

function renderDialog(): void {
  Dialog.destroy(dialogId);

  const html = /* html */ `<div id="${dialogId}" class="dialog stable editorDialog tableEditorDialog">
    <div id="astralForcesBody" class="table" data-type="absolute">
      ${renderEditorHeader({ dialogId, columns })}
    </div>
    <div id="astralForcesFilters" class="editorFilters" data-tip="${t("Apply a filter")}">
      <label for="astralForcesSearch">${t("Search")}: <input id="astralForcesSearch" type="search" autocomplete="off" /></label>
      <label for="astralForcesStateFilter">${t("State")}: <select id="astralForcesStateFilter">${renderStateOptions()}</select></label>
    </div>
    <div id="astralForcesFooter" class="totalLine">
      <div style="margin-left: 4px">${t("Formations")}:&nbsp;<span id="astralForcesCount">0</span></div>
      <div style="margin-left: 12px" data-col="ships">${t("Ships")}:&nbsp;<span id="astralForcesShips">0</span></div>
      <div style="margin-left: 12px" data-col="troops">${t("Troops")}:&nbsp;<span id="astralForcesTroops">0</span></div>
      <div style="margin-left: 12px" data-col="power">${t("Power")}:&nbsp;<span id="astralForcesPower">0</span></div>
    </div>
    <div id="astralForcesBottom" class="editorToolbar">
      <button id="astralForcesRefresh" data-tip="${t("Refresh")}" class="icon-cw"></button>
      <button id="astralForcesExport" data-tip="${t("Save data as a CSV file")}" class="icon-download"></button>
      <button id="astralForcesClose" data-tip="${t("Close")}" class="icon-close"></button>
    </div>
  </div>`;

  ensureEl("dialogs").insertAdjacentHTML("beforeend", html);
  bindColumnSorting(dialogId, forcesTable.reset);
  initColumnVisibility({
    dialogId,
    columns,
    onUpdate: () => Dialog.update(dialogId, { position })
  });
  bindDialog();
}

function renderRows(view: TableView<ForceRow>): void {
  const body = ensureEl("astralForcesBody");
  body.querySelectorAll(":scope > .states, :scope > .astralForcesEmpty").forEach(el => {
    el.remove();
  });

  const rowsHtml = view.rows.length
    ? view.rows.map(renderRow).join("")
    : `<div class="astralForcesEmpty" style="padding:8px; opacity:0.7">${t("No Astral formations. Enter Astral view to raise them.")}</div>`;
  body.insertAdjacentHTML("beforeend", rowsHtml);

  const totalShips = view.all.reduce((total, row) => total + row.ships, 0);
  const totalTroops = view.all.reduce((total, row) => total + row.troops, 0);
  const totalPower = view.all.reduce((total, row) => total + row.power, 0);

  ensureEl("astralForcesCount").textContent = String(view.total);
  ensureEl("astralForcesShips").textContent = si(Math.round(totalShips));
  ensureEl("astralForcesTroops").textContent = si(Math.round(totalTroops));
  ensureEl("astralForcesPower").textContent = si(Math.round(totalPower));
  renderEditorPagination(ensureEl("astralForcesFooter"), view, page => forcesTable.goto(page));
}

function renderRow(row: ForceRow): string {
  return /* html */ `<div class="states" data-state="${row.state.i}" data-formation="${row.formation.i}" style="cursor:pointer">
    <div data-col="state">${escapeHtml(row.state.name)}</div>
    <div data-col="theater">${escapeHtml(row.theater?.name ?? "—")}</div>
    <div data-col="formation">${escapeHtml(row.formation.name)}</div>
    <div data-col="echelon">${escapeHtml(row.formation.echelon)}</div>
    <div data-col="role">${escapeHtml(row.formation.role)}</div>
    <div data-col="posture">${escapeHtml(row.posture)}</div>
    <div data-col="supply">${Math.round(row.supply * 100)}%</div>
    <div data-col="readiness">${Math.round(row.readiness * 100)}%</div>
    <div data-col="home">${systemSelectHtml(row.state.i, row.formation.i, "home", row.formation.homeSystem)}</div>
    <div data-col="station">${systemSelectHtml(row.state.i, row.formation.i, "station", row.formation.stationSystem)}</div>
    <div data-col="ships">${row.ships ? si(Math.round(row.ships)) : "—"}</div>
    <div data-col="troops">${row.troops ? si(Math.round(row.troops)) : "—"}</div>
    <div data-col="power">${si(Math.round(row.power))}</div>
    <div data-col="components">${row.components}</div>
    <div data-col="teams">${escapeHtml(row.teams || "—")}</div>
  </div>`;
}

function bindDialog(): void {
  findEl("astralForcesClose")?.addEventListener("click", () => Dialog.close(dialogId));
  findEl("astralForcesRefresh")?.addEventListener("click", () => forcesTable.refresh());
  findEl("astralForcesExport")?.addEventListener("click", exportCsv);
  findEl<HTMLInputElement>("astralForcesSearch")?.addEventListener("input", event => {
    searchQuery = (event.target as HTMLInputElement).value;
    forcesTable.reset();
  });
  findEl<HTMLSelectElement>("astralForcesStateFilter")?.addEventListener("change", event => {
    const val = (event.target as HTMLSelectElement).value;
    selectedState = val ? Number(val) : null;
    forcesTable.reset();
  });
  const body = findEl("astralForcesBody");
  body?.addEventListener("click", event => {
    if ((event.target as HTMLElement).closest("select")) return;
    const row = (event.target as HTMLElement).closest<HTMLElement>(".states[data-formation]");
    if (!row) return;
    Controllers.FormationEditor.open(Number(row.dataset.state), Number(row.dataset.formation));
  });
  body?.addEventListener("change", event => {
    const select = (event.target as HTMLElement).closest<HTMLSelectElement>("select.formationLocation");
    if (!select) return;
    try {
      setFormationLocation(
        Number(select.dataset.state),
        Number(select.dataset.formation),
        select.dataset.location as FormationLocationRole,
        Number(select.value)
      );
      forcesTable.refresh();
    } catch (error) {
      tip(error instanceof Error ? error.message : t("Could not move the formation"), false, "warn");
    }
  });
}

function exportCsv(): void {
  const rows = sortDataByColumns(dialogId, getFilteredRows(), columns);
  Csv.download(
    "Armed Forces",
    [
      "State",
      "Theater",
      "Formation",
      "Echelon",
      "Role",
      "Posture",
      "Supply",
      "Readiness",
      "Homeport",
      "Station",
      "Ships",
      "Troops",
      "Power",
      "Components",
      "Teams"
    ],
    rows.map(row => [
      row.state.name,
      row.theater?.name ?? "",
      row.formation.name,
      row.formation.echelon,
      row.formation.role,
      row.posture,
      `${Math.round(row.supply * 100)}%`,
      `${Math.round(row.readiness * 100)}%`,
      systemName(row.formation.homeSystem),
      systemName(row.formation.stationSystem),
      row.ships ? String(Math.round(row.ships)) : "",
      row.troops ? String(Math.round(row.troops)) : "",
      String(Math.round(row.power)),
      String(row.components),
      row.teams
    ])
  );
}

function systemName(systemId: number): string {
  return pack.burgs?.[systemId]?.name ?? `#${systemId}`;
}

export const AstralForcesOverview = { open, exportCsv };
