import type { Commodity } from "@/types/kingdom";
import type { DossierOverrides } from "./dossier";

/** Display text for a catalog entry, keyed by its stable id; a missing id keeps the catalog name. */
export interface Vocabulary {
  commodities: Record<string, string>;
  skills: Record<string, string>;
  capitals: Record<string, string>;
  charters: Record<string, string>;
  governments: Record<string, string>;
  heartlands: Record<string, string>;
  roles: Record<string, string>;
  structures: Record<string, string>;
  activities: Record<string, string>;
  events: Record<string, string>;
  teams: Record<string, string>;
  organizations: Record<string, string>;
  rooms: Record<string, string>;
  buildings: Record<string, string>;
  managers: Record<string, string>;
  cultureTypes: Record<string, string>;
  virtues: Record<string, string>;
}

export type VocabularyOverrides = { [K in keyof Vocabulary]?: Partial<Vocabulary[K]> };

/**
 * A setting's system-population scale: FMG burg points are fantasy-sized, so a sci-fi reading
 * maps them to system people with `peopleAtOne * points ** exponent`. The core threshold is in
 * points, keeping star classes independent of the chosen people scale.
 */
export interface SystemPopulationScale {
  /** system people at one population point */
  peopleAtOne: number;
  /** the power applied to population points; 2 spreads outposts to core worlds */
  exponent: number;
  /** population points from which a system counts as a core/habitable world */
  corePoints: number;
}

/** A setting: which content a sector draws from and what everything reads as. */
export interface SettingPack {
  id: string;
  label: string;
  /** whether the shared sci-fi vocabulary core applies; only the fantasy pack opts out */
  sciFi: boolean;
  /** the culture set a new sector starts from; absent keeps the app default */
  cultureSet?: string;
  /** the name bases this setting draws from, by id */
  nameBases: string[];
  vocabulary: VocabularyOverrides;
  /** catalogue renames, keyed by the generic catalogue's good name */
  goods: Record<string, string>;
  /** the kingdom commodity a good feeds, by lowercase good name; overrides the tag map */
  commodityFor: Record<string, Commodity>;
  /** dossier words this setting overrides; the shared sci-fi core fills the rest */
  dossier: DossierOverrides;
  /** the setting's system-population scale; absent keeps the map's fantasy population units */
  systemPopulation?: SystemPopulationScale;
}
