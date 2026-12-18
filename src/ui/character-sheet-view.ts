// Shared compact Astral character sheet view & interactive chrome for sector and system dialogs.

import { ACTION_DEFS, ACTIONS, DICE } from "@/data/character-actions";
import { clampPowerTier, powerTierLabel, powerTierMax, powerTierReadsAs, tierPower } from "@/data/character-powers";
import { ALIGNMENTS, type Alignment } from "@/data/culture-traits";
import { HERO_ARCHETYPE_IDS, HERO_ARCHETYPES } from "@/data/hero-archetypes";
import { figureLevel } from "@/data/hero-vitals";
import { heroArchetypeLabel } from "@/data/settings/terms";
import { FateSheets } from "@/model/political/fate-sheets";
import type { CharacterAttributes, CharacterStatus, HeroCondition, HeroSheet } from "@/types/character";
import type { ActionId, Die } from "@/types/character-actions";
import type { FateSheet, RuleSystem } from "@/types/fate";
import type { HeroArchetypeId } from "@/types/living";
import type { Scheme } from "@/types/schemes";
import { fateSheetStyle, renderFateSheetBody } from "@/ui/fate-sheet-view";
import { renderRuleSystemPill, ruleSystemPillStyle } from "@/ui/rule-system-pill";
import { renderSchemeCard, schemeCardStyle } from "@/ui/schemes-card";
import { t } from "@/utils/i18n";
import { capitalize, escapeHtml } from "@/utils/string-utils";

export type CharacterSheetTab = "profile" | "relations" | "hero" | "villain";

export interface CharacterSheetIds {
  name: string;
  culture: string;
  birth: string;
  death: string;
  gender: string;
  powerTier: string;
  powerReadsAs: string;
  alignment: string;
  rerollTraits: string;
  traitsBox: string;
  manual: string;
  lock: string;
  locate: string;
  tags: string;
  note: string;
  rolesRows: string;
  addRole: string;
  relationsRows: string;
  addRelation: string;
  archetype: string;
  rerollHero: string;
  xp: string;
  resolve: string;
  stamina: string;
  maxResolve: string;
  maxStamina: string;
  abilities: string;
  inventory: string;
  remove: string;
  cancel: string;
  promote: string;
  makeVillain?: string;
  save: string;
}

export interface CharacterSheetRenderParams {
  ids: CharacterSheetIds;
  activeTab: CharacterSheetTab;
  name: string;
  status: CharacterStatus;
  age: number;
  birth: number;
  death?: number;
  gender?: string;
  powerTier?: number;
  wieldsHtml?: string;
  alignment?: Alignment;
  virtues?: readonly string[];
  vices?: readonly string[];
  manual?: boolean;
  lock?: boolean;
  canLocate?: boolean;
  cultureOptionsHtml: string;
  locationHtml: string;
  tags?: readonly string[];
  note?: string;
  rolesHeaderHtml: string;
  rolesRowsHtml: string;
  rolesCount: number;
  factionsHtml?: string;
  relationsHeaderHtml: string;
  relationsRowsHtml: string;
  relationsCount: number;
  relationsTitle: string;
  relationAddHtml: string;
  hero?: HeroSheet;
  fateHero?: FateSheet;
  villainSchemes?: readonly Scheme[];
  ruleSystem?: RuleSystem;
  fateScopeKey?: string;
  settingId?: string;
}

export function powerTierBand(level: number): "low" | "mid" | "high" {
  if (level >= 5) return "high";
  if (level >= 3) return "mid";
  return "low";
}

function powerValueText(level: number, settingId?: string): string {
  const power = tierPower(level, settingId);
  return power > 0 ? `+${power.toLocaleString()} ${t("pwr")}` : t("Baseline");
}

