// Kingdom Sheet dialog: a PF2e Kingmaker "character sheet" for a state.
// Overview (identity, abilities/personnel, treasury, income, condition, skills, feats), Territory and Settlements.
// Layout guards mirror burg-organizations-editor.ts; table formation follows the states editor.
// Docs: docs/plans/kingdom-sheet.md, docs/architecture/kingdom-sheet.md

import {
  ABILITY_LABELS,
  ABILITY_RUINS,
  CHARTERS,
  COMMODITY_LABELS,
  GOVERNMENTS,
  HEARTLANDS,
  KINGDOM_FEATS,
  KINGDOM_SKILLS,
  LEADERSHIP_ROLES,
  SKILL_LABELS,
  TERRAIN_RP_COST
} from "@/data/kingmaker";
import { FateSheets } from "@/model/political/fate-sheets";
import { Kingdom } from "@/model/political/kingdom";
import { territoryOf } from "@/model/political/kingdom-seed";
import type { State } from "@/model/political/states-generator";
import type { FateSheet } from "@/types/fate";
import type {
  CharterId,
  Commodity,
  GovernmentId,
  HeartlandId,
  KingdomSheet as KingdomSheetData,
  KingdomSkill,
  RuinKind
} from "@/types/kingdom";
import { Dialog } from "@/ui/dialog/dialog";
import { bindFateSheetEvents, fateSheetStyle, renderFateSheetBody } from "@/ui/fate-sheet-view";
import { bindRuleSystemPill, renderRuleSystemPill, ruleSystemPillStyle } from "@/ui/rule-system-pill";
import { tip } from "@/ui/tooltips";
import { escapeHtml } from "@/utils";
import { t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";

const DIALOG_ID = "kingdomSheetDialog";
const TABS = [
  { id: "overview", label: "Overview" },
  { id: "territory", label: "Territory" },
  { id: "settlements", label: "Settlements" }
] as const;
type TabId = (typeof TABS)[number]["id"];

let currentStateId: number | null = null;
let activeTab: TabId = "overview";
let cleanupRulePill: (() => void) | undefined;

function isFateMode(): boolean {
  return FateSheets.getRuleSystem() === "fate";
}

export const KingdomSheet = { open };

function open(stateId: number): void {
  if (options.app.mode) return;
  const state = pack.states[stateId];
  if (!stateId || !state || state.removed) return;
  currentStateId = stateId;
  activeTab = "overview";
  Dialog.destroy(DIALOG_ID);
  ensureEl("dialogs").insertAdjacentHTML("beforeend", shell(state));
  Dialog.open(DIALOG_ID, {
    title: t("Kingdom Sheet — {{state}}", { state: state.name }),
    width: "66em",
    resizable: true,
    position: { my: "center center", at: "center center", of: "svg" },
    onClose: close
  });
  const root = ensureEl(DIALOG_ID);
  root.addEventListener("click", onClick);
  root.addEventListener("change", onChange);
  cleanupRulePill = bindRuleSystemPill(root, () => {
    syncStatesEditorIcons();
    render();
  });
  bindFateSheetEvents(root, (_scope, apply) => {
    if (currentStateId === null) return;
    FateSheets.withKingdom(currentStateId, apply);
    render();
  });
  render();
}

function close(): void {
  cleanupRulePill?.();
  cleanupRulePill = undefined;
  Dialog.destroy(DIALOG_ID);
  currentStateId = null;
}

function currentState(): State {
  return pack.states[currentStateId!];
}

function currentSheet(): KingdomSheetData | undefined {
  return Kingdom.get(currentStateId!);
}

function onClick(event: MouseEvent): void {
  const target = event.target as HTMLElement;
  const tab = target.closest<HTMLElement>(".tabBtn");
  if (tab?.dataset.tab) {
    activeTab = tab.dataset.tab as TabId;
    render();
    return;
  }
  if (target.closest("#fateKingdomCreate")) {
    const nameInput = ensureEl(DIALOG_ID).querySelector<HTMLInputElement>("#fateKingdomCreateName");
    FateSheets.createKingdom(currentStateId!, nameInput?.value);
    syncStatesEditorIcons();
    render();
    return;
  }
  if (target.closest("#fateKingdomRemove")) {
    Dialog.confirm({
      title: t("Remove FATE kingdom sheet"),
      message: t("The FATE kingdom sheet will be removed. The map itself is not changed."),
      confirm: t("Remove"),
      onConfirm: () => {
        FateSheets.removeKingdom(currentStateId!);
        syncStatesEditorIcons();
        render();
      }
    });
    return;
  }
  if (target.closest("#kingdomSheetCreate")) {
    createSheet();
    syncStatesEditorIcons();
    return;
  }
  if (target.closest("#kingdomSheetSync")) {
    Kingdom.syncFromMap(currentStateId!);
    render();
    return;
  }
  if (target.closest("#kingdomSheetRemove")) {
    Dialog.confirm({
      title: t("Remove kingdom sheet"),
      message: t("The kingdom sheet and its history will be removed. The map itself is not changed."),
      confirm: t("Remove"),
      onConfirm: () => {
        Kingdom.remove(currentStateId!);
        syncStatesEditorIcons();
        close();
      }
    });
    return;
  }
  const featRemove = target.closest<HTMLElement>("[data-feat-remove]");
  if (featRemove?.dataset.featRemove) {
    Kingdom.removeFeat(currentSheet()!, featRemove.dataset.featRemove);
    render();
    return;
  }
  if (target.closest("#kingdomSheetFeatAdd")) {
    const select = ensureEl(DIALOG_ID).querySelector<HTMLSelectElement>("#kingdomSheetFeatSelect");
    if (!select?.value) return;
    const error = Kingdom.addFeat(currentSheet()!, select.value);
    if (error) tip(error, undefined, undefined, 3000);
    render();
  }
}

function onChange(event: Event): void {
  const target = event.target as HTMLInputElement | HTMLSelectElement;
  const stateId = currentStateId!;
  if (target.id === "fateKingdomName") {
    const value = target.value.trim();
    if (!value) return;
    FateSheets.withKingdom(stateId, sheet => FateSheets.setName(sheet, value));
    syncStatesEditorIcons();
    render();
    return;
  }
  if (target.classList.contains("ksNumberInput")) {
    const value = Number(target.value);
    const field = target.dataset.field;
    if (field === "rp") Kingdom.setRp(stateId, value);
    else if (field === "commodity") Kingdom.setCommodity(stateId, target.dataset.commodity as Commodity, value);
    else if (field === "unrest") Kingdom.setUnrest(stateId, value);
    else if (field === "fame") Kingdom.setFame(stateId, value);
    else if (field === "ruinPoints") Kingdom.setRuin(stateId, target.dataset.ruin as RuinKind, { points: value });
    else if (field === "ruinPenalty") Kingdom.setRuin(stateId, target.dataset.ruin as RuinKind, { penalty: value });
    render();
    return;
  }
  if (target.classList.contains("ksIdentitySelect")) {
    const kind = target.dataset.kind as "charter" | "government" | "heartland" | "fameInfamy";
    Kingdom.setIdentity(stateId, { [kind]: target.value });
    render();
    return;
  }
  if (target.classList.contains("ksRankSelect")) {
    const skill = target.dataset.skill as KingdomSkill;
    const sheet = currentSheet()!;
    const error = Kingdom.setSkillRank(sheet, skill, target.value);
    if (error) {
      tip(error, undefined, undefined, 3000);
      target.value = sheet.proficiencies[skill] ?? "untrained";
      return;
    }
    render();
  }
}

function createSheet(): void {
  const root = ensureEl(DIALOG_ID);
  const name = root.querySelector<HTMLInputElement>("#kingdomSheetName")?.value.trim();
  const overrides: Partial<Pick<KingdomSheetData, "name">> = {};
  if (name) overrides.name = name;
  Kingdom.create(currentStateId!, overrides); // charter, government, heartland and reputation seed from the map
  activeTab = "overview";
  render();
}

function shell(state: State): string {
  return `<div id="${DIALOG_ID}" class="dialog" data-state-id="${state.i}">
    <style>
      #${DIALOG_ID} { width: 0; min-width: 100%; max-width: 100%; overflow-x: hidden; background-color: var(--bg-dialogs, #fafafa); box-sizing: border-box; }
      #${DIALOG_ID} > div { width: auto; }
      #${DIALOG_ID} .ksHeader { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.3em 0.9em; justify-content: space-between; width: 100%; border-bottom: 1px solid #d4d4d4; padding-bottom: 4px; }
      #${DIALOG_ID} .ksTitle { display: flex; align-items: baseline; gap: 0.5em; min-width: 0; }
      #${DIALOG_ID} .ksName { color: #000; font-weight: 700; font-size: 1.15em; white-space: nowrap; }
      #${DIALOG_ID} .ksFullName { opacity: 0.75; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      #${DIALOG_ID} .ksBadges { display: flex; flex-wrap: wrap; gap: 0.35em; justify-content: flex-end; }
      #${DIALOG_ID} .ksBadge { border: 1px solid #d4d4d4; border-radius: 1em; padding: 0 0.55em; background: #f7f7f7; font-size: 0.88em; white-space: nowrap; }
      #${DIALOG_ID} .ksBadge.warn { color: #8a5a00; border-color: #ffcc80; background: #fff3e0; }
      #${DIALOG_ID} .dialogTabs { display: flex; flex-wrap: wrap; gap: 4px; margin: 6px 0; }
      #${DIALOG_ID} .tabBtn { border: 1px solid #d4d4d4; background: #f7f7f7; padding: 2px 9px; cursor: pointer; }
      #${DIALOG_ID} .tabBtn.active { background: #e3e3e3; font-weight: bold; }
      #${DIALOG_ID} .ksPanels { width: auto; overflow-y: auto; overflow-x: hidden; max-height: calc(85vh - 12em); min-height: 0; padding-right: 0.25em; scrollbar-gutter: stable; box-sizing: border-box; }
      #${DIALOG_ID} .ksIdentity { display: flex; flex-wrap: wrap; gap: 0.5em 1.4em; justify-content: space-between; width: 100%; margin: 0.45em 0; }
      #${DIALOG_ID} .ksIdentity label { display: flex; flex-direction: column; gap: 2px; font-size: 0.85em; min-width: 0; flex: 1 1 10em; max-width: 16em; }
      #${DIALOG_ID} .ksIdentity select { width: 100%; max-width: 100%; min-width: 0; }
      #${DIALOG_ID} .ksGrid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; margin-top: 8px; width: 100%; }
      #${DIALOG_ID} .ksCard { border: 1px solid #d4d4d4; border-radius: 4px; padding: 6px 8px; background: #fff; overflow: hidden; min-width: 0; box-sizing: border-box; }
      #${DIALOG_ID} .ksCardTitle { font-weight: bold; margin-bottom: 3px; }
      #${DIALOG_ID} .ksTable { width: 100%; border-collapse: separate; border-spacing: 0; table-layout: fixed; margin: 0.3em 0; }
      #${DIALOG_ID} .ksTable th { text-align: left; font-size: 0.82em; font-weight: 600; opacity: 0.8; padding: 0 0.3em; line-height: 1.7em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      #${DIALOG_ID} .ksTable tbody tr { background-image: linear-gradient(to right, #fafafa80 0%, #f0f0f080 50%, #c8c8c880 100%); }
      #${DIALOG_ID} .ksTable tbody tr:hover { background-image: linear-gradient(to right, #dedede 100%, #f2f2f2 50%, #fcfcfc 0%); }
      #${DIALOG_ID} .ksTable td { border-top: 1px solid #d4d4d4; padding: 0 0.3em; font-size: 0.9em; line-height: 1.6em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      #${DIALOG_ID} .ksTable tbody tr:last-child td { border-bottom: 1px solid #d4d4d4; }
      #${DIALOG_ID} .ksTable td.ksWrap, #${DIALOG_ID} .ksTable th.ksWrap { white-space: normal; }
      #${DIALOG_ID} .ksTable select { width: 100%; max-width: none; min-width: 0; }
      #${DIALOG_ID} .ksNumber { width: 5em; max-width: 100%; text-align: right; }
      #${DIALOG_ID} .ksMuted { opacity: 0.7; font-size: 0.9em; }
      #${DIALOG_ID} .ksEmpty { font-style: italic; opacity: 0.7; margin: 6px 0; }
      #${DIALOG_ID} .ksFeatAdd { display: flex; gap: 0.4em; align-items: center; margin-top: 4px; }
      #${DIALOG_ID} .ksFeatAdd select { flex: 1 1 auto; min-width: 0; }
      #${DIALOG_ID} .ksRemove { border: 0; background: none; cursor: pointer; color: #b71c1c; padding: 0 0.25em; font-weight: bold; }
      #${DIALOG_ID} .ksFooter { display: flex; gap: 0.5em; justify-content: flex-end; margin-top: 8px; }
      #${DIALOG_ID} .ksFoundBar { display: flex; align-items: flex-end; justify-content: space-between; gap: 1em; width: 100%; border: 1px solid #d4d4d4; border-radius: 4px; background: #fafafa; padding: 6px 10px; box-sizing: border-box; }
      #${DIALOG_ID} .ksFoundBar label { display: flex; flex-direction: column; gap: 2px; font-size: 0.85em; }
      #${DIALOG_ID} .ksFoundBar input { min-width: 18em; }
      ${ruleSystemPillStyle(`#${DIALOG_ID}`)}
      ${fateSheetStyle(`#${DIALOG_ID}`)}
    </style>
    <div id="ksHeader"></div>
    <div class="dialogTabs">
      ${TABS.map(tab => `<button type="button" class="tabBtn" data-tab="${tab.id}">${t(tab.label)}</button>`).join("")}
    </div>
    <div class="ksPanels"><div id="ksBody"></div></div>
    <div id="ksFooter" class="ksFooter"></div>
  </div>`;
}

function render(): void {
  const state = currentState();
  const root = ensureEl(DIALOG_ID);
  const tabs = root.querySelector<HTMLElement>(".dialogTabs")!;
  if (isFateMode()) {
    const fateSheet = FateSheets.getKingdom(currentStateId!);
    renderFateHeader(fateSheet, state);
    tabs.style.display = "none";
    ensureEl("ksBody").innerHTML = fateSheet ? renderFateKingdomCard(fateSheet) : renderFateCreation(state);
    ensureEl("ksFooter").innerHTML = fateSheet
      ? `<button id="fateKingdomRemove" data-tip="${t("Remove the FATE kingdom sheet from this state")}">${t("Remove sheet")}</button>`
      : "";
    return;
  }

  const sheet = currentSheet();
  renderHeader(sheet, state);
  tabs.style.display = sheet ? "" : "none";
  tabs.querySelectorAll<HTMLElement>(".tabBtn").forEach(button => {
    button.classList.toggle("active", button.dataset.tab === activeTab);
  });
  ensureEl("ksBody").innerHTML = sheet ? renderTab(sheet, state) : renderCreation(state);
  ensureEl("ksFooter").innerHTML = sheet
    ? `<button id="kingdomSheetSync" data-tip="${t("Re-derive territory and relations from the map")}">${t("Sync from map")}</button>
       <button id="kingdomSheetRemove" data-tip="${t("Remove the kingdom sheet from this state")}">${t("Remove sheet")}</button>`
    : "";
}

function renderFateHeader(sheet: FateSheet | undefined, state: State): void {
  ensureEl("ksHeader").innerHTML = `<div class="ksHeader">
    <div class="ksTitle">
      <span class="ksName">${escapeHtml(sheet?.name ?? state.name)}</span>
      <span class="ksFullName">${escapeHtml(state.fullName || "")}</span>
    </div>
    <div class="ksBadges">${renderRuleSystemPill("fate")}</div>
  </div>`;
}

function renderFateCreation(state: State): string {
  return `<div class="ksFoundBar">
    <label>${t("Kingdom name")}<input id="fateKingdomCreateName" value="${escapeHtml(state.name)}" /></label>
    <button id="fateKingdomCreate" type="button">${t("Create FATE Sheet")}</button>
  </div>`;
}

function renderFateKingdomCard(sheet: FateSheet): string {
  return `<div class="ksCard">
    <div class="ksCardTitle" style="display: flex; align-items: center; gap: 0.5em">
      <label style="display: flex; align-items: center; gap: 0.4em; flex: 1 1 auto">
        ${t("Name")}:
        <input id="fateKingdomName" value="${escapeHtml(sheet.name)}" style="flex: 1 1 auto; font-weight: 700" />
      </label>
    </div>
    ${renderFateSheetBody("kingdom", sheet)}
  </div>`;
}

function syncStatesEditorIcons(): void {
  const body = findEl("statesBodySection");
  if (!body) return;
  const isFate = isFateMode();
  body.querySelectorAll<HTMLElement>(".states[data-id]").forEach(row => {
    const stateId = Number(row.dataset.id);
    const s = pack.states?.[stateId];
    if (!stateId || !s) return;
    const pencil = row.querySelector<HTMLElement>('span[data-col="kingdom"].icon-pencil');
    if (!pencil) return;
    const hasSheet = isFate ? Boolean(s.fateKingdom) : Boolean(s.kingdom);
    pencil.classList.toggle("inactive", !hasSheet);
    pencil.dataset.tip = isFate
      ? s.fateKingdom
        ? t("Edit kingdom sheet (FATE): {{name}}", { name: s.fateKingdom.name })
        : t("Create kingdom sheet (FATE)")
      : s.kingdom
        ? t("Edit kingdom sheet: {{name}}", { name: s.kingdom.name })
        : t("Create kingdom sheet (Pathfinder 2e Kingmaker)");
  });
}

function renderHeader(sheet: KingdomSheetData | undefined, state: State): void {
  const badges = sheet
    ? [
        t("Level {{level}}", { level: sheet.level }),
        t("XP {{xp}}", { xp: sheet.xp }),
        t("Size {{size}} ({{nation}})", { size: Kingdom.size(state.i), nation: Kingdom.tier(state.i).nation }),
        t("Control DC {{dc}}", { dc: Kingdom.controlDc(state.i) }),
        sheet.unrest >= 10
          ? `<span class="ksBadge warn">${t("Unrest {{unrest}}", { unrest: sheet.unrest })}</span>`
          : t("Unrest {{unrest}}", { unrest: sheet.unrest })
      ]
    : [t("No kingdom sheet")];
  ensureEl("ksHeader").innerHTML = `<div class="ksHeader">
    <div class="ksTitle">
      <span class="ksName">${escapeHtml(sheet?.name ?? state.name)}</span>
      <span class="ksFullName">${escapeHtml(state.fullName || "")}</span>
    </div>
    <div class="ksBadges">${badges.map(badge => `<span class="ksBadge">${badge}</span>`).join("")}${renderRuleSystemPill("pathfinder")}</div>
  </div>`;
}

// --- creation ---

function renderCreation(state: State): string {
  const { sheet: suggestion } = Kingdom.suggest(state.i);
  return `<div>
    <div class="ksFoundBar">
      <label>${t("Kingdom name")}<input id="kingdomSheetName" value="${escapeHtml(suggestion.name ?? state.name)}" /></label>
      <button id="kingdomSheetCreate">${t("Found Kingdom")}</button>
    </div>
    <p class="ksMuted">${t("The kingdom is founded from the map's suggestions — charter, government, heartland and abilities can be adjusted in the Overview tab.")}</p>
  </div>`;
}

// --- tabs ---

function renderTab(sheet: KingdomSheetData, state: State): string {
  switch (activeTab) {
    case "overview":
      return renderOverview(sheet, state);
    case "territory":
      return renderTerritory(sheet, state);
    case "settlements":
      return renderSettlements(sheet, state);
  }
}

function renderOverview(sheet: KingdomSheetData, state: State): string {
  const stateId = state.i;
  const identitySelect = (
    kind: "charter" | "government" | "heartland" | "fameInfamy",
    label: string,
    options: [string, string][],
    selected: string
  ): string =>
    `<label>${t(label)}<select class="ksIdentitySelect" data-kind="${kind}">${options
      .map(([value, text]) => `<option value="${value}" ${value === selected ? "selected" : ""}>${text}</option>`)
      .join("")}</select></label>`;

  const identity = `<div class="ksIdentity">
    ${identitySelect(
      "charter",
      "Charter",
      (Object.keys(CHARTERS) as CharterId[]).map(id => [id, CHARTERS[id].name]),
      sheet.charter ?? "open"
    )}
    ${identitySelect(
      "government",
      "Government",
      (Object.keys(GOVERNMENTS) as GovernmentId[]).map(id => [id, GOVERNMENTS[id].name]),
      sheet.government ?? "feudalism"
    )}
    ${identitySelect(
      "heartland",
      "Heartland",
      (Object.keys(HEARTLANDS) as HeartlandId[]).map(id => [id, HEARTLANDS[id].name]),
      sheet.heartland ?? "plain"
    )}
    ${identitySelect(
      "fameInfamy",
      "Reputation",
      [
        ["fame", t("Fame")],
        ["infamy", t("Infamy")]
      ],
      sheet.fameInfamy
    )}
  </div>`;

  const abilities = (Object.keys(ABILITY_LABELS) as (keyof typeof ABILITY_LABELS)[])
    .map(ability => {
      const ruin = sheet.ruins[ABILITY_RUINS[ability]];
      const score = sheet.abilities[ability];
      return `<tr><td>${t(ABILITY_LABELS[ability])}</td><td>${score}</td><td>${score >= 10 ? "+" : ""}${Math.floor((score - 10) / 2)}</td><td>${
        ruin.penalty ? `−${ruin.penalty}` : "—"
      }</td></tr>`;
    })
    .join("");
  const personnel = (Object.keys(LEADERSHIP_ROLES) as (keyof typeof LEADERSHIP_ROLES)[])
    .map(role => {
      const leader = sheet.leaders[role];
      const roleDef = LEADERSHIP_ROLES[role];
      return `<tr><td>${roleDef.name}</td><td>${t(ABILITY_LABELS[roleDef.ability])}</td><td>${
        leader?.invested ? "✓" : "—"
      }</td><td>${escapeHtml(leader?.name || "—")}</td></tr>`;
    })
    .join("");

  const storage = Kingdom.storage(stateId);
  const treasuryRows = (Object.keys(COMMODITY_LABELS) as Commodity[])
    .map(
      commodity => `<tr>
        <td>${t(COMMODITY_LABELS[commodity])}</td>
        <td><input class="ksNumber ksNumberInput" data-field="commodity" data-commodity="${commodity}" type="number" min="0" max="${storage}" step="1" value="${sheet.commodities[commodity]}" /></td>
        <td class="ksMuted">/ ${storage}</td>
      </tr>`
    )
    .join("");
  const treasury = `<div class="ksCard">
    <div class="ksCardTitle">${t("Treasury")}</div>
    <table class="ksTable">
      <colgroup><col style="width: 42%" /><col style="width: 30%" /><col style="width: 28%" /></colgroup>
      <thead><tr><th>${t("Stock")}</th><th>${t("Amount")}</th><th>${t("Cap")}</th></tr></thead>
      <tbody>
        <tr>
          <td>${t("Resource Points")}</td>
          <td><input class="ksNumber ksNumberInput" data-field="rp" type="number" min="0" step="1" value="${sheet.rp}" /></td>
          <td class="ksMuted">—</td>
        </tr>
        ${treasuryRows}
      </tbody>
    </table>
  </div>`;

  const income = Kingdom.income(stateId);
  const incomeRows = (Object.keys(COMMODITY_LABELS) as Commodity[])
    .map(commodity => {
      const entry = income.commodities[commodity];
      return `<tr>
        <td>${t(COMMODITY_LABELS[commodity])}</td>
        <td>${entry.perTurn}</td>
        <td class="ksMuted">${entry.potential}</td>
        <td class="ksMuted">${entry.storage}</td>
      </tr>`;
    })
    .join("");
  const consumptionAfterFarmland = Math.max(0, income.consumption - income.foodOffset);
  const incomeCard = `<div class="ksCard">
    <div class="ksCardTitle">${t("Income per turn")}</div>
    <table class="ksTable">
      <colgroup><col style="width: 34%" /><col style="width: 26%" /><col style="width: 20%" /><col style="width: 20%" /></colgroup>
      <thead><tr><th>${t("Resource")}</th><th>${t("Per turn")}</th><th>${t("Potential")}</th><th>${t("Storage")}</th></tr></thead>
      <tbody>
        <tr>
          <td>${t("Resource Points")}</td>
          <td>${income.rp.count}×${income.rp.die} <span class="ksMuted">(≈${Math.round(income.rp.expected)})</span></td>
          <td class="ksMuted">—</td>
          <td class="ksMuted">—</td>
        </tr>
        ${incomeRows}
      </tbody>
    </table>
    <p class="ksMuted">${t("Consumption: {{consumption}} → {{after}} after Farmland ({{offset}} offset)", {
      consumption: income.consumption,
      after: consumptionAfterFarmland,
      offset: income.foodOffset
    })}</p>
  </div>`;

  const ruins = (Object.keys(sheet.ruins) as RuinKind[])
    .map(kind => {
      const ruin = sheet.ruins[kind];
      const label = kind[0].toUpperCase() + kind.slice(1);
      return `<tr>
        <td>${label}</td>
        <td><input class="ksNumber ksNumberInput" data-field="ruinPoints" data-ruin="${kind}" type="number" min="0" step="1" value="${ruin.points}" /></td>
        <td class="ksMuted">/ ${ruin.threshold}</td>
        <td><input class="ksNumber ksNumberInput" data-field="ruinPenalty" data-ruin="${kind}" type="number" min="0" step="1" value="${ruin.penalty}" /></td>
      </tr>`;
    })
    .join("");
  const unrestPenalty =
    sheet.unrest >= 15 ? 4 : sheet.unrest >= 10 ? 3 : sheet.unrest >= 5 ? 2 : sheet.unrest >= 1 ? 1 : 0;
  const condition = `<div class="ksCard">
    <div class="ksCardTitle">${t("Condition")}</div>
    <table class="ksTable">
      <colgroup><col style="width: 26%" /><col style="width: 22%" /><col style="width: 22%" /><col style="width: 30%" /></colgroup>
      <thead><tr><th>${t("Condition")}</th><th>${t("Points")}</th><th>${t("Threshold / penalty")}</th><th>${t("Effect")}</th></tr></thead>
      <tbody>
        <tr>
          <td>${t("Unrest")}</td>
          <td><input class="ksNumber ksNumberInput" data-field="unrest" type="number" min="0" step="1" value="${sheet.unrest}" /></td>
          <td>—</td>
          <td class="ksMuted">${t("Status −{{penalty}} on kingdom checks", { penalty: unrestPenalty })}</td>
        </tr>
        ${ruins}
        <tr>
          <td>${sheet.fameInfamy === "fame" ? t("Fame") : t("Infamy")}</td>
          <td><input class="ksNumber ksNumberInput" data-field="fame" type="number" min="0" max="3" step="1" value="${sheet.famePoints}" /></td>
          <td class="ksMuted">/ 3</td>
          <td class="ksMuted">${t("Rerolls and staving off anarchy")}</td>
        </tr>
      </tbody>
    </table>
  </div>`;

  const skills = (Object.keys(KINGDOM_SKILLS) as KingdomSkill[])
    .map(skill => {
      const rank = sheet.proficiencies[skill];
      const mod = Kingdom.skillModifier(sheet, skill);
      return `<tr>
        <td>${t(SKILL_LABELS[skill])}</td>
        <td>${t(ABILITY_LABELS[KINGDOM_SKILLS[skill].ability])}</td>
        <td><select class="ksRankSelect" data-skill="${skill}">
          <option value="untrained" ${rank ? "" : "selected"}>${t("Untrained")}</option>
          <option value="trained" ${rank ? "selected" : ""}>${t("Trained")}</option>
        </select></td>
        <td>${mod >= 0 ? "+" : ""}${mod}</td>
      </tr>`;
    })
    .join("");

  const featRows = sheet.feats
    .map(featId => {
      const feat = KINGDOM_FEATS.find(candidate => candidate.id === featId);
      const name = feat?.name ?? featId;
      const info = feat
        ? `${t("Level {{level}}", { level: feat.level })}${feat.prerequisites !== "—" ? ` · ${feat.prerequisites}` : ""} — ${feat.text}`
        : featId;
      return `<tr><td>${escapeHtml(name)}</td><td class="ksWrap">${escapeHtml(info)}</td><td><button type="button" class="ksRemove" data-feat-remove="${featId}" data-tip="${t(
        "Remove feat"
      )}">✕</button></td></tr>`;
    })
    .join("");
  const repeatable = new Set(["kingdomAssurance", "skillTraining"]);
  const available = KINGDOM_FEATS.filter(
    feat => (repeatable.has(feat.id) || !sheet.feats.includes(feat.id)) && feat.level <= sheet.level
  );
  const featAdd = available.length
    ? `<div class="ksFeatAdd">
        <select id="kingdomSheetFeatSelect">${available
          .map(
            feat =>
              `<option value="${feat.id}">${escapeHtml(feat.name)} (${t("level {{level}}", { level: feat.level })})</option>`
          )
          .join("")}</select>
        <button id="kingdomSheetFeatAdd">${t("Add")}</button>
      </div>`
    : "";

  return `
    ${identity}
    <div class="ksGrid">
      <div class="ksCard">
        <div class="ksCardTitle">${t("Ability scores")}</div>
        <table class="ksTable">
          <colgroup><col style="width: 40%" /><col style="width: 20%" /><col style="width: 20%" /><col style="width: 20%" /></colgroup>
          <thead><tr><th>${t("Ability")}</th><th>${t("Score")}</th><th>${t("Mod")}</th><th>${t("Ruin")}</th></tr></thead>
          <tbody>${abilities}</tbody>
        </table>
      </div>
      <div class="ksCard">
        <div class="ksCardTitle">${t("Personnel")}</div>
        <table class="ksTable">
          <colgroup><col style="width: 32%" /><col style="width: 24%" /><col style="width: 16%" /><col style="width: 28%" /></colgroup>
          <thead><tr><th>${t("Role")}</th><th>${t("Key ability")}</th><th>${t("Invested")}</th><th>${t("Leader")}</th></tr></thead>
          <tbody>${personnel}</tbody>
        </table>
      </div>
    </div>
    <div class="ksGrid">
      ${treasury}
      ${incomeCard}
    </div>
    ${condition}
    <div class="ksCard">
      <div class="ksCardTitle">${t("Kingdom skills")}</div>
      <table class="ksTable">
        <colgroup><col style="width: 32%" /><col style="width: 22%" /><col style="width: 28%" /><col style="width: 18%" /></colgroup>
        <thead><tr><th>${t("Skill")}</th><th>${t("Ability")}</th><th>${t("Rank")}</th><th>${t("Mod")}</th></tr></thead>
        <tbody>${skills}</tbody>
      </table>
    </div>
    <div class="ksCard">
      <div class="ksCardTitle">${t("Kingdom feats")}</div>
      ${
        featRows
          ? `<table class="ksTable">
        <colgroup><col style="width: 22%" /><col style="width: 74%" /><col style="width: 4%" /></colgroup>
        <thead><tr><th>${t("Feat")}</th><th>${t("Info")}</th><th></th></tr></thead>
        <tbody>${featRows}</tbody>
      </table>`
          : `<p class="ksEmpty">${t("No feats taken yet.")}</p>`
      }
      ${featAdd}
    </div>`;
}

