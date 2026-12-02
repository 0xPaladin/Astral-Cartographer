// Settlement Editor: Urban Grid, borders, structures and growth for one burg.
// Opened from the Kingdom Sheet's Settlements tab and the Burg editor.
// Docs: docs/architecture/kingdom-sheet.md

import { COMMODITY_LABELS, MILESTONES, SETTLEMENT_TYPES, SKILL_LABELS } from "@/data/kingmaker";
import { STRUCTURES, type StructureDef } from "@/data/kingmaker-structures";
import type { Burg } from "@/model/political/burgs-generator";
import { Kingdom, type SettlementActionResult, type SettlementGrowthResult } from "@/model/political/kingdom";
import {
  blockLots,
  buildableBlocks,
  isOvercrowded,
  rankAtLeast,
  settlementConsumption,
  settlementGrowth,
  settlementHasWaterBorder,
  settlementInfluence,
  settlementLevel,
  structureAt,
  structureDef
} from "@/model/political/kingdom-settlements";
import type {
  KingdomSettlement,
  KingdomSheet as KingdomSheetData,
  KingdomSkill,
  KingdomStructureInstance,
  SettlementSide
} from "@/types/kingdom";
import { Dialog } from "@/ui/dialog/dialog";
import { tip } from "@/ui/tooltips";
import { escapeHtml } from "@/utils";
import { t } from "@/utils/i18n";
import { ensureEl } from "@/utils/node-utils";

const DIALOG_ID = "settlementEditorDialog";
const SIDES: SettlementSide[] = ["n", "e", "s", "w"];
const SIDE_LABELS: Record<SettlementSide, string> = { n: "North", e: "East", s: "South", w: "West" };

let currentBurgId: number | null = null;
let gridIndex = 0;
let selected: { grid: number; lot: number } | null = null;
let selectedInstanceId: string | null = null;
let buildId = "";
let buildSkill: KingdomSkill | undefined;
let buildBorder: SettlementSide | undefined;
let error: string | null = null;
let result: SettlementActionResult | null = null;
let growthNote: string | null = null;
let notifyChange: (() => void) | undefined;

export const SettlementEditor = { open };

function open(burgId: number, onChange?: () => void): void {
  if (options.app.mode) return;
  const burg = pack.burgs[burgId];
  if (!burg || burg.removed || !burg.state) return;
  if (!Kingdom.get(burg.state)) {
    tip(t("Found a kingdom first"), undefined, undefined, 3000);
    return;
  }

  currentBurgId = burgId;
  gridIndex = 0;
  selected = null;
  selectedInstanceId = null;
  buildId = "";
  buildSkill = undefined;
  buildBorder = undefined;
  error = null;
  result = null;
  growthNote = null;
  notifyChange = onChange;

  Dialog.destroy(DIALOG_ID);
  ensureEl("dialogs").insertAdjacentHTML("beforeend", shell());
  Dialog.open(DIALOG_ID, {
    title: t("Settlement — {{name}}", { name: burg.name ?? "" }),
    width: "62em",
    resizable: true,
    position: { my: "center center", at: "center center", of: "svg" },
    onClose: close
  });
  const root = ensureEl(DIALOG_ID);
  root.addEventListener("click", onClick);
  root.addEventListener("change", handleChange);
  render();
}

function close(): void {
  Dialog.destroy(DIALOG_ID);
  currentBurgId = null;
  selected = null;
  selectedInstanceId = null;
  notifyChange = undefined;
}

function currentBurg(): Burg | undefined {
  return currentBurgId == null ? undefined : pack.burgs[currentBurgId];
}

function currentSettlement(): KingdomSettlement | undefined {
  const burg = currentBurg();
  if (!burg) return undefined;
  return Kingdom.ensureSettlement(burg.i) ?? undefined;
}

function currentSheet(): KingdomSheetData | undefined {
  const burg = currentBurg();
  return burg?.state ? Kingdom.get(burg.state) : undefined;
}

function render(): void {
  const burg = currentBurg();
  const settlement = currentSettlement();
  const sheet = currentSheet();
  if (!burg || !settlement || !sheet) return;
  if (gridIndex >= settlement.grids.length) gridIndex = 0;
  ensureEl("seHeader").innerHTML = renderHeader(burg, settlement);
  ensureEl("seBody").innerHTML = renderBody(burg, settlement, sheet);
  ensureEl("seFooter").innerHTML = `<button id="seClose">${t("Close")}</button>`;
}

