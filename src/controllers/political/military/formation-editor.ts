import { Controllers } from "@/controllers";
import { SPACE_POPULATION_SCALE } from "@/data/battle-options";
import { Pack } from "@/model/graph/pack-generator";
import { Icons } from "@/model/icons";
import {
  type Formation,
  formationComponentIds,
  formationTroops,
  topLevelFormations
} from "@/model/political/astral-forces";
import { fleetHulls } from "@/model/political/fleet-support";
import { Military } from "@/model/political/military-generator";
import { isFleetBranch } from "@/model/political/military-units";
import type { State } from "@/model/political/states-generator";
import { Layers } from "@/renderers/layers";
import { Dialog } from "@/ui/dialog/dialog";
import { tip } from "@/ui/tooltips";
import { t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";
import { rn, si } from "@/utils/number-utils";
import { escapeHtml } from "@/utils/string-utils";
import { type FormationLocationRole, setFormationLocation, systemSelectHtml } from "./formation-location";

const dialogId = "formationEditor";

type RegimentDraft = { mode: "add"; formationId: number } | { mode: "edit"; formationId: number; regimentId: number };

let currentView: { stateId: number; formationId: number } | null = null;
let draft: RegimentDraft | null = null;

function open(stateId: number, formationId: number): void {
  if (options.app.mode) return;
  const state = pack.states?.[stateId];
  if (!state?.i || state.removed) return;
  const formation = state.formations?.find(candidate => candidate.i === formationId);
  if (!formation) return;

  currentView = { stateId, formationId };
  draft = null;
  show(stateId, formationId);
}

function show(stateId: number, formationId: number): void {
  const state = pack.states?.[stateId];
  const formation = state?.formations?.find(candidate => candidate.i === formationId);
  if (!state?.i || state.removed || !formation) {
    Dialog.close(dialogId);
    return;
  }
  Layers.show("military");
  Dialog.destroy(dialogId);
  renderDialog(state, formation);
  Dialog.open(dialogId, {
    title: t("Formation"),
    width: "fit-content",
    position: { my: "left top", at: "left+10 top+10", of: "#map" }
  });
  bindDialog(stateId, formationId);
}

function refresh(): void {
  if (!currentView) return;
  const state = pack.states?.[currentView.stateId];
  if (!state?.formations?.some(formation => formation.i === currentView!.formationId)) {
    Dialog.close(dialogId);
    return;
  }
  show(currentView.stateId, currentView.formationId);
}

function renderDialog(state: State, formation: Formation): void {
  const formations = state.formations ?? [];
  const military = state.military ?? [];
  const theater = state.theaters?.find(candidate => candidate.i === formation.theater);
  const troops = formationTroops(formation, formations, military);
  const ships = shipsOf(formation, formations, military);
  const power = formationComponentIds(formation, formations).reduce((total, id) => {
    const regiment = military.find(candidate => candidate.i === id);
    return total + (regiment ? Military.getRegimentPower(regiment) : 0);
  }, 0);
  const topLevel = formation.parent === undefined;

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
          <span>${t("Homeport")}</span><span>${
            topLevel
              ? systemSelectHtml(state.i, formation.i, "home", formation.homeSystem)
              : escapeHtml(systemName(formation.homeSystem))
          }</span>
          <span>${t("Station")}</span><span>${
            topLevel
              ? systemSelectHtml(state.i, formation.i, "station", formation.stationSystem)
              : escapeHtml(systemName(formation.stationSystem))
          }</span>
          <span>${t("Readiness")}</span><span>${Math.round((formation.readiness ?? 1) * 100)}%</span>
          ${
            ships > 0
              ? `<span>${t("Ships")}</span><span>${si(Math.round(ships))}</span>`
              : `<span>${t("Troops")}</span><span>${si(Math.round(troops))}</span>`
          }
          <span>${t("Power")}</span><span>${si(Math.round(power))}</span>
        </div>
      </div>
      <div class="formationTree" style="padding:4px">
        ${renderFormation(formation, formations, military, 0)}
      </div>
      ${renderRegimentDraft(formations, military)}
    </div>
    <div id="formationBottom" class="editorToolbar">
      <button id="formationEngage" data-tip="${t("Engage an enemy formation")}" class="icon-button-melee"></button>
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
  const ships = shipsOf(formation, formations, military);
  const strength = ships > 0 ? `${si(Math.round(ships))} ships` : si(Math.round(troops));
  const row = /* html */ `<div data-formation-id="${formation.i}" style="display:flex; align-items:center; gap:4px; padding:2px 4px 2px ${4 + depth * 14}px; cursor:pointer">
    <span translate="no" style="margin-right:4px">${Icons.html(formation.icon, undefined, 'width="14px" height="14px"')}</span>
    <strong>${escapeHtml(formation.name)}</strong>
    <span style="opacity:0.7"> — ${escapeHtml(formation.role)}, ${strength}</span>
    <button class="icon-user-plus" data-add-regiment="${formation.i}" data-tip="${t("Add squadron or regiment")}" style="padding:0 2px; margin-left:auto"></button>
  </div>`;

  const components = (formation.regimentIds ?? [])
    .map(id => military?.find(regiment => regiment.i === id))
    .filter((regiment): regiment is NonNullable<typeof regiment> => Boolean(regiment))
    .map(
      regiment =>
        /* html */ `<div data-regiment-row="${regiment.i}" style="display:flex; align-items:center; gap:4px; padding:1px 4px 1px ${18 + depth * 14}px; opacity:0.85">
          <span style="flex:1">• ${escapeHtml(regiment.name)} — ${escapeHtml(String(Military.getTotal(regiment)))}</span>
          <button class="icon-pencil" data-edit-regiment="${regiment.i}" data-formation="${formation.i}" data-tip="${t("Edit")}" style="padding:0 2px"></button>
          <button class="icon-trash" data-remove-regiment="${regiment.i}" data-formation="${formation.i}" data-tip="${t("Remove")}" style="padding:0 2px"></button>
        </div>`
    )
    .join("");

  return row + components + children.map(child => renderFormation(child, formations, military, depth + 1)).join("");
}

function unitLabel(name: string): string {
  return name
    .split("_")
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function branchesFor(fleet: boolean): string[] {
  return (options.map.military?.units ?? []).filter(unit => isFleetBranch(unit) === fleet).map(unit => unit.name);
}

/** Whether a formation belongs to a fleet (ships) or to an army/garrison (ground troops). */
function isFleetFormation(formation: Formation, formations: Formation[]): boolean {
  const byId = new Map(formations.map(candidate => [candidate.i, candidate]));
  let top = formation;
  for (let guard = 0; top.parent !== undefined && guard < 16; guard++) {
    const parent = byId.get(top.parent);
    if (!parent) break;
    top = parent;
  }
  return top.echelon === "fleet";
}

function renderRegimentDraft(formations: Formation[], military: State["military"]): string {
  const activeDraft = draft;
  if (!activeDraft) return "";
  const target = formations.find(candidate => candidate.i === activeDraft.formationId);
  if (!target) return "";

  if (activeDraft.mode === "add") {
    const fleet = isFleetFormation(target, formations);
    const branches = branchesFor(fleet);
    if (!branches.length) return "";
    const optionsHtml = branches
      .map(name => `<option value="${escapeHtml(name)}">${escapeHtml(unitLabel(name))}</option>`)
      .join("");
    return /* html */ `<div id="formationRegimentDraft" style="padding:6px; border-top:1px solid #8884; display:grid; gap:4px">
      <strong>${escapeHtml(t("Add squadron or regiment to {{name}}", { name: target.name }))}</strong>
      <label>${t("Name")} <input id="formationDraftName" placeholder="${escapeHtml(t("Automatic"))}" autocorrect="off" spellcheck="false" /></label>
      <label>${t("Branch")} <select id="formationDraftUnit">${optionsHtml}</select></label>
      <label>${fleet ? t("Ships") : t("Troops")} <input id="formationDraftCount" type="number" min="0" step="${fleet ? "any" : "1"}" value="1" style="width:6em" /></label>
      <div style="display:flex; gap:6px">
        <button id="formationDraftSave">${t("Add")}</button>
        <button id="formationDraftCancel">${t("Cancel")}</button>
      </div>
    </div>`;
  }

  const regiment = military?.find(candidate => candidate.i === activeDraft.regimentId);
  if (!regiment) return "";
  const fleet = regiment.n === 1;
  const names = new Set<string>([...branchesFor(fleet), ...Object.keys(regiment.u ?? {})]);
  const rows = [...names]
    .map(unitName => {
      const raw = regiment.u?.[unitName] ?? 0;
      const value = fleet ? rn(raw / SPACE_POPULATION_SCALE, 4) : rn(raw, 4);
      return /* html */ `<label style="display:flex; align-items:center; justify-content:space-between; gap:8px">
        <span>${escapeHtml(unitLabel(unitName))}</span>
        <input data-unit="${escapeHtml(unitName)}" type="number" min="0" step="${fleet ? "any" : "1"}" value="${value}" style="width:6em" />
      </label>`;
    })
    .join("");
  return /* html */ `<div id="formationRegimentDraft" style="padding:6px; border-top:1px solid #8884; display:grid; gap:4px">
    <strong>${t("Edit squadron or regiment")} (${fleet ? t("ships") : t("troops")})</strong>
    <label>${t("Name")} <input id="formationDraftName" value="${escapeHtml(regiment.name)}" autocorrect="off" spellcheck="false" /></label>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:2px 10px">${rows}</div>
    <div style="display:flex; gap:6px">
      <button id="formationDraftSave">${t("Save")}</button>
      <button id="formationDraftCancel">${t("Cancel")}</button>
    </div>
  </div>`;
}

function saveDraft(stateId: number): void {
  const activeDraft = draft;
  if (!activeDraft) return;
  const name = findEl<HTMLInputElement>("formationDraftName")?.value.trim();
  try {
    if (activeDraft.mode === "add") {
      const unit = findEl<HTMLSelectElement>("formationDraftUnit")?.value;
      const count = findEl<HTMLInputElement>("formationDraftCount")?.valueAsNumber ?? 0;
      if (!unit) return;
      Military.addFormationRegiment(stateId, activeDraft.formationId, unit, count, name || undefined);
    } else {
      const units: Record<string, number> = {};
      findEl("formationRegimentDraft")
        ?.querySelectorAll<HTMLInputElement>("input[data-unit]")
        .forEach(input => {
          if (Number.isFinite(input.valueAsNumber) && input.valueAsNumber > 0) {
            units[input.dataset.unit!] = input.valueAsNumber;
          }
        });
      if (!Object.keys(units).length) {
        tip(t("A regiment needs at least one unit"), false, "warn");
        return;
      }
      Military.setFormationRegiment(stateId, activeDraft.formationId, activeDraft.regimentId, units, name);
    }
    draft = null;
    Pack.markChanged();
    Layers.draw("military");
    refresh();
  } catch (error) {
    tip(error instanceof Error ? error.message : t("Could not save the regiment"), false, "warn");
  }
}

function removeComponent(stateId: number, formationId: number, regimentId: number): void {
  const formation = pack.states[stateId]?.formations?.find(candidate => candidate.i === formationId);
  if (!formation) return;
  const parent = formation.parent;
  Dialog.confirm({
    title: t("Remove"),
    message: t("Are you sure you want to remove the squadron or regiment?"),
    confirm: t("Remove"),
    onConfirm: () => {
      try {
        Military.removeFormationRegiment(stateId, formationId, regimentId);
        if (draft?.mode === "edit" && draft.regimentId === regimentId) draft = null;
        Pack.markChanged();
        Layers.draw("military");
        const exists = pack.states[stateId]?.formations?.some(candidate => candidate.i === currentView?.formationId);
        if (!exists) {
          if (parent !== undefined) open(stateId, parent);
          else Dialog.close(dialogId);
          return;
        }
        refresh();
      } catch (error) {
        tip(error instanceof Error ? error.message : t("Could not remove the regiment"), false, "warn");
      }
    }
  });
}

/** Ships across a formation's components; 0 for an army */
function shipsOf(formation: Formation, formations: Formation[], military: State["military"]): number {
  const list = formationComponentIds(formation, formations)
    .map(id => military?.find(regiment => regiment.i === id))
    .filter((regiment): regiment is NonNullable<typeof regiment> => Boolean(regiment));
  return fleetHulls(list, Military.getUnitTypes()).ships;
}

function componentRegiments(state: State, formation: Formation) {
  const formations = state.formations ?? [];
  const military = state.military ?? [];
  return formationComponentIds(formation, formations)
    .map(id => military.find(regiment => regiment.i === id))
    .filter((regiment): regiment is NonNullable<typeof regiment> => Boolean(regiment && regiment.a > 0));
}

function openTargets(stateId: number, formationId: number): void {
  const state = pack.states[stateId];
  const formation = state?.formations?.find(candidate => candidate.i === formationId);
  if (!state?.i || !formation) return;

  const own = componentRegiments(state, formation);
  if (!own.length) {
    tip(t("This formation has no living regiments"), false, "warn");
    return;
  }
  const origin = own.reduce((best, regiment) => (regiment.a > best.a ? regiment : best), own[0]!);

  const targets: { state: State; formation: Formation; troops: number; ships: number; distance: number }[] = [];
  for (const other of pack.states) {
    if (!other?.i || other.removed || other.i === stateId) continue;
    for (const candidate of topLevelFormations(other)) {
      if (candidate.echelon !== formation.echelon) continue;
      const components = componentRegiments(other, candidate);
      if (!components.length) continue;
      const lead = components.reduce((best, regiment) => (regiment.a > best.a ? regiment : best), components[0]!);
      targets.push({
        state: other,
        formation: candidate,
        troops: components.reduce((total, regiment) => total + regiment.a, 0),
        ships: fleetHulls(components, Military.getUnitTypes()).ships,
        distance: Math.hypot(lead.x - origin.x, lead.y - origin.y)
      });
    }
  }
  if (!targets.length) {
    tip(`No enemy ${formation.echelon === "fleet" ? "fleets" : "armies"} with living regiments`, false, "warn");
    return;
  }
  targets.sort((a, b) => a.distance - b.distance || a.state.i - b.state.i || a.formation.i - b.formation.i);

  Dialog.destroy("formationTargets");
  const rows = targets
    .map(
      target => /* html */ `<div class="states" data-target-state="${target.state.i}" data-target-formation="${target.formation.i}" style="cursor:pointer; padding:3px 6px">
        <strong>${escapeHtml(target.state.name)}</strong> — ${escapeHtml(target.formation.name)}
        <span style="opacity:0.7"> · ${escapeHtml(systemName(target.formation.stationSystem))} · ${target.ships > 0 ? `${si(Math.round(target.ships))} ships` : `${si(Math.round(target.troops))} troops`} · ${Math.round(target.distance)} map units</span>
      </div>`
    )
    .join("");

  ensureEl("dialogs").insertAdjacentHTML(
    "beforeend",
    /* html */ `<div id="formationTargets" class="dialog stable editorDialog">
      <div id="formationTargetsBody" class="table">${rows}</div>
      <div class="editorToolbar">
        <button id="formationTargetsClose" data-tip="${t("Close")}" class="icon-close"></button>
      </div>
    </div>`
  );
  Dialog.open("formationTargets", {
    title: t("Engage"),
    width: "fit-content",
    position: { my: "left top", at: "right+10 top", of: `#${dialogId}` }
  });

  findEl("formationTargetsClose")?.addEventListener("click", () => Dialog.close("formationTargets"));
  findEl("formationTargetsBody")?.addEventListener("click", event => {
    const row = (event.target as HTMLElement).closest<HTMLElement>("[data-target-state]");
    if (!row) return;
    Dialog.close("formationTargets");
    Controllers.BattleScreen.openFormations(
      stateId,
      formationId,
      Number(row.dataset.targetState),
      Number(row.dataset.targetFormation)
    );
  });
}

function bindDialog(stateId: number, formationId: number): void {
  findEl("formationClose")?.addEventListener("click", () => Dialog.close(dialogId));
  findEl("formationEngage")?.addEventListener("click", () => openTargets(stateId, formationId));
  findEl("formationOpenTheater")?.addEventListener("click", () => Controllers.AstralForcesOverview.open(stateId));
  findEl("formationDraftSave")?.addEventListener("click", () => saveDraft(stateId));
  findEl("formationDraftCancel")?.addEventListener("click", () => {
    draft = null;
    refresh();
  });

  const body = findEl("formationBody");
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
      refresh();
    } catch (error) {
      tip(error instanceof Error ? error.message : t("Could not move the formation"), false, "warn");
    }
  });
  body?.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const addButton = target.closest<HTMLElement>("[data-add-regiment]");
    if (addButton) {
      draft = { mode: "add", formationId: Number(addButton.dataset.addRegiment) };
      refresh();
      return;
    }
    const editButton = target.closest<HTMLElement>("[data-edit-regiment]");
    if (editButton) {
      draft = {
        mode: "edit",
        formationId: Number(editButton.dataset.formation),
        regimentId: Number(editButton.dataset.editRegiment)
      };
      refresh();
      return;
    }
    const removeButton = target.closest<HTMLElement>("[data-remove-regiment]");
    if (removeButton) {
      removeComponent(stateId, Number(removeButton.dataset.formation), Number(removeButton.dataset.removeRegiment));
      return;
    }
    const row = target.closest<HTMLElement>("[data-formation-id]");
    const id = Number(row?.dataset.formationId);
    if (row && Number.isInteger(id)) open(stateId, id);
  });
}

function systemName(systemId: number): string {
  const burg = pack.burgs?.[systemId];
  return burg?.name ?? `#${systemId}`;
}

export const FormationEditor = { open };
