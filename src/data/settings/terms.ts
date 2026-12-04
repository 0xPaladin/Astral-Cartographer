// Setting-aware display names: the pack's words over the shared core, then the catalog's own name.
import { capitalize } from "@/utils/string-utils";
import { resolveTerms, type Vocabulary } from "./index";

export type { Vocabulary };

type Group = keyof Vocabulary;

let cachedSetting: string | null = null;
let cachedTerms: Vocabulary | null = null;

function terms(): Vocabulary {
  const setting = typeof options === "undefined" ? "fantasy" : (options.generation?.setting ?? "fantasy");
  if (cachedSetting !== setting || !cachedTerms) {
    cachedTerms = resolveTerms(setting);
    cachedSetting = setting;
  }
  return cachedTerms;
}

/** The setting's word for a catalog entry, or the catalog's own name when the setting has none. */
export function term(group: Group, id: string, fallback: string): string {
  return terms()[group][id] ?? fallback;
}

export const skillName = (id: string): string => term("skills", id, capitalize(id));
export const commodityLabel = (id: string): string => term("commodities", id, capitalize(id));
export const capitalLabel = (id: string): string => term("capitals", id, id);
export const cultureTypeLabel = (id: string): string => term("cultureTypes", id, id);
export const virtueLabel = (word: string): string => term("virtues", word, word);
export const structureName = (id: string, fallback = id): string => term("structures", id, fallback);
export const activityName = (id: string, fallback = id): string => term("activities", id, fallback);
export const eventName = (id: string, fallback = id): string => term("events", id, fallback);
export const teamName = (id: string, fallback = id): string => term("teams", id, fallback);
export const organizationName = (id: string, fallback = id): string => term("organizations", id, fallback);
export const roomName = (id: string, fallback = id): string => term("rooms", id, fallback);
export const buildingName = (id: string, fallback = id): string => term("buildings", id, fallback);
export const managerName = (id: string, fallback = id): string => term("managers", id, fallback);
export const roleName = (id: string, fallback = id): string => term("roles", id, fallback);
export const charterName = (id: string, fallback = id): string => term("charters", id, fallback);
export const governmentName = (id: string, fallback = id): string => term("governments", id, fallback);
export const heartlandName = (id: string, fallback = id): string => term("heartlands", id, fallback);