function renderTerritory(sheet: KingdomSheetData, state: State): string {
  const stateId = state.i;
  const provinces = territoryOf(stateId);
  const rows = provinces
    .map(province => {
      const stored = sheet.provinces[province.id];
      const terrainRp = TERRAIN_RP_COST[province.terrain];
      const deposits = (province.deposits ?? [])
        .map(deposit => {
          const yieldAmount = province.feature === "resource" ? 2 : 1;
          if (deposit.commodity === "food") return `${t("Food")} (${t("farmland")})`;
          const label = t(COMMODITY_LABELS[deposit.commodity as Commodity] ?? deposit.commodity);
          return `${label} ×${yieldAmount}`;
        })
        .join(", ");
      return `<tr>
        <td>${escapeHtml(province.name ?? province.id)}</td>
        <td>${province.terrain} <span class="ksMuted">(${t("{{rp}} RP to build", { rp: terrainRp })})</span></td>
        <td>${province.hasRiver ? "≈" : ""}${province.hasLake ? "◉" : ""}</td>
        <td>${province.featureLabel ? t(province.featureLabel) : "—"}</td>
        <td>${province.cleared ? "✓" : t("hostile")}</td>
        <td>${deposits || "—"}</td>
        <td>${stored?.improvements?.length ? escapeHtml(stored.improvements.join(", ")) : "—"}</td>
      </tr>`;
    })
    .join("");
  return `<div>
    <h3>${t("Territory — {{count}} provinces", { count: Kingdom.size(stateId) })}</h3>
    <table class="ksTable">
      <colgroup><col style="width: 18%" /><col style="width: 19%" /><col style="width: 7%" /><col style="width: 17%" /><col style="width: 9%" /><col style="width: 18%" /><col style="width: 12%" /></colgroup>
      <thead><tr><th>${t("Province")}</th><th>${t("Terrain")}</th><th>${t("Water")}</th><th>${t("Feature")}</th><th>${t("Cleared")}</th><th>${t(
        "Commodities"
      )}</th><th>${t("Improvements")}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="ksMuted">${t("Size tracks the kingdom's provinces: {{size}} ({{nation}})", {
      size: Kingdom.size(stateId),
      nation: Kingdom.tier(stateId).nation
    })}</p>
  </div>`;
}

