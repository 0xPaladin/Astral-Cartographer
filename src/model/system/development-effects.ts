// Pure resolver for system development economy effects. See docs/plans/development-economy.md.
import { DEVELOPMENT_EFFECT_PROFILES } from "@/data/development-effect-profiles";
import { DEVELOPMENTS_BY_ID } from "@/data/developments";
import { developmentName } from "@/data/settings/terms";
import type {
  DevelopmentDef,
  DevelopmentEffects,
  DevelopmentStatus,
  DevelopmentTier,
  SystemDevelopment
} from "@/types/development";

export const DEVELOPMENT_EFFECT_KEYS = [
  "productivityPct",
  "capacityFlat",
  "corruptionPoints",
  "adminFrictionDelta",
  "reachPct",
  "frictionRateDelta",
  "populationUpkeepPct",
  "infrastructureUpkeepPct",
  "garrisonUpkeepFlat",
  "stationUpkeepFlat",
  "upkeepFlat",
  "unrestFlat",
  "unrestPct",
  "accessFlat",
  "infrastructureProvision",
  "stockpileDays"
] as const;

export type DevelopmentEffectKey = (typeof DEVELOPMENT_EFFECT_KEYS)[number];

export type DevelopmentEffectValues = Record<DevelopmentEffectKey, number>;

export const DEVELOPMENT_STATUS_SCALE: Record<DevelopmentStatus, number> = {
  active: 1,
  damaged: 0.5,
  planned: 0,
  construction: 0,
  derelict: 0,
  ruin: 0
};

export const DEVELOPMENT_TIER_SCALE: Record<DevelopmentTier, number> = {
  outpost: 0.5,
  station: 1,
  major: 2
};

/** System-level caps after summing every contributing development. */
export const DEVELOPMENT_EFFECT_CAPS: Record<DevelopmentEffectKey, readonly [number, number]> = {
  productivityPct: [-0.5, 0.5],
  capacityFlat: [-20, 20],
  corruptionPoints: [-25, 30],
  adminFrictionDelta: [-0.1, 0.1],
  reachPct: [-0.5, 0.25],
  frictionRateDelta: [-0.1, 0.1],
  populationUpkeepPct: [-0.5, 0.5],
  infrastructureUpkeepPct: [-0.5, 0.5],
  garrisonUpkeepFlat: [0, 10],
  stationUpkeepFlat: [0, 10],
  upkeepFlat: [0, 10],
  unrestFlat: [-0.25, 0.25],
  unrestPct: [-0.5, 0.5],
  accessFlat: [-0.25, 0.25],
  infrastructureProvision: [-0.25, 0.25],
  stockpileDays: [0, 90]
};

/** One development's scaled contribution before system caps. */
export interface DevelopmentEffectLine {
  developmentId: string;
  defId: string;
  name: string;
  status: DevelopmentStatus;
  tier: DevelopmentTier;
  /** Status scale × tier scale. */
  scale: number;
  effects: Partial<DevelopmentEffectValues>;
}

export interface SystemDevelopmentEffects extends DevelopmentEffectValues {
  /** Per-development contributors for the UI and CSV. */
  lines: DevelopmentEffectLine[];
}

export const EMPTY_DEVELOPMENT_EFFECTS: SystemDevelopmentEffects = Object.freeze({
  productivityPct: 0,
  capacityFlat: 0,
  corruptionPoints: 0,
  adminFrictionDelta: 0,
  reachPct: 0,
  frictionRateDelta: 0,
  populationUpkeepPct: 0,
  infrastructureUpkeepPct: 0,
  garrisonUpkeepFlat: 0,
  stationUpkeepFlat: 0,
  upkeepFlat: 0,
  unrestFlat: 0,
  unrestPct: 0,
  accessFlat: 0,
  infrastructureProvision: 0,
  stockpileDays: 0,
  lines: Object.freeze([]) as unknown as DevelopmentEffectLine[]
}) as SystemDevelopmentEffects;

function resolvedBaseEffects(def: DevelopmentDef): DevelopmentEffects | undefined {
  const profile = def.effectProfile
    ? (DEVELOPMENT_EFFECT_PROFILES as Record<string, DevelopmentEffects>)[def.effectProfile]
    : undefined;
  if (!profile && !def.effects) return undefined;
  return { ...profile, ...def.effects };
}

function finiteOrZero(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function clamp(value: number, [min, max]: readonly [number, number]): number {
  return Math.min(max, Math.max(min, value));
}

/** Sum active development effects with tier/status scaling, per-system caps and contributor lines. */
export function resolveDevelopmentEffects(
  developments: readonly SystemDevelopment[] | null | undefined,
  defs: Readonly<Record<string, DevelopmentDef>> = DEVELOPMENTS_BY_ID
): SystemDevelopmentEffects {
  if (!developments?.length) return EMPTY_DEVELOPMENT_EFFECTS;

  const totals: DevelopmentEffectValues = {
    productivityPct: 0,
    capacityFlat: 0,
    corruptionPoints: 0,
    adminFrictionDelta: 0,
    reachPct: 0,
    frictionRateDelta: 0,
    populationUpkeepPct: 0,
    infrastructureUpkeepPct: 0,
    garrisonUpkeepFlat: 0,
    stationUpkeepFlat: 0,
    upkeepFlat: 0,
    unrestFlat: 0,
    unrestPct: 0,
    accessFlat: 0,
    infrastructureProvision: 0,
    stockpileDays: 0
  };
  const lines: DevelopmentEffectLine[] = [];

  for (const development of developments) {
    if (!development || development.removed) continue;
    const def = defs[development.defId];
    const base = def ? resolvedBaseEffects(def) : undefined;
    if (!def || !base) continue;
    const statusScale = DEVELOPMENT_STATUS_SCALE[development.status] ?? 0;
    if (statusScale <= 0) continue;
    const tier: DevelopmentTier =
      development.tier && development.tier in DEVELOPMENT_TIER_SCALE ? development.tier : "station";
    const scale = statusScale * DEVELOPMENT_TIER_SCALE[tier];
    if (scale <= 0) continue;

    const lineEffects: Partial<DevelopmentEffectValues> = {};
    for (const key of DEVELOPMENT_EFFECT_KEYS) {
      const value = finiteOrZero(base[key]) * scale;
      if (value === 0) continue;
      totals[key] += value;
      lineEffects[key] = value;
    }
    if (Object.keys(lineEffects).length === 0) continue;
    const defaultName = defs === DEVELOPMENTS_BY_ID ? developmentName(development.defId) : def.name;
    lines.push({
      developmentId: development.id,
      defId: development.defId,
      name: development.name ?? defaultName ?? development.defId,
      status: development.status,
      tier,
      scale,
      effects: lineEffects
    });
  }

  if (lines.length === 0) return EMPTY_DEVELOPMENT_EFFECTS;

  for (const key of DEVELOPMENT_EFFECT_KEYS) {
    totals[key] = clamp(totals[key], DEVELOPMENT_EFFECT_CAPS[key]);
  }
  return { ...totals, lines };
}