const ATTRIBUTE_GROUPS: readonly { key: keyof CharacterAttributes; label: string; actions: readonly ActionId[] }[] = [
  { key: "might", label: "Might", actions: ACTIONS.filter(id => ACTION_DEFS[id].attribute === "might") },
  { key: "agility", label: "Agility", actions: ACTIONS.filter(id => ACTION_DEFS[id].attribute === "agility") },
  { key: "wits", label: "Wits", actions: ACTIONS.filter(id => ACTION_DEFS[id].attribute === "wits") },
  { key: "presence", label: "Presence", actions: ACTIONS.filter(id => ACTION_DEFS[id].attribute === "presence") }
];

function attrSign(value: number): "pos" | "zero" | "neg" {
  if (value > 0) return "pos";
  if (value < 0) return "neg";
  return "zero";
}

function meterPercent(current: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((current / max) * 100)));
}

function countLines(value: string): number {
  return value
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean).length;
}

export function renderTraitPillsHtml(virtues: readonly string[] = [], vices: readonly string[] = []): string {
  const pills = [
    ...virtues.map(
      trait => `<span class="astral-char-sheet__pill astral-char-sheet__pill--virtue">${escapeHtml(trait)}</span>`
    ),
    ...vices.map(
      trait => `<span class="astral-char-sheet__pill astral-char-sheet__pill--vice">${escapeHtml(trait)}</span>`
    )
  ];
  return pills.length ? pills.join("") : `<span class="astral-char-sheet__muted">${t("No traits")}</span>`;
}

