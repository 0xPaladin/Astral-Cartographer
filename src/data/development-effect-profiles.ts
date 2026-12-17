// Starting economy profiles for system developments. Values are base values at `station` tier.
// See docs/plans/development-economy.md.
import type { DevelopmentEffects } from "@/types/development";

export const DEVELOPMENT_EFFECT_PROFILES = {
  civic: { adminFrictionDelta: -0.015, unrestFlat: -0.015, accessFlat: 0.01 },
  culture: { unrestFlat: -0.015, accessFlat: 0.02 },
  faith: { unrestFlat: -0.02, accessFlat: 0.01 },
  health: { unrestFlat: -0.01, accessFlat: 0.015, populationUpkeepPct: -0.01 },
  trade: { productivityPct: 0.02, accessFlat: 0.02 },
  finance: { productivityPct: 0.01, corruptionPoints: -2, accessFlat: 0.01 },
  industry: { productivityPct: 0.03, infrastructureUpkeepPct: 0.01 },
  extraction: { productivityPct: 0.04, populationUpkeepPct: -0.01, infrastructureUpkeepPct: 0.01 },
  agriculture: { productivityPct: 0.03, populationUpkeepPct: -0.02, stockpileDays: 7 },
  logistics: { reachPct: -0.05, infrastructureUpkeepPct: 0.005 },
  storage: { stockpileDays: 14, infrastructureUpkeepPct: 0.005 },
  reduction: { populationUpkeepPct: -0.03, infrastructureUpkeepPct: -0.005 },
  defense: { garrisonUpkeepFlat: 0.15, unrestFlat: -0.01 },
  station: { stationUpkeepFlat: 0.2, productivityPct: 0.02 },
  vice: { corruptionPoints: 6, unrestFlat: 0.01, productivityPct: 0.01 },
  hospitality: { unrestFlat: -0.02, accessFlat: 0.01 },
  infrastructure: { reachPct: -0.08, infrastructureUpkeepPct: 0.01 },
  arcane: { productivityPct: 0.02, accessFlat: 0.005 },
  militaryEducation: { productivityPct: 0.02, adminFrictionDelta: -0.01 },
  residence: { unrestFlat: -0.005, accessFlat: 0.005 },
  ruin: { unrestFlat: 0.01, accessFlat: -0.01 },
  science: { productivityPct: 0.02, accessFlat: 0.005 },
  justice: { corruptionPoints: -8, unrestFlat: -0.01, garrisonUpkeepFlat: 0.05 },
  drift: { corruptionPoints: 2, unrestFlat: 0.01 }
} satisfies Record<string, DevelopmentEffects>;

export type DevelopmentEffectProfileId = keyof typeof DEVELOPMENT_EFFECT_PROFILES;

export function developmentEffectProfile(id: string): DevelopmentEffects | undefined {
  return (DEVELOPMENT_EFFECT_PROFILES as Record<string, DevelopmentEffects>)[id];
}