// --- header & layout ---

function renderHeader(burg: Burg, settlement: KingdomSettlement): string {
  const level = settlementLevel(settlement);
  const badges = [
    `<span class="seBadge">${t(SETTLEMENT_TYPES[settlement.type].name)}</span>`,
    `<span class="seBadge">${t("Settlement level {{level}}", { level })}</span>`,
    `<span class="seBadge">${t("Consumption {{value}}", { value: settlementConsumption(settlement) })}</span>`,
    `<span class="seBadge">${t("Influence {{value}}", { value: settlementInfluence(settlement) })}</span>`,
    `<span class="seBadge">${t("{{count}} structures", { count: settlement.structures.length })}</span>`
  ];
  if (isOvercrowded(settlement)) badges.push(`<span class="seBadge warn">${t("Overcrowded")}</span>`);
  return `<div class="seHeader">
    <div class="seTitle"><span class="seName">${escapeHtml(burg.name ?? "")}</span><span class="seMuted">${escapeHtml(
      burg.state ? (pack.states[burg.state]?.fullName ?? "") : ""
    )}</span></div>
    <div class="seBadges">${badges.join("")}</div>
  </div>`;
}

function renderBody(burg: Burg, settlement: KingdomSettlement, sheet: KingdomSheetData): string {
  const grid = settlement.grids[gridIndex] ?? settlement.grids[0];
  return `<div class="seBody">
    <div class="seColumn">
      ${renderGrowth(settlement, sheet)}
      <div class="seCard">
        <div class="seCardTitle">${t("Urban Grid")}</div>
        ${renderGridTabs(settlement)}
        <div class="seGrid">${Array.from({ length: 9 }, (_, block) => renderBlock(settlement, block)).join("")}</div>
        ${renderBorders(settlement, grid)}
        ${renderInfrastructureFlags(grid)}
      </div>
    </div>
    <div class="seColumn">
      ${renderBuild(burg, settlement, sheet)}
      ${renderInfrastructure(settlement)}
      ${renderSelected(settlement)}
      ${renderOutcome()}
    </div>
  </div>`;
}

function renderGridTabs(settlement: KingdomSettlement): string {
  if (settlement.grids.length < 2) return "";
  return `<div class="seButtons seTabs">${settlement.grids
    .map(
      (_grid, index) =>
        `<button type="button" class="seTab${index === gridIndex ? " active" : ""}" data-grid-tab="${index}">${t(
          "Grid {{n}}",
          { n: index + 1 }
        )}</button>`
    )
    .join("")}</div>`;
}

function renderBlock(settlement: KingdomSettlement, block: number): string {
  const buildable = buildableBlocks(settlement.type, gridIndex).includes(block);
  return `<div class="seBlock${buildable ? "" : " locked"}">
    <div class="seBlockTitle">${t("Block {{n}}", { n: block + 1 })}${
      buildable ? "" : ` <span class="seMuted">${t("locked")}</span>`
    }</div>
    <div class="seLots">${blockLots(block)
      .map(lot => renderLot(settlement, lot))
      .join("")}</div>
  </div>`;
}

function renderLot(settlement: KingdomSettlement, lot: number): string {
  const value = settlement.grids[gridIndex]?.lots[lot];
  const instance =
    value && value !== "rubble" ? settlement.structures.find(candidate => candidate.id === value) : undefined;
  const def = instance ? structureDef(instance) : undefined;
  const classes = ["seLot"];
  if (!value) classes.push("empty");
  else if (value === "rubble") classes.push("rubble");
  else classes.push("occupied");
  if (selected?.grid === gridIndex && selected.lot === lot) classes.push("selected");
  if (!buildableBlocks(settlement.type, gridIndex).includes(Math.floor(lot / 4))) classes.push("locked");

  const label = value === "rubble" ? t("Rubble") : (def?.name ?? "");
  const tipText = def
    ? structureTip(def, instance)
    : value === "rubble"
      ? t("Rubble blocks building until Demolished")
      : t("Empty lot");
  return `<div class="${classes.join(" ")}" data-grid="${gridIndex}" data-lot="${lot}" data-instance="${
    instance?.id ?? ""
  }" data-tip="${escapeHtml(tipText)}">${escapeHtml(label)}</div>`;
}

