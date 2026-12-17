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
import { tip } from "@/ui/tooltips";
import { t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";
import { si } from "@/utils/number-utils";
import { escapeHtml } from "@/utils/string-utils";
import { type FormationLocationRole, setFormationLocation, systemSelectHtml } from "./formation-location";

const dialogId = "astralForcesOverview";
let selectedState: number | null = null;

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

function open(stateId?: number): void {
  if (options.app.mode) return;
  selectedState = stateId ?? null;
  Layers.show("military");
  Dialog.destroy(dialogId);
  renderDialog();
  Dialog.open(dialogId, {
    title: t("Armed Forces"),
    width: "fit-content",
    position: { my: "right top", at: "right-10 top+10", of: "svg" }
  });
  bindDialog();
}

function getRows(): ForceRow[] {
  const states = selectedState ? [pack.states[selectedState]] : pack.states;
  return states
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

function renderDialog(): void {
  const rows = getRows();
  const totalTroops = rows.reduce((total, row) => total + row.troops, 0);
  const totalShips = rows.reduce((total, row) => total + row.ships, 0);
  const totalPower = rows.reduce((total, row) => total + row.power, 0);

  const html = /* html */ `<div id="${dialogId}" class="dialog stable editorDialog">
    <div id="astralForcesBody" class="table">
      <table>
        <thead>
          <tr>
            <th>${t("State")}</th>
            <th>${t("Theater")}</th>
            <th>${t("Formation")}</th>
            <th>${t("Echelon")}</th>
            <th>${t("Role")}</th>
            <th>${t("Posture")}</th>
            <th>${t("Supply")}</th>
            <th>${t("Readiness")}</th>
            <th>${t("Homeport")}</th>
            <th>${t("Station")}</th>
            <th>${t("Ships")}</th>
            <th>${t("Troops")}</th>
            <th>${t("Power")}</th>
            <th>${t("Components")}</th>
            <th>${t("Teams")}</th>
          </tr>
        </thead>
        <tbody>
          ${
            rows.length
              ? rows.map(renderRow).join("")
              : `<tr><td colspan="15" style="padding:8px; opacity:0.7">${t("No Astral formations. Enter Astral view to raise them.")}</td></tr>`
          }
        </tbody>
      </table>
    </div>
    <div id="astralForcesFooter" class="totalLine" style="display:flex; gap:14px; padding:2px 4px">
      <span>${t("Formations")}: ${rows.length}</span>
      <span>${t("Ships")}: ${si(Math.round(totalShips))}</span>
      <span>${t("Troops")}: ${si(Math.round(totalTroops))}</span>
      <span>${t("Power")}: ${si(Math.round(totalPower))}</span>
    </div>
    <div id="astralForcesBottom" class="editorToolbar">
      <button id="astralForcesRefresh" data-tip="${t("Refresh")}" class="icon-cw"></button>
      <button id="astralForcesExport" data-tip="${t("Save data as a CSV file")}" class="icon-download"></button>
      <button id="astralForcesClose" data-tip="${t("Close")}" class="icon-close"></button>
    </div>
  </div>`;

  ensureEl("dialogs").insertAdjacentHTML("beforeend", html);
}

function renderRow(row: ForceRow): string {
  return /* html */ `<tr data-state="${row.state.i}" data-formation="${row.formation.i}" style="cursor:pointer">
    <td>${escapeHtml(row.state.name)}</td>
    <td>${escapeHtml(row.theater?.name ?? "—")}</td>
    <td>${escapeHtml(row.formation.name)}</td>
    <td>${escapeHtml(row.formation.echelon)}</td>
    <td>${escapeHtml(row.formation.role)}</td>
    <td>${escapeHtml(row.posture)}</td>
    <td>${Math.round(row.supply * 100)}%</td>
    <td>${Math.round(row.readiness * 100)}%</td>
    <td>${systemSelectHtml(row.state.i, row.formation.i, "home", row.formation.homeSystem)}</td>
    <td>${systemSelectHtml(row.state.i, row.formation.i, "station", row.formation.stationSystem)}</td>
    <td>${row.ships ? si(Math.round(row.ships)) : "—"}</td>
    <td>${row.troops ? si(Math.round(row.troops)) : "—"}</td>
    <td>${si(Math.round(row.power))}</td>
    <td>${row.components}</td>
    <td>${escapeHtml(row.teams || "—")}</td>
  </tr>`;
}

function bindDialog(): void {
  findEl("astralForcesClose")?.addEventListener("click", () => Dialog.close(dialogId));
  findEl("astralForcesRefresh")?.addEventListener("click", () => open(selectedState ?? undefined));
  findEl("astralForcesExport")?.addEventListener("click", exportCsv);
  const body = findEl("astralForcesBody");
  body?.addEventListener("click", event => {
    if ((event.target as HTMLElement).closest("select")) return;
    const row = (event.target as HTMLElement).closest<HTMLElement>("tr[data-formation]");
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
      open(selectedState ?? undefined);
    } catch (error) {
      tip(error instanceof Error ? error.message : t("Could not move the formation"), false, "warn");
    }
  });
}

function exportCsv(): void {
  const rows = getRows();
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