export function renderCharacterSheetHtml(params: CharacterSheetRenderParams): string {
  const { ids, hero, fateHero, status, age } = params;
  const isHero = Boolean(hero || fateHero);
  const schemes = params.villainSchemes ?? [];
  const isVillain = schemes.length > 0;
  const ruleSystem: RuleSystem = params.ruleSystem ?? FateSheets.getRuleSystem();
  const activeTab: CharacterSheetTab =
    (params.activeTab === "hero" && !isHero) || (params.activeTab === "villain" && !isVillain)
      ? "profile"
      : params.activeTab;
  const tiesCount = params.rolesCount + params.relationsCount;
  const level = hero ? figureLevel(hero.xp ?? 0) : undefined;
  const heroBadgeText =
    ruleSystem === "fate"
      ? `${t("Hero")} · ${t("FATE")}`
      : level !== undefined
        ? `${t("Hero")} · ${t("Lv.")} ${level}`
        : t("Hero");
  const fateScope = params.fateScopeKey ?? "hero";
  const effectiveFate = fateHero ?? FateSheets.createDefaultSheet(params.name);
  const tierMax = powerTierMax(params.settingId);
  const tierLevel = tierMax > 0 ? clampPowerTier(params.powerTier ?? 0, params.settingId) : 0;

  const locateButton = ids.locate
    ? `<button id="${ids.locate}" type="button" class="astral-btn astral-btn--ghost astral-btn--icon icon-dot-circled" data-tip="${t("Locate")}" ${params.canLocate ? "" : "disabled"}></button>`
    : "";

  const alignmentOptions = ALIGNMENTS.map(
    option =>
      `<option value="${option}"${params.alignment === option ? " selected" : ""}>${capitalize(option)}</option>`
  ).join("");

  const powerRowHtml =
    tierMax > 0
      ? /* html */ `
        <div class="astral-char-sheet__power-row">
          <label class="astral-char-sheet__field">${t("Power Tier")}
            <select id="${ids.powerTier}" class="astral-control">${Array.from(
              { length: tierMax + 1 },
              (_, entry) =>
                `<option value="${entry}"${entry === tierLevel ? " selected" : ""}>${entry} — ${escapeHtml(powerTierLabel(entry, params.settingId))}</option>`
            ).join("")}</select>
          </label>
          <div class="astral-char-sheet__power-readout">
            <span id="${ids.powerReadsAs}">${escapeHtml(powerTierReadsAs(tierLevel))}</span>
            <span class="astral-char-sheet__power-val" data-power-value>${escapeHtml(powerValueText(tierLevel, params.settingId))}</span>
          </div>
        </div>`
      : "";

  const heroPanelContent = isHero
    ? /* html */ `
      <div class="astral-char-sheet__hero-bar">
        <span class="astral-caption">${ruleSystem === "fate" ? t("FATE Hero Sheet") : t("Astral Hero Sheet")}</span>
        ${renderRuleSystemPill(ruleSystem, { primaryLabel: t("Astral"), primaryVariant: "astral" })}
      </div>
      ${
        ruleSystem === "fate"
          ? `<div data-fate-host>${renderFateSheetBody(fateScope, effectiveFate)}</div>`
          : hero
            ? renderHeroTabHtml(hero, ids, params.settingId)
            : ""
      }`
    : "";

  const villainPanelContent = isVillain
    ? `<div class="schemeList" data-villain-host>${schemes.map(scheme => renderSchemeCard(scheme, { showVillainLink: false })).join("")}</div>`
    : "";

  return /* html */ `
    <style>
      ${ruleSystemPillStyle(".astral-char-sheet")}
      ${fateSheetStyle(".astral-char-sheet")}
      ${schemeCardStyle(".astral-char-sheet")}
    </style>
    <header class="astral-char-sheet__header">
      <div class="astral-char-sheet__identity">
        <span class="astral-char-sheet__title" data-sheet-title>${escapeHtml(params.name)}</span>
        <span class="astral-char-sheet__pill astral-char-sheet__pill--${status}" data-sheet-status>${capitalize(status)}</span>
        <span class="astral-char-sheet__pill" data-sheet-age>${age} ${t("yr")}</span>
        ${isHero ? `<span class="astral-char-sheet__pill astral-char-sheet__pill--hero" data-sheet-level>${heroBadgeText}</span>` : ""}
        ${isVillain ? `<span class="astral-char-sheet__pill astral-char-sheet__pill--villain" data-sheet-villain>${t("Villain")}</span>` : ""}
        ${tierMax > 0 ? `<span class="astral-char-sheet__pill astral-char-sheet__pill--tier-${powerTierBand(tierLevel)}" data-sheet-tier${tierLevel > 0 ? "" : " hidden"}>${escapeHtml(powerTierLabel(tierLevel, params.settingId))}</span>` : ""}
      </div>
      <div class="astral-char-sheet__flags">
        ${locateButton}
        <label class="astral-row astral-check"><input id="${ids.manual}" class="native astral-check__input" type="checkbox"${params.manual ? " checked" : ""} /> ${t("Manual")}</label>
        <label class="astral-row astral-check"><input id="${ids.lock}" class="native astral-check__input" type="checkbox"${params.lock ? " checked" : ""} /> ${t("Locked")}</label>
      </div>
    </header>

    <div class="astral-tabs astral-char-sheet__tabs" role="tablist">
      <button type="button" role="tab" class="astral-btn astral-btn--ghost astral-tabs__tab${activeTab === "profile" ? " astral-tabs__tab--active" : ""}" data-char-tab="profile" aria-selected="${activeTab === "profile"}">${t("Profile")}</button>
      <button type="button" role="tab" class="astral-btn astral-btn--ghost astral-tabs__tab${activeTab === "relations" ? " astral-tabs__tab--active" : ""}" data-char-tab="relations" aria-selected="${activeTab === "relations"}">${t("Roles & Ties")}${tiesCount ? ` (${tiesCount})` : ""}</button>
      ${isHero ? `<button type="button" role="tab" class="astral-btn astral-btn--ghost astral-tabs__tab${activeTab === "hero" ? " astral-tabs__tab--active" : ""}" data-char-tab="hero" aria-selected="${activeTab === "hero"}">${t("Hero")}</button>` : ""}
      ${isVillain ? `<button type="button" role="tab" class="astral-btn astral-btn--ghost astral-tabs__tab${activeTab === "villain" ? " astral-tabs__tab--active" : ""}" data-char-tab="villain" aria-selected="${activeTab === "villain"}">${t("Villain")}${schemes.length > 1 ? ` (${schemes.length})` : ""}</button>` : ""}
    </div>

    <div class="astral-char-sheet__body">
      <section class="astral-tabs__panel astral-char-sheet__panel" data-char-panel="profile" role="tabpanel"${activeTab === "profile" ? "" : " hidden"}>
        <div class="astral-card astral-char-sheet__card">
          <div class="astral-char-sheet__section-head"><span class="astral-caption">${t("Identity")}</span></div>
          <div class="astral-char-sheet__grid astral-char-sheet__grid--identity">
            <label class="astral-char-sheet__field">${t("Name")}<input id="${ids.name}" class="astral-control" value="${escapeHtml(params.name)}" /></label>
            <label class="astral-char-sheet__field">${t("Culture")}<select id="${ids.culture}" class="astral-control">${params.cultureOptionsHtml}</select></label>
          </div>
          <div class="astral-char-sheet__grid astral-char-sheet__grid--3">
            <label class="astral-char-sheet__field">${t("Birth")}<input id="${ids.birth}" class="astral-control astral-number" type="number" value="${params.birth}" /></label>
            <label class="astral-char-sheet__field">${t("Death")}<input id="${ids.death}" class="astral-control astral-number" type="number" value="${params.death ?? ""}" /></label>
            <label class="astral-char-sheet__field">${t("Gender")}<input id="${ids.gender}" class="astral-control" value="${escapeHtml(params.gender ?? "")}" /></label>
          </div>
          ${powerRowHtml}
          ${params.wieldsHtml ?? ""}
          <div class="astral-char-sheet__grid astral-char-sheet__grid--location">${params.locationHtml}</div>
        </div>

        <div class="astral-card astral-char-sheet__card">
          <div class="astral-char-sheet__section-head">
            <span class="astral-caption">${t("Alignment & Traits")}</span>
            <button id="${ids.rerollTraits}" type="button" class="astral-btn astral-btn--ghost astral-btn--icon icon-cw" data-tip="${t("Reroll alignment traits")}"></button>
          </div>
          <div class="astral-char-sheet__grid astral-char-sheet__grid--alignment">
            <label class="astral-char-sheet__field">${t("Alignment")}<select id="${ids.alignment}" class="astral-control"><option value="">${t("None")}</option>${alignmentOptions}</select></label>
            <div id="${ids.traitsBox}" class="astral-char-sheet__traits" data-virtues="${escapeHtml(JSON.stringify(params.virtues ?? []))}" data-vices="${escapeHtml(JSON.stringify(params.vices ?? []))}">${renderTraitPillsHtml(params.virtues, params.vices)}</div>
          </div>
        </div>

        <div class="astral-card astral-char-sheet__card">
          <div class="astral-char-sheet__section-head"><span class="astral-caption">${t("Tags & Notes")}</span></div>
          <label class="astral-char-sheet__field">${t("Tags")}<input id="${ids.tags}" class="astral-control" value="${escapeHtml((params.tags ?? []).join(", "))}" placeholder="${t("Comma-separated tags")}" /></label>
          <label class="astral-char-sheet__field">${t("Notes")}<textarea id="${ids.note}" class="astral-control astral-char-sheet__textarea">${escapeHtml(params.note ?? "")}</textarea></label>
        </div>
      </section>

      <section class="astral-tabs__panel astral-char-sheet__panel" data-char-panel="relations" role="tabpanel"${activeTab === "relations" ? "" : " hidden"}>
        <div class="astral-card astral-char-sheet__card">
          <div class="astral-char-sheet__section-head">
            <span class="astral-caption">${t("Roles")}</span>
            <button id="${ids.addRole}" type="button" class="astral-btn astral-btn--icon">${t("+ Role")}</button>
          </div>
          <table class="astral-char-sheet__table characterTable">
            <thead><tr>${params.rolesHeaderHtml}</tr></thead>
            <tbody id="${ids.rolesRows}">${params.rolesRowsHtml}</tbody>
          </table>
          <div class="astral-char-sheet__empty">${t("No roles recorded.")}</div>
        </div>

        <div class="astral-card astral-char-sheet__card">
          <div class="astral-char-sheet__section-head">
            <span class="astral-caption">${escapeHtml(params.relationsTitle)}</span>
          </div>
          ${params.factionsHtml ?? ""}
          <table class="astral-char-sheet__table characterTable">
            <thead><tr>${params.relationsHeaderHtml}</tr></thead>
            <tbody id="${ids.relationsRows}">${params.relationsRowsHtml}</tbody>
          </table>
          <div class="astral-char-sheet__empty">${t("No relations recorded.")}</div>
          ${params.relationAddHtml}
        </div>
      </section>

      ${isHero ? `<section class="astral-tabs__panel astral-char-sheet__panel" data-char-panel="hero" role="tabpanel"${activeTab === "hero" ? "" : " hidden"}>${heroPanelContent}</section>` : ""}
      ${isVillain ? `<section class="astral-tabs__panel astral-char-sheet__panel" data-char-panel="villain" role="tabpanel"${activeTab === "villain" ? "" : " hidden"}>${villainPanelContent}</section>` : ""}
    </div>

    <footer class="astral-char-sheet__footer">
      <button id="${ids.remove}" type="button" class="astral-btn astral-btn--ghost astral-char-sheet__danger icon-trash" data-tip="${t("Remove character")}"></button>
      <span class="astral-char-sheet__spacer"></span>
      <button id="${ids.cancel}" type="button" class="astral-btn astral-btn--ghost">${t("Cancel")}</button>
      ${isVillain || !ids.makeVillain ? "" : `<button id="${ids.makeVillain}" type="button" class="astral-btn">${t("Make villain")}</button>`}
      ${isHero ? "" : `<button id="${ids.promote}" type="button" class="astral-btn">${t("Promote to hero")}</button>`}
      <button id="${ids.save}" type="button" class="astral-btn astral-btn--primary">${t("Save")}</button>
    </footer>`;
}

