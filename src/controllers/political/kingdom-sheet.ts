// Kingdom Sheet dialog: a PF2e Kingmaker "character sheet" for a state.
// Phase 3 scope: creation from FMG suggestions + read-only Overview/Status/Territory/Settlements tabs.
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
import { getArea } from "@/model/units";
import type { CharterId, GovernmentId, HeartlandId, KingdomSheet as KingdomSheetData } from "@/types/kingdom";
import { Dialog } from "@/ui/dialog/dialog";
import { escapeHtml } from "@/utils";
import { t } from "@/utils/i18n";
import { ensureEl } from "@/utils/node-utils";
import { rn } from "@/utils/number-utils";

const DIALOG_ID = "kingdomSheetDialog";
const TABS = [
  { id: "overview", label: "Overview", icon: "icon-user-md" },
  { id: "status", label: "Status", icon: "icon-heart-empty" },
  { id: "territory", label: "Territory", icon: "icon-map-o" },
  { id: "settlements", label: "Settlements", icon: "icon-home" }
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
    width: "64em",
    resizable: true,
    position: { my: "center center", at: "center center", of: "svg" },
    onClose: close
  });
  ensureEl(DIALOG_ID).addEventListener("click", onClick);
  render();
}

function close(): void {
  Dialog.destroy(DIALOG_ID);
  currentStateId = null;
}

function onClick(event: MouseEvent): void {
  const target = event.target as HTMLElement;
  const tab = target.closest<HTMLElement>("[data-tab]");
  if (tab) {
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
  }
}

function createSheet(): void {
  const root = ensureEl(DIALOG_ID);
  const value = (id: string): string => root.querySelector<HTMLInputElement>(`#${id}`)?.value ?? "";
  const sheet = Kingdom.create(currentStateId!, {
    name: value("kingdomSheetName").trim() || undefined,
    charter: value("kingdomSheetCharter") as CharterId,
    government: value("kingdomSheetGovernment") as GovernmentId,
    heartland: value("kingdomSheetHeartland") as HeartlandId,
    fameInfamy: value("kingdomSheetFame") as "fame" | "infamy"
  });
  activeTab = "overview";
  updateHeader(sheet);
  render();
}

function shell(state: State): string {
  return `<div id="${DIALOG_ID}" class="dialog" data-state-id="${state.i}">
    <style>
      #kingdomSheetDialog { font-size: 1.2em; }
      #kingdomSheetDialog .kingdomHeader { display: flex; flex-wrap: wrap; gap: .4em 1em; align-items: baseline; margin-bottom: .4em; }
      #kingdomSheetDialog .kingdomBadges { display: flex; flex-wrap: wrap; gap: .4em; }
      #kingdomSheetDialog .badge { border: 1px solid var(--dark-outline); border-radius: .5em; padding: .05em .6em; font-size: .9em; }
      #kingdomSheetDialog .kingdomTabs { display: flex; gap: .2em; border-bottom: 1px solid var(--dark-outline); margin-bottom: .6em; }
      #kingdomSheetDialog .kingdomTabs > button { border: none; background: none; padding: .3em .9em; cursor: pointer; }
      #kingdomSheetDialog .kingdomTabs > button.active { font-weight: bold; border-bottom: 2px solid var(--state-focused); }
      #kingdomSheetDialog table { width: 100%; border-collapse: collapse; }
      #kingdomSheetDialog th, #kingdomSheetDialog td { text-align: left; padding: .15em .5em; border-bottom: 1px solid var(--light-outline); }
      #kingdomSheetDialog .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: .8em; }
      #kingdomSheetDialog .hint { font-size: .85em; opacity: .7; }
      #kingdomSheetDialog .creationOptions { display: grid; grid-template-columns: 1fr 1fr; gap: .5em 1em; margin: .6em 0; }
      #kingdomSheetDialog .creationOptions label { display: flex; flex-direction: column; font-size: .9em; gap: .2em; }
      #kingdomSheetDialog .kingdomFooter { display: flex; gap: .5em; justify-content: flex-end; margin-top: .8em; }
      #kingdomSheetDialog .inactive { opacity: .4; }
    </style>
    <div id="kingdomSheetHeader"></div>
    <div class="kingdomTabs">
      ${TABS.map(tab => `<button data-tab="${tab.id}"><i class="${tab.icon}"></i> ${t(tab.label)}</button>`).join("")}
    </div>
    <div id="kingdomSheetBody"></div>
    <div id="kingdomSheetFooter" class="kingdomFooter"></div>
  </div>`;
}

