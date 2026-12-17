// Power tiers: the superhero axis on characters. See docs/plans/cosmic-supers-powers.md
import { MEN_PER_BLOCK, type UnitType } from "@/data/roster-content";
import { getSettingPack } from "@/data/settings";
import { createRng } from "@/utils/rng";

export interface PowerTier {
  level: number;
  label: string;
  /** battle-power units, the same units regiments' `a` uses */
  power: number;
  readsAs: string;
}

export const POWER_TIERS: readonly PowerTier[] = [
  { level: 0, label: "Baseline", power: 0, readsAs: "an ordinary person" },
  { level: 1, label: "Enhanced", power: 25, readsAs: "a platoon" },
  { level: 2, label: "Metahuman", power: 250, readsAs: "a battalion" },
  { level: 3, label: "Planetary", power: 1_500, readsAs: "a strike group" },
  { level: 4, label: "Galactic", power: 9_000, readsAs: "a fleet" },
  { level: 5, label: "Cosmic", power: 60_000, readsAs: "a war formation — outweighs a fleet" },
  { level: 6, label: "Abstract", power: 400_000, readsAs: "beyond any single polity" }
];

/** One being swings a battle but never makes an undefended stack invincible. */
export const MAX_POWER_MULTIPLIER = 3;

/** Abstract men per champion block: enough for gradual attrition through the men bridge. */
export const CHAMPION_BLOCK_QUANTITY = 100;

/**
 * Champion stats by tier: attack = defense so engine power ≈ (attack + defense) × 0.85 = tier power
 * × 0.39, the engine-per-power ratio measured on a Cosmic Supers sector (P6-C).
 */
const CHAMPION_STATS: readonly { attack: number; defense: number }[] = [
  { attack: 3, defense: 3 },
  { attack: 6, defense: 6 },
  { attack: 57, defense: 57 },
  { attack: 344, defense: 344 },
  { attack: 2_065, defense: 2_065 },
  { attack: 13_765, defense: 13_765 },
  { attack: 91_765, defense: 91_765 }
];

/** Unit-type id of a tier's champion block (`champion_t0`..`champion_t6`). */
export function championUnitTypeId(tier: number): string {
  const level = Math.min(Math.max(0, Math.floor(Number.isFinite(tier) ? tier : 0)), POWER_TIERS.length - 1);
  return `champion_t${level}`;
}

/** Champion block types, merged into the unit catalog on packs that have powers. */
export function championUnitTypes(): Record<string, UnitType> {
  const types: Record<string, UnitType> = {};
  for (const tier of POWER_TIERS) {
    const id = championUnitTypeId(tier.level);
    const stats = CHAMPION_STATS[tier.level];
    types[id] = {
      id,
      name: `${tier.label} Champion`,
      category: "melee",
      domain: "dual",
      quantity: CHAMPION_BLOCK_QUANTITY,
      men: CHAMPION_BLOCK_QUANTITY,
      blocks: CHAMPION_BLOCK_QUANTITY / MEN_PER_BLOCK,
      attack: stats.attack,
      defense: stats.defense,
      charge: 0,
      missile: 0,
      cost: 0,
      upkeep: 0
    };
  }
  return types;
}

export interface TieredFigure {
  i: number;
  seedKey?: string;
  powerTier?: number;
}

function activeSettingId(): string | undefined {
  return typeof options === "undefined" ? undefined : options?.generation?.setting;
}

function tableLength(settingId?: string): number {
  const config = getSettingPack(settingId ?? activeSettingId()).powers;
  let length = POWER_TIERS.length;
  for (const list of [config?.labels, config?.power]) {
    if (list?.length) length = Math.min(length, list.length);
  }
  return Math.max(1, length);
}

/** Highest tier available under the active setting; 0 when the pack defines no powers. */
export function powerTierMax(settingId?: string): number {
  const weights = getSettingPack(settingId ?? activeSettingId()).powers?.weights;
  if (!weights?.length) return 0;
  return Math.min(weights.length, tableLength(settingId)) - 1;
}

export function clampPowerTier(level: number, settingId?: string): number {
  const max = powerTierMax(settingId);
  if (!Number.isFinite(level)) return 0;
  return Math.min(Math.max(0, Math.floor(level)), max);
}

export function powerTierLabel(level: number, settingId?: string): string {
  const id = settingId ?? activeSettingId();
  const label = getSettingPack(id).powers?.labels?.[level];
  if (label) return label;
  const tier = POWER_TIERS[Math.min(Math.max(0, Math.floor(level)), POWER_TIERS.length - 1)];
  return tier.label;
}

export function powerTierReadsAs(level: number): string {
  const tier = POWER_TIERS[Math.min(Math.max(0, Math.floor(level)), POWER_TIERS.length - 1)];
  return tier.readsAs;
}

/** Battle-power units of one tier under a setting (pack override by index, else the shared table). */
export function tierPower(level: number, settingId?: string): number {
  if (!Number.isFinite(level) || level <= 0) return 0;
  const index = Math.min(Math.floor(level), POWER_TIERS.length - 1);
  const override = getSettingPack(settingId ?? activeSettingId()).powers?.power?.[index];
  return override ?? POWER_TIERS[index].power;
}

