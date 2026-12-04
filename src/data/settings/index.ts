import type { Good } from "@/types/economy";
import { ASTRAL_TREK_PACK } from "./astral-trek";
import { CORE_VOCABULARY } from "./core-sci-fi";
import { FANTASY_PACK } from "./fantasy";
import { GRIMDARK_PACK } from "./grimdark";
import type { SettingPack, Vocabulary } from "./types";
import { VERSE_PACK } from "./verse";

export type { SettingPack, Vocabulary };

export const SETTING_PACKS: Record<string, SettingPack> = {
  [FANTASY_PACK.id]: FANTASY_PACK,
  [ASTRAL_TREK_PACK.id]: ASTRAL_TREK_PACK,
  [GRIMDARK_PACK.id]: GRIMDARK_PACK,
  [VERSE_PACK.id]: VERSE_PACK
};

/** The pack a setting id resolves to; an unknown id keeps the app default. */
export function getSettingPack(id: string | undefined): SettingPack {
  return (id && SETTING_PACKS[id]) || FANTASY_PACK;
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

/** Catalogue renames per setting (e.g. Verse restoring its own register); keyed by the generic name. */
const SETTING_GOODS: Record<string, Record<string, string>> = {
  [VERSE_PACK.id]: {
    "Longevity Treatment": "Ghoul Immortality Tech",
    "Exotic Circuitry & AI Cores": "Esoteric Circuitry & VI Cores"
  }
};

/**
 * Apply the active setting's catalogue renames to a freshly built Astral catalogue. Only names
 * change: ids, prices, tags, recipes and every id-keyed reference are untouched.
 */
export function applySettingGoods(goods: Good[]): Good[] {
  const setting = typeof options === "undefined" ? undefined : options.generation?.setting;
  const renames = SETTING_GOODS[getSettingPack(setting).id];
  if (!renames) return goods;
  return goods.map(good => {
    const name = renames[good.name];
    return name ? { ...good, name } : good;
  });
}