function currentState(): State {
  return pack.states[currentStateId!];
}

function currentSheet(): KingdomSheetData | undefined {
  return Kingdom.get(currentStateId!);
}

function updateHeader(sheet: KingdomSheetData | undefined): void {
  const state = currentState();
  const badges = sheet
    ? [
        t("Level {{level}}", { level: sheet.level }),
        t("XP {{xp}}", { xp: sheet.xp }),
        t("Size {{size}} ({{nation}})", { size: Kingdom.size(state.i), nation: Kingdom.tier(state.i).nation }),
        t("Control DC {{dc}}", { dc: Kingdom.controlDc(state.i) }),
        t("Unrest {{unrest}}", { unrest: sheet.unrest })
      ]
    : [t("No kingdom sheet")];
  ensureEl("kingdomSheetHeader").innerHTML = `<div class="kingdomHeader">
      <b style="color: ${state.color ?? ""}">${escapeHtml(sheet?.name ?? state.name)}</b>
      <span class="hint">${escapeHtml(state.fullName || state.name)}</span>
      <div class="kingdomBadges">${badges.map(badge => `<span class="badge">${badge}</span>`).join("")}</div>
    </div>`;
}

function render(): void {
  const sheet = currentSheet();
  const state = currentState();
  updateHeader(sheet);
  const tabsEl = ensureEl(DIALOG_ID).querySelector(".kingdomTabs")!;
  tabsEl.querySelectorAll("button").forEach(button => {
    button.classList.toggle("active", button.dataset.tab === activeTab);
  });
  ensureEl("kingdomSheetBody").innerHTML = sheet ? renderTab(sheet, state) : renderCreation(state);
  ensureEl("kingdomSheetFooter").innerHTML = sheet
    ? `<button id="kingdomSheetSync" data-tip="${t("Re-derive territory and relations from the map")}">${t("Sync from map")}</button>
       <button id="kingdomSheetRemove" data-tip="${t("Remove the kingdom sheet from this state")}">${t("Remove sheet")}</button>`
    : "";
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
    <div class="creationOptions">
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
    <table>
      <thead><tr><th>${t("Ability")}</th><th>${t("Suggested free boosts from the map")}</th><th>${t("Measure")}</th></tr></thead>
      <tbody>${(Object.keys(hints) as (keyof typeof hints)[]).map(hintRow).join("")}</tbody>
    </table>
    <p class="hint">${t("Ability scores start at 10; the charter, government and heartland apply their boosts and flaws. Pick the free boosts in the Overview tab later.")}</p>
    <div class="kingdomFooter"><button id="kingdomSheetCreate">${t("Found kingdom")}</button></div>
  </div>`;
}

// --- tabs ---

function renderTab(sheet: KingdomSheetData, state: State): string {
  switch (activeTab) {
    case "overview":
      return renderOverview(sheet);
    case "status":
      return renderStatus(sheet, state);
    case "territory":
      return renderTerritory(sheet, state);
    case "settlements":
      return renderSettlements(state);
  }
}

function renderOverview(sheet: KingdomSheetData): string {
  const abilities = (Object.keys(ABILITY_LABELS) as (keyof typeof ABILITY_LABELS)[])
    .map(ability => {
      const ruin = sheet.ruins[ABILITY_RUINS[ability]];
      const score = sheet.abilities[ability];
      return `<tr><td>${t(ABILITY_LABELS[ability])}</td><td>${score}</td><td>${score >= 10 ? "+" : ""}${Math.floor((score - 10) / 2)}</td><td>${
        ruin.penalty ? `Ruin −${ruin.penalty}` : "—"
      }</td></tr>`;
    })
    .join("");
  const skills = (Object.keys(KINGDOM_SKILLS) as (keyof typeof KINGDOM_SKILLS)[])
    .map(skill => {
      const rank = sheet.proficiencies[skill];
      const mod = Kingdom.skillModifier(sheet, skill);
      return `<tr class="${rank ? "" : "inactive"}"><td>${t(SKILL_LABELS[skill])}</td><td>${t(ABILITY_LABELS[KINGDOM_SKILLS[skill].ability])}</td><td>${
        rank ?? "—"
      }</td><td>${mod >= 0 ? "+" : ""}${mod}</td></tr>`;
    })
    .join("");
  const leaders = (Object.keys(LEADERSHIP_ROLES) as (keyof typeof LEADERSHIP_ROLES)[])
    .map(role => {
      const leader = sheet.leaders[role];
      const roleDef = LEADERSHIP_ROLES[role];
      return `<tr class="${leader?.invested ? "✓" : "inactive"}"><td>${roleDef.name}</td><td>${t(ABILITY_LABELS[roleDef.ability])}</td><td>${
        leader?.invested ? "✓" : "—"
      }</td><td>${escapeHtml(leader?.name || "—")}</td></tr>`;
    })
    .join("");
  const feats = sheet.feats.map(featId => KINGDOM_FEATS.find(feat => feat.id === featId)?.name ?? featId).join(", ");
  return `<div class="grid2">
    <div>
      <h4>${t("Ability scores")}</h4>
      <table><thead><tr><th>${t("Ability")}</th><th>${t("Score")}</th><th>${t("Mod")}</th><th>${t("Ruin")}</th></tr></thead><tbody>${abilities}</tbody></table>
      <h4>${t("Leadership roles")}</h4>
      <table><thead><tr><th>${t("Role")}</th><th>${t("Key ability")}</th><th>${t("Invested")}</th><th>${t("Leader")}</th></tr></thead><tbody>${leaders}</tbody></table>
    </div>
    <div>
      <h4>${t("Kingdom skills")}</h4>
      <table><thead><tr><th>${t("Skill")}</th><th>${t("Ability")}</th><th>${t("Rank")}</th><th>${t("Mod")}</th></tr></thead><tbody>${skills}</tbody></table>
      <h4>${t("Charter, government, heartland")}</h4>
      <p>${CHARTERS[sheet.charter ?? "open"].name} · ${GOVERNMENTS[sheet.government ?? "feudalism"].name} · ${HEARTLANDS[sheet.heartland ?? "plain"].name}</p>
      <h4>${t("Kingdom feats")}</h4>
      <p>${escapeHtml(feats) || "—"}</p>
    </div>
  </div>`;
}

function renderStatus(sheet: KingdomSheetData, state: State): string {
  const dice = Kingdom.resourceDice(state.i);
  const ruins = (Object.keys(sheet.ruins) as (keyof typeof sheet.ruins)[])
    .map(kind => {
      const ruin = sheet.ruins[kind];
      return `<tr><td class="${ruin.penalty ? "" : "inactive"}">${kind[0].toUpperCase() + kind.slice(1)}</td><td>${ruin.points} / ${ruin.threshold}</td><td>${
        ruin.penalty ? `−${ruin.penalty}` : "—"
      }</td></tr>`;
    })
    .join("");
  const commodities = (Object.keys(COMMODITY_LABELS) as (keyof typeof COMMODITY_LABELS)[])
    .map(
      commodity =>
        `<tr><td>${t(COMMODITY_LABELS[commodity])}</td><td>${sheet.commodities[commodity]} / ${Kingdom.storage(state.i)}</td></tr>`
    )
    .join("");
  const settlements = Kingdom.settlementsOf(state.i);
  return `<div class="grid2">
    <div>
      <h4>${t("Resources")}</h4>
      <p>${t("Resource Dice: {{count}}×{{die}} — RP: {{rp}}", { count: dice.count, die: dice.die, rp: sheet.rp })}<br/>
      <span class="hint">${t(
        "Bonus dice {{bonus}}, penalty dice {{penalty}}; unspent RP converts to XP (max 120/turn)",
        {
          bonus: sheet.bonusDice,
          penalty: sheet.penaltyDice
        }
      )}</span></p>
      <h4>${t("Unrest")}</h4>
      <p>${sheet.unrest} <span class="hint">(${t("status penalty −{{penalty}} on all kingdom checks", { penalty: Math.abs(unrestPenaltyDisplay(sheet)) })}${
        sheet.unrest >= 20 ? ` — ${t("ANARCHY")}` : ""
      })</span></p>
      <h4>${t("Fame / Infamy")}</h4>
      <p>${sheet.fameInfamy === "fame" ? t("Fame") : t("Infamy")}: ${sheet.famePoints} / 3</p>
      <h4>${t("Consumption")}</h4>
      <p>${Kingdom.consumption(state.i)} <span class="hint">${t("settlements: {{list}}", {
        list: settlements.map(settlement => `${settlement.name} (${settlement.consumption})`).join(", ") || "—"
      })}</span></p>
    </div>
    <div>
      <h4>${t("Ruins")}</h4>
      <table><thead><tr><th>${t("Ruin")}</th><th>${t("Points / threshold")}</th><th>${t("Penalty")}</th></tr></thead><tbody>${ruins}</tbody></table>
      <h4>${t("Commodities")}</h4>
      <table><tbody>${commodities}</tbody></table>
    </div>
  </div>`;
}

function unrestPenaltyDisplay(sheet: KingdomSheet): number {
  if (sheet.unrest >= 15) return 4;
  if (sheet.unrest >= 10) return 3;
  if (sheet.unrest >= 5) return 2;
  if (sheet.unrest >= 1) return 1;
  return 0;
}

function renderTerritory(sheet: KingdomSheetData, state: State): string {
  const hexes = territoryOf(state.i);
  const rows = hexes
    .map(hex => {
      const stored = sheet.hexes[hex.id];
      const terrainRp = TERRAIN_RP_COST[hex.terrain];
      return `<tr>
        <td>${escapeHtml(hex.name ?? hex.id)}</td>
        <td>${hex.terrain} <span class="hint">(${t("{{rp}} RP to build", { rp: terrainRp })})</span></td>
        <td>${hex.hasRiver ? "≈" : ""}${hex.hasLake ? "◉" : ""}</td>
        <td>${hex.featureLabel ? t(hex.featureLabel) : "—"}</td>
        <td>${hex.cleared ? "✓" : t("hostile")}</td>
        <td>${stored?.improvements?.length ? stored.improvements.join(", ") : "—"}</td>
      </tr>`;
    })
    .join("");
  return `<div>
    <h4>${t("Territory — {{count}} kingdom hexes (provinces)", { count: hexes.length })}</h4>
    <table>
      <thead><tr><th>${t("Hex")}</th><th>${t("Terrain")}</th><th>${t("Water")}</th><th>${t("Feature")}</th><th>${t("Cleared")}</th><th>${t("Improvements")}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="hint">${t(
      "Size is derived from the state's area: {{area}} ÷ {{hexArea}} per 12-mile hex ≈ {{size}} hexes",
      {
        area: rn(Number((getAreaOf(state) || 0).toFixed(1)), 1),
        hexArea: rn(Kingdom.hexArea(), 1),
        size: Kingdom.size(state.i)
      }
    )}</p>
  </div>`;
}

function getAreaOf(state: State): number {
  return getArea(state.area ?? 0);
}

function renderSettlements(state: State): string {
  const rows = Kingdom.settlementsOf(state.i)
    .map(settlement => {
      const minLevel = { village: 1, town: 3, city: 9, metropolis: 15 }[settlement.type];
      const unlocked = (currentSheet()?.level ?? 1) >= minLevel;
      return `<tr>
        <td>${escapeHtml(settlement.name)}${settlement.capital ? ` ★` : ""}</td>
        <td>${t(settlement.type[0].toUpperCase() + settlement.type.slice(1))}</td>
        <td>${settlement.people.toLocaleString()}</td>
        <td>${settlement.consumption}</td>
        <td class="${unlocked ? "" : "inactive"}">${t("kingdom level {{min}}", { min: minLevel })}</td>
      </tr>`;
    })
    .join("");
  return `<div>
    <h4>${t("Settlements")}</h4>
    <table>
      <thead><tr><th>${t("Name")}</th><th>${t("Type")}</th><th>${t("Population")}</th><th>${t("Consumption")}</th><th>${t("Growth gate")}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="hint">${t("Urban Grids and structures arrive with settlement building (Phase 5).")}</p>
  </div>`;
}