export function renderHeroTabHtml(hero: HeroSheet, ids: CharacterSheetIds, settingId?: string): string {
  const archetypes = HERO_ARCHETYPE_IDS.map(
    id =>
      `<option value="${id}"${hero.archetype === id ? " selected" : ""}>${escapeHtml(heroArchetypeLabel(id, HERO_ARCHETYPES[id].name, settingId))}</option>`
  ).join("");
  const condition = hero.condition;
  const resolve = condition?.resolve ?? 0;
  const maxResolve = condition?.maxResolve ?? 0;
  const stamina = condition?.stamina ?? 0;
  const maxStamina = condition?.maxStamina ?? 0;
  const xp = hero.xp ?? 0;
  const level = figureLevel(xp);
  const injuries = condition?.injuries ?? [];

  const attributeCards = ATTRIBUTE_GROUPS.map(group => {
    const val = hero.attributes[group.key];
    const actionRows = group.actions
      .map(action => {
        const die = hero.actions[action];
        const diceOptions = DICE.map(
          entry => `<option value="${entry}"${die === entry ? " selected" : ""}>${entry}</option>`
        ).join("");
        return /* html */ `
          <label class="astral-char-sheet__action-row">
            <span class="astral-char-sheet__action-name">${escapeHtml(ACTION_DEFS[action].label)}</span>
            <select class="astral-control" data-action="${action}" data-die="${die}">${diceOptions}</select>
          </label>`;
      })
      .join("");

    return /* html */ `
      <div class="astral-char-sheet__attr-card">
        <div class="astral-char-sheet__attr-head">
          <span class="astral-caption">${t(group.label)}</span>
          <input class="astral-control astral-number" data-attr="${group.key}" data-sign="${attrSign(val)}" type="number" min="-1" max="2" step="1" value="${val}" aria-label="${t(group.label)}" />
        </div>
        <div class="astral-char-sheet__action-list">${actionRows}</div>
      </div>`;
  }).join("");

  const injuriesHtml = injuries.length
    ? `<div class="astral-char-sheet__injuries">${injuries
        .map(
          injury =>
            `<span class="astral-char-sheet__injury">${escapeHtml(capitalize(injury.kind))}${injury.untilTick !== undefined ? ` (${injury.untilTick})` : ""}</span>`
        )
        .join("")}</div>`
    : "";

  const abilities = hero.abilities ?? [];
  const inventory = hero.inventory ?? [];

  return /* html */ `
    <div class="astral-card astral-char-sheet__card">
      <div class="astral-char-sheet__archetype-row">
        <label class="astral-char-sheet__field">${t("Archetype")}<select id="${ids.archetype}" class="astral-control">${archetypes}</select></label>
        <button id="${ids.rerollHero}" type="button" class="astral-btn astral-btn--icon icon-cw" data-tip="${t("Reroll the stats of this archetype")}"></button>
      </div>
      <div class="astral-char-sheet__vitals">
        <div class="astral-char-sheet__vital">
          <div class="astral-char-sheet__vital-head">
            <span class="astral-caption">${t("XP")}</span>
            <span class="astral-char-sheet__pill astral-char-sheet__pill--hero" data-hero-level>${t("Lv.")} ${level}</span>
          </div>
          <input id="${ids.xp}" class="astral-control astral-number" type="number" min="0" value="${xp}" aria-label="${t("XP")}" />
        </div>
        <div class="astral-char-sheet__vital">
          <div class="astral-char-sheet__vital-head"><span class="astral-caption">${t("Resolve")}</span></div>
          <div class="astral-char-sheet__vital-pair">
            <input id="${ids.resolve}" class="astral-control astral-number" type="number" value="${resolve}" aria-label="${t("Resolve")}" />
            <span class="astral-char-sheet__vital-sep">/</span>
            <input id="${ids.maxResolve}" class="astral-control astral-number" type="number" value="${maxResolve}" aria-label="${t("Max Resolve")}" />
          </div>
          <div class="astral-char-sheet__meter"><div class="astral-char-sheet__meter-fill" data-resolve-meter style="width: ${meterPercent(resolve, maxResolve)}%;"></div></div>
        </div>
        <div class="astral-char-sheet__vital">
          <div class="astral-char-sheet__vital-head"><span class="astral-caption">${t("Stamina")}</span></div>
          <div class="astral-char-sheet__vital-pair">
            <input id="${ids.stamina}" class="astral-control astral-number" type="number" value="${stamina}" aria-label="${t("Stamina")}" />
            <span class="astral-char-sheet__vital-sep">/</span>
            <input id="${ids.maxStamina}" class="astral-control astral-number" type="number" value="${maxStamina}" aria-label="${t("Max Stamina")}" />
          </div>
          <div class="astral-char-sheet__meter"><div class="astral-char-sheet__meter-fill astral-char-sheet__meter-fill--stamina" data-stamina-meter style="width: ${meterPercent(stamina, maxStamina)}%;"></div></div>
        </div>
      </div>
      ${injuriesHtml}
    </div>

    <div class="astral-card astral-char-sheet__card">
      <div class="astral-char-sheet__section-head"><span class="astral-caption">${t("Attributes & Actions")}</span></div>
      <div class="astral-char-sheet__attr-grid">${attributeCards}</div>
    </div>

    <div class="astral-card astral-char-sheet__card">
      <div class="astral-char-sheet__grid astral-char-sheet__grid--2">
        <label class="astral-char-sheet__field">
          <span>${t("Abilities")} (<span data-abilities-count>${abilities.length}</span>)</span>
          <textarea id="${ids.abilities}" class="astral-control astral-char-sheet__textarea astral-char-sheet__textarea--tall">${escapeHtml(abilities.join("\n"))}</textarea>
        </label>
        <label class="astral-char-sheet__field">
          <span>${t("Inventory")} (<span data-inventory-count>${inventory.length}</span>)</span>
          <textarea id="${ids.inventory}" class="astral-control astral-char-sheet__textarea astral-char-sheet__textarea--tall">${escapeHtml(inventory.join("\n"))}</textarea>
        </label>
      </div>
    </div>`;
}