function renderBorders(settlement: KingdomSettlement, grid: KingdomSettlement["grids"][number]): string {
  const locked = settlement.structures.some(instance => instance.grid === gridIndex);
  const rows = SIDES.map(side => {
    const options = (["land", "water"] as const)
      .map(kind => `<option value="${kind}" ${grid.borders[side] === kind ? "selected" : ""}>${t(kind)}</option>`)
      .join("");
    return `<tr>
      <td>${t(SIDE_LABELS[side])}</td>
      <td><select data-border-side="${side}" ${locked ? "disabled" : ""}>${options}</select></td>
      <td><input type="checkbox" disabled ${grid.walls[side] ? "checked" : ""} /></td>
      <td><input type="checkbox" disabled ${grid.bridges[side] ? "checked" : ""} /></td>
    </tr>`;
  }).join("");
  return `<table class="seTable seBorders">
    <colgroup><col style="width: 24%" /><col style="width: 28%" /><col style="width: 24%" /><col style="width: 24%" /></colgroup>
    <thead><tr><th>${t("Border")}</th><th>${t("Type")}</th><th>${t("Wall")}</th><th>${t("Bridge")}</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="seMuted">${
    locked ? t("Borders are fixed once the grid has structures.") : t("Set the land and water borders before building.")
  }</p>`;
}

function renderInfrastructureFlags(grid: KingdomSettlement["grids"][number]): string {
  const flags: [keyof typeof grid.infrastructure, string][] = [
    ["pavedStreets", "Paved Streets"],
    ["sewerSystem", "Sewer System"],
    ["magicalStreetlamps", "Magical Streetlamps"]
  ];
  return `<div class="seInfraFlags">${flags
    .map(
      ([key, label]) =>
        `<label data-tip="${t("Built as a structure in the Build panel")}"><input type="checkbox" disabled ${
          grid.infrastructure[key] ? "checked" : ""
        } /> ${t(label)}</label>`
    )
    .join("")}</div>`;
}

// --- growth ---

function renderGrowth(settlement: KingdomSettlement, sheet: KingdomSheetData): string {
  const growth = settlementGrowth(settlement, sheet.level);
  if (!growth.to) {
    return `<div class="seCard"><div class="seCardTitle">${t("Growth")}</div><p class="seMuted">${t(
      "A metropolis cannot grow further."
    )}</p></div>`;
  }
  const target = t(SETTLEMENT_TYPES[growth.to].name);
  const levelOk = sheet.level >= growth.requiredLevel;
  const blocksOk = growth.blocksReady >= growth.requiredBlocks;
  const crowdedOk = !growth.overcrowded;
  const milestoneId = growth.to === "town" ? "firstTown" : growth.to === "city" ? "firstCity" : "firstMetropolis";
  const milestone = MILESTONES.find(candidate => candidate.id === milestoneId);
  return `<div class="seCard">
    <div class="seCardTitle">${t("Growth")} — ${t(SETTLEMENT_TYPES[growth.from].name)} → ${target}</div>
    <div class="seChecks">
      <div class="${levelOk ? "ok" : "bad"}">${levelOk ? "✓" : "✗"} ${t("Kingdom level {{level}}", {
        level: growth.requiredLevel
      })}</div>
      <div class="${blocksOk ? "ok" : "bad"}">${blocksOk ? "✓" : "✗"} ${t(
        "{{ready}}/{{required}} blocks with {{lots}} lots",
        { ready: growth.blocksReady, required: growth.requiredBlocks, lots: growth.lotsPerBlock }
      )}</div>
      <div class="${crowdedOk ? "ok" : "bad"}">${crowdedOk ? "✓" : "✗"} ${t("Not Overcrowded")}</div>
    </div>
    <div class="seButtons">
      <button type="button" data-grow ${growth.canGrow ? "" : "disabled"}>${t("Grow to {{type}}", {
        type: target
      })}</button>
      ${milestone ? `<span class="seMuted">${t("+{{xp}} XP first time", { xp: milestone.xp })}</span>` : ""}
    </div>
  </div>`;
}

// --- build ---

