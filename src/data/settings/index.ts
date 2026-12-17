import { ASTRAL_ERAS, clampDevelopment, DEFAULT_DEVELOPMENT, DEFAULT_ERAS, type Era } from "@/data/development";
import {
  CORE_ORGANIZATION_ARCHETYPES,
  CORE_ORGANIZATION_PACKAGES,
  ORGANIZATION_ARCHETYPE_ALIASES,
  ORGANIZATION_PACKAGE_ALIASES
} from "@/data/organizations";
import type { Good } from "@/types/economy";
import type { FactionCategory } from "@/types/factions";
import type { OrganizationArchetypeDef, OrganizationStartingPackage } from "@/types/organizations";
import { ASTRAL_IMPERIUM_PACK } from "./astral-imperium";
import { ASTRAL_TREK_PACK } from "./astral-trek";
import { CORE_VOCABULARY } from "./core-sci-fi";
import { COSMIC_SUPERS_PACK } from "./cosmic-supers";
import { FANTASY_PACK } from "./fantasy";
import { GRIMDARK_PACK } from "./grimdark";
import { NEAR_FUTURE_PACK } from "./near-future";
import { SWORD_AND_PLANET_PACK } from "./sword-and-planet";
import type { SettingDevelopment, SettingEconomy, SettingPack, Vocabulary } from "./types";
import { VERSE_PACK } from "./verse";

export type {
  OrganizationArchetypeDef,
  OrganizationStartingPackage,
  SettingOrganizationConfig
} from "@/types/organizations";
export type {
  SettingDevelopment,
  SettingEconomy,
  SettingMarkerConfig,
  SettingMarkerFamilyText,
  SettingMarkerTypeOverride,
  SettingPack,
  SettingPowersConfig,
  SystemPopulationScale,
  Vocabulary
} from "./types";

export const SETTING_PACKS: Record<string, SettingPack> = {
  [FANTASY_PACK.id]: FANTASY_PACK,
  [ASTRAL_TREK_PACK.id]: ASTRAL_TREK_PACK,
  [ASTRAL_IMPERIUM_PACK.id]: ASTRAL_IMPERIUM_PACK,
  [GRIMDARK_PACK.id]: GRIMDARK_PACK,
  [VERSE_PACK.id]: VERSE_PACK,
  [COSMIC_SUPERS_PACK.id]: COSMIC_SUPERS_PACK
};

/** Additional packs scoped to standalone/system-level generation without altering the sector list. */
export const SYSTEM_SETTING_PACKS: Record<string, SettingPack> = {
  [NEAR_FUTURE_PACK.id]: NEAR_FUTURE_PACK,
  [SWORD_AND_PLANET_PACK.id]: SWORD_AND_PLANET_PACK
};

/** The pack a setting id resolves to; an unknown id keeps the app default. */
export function getSettingPack(id: string | undefined): SettingPack {
  return (id && (SETTING_PACKS[id] ?? SYSTEM_SETTING_PACKS[id])) || FANTASY_PACK;
}

/** The setting's development envelope; absent for fantasy and unconfigured packs. */
export function getSettingDevelopment(id: string | undefined): SettingDevelopment | undefined {
  return getSettingPack(id).development;
}

/** The setting's economy default; absent means market. */
export function getSettingEconomy(id: string | undefined): SettingEconomy {
  return getSettingPack(id).economy ?? "market";
}

/** The era ladder a setting reads in: its own, else the sci-fi or fantasy default. */
export function getSettingEras(id: string | undefined): Era[] {
  const pack = getSettingPack(id);
  return (pack.development?.eras ?? (pack.sciFi ? ASTRAL_ERAS : DEFAULT_ERAS)).map(era => ({ ...era }));
}

/** A level clamped to the setting's normal culture band; no band keeps the fantasy 1–100. */
export function clampToSettingDevelopment(id: string | undefined, level: number): number {
  const band = getSettingDevelopment(id);
  return clampDevelopment(level, band?.min ?? 1, band?.max ?? 100);
}

/** A level clamped to the setting's feral band; no band keeps the given fallback. */
export function clampToFeralDevelopment(id: string | undefined, level: number, fallbackMax = 100): number {
  const feral = getSettingDevelopment(id)?.feral;
  return clampDevelopment(level, feral?.min ?? 1, feral?.max ?? fallbackMax);
}

/** A new/unspecified culture's level for the setting, clamped to its band. */
export function getSettingBaseline(id: string | undefined): number {
  const band = getSettingDevelopment(id);
  return clampDevelopment(band?.baseline ?? DEFAULT_DEVELOPMENT, band?.min ?? 1, band?.max ?? 100);
}

/** The display terms a setting resolves to: the pack's words over the shared sci-fi core. */
export function resolveTerms(id: string | undefined): Vocabulary {
  const pack = getSettingPack(id);
  const terms = {} as Vocabulary;
  for (const group of Object.keys(CORE_VOCABULARY) as (keyof Vocabulary)[]) {
    const merged: Record<string, string> = {};
    if (pack.sciFi) {
      for (const [key, value] of Object.entries(CORE_VOCABULARY[group])) merged[key] = value;
      for (const [key, value] of Object.entries(pack.vocabulary[group] ?? {})) {
        if (value !== undefined) merged[key] = value;
      }
    }
    terms[group] = merged;
  }
  return terms;
}

