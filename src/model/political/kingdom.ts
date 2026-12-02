// Kingmaker kingdom sheet model: CRUD on state.kingdom plus derived values.
// Read-only over pack; see docs/plans/kingdom-sheet.md. Warfare (Appendix 3) out of scope.

import type { KingdomFeatDef, SizeTier } from "@/data/kingmaker";
import {
  ABILITY_LABELS,
  ABILITY_RUINS,
  BASE_CONTROL_DC,
  GOVERNMENTS,
  KINGDOM_FEATS,
  KINGDOM_SKILLS,
  LEADERSHIP_ROLES,
  MILESTONES,
  PROFICIENCY_LIMITS,
  SETTLEMENT_TYPES,
  SKILL_LABELS,
  sizeTier,
  TERRAIN_RP_COST,
  unrestPenalty as unrestPenaltyOf
} from "@/data/kingmaker";
import { ACTIVITIES } from "@/data/kingmaker-activities";
import { EVENTS, type EventDef, RANDOM_EVENT_TABLE } from "@/data/kingmaker-events";
import { STRUCTURES, type StructureDef } from "@/data/kingmaker-structures";
import { Pack } from "@/model/graph/pack-generator";
import {
  blockHasResidential,
  blockHasStructure,
  blockLots,
  blockOfLot,
  blockOfLots,
  createGrid,
  ensureSettlement as ensureBurgSettlement,
  findFreeLots,
  isBlockBuildable,
  isOvercrowded,
  lotIsValid,
  lotsAvailable,
  makeRubble,
  provinceDistances,
  rankAtLeast,
  settlementCapacity,
  settlementConsumption,
  settlementGrowth,
  settlementHasWaterBorder,
  settlementInfluence,
  settlementMaxItemBonus,
  structureAt,
  structureDef,
  structureIsActive
} from "@/model/political/kingdom-settlements";
import type {
  Commodity,
  KingdomAbility,
  KingdomEffect,
  KingdomSettlement,
  KingdomSheet,
  KingdomSkill,
  KingdomStructureInstance,
  PendingBuild,
  ProficiencyRank,
  RuinKind,
  SettlementSide,
  SettlementType
} from "@/types/kingdom";
import { rand } from "@/utils/probability-utils";
import {
  provinceYield,
  scoreFromSelections,
  seededProficiencies,
  settlementsOf as seedSettlements,
  kingdomSize as seedSize,
  suggestKingdom,
  territoryOf,
  workedCommodity
} from "./kingdom-seed";

export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function proficiencyBonus(rank: ProficiencyRank | undefined, level: number): number {
  return rank ? level + 2 : 0;
}

/** Trained-skills cap: 6 at level 1, +1 per skill increase gate (levels 3, 5, 7…) */
export function trainedCap(sheet: KingdomSheet): number {
  return PROFICIENCY_LIMITS.maxTrainedAtLevel1 + Math.max(0, Math.floor((sheet.level - 1) / 2));
}

/** Unmet prerequisite text, or null when the feat can be taken */
export function featEligible(sheet: KingdomSheet, feat: KingdomFeatDef): string | null {
  if (feat.level > sheet.level) return `Requires kingdom level ${feat.level}`;
  if (!feat.prerequisites || feat.prerequisites === "—") return null;
  for (const part of feat.prerequisites.split(",").map(p => p.trim())) {
    const trainedSkill = part.match(/^trained in (\w+)$/i);
    if (trainedSkill) {
      const skill = (Object.keys(SKILL_LABELS) as KingdomSkill[]).find(
        candidate => SKILL_LABELS[candidate].toLowerCase() === trainedSkill[1].toLowerCase()
      );
      if (!skill) return `Requires trained in ${trainedSkill[1]}`;
      if (!sheet.proficiencies[skill]) return `Requires trained in ${SKILL_LABELS[skill]}`;
      continue;
    }
    const trainedCount = part.match(/^trained in at least (\d+) skills?$/i);
    if (trainedCount) {
      const trained = Object.keys(sheet.proficiencies).length;
      if (trained < Number(trainedCount[1])) return `Requires training in at least ${trainedCount[1]} skills`;
      continue;
    }
    const abilityScore = part.match(/^(Culture|Economy|Loyalty|Stability) (\d+)$/i);
    if (abilityScore) {
      const ability = abilityScore[1].toLowerCase() as KingdomAbility;
      if (sheet.abilities[ability] < Number(abilityScore[2]))
        return `Requires ${ABILITY_LABELS[ability]} ${abilityScore[2]}`;
    }
  }
  return null;
}

/** Status bonus from invested leadership roles whose key ability matches (+1, +2 at 8, +3 at 16) */
export function investedStatusBonus(sheet: KingdomSheet, ability: KingdomAbility): number {
  const bonus = sheet.level >= 16 ? 3 : sheet.level >= 8 ? 2 : 1;
  const invested = Object.entries(sheet.leaders).some(
    ([role, leader]) => leader?.invested && LEADERSHIP_ROLES[role as keyof typeof LEADERSHIP_ROLES].ability === ability
  );
  return invested ? bonus : 0;
}

export type CheckDegree = "cs" | "s" | "f" | "cf";
export interface KingdomCheckResult {
  roll: number;
  natural: number;
  total: number;
  dc: number;
  degree: CheckDegree;
}
export interface ActivityAttempt {
  activityId: string;
  name: string;
  check: KingdomCheckResult;
  text: string;
  applied: string[];
}
export interface EventResolution {
  event: EventDef;
  check: KingdomCheckResult;
  text: string;
  applied: string[];
  continuous: boolean;
}
export interface TurnXpResult {
  gained: number;
  leveledTo?: number;
  notes: string[];
}

export interface SettlementActionResult {
  action: "build" | "repair" | "upgrade" | "demolish";
  name: string;
  check: KingdomCheckResult;
  built: boolean;
  rubble: boolean;
  applied: string[];
}

export interface StructureOptions {
  grid?: number;
  lots?: number[];
  skill?: KingdomSkill;
  /** wall or bridge side */
  border?: SettlementSide;
}

export interface DemolishOptions {
  grid?: number;
  skill?: KingdomSkill;
  /** commodity recovered on a critical success */
  commodity?: Commodity;
}

export interface SettlementGrowthResult {
  from: SettlementType;
  to: SettlementType;
  xp: number;
  milestone?: string;
  leveledTo?: number;
}

/** First-growth XP milestones (shared with MILESTONES in src/data/kingmaker.ts) */
const GROWTH_MILESTONES: Record<Exclude<SettlementType, "village">, string> = {
  town: "firstTown",
  city: "firstCity",
  metropolis: "firstMetropolis"
};

const DEGREES: CheckDegree[] = ["cf", "f", "s", "cs"];

/** Commodity keys of a structure cost, in display order */
const COMMODITY_COST_KEYS = ["lumber", "luxuries", "ore", "stone"] as const;

/** Roll a dice expression like "1d4", "2d6" or "1d4+1" (count defaults to 1) */
export function rollExpression(expression: string): number {
  const match = expression.match(/^(\d*)d(\d+)([+-]\d+)?$/i);
  if (!match) {
    const flat = Number(expression);
    return Number.isFinite(flat) ? flat : 0;
  }
  const count = Number(match[1]) || 1;
  const sides = Number(match[2]) || 6;
  const modifier = Number(match[3] ?? 0) || 0;
  let total = 0;
  for (let index = 0; index < count; index += 1) total += rand(1, sides);
  return total + modifier;
}

function degreeOf(total: number, dc: number): CheckDegree {
  if (total >= dc + 10) return "cs";
  if (total >= dc) return "s";
  if (total <= dc - 10) return "cf";
  return "f";
}

function shiftDegree(degree: CheckDegree, step: number): CheckDegree {
  return DEGREES[Math.min(3, Math.max(0, DEGREES.indexOf(degree) + step))];
}

/** Region activities that change a province's sheet-side state */
const REGION_IMPROVEMENTS: Record<string, "cleared" | "farmland" | "workSite" | "fortified" | "roads" | "river"> = {
  clearHex: "cleared",
  establishFarmland: "farmland",
  establishWorkSite: "workSite",
  fortifyHex: "fortified",
  buildRoads: "roads",
  irrigation: "river"
};

const TURN_PHASES = ["upkeep", "commerce", "activity", "event"] as const;
type TurnPhase = (typeof TURN_PHASES)[number];

const ACTIVITY_GROUPS: Record<string, "leadership" | "region" | "civic"> = {
  activity1: "leadership",
  activity2: "region",
  activity3: "civic"
};

/** What the kingdom earns each turn from its provinces, plus its upkeep baseline */
export interface KingdomIncome {
  rp: { count: number; die: string; expected: number };
  commodities: Record<Commodity, { perTurn: number; potential: number; storage: number }>;
  consumption: number;
  /** Consumption cancelled by Farmland in settlement influence */
  foodOffset: number;
}

class KingdomModule {
  has(stateId: number): boolean {
    return Boolean(pack.states[stateId]?.kingdom);
  }

  get(stateId: number): KingdomSheet | undefined {
    return pack.states[stateId]?.kingdom;
  }

  /** Create a sheet from FMG-derived suggestions plus user overrides */
  create(
    stateId: number,
    overrides: Partial<Pick<KingdomSheet, "name" | "charter" | "government" | "heartland" | "fameInfamy">> = {}
  ): KingdomSheet {
    const state = pack.states[stateId];
    if (!state || state.removed) throw new Error(`Cannot create a kingdom sheet for state ${stateId}`);
    const { sheet } = suggestKingdom(stateId);
    const kingdom = { ...sheet, ...overrides } as KingdomSheet;
    // identity selections drive abilities, feats and proficiencies: recompute if any were overridden
    if (overrides.charter || overrides.government || overrides.heartland) {
      kingdom.abilities = scoreFromSelections(kingdom.charter!, kingdom.government!, kingdom.heartland!);
      kingdom.feats = [GOVERNMENTS[kingdom.government!].feat];
      kingdom.proficiencies = seededProficiencies(kingdom.government!);
    }
    state.kingdom = kingdom;
    Pack.markChanged();
    return kingdom;
  }

