// Setting-aware display names: the pack's words over the shared core, then the catalog's own name.
import { DEVELOPMENTS_BY_ID } from "@/data/developments";
import { isAstralView } from "@/renderers/view-mode";
import { capitalize } from "@/utils/string-utils";
import { resolveTerms, type Vocabulary } from "./index";

export type { Vocabulary };

type Group = keyof Vocabulary;

let cachedSetting: string | null = null;
let cachedTerms: Vocabulary | null = null;

function activeSettingId(explicit?: string): string {
  if (explicit) return explicit;
  const raw = typeof options === "undefined" ? "fantasy" : (options.generation?.setting ?? "fantasy");
  if (raw === "fantasy" && isAstralView()) return "astralTrek";
  return raw;
}

function terms(explicit?: string): Vocabulary {
  const setting = activeSettingId(explicit);
  if (cachedSetting !== setting || !cachedTerms) {
    cachedTerms = resolveTerms(setting);
    cachedSetting = setting;
  }
  return cachedTerms;
}

/** The setting's word for a catalog entry, or the catalog's own name when the setting has none. */
export function term(group: Group, id: string, fallback: string, settingId?: string): string {
  return terms(settingId)[group][id] ?? fallback;
}

export const skillName = (id: string, settingId?: string): string => term("skills", id, capitalize(id), settingId);
export const commodityLabel = (id: string): string => term("commodities", id, capitalize(id));
export const capitalLabel = (id: string, settingId?: string): string => term("capitals", id, id, settingId);

const CAPITAL_SHORT_OVERRIDES: Record<string, string> = {
  Patronage: "Pt",
  Psionics: "Ps",
  Warp: "Wp",
  Biotics: "Bt",
  Compute: "Cm",
  Essence: "Es",
  Aether: "Ae"
};

/** Compact badge/cost code for one of the five Pathfinder capital types. */
export function capitalShortLabel(id: string, settingId?: string): string {
  const full = term("capitals", id, id, settingId);
  return CAPITAL_SHORT_OVERRIDES[full] ?? full.slice(0, 1).toUpperCase();
}
export const cultureTypeLabel = (id: string): string => term("cultureTypes", id, id);
export const virtueLabel = (word: string): string => term("virtues", word, word);
export const structureName = (id: string, fallback = id, settingId?: string): string =>
  term("structures", id, fallback, settingId);
export function developmentName(id: string, fallback?: string, settingId?: string): string {
  const def = DEVELOPMENTS_BY_ID[id];
  const catalogName = fallback ?? def?.name ?? id;
  const direct = terms(settingId).developments[id];
  if (direct) return direct;
  if (def?.kingdomStructureId) return structureName(def.kingdomStructureId, catalogName, settingId);
  return catalogName;
}
export const activityName = (id: string, fallback = id, settingId?: string): string =>
  term("activities", id, fallback, settingId);
export const eventName = (id: string, fallback = id, settingId?: string): string =>
  term("events", id, fallback, settingId);
export const teamName = (id: string, fallback = id, settingId?: string): string =>
  term("teams", id, fallback, settingId);
export const organizationName = (id: string, fallback = id, settingId?: string): string =>
  term("organizations", id, fallback, settingId);
export const roomName = (id: string, fallback = id, settingId?: string): string =>
  term("rooms", id, fallback, settingId);
export const buildingName = (id: string, fallback = id, settingId?: string): string =>
  term("buildings", id, fallback, settingId);
export const managerName = (id: string, fallback = id, settingId?: string): string =>
  term("managers", id, fallback, settingId);
export const vehicleKindLabel = (id: string, fallback = id, settingId?: string): string =>
  term("vehicleKinds", id, fallback, settingId);
export const scaleLabel = (id: string, fallback = id, settingId?: string): string =>
  term("scaleLabels", id, fallback, settingId);
export const roleName = (id: string, fallback = id, settingId?: string): string =>
  term("roles", id, fallback, settingId);
export const charterName = (id: string, fallback = id, settingId?: string): string =>
  term("charters", id, fallback, settingId);
export const governmentName = (id: string, fallback = id, settingId?: string): string =>
  term("governments", id, fallback, settingId);
export const heartlandName = (id: string, fallback = id, settingId?: string): string =>
  term("heartlands", id, fallback, settingId);
export const factionCategoryLabel = (id: string, settingId?: string): string =>
  term("factionCategories", id, capitalize(id), settingId);
export const factionArchetypeLabel = (id: string, fallback = id, settingId?: string): string =>
  term("factionArchetypes", id, fallback, settingId);
export const factionAssetLabel = (id: string, fallback = id, settingId?: string): string =>
  term("factionAssets", id, fallback, settingId);
export const heroArchetypeLabel = (id: string, fallback = id, settingId?: string): string =>
  term("heroArchetypes", id, fallback, settingId);