function definedEntries<T extends object>(value: T | undefined): Partial<T> {
  return Object.fromEntries(Object.entries(value ?? {}).filter(([, entry]) => entry !== undefined)) as Partial<T>;
}

function fallbackOrganizationArchetype(id: string): OrganizationArchetypeDef {
  return {
    id,
    name: id,
    category: "commercial",
    defaultAllegiance: "autonomous",
    defaultExpansionScope: "state",
    defaultAlignment: "neutral",
    icon: "🏢",
    description: "",
    startingPackageId: id
  };
}

/** Resolve a legacy or current organization archetype id to its stable catalog id. */
export function resolveOrganizationArchetypeId(id: string): string {
  return CORE_ORGANIZATION_ARCHETYPES[id] ? id : (ORGANIZATION_ARCHETYPE_ALIASES[id] ?? id);
}

function mergeOrganizationArchetype(
  id: string,
  config: SettingPack["organizations"],
  terms: ReturnType<typeof resolveTerms>
): OrganizationArchetypeDef {
  const base = CORE_ORGANIZATION_ARCHETYPES[id] ?? fallbackOrganizationArchetype(id);
  const override = config?.archetypes?.[id];
  const { hidden: _hidden, ...overrideFields } = override ?? {};
  const merged: OrganizationArchetypeDef = {
    ...base,
    ...definedEntries(overrideFields),
    ...definedEntries(config?.defaults?.[id]),
    id
  };
  const namePatterns = config?.namePatterns?.[id] ?? merged.namePatterns;
  if (namePatterns) merged.namePatterns = namePatterns;
  const label = terms.factionArchetypes[id];
  if (label) merged.name = label;
  return merged;
}

function organizationArchetypeIds(config: SettingPack["organizations"]): Set<string> {
  return new Set([...Object.keys(CORE_ORGANIZATION_ARCHETYPES), ...Object.keys(config?.archetypes ?? {})]);
}

/** Resolve the organization archetype catalog for a setting, with hidden entries removed. */
export function resolveOrganizationArchetypes(settingId?: string): OrganizationArchetypeDef[] {
  const pack = getSettingPack(settingId);
  const config = pack.organizations;
  const terms = resolveTerms(settingId);
  const result: OrganizationArchetypeDef[] = [];
  for (const id of organizationArchetypeIds(config)) {
    if (config?.archetypes?.[id]?.hidden) continue;
    result.push(mergeOrganizationArchetype(id, config, terms));
  }
  return result;
}

/** Resolve one organization archetype for a setting. */
export function resolveOrganizationArchetype(id: string, settingId?: string): OrganizationArchetypeDef | undefined {
  const resolvedId = resolveOrganizationArchetypeId(id);
  return resolveOrganizationArchetypes(settingId).find(archetype => archetype.id === resolvedId);
}

/** Resolve an existing organization's archetype even when the setting hides it from creation. */
export function resolveOrganizationArchetypeDisplay(
  id: string,
  settingId?: string
): OrganizationArchetypeDef | undefined {
  const resolvedId = resolveOrganizationArchetypeId(id);
  const config = getSettingPack(settingId).organizations;
  if (!organizationArchetypeIds(config).has(resolvedId)) return undefined;
  return mergeOrganizationArchetype(resolvedId, config, resolveTerms(settingId));
}

const ORGANIZATION_CATEGORY_ORDER: FactionCategory[] = [
  "commercial",
  "adventuring",
  "underworld",
  "religious",
  "political",
  "martial"
];

/** Categories present in a setting's resolved archetype catalog, in stable display order. */
export function resolveOrganizationCategories(settingId?: string): FactionCategory[] {
  const present = new Set(resolveOrganizationArchetypes(settingId).map(archetype => archetype.category));
  const ordered = ORGANIZATION_CATEGORY_ORDER.filter(category => present.has(category));
  for (const category of present) if (!ordered.includes(category)) ordered.push(category);
  return ordered;
}

/** Resolve all starting packages for a setting. */
export function resolveOrganizationPackages(settingId?: string): OrganizationStartingPackage[] {
  const pack = getSettingPack(settingId);
  const config = pack.organizations;
  const terms = resolveTerms(settingId);
  const ids = new Set([...Object.keys(CORE_ORGANIZATION_PACKAGES), ...Object.keys(config?.packages ?? {})]);
  return [...ids].map(id => {
    const base = CORE_ORGANIZATION_PACKAGES[id] ?? { id, name: id, teams: [] };
    const merged: OrganizationStartingPackage = {
      ...base,
      ...definedEntries(config?.packages?.[id]),
      id
    };
    const label = terms.organizations[id];
    if (label) merged.name = label;
    return merged;
  });
}

/** Resolve one starting package by current or legacy id. */
export function resolveOrganizationPackage(id: string, settingId?: string): OrganizationStartingPackage | undefined {
  const packageId = CORE_ORGANIZATION_PACKAGES[id] ? id : (ORGANIZATION_PACKAGE_ALIASES[id] ?? id);
  return resolveOrganizationPackages(settingId).find(entry => entry.id === packageId);
}

/** Catalogue renames a setting applies to a freshly built Astral catalogue; keyed by generic name. */
export function applySettingGoods(goods: Good[]): Good[] {
  const setting = typeof options === "undefined" ? undefined : options.generation?.setting;
  const renames = getSettingPack(setting).goods;
  if (!Object.keys(renames).length) return goods;
  return goods.map(good => {
    const name = renames[good.name];
    return name ? { ...good, name } : good;
  });
}
