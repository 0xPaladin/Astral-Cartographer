import { Controllers } from "@/controllers";
import { Icons } from "@/model/icons";
import { type Formation, formationComponentIds, formationTroops } from "@/model/political/astral-forces";
import { Military } from "@/model/political/military-generator";
import type { State } from "@/model/political/states-generator";
import { Layers } from "@/renderers/layers";
import { Dialog } from "@/ui/dialog/dialog";
import { t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";
import { si } from "@/utils/number-utils";
import { escapeHtml } from "@/utils/string-utils";

const dialogId = "formationEditor";

function open(stateId: number, formationId: number): void {
  if (options.app.mode) return;
  const state = pack.states?.[stateId];
  if (!state?.i || state.removed) return;
  const formation = state.formations?.find(candidate => candidate.i === formationId);
  if (!formation) return;

  Layers.show("military");
  Dialog.destroy(dialogId);
  renderDialog(state, formation);
  Dialog.open(dialogId, {
    title: t("Formation"),
    width: "fit-content",
    position: { my: "left top", at: "left+10 top+10", of: "#map" }
  });
  bindDialog(stateId);
}

function renderDialog(state: State, formation: Formation): void {
  const formations = state.formations ?? [];
  const military = state.military ?? [];
  const theater = state.theaters?.find(candidate => candidate.i === formation.theater);
  const troops = formationTroops(formation, formations, military);
  const power = formationComponentIds(formation, formations).reduce((total, id) => {
    const regiment = military.find(candidate => candidate.i === id);
    return total + (regiment ? Military.getRegimentPower(regiment) : 0);
  }, 0);

  const html = /* html */ `<div id="${dialogId}" class="dialog editorDialog">
    <div id="formationBody" class="table">
      <div class="formationSummary">
        <div style="display:flex; align-items:center; gap:6px; padding:2px 4px">
          <span translate="no" style="font-size:1.3em">${Icons.html(formation.icon, undefined, 'width="16px" height="16px"')}</span>
          <strong>${escapeHtml(formation.name)}</strong>
        </div>
        <div class="formationMeta" style="padding:2px 4px; display:grid; grid-template-columns:max-content 1fr; gap:2px 10px">
          <span>${t("Echelon")}</span><span>${escapeHtml(formation.echelon)}</span>
          <span>${t("Role")}</span><span>${escapeHtml(formation.role)}</span>
          <span>${t("Posture")}</span><span>${escapeHtml(formation.posture ?? "—")}</span>
          <span>${t("Supply")}</span><span>${Math.round((formation.supply ?? 1) * 100)}%</span>
          <span>${t("Theater")}</span><span>${escapeHtml(theater?.name ?? "—")}</span>
          <span>${t("Homeport")}</span><span>${escapeHtml(systemName(formation.homeSystem))}</span>
          <span>${t("Station")}</span><span>${escapeHtml(systemName(formation.stationSystem))}</span>
          <span>${t("Readiness")}</span><span>${Math.round((formation.readiness ?? 1) * 100)}%</span>
          <span>${t("Troops")}</span><span>${si(Math.round(troops))}</span>
          <span>${t("Power")}</span><span>${si(Math.round(power))}</span>
        </div>
      </div>
      <div class="formationTree" style="padding:4px">
        ${renderFormation(formation, formations, military, 0)}
      </div>
    </div>
    <div id="formationBottom" class="editorToolbar">
      <button id="formationOpenTheater" data-tip="${t("Open the Armed Forces overview")}" class="icon-list-bullet"></button>
      <button id="formationClose" data-tip="${t("Close")}" class="icon-close"></button>
    </div>
  </div>`;

  ensureEl("dialogs").insertAdjacentHTML("beforeend", html);
}

function renderFormation(
  formation: Formation,
  formations: Formation[],
  military: State["military"],
  depth: number
): string {
  const children = formations.filter(candidate => candidate.parent === formation.i).sort((a, b) => a.i - b.i);
  const troops = formationTroops(formation, formations, military ?? []);
  const row = /* html */ `<div data-formation-id="${formation.i}" style="padding:2px 4px 2px ${4 + depth * 14}px; cursor:pointer">
    <span translate="no" style="margin-right:4px">${Icons.html(formation.icon, undefined, 'width="14px" height="14px"')}</span>
    <strong>${escapeHtml(formation.name)}</strong>
    <span style="opacity:0.7"> — ${escapeHtml(formation.role)}, ${si(Math.round(troops))}</span>
  </div>`;

  if (!children.length) {
    const components = (formation.regimentIds ?? [])
      .map(id => military?.find(regiment => regiment.i === id))
      .filter((regiment): regiment is NonNullable<typeof regiment> => Boolean(regiment))
      .map(
        regiment =>
          /* html */ `<div style="padding:1px 4px 1px ${18 + depth * 14}px; opacity:0.8">• ${escapeHtml(regiment.name)} — ${si(Math.round(regiment.a))}</div>`
      )
      .join("");
    return row + components;
  }
  return row + children.map(child => renderFormation(child, formations, military, depth + 1)).join("");
}

function bindDialog(stateId: number): void {
  findEl("formationClose")?.addEventListener("click", () => Dialog.close(dialogId));
  findEl("formationOpenTheater")?.addEventListener("click", () => Controllers.AstralForcesOverview.open(stateId));
  findEl("formationBody")?.addEventListener("click", event => {
    const row = (event.target as HTMLElement).closest<HTMLElement>("[data-formation-id]");
    const id = Number(row?.dataset.formationId);
    if (row && Number.isInteger(id)) open(stateId, id);
  });
}

function systemName(systemId: number): string {
  const burg = pack.burgs?.[systemId];
  return burg?.name ?? `#${systemId}`;
}

export const FormationEditor = { open };