function renderSettlements(sheet: KingdomSheetData, state: State): string {
  const minLevel: Record<string, number> = { village: 1, town: 3, city: 9, metropolis: 15 };
  const rows = Kingdom.settlementsOf(state.i)
    .map(settlement => {
      const gate = minLevel[settlement.type];
      return `<tr>
        <td>${escapeHtml(settlement.name)}${settlement.capital ? ` ★` : ""}</td>
        <td>${t(settlement.type[0].toUpperCase() + settlement.type.slice(1))}</td>
        <td>${settlement.people.toLocaleString()}</td>
        <td>${settlement.consumption}</td>
        <td class="${sheet.level >= gate ? "" : "ksMuted"}">${t("kingdom level {{min}}", { min: gate })}</td>
      </tr>`;
    })
    .join("");
  return `<div>
    <h3>${t("Settlements")}</h3>
    <table class="ksTable">
      <colgroup><col style="width: 30%" /><col style="width: 16%" /><col style="width: 22%" /><col style="width: 16%" /><col style="width: 16%" /></colgroup>
      <thead><tr><th>${t("Name")}</th><th>${t("Type")}</th><th>${t("Population")}</th><th>${t("Consumption")}</th><th>${t("Growth gate")}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="ksMuted">${t("Urban Grids and structures arrive with settlement building (Phase 5).")}</p>
  </div>`;
}
