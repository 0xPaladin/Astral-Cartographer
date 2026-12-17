import { Controllers } from "@/controllers";
import { SPACE_POPULATION_SCALE } from "@/data/battle-options";
import { powerTierLabel, powerTierMax } from "@/data/character-powers";
import { roleName } from "@/data/settings/terms";
import { Pack } from "@/model/graph/pack-generator";
import { Icons } from "@/model/icons";
import {
  type Formation,
  formationComponentIds,
  formationTroops,
  isFormationGroup,
  isHeroTeam,
  topLevelFormations
} from "@/model/political/astral-forces";
import { fleetHulls } from "@/model/political/fleet-support";
import {
  attachFormationCharacter,
  detachFormationCharacter,
  formationCharacters,
  generateFormationCharacter
} from "@/model/political/formation-characters";
import { HERO_TEAM_MAX, HERO_TEAM_MIN, Military } from "@/model/political/military-generator";
import { isFleetBranch } from "@/model/political/military-units";
import type { State } from "@/model/political/states-generator";
import { Characters } from "@/model/society/characters";
import { Layers } from "@/renderers/layers";
import type { HistoricalFigure } from "@/types/history";
import { Dialog } from "@/ui/dialog/dialog";
import { tip } from "@/ui/tooltips";
import { t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";
import { rn, si } from "@/utils/number-utils";
import { capitalize, escapeHtml } from "@/utils/string-utils";
import { type FormationLocationRole, setFormationLocation, systemSelectHtml } from "./formation-location";

const dialogId = "formationEditor";

type GroupDraft = { mode: "add"; kind: "strikeGroup" | "combinedArmsGroup" } | { mode: "edit"; groupId: number };
type TeamDraft = { mode: "add" } | { mode: "edit"; teamId: number };

let currentView: { stateId: number; formationId: number } | null = null;
let draft: GroupDraft | null = null;
let teamDraft: TeamDraft | null = null;

function topFormation(state: State, formation: Formation): Formation {
  const formations = state.formations ?? [];
  let top = formation;
  for (let guard = 0; top.parent !== undefined && guard < 16; guard++) {
    const parent = formations.find(candidate => candidate.i === top.parent);
    if (!parent) break;
    top = parent;
  }
  return top;
}

function open(stateId: number, formationId: number): void {
  if (options.app.mode) return;
  const state = pack.states?.[stateId];
  if (!state?.i || state.removed) return;
  const formation = state.formations?.find(candidate => candidate.i === formationId);
  if (!formation) return;

  currentView = { stateId, formationId: topFormation(state, formation).i };
  draft = null;
  teamDraft = null;
  show(currentView.stateId, currentView.formationId);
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
  const fleet = formation.echelon === "fleet";
  const branches = branchesFor(fleet);
  const totals = Military.getFormationForces(state.i, formation.i);
  const groups = formations
    .filter(candidate => candidate.parent === formation.i && isFormationGroup(candidate))
    .sort((a, b) => a.i - b.i);
  const teams = formations
    .filter(candidate => candidate.parent === formation.i && isHeroTeam(candidate))
    .sort((a, b) => a.i - b.i);
  const powersActive = powerTierMax() > 0;
  const unassigned = unassignedForces(state, formation);
  const attached = formationCharacters(state.i, formation.i);
  const attachedIds = new Set(attached.map(character => character.i));
  const candidates = Characters.active().filter(character => !attachedIds.has(character.i));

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
          <span>${t("Homeport")}</span><span>${systemSelectHtml(state.i, formation.i, "home", formation.homeSystem)}</span>
          <span>${t("Station")}</span><span>${systemSelectHtml(state.i, formation.i, "station", formation.stationSystem)}</span>
          <span>${t("Readiness")}</span><span>${Math.round((formation.readiness ?? 1) * 100)}%</span>
          ${
            ships > 0
              ? `<span>${t("Ships")}</span><span>${si(Math.round(ships))}</span>`
              : `<span>${t("Troops")}</span><span>${si(Math.round(troops))}</span>`
          }
          <span>${t("Power")}</span><span>${si(Math.round(power))}</span>
        </div>
      </div>
      <div class="formationForces" style="padding:6px; border-top:1px solid #8884; display:grid; gap:4px">
        <strong>${fleet ? t("Ships by type") : t("Forces by type")}</strong>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:2px 10px">
          ${branches
            .map(
              unitName => /* html */ `<label style="display:flex; align-items:center; justify-content:space-between; gap:8px">
                <span>${escapeHtml(unitLabel(unitName))}</span>
                <input data-force-unit="${escapeHtml(unitName)}" type="number" min="0" step="${fleet ? "any" : "1"}" value="${formatCount(totals[unitName] ?? 0)}" style="width:7em" />
              </label>`
            )
            .join("")}
        </div>
      </div>
      <div class="formationCharacters" style="padding:6px; border-top:1px solid #8884; display:grid; gap:4px">
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap">
          <strong>${t("Characters")}</strong>
          <select id="formationAttachCharacter" style="max-width:12em">
            <option value="">${t("Attach existing...")}</option>
            ${candidates.map(character => `<option value="${character.i}">${escapeHtml(character.name)}</option>`).join("")}
          </select>
          <button id="formationAttachCharacterBtn">${t("Attach")}</button>
          <button id="formationGenerateCharacter">${t("Generate")}</button>
        </div>
        <table style="width:100%">
          <thead>
            <tr>
              <th style="text-align:left">${t("Name")}</th>
              <th style="text-align:left">${t("Culture")}</th>
              <th style="text-align:left">${t("Role")}</th>
              <th style="text-align:left">${t("Tier")}</th>
              <th style="text-align:left">${t("Status")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${
              attached.length
                ? attached.map(renderCharacterRow).join("")
                : `<tr><td colspan="6" style="opacity:0.65">${t("No characters attached.")}</td></tr>`
            }
          </tbody>
        </table>
      </div>
      <div class="formationGroups" style="padding:6px; border-top:1px solid #8884; display:grid; gap:4px">
        <div style="display:flex; align-items:center; gap:6px">
          <strong>${fleet ? t("Strike groups") : t("Combined arms groups")}</strong>
          <button id="formationAddGroup" data-tip="${fleet ? t("Add strike group") : t("Add combined arms group")}" class="icon-user-plus" style="padding:0 2px; margin-left:auto"></button>
        </div>
        <table style="width:100%">
          <thead>
            <tr>
              <th style="text-align:left">${t("Group")}</th>
              <th style="text-align:left">${t("Kind")}</th>
              <th style="text-align:left">${t("Forces")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${
              groups.length
                ? groups.map(group => renderGroupRow(state, formation, group)).join("")
                : `<tr><td colspan="4" style="opacity:0.65">${t("No groups yet. The formation fights as a single force.")}</td></tr>`
            }
          </tbody>
        </table>
        <span style="opacity:0.65">${t("Unassigned")}: ${escapeHtml(summaryOf(unassigned))}</span>
      </div>
      ${renderGroupDraft(state, formation)}
      ${
        powersActive
          ? /* html */ `<div class="formationTeams" style="padding:6px; border-top:1px solid #8884; display:grid; gap:4px">
        <div style="display:flex; align-items:center; gap:6px">
          <strong>${t("Hero teams")}</strong>
          <button id="formationAddTeam" data-tip="${t("Add hero team")}" class="icon-user-plus" style="padding:0 2px; margin-left:auto"></button>
        </div>
        <table style="width:100%">
          <thead>
            <tr>
              <th style="text-align:left">${t("Team")}</th>
              <th style="text-align:left">${t("Members")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${
              teams.length
                ? teams.map(renderTeamRow).join("")
                : `<tr><td colspan="3" style="opacity:0.65">${t("No hero teams yet.")}</td></tr>`
            }
          </tbody>
        </table>
      </div>
      ${renderTeamDraft(state, formation)}`
          : ""
      }
    </div>
    <div id="formationBottom" class="editorToolbar">
      <button id="formationEngage" data-tip="${t("Engage an enemy formation")}" class="icon-button-melee"></button>
      <button id="formationOpenTheater" data-tip="${t("Open the Armed Forces overview")}" class="icon-list-bullet"></button>
      <button id="formationClose" data-tip="${t("Close")}" class="icon-close"></button>
    </div>
  </div>`;

  ensureEl("dialogs").insertAdjacentHTML("beforeend", html);
}

function renderCharacterRow(character: HistoricalFigure): string {
  const role = character.roles?.find(entry => entry.to === undefined) ?? character.roles?.[character.roles.length - 1];
  const roleText = role ? roleName(role.type, capitalize(role.type)) : "—";
  const culture = pack.cultures?.[character.culture]?.name ?? "";
  const tier = character.powerTier ?? 0;
  const tierText = tier > 0 ? escapeHtml(powerTierLabel(tier)) : "—";
  return /* html */ `<tr data-character-row="${character.i}">
    <td>${escapeHtml(character.name)}</td>
    <td>${escapeHtml(culture)}</td>
    <td>${escapeHtml(roleText)}</td>
    <td>${tierText}</td>
    <td>${escapeHtml(Characters.status(character))}</td>
    <td><button class="icon-trash" data-detach-character="${character.i}" data-tip="${t("Remove")}" style="padding:0 2px"></button></td>
  </tr>`;
}

function renderGroupRow(state: State, formation: Formation, group: Formation): string {
  const forces = Military.getFormationForces(state.i, group.i);
  const summary = summaryOf(forces);
  return /* html */ `<tr data-group-row="${group.i}">
    <td><span translate="no">${Icons.html(group.icon, undefined, 'width="14px" height="14px"')}</span> <strong>${escapeHtml(group.name)}</strong></td>
    <td>${escapeHtml(groupKindLabel(formation, group))}</td>
    <td>${escapeHtml(summary)}</td>
    <td>
      <button class="icon-pencil" data-edit-group="${group.i}" data-tip="${t("Edit")}" style="padding:0 2px"></button>
      <button class="icon-trash" data-remove-group="${group.i}" data-tip="${t("Remove")}" style="padding:0 2px"></button>
    </td>
  </tr>`;
}

function unitLabel(name: string): string {
  return name
    .split("_")
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function groupKindLabel(formation: Formation, group: Formation): string {
  if (group.echelon === "combinedArmsGroup") return t("Combined Arms Group");
  if (group.echelon === "strikeGroup") return t("Strike Group");
  return formation.echelon === "fleet" ? t("Strike Group") : t("Combined Arms Group");
}

function formatCount(value: number): string {
  return Number.isInteger(value) ? String(value) : String(rn(value, 2));
}

function summaryOf(forces: Record<string, number>): string {
  const parts = Object.entries(forces)
    .filter(([, count]) => count > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([unit, count]) => `${unitLabel(unit)} ×${formatCount(count)}`);
  return parts.length ? parts.join(", ") : "—";
}

function branchesFor(fleet: boolean): string[] {
  return (options.map.military?.units ?? []).filter(unit => isFleetBranch(unit) === fleet).map(unit => unit.name);
}

/** The formation's direct (unassigned) forces, in display units. */
function unassignedForces(state: State, formation: Formation): Record<string, number> {
  const types = new Map((options.map.military?.units ?? []).map(unit => [unit.name, unit]));
  const forces: Record<string, number> = {};
  for (const id of formation.regimentIds ?? []) {
    const regiment = (state.military ?? []).find(candidate => candidate.i === id);
    if (!regiment) continue;
    for (const [unitName, raw] of Object.entries(regiment.u ?? {})) {
      if (!(raw > 0)) continue;
      const unit = types.get(unitName);
      const fleet = unit ? isFleetBranch(unit) : regiment.n === 1;
      forces[unitName] = (forces[unitName] ?? 0) + (fleet ? raw / SPACE_POPULATION_SCALE : raw);
    }
  }
  return forces;
}

function renderGroupDraft(state: State, formation: Formation): string {
  const activeDraft = draft;
  if (!activeDraft) return "";
  const formations = state.formations ?? [];
  const groups = formations.filter(candidate => candidate.parent === formation.i && isFormationGroup(candidate));
  const fleet = formation.echelon === "fleet";
  const group = activeDraft.mode === "edit" ? groups.find(candidate => candidate.i === activeDraft.groupId) : undefined;
  if (activeDraft.mode === "edit" && !group) return "";
  const groupFleet = fleet;
  const values = group ? Military.getFormationForces(state.i, group.i) : {};
  const branches = branchesFor(groupFleet);
  const label = t(groupFleet ? "Strike Group" : "Combined Arms Group");
  const title =
    activeDraft.mode === "add"
      ? t("Add {{kind}} to {{name}}", { kind: label, name: formation.name })
      : t("Edit {{kind}}", { kind: label });
  const rows = branches
    .map(
      unitName => /* html */ `<label style="display:flex; align-items:center; justify-content:space-between; gap:8px">
        <span>${escapeHtml(unitLabel(unitName))}</span>
        <input data-group-unit="${escapeHtml(unitName)}" type="number" min="0" step="${groupFleet ? "any" : "1"}" value="${formatCount(values[unitName] ?? 0)}" style="width:7em" />
      </label>`
    )
    .join("");
  return /* html */ `<div id="formationGroupDraft" style="padding:6px; border-top:1px solid #8884; display:grid; gap:4px">
    <strong>${escapeHtml(title)}</strong>
    <label>${t("Name")} <input id="formationDraftName" value="${escapeHtml(group?.name ?? "")}" placeholder="${escapeHtml(t("Automatic"))}" autocorrect="off" spellcheck="false" /></label>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:2px 10px">${rows}</div>
    <div style="display:flex; gap:6px">
      <button id="formationDraftSave">${t(activeDraft.mode === "add" ? "Add" : "Save")}</button>
      <button id="formationDraftCancel">${t("Cancel")}</button>
    </div>
  </div>`;
}

function saveDraft(stateId: number, formationId: number): void {
  const activeDraft = draft;
  if (!activeDraft) return;
  const name = findEl<HTMLInputElement>("formationDraftName")?.value.trim() ?? "";
  const forces: Record<string, number> = {};
  findEl("formationGroupDraft")
    ?.querySelectorAll<HTMLInputElement>("input[data-group-unit]")
    .forEach(input => {
      if (Number.isFinite(input.valueAsNumber) && input.valueAsNumber > 0) {
        forces[input.dataset.groupUnit!] = input.valueAsNumber;
      }
    });
  if (!Object.keys(forces).length) {
    tip(t("A group needs at least one unit"), false, "warn");
    return;
  }
  try {
    if (activeDraft.mode === "add") {
      Military.addFormationGroup(stateId, formationId, activeDraft.kind, name, forces);
    } else {
      Military.setFormationGroup(stateId, formationId, activeDraft.groupId, forces, name);
    }
    draft = null;
    Pack.markChanged();
    Layers.draw("military");
    refresh();
  } catch (error) {
    tip(error instanceof Error ? error.message : t("Could not save the group"), false, "warn");
  }
}

function saveForces(stateId: number, formationId: number): void {
  const forces: Record<string, number> = {};
  findEl("formationBody")
    ?.querySelectorAll<HTMLInputElement>("input[data-force-unit]")
    .forEach(input => {
      if (Number.isFinite(input.valueAsNumber) && input.valueAsNumber > 0) {
        forces[input.dataset.forceUnit!] = input.valueAsNumber;
      }
    });
  try {
    Military.setFormationForces(stateId, formationId, forces);
    Pack.markChanged();
    Layers.draw("military");
    refresh();
  } catch (error) {
    tip(error instanceof Error ? error.message : t("Could not save the forces"), false, "warn");
    refresh();
  }
}

function removeGroup(stateId: number, formationId: number, groupId: number): void {
  const group = pack.states[stateId]?.formations?.find(candidate => candidate.i === groupId);
  if (!group) return;
  Dialog.confirm({
    title: t("Remove"),
    message: t("Are you sure you want to remove the group?"),
    confirm: t("Remove"),
    onConfirm: () => {
      try {
        Military.removeFormationGroup(stateId, formationId, groupId);
        if (draft?.mode === "edit" && draft.groupId === groupId) draft = null;
        Pack.markChanged();
        Layers.draw("military");
        refresh();
      } catch (error) {
        tip(error instanceof Error ? error.message : t("Could not remove the group"), false, "warn");
      }
    }
  });
}

function renderTeamRow(team: Formation): string {
  const members = (team.characterIds ?? [])
    .map(id => Characters.get(id))
    .filter((character): character is HistoricalFigure => Boolean(character && !character.removed));
  const summary = members
    .map(member => {
      const tier = member.powerTier ?? 0;
      return tier > 0 ? `${member.name} (${powerTierLabel(tier)})` : member.name;
    })
    .join(", ");
  return /* html */ `<tr data-team-row="${team.i}">
    <td><span translate="no">${Icons.html(team.icon, undefined, 'width="14px" height="14px"')}</span> <strong>${escapeHtml(team.name)}</strong></td>
    <td>${escapeHtml(summary || "—")}</td>
    <td>
      <button class="icon-pencil" data-edit-team="${team.i}" data-tip="${t("Edit")}" style="padding:0 2px"></button>
      <button class="icon-trash" data-remove-team="${team.i}" data-tip="${t("Disband")}" style="padding:0 2px"></button>
    </td>
  </tr>`;
}

function renderTeamDraft(state: State, formation: Formation): string {
  const activeDraft = teamDraft;
  if (!activeDraft) return "";
  const formations = state.formations ?? [];
  const team =
    activeDraft.mode === "edit" ? formations.find(candidate => candidate.i === activeDraft.teamId) : undefined;
  if (activeDraft.mode === "edit" && !team) return "";
  const selected = new Set(team?.characterIds ?? []);
  const busy = new Set(
    formations
      .filter(candidate => isHeroTeam(candidate) && candidate.i !== team?.i)
      .flatMap(candidate => candidate.characterIds ?? [])
  );
  const choices = Characters.active().filter(character => !busy.has(character.i));
  const title =
    activeDraft.mode === "add" ? t("Add hero team to {{name}}", { name: formation.name }) : t("Edit hero team");
  const rows = choices
    .map(character => {
      const tier = character.powerTier ?? 0;
      const tierText = tier > 0 ? ` — ${powerTierLabel(tier)}` : "";
      return /* html */ `<label style="display:flex; align-items:center; gap:6px">
        <input type="checkbox" class="native" data-team-member="${character.i}" ${selected.has(character.i) ? "checked" : ""} />
        <span>${escapeHtml(character.name)}${escapeHtml(tierText)}</span>
      </label>`;
    })
    .join("");
  return /* html */ `<div id="formationTeamDraft" style="padding:6px; border-top:1px solid #8884; display:grid; gap:4px">
    <strong>${escapeHtml(title)}</strong>
    <label>${t("Name")} <input id="formationTeamDraftName" value="${escapeHtml(team?.name ?? "")}" placeholder="${escapeHtml(t("Automatic"))}" autocorrect="off" spellcheck="false" /></label>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:2px 10px; max-height:9em; overflow:auto">${rows}</div>
    <span style="opacity:0.65">${escapeHtml(t("Pick {{min}} to {{max}} living characters", { min: HERO_TEAM_MIN, max: HERO_TEAM_MAX }))}</span>
    <div style="display:flex; gap:6px">
      <button id="formationTeamDraftSave">${t(activeDraft.mode === "add" ? "Add" : "Save")}</button>
      <button id="formationTeamDraftCancel">${t("Cancel")}</button>
    </div>
  </div>`;
}

function saveTeamDraft(stateId: number, formationId: number): void {
  const activeDraft = teamDraft;
  if (!activeDraft) return;
  const name = findEl<HTMLInputElement>("formationTeamDraftName")?.value.trim() ?? "";
  const memberIds: number[] = [];
  findEl("formationTeamDraft")
    ?.querySelectorAll<HTMLInputElement>("input[data-team-member]")
    .forEach(input => {
      if (input.checked) memberIds.push(Number(input.dataset.teamMember));
    });
  try {
    if (activeDraft.mode === "add") {
      Military.addFormationTeam(stateId, formationId, name, memberIds);
    } else {
      Military.setFormationTeam(stateId, formationId, activeDraft.teamId, memberIds, name);
    }
    teamDraft = null;
    Pack.markChanged();
    Layers.draw("military");
    refresh();
  } catch (error) {
    tip(error instanceof Error ? error.message : t("Could not save the hero team"), false, "warn");
  }
}

function removeTeam(stateId: number, formationId: number, teamId: number): void {
  const team = pack.states[stateId]?.formations?.find(candidate => candidate.i === teamId);
  if (!team) return;
  Dialog.confirm({
    title: t("Disband"),
    message: t("Are you sure you want to disband the hero team?"),
    confirm: t("Disband"),
    onConfirm: () => {
      try {
        Military.removeFormationTeam(stateId, formationId, teamId);
        if (teamDraft?.mode === "edit" && teamDraft.teamId === teamId) teamDraft = null;
        Pack.markChanged();
        Layers.draw("military");
        refresh();
      } catch (error) {
        tip(error instanceof Error ? error.message : t("Could not disband the hero team"), false, "warn");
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
    tip(t("This formation has no living forces"), false, "warn");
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
    tip(`No enemy ${formation.echelon === "fleet" ? "fleets" : "armies"} with living forces`, false, "warn");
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
  findEl("formationDraftSave")?.addEventListener("click", () => saveDraft(stateId, formationId));
  findEl("formationDraftCancel")?.addEventListener("click", () => {
    draft = null;
    refresh();
  });
  findEl("formationAddGroup")?.addEventListener("click", () => {
    const formation = pack.states[stateId]?.formations?.find(candidate => candidate.i === formationId);
    if (!formation) return;
    draft = { mode: "add", kind: formation.echelon === "fleet" ? "strikeGroup" : "combinedArmsGroup" };
    refresh();
  });
  findEl("formationTeamDraftSave")?.addEventListener("click", () => saveTeamDraft(stateId, formationId));
  findEl("formationTeamDraftCancel")?.addEventListener("click", () => {
    teamDraft = null;
    refresh();
  });
  findEl("formationAddTeam")?.addEventListener("click", () => {
    teamDraft = { mode: "add" };
    refresh();
  });
  findEl("formationGenerateCharacter")?.addEventListener("click", () => {
    try {
      generateFormationCharacter(stateId, formationId);
      Pack.markChanged();
      if (Layers.has("characters")) Layers.draw("characters");
      refresh();
    } catch (error) {
      tip(error instanceof Error ? error.message : t("Could not generate a character"), false, "warn");
    }
  });
  findEl("formationAttachCharacterBtn")?.addEventListener("click", () => {
    const select = findEl<HTMLSelectElement>("formationAttachCharacter");
    const characterId = Number(select?.value);
    if (!characterId) {
      tip(t("Select a character to attach"), false, "warn");
      return;
    }
    try {
      attachFormationCharacter(stateId, formationId, characterId);
      Pack.markChanged();
      if (Layers.has("characters")) Layers.draw("characters");
      refresh();
    } catch (error) {
      tip(error instanceof Error ? error.message : t("Could not attach the character"), false, "warn");
    }
  });

  const body = findEl("formationBody");
  body?.addEventListener("change", event => {
    const target = event.target as HTMLInputElement;
    const select = target.closest<HTMLSelectElement>("select.formationLocation");
    if (select) {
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
      return;
    }
    if (target.matches("input[data-force-unit]")) saveForces(stateId, formationId);
  });
  body?.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const editButton = target.closest<HTMLElement>("[data-edit-group]");
    if (editButton) {
      draft = { mode: "edit", groupId: Number(editButton.dataset.editGroup) };
      refresh();
      return;
    }
    const removeButton = target.closest<HTMLElement>("[data-remove-group]");
    if (removeButton) {
      removeGroup(stateId, formationId, Number(removeButton.dataset.removeGroup));
      return;
    }
    const editTeam = target.closest<HTMLElement>("[data-edit-team]");
    if (editTeam) {
      teamDraft = { mode: "edit", teamId: Number(editTeam.dataset.editTeam) };
      refresh();
      return;
    }
    const removeTeamButton = target.closest<HTMLElement>("[data-remove-team]");
    if (removeTeamButton) {
      removeTeam(stateId, formationId, Number(removeTeamButton.dataset.removeTeam));
      return;
    }
    const detachButton = target.closest<HTMLElement>("[data-detach-character]");
    if (detachButton) {
      try {
        detachFormationCharacter(stateId, formationId, Number(detachButton.dataset.detachCharacter));
        Pack.markChanged();
        if (Layers.has("characters")) Layers.draw("characters");
        refresh();
      } catch (error) {
        tip(error instanceof Error ? error.message : t("Could not remove the character"), false, "warn");
      }
    }
  });
}

function systemName(systemId: number): string {
  const burg = pack.burgs?.[systemId];
  return burg?.name ?? `#${systemId}`;
}

export const FormationEditor = { open };