export function tierPowerOf(figure: { powerTier?: number }, settingId?: string): number {
  return tierPower(figure.powerTier ?? 0, settingId);
}

/**
 * Roll a tier from the pack's weights keyed off the figure's seed. Returns undefined when the
 * active pack defines no powers. `bandShift` lifts the result (villains roll one band up).
 */
export function rollPowerTier(seedKey: string, settingId?: string, bandShift = 0): number | undefined {
  const weights = getSettingPack(settingId ?? activeSettingId()).powers?.weights;
  if (!weights?.length) return undefined;
  const total = weights.reduce((sum, weight) => sum + Math.max(0, weight), 0);
  if (total <= 0) return undefined;

  const rng = createRng(`${seedKey}:power-tier`);
  let roll = rng.next() * total;
  let index = 0;
  for (; index < weights.length - 1; index++) {
    roll -= Math.max(0, weights[index]);
    if (roll < 0) break;
  }
  return Math.min(index + Math.max(0, Math.floor(bandShift)), weights.length - 1);
}

/** Roll and cache a figure's tier on first use; leaves an existing tier alone. Returns the tier. */
export function ensurePowerTier(figure: TieredFigure, bandShift = 0, settingId?: string): number {
  if (figure.powerTier === undefined) {
    const rolled = rollPowerTier(figure.seedKey ?? `character:${figure.i}`, settingId, bandShift);
    if (rolled !== undefined) figure.powerTier = rolled;
  }
  return figure.powerTier ?? 0;
}

export interface HeldRelic {
  grantsTier?: number;
  holder?: { kind: string; id: number };
}

/** Effective tier: the figure's own tier or the best tier a relic it holds grants (0..6). */
export function effectivePowerTier(
  figure: { i: number; powerTier?: number },
  relics: readonly HeldRelic[] = []
): number {
  let tier = figure.powerTier ?? 0;
  for (const relic of relics) {
    if (relic.holder?.kind !== "figure" || relic.holder.id !== figure.i) continue;
    const granted = relic.grantsTier ?? 0;
    if (granted > tier) tier = granted;
  }
  return Math.min(Math.max(0, Math.floor(Number.isFinite(tier) ? tier : 0)), POWER_TIERS.length - 1);
}

const RELIC_GRANT_CHANCE = 0.25;
/** tier weights for tiers 1..6 when a relic does grant power */
const RELIC_GRANT_WEIGHTS = [50, 30, 15, 4, 0.9, 0.1];

/** Roll a relic's granted tier (1..6) deterministically from its seed; undefined for mundane relics or packs without powers. */
export function rollRelicGrantTier(seedKey: string, settingId?: string): number | undefined {
  const max = powerTierMax(settingId);
  if (max <= 0) return undefined;
  const rng = createRng(`${seedKey}:relic-grant`);
  if (rng.next() >= RELIC_GRANT_CHANCE) return undefined;
  const weights = RELIC_GRANT_WEIGHTS.slice(0, max);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = rng.next() * total;
  let index = 0;
  for (; index < weights.length - 1; index++) {
    roll -= weights[index];
    if (roll < 0) break;
  }
  return index + 1;
}

/** Side multiplier from attached figures' tiers; clamped at MAX_POWER_MULTIPLIER. */
export function characterPowerMult(
  figures: readonly { powerTier?: number }[],
  sidePower: number,
  settingId?: string
): number {
  if (powerTierMax(settingId) <= 0) return 1;
  const total = figures.reduce((sum, figure) => sum + tierPower(figure.powerTier ?? 0, settingId), 0);
  if (!sidePower || total <= 0) return 1;
  return Math.min(1 + total / sidePower, MAX_POWER_MULTIPLIER);
}

export interface CharacterPowerEntry {
  figureId: number;
  name: string;
  tier: number;
  label: string;
  power: number;
  /** share of the side's power this figure adds, before the clamp */
  bonus: number;
  /** the tier comes from a held relic rather than the figure's own tier */
  fromRelic?: boolean;
}

export interface CharacterPowerSummary {
  mult: number;
  entries: CharacterPowerEntry[];
}

/** Side multiplier plus the per-character breakdown for the battle modifiers line. */
export function characterPowerSummary(
  figures: readonly { i: number; name?: string; powerTier?: number; fromRelic?: boolean }[],
  sidePower: number,
  settingId?: string
): CharacterPowerSummary {
  const mult = characterPowerMult(figures, sidePower, settingId);
  if (powerTierMax(settingId) <= 0) return { mult, entries: [] };
  const entries = figures
    .filter(figure => (figure.powerTier ?? 0) > 0)
    .map(figure => {
      const tier = figure.powerTier!;
      const power = tierPower(tier, settingId);
      return {
        figureId: figure.i,
        name: figure.name ?? `#${figure.i}`,
        tier,
        label: powerTierLabel(tier, settingId),
        power,
        bonus: sidePower > 0 ? power / sidePower : 0,
        ...(figure.fromRelic ? { fromRelic: true } : {})
      };
    });
  return { mult, entries };
}