export function bindCharacterSheetChrome(
  root: HTMLElement,
  ids: CharacterSheetIds,
  options: {
    currentYear: number;
    settingId?: string;
    onTabChange?: (tab: CharacterSheetTab) => void;
  }
): void {
  const switchTab = (tab: CharacterSheetTab) => {
    root.dataset.charTab = tab;
    for (const button of Array.from(root.querySelectorAll<HTMLButtonElement>("[data-char-tab]"))) {
      const active = button.dataset.charTab === tab;
      button.classList.toggle("astral-tabs__tab--active", active);
      button.setAttribute("aria-selected", String(active));
    }
    for (const panel of Array.from(root.querySelectorAll<HTMLElement>("[data-char-panel]"))) {
      panel.hidden = panel.dataset.charPanel !== tab;
    }
    options.onTabChange?.(tab);
  };

  if (!root.dataset.charChromeBound) {
    root.dataset.charChromeBound = "1";
    root.addEventListener("click", event => {
      const tabBtn = (event.target as HTMLElement)?.closest<HTMLButtonElement>("[data-char-tab]");
      const tab = tabBtn?.dataset.charTab as CharacterSheetTab | undefined;
      if (tab) switchTab(tab);
    });
    root.addEventListener("input", event => {
      const target = event.target as HTMLElement;
      if (target.matches("[data-attr]")) {
        const input = target as HTMLInputElement;
        input.dataset.sign = attrSign(Number(input.value) || 0);
      } else if (target.id === ids.abilities) {
        const count = root.querySelector("[data-abilities-count]");
        if (count) count.textContent = String(countLines((target as HTMLTextAreaElement).value));
      } else if (target.id === ids.inventory) {
        const count = root.querySelector("[data-inventory-count]");
        if (count) count.textContent = String(countLines((target as HTMLTextAreaElement).value));
      }
    });
    root.addEventListener("change", event => {
      const target = event.target as HTMLElement;
      if (target.matches("[data-action]")) {
        const select = target as HTMLSelectElement;
        select.dataset.die = select.value;
      } else if (target.matches("[data-relation-tier]")) {
        const select = target as HTMLSelectElement;
        select.dataset.tier = select.value;
      }
    });
  }

  const nameInput = root.querySelector<HTMLInputElement>(`#${ids.name}`);
  const titleEl = root.querySelector<HTMLElement>("[data-sheet-title]");
  nameInput?.addEventListener("input", () => {
    if (titleEl) titleEl.textContent = nameInput.value.trim() || "—";
  });

  const birthInput = root.querySelector<HTMLInputElement>(`#${ids.birth}`);
  const deathInput = root.querySelector<HTMLInputElement>(`#${ids.death}`);
  const ageEl = root.querySelector<HTMLElement>("[data-sheet-age]");
  const updateAge = () => {
    if (!ageEl || !birthInput) return;
    const birth = Number(birthInput.value);
    const deathRaw = deathInput?.value.trim();
    const endYear = deathRaw && Number.isFinite(Number(deathRaw)) ? Number(deathRaw) : options.currentYear;
    if (Number.isFinite(birth)) ageEl.textContent = `${endYear - birth} ${t("yr")}`;
  };
  birthInput?.addEventListener("input", updateAge);
  deathInput?.addEventListener("input", updateAge);

  const xpInput = root.querySelector<HTMLInputElement>(`#${ids.xp}`);
  const levelPills = Array.from(root.querySelectorAll<HTMLElement>("[data-hero-level], [data-sheet-level]"));
  xpInput?.addEventListener("input", () => {
    const xp = Math.max(0, Number(xpInput.value) || 0);
    const level = figureLevel(xp);
    for (const pill of levelPills) {
      pill.textContent = pill.hasAttribute("data-sheet-level")
        ? `${t("Hero")} · ${t("Lv.")} ${level}`
        : `${t("Lv.")} ${level}`;
    }
  });

  const syncMeter = (curId: string, maxId: string, meterSelector: string) => {
    const curInput = root.querySelector<HTMLInputElement>(`#${curId}`);
    const maxInput = root.querySelector<HTMLInputElement>(`#${maxId}`);
    const meter = root.querySelector<HTMLElement>(meterSelector);
    if (!curInput || !maxInput || !meter) return;
    const update = () => {
      meter.style.width = `${meterPercent(Number(curInput.value) || 0, Number(maxInput.value) || 0)}%`;
    };
    curInput.addEventListener("input", update);
    maxInput.addEventListener("input", update);
  };
  syncMeter(ids.resolve, ids.maxResolve, "[data-resolve-meter]");
  syncMeter(ids.stamina, ids.maxStamina, "[data-stamina-meter]");

  const powerSelect = root.querySelector<HTMLSelectElement>(`#${ids.powerTier}`);
  powerSelect?.addEventListener("change", () => {
    const level = clampPowerTier(Number(powerSelect.value) || 0, options.settingId);
    const readsAs = root.querySelector<HTMLElement>(`#${ids.powerReadsAs}`);
    if (readsAs) readsAs.textContent = powerTierReadsAs(level);
    const valueEl = root.querySelector<HTMLElement>("[data-power-value]");
    if (valueEl) valueEl.textContent = powerValueText(level, options.settingId);
    const pill = root.querySelector<HTMLElement>("[data-sheet-tier]");
    if (pill) {
      pill.hidden = level <= 0;
      pill.textContent = powerTierLabel(level, options.settingId);
      pill.className = `astral-char-sheet__pill astral-char-sheet__pill--tier-${powerTierBand(level)}`;
    }
  });
}