function renderBuild(burg: Burg, settlement: KingdomSettlement, sheet: KingdomSheetData): string {
  const eligible = eligibleStructures(burg, settlement, sheet);
  if (!eligible.length) {
    return `<div class="seCard"><div class="seCardTitle">${t("Build")}</div><p class="seMuted">${t(
      "No structures are available at this kingdom level."
    )}</p></div>`;
  }
  if (!eligible.some(def => def.id === buildId)) buildId = eligible[0].id;
  const def = eligible.find(candidate => candidate.id === buildId) ?? eligible[0];
  if (!buildSkill || !def.construction.skills.includes(buildSkill)) buildSkill = def.construction.skills[0];

  const groups = [
    { id: "building", label: "Building", defs: [] as StructureDef[] },
    { id: "yard", label: "Yard", defs: [] as StructureDef[] },
    { id: "infrastructure", label: "Infrastructure", defs: [] as StructureDef[] }
  ];
  for (const candidate of eligible) {
    const key = candidate.traits.includes("infrastructure")
      ? "infrastructure"
      : candidate.traits.includes("yard")
        ? "yard"
        : "building";
    groups.find(group => group.id === key)!.defs.push(candidate);
  }
  const picker = `<select id="seStructurePick">${groups
    .filter(group => group.defs.length)
    .map(
      group =>
        `<optgroup label="${t(group.label)}">${group.defs
          .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
          .map(
            candidate =>
              `<option value="${candidate.id}" ${candidate.id === def.id ? "selected" : ""}>${escapeHtml(
                t("{{name}} (lvl {{level}})", { name: candidate.name, level: candidate.level })
              )}</option>`
          )
          .join("")}</optgroup>`
    )
    .join("")}</select>`;

  const skillPicker = `<select id="seSkillPick">${def.construction.skills
    .map(
      skill =>
        `<option value="${skill}" ${skill === buildSkill ? "selected" : ""}>${t(SKILL_LABELS[skill])} (${t(
          def.construction.rank
        )})</option>`
    )
    .join("")}</select>`;

  const grid = settlement.grids[gridIndex];
  const borderSides =
    def.flags?.border === "bridge"
      ? SIDES.filter(side => grid.borders[side] === "water" && !grid.bridges[side])
      : SIDES;
  if (def.flags?.border && (!buildBorder || !borderSides.includes(buildBorder))) buildBorder = borderSides[0];
  const borderPicker = def.flags?.border
    ? borderSides.length
      ? `<label class="seField">${t("Border")}<select id="seBorderPick">${borderSides
          .map(
            side => `<option value="${side}" ${side === buildBorder ? "selected" : ""}>${t(SIDE_LABELS[side])}</option>`
          )
          .join("")}</select></label>`
      : `<span class="seMuted">${t("No water border available")}</span>`
    : "";

  const lotHint =
    def.lots > 0
      ? selected && selected.grid === gridIndex
        ? t("Uses the selected lot and free lots in its block.")
        : t("Automatically picks the first free lots.")
      : t("Infrastructure: occupies no lots.");

  return `<div class="seCard">
    <div class="seCardTitle">${t("Build")}</div>
    <label class="seField">${t("Structure")}${picker}</label>
    <p class="seMuted">${costLabel(def.cost)} · ${t("DC {{dc}}", { dc: def.construction.dc })} · ${t(
      def.construction.rank
    )}</p>
    <p class="seMuted">${escapeHtml(def.effects)}</p>
    ${
      def.itemBonus
        ? `<p class="seMuted">${t("Item bonus +{{bonus}}", { bonus: def.itemBonus.bonus })}: ${escapeHtml(
            def.itemBonus.targets
          )}</p>`
        : ""
    }
    <div class="seButtons">
      <label class="seField">${t("Skill")}${skillPicker}</label>
      ${borderPicker}
    </div>
    <p class="seMuted">${lotHint}</p>
    <div class="seButtons"><button type="button" data-build>${t("Build")}</button></div>
  </div>`;
}

function eligibleStructures(burg: Burg, settlement: KingdomSettlement, sheet: KingdomSheetData): StructureDef[] {
  const edificeIds = new Set(settlement.structures.map(instance => instance.structureId));
  return STRUCTURES.filter(def => {
    if (def.id === "rubble" || def.level > sheet.level) return false;
    if (def.flags?.capitalOnly && pack.states[burg.state!]?.capital !== burg.i) return false;
    if (def.flags?.requiresWaterBorder && !settlementHasWaterBorder(settlement)) return false;
    if (def.traits.includes("edifice") && edificeIds.has(def.id)) return false;
    if (!def.construction.skills.some(skill => rankAtLeast(sheet.proficiencies[skill], def.construction.rank)))
      return false;
    return true;
  });
}

