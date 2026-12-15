import { DEFAULT_POLITY_ECONOMY_PROFILES, POLITY_ECONOMY_PROFILE_IDS } from "@/data/astral-economy-profiles";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import type { State } from "@/model/political/states-generator";
import type { PolityEconomyProfile, PolityEconomyProfileValues } from "@/types/economy";
import { minmax } from "@/utils/number-utils";

type ProfileSettings = { profiles: Record<string, PolityEconomyProfileValues> };

/** The map's stored overrides; an old map or a test object may not have the field yet. */
function settings(): ProfileSettings {
  if (typeof options === "undefined") return { profiles: {} };
  const map = options.map as typeof options.map & { astralEconomy?: ProfileSettings };
  map.astralEconomy ??= { profiles: {} };
  return map.astralEconomy;
}

function merge(id: string): PolityEconomyProfile {
  const fallback = DEFAULT_POLITY_ECONOMY_PROFILES[id] ?? DEFAULT_POLITY_ECONOMY_PROFILES.imperium;
  const override = settings().profiles[id];
  return override ? { ...fallback, ...override, id, name: fallback.name } : fallback;
}

/** Every profile, with map overrides applied. */
export function listPolityEconomyProfiles(): PolityEconomyProfile[] {
  return POLITY_ECONOMY_PROFILE_IDS.map(merge);
}

export function getPolityEconomyProfile(id: string): PolityEconomyProfile {
  return merge(id);
}

/** Write one profile's values to the map, clamped to the schema's ranges. */
export function setPolityEconomyProfile(id: string, values: Partial<PolityEconomyProfileValues>): void {
  const current = merge(id);
  const next: PolityEconomyProfileValues = {
    adminFriction: clamp(values.adminFriction ?? current.adminFriction, 0, 1),
    empireSizeThreshold: Math.max(0, values.empireSizeThreshold ?? current.empireSizeThreshold),
    empireSizeRate: Math.max(0, values.empireSizeRate ?? current.empireSizeRate),
    unrestMultiplier: Math.max(0, values.unrestMultiplier ?? current.unrestMultiplier),
    needsFloor: clamp(values.needsFloor ?? current.needsFloor, 0, 1),
    accessFloor: clamp(values.accessFloor ?? current.accessFloor, 0, 1)
  };
  settings().profiles[id] = next;
}

/** Replace every stored override; used by reset and import. */
export function replacePolityEconomyProfiles(profiles: Record<string, PolityEconomyProfileValues>): void {
  settings().profiles = profiles;
}

export function resetPolityEconomyProfiles(): void {
  settings().profiles = {};
}

/** Which profile a state reads: setting and government shape, with a few explicit overrides. */
export function polityProfileIdForState(state: State): string {
  const setting = typeof options === "undefined" ? undefined : options.generation?.setting;
  if (setting === "grimdark") return "grimdark";

  const culture = pack.cultures?.[state.culture ?? 0];
  if (culture?.base === "VRHUI") return "hive";

  const form = state.formName ?? "";
  if (/Trade Company|Corporation|Conglomerate|Company/i.test(form)) return "corporate";
  if (state.form === "Union") return "union";
  if (state.form === "Republic") return "federation";
  if (effectiveEconomyMode(state) === "post-scarcity") return "federation";
  return "imperium";
}

export function polityProfileForState(state: State): PolityEconomyProfile {
  return getPolityEconomyProfile(polityProfileIdForState(state));
}

function clamp(value: number, min: number, max: number): number {
  return minmax(Number.isFinite(value) ? value : min, min, max);
}