  remove(stateId: number): void {
    const state = pack.states[stateId];
    if (state?.kingdom) {
      delete state.kingdom;
      for (const burg of pack.burgs) {
        if (burg?.state === stateId && burg.kingdom) delete burg.kingdom;
      }
      Pack.markChanged();
    }
  }

  /** FMG-derived suggestions for the sheet, without touching the state */
  suggest(stateId: number): ReturnType<typeof suggestKingdom> {
    return suggestKingdom(stateId);
  }

  /** The state's burgs as Kingmaker settlements (stored growth type and structures win) */
  settlementsOf(stateId: number): ReturnType<typeof seedSettlements> {
    return seedSettlements(stateId).map(settlement => {
      const stored = pack.burgs[settlement.burgId]?.kingdom;
      if (!stored) return settlement;
      return { ...settlement, type: stored.type, consumption: settlementConsumption(stored) };
    });
  }

  /** Create the Urban Grid on first access; see kingdom-settlements.ts */
  ensureSettlement(burgId: number): KingdomSettlement | null {
    return ensureBurgSettlement(burgId);
  }

  /** Re-derive territory and relations from the map; user-owned values (RP, Ruin, XP…) are kept */
  syncFromMap(stateId: number): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    const { sheet: fresh, provinces } = suggestKingdom(stateId);
    sheet.provinces = Object.fromEntries(provinces.map(province => [province.id, province]));
    sheet.relations = fresh.relations ?? [];
    Pack.markChanged();
  }

  /** Edit the treasury: resource points (non-negative integer) */
  setRp(stateId: number, value: number): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    sheet.rp = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
    Pack.markChanged();
  }

  /** Edit a commodity stockpile, clamped to that commodity's storage cap */
  setCommodity(stateId: number, commodity: Commodity, value: number): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    const cap = this.storage(stateId, commodity);
    sheet.commodities[commodity] = Math.min(cap, Math.max(0, Math.floor(Number.isFinite(value) ? value : 0)));
    Pack.markChanged();
  }

  /** Edit Unrest */
  setUnrest(stateId: number, value: number): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    sheet.unrest = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
    Pack.markChanged();
  }

  /** Edit one Ruin's points and/or penalty */
  setRuin(stateId: number, kind: RuinKind, patch: { points?: number; penalty?: number }): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    const ruin = sheet.ruins[kind];
    if (patch.points != null && Number.isFinite(patch.points)) ruin.points = Math.max(0, Math.floor(patch.points));
    if (patch.penalty != null && Number.isFinite(patch.penalty)) ruin.penalty = Math.max(0, Math.floor(patch.penalty));
    Pack.markChanged();
  }

  /** Edit Fame/Infamy points (max 3) */
  setFame(stateId: number, value: number): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    sheet.famePoints = Math.min(3, Math.max(0, Math.floor(Number.isFinite(value) ? value : 0)));
    Pack.markChanged();
  }

  /** Change charter, government, heartland or reputation; abilities recompute, the government feat swaps */
  setIdentity(
    stateId: number,
    identity: Partial<Pick<KingdomSheet, "charter" | "government" | "heartland" | "fameInfamy">>
  ): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    const oldGovernment = sheet.government;
    if (identity.charter && identity.charter !== sheet.charter) {
      sheet.charter = identity.charter;
      sheet.abilities = scoreFromSelections(sheet.charter, sheet.government!, sheet.heartland!);
    }
    if (identity.heartland && identity.heartland !== sheet.heartland) {
      sheet.heartland = identity.heartland;
      sheet.abilities = scoreFromSelections(sheet.charter!, sheet.government!, sheet.heartland);
    }
    if (identity.government && identity.government !== sheet.government) {
      sheet.government = identity.government;
      sheet.abilities = scoreFromSelections(sheet.charter!, sheet.government, sheet.heartland!);
      // swap the government's bonus feat if the old one is still the granted entry
      if (oldGovernment) {
        const oldFeat = GOVERNMENTS[oldGovernment].feat;
        const index = sheet.feats.indexOf(oldFeat);
        if (index >= 0) sheet.feats.splice(index, 1);
        if (!sheet.feats.includes(GOVERNMENTS[sheet.government].feat))
          sheet.feats.push(GOVERNMENTS[sheet.government].feat);
      }
    }
    if (identity.fameInfamy) sheet.fameInfamy = identity.fameInfamy;
    Pack.markChanged();
  }

  /** Set a skill's rank (untrained/trained). Returns an error reason, or null on success */
  setSkillRank(sheet: KingdomSheet, skill: KingdomSkill, rank: string): string | null {
    if (rank !== "untrained" && rank !== "trained") return `Unknown rank ${rank}`;
    if (rank === "untrained") {
      delete sheet.proficiencies[skill];
      Pack.markChanged();
      return null;
    }
    const trained = Object.keys(sheet.proficiencies).length;
    const cap = trainedCap(sheet);
    if (!sheet.proficiencies[skill] && trained >= cap) {
      return `At most ${cap} skills can be trained at level ${sheet.level}`;
    }
    sheet.proficiencies[skill] = "trained";
    Pack.markChanged();
    return null;
  }

  /** Add a kingdom feat if the kingdom qualifies. Returns an error reason, or null on success */
  addFeat(sheet: KingdomSheet, featId: string): string | null {
    const feat = KINGDOM_FEATS.find(candidate => candidate.id === featId);
    if (!feat) return `Unknown feat ${featId}`;
    const repeatable = featId === "kingdomAssurance" || featId === "skillTraining";
    if (!repeatable && sheet.feats.includes(featId)) return `${feat.name} is already taken`;
    const unmet = featEligible(sheet, feat);
    if (unmet) return unmet;
    sheet.feats.push(featId);
    Pack.markChanged();
    return null;
  }

  /** Remove the first entry of a feat */
  removeFeat(sheet: KingdomSheet, featId: string): void {
    const index = sheet.feats.indexOf(featId);
    if (index >= 0) {
      sheet.feats.splice(index, 1);
      Pack.markChanged();
    }
  }

  // --- checks & effects (phase 4) ---

  /** Roll a kingdom skill check: d20 + modifier, degree shifts on natural 20/1, Fame on a critical success */
  check(stateId: number, skill: KingdomSkill, dc: number, bonus = 0): KingdomCheckResult {
    const sheet = this.get(stateId)!;
    const natural = rand(1, 20);
    const total = natural + this.skillModifier(sheet, skill) + bonus;
    let degree = degreeOf(total, dc);
    if (natural === 20) degree = shiftDegree(degree, 1);
    if (natural === 1) degree = shiftDegree(degree, -1);
    if (degree === "cs") this.addFame(sheet, 1);
    Pack.markChanged();
    return { roll: natural, natural, total, dc, degree };
  }

  flatCheck(dc: number): { roll: number; success: boolean } {
    const roll = rand(1, 20);
    return { roll, success: roll >= dc };
  }

  /** Pay RP, applying the debt rule (drain to 0, then +1 to the lowest Ruin unless one is chosen) */
  spendRp(stateId: number, amount: number, ruinKind?: RuinKind): void {
    const sheet = this.get(stateId);
    if (!sheet || amount <= 0) return;
    if (sheet.rp >= amount) {
      sheet.rp -= amount;
    } else {
      sheet.rp = 0;
      this.addRuinPoints(sheet, ruinKind ?? lowestRuin(sheet), 1);
    }
    Pack.markChanged();
  }

  // --- turn lifecycle (phase 4) ---

  /** Upkeep step 3: roll Resource Dice into RP and gather Work Site commodities (storage-capped) */
  rollResourceCollection(stateId: number): string | null {
    const sheet = this.get(stateId);
    if (!sheet) return "No kingdom sheet";
    if (sheet.turnFlags.upkeepResources) return "Resource Dice already rolled this turn";
    const { count, die } = this.resourceDice(stateId);
    const sides = Number(die.split("d")[1]) || 4;
    let total = 0;
    for (let index = 0; index < count; index += 1) total += rand(1, sides);
    sheet.rp += total;
    const gained: Partial<Record<Commodity, number>> = {};
    for (const province of territoryOf(stateId)) {
      const stored = sheet.provinces[province.id];
      const worked = workedCommodity(province, stored?.improvements ?? province.improvements);
      if (!worked) continue;
      const gain = Math.min(
        provinceYield(province, worked),
        this.storage(stateId, worked) - (sheet.commodities[worked] ?? 0)
      );
      if (gain > 0) {
        sheet.commodities[worked] = (sheet.commodities[worked] ?? 0) + gain;
        gained[worked] = (gained[worked] ?? 0) + gain;
      }
    }
    sheet.turnFlags.upkeepResources = true;
    const commodityText = Object.entries(gained)
      .map(([commodity, amount]) => `+${amount} ${commodity}`)
      .join(", ");
    this.logEntry(sheet, `Upkeep: rolled ${count}×${die} = ${total} RP${commodityText ? `; ${commodityText}` : ""}`);
    Pack.markChanged();
    return null;
  }

  /** Upkeep step 2: apply Unrest adjustments and the ≥10 / ≥20 consequences */
  adjustUnrest(stateId: number, ruinKind?: RuinKind): string | null {
    const sheet = this.get(stateId);
    if (!sheet) return "No kingdom sheet";
    if (sheet.turnFlags.upkeepUnrest) return "Unrest already adjusted this turn";
    let note = "";
    const overcrowded = pack.burgs.filter(
      burg => burg && !burg.removed && burg.state === stateId && burg.kingdom && isOvercrowded(burg.kingdom)
    ).length;
    if (overcrowded > 0) {
      sheet.unrest += overcrowded;
      note += `; +${overcrowded} Unrest (Overcrowded)`;
    }
    if (sheet.unrest >= 10) {
      const points = rollExpression("1d10");
      const kind = ruinKind ?? lowestRuin(sheet);
      this.addRuinPoints(sheet, kind, points);
      note += `; +${points} ${kind} points`;
      if (!this.flatCheck(11).success) note += "; DC 11 failed — a province would be lost (apply on the map)";
    }
    sheet.turnFlags.upkeepUnrest = true;
    sheet.turnFlags.anarchy = sheet.unrest >= 20;
    this.logEntry(sheet, `Upkeep: Unrest ${sheet.unrest}${note}`);
    Pack.markChanged();
    return null;
  }

  /** Upkeep step 4: pay Consumption with Food, 5 RP per unpaid point, or +1d4 Unrest */
  payConsumption(stateId: number, method: "food" | "rp" | "unrest"): string | null {
    const sheet = this.get(stateId);
    if (!sheet) return "No kingdom sheet";
    if (sheet.turnFlags.upkeepConsumption) return "Consumption already paid this turn";
    const income = this.income(stateId);
    const required = Math.max(0, income.consumption - income.foodOffset);
    if (required === 0) {
      sheet.turnFlags.upkeepConsumption = true;
      Pack.markChanged();
      return null;
    }
    if (method === "food") {
      if ((sheet.commodities.food ?? 0) < required) return `Not enough Food (${required} needed)`;
      sheet.commodities.food -= required;
      this.logEntry(sheet, `Upkeep: paid ${required} Food`);
    } else if (method === "rp") {
      this.spendRp(stateId, required * 5);
      this.logEntry(sheet, `Upkeep: paid ${required} Consumption with ${required * 5} RP`);
    } else {
      const unrest = rollExpression("1d4");
      sheet.unrest += unrest;
      this.logEntry(sheet, `Upkeep: unpaid Consumption, +${unrest} Unrest`);
    }
    sheet.turnFlags.upkeepConsumption = true;
    Pack.markChanged();
    return null;
  }

  /** Commerce step 1: Collect Taxes (Trade) or the DC 11 flat alternative */
  collectTaxes(stateId: number, alternative = false): string | null {
    const sheet = this.get(stateId);
    if (!sheet) return "No kingdom sheet";
    if (sheet.turnFlags.commerceTaxes) return "Taxes already handled this turn";
    sheet.turnFlags.commerceTaxes = true;
    if (alternative) {
      const check = this.flatCheck(11);
      if (check.success) sheet.unrest = Math.max(0, sheet.unrest - 1);
      this.logEntry(sheet, `Commerce: skipped taxes (DC 11 flat ${check.roll})${check.success ? ", Unrest −1" : ""}`);
      Pack.markChanged();
      return null;
    }
    const result = this.check(stateId, "trade", this.controlDc(stateId));
    if (result.degree === "cs" || result.degree === "s") {
      const value = result.degree === "cs" ? 2 : 1;
      sheet.modifiers.push({
        source: "Collect Taxes",
        type: "circumstance",
        value,
        scope: "economy",
        until: "endOfTurn"
      });
    } else if (result.degree === "f") {
      sheet.unrest += 1;
    } else {
      sheet.unrest += 2;
      this.addRuinPoints(sheet, lowestRuin(sheet), 1);
    }
    this.logEntry(sheet, `Commerce: Collect Taxes ${result.degree.toUpperCase()} (${result.total} vs ${result.dc})`);
    Pack.markChanged();
    return null;
  }

  /** Commerce step 3: Trade Commodities (up to 4) for bonus Resource Dice next turn */
  tradeCommodities(stateId: number, commodity: Commodity, amount: number): string | null {
    const sheet = this.get(stateId);
    if (!sheet) return "No kingdom sheet";
    if (sheet.turnFlags.commerceTrade) return "Commodities already traded this turn";
    const traded = Math.min(4, Math.max(1, Math.floor(amount)));
    if ((sheet.commodities[commodity] ?? 0) < traded) return `Not enough ${commodity} to trade`;
    sheet.commodities[commodity] -= traded;
    const result = this.check(stateId, "industry", this.controlDc(stateId));
    if (result.degree === "cs") sheet.bonusDice += traded * 2;
    else if (result.degree === "s") sheet.bonusDice += traded;
    else if (result.degree === "f") sheet.bonusDice += 1;
    sheet.turnFlags.commerceTrade = true;
    this.logEntry(sheet, `Commerce: traded ${traded} ${commodity} — ${result.degree.toUpperCase()}`);
    Pack.markChanged();
    return null;
  }

  /**
   * Attempt a Leadership/Region/Civic activity: validates the step, counts, targets and costs,
   * rolls the check, applies the outcome effects and records the attempt.
   */
  attemptActivity(
    stateId: number,
    activityId: string,
    options: { skill?: KingdomSkill; provinceId?: string; commodity?: Commodity } = {}
  ): string | ActivityAttempt {
    const sheet = this.get(stateId);
    if (!sheet) return "No kingdom sheet";
    const activity = ACTIVITIES.find(candidate => candidate.id === activityId);
    if (!activity) return `Unknown activity ${activityId}`;
    const group = ACTIVITY_GROUPS[activity.step];
    if (!group) return "Not an Activity-phase activity";
    if (sheet.turnFlags.anarchy && activityId !== "quellUnrest") return "In anarchy only Quell Unrest may be attempted";
    const budget = this.activityBudgetError(stateId, group);
    if (budget) return budget;

    const provinceId = options.provinceId;
    const province = provinceId
      ? (sheet.provinces[provinceId] ?? territoryOf(stateId).find(p => p.id === provinceId))
      : undefined;
    const improvement = REGION_IMPROVEMENTS[activityId];
    if (improvement && group === "region") {
      if (!province) return "Choose a province";
      if (improvement === "workSite") {
        const commodity = options.commodity;
        if (!commodity) return "Choose a commodity for the Work Site";
        if (!province.deposits?.some(deposit => deposit.commodity === commodity))
          return `No ${commodity} deposits in ${province.name ?? province.id}`;
      }
      if (improvement === "farmland") {
        const fertile =
          province.deposits?.some(deposit => deposit.commodity === "food") ||
          province.terrain === "plains" ||
          province.terrain === "hills";
        if (!fertile) return `${province.name ?? province.id} cannot become Farmland`;
      }
      this.spendRp(stateId, TERRAIN_RP_COST[province.terrain]);
    }

    const skill = options.skill && activity.skills.includes(options.skill) ? options.skill : activity.skills[0];
    let dc = this.controlDc(stateId);
    if (activityId === "focusedAttention") dc = 20;
    if (activityId === "establishFarmland" && province?.terrain === "hills") dc += 5;
    const itemBonus = this.itemBonusFor(stateId, activityId, skill, provinceId);
    const result = this.check(stateId, skill, dc, itemBonus);
    const applied = this.applyEffect(stateId, sheet, activity.effects?.[result.degree]);
    if (improvement && group === "region" && province && (result.degree === "cs" || result.degree === "s")) {
      this.applyRegionImprovement(sheet, province, improvement, options.commodity);
    }
    sheet.turnFlags[`activity:${group}`] = Number(sheet.turnFlags[`activity:${group}`] ?? 0) + 1;
    this.logEntry(
      sheet,
      `${activity.name}: ${result.degree.toUpperCase()} (${result.total} vs ${result.dc})${applied.length ? ` — ${applied.join(", ")}` : ""}`
    );
    Pack.markChanged();
    return { activityId, name: activity.name, check: result, text: activity.outcomes[result.degree], applied };
  }

  // --- settlement building (phase 5) ---

  /** Shared per-turn activity budget (civic = one per settlement) */
  private activityBudgetError(stateId: number, group: "leadership" | "region" | "civic"): string | null {
    const sheet = this.get(stateId);
    if (!sheet) return "No kingdom sheet";
    const limit = group === "civic" ? Math.max(1, this.settlementsOf(stateId).length) : 3;
    const used = Number(sheet.turnFlags[`activity:${group}`] ?? 0);
    return used >= limit ? `No ${group} activities left this turn` : null;
  }

  private consumeActivity(stateId: number, group: "leadership" | "region" | "civic"): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    sheet.turnFlags[`activity:${group}`] = Number(sheet.turnFlags[`activity:${group}`] ?? 0) + 1;
  }

  private settlementContext(
    burgId: number
  ): { stateId: number; sheet: KingdomSheet; settlement: KingdomSettlement } | string {
    const burg = pack.burgs[burgId];
    if (!burg || burg.removed) return "No burg";
    const stateId = burg.state;
    if (!stateId) return "The burg belongs to no state";
    const sheet = this.get(stateId);
    if (!sheet) return "Found a kingdom first";
    const settlement = ensureBurgSettlement(burgId);
    if (!settlement) return "Cannot create the settlement grid";
    return { stateId, sheet, settlement };
  }

  /** Choose a grid border while the grid is still empty (rules: fixed at founding) */
  setBorder(burgId: number, gridIndex: number, side: SettlementSide, kind: "land" | "water"): string | null {
    const context = this.settlementContext(burgId);
    if (typeof context === "string") return context;
    const { sheet, settlement } = context;
    const grid = settlement.grids[gridIndex];
    if (!grid) return "Invalid grid";
    if (settlement.structures.some(instance => instance.grid === gridIndex))
      return "Borders are fixed once the grid has structures";
    if (kind !== "land" && kind !== "water") return "Unknown border kind";
    if (kind === "water") {
      const provinceId = this.burgProvinceId(burgId);
      const province = provinceId ? sheet.provinces[provinceId] : undefined;
      if (!(province?.hasRiver || province?.hasLake || province?.terrain === "swamps"))
        return "This settlement has no water to border";
    }
    grid.borders[side] = kind;
    Pack.markChanged();
    return null;
  }

  private structureCostError(sheet: KingdomSheet, cost: StructureDef["cost"]): string | null {
    if (sheet.rp < cost.rp) return `Not enough RP (${cost.rp} needed)`;
    for (const commodity of COMMODITY_COST_KEYS) {
      const amount = cost[commodity] ?? 0;
      if ((sheet.commodities[commodity] ?? 0) < amount) return `Not enough ${commodity} (${amount} needed)`;
    }
    return null;
  }

  private payStructureCost(sheet: KingdomSheet, cost: StructureDef["cost"]): void {
    sheet.rp -= cost.rp;
    for (const commodity of COMMODITY_COST_KEYS) sheet.commodities[commodity] -= cost[commodity] ?? 0;
  }

  private scaleCost(cost: StructureDef["cost"], scale: number): StructureDef["cost"] {
    const scaled: StructureDef["cost"] = { rp: Math.ceil(cost.rp * scale) };
    for (const commodity of COMMODITY_COST_KEYS) {
      const amount = Math.ceil((cost[commodity] ?? 0) * scale);
      if (amount) scaled[commodity] = amount;
    }
    return scaled;
  }

  /** Cost of an upgrade: the new structure's cost minus the old one's */
  private costDifference(cost: StructureDef["cost"], oldCost: StructureDef["cost"]): StructureDef["cost"] {
    const difference: StructureDef["cost"] = { rp: Math.max(0, cost.rp - oldCost.rp) };
    for (const commodity of COMMODITY_COST_KEYS) {
      const amount = Math.max(0, (cost[commodity] ?? 0) - (oldCost[commodity] ?? 0));
      if (amount) difference[commodity] = amount;
    }
    return difference;
  }

  private refundCommodities(stateId: number, sheet: KingdomSheet, cost: StructureDef["cost"], scale: number): string[] {
    const applied: string[] = [];
    for (const commodity of COMMODITY_COST_KEYS) {
      const amount = Math.floor((cost[commodity] ?? 0) * scale);
      if (!amount) continue;
      const cap = this.storage(stateId, commodity);
      const gain = Math.min(amount, cap - (sheet.commodities[commodity] ?? 0));
      if (gain <= 0) continue;
      sheet.commodities[commodity] += gain;
      applied.push(`+${gain} ${commodity}`);
    }
    return applied;
  }

  private structureSkill(
    sheet: KingdomSheet,
    def: StructureDef,
    requested?: KingdomSkill
  ): { skill: KingdomSkill } | string {
    const skill = requested && def.construction.skills.includes(requested) ? requested : def.construction.skills[0];
    if (!rankAtLeast(sheet.proficiencies[skill], def.construction.rank)) {
      return `${def.name} requires ${def.construction.rank} ${SKILL_LABELS[skill]}`;
    }
    return { skill };
  }

  private structureValidation(
    sheet: KingdomSheet,
    stateId: number,
    burgId: number,
    settlement: KingdomSettlement,
    def: StructureDef,
    ignoreId?: string
  ): string | null {
    if (def.level > sheet.level) return `${def.name} requires kingdom level ${def.level}`;
    if (def.flags?.capitalOnly && pack.states[stateId]?.capital !== burgId)
      return `${def.name} can only be built in the capital`;
    if (def.flags?.requiresWaterBorder && !settlementHasWaterBorder(settlement))
      return `${def.name} requires a water border`;
    if (def.traits.includes("edifice")) {
      const duplicate = settlement.structures.some(
        instance => instance.id !== ignoreId && instance.structureId === def.id && !instance.rubble
      );
      if (duplicate) return `${def.name} is already built (Edifice)`;
    }
    return null;
  }

  private placementError(
    settlement: KingdomSettlement,
    grid: number,
    lots: number[],
    count: number,
    ignoreId?: string
  ): string | null {
    if (count === 0) return null;
    if (lots.length !== count) return `Choose ${count} lots`;
    const block = blockOfLots(lots);
    if (block == null) return "All lots must be in one block";
    if (!isBlockBuildable(settlement.type, block, grid)) return "That block is not buildable yet";
    if (!lotsAvailable(settlement, grid, lots, ignoreId)) return "Those lots are occupied";
    return null;
  }

  private blockRulesError(
    settlement: KingdomSettlement,
    def: StructureDef,
    grid: number,
    lots: number[]
  ): string | null {
    if (!lots.length) return null;
    const block = blockOfLots(lots);
    if (block == null) return null;
    if (def.flags?.noResidentialBlock && blockHasResidential(settlement, grid, block))
      return `${def.name} cannot share a block with Residential structures`;
    if (def.flags?.blockRequires && !blockHasStructure(settlement, grid, block, def.flags.blockRequires))
      return `${def.name} needs ${def.flags.blockRequires.join(" or ")} in the same block`;
    return null;
  }

  private borderFor(
    def: StructureDef,
    settlement: KingdomSettlement,
    grid: number,
    requested: SettlementSide | undefined,
    fallback: SettlementSide | undefined,
    allowExisting: boolean
  ): { border?: SettlementSide } | string {
    if (!def.flags?.border) return {};
    const border = requested ?? fallback;
    if (!border) return `Choose a border for ${def.name}`;
    const data = settlement.grids[grid];
    if (def.flags.border === "bridge") {
      if (data.borders[border] !== "water") return "Bridges need a water border";
      if (data.bridges[border] && !allowExisting) return "A bridge is already there";
    } else if (!allowExisting && data.walls[border]) {
      return "A wall is already there";
    }
    return { border };
  }

  private applyBorderInfrastructure(
    settlement: KingdomSettlement,
    def: StructureDef,
    grid: number,
    border?: SettlementSide
  ): void {
    const data = settlement.grids[grid];
    if (!data) return;
    if (def.flags?.border === "bridge" && border) data.bridges[border] = true;
    if (def.flags?.border === "wall" && border) data.walls[border] = true;
    if (def.flags?.infrastructure) data.infrastructure[def.flags.infrastructure] = true;
  }

  private placeStructure(
    settlement: KingdomSettlement,
    def: StructureDef,
    grid: number,
    lots: number[],
    border: SettlementSide | undefined,
    turn: number
  ): KingdomStructureInstance {
    let index = settlement.structures.length + 1;
    let id = `s${index}`;
    while (settlement.structures.some(instance => instance.id === id)) {
      index += 1;
      id = `s${index}`;
    }
    const instance: KingdomStructureInstance = { id, structureId: def.id, grid, lots, builtTurn: turn };
    if (border) instance.border = border;
    settlement.structures.push(instance);
    for (const lot of lots) settlement.grids[grid].lots[lot] = id;
    return instance;
  }

  /** One-time build effects encoded on the catalog entry; capacity/consumption are derived */
  private applyBuildEffects(sheet: KingdomSheet, def: StructureDef): string[] {
    const applied: string[] = [];
    const famous = def.traits.includes("famous");
    const infamous = def.traits.includes("infamous");
    if (famous || infamous) {
      const matches = (sheet.fameInfamy === "fame" && famous) || (sheet.fameInfamy === "infamy" && infamous);
      const opposes = (sheet.fameInfamy === "fame" && infamous) || (sheet.fameInfamy === "infamy" && famous);
      if (matches) {
        this.addFame(sheet, 1);
        applied.push("+1 Fame/Infamy");
      } else if (opposes) {
        this.addFame(sheet, -1);
        applied.push("−1 Fame/Infamy");
      }
    }
    if (def.ruin) {
      const kind = def.ruin.kind === "any" ? lowestRuin(sheet) : def.ruin.kind;
      this.addRuinPoints(sheet, kind, def.ruin.points);
      applied.push(`+${def.ruin.points} ${kind}`);
    }
    if (def.flags?.firstBuildUnrest && !sheet.turnFlags[`firstBuild:${def.id}`]) {
      const amount = rollExpression(def.flags.firstBuildUnrest);
      sheet.unrest = Math.max(0, sheet.unrest - amount);
      sheet.turnFlags[`firstBuild:${def.id}`] = true;
      applied.push(`−${amount} Unrest`);
    }
    return applied;
  }

  private pendingFor(
    settlement: KingdomSettlement,
    action: PendingBuild["action"],
    structureId: string,
    instanceId?: string
  ): PendingBuild | undefined {
    return settlement.pendingBuilds?.find(
      pending =>
        pending.action === action &&
        pending.structureId === structureId &&
        (instanceId ? pending.instanceId === instanceId : true)
    );
  }

  private rememberPending(settlement: KingdomSettlement, pending: PendingBuild): void {
    settlement.pendingBuilds ??= [];
    const index = settlement.pendingBuilds.findIndex(
      candidate =>
        candidate.action === pending.action &&
        candidate.structureId === pending.structureId &&
        candidate.instanceId === pending.instanceId
    );
    if (index >= 0) settlement.pendingBuilds[index] = pending;
    else settlement.pendingBuilds.push(pending);
  }

  private takePending(settlement: KingdomSettlement, pending?: PendingBuild): void {
    if (!pending || !settlement.pendingBuilds) return;
    const index = settlement.pendingBuilds.indexOf(pending);
    if (index >= 0) settlement.pendingBuilds.splice(index, 1);
  }

  private clearInfrastructure(
    settlement: KingdomSettlement,
    instance: KingdomStructureInstance,
    def: StructureDef
  ): void {
    const data = settlement.grids[instance.grid];
    if (!data) return;
    if (def.flags?.border === "wall" && instance.border) delete data.walls[instance.border];
    if (def.flags?.border === "bridge" && instance.border) delete data.bridges[instance.border];
    if (def.flags?.infrastructure) delete data.infrastructure[def.flags.infrastructure];
  }

  private removeStructure(settlement: KingdomSettlement, instance: KingdomStructureInstance): void {
    const data = settlement.grids[instance.grid];
    for (const lot of instance.lots) {
      if (data?.lots[lot] === instance.id) data.lots[lot] = null;
    }
    const index = settlement.structures.indexOf(instance);
    if (index >= 0) settlement.structures.splice(index, 1);
  }

  private removeStructureLot(settlement: KingdomSettlement, instance: KingdomStructureInstance, lot: number): void {
    instance.lots = instance.lots.filter(candidate => candidate !== lot);
    const data = settlement.grids[instance.grid];
    if (data?.lots[lot] === instance.id) data.lots[lot] = null;
    if (!instance.lots.length) {
      const index = settlement.structures.indexOf(instance);
      if (index >= 0) settlement.structures.splice(index, 1);
    } else {
      instance.damaged = true;
    }
  }

  private replaceStructure(
    settlement: KingdomSettlement,
    instance: KingdomStructureInstance,
    def: StructureDef,
    lots: number[],
    border: SettlementSide | undefined,
    turn: number
  ): void {
    const data = settlement.grids[instance.grid];
    for (const lot of instance.lots) {
      if (data?.lots[lot] === instance.id) data.lots[lot] = null;
    }
    instance.structureId = def.id;
    instance.lots = lots;
    instance.damaged = false;
    instance.builtTurn = turn;
    if (border) instance.border = border;
    else delete instance.border;
    for (const lot of lots) {
      if (data) data.lots[lot] = instance.id;
    }
  }

  private upgradeLots(settlement: KingdomSettlement, instance: KingdomStructureInstance, def: StructureDef): number[] {
    if (instance.lots.length >= def.lots) return instance.lots.slice(0, def.lots);
    const block = blockOfLot(instance.lots[0]);
    const free = blockLots(block).filter(lot => settlement.grids[instance.grid]?.lots[lot] === null);
    const needed = def.lots - instance.lots.length;
    if (free.length < needed) return [];
    return [...instance.lots, ...free.slice(0, needed)];
  }

  private recoveryCommodity(def: StructureDef, requested?: Commodity): Commodity {
    if (requested === "lumber" || requested === "stone" || requested === "ore") return requested;
    return (["lumber", "stone", "ore"] as const).find(commodity => (def.cost[commodity] ?? 0) > 0) ?? "lumber";
  }

  /** Build a structure with a Civic activity; cost is paid before the check and credited on failure */
  buildStructure(burgId: number, structureId: string, options: StructureOptions = {}): string | SettlementActionResult {
    const context = this.settlementContext(burgId);
    if (typeof context === "string") return context;
    const { stateId, sheet, settlement } = context;
    if (sheet.turnFlags.anarchy) return "In anarchy only Quell Unrest may be attempted";
    const def = STRUCTURES.find(candidate => candidate.id === structureId);
    if (!def) return `Unknown structure ${structureId}`;
    if (def.id === "rubble") return "Rubble is not built";

    const pending = this.pendingFor(settlement, "build", def.id);
    let grid = pending?.grid ?? options.grid ?? 0;
    if (!settlement.grids[grid]) return "Invalid grid";
    let lots =
      def.lots > 0
        ? (pending?.lots ?? options.lots ?? findFreeLots(settlement, settlement.type, def.lots, grid) ?? [])
        : [];
    if (def.lots > 0 && !pending && !options.lots && !lots.length) {
      for (let candidate = 1; candidate < settlement.grids.length; candidate += 1) {
        const found = findFreeLots(settlement, settlement.type, def.lots, candidate);
        if (found) {
          grid = candidate;
          lots = found;
          break;
        }
      }
    }
    const validation = this.structureValidation(sheet, stateId, burgId, settlement, def);
    if (validation) return validation;
    const skillResult = this.structureSkill(sheet, def, pending?.skill ?? options.skill);
    if (typeof skillResult === "string") return skillResult;
    const placement = this.placementError(settlement, grid, lots, def.lots);
    if (placement) return placement;
    const blockError = this.blockRulesError(settlement, def, grid, lots);
    if (blockError) return blockError;
    const borderResult = this.borderFor(def, settlement, grid, pending?.border ?? options.border, undefined, false);
    if (typeof borderResult === "string") return borderResult;

    const budget = this.activityBudgetError(stateId, "civic");
    if (budget) return budget;
    if (!pending) {
      const costError = this.structureCostError(sheet, def.cost);
      if (costError) return costError;
      this.payStructureCost(sheet, def.cost);
    }
    this.consumeActivity(stateId, "civic");

    const itemBonus = this.itemBonusFor(stateId, "buildStructure", skillResult.skill, this.burgProvinceId(burgId));
    const check = this.check(stateId, skillResult.skill, def.construction.dc, itemBonus);
    const applied: string[] = [];
    if (check.degree === "cs" || check.degree === "s") {
      this.placeStructure(settlement, def, grid, lots, borderResult.border, sheet.turn);
      this.applyBorderInfrastructure(settlement, def, grid, borderResult.border);
      applied.push(...this.applyBuildEffects(sheet, def));
      if (check.degree === "cs") applied.push(...this.refundCommodities(stateId, sheet, def.cost, 0.5));
      this.takePending(settlement, pending);
    } else if (check.degree === "f") {
      this.rememberPending(settlement, {
        action: "build",
        structureId: def.id,
        grid,
        lots,
        skill: skillResult.skill,
        border: borderResult.border
      });
      applied.push("Retry next turn without repaying");
    } else {
      makeRubble(settlement, grid, lots);
      this.takePending(settlement, pending);
    }
    this.logEntry(
      sheet,
      `Build ${def.name}: ${check.degree.toUpperCase()} (${check.total} vs ${check.dc})${applied.length ? ` — ${applied.join(", ")}` : ""}`
    );
    Pack.markChanged();
    return {
      action: "build",
      name: def.name,
      check,
      built: check.degree === "cs" || check.degree === "s",
      rubble: check.degree === "cf",
      applied
    };
  }

  /** Repair a damaged structure for half its cost, with the existing structure's +2 item bonus */
  repairStructure(burgId: number, instanceId: string, options: StructureOptions = {}): string | SettlementActionResult {
    const context = this.settlementContext(burgId);
    if (typeof context === "string") return context;
    const { stateId, sheet, settlement } = context;
    if (sheet.turnFlags.anarchy) return "In anarchy only Quell Unrest may be attempted";
    const instance = settlement.structures.find(candidate => candidate.id === instanceId);
    if (!instance) return "Unknown structure";
    const def = structureDef(instance);
    if (!def) return "Unknown structure";
    if (!instance.damaged) return `${def.name} is not damaged`;

    const pending = this.pendingFor(settlement, "repair", def.id, instance.id);
    const skillResult = this.structureSkill(sheet, def, pending?.skill ?? options.skill);
    if (typeof skillResult === "string") return skillResult;

    const budget = this.activityBudgetError(stateId, "civic");
    if (budget) return budget;
    const cost = this.scaleCost(def.cost, 0.5);
    if (!pending) {
      const costError = this.structureCostError(sheet, cost);
      if (costError) return costError;
      this.payStructureCost(sheet, cost);
    }
    this.consumeActivity(stateId, "civic");

    const itemBonus = Math.max(
      2,
      this.itemBonusFor(stateId, "buildStructure", skillResult.skill, this.burgProvinceId(burgId))
    );
    const check = this.check(stateId, skillResult.skill, def.construction.dc, itemBonus);
    const applied: string[] = [];
    if (check.degree === "cs" || check.degree === "s") {
      instance.damaged = false;
      applied.push(`${def.name} repaired`);
      if (check.degree === "cs") applied.push(...this.refundCommodities(stateId, sheet, cost, 0.5));
      this.takePending(settlement, pending);
    } else if (check.degree === "f") {
      this.rememberPending(settlement, {
        action: "repair",
        structureId: def.id,
        instanceId: instance.id,
        grid: instance.grid,
        lots: instance.lots,
        skill: skillResult.skill,
        border: instance.border
      });
      applied.push("Retry next turn without repaying");
    } else {
      makeRubble(settlement, instance.grid, [...instance.lots]);
      this.takePending(settlement, pending);
      applied.push("Rubble");
    }
    this.logEntry(
      sheet,
      `Repair ${def.name}: ${check.degree.toUpperCase()} (${check.total} vs ${check.dc})${applied.length ? ` — ${applied.join(", ")}` : ""}`
    );
    Pack.markChanged();
    return {
      action: "repair",
      name: def.name,
      check,
      built: false,
      rubble: check.degree === "cf",
      applied
    };
  }

  /** Upgrade a structure in place, paying the difference in cost */
  upgradeStructure(
    burgId: number,
    instanceId: string,
    structureId: string,
    options: StructureOptions = {}
  ): string | SettlementActionResult {
    const context = this.settlementContext(burgId);
    if (typeof context === "string") return context;
    const { stateId, sheet, settlement } = context;
    if (sheet.turnFlags.anarchy) return "In anarchy only Quell Unrest may be attempted";
    const instance = settlement.structures.find(candidate => candidate.id === instanceId);
    if (!instance) return "Unknown structure";
    const oldDef = structureDef(instance);
    if (!oldDef) return "Unknown structure";
    const def = STRUCTURES.find(candidate => candidate.id === structureId);
    if (!def) return `Unknown structure ${structureId}`;
    if (!def.upgradeFrom?.includes(oldDef.id)) return `${def.name} does not upgrade from ${oldDef.name}`;

    const pending = this.pendingFor(settlement, "upgrade", def.id, instance.id);
    const grid = instance.grid;
    if (!settlement.grids[grid]) return "Invalid grid";
    const lots = def.lots > 0 ? (pending?.lots ?? options.lots ?? this.upgradeLots(settlement, instance, def)) : [];
    if (def.lots > 0 && !lots.length) return "Not enough space in the block";
    const validation = this.structureValidation(sheet, stateId, burgId, settlement, def, instance.id);
    if (validation) return validation;
    const skillResult = this.structureSkill(sheet, def, pending?.skill ?? options.skill);
    if (typeof skillResult === "string") return skillResult;
    const placement = this.placementError(settlement, grid, lots, def.lots, instance.id);
    if (placement) return placement;
    const borderResult = this.borderFor(
      def,
      settlement,
      grid,
      pending?.border ?? options.border,
      instance.border,
      true
    );
    if (typeof borderResult === "string") return borderResult;

    const budget = this.activityBudgetError(stateId, "civic");
    if (budget) return budget;
    const cost = this.costDifference(def.cost, oldDef.cost);
    if (!pending) {
      const costError = this.structureCostError(sheet, cost);
      if (costError) return costError;
      this.payStructureCost(sheet, cost);
    }
    this.consumeActivity(stateId, "civic");

    const itemBonus = this.itemBonusFor(stateId, "buildStructure", skillResult.skill, this.burgProvinceId(burgId));
    const check = this.check(stateId, skillResult.skill, def.construction.dc, itemBonus);
    const applied: string[] = [];
    if (check.degree === "cs" || check.degree === "s") {
      const oldBorder = instance.border;
      this.replaceStructure(settlement, instance, def, lots, borderResult.border, sheet.turn);
      if (oldDef.flags?.border === "wall" && oldBorder && oldBorder !== borderResult.border) {
        delete settlement.grids[grid].walls[oldBorder];
      }
      this.applyBorderInfrastructure(settlement, def, grid, borderResult.border);
      applied.push(...this.applyBuildEffects(sheet, def));
      if (check.degree === "cs") applied.push(...this.refundCommodities(stateId, sheet, cost, 0.5));
      this.takePending(settlement, pending);
    } else if (check.degree === "f") {
      this.rememberPending(settlement, {
        action: "upgrade",
        structureId: def.id,
        instanceId: instance.id,
        grid,
        lots,
        skill: skillResult.skill,
        border: borderResult.border
      });
      applied.push("Retry next turn without repaying");
    } else {
      makeRubble(settlement, grid, [...instance.lots]);
      this.takePending(settlement, pending);
      applied.push("Rubble");
    }
    this.logEntry(
      sheet,
      `Upgrade ${oldDef.name} → ${def.name}: ${check.degree.toUpperCase()} (${check.total} vs ${check.dc})${applied.length ? ` — ${applied.join(", ")}` : ""}`
    );
    Pack.markChanged();
    return {
      action: "upgrade",
      name: def.name,
      check,
      built: check.degree === "cs" || check.degree === "s",
      rubble: check.degree === "cf",
      applied
    };
  }

  /** Demolish one lot (or clear Rubble) with an Engineering check against the Control DC */
  demolishLot(burgId: number, lot: number, options: DemolishOptions = {}): string | SettlementActionResult {
    const context = this.settlementContext(burgId);
    if (typeof context === "string") return context;
    const { stateId, sheet, settlement } = context;
    if (sheet.turnFlags.anarchy) return "In anarchy only Quell Unrest may be attempted";
    if (!lotIsValid(lot)) return "Invalid lot";
    const grid = options.grid ?? 0;
    const data = settlement.grids[grid];
    if (!data) return "Invalid grid";
    const value = data.lots[lot];
    if (!value) return "Lot is empty";

    let instance: KingdomStructureInstance | undefined;
    let def: StructureDef | undefined;
    if (value !== "rubble") {
      instance = structureAt(settlement, lot, grid);
      if (!instance) return "Unknown structure";
      def = structureDef(instance);
      if (!def) return "Unknown structure";
    }
    const name = def?.name ?? "Rubble";

    const budget = this.activityBudgetError(stateId, "civic");
    if (budget) return budget;
    this.consumeActivity(stateId, "civic");

    const itemBonus = this.itemBonusFor(stateId, "demolish", "engineering", this.burgProvinceId(burgId));
    const check = this.check(stateId, "engineering", this.controlDc(stateId), itemBonus);
    const applied: string[] = [];
    if (check.degree === "cs" || check.degree === "s") {
      if (!instance) {
        data.lots[lot] = null;
        applied.push("Rubble cleared");
      } else if (check.degree === "cs" && instance.lots.length > 1) {
        this.removeStructure(settlement, instance);
        applied.push(`${name} demolished`);
      } else if (check.degree === "s" && instance.lots.length > 1) {
        this.removeStructureLot(settlement, instance, lot);
        applied.push(`Lot ${lot} demolished`);
      } else {
        this.removeStructure(settlement, instance);
        applied.push(`${name} demolished`);
        if (check.degree === "cs" && def) {
          const commodity = this.recoveryCommodity(def, options.commodity);
          const amount = rollExpression("1d6");
          const cap = this.storage(stateId, commodity);
          const gain = Math.min(amount, cap - (sheet.commodities[commodity] ?? 0));
          if (gain > 0) {
            sheet.commodities[commodity] += gain;
            applied.push(`+${gain} ${commodity}`);
          }
        }
      }
    } else {
      if (check.degree === "cf") {
        sheet.unrest += 1;
        applied.push("+1 Unrest");
      }
      if (instance) makeRubble(settlement, grid, [lot]);
      applied.push("Lot left as Rubble");
    }
    this.logEntry(
      sheet,
      `Demolish ${name}: ${check.degree.toUpperCase()} (${check.total} vs ${check.dc})${applied.length ? ` — ${applied.join(", ")}` : ""}`
    );
    Pack.markChanged();
    return {
      action: "demolish",
      name,
      check,
      built: false,
      rubble: check.degree === "f" || check.degree === "cf",
      applied
    };
  }

  /** Demolish a whole structure; lot-based ones target a lot, infrastructure clears its flag */
  demolishStructure(
    burgId: number,
    instanceId: string,
    options: DemolishOptions = {}
  ): string | SettlementActionResult {
    const context = this.settlementContext(burgId);
    if (typeof context === "string") return context;
    const { stateId, sheet, settlement } = context;
    if (sheet.turnFlags.anarchy) return "In anarchy only Quell Unrest may be attempted";
    const instance = settlement.structures.find(candidate => candidate.id === instanceId);
    if (!instance) return "Unknown structure";
    const def = structureDef(instance);
    if (!def) return "Unknown structure";
    if (instance.lots.length > 0)
      return this.demolishLot(burgId, instance.lots[0], { ...options, grid: instance.grid });

    const budget = this.activityBudgetError(stateId, "civic");
    if (budget) return budget;
    this.consumeActivity(stateId, "civic");

    const itemBonus = this.itemBonusFor(stateId, "demolish", "engineering", this.burgProvinceId(burgId));
    const check = this.check(stateId, "engineering", this.controlDc(stateId), itemBonus);
    const applied: string[] = [];
    if (check.degree === "cs" || check.degree === "s") {
      this.clearInfrastructure(settlement, instance, def);
      this.removeStructure(settlement, instance);
      applied.push(`${def.name} demolished`);
    } else {
      if (check.degree === "cf") {
        sheet.unrest += 1;
        applied.push("+1 Unrest");
      }
      applied.push("Nothing demolished");
    }
    this.logEntry(
      sheet,
      `Demolish ${def.name}: ${check.degree.toUpperCase()} (${check.total} vs ${check.dc})${applied.length ? ` — ${applied.join(", ")}` : ""}`
    );
    Pack.markChanged();
    return { action: "demolish", name: def.name, check, built: false, rubble: false, applied };
  }

  /** Grow a settlement when its checklist passes; the first growth to a type awards milestone XP */
  growSettlement(burgId: number): string | SettlementGrowthResult {
    const context = this.settlementContext(burgId);
    if (typeof context === "string") return context;
    const { sheet, settlement } = context;
    const growth = settlementGrowth(settlement, sheet.level);
    if (!growth.to) return growth.reason ?? "The settlement cannot grow further";
    if (!growth.canGrow) return growth.reason ?? "The settlement cannot grow yet";

    const from = settlement.type;
    settlement.type = growth.to;
    if (growth.to === "metropolis") settlement.grids.push(createGrid(settlement.grids[0]?.borders));

    const milestoneId = growth.to === "village" ? undefined : GROWTH_MILESTONES[growth.to];
    const milestone = milestoneId ? MILESTONES.find(candidate => candidate.id === milestoneId) : undefined;
    let xp = 0;
    let leveledTo: number | undefined;
    if (milestone && !sheet.milestones.includes(milestone.id)) {
      sheet.milestones.push(milestone.id);
      xp = milestone.xp;
      leveledTo = this.addXp(sheet, xp);
    }
    const name = pack.burgs[burgId]?.name ?? "Settlement";
    this.logEntry(sheet, `${name} grew ${from} → ${growth.to}${xp ? ` (+${xp} XP)` : ""}`);
    Pack.markChanged();
    return { from, to: growth.to, xp, milestone: xp ? milestoneId : undefined, leveledTo };
  }

  /** Event step 1: DC 16 flat check with −5 per miss and reset on an event */
  rollEventPhase(stateId: number): string | null {
    const sheet = this.get(stateId);
    if (!sheet) return "No kingdom sheet";
    if (sheet.turnFlags.eventChecked) return "Random event already checked this turn";
    const dc = Number(sheet.turnFlags.eventDc ?? 16);
    const roll = rand(1, 20);
    if (roll >= dc) {
      const percentile = rand(1, 100);
      const entry = RANDOM_EVENT_TABLE.find(row => percentile >= row.min && percentile <= row.max);
      sheet.turnFlags.eventOccurred = entry?.id ?? "";
      sheet.turnFlags.eventDc = 16;
      this.clearEventResolutions(sheet);
      this.logEntry(sheet, `Event: ${entry?.id ?? "none"} (DC ${dc} flat ${roll})`);
    } else {
      sheet.turnFlags.eventDc = Math.max(1, dc - 5);
      this.logEntry(sheet, `Event: none (DC ${dc} flat ${roll}); next DC ${sheet.turnFlags.eventDc}`);
    }
    sheet.turnFlags.eventChecked = true;
    Pack.markChanged();
    return null;
  }

  /** DC of an event: the Control DC modified by the event's level modifier */
  eventDc(stateId: number, eventId: string): number | null {
    const event = EVENTS.find(candidate => candidate.id === eventId);
    if (!event) return null;
    return this.controlDc(stateId) + event.modifier;
  }

  /** Trigger a specific event (GM) or roll one on the d% table */
  triggerEvent(stateId: number, eventId?: string): string | null {
    const sheet = this.get(stateId);
    if (!sheet) return "No kingdom sheet";
    let id = eventId;
    if (!id) {
      const percentile = rand(1, 100);
      id = RANDOM_EVENT_TABLE.find(row => percentile >= row.min && percentile <= row.max)?.id;
    }
    if (!id) return "No event matched";
    sheet.turnFlags.eventOccurred = id;
    delete sheet.turnFlags.eventResolved;
    this.clearEventResolutions(sheet);
    this.logEntry(sheet, `Event triggered: ${id}`);
    Pack.markChanged();
    return null;
  }

  /** Resolve an event with its skill and leader bonus; tracks continuous events until a critical success */
  resolveEvent(stateId: number, eventId: string): string | EventResolution {
    const sheet = this.get(stateId);
    if (!sheet) return "No kingdom sheet";
    const event = EVENTS.find(candidate => candidate.id === eventId);
    if (!event) return `Unknown event ${eventId}`;
    const flag = `eventResolved:${eventId}`;
    if (sheet.turnFlags[flag]) return "Event already resolved this turn";
    const dc = this.controlDc(stateId) + event.modifier;
    const leader = sheet.leaders[event.leader];
    const leaderBonus = leader?.isPc && !leader.missedDowntime ? (sheet.level >= 15 ? 3 : sheet.level >= 9 ? 2 : 1) : 0;
    const result = this.check(stateId, event.skill, dc, leaderBonus);
    const applied = this.applyEffect(stateId, sheet, event.effects?.[result.degree]);
    const continuous = event.traits.includes("continuous");
    if (continuous) {
      const index = sheet.activeEvents.findIndex(active => active.id === eventId);
      if (result.degree === "cs") {
        if (index >= 0) sheet.activeEvents.splice(index, 1);
      } else if (index < 0) {
        sheet.activeEvents.push({ id: eventId, sinceTurn: sheet.turn });
      }
    }
    sheet.turnFlags[flag] = true;
    if (sheet.turnFlags.eventOccurred === eventId) sheet.turnFlags.eventResolved = true;
    this.logEntry(
      sheet,
      `Event ${event.name}: ${result.degree.toUpperCase()} (${result.total} vs ${dc})${applied.length ? ` — ${applied.join(", ")}` : ""}`
    );
    Pack.markChanged();
    return { event, check: result, text: event.outcomes[result.degree], applied, continuous };
  }

  /** End a continuous event by GM fiat */
  endActiveEvent(stateId: number, eventId: string): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    const index = sheet.activeEvents.findIndex(active => active.id === eventId);
    if (index >= 0) {
      sheet.activeEvents.splice(index, 1);
      this.logEntry(sheet, `Event ended: ${eventId}`);
      Pack.markChanged();
    }
  }

  private clearEventResolutions(sheet: KingdomSheet): void {
    for (const key of Object.keys(sheet.turnFlags)) {
      if (key.startsWith("eventResolved")) delete sheet.turnFlags[key];
    }
  }

  /** Add XP and apply level-ups; returns the level reached when one occurred */
  private addXp(sheet: KingdomSheet, amount: number): number | undefined {
    sheet.xp += amount;
    let leveledTo: number | undefined;
    while (sheet.xp >= 1000 && sheet.level < 20) {
      sheet.xp -= 1000;
      sheet.level += 1;
      leveledTo = sheet.level;
    }
    return leveledTo;
  }

  /** Event step 3: award event XP, convert surplus RP (max 120), claim size milestones, level up */
  applyTurnXp(stateId: number): string | TurnXpResult {
    const sheet = this.get(stateId);
    if (!sheet) return "No kingdom sheet";
    if (sheet.turnFlags.xpApplied) return "XP already applied this turn";
    const notes: string[] = [];
    let gained = 0;
    if (sheet.turnFlags.eventOccurred) {
      gained += 30;
      notes.push("+30 event");
    }
    const surplus = Math.min(sheet.rp, 120);
    if (surplus > 0) {
      sheet.rp -= surplus;
      gained += surplus;
      notes.push(`+${surplus} RP→XP`);
    }
    const size = this.size(stateId);
    for (const milestone of [
      { id: "size10", at: 10, xp: 40 },
      { id: "size25", at: 25, xp: 60 },
      { id: "size50", at: 50, xp: 80 },
      { id: "size100", at: 100, xp: 120 }
    ]) {
      if (size >= milestone.at && !sheet.milestones.includes(milestone.id)) {
        sheet.milestones.push(milestone.id);
        gained += milestone.xp;
        notes.push(`+${milestone.xp} ${milestone.id}`);
      }
    }
    const leveledTo = this.addXp(sheet, gained);
    sheet.turnFlags.xpApplied = true;
    this.logEntry(
      sheet,
      `XP: +${gained}${notes.length ? ` (${notes.join(", ")})` : ""}${leveledTo ? `; level ${leveledTo}` : ""}`
    );
    Pack.markChanged();
    return { gained, leveledTo, notes };
  }

  /** Advance to the next phase; ending the Event phase starts the next turn */
  advancePhase(stateId: number): TurnPhase | null {
    const sheet = this.get(stateId);
    if (!sheet) return null;
    if (sheet.phase === "event") {
      this.endTurn(stateId);
      return "upkeep";
    }
    const index = TURN_PHASES.indexOf(sheet.phase as TurnPhase);
    sheet.phase = TURN_PHASES[Math.min(TURN_PHASES.length - 1, index + 1)];
    this.logEntry(sheet, `Phase: ${sheet.phase}`);
    Pack.markChanged();
    return sheet.phase as TurnPhase;
  }

  /** Finish the turn: month++, reset per-turn flags, expire modifiers (keeping the event DC carryover) */
  endTurn(stateId: number): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    sheet.turn += 1;
    sheet.phase = "upkeep";
    const eventDc = sheet.turnFlags.eventDc;
    sheet.turnFlags = typeof eventDc === "number" ? { eventDc } : {};
    sheet.modifiers = sheet.modifiers
      .filter(modifier => modifier.until !== "endOfTurn")
      .map(modifier => ({ ...modifier, until: "endOfTurn" as const }));
    this.logEntry(sheet, `Turn ${sheet.turn} begins`);
    Pack.markChanged();
  }

  /** Activities attempted this turn, by group, and their limits */
  activityCounts(stateId: number): { leadership: number; region: number; civic: number; civicLimit: number } {
    const sheet = this.get(stateId);
    const civicLimit = Math.max(1, this.settlementsOf(stateId).length);
    return {
      leadership: Number(sheet?.turnFlags["activity:leadership"] ?? 0),
      region: Number(sheet?.turnFlags["activity:region"] ?? 0),
      civic: Number(sheet?.turnFlags["activity:civic"] ?? 0),
      civicLimit
    };
  }

  /** Interpreter for the scalar consequences of an activity outcome */
  private applyEffect(stateId: number, sheet: KingdomSheet, effect?: KingdomEffect): string[] {
    if (!effect) return [];
    const applied: string[] = [];
    if (effect.rp) {
      sheet.rp = Math.max(0, sheet.rp + effect.rp);
      applied.push(`${effect.rp > 0 ? "+" : ""}${effect.rp} RP`);
    }
    if (effect.rpDice) {
      const { die } = this.resourceDice(stateId);
      let total = 0;
      for (let index = 0; index < effect.rpDice; index += 1) total += rollExpression(die);
      sheet.rp += total;
      applied.push(`+${total} RP`);
    }
    if (effect.xp) {
      sheet.xp += effect.xp;
      applied.push(`+${effect.xp} XP`);
    }
    if (effect.fame) {
      this.addFame(sheet, effect.fame);
      applied.push(`${effect.fame > 0 ? "+" : ""}${effect.fame} Fame`);
    }
    if (effect.unrest) {
      sheet.unrest = Math.max(0, sheet.unrest + effect.unrest);
      applied.push(`${effect.unrest > 0 ? "+" : ""}${effect.unrest} Unrest`);
    }
    if (effect.unrestRoll) {
      const amount = rollExpression(effect.unrestRoll.dice) * effect.unrestRoll.sign;
      sheet.unrest = Math.max(0, sheet.unrest + amount);
      applied.push(`${amount > 0 ? "+" : ""}${amount} Unrest`);
    }
    if (effect.commodity) {
      const amount = effect.commodity.amount ?? (effect.commodity.dice ? rollExpression(effect.commodity.dice) : 0);
      const cap = this.storage(stateId, effect.commodity.type);
      const current = sheet.commodities[effect.commodity.type] ?? 0;
      const gain = Math.min(amount, cap - current);
      sheet.commodities[effect.commodity.type] = current + Math.max(0, gain);
      if (gain > 0) applied.push(`+${gain} ${effect.commodity.type}`);
    }
    if (effect.commodityLoss) {
      const amount =
        effect.commodityLoss.amount ?? (effect.commodityLoss.dice ? rollExpression(effect.commodityLoss.dice) : 0);
      const current = sheet.commodities[effect.commodityLoss.type] ?? 0;
      const lost = Math.min(current, amount);
      sheet.commodities[effect.commodityLoss.type] = current - lost;
      if (lost > 0) applied.push(`−${lost} ${effect.commodityLoss.type}`);
    }
    if (effect.resourceDice) {
      sheet.bonusDice = Math.max(0, sheet.bonusDice + effect.resourceDice);
      applied.push(`${effect.resourceDice > 0 ? "+" : ""}${effect.resourceDice} bonus Resource Dice`);
    }
    if (effect.ruin) {
      const kind = effect.ruin.kind === "choice" ? lowestRuin(sheet) : effect.ruin.kind;
      const amount = effect.ruin.amount ?? (effect.ruin.dice ? rollExpression(effect.ruin.dice) : 1);
      this.addRuinPoints(sheet, kind, amount);
      applied.push(`+${amount} ${kind}`);
    }
    return applied;
  }

  private applyRegionImprovement(
    sheet: KingdomSheet,
    province: { id: string; improvements: string[] },
    improvement: "cleared" | "farmland" | "workSite" | "fortified" | "roads" | "river",
    commodity?: Commodity
  ): void {
    const stored = sheet.provinces[province.id];
    if (!stored) return;
    if (improvement === "cleared") {
      stored.cleared = true;
      return;
    }
    if (improvement === "river") {
      stored.hasRiver = true;
      return;
    }
    const tag =
      improvement === "workSite" ? `workSite:${commodity ?? stored.resourceCommodity ?? "lumber"}` : improvement;
    if (!stored.improvements.includes(tag)) stored.improvements.push(tag);
  }

  private addRuinPoints(sheet: KingdomSheet, kind: RuinKind, amount: number): void {
    const ruin = sheet.ruins[kind];
    ruin.points = Math.max(0, ruin.points + amount);
    while (ruin.points > ruin.threshold) {
      ruin.points -= ruin.threshold;
      ruin.penalty += 1;
    }
  }

  private addFame(sheet: KingdomSheet, delta: number): void {
    sheet.famePoints = Math.min(3, Math.max(0, sheet.famePoints + delta));
  }

  private logEntry(sheet: KingdomSheet, text: string): void {
    sheet.log.push({ turn: sheet.turn, text });
    if (sheet.log.length > 200) sheet.log.splice(0, sheet.log.length - 200);
  }

  // --- derived ---

  /** Kingdom Size: the state's claimed provinces (one province = one kingdom hex) */
  size(stateId: number): number {
    return seedSize(pack.states[stateId]);
  }

  tier(stateId: number): SizeTier {
    return sizeTier(this.size(stateId));
  }

  controlDc(stateId: number): number {
    const level = clampLevel(pack.states[stateId]?.kingdom?.level ?? 1);
    return (BASE_CONTROL_DC[level] ?? 14) + this.tier(stateId).dcMod;
  }

  resourceDice(stateId: number): { count: number; die: string } {
    const sheet = pack.states[stateId]?.kingdom;
    const level = clampLevel(sheet?.level ?? 1);
    const count = Math.max(0, level + 4 + (sheet?.bonusDice ?? 0) - (sheet?.penaltyDice ?? 0));
    return { count, die: this.tier(stateId).die };
  }

  /** Storage cap: the Size tier's base plus settlement structures (per commodity) */
  storage(stateId: number, commodity?: Commodity): number {
    const base = this.tier(stateId).storage;
    if (!commodity) return base;
    let bonus = 0;
    for (const burg of pack.burgs) {
      if (burg && !burg.removed && burg.state === stateId && burg.kingdom)
        bonus += settlementCapacity(burg.kingdom, commodity);
    }
    return base + bonus;
  }

  /** Settlement Consumption total (armies are out of scope); structures modify each settlement */
  consumption(stateId: number): number {
    return seedSettlements(stateId).reduce((sum, settlement) => {
      const stored = pack.burgs[settlement.burgId]?.kingdom;
      return sum + (stored ? settlementConsumption(stored) : settlement.consumption);
    }, 0);
  }

  /**
   * Best item bonus for an activity in a province: identical structures stack up to the
   * settlement's Max Item Bonus, different structures take the higher, and overlapping
   * settlements take the higher single-settlement bonus. Capital structures apply kingdom-wide.
   */
  itemBonusFor(stateId: number, activityId: string, skill?: KingdomSkill, provinceId?: string): number {
    const activity = ACTIVITIES.find(candidate => candidate.id === activityId);
    const sheet = this.get(stateId);
    if (!activity || !sheet) return 0;
    const targetId = provinceId ?? this.capitalProvinceId(stateId);
    if (!targetId) return 0;
    const target = sheet.provinces[targetId];
    if (!target || target.claimed === false) return 0;
    const targetProvince = Number(targetId.split(":")[1]);
    if (!targetProvince) return 0;

    const distances = provinceDistances(targetProvince, 3);
    const capitalBurgId = pack.states[stateId]?.capital;
    let best = 0;
    for (const summary of this.settlementsOf(stateId)) {
      const burg = pack.burgs[summary.burgId];
      const settlement = burg?.kingdom;
      if (!burg || !settlement) continue;
      const isCapital = capitalBurgId === summary.burgId;
      if (!isCapital) {
        const province = pack.cells.province[burg.cell];
        const distance = province ? (distances.get(province) ?? Number.POSITIVE_INFINITY) : Number.POSITIVE_INFINITY;
        if (distance > settlementInfluence(settlement)) continue;
      }
      const cap = settlementMaxItemBonus(settlement);
      const groups = new Map<string, { bonus: number; count: number }>();
      for (const instance of settlement.structures) {
        if (!structureIsActive(instance)) continue;
        const def = structureDef(instance);
        if (!def?.itemBonus || !this.targetsActivity(def.itemBonus.targets, activity, skill)) continue;
        const group = groups.get(def.id) ?? { bonus: def.itemBonus.bonus, count: 0 };
        group.count += 1;
        groups.set(def.id, group);
      }
      for (const group of groups.values()) {
        best = Math.max(best, Math.min(group.bonus * group.count, cap));
      }
    }
    return best;
  }

  private capitalProvinceId(stateId: number): string | undefined {
    const capital = pack.states[stateId]?.capital;
    const cell = capital ? pack.burgs[capital]?.cell : undefined;
    const province = cell == null ? 0 : pack.cells.province[cell];
    return province ? `province:${province}` : undefined;
  }

  private burgProvinceId(burgId: number): string | undefined {
    const cell = pack.burgs[burgId]?.cell;
    const province = cell == null ? 0 : pack.cells.province[cell];
    return province ? `province:${province}` : undefined;
  }

  private targetsActivity(
    targets: string,
    activity: { name: string; skills: KingdomSkill[] },
    skill?: KingdomSkill
  ): boolean {
    const parts = targets.split(/[;,]/).flatMap(part => part.split(/[&/]/));
    const name = activity.name.toLowerCase();
    for (const part of parts) {
      const match = part.trim().match(/^(.+?)(?:\s*\(([^)]+)\))?$/);
      if (!match) continue;
      if (match[1].trim().toLowerCase() !== name) continue;
      const qualifier = match[2]?.trim().toLowerCase();
      if (qualifier && skill) {
        const required = (Object.keys(SKILL_LABELS) as KingdomSkill[]).find(
          candidate => SKILL_LABELS[candidate].toLowerCase() === qualifier
        );
        if (required && required !== skill) continue;
      }
      return true;
    }
    return false;
  }

  /** Per-turn income: Resource Dice, Work Site commodities, Farmland offset and storage caps */
  income(stateId: number): KingdomIncome {
    const sheet = this.get(stateId);
    const perTurn: Record<Commodity, number> = { food: 0, lumber: 0, luxuries: 0, ore: 0, stone: 0 };
    const potential: Record<Commodity, number> = { food: 0, lumber: 0, luxuries: 0, ore: 0, stone: 0 };
    // settlements per province: farmland feeds each burg living in its province (at least 1)
    const settlementsByProvince = new Map<number, number>();
    for (const burg of pack.burgs) {
      if (!burg || burg.removed || burg.state !== stateId) continue;
      const provinceId = pack.cells.province[burg.cell];
      settlementsByProvince.set(provinceId, (settlementsByProvince.get(provinceId) ?? 0) + 1);
    }
    let foodOffset = 0;
    for (const province of territoryOf(stateId)) {
      const stored = sheet?.provinces[province.id];
      const improvements = stored?.improvements ?? province.improvements;
      const worked = workedCommodity(province, improvements);
      if (worked) perTurn[worked] += provinceYield(province, worked);
      for (const deposit of province.deposits ?? []) {
        const commodity = deposit.commodity;
        if (commodity === "lumber" || commodity === "ore" || commodity === "stone") {
          potential[commodity] += provinceYield(province, commodity);
        }
      }
      if (improvements.includes("farmland")) {
        const provinceId = Number(province.id.split(":")[1]);
        foodOffset += Math.max(1, settlementsByProvince.get(provinceId) ?? 0);
      }
    }
    const dice = this.resourceDice(stateId);
    const sides = Number(dice.die.split("d")[1]) || 4;
    const commodities = Object.fromEntries(
      (Object.keys(perTurn) as Commodity[]).map(commodity => [
        commodity,
        { perTurn: perTurn[commodity], potential: potential[commodity], storage: this.storage(stateId, commodity) }
      ])
    ) as Record<Commodity, { perTurn: number; potential: number; storage: number }>;
    return {
      rp: { ...dice, expected: dice.count * ((sides + 1) / 2) },
      commodities,
      consumption: this.consumption(stateId),
      foodOffset
    };
  }

  abilityMod(score: number): number {
    return abilityMod(score);
  }

  proficiencyBonus(rank: ProficiencyRank | undefined, level: number): number {
    return proficiencyBonus(rank, level);
  }

  skillModifier(sheet: KingdomSheet, skill: KingdomSkill): number {
    const ability = KINGDOM_SKILLS[skill].ability;
    const ruin = sheet.ruins[ABILITY_RUINS[ability]];
    // Unrest tiers are already signed (−1…−4); Ruin penalties are magnitudes
    return (
      abilityMod(sheet.abilities[ability]) +
      proficiencyBonus(sheet.proficiencies[skill], sheet.level) +
      investedStatusBonus(sheet, ability) -
      ruin.penalty +
      unrestPenaltyOf(sheet.unrest) +
      modifierBonus(sheet, skill, ability)
    );
  }

  /** Whether the kingdom may gain a proficiency rank at its current level */
  canGainRank(sheet: KingdomSheet, rank: ProficiencyRank): boolean {
    if (rank === "trained") return true;
    if (rank === "expert") return sheet.level >= PROFICIENCY_LIMITS.expertFrom;
    if (rank === "master") return sheet.level >= PROFICIENCY_LIMITS.masterFrom;
    return sheet.level >= PROFICIENCY_LIMITS.legendaryFrom;
  }

  /** Settlement type by real population, with its rules entry */
  settlementType(people: number): { type: keyof typeof SETTLEMENT_TYPES; consumption: number } {
    if (people <= SETTLEMENT_TYPES.village.maxPopulation)
      return { type: "village", consumption: SETTLEMENT_TYPES.village.consumption };
    if (people <= SETTLEMENT_TYPES.town.maxPopulation)
      return { type: "town", consumption: SETTLEMENT_TYPES.town.consumption };
    if (people <= SETTLEMENT_TYPES.city.maxPopulation)
      return { type: "city", consumption: SETTLEMENT_TYPES.city.consumption };
    return { type: "metropolis", consumption: SETTLEMENT_TYPES.metropolis.consumption };
  }
}

function clampLevel(level: number): number {
  return Math.min(20, Math.max(1, Math.floor(level)));
}

/** The Ruin with the fewest points (used when a rule says "a Ruin of your choice" without a picker) */
function lowestRuin(sheet: KingdomSheet): RuinKind {
  const kinds: RuinKind[] = ["corruption", "crime", "decay", "strife"];
  return kinds.reduce(
    (lowest, kind) => (sheet.ruins[kind].points < sheet.ruins[lowest].points ? kind : lowest),
    kinds[0]
  );
}

/** Sum matching turn modifiers: same type keeps the highest bonus and the worst penalty */
function modifierBonus(sheet: KingdomSheet, skill: KingdomSkill, ability: KingdomAbility): number {
  const relevant = sheet.modifiers.filter(
    modifier => modifier.scope === skill || modifier.scope === ability || modifier.scope === "all"
  );
  let total = 0;
  for (const type of ["circumstance", "status", "item"] as const) {
    const values = relevant.filter(modifier => modifier.type === type).map(modifier => modifier.value);
    if (!values.length) continue;
    total += Math.max(0, ...values) + Math.min(0, ...values);
  }
  return total;
}

export const Kingdom = new KingdomModule();