// --- infrastructure & selected structure ---

function renderInfrastructure(settlement: KingdomSettlement): string {
  const instances = settlement.structures.filter(
    instance => instance.grid === gridIndex && (structureDef(instance)?.lots ?? 0) === 0
  );
  if (!instances.length) return "";
  const rows = instances
    .map(instance => {
      const def = structureDef(instance);
      const flags = [
        instance.border ? t("Border {{side}}", { side: t(SIDE_LABELS[instance.border]) }) : "",
        def?.flags?.infrastructure ? t("Grid-wide") : ""
      ]
        .filter(Boolean)
        .join(" · ");
      return `<tr class="${selectedInstanceId === instance.id ? "selected" : ""}" data-select-instance="${instance.id}">
        <td>${escapeHtml(def?.name ?? instance.structureId)}</td>
        <td class="seMuted">${flags || "—"}</td>
        <td><button type="button" data-demolish-instance="${instance.id}">${t("Demolish")}</button></td>
      </tr>`;
    })
    .join("");
  return `<div class="seCard">
    <div class="seCardTitle">${t("Infrastructure")}</div>
    <table class="seTable">
      <colgroup><col style="width: 46%" /><col style="width: 34%" /><col style="width: 20%" /></colgroup>
      <thead><tr><th>${t("Structure")}</th><th>${t("Flags")}</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

function renderSelected(settlement: KingdomSettlement): string {
  const lot = selected?.grid === gridIndex ? selected.lot : null;
  const instance = selectedInstance(settlement);
  if (!instance) {
    if (lot == null) {
      return `<div class="seCard"><p class="seMuted">${t("Select a lot to build or manage a structure.")}</p></div>`;
    }
    const value = settlement.grids[gridIndex]?.lots[lot];
    if (value === "rubble") {
      return `<div class="seCard">
        <div class="seCardTitle">${t("Rubble")}</div>
        <p class="seMuted">${t("Rubble blocks building until Demolished.")}</p>
        <div class="seButtons"><button type="button" data-demolish-lot>${t("Demolish")}</button></div>
      </div>`;
    }
    return `<div class="seCard"><p class="seMuted">${t("Empty lot")}</p></div>`;
  }

  const def = structureDef(instance);
  if (!def) return "";
  const state = [instance.damaged ? t("Damaged") : "", def.traits.includes("residential") ? t("Residential") : ""]
    .filter(Boolean)
    .join(" · ");
  const upgrades = (def.upgradeTo ?? [])
    .map(id => STRUCTURES.find(candidate => candidate.id === id))
    .filter((candidate): candidate is StructureDef => Boolean(candidate));
  const upgradePicker = upgrades.length
    ? `<label class="seField">${t("Upgrade to")}<select id="seUpgradePick">${upgrades
        .map(
          candidate =>
            `<option value="${candidate.id}">${escapeHtml(
              t("{{name}} (lvl {{level}})", { name: candidate.name, level: candidate.level })
            )}</option>`
        )
        .join("")}</select></label>`
    : "";

  const buttons = [
    instance.damaged ? `<button type="button" data-repair>${t("Repair")}</button>` : "",
    upgrades.length ? `<button type="button" data-upgrade>${t("Upgrade")}</button>` : "",
    instance.lots.length
      ? `<button type="button" data-demolish-lot>${t("Demolish")}</button>`
      : def.flags?.border || def.flags?.infrastructure
        ? `<button type="button" data-demolish-instance="${instance.id}">${t("Demolish")}</button>`
        : ""
  ]
    .filter(Boolean)
    .join("");

  return `<div class="seCard">
    <div class="seCardTitle">${escapeHtml(def.name)}</div>
    <p class="seMuted">${t("Lots {{lots}}", { lots: instance.lots.length || "—" })} · ${t("DC {{dc}}", {
      dc: def.construction.dc
    })} · ${costLabel(def.cost)}${state ? ` · ${state}` : ""}</p>
    <p class="seMuted">${escapeHtml(def.effects)}</p>
    ${
      def.itemBonus
        ? `<p class="seMuted">${t("Item bonus +{{bonus}}", { bonus: def.itemBonus.bonus })}: ${escapeHtml(
            def.itemBonus.targets
          )}</p>`
        : ""
    }
    <div class="seButtons">${upgradePicker}${buttons}</div>
  </div>`;
}

function renderOutcome(): string {
  if (error) return `<div class="seCard seError">${escapeHtml(error)}</div>`;
  if (growthNote) return `<div class="seCard seResult">${escapeHtml(growthNote)}</div>`;
  if (!result) return "";
  const applied = result.applied.length
    ? `<br/><span class="seMuted">${escapeHtml(result.applied.join(", "))}</span>`
    : "";
  return `<div class="seCard seResult">
    <b>${escapeHtml(result.name)}</b> — <b>${result.check.degree.toUpperCase()}</b> (${result.check.total} vs ${
      result.check.dc
    })${applied}
  </div>`;
}

// --- handlers ---

function onClick(event: MouseEvent): void {
  const target = event.target as HTMLElement;
  const burg = currentBurg();
  const settlement = currentSettlement();
  if (!burg || !settlement) return;

  if (target.closest("#seClose")) {
    Dialog.close(DIALOG_ID);
    return;
  }
  const gridTab = target.closest<HTMLElement>("[data-grid-tab]")?.dataset.gridTab;
  if (gridTab) {
    gridIndex = Number(gridTab);
    selected = null;
    selectedInstanceId = null;
    render();
    return;
  }
  const demolishInstance = target.closest<HTMLElement>("[data-demolish-instance]")?.dataset.demolishInstance;
  if (demolishInstance) {
    apply(Kingdom.demolishStructure(burg.i, demolishInstance));
    selectedInstanceId = null;
    return;
  }
  if (target.closest("[data-build]")) {
    const def = STRUCTURES.find(candidate => candidate.id === buildId);
    if (!def) return;
    apply(
      Kingdom.buildStructure(burg.i, def.id, {
        grid: gridIndex,
        lots: def.lots > 0 ? placementFor(def) : [],
        skill: buildSkill,
        border: buildBorder
      })
    );
    return;
  }
  if (target.closest("[data-repair]")) {
    const instance = selectedInstance(settlement);
    if (!instance) return;
    apply(Kingdom.repairStructure(burg.i, instance.id, { skill: buildSkill }));
    return;
  }
  if (target.closest("[data-upgrade]")) {
    const instance = selectedInstance(settlement);
    const upgradeId = ensureEl(DIALOG_ID).querySelector<HTMLSelectElement>("#seUpgradePick")?.value;
    if (!instance || !upgradeId) return;
    apply(Kingdom.upgradeStructure(burg.i, instance.id, upgradeId, { grid: gridIndex, skill: buildSkill }));
    return;
  }
  if (target.closest("[data-demolish-lot]")) {
    if (!selected) return;
    apply(Kingdom.demolishLot(burg.i, selected.lot, { grid: selected.grid, skill: buildSkill }));
    return;
  }
  if (target.closest("[data-grow]")) {
    apply(Kingdom.growSettlement(burg.i));
    if (currentSettlement() && gridIndex >= currentSettlement()!.grids.length) gridIndex = 0;
    return;
  }
  const lotButton = target.closest<HTMLElement>("[data-lot]");
  if (lotButton) {
    selected = { grid: Number(lotButton.dataset.grid ?? 0), lot: Number(lotButton.dataset.lot ?? 0) };
    selectedInstanceId = lotButton.dataset.instance || null;
    error = null;
    result = null;
    growthNote = null;
    render();
    return;
  }
  const selectInstance = target.closest<HTMLElement>("[data-select-instance]")?.dataset.selectInstance;
  if (selectInstance) {
    selectedInstanceId = selectInstance;
    selected = null;
    error = null;
    result = null;
    growthNote = null;
    render();
  }
}

function handleChange(event: Event): void {
  const target = event.target as HTMLInputElement | HTMLSelectElement;
  const burg = currentBurg();
  if (!burg) return;
  const borderSide = target.dataset.borderSide as SettlementSide | undefined;
  if (borderSide) {
    const failure = Kingdom.setBorder(burg.i, gridIndex, borderSide, target.value as "land" | "water");
    if (failure) tip(failure, undefined, undefined, 3000);
    notifyChange?.();
    render();
    return;
  }
  if (target.id === "seStructurePick") {
    buildId = target.value;
    buildSkill = undefined;
    buildBorder = undefined;
    render();
    return;
  }
  if (target.id === "seSkillPick") {
    buildSkill = target.value as KingdomSkill;
    render();
    return;
  }
  if (target.id === "seBorderPick") {
    buildBorder = target.value as SettlementSide;
    render();
  }
}

function selectedInstance(settlement: KingdomSettlement): KingdomStructureInstance | undefined {
  const lot = selected?.grid === gridIndex ? selected.lot : null;
  if (lot != null) return structureAt(settlement, lot, gridIndex);
  if (!selectedInstanceId) return undefined;
  return settlement.structures.find(instance => instance.id === selectedInstanceId);
}

function placementFor(def: StructureDef): number[] | undefined {
  const settlement = currentSettlement();
  if (!settlement || !selected || selected.grid !== gridIndex) return undefined;
  const grid = settlement.grids[gridIndex];
  const block = Math.floor(selected.lot / 4);
  const free = blockLots(block).filter(lot => lot === selected!.lot || grid.lots[lot] === null);
  return free.slice(0, def.lots);
}

function apply(response: string | SettlementActionResult | SettlementGrowthResult): void {
  if (typeof response === "string") {
    error = response;
    result = null;
    growthNote = null;
  } else if ("check" in response) {
    error = null;
    result = response;
    growthNote = null;
  } else {
    error = null;
    result = null;
    growthNote = t("The settlement grew to {{type}} (+{{xp}} XP).", {
      type: t(SETTLEMENT_TYPES[response.to].name),
      xp: response.xp
    });
  }
  notifyChange?.();
  render();
}

// --- markup helpers ---

function structureTip(def: StructureDef, instance?: KingdomStructureInstance): string {
  const status = instance?.damaged ? `${t("Damaged")}. ` : "";
  return `${status}${def.name}: ${t("{{lots}} lots", { lots: def.lots })}, ${t("DC {{dc}}", {
    dc: def.construction.dc
  })}, ${costLabel(def.cost)}. ${def.effects}`;
}

function costLabel(cost: StructureDef["cost"]): string {
  const parts = [`${cost.rp} RP`];
  for (const commodity of ["lumber", "luxuries", "ore", "stone"] as const) {
    const amount = cost[commodity] ?? 0;
    if (amount) parts.push(`${amount} ${t(COMMODITY_LABELS[commodity])}`);
  }
  return parts.join(", ");
}

function shell(): string {
  return `<div id="${DIALOG_ID}" class="dialog">
    <style>
      #${DIALOG_ID} { width: 0; min-width: 100%; max-width: 100%; overflow-x: hidden; background-color: var(--bg-dialogs, #fafafa); box-sizing: border-box; }
      #${DIALOG_ID} > div { width: auto; }
      #${DIALOG_ID} .seHeader { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4em 1em; border-bottom: 1px solid #d4d4d4; padding-bottom: 4px; }
      #${DIALOG_ID} .seTitle { display: flex; align-items: baseline; gap: 0.6em; min-width: 0; }
      #${DIALOG_ID} .seName { font-weight: 700; color: #000; font-size: 1.1em; }
      #${DIALOG_ID} .seBadges { display: flex; flex-wrap: wrap; gap: 0.35em; justify-content: flex-end; }
      #${DIALOG_ID} .seBadge { border: 1px solid #d4d4d4; border-radius: 1em; padding: 0 0.55em; background: #f7f7f7; font-size: 0.88em; white-space: nowrap; }
      #${DIALOG_ID} .seBadge.warn { color: #8a5a00; border-color: #ffcc80; background: #fff3e0; }
      #${DIALOG_ID} .seBody { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 8px; margin-top: 8px; }
      #${DIALOG_ID} .seColumn { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
      #${DIALOG_ID} .seCard { border: 1px solid #d4d4d4; border-radius: 4px; padding: 6px 8px; background: #fff; min-width: 0; box-sizing: border-box; }
      #${DIALOG_ID} .seCardTitle { font-weight: bold; margin-bottom: 3px; }
      #${DIALOG_ID} .seMuted { opacity: 0.7; font-size: 0.9em; }
      #${DIALOG_ID} .seGrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; margin: 4px 0; }
      #${DIALOG_ID} .seBlock { border: 1px solid #d4d4d4; border-radius: 3px; padding: 3px; background: #fcfcfc; min-width: 0; }
      #${DIALOG_ID} .seBlock.locked { opacity: 0.35; background: #f4f4f4; }
      #${DIALOG_ID} .seBlockTitle { font-size: 0.78em; font-weight: 600; opacity: 0.85; margin-bottom: 2px; }
      #${DIALOG_ID} .seLots { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2px; }
      #${DIALOG_ID} .seLot { border: 1px solid #d4d4d4; border-radius: 2px; min-height: 2.5em; padding: 2px; font-size: 0.72em; line-height: 1.15; overflow: hidden; cursor: pointer; background: #fff; display: flex; align-items: center; justify-content: center; text-align: center; box-sizing: border-box; }
      #${DIALOG_ID} .seLot.empty { border-style: dashed; color: #999; }
      #${DIALOG_ID} .seLot.rubble { background: #eeeeee; font-style: italic; color: #777; }
      #${DIALOG_ID} .seLot.occupied { background: #f5f9ff; }
      #${DIALOG_ID} .seLot.selected { outline: 2px solid #4a90d9; outline-offset: -1px; }
      #${DIALOG_ID} .seLot.locked { cursor: default; }
      #${DIALOG_ID} .seTable { width: 100%; border-collapse: separate; border-spacing: 0; table-layout: fixed; margin: 0.3em 0; }
      #${DIALOG_ID} .seTable th { text-align: left; font-size: 0.82em; font-weight: 600; opacity: 0.8; padding: 0 0.3em; line-height: 1.7em; }
      #${DIALOG_ID} .seTable th, #${DIALOG_ID} .seTable td { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      #${DIALOG_ID} .seTable td { border-top: 1px solid #d4d4d4; padding: 0 0.3em; font-size: 0.9em; line-height: 1.6em; }
      #${DIALOG_ID} .seTable select { width: 100%; max-width: none; min-width: 0; appearance: none; border: 0; background: none; padding: 0; margin: 0; font: inherit; line-height: inherit; color: inherit; cursor: pointer; }
      #${DIALOG_ID} .seBorders tr.selected, #${DIALOG_ID} .seTable tr.selected { background: #eef5ff; cursor: pointer; }
      #${DIALOG_ID} .seField { display: flex; flex-direction: column; gap: 2px; font-size: 0.85em; min-width: 0; flex: 1 1 8em; }
      #${DIALOG_ID} .seField select { width: 100%; max-width: 100%; min-width: 0; }
      #${DIALOG_ID} .seButtons { display: flex; flex-wrap: wrap; gap: 0.4em; align-items: flex-end; margin: 0.3em 0; }
      #${DIALOG_ID} .seTabs { margin: 0 0 4px; }
      #${DIALOG_ID} .seTab { border: 1px solid #d4d4d4; background: #f7f7f7; padding: 1px 8px; cursor: pointer; }
      #${DIALOG_ID} .seTab.active { background: #e3e3e3; font-weight: bold; }
      #${DIALOG_ID} .seChecks { display: flex; flex-direction: column; gap: 2px; font-size: 0.9em; margin: 3px 0; }
      #${DIALOG_ID} .seInfraFlags { display: flex; flex-wrap: wrap; gap: 0.2em 0.8em; font-size: 0.85em; margin-top: 4px; }
      #${DIALOG_ID} .seChecks .ok { color: #2e7d32; }
      #${DIALOG_ID} .seChecks .bad { color: #b71c1c; }
      #${DIALOG_ID} .seResult { border-left: 3px solid #4a90d9; background: #f7fbff; font-size: 0.9em; }
      #${DIALOG_ID} .seError { border-left: 3px solid #b71c1c; background: #fff5f5; font-size: 0.9em; }
      #${DIALOG_ID} .seFooter { display: flex; justify-content: flex-end; margin-top: 8px; }
      @media (max-width: 760px) { #${DIALOG_ID} .seBody { grid-template-columns: minmax(0, 1fr); } }
    </style>
    <div id="seHeader"></div>
    <div id="seBody"></div>
    <div id="seFooter" class="seFooter"></div>
  </div>`;
}