export function readTraitDataset(box: HTMLElement | null, key: "virtues" | "vices"): string[] {
  const raw = box?.dataset[key];
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function readHeroFromSheet(
  root: HTMLElement,
  previous: HeroSheet | undefined,
  ids: CharacterSheetIds
): HeroSheet | undefined {
  if (!previous) return undefined;

  const byId = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`);
  if (!byId(ids.archetype) && !byId(ids.xp)) return previous;
  const numOr = (id: string, fallback: number): number => {
    const input = byId<HTMLInputElement>(id);
    if (!input || input.value.trim() === "") return fallback;
    const value = Number(input.value);
    return Number.isFinite(value) ? value : fallback;
  };
  const linesOf = (id: string): string[] => {
    const text = byId<HTMLTextAreaElement>(id)?.value.trim() ?? "";
    return text
      ? text
          .split(/\r?\n/)
          .map(line => line.trim())
          .filter(Boolean)
      : [];
  };

  const archetype = (byId<HTMLSelectElement>(ids.archetype)?.value ??
    previous.archetype ??
    "freeblade") as HeroArchetypeId;

  const attributes = { ...previous.attributes };
  for (const input of Array.from(root.querySelectorAll<HTMLInputElement>("[data-attr]"))) {
    const key = input.dataset.attr as keyof typeof attributes;
    const value = Number(input.value);
    if (key in attributes && Number.isFinite(value)) attributes[key] = Math.max(-1, Math.min(2, value));
  }

  const actions = { ...previous.actions };
  for (const select of Array.from(root.querySelectorAll<HTMLSelectElement>("[data-action]"))) {
    const key = select.dataset.action as ActionId;
    if (key in actions && DICE.includes(select.value as Die)) actions[key] = select.value as Die;
  }

  const condition: HeroCondition = {
    ...(previous.condition ?? { resolve: 0, stamina: 0, maxResolve: 0, maxStamina: 0, injuries: [] }),
    resolve: numOr(ids.resolve, previous.condition?.resolve ?? 0),
    stamina: numOr(ids.stamina, previous.condition?.stamina ?? 0),
    maxResolve: numOr(ids.maxResolve, previous.condition?.maxResolve ?? 0),
    maxStamina: numOr(ids.maxStamina, previous.condition?.maxStamina ?? 0)
  };

  return {
    ...previous,
    archetype,
    attributes,
    actions,
    abilities: linesOf(ids.abilities),
    inventory: linesOf(ids.inventory),
    xp: numOr(ids.xp, previous.xp ?? 0),
    condition,
    progression: previous.progression
  };
}
