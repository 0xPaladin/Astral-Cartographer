// Kingdom Sheet dialog: a PF2e Kingmaker "character sheet" for a state.
// Overview (identity, status, abilities, leaders, skills, feats), Territory and Settlements tabs.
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
import { Kingdom } from "@/model/political/kingdom";
import { territoryOf } from "@/model/political/kingdom-seed";
import type { State } from "@/model/political/states-generator";
import type { CharterId, GovernmentId, HeartlandId, KingdomSheet as KingdomSheetData } from "@/types/kingdom";
import { Dialog } from "@/ui/dialog/dialog";
import { tip } from "@/ui/tooltips";
import { escapeHtml } from "@/utils";
import { t } from "@/utils/i18n";
import { ensureEl } from "@/utils/node-utils";
import { rn } from "@/utils/number-utils";

const DIALOG_ID = "kingdomSheetDialog";
const TABS = [
  { id: "overview", label: "Overview" },
  { id: "territory", label: "Territory" },
  { id: "settlements", label: "Settlements" }
] as const;
type TabId = (typeof TABS)[number]["id"];

let currentStateId: number | null = null;
let activeTab: TabId = "overview";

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
  render();
}

function close(): void {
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
  if (target.closest("#kingdomSheetCreate")) {
    createSheet();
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
  const target = event.target as HTMLSelectElement;
  if (target.classList.contains("ksIdentitySelect")) {
    const kind = target.dataset.kind as "charter" | "government" | "heartland" | "fameInfamy";
    Kingdom.setIdentity(currentStateId!, { [kind]: target.value });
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
  const value = (id: string): string => root.querySelector<HTMLInputElement>(`#${id}`)?.value ?? "";
  Kingdom.create(currentStateId!, {
    name: value("kingdomSheetName").trim() || undefined,
    charter: value("kingdomSheetCharter") as CharterId,
    government: value("kingdomSheetGovernment") as GovernmentId,
    heartland: value("kingdomSheetHeartland") as HeartlandId,
    fameInfamy: value("kingdomSheetFame") as "fame" | "infamy"
  });
  activeTab = "overview";
  render();
}

function shell(state: State): string {
  return `<div id="${DIALOG_ID}" class="dialog" data-state-id="${state.i}">
    <style>
      #${DIALOG_ID} { background-color: var(--bg-dialogs, #fafafa); }
      #${DIALOG_ID} .ksHeader { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.3em 0.9em; justify-content: space-between; border-bottom: 1px solid #d4d4d4; padding-bottom: 4px; }
      #${DIALOG_ID} .ksTitle { display: flex; align-items: baseline; gap: 0.5em; min-width: 0; }
      #${DIALOG_ID} .ksName { color: #000; font-weight: 700; font-size: 1.15em; white-space: nowrap; }
      #${DIALOG_ID} .ksFullName { opacity: 0.75; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      #${DIALOG_ID} .ksBadges { display: flex; flex-wrap: wrap; gap: 0.35em; justify-content: flex-end; }
      #${DIALOG_ID} .ksBadge { border: 1px solid #d4d4d4; border-radius: 1em; padding: 0 0.55em; background: #f7f7f7; font-size: 0.88em; white-space: nowrap; }
      #${DIALOG_ID} .ksBadge.warn { color: #8a5a00; border-color: #ffcc80; background: #fff3e0; }
      #${DIALOG_ID} .dialogTabs { display: flex; flex-wrap: wrap; gap: 4px; margin: 6px 0; }
      #${DIALOG_ID} .tabBtn { border: 1px solid #d4d4d4; background: #f7f7f7; padding: 2px 9px; cursor: pointer; }
      #${DIALOG_ID} .tabBtn.active { background: #e3e3e3; font-weight: bold; }
      #${DIALOG_ID} .ksPanels { overflow-y: auto; overflow-x: hidden; max-height: calc(85vh - 12em); min-height: 0; padding-right: 0.25em; scrollbar-gutter: stable; box-sizing: border-box; }
      #${DIALOG_ID} .ksIdentity { display: flex; flex-wrap: wrap; gap: 0.5em 1.4em; justify-content: space-between; margin: 0.45em 0; }
      #${DIALOG_ID} .ksIdentity label { display: flex; flex-direction: column; gap: 2px; font-size: 0.85em; min-width: 9em; }
      #${DIALOG_ID} .ksIdentity select { min-width: 0; }
      #${DIALOG_ID} .ksStatus { display: flex; flex-wrap: wrap; gap: 0.4em 1.6em; justify-content: space-between; border: 1px solid #d4d4d4; border-radius: 4px; background: #fafafa; padding: 4px 10px; margin: 0.45em 0; font-size: 0.92em; }
      #${DIALOG_ID} .ksStat { display: flex; flex-direction: column; min-width: 0; }
      #${DIALOG_ID} .ksStatLabel { font-size: 0.78em; opacity: 0.7; white-space: nowrap; }
      #${DIALOG_ID} .ksStatValue { white-space: nowrap; }
      #${DIALOG_ID} .ksGrid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; margin-top: 8px; }
      #${DIALOG_ID} .ksCard { border: 1px solid #d4d4d4; border-radius: 4px; padding: 6px 8px; background: #fff; overflow: hidden; }
      #${DIALOG_ID} .ksCardTitle { font-weight: bold; margin-bottom: 3px; }
      #${DIALOG_ID} .ksTable { width: 100%; border-collapse: collapse; table-layout: fixed; margin: 0.3em 0; }
      #${DIALOG_ID} .ksTable th, #${DIALOG_ID} .ksTable td { border-bottom: 1px solid #eee; padding: 2px 4px; text-align: left; vertical-align: middle; }
      #${DIALOG_ID} .ksTable th { font-weight: 600; font-size: 0.85em; opacity: 0.8; }
      #${DIALOG_ID} .ksTable select { width: 100%; max-width: none; min-width: 0; }
      #${DIALOG_ID} .ksMuted { opacity: 0.7; font-size: 0.9em; }
      #${DIALOG_ID} .ksEmpty { font-style: italic; opacity: 0.7; margin: 6px 0; }
      #${DIALOG_ID} .ksFeatAdd { display: flex; gap: 0.4em; align-items: center; margin-top: 4px; }
      #${DIALOG_ID} .ksFeatAdd select { flex: 1 1 auto; min-width: 0; }
      #${DIALOG_ID} .ksRemove { border: 0; background: none; cursor: pointer; color: #b71c1c; padding: 0 0.25em; font-weight: bold; }
      #${DIALOG_ID} .ksFooter { display: flex; gap: 0.5em; justify-content: flex-end; margin-top: 8px; }
      #${DIALOG_ID} .ksWarn { color: #8a5a00; }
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
  const sheet = currentSheet();
  const state = currentState();
  const root = ensureEl(DIALOG_ID);
  renderHeader(sheet, state);
  const tabs = root.querySelector(".dialogTabs")!;
  tabs.style.display = sheet ? "" : "none";
  tabs.querySelectorAll(".tabBtn").forEach(button => {
    button.classList.toggle("active", button.dataset.tab === activeTab);
  });
  ensureEl("ksBody").innerHTML = sheet ? renderTab(sheet, state) : renderCreation(state);
  ensureEl("ksFooter").innerHTML = sheet
    ? `<button id="kingdomSheetSync" data-tip="${t("Re-derive territory and relations from the map")}">${t("Sync from map")}</button>
       <button id="kingdomSheetRemove" data-tip="${t("Remove the kingdom sheet from this state")}">${t("Remove sheet")}</button>`
    : "";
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
    <div class="ksBadges">${badges.map(badge => `<span class="ksBadge">${badge}</span>`).join("")}</div>
  </div>`;
}

// --- creation ---

function renderCreation(state: State): string {
  const { sheet: suggestion, hints, hexes, settlements } = Kingdom.suggest(state.i);
  const option = (values: [string, string][], selected: string): string =>
    values
      .map(([value, label]) => `<option value="${value}" ${value === selected ? "selected" : ""}>${label}</option>`)
      .join("");
  const hintRow = (ability: keyof typeof hints): string =>
    `<tr><td>${t(ABILITY_LABELS[ability])}</td><td>${hints[ability].label}</td><td>${rn(hints[ability].fraction * 100)}%</td></tr>`;

  return `<div>
    <p>${t(
      "Found a kingdom for this state, seeded from the map: {{hexes}} kingdom hexes (provinces), {{settlements}} settlements.",
      {
        hexes: hexes.length,
        settlements: settlements.length
      }
    )}</p>
    <div class="ksIdentity">
      <label>${t("Kingdom name")}<input id="kingdomSheetName" value="${escapeHtml(suggestion.name ?? state.name)}" /></label>
      <label>${t("Fame or Infamy")}
        <select id="kingdomSheetFame">
          <option value="fame" selected>${t("Fame")}</option>
          <option value="infamy">${t("Infamy")}</option>
        </select>
      </label>
      <label>${t("Charter")}<select id="kingdomSheetCharter">${option(
        (Object.keys(CHARTERS) as CharterId[]).map(id => [id, `${CHARTERS[id].name} — ${CHARTERS[id].text}`]),
        suggestion.charter ?? "open"
      )}</select></label>
      <label>${t("Government")}<select id="kingdomSheetGovernment">${option(
        (Object.keys(GOVERNMENTS) as GovernmentId[]).map(id => [id, GOVERNMENTS[id].name]),
        suggestion.government ?? "feudalism"
      )}</select></label>
      <label>${t("Heartland")}<select id="kingdomSheetHeartland">${option(
        (Object.keys(HEARTLANDS) as HeartlandId[]).map(id => [
          id,
          `${HEARTLANDS[id].name} (+${t(ABILITY_LABELS[HEARTLANDS[id].boost])})`
        ]),
        suggestion.heartland ?? "plain"
      )}</select></label>
    </div>
    <table class="ksTable">
      <thead><tr><th>${t("Ability")}</th><th>${t("Suggested free boosts from the map")}</th><th>${t("Measure")}</th></tr></thead>
      <tbody>${(Object.keys(hints) as (keyof typeof hints)[]).map(hintRow).join("")}</tbody>
    </table>
    <p class="ksMuted">${t("Ability scores start at 10; the charter, government and heartland apply their boosts and flaws. Pick the free boosts in the Overview tab later.")}</p>
    <div class="ksFooter"><button id="kingdomSheetCreate">${t("Found kingdom")}</button></div>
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

  const dice = Kingdom.resourceDice(state.i);
  const ruins = (Object.keys(sheet.ruins) as (keyof typeof sheet.ruins)[])
    .map(kind => {
      const ruin = sheet.ruins[kind];
      const label = kind[0].toUpperCase() + kind.slice(1);
      return `${label} ${ruin.points}/${ruin.threshold}${ruin.penalty ? ` (−${ruin.penalty})` : ""}`;
    })
    .join(" · ");
  const commodities = (Object.keys(COMMODITY_LABELS) as (keyof typeof COMMODITY_LABELS)[])
    .map(commodity => `${COMMODITY_LABELS[commodity]} ${sheet.commodities[commodity]}`)
    .join(" · ");
  const unrestPenalty =
    sheet.unrest >= 15 ? 4 : sheet.unrest >= 10 ? 3 : sheet.unrest >= 5 ? 2 : sheet.unrest >= 1 ? 1 : 0;
  const status = `<div class="ksStatus">
    <div class="ksStat"><span class="ksStatLabel">${t("Resource Dice")}</span><span class="ksStatValue">${dice.count}×${dice.die}</span></div>
    <div class="ksStat"><span class="ksStatLabel">${t("RP")}</span><span class="ksStatValue">${sheet.rp}</span></div>
    <div class="ksStat"><span class="ksStatLabel">${t("Unrest")}</span><span class="ksStatValue">${sheet.unrest}${
      unrestPenalty ? ` (−${unrestPenalty})` : ""
    }</span></div>
    <div class="ksStat"><span class="ksStatLabel">${t("Ruins")}</span><span class="ksStatValue">${ruins}</span></div>
    <div class="ksStat"><span class="ksStatLabel">${sheet.fameInfamy === "fame" ? t("Fame") : t("Infamy")}</span><span class="ksStatValue">${
      sheet.famePoints
    }</span></div>
    <div class="ksStat"><span class="ksStatLabel">${t("Consumption")}</span><span class="ksStatValue">${Kingdom.consumption(state.i)}</span></div>
    <div class="ksStat"><span class="ksStatLabel">${t("Commodities")}</span><span class="ksStatValue">${commodities}</span></div>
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
  const leaders = (Object.keys(LEADERSHIP_ROLES) as (keyof typeof LEADERSHIP_ROLES)[])
    .map(role => {
      const leader = sheet.leaders[role];
      const roleDef = LEADERSHIP_ROLES[role];
      return `<tr><td>${roleDef.name}</td><td>${t(ABILITY_LABELS[roleDef.ability])}</td><td>${
        leader?.invested ? "✓" : "—"
      }</td><td>${escapeHtml(leader?.name || "—")}</td></tr>`;
    })
    .join("");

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
      return `<tr><td>${escapeHtml(name)}</td><td>${escapeHtml(info)}</td><td style="width: 1.6em"><button type="button" class="ksRemove" data-feat-remove="${featId}" data-tip="${t(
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
    ${status}
    <div class="ksGrid">
      <div class="ksCard">
        <div class="ksCardTitle">${t("Ability scores")}</div>
        <table class="ksTable"><thead><tr><th>${t("Ability")}</th><th>${t("Score")}</th><th>${t("Mod")}</th><th>${t("Ruin")}</th></tr></thead><tbody>${abilities}</tbody></table>
      </div>
      <div class="ksCard">
        <div class="ksCardTitle">${t("Leadership roles")}</div>
        <table class="ksTable"><thead><tr><th>${t("Role")}</th><th>${t("Key ability")}</th><th>${t("Invested")}</th><th>${t(
          "Leader"
        )}</th></tr></thead><tbody>${leaders}</tbody></table>
      </div>
    </div>
    <div class="ksCard">
      <div class="ksCardTitle">${t("Kingdom skills")}</div>
      <table class="ksTable"><thead><tr><th>${t("Skill")}</th><th>${t("Ability")}</th><th style="width: 9em">${t("Rank")}</th><th>${t(
        "Mod"
      )}</th></tr></thead><tbody>${skills}</tbody></table>
    </div>
    <div class="ksCard">
      <div class="ksCardTitle">${t("Kingdom feats")}</div>
      ${
        featRows
          ? `<table class="ksTable"><thead><tr><th style="width: 16em">${t("Feat")}</th><th>${t("Info")}</th><th style="width: 1.6em"></th></tr></thead><tbody>${featRows}</tbody></table>`
          : `<p class="ksEmpty">${t("No feats taken yet.")}</p>`
      }
      ${featAdd}
    </div>`;
}

function renderTerritory(sheet: KingdomSheetData, state: State): string {
  const rows = territoryOf(state.i)
    .map(hex => {
      const stored = sheet.hexes[hex.id];
      const terrainRp = TERRAIN_RP_COST[hex.terrain];
      return `<tr>
        <td>${escapeHtml(hex.name ?? hex.id)}</td>
        <td>${hex.terrain} <span class="ksMuted">(${t("{{rp}} RP to build", { rp: terrainRp })})</span></td>
        <td>${hex.hasRiver ? "≈" : ""}${hex.hasLake ? "◉" : ""}</td>
        <td>${hex.featureLabel ? t(hex.featureLabel) : "—"}</td>
        <td>${hex.cleared ? "✓" : t("hostile")}</td>
        <td>${stored?.improvements?.length ? escapeHtml(stored.improvements.join(", ")) : "—"}</td>
      </tr>`;
    })
    .join("");
  return `<div>
    <h3>${t("Territory — {{count}} kingdom hexes (provinces)", { count: Kingdom.size(state.i) })}</h3>
    <table class="ksTable">
      <thead><tr><th>${t("Hex")}</th><th>${t("Terrain")}</th><th>${t("Water")}</th><th>${t("Feature")}</th><th>${t("Cleared")}</th><th>${t(
        "Improvements"
      )}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="ksMuted">${t("Size tracks the kingdom's provinces: {{size}} ({{nation}})", {
      size: Kingdom.size(state.i),
      nation: Kingdom.tier(state.i).nation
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
      <thead><tr><th>${t("Name")}</th><th>${t("Type")}</th><th>${t("Population")}</th><th>${t("Consumption")}</th><th>${t(
        "Growth gate"
      )}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="ksMuted">${t("Urban Grids and structures arrive with settlement building (Phase 5).")}</p>
  </div>`;
}
