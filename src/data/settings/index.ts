import { ASTRAL_ERAS, clampDevelopment, DEFAULT_DEVELOPMENT, DEFAULT_ERAS, type Era } from "@/data/development";
import type { Good } from "@/types/economy";
import { ASTRAL_IMPERIUM_PACK } from "./astral-imperium";
import { ASTRAL_RELAY_PACK } from "./astral-relay";
import { ASTRAL_TREK_PACK } from "./astral-trek";
import { CORE_VOCABULARY } from "./core-sci-fi";
import { CORE_DOSSIER, type DossierTables } from "./dossier";
import { FANTASY_PACK } from "./fantasy";
import { GRIMDARK_PACK } from "./grimdark";
import { NEAR_FUTURE_PACK } from "./near-future";
import { SWORD_AND_PLANET_PACK } from "./sword-and-planet";
import type { SettingDevelopment, SettingPack, Vocabulary } from "./types";
import { VERSE_PACK } from "./verse";

export type { DossierOverrides, DossierSlot, DossierTables } from "./dossier";
export type { SettingDevelopment, SettingPack, SystemPopulationScale, Vocabulary } from "./types";

export const SETTING_PACKS: Record<string, SettingPack> = {
  [FANTASY_PACK.id]: FANTASY_PACK,
  [ASTRAL_TREK_PACK.id]: ASTRAL_TREK_PACK,
  [ASTRAL_IMPERIUM_PACK.id]: ASTRAL_IMPERIUM_PACK,
  [ASTRAL_RELAY_PACK.id]: ASTRAL_RELAY_PACK,
  [GRIMDARK_PACK.id]: GRIMDARK_PACK,
  [VERSE_PACK.id]: VERSE_PACK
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

/** The dossier tables a setting resolves to: its own overrides over the shared core. */
export function resolveDossier(id: string | undefined): DossierTables {
  const pack = getSettingPack(id);
  const overrides = pack.dossier ?? {};
  return {
    slots: { ...CORE_DOSSIER.slots, ...overrides.slots },
    hooks: { ...CORE_DOSSIER.hooks, ...overrides.hooks },
    hookLabels: { ...CORE_DOSSIER.hookLabels, ...overrides.hookLabels },
    pressures: { ...CORE_DOSSIER.pressures, ...overrides.pressures },
    worldTypes: { ...CORE_DOSSIER.worldTypes, ...overrides.worldTypes },
    hookFallback: overrides.hookFallback ?? CORE_DOSSIER.hookFallback
  };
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
