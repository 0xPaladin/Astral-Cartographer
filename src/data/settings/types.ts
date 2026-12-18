import type { Era } from "@/data/development";
import type { EconomyMode } from "@/types/economy";
import type { Commodity } from "@/types/kingdom";
import type { SettingOrganizationConfig } from "@/types/organizations";

/** A setting's economy default: one mode, or mixed for a per-polity derivation. */
export type SettingEconomy = EconomyMode | "mixed";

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
  developments: Record<string, string>;
  activities: Record<string, string>;
  events: Record<string, string>;
  teams: Record<string, string>;
  organizations: Record<string, string>;
  rooms: Record<string, string>;
  buildings: Record<string, string>;
  managers: Record<string, string>;
  vehicleKinds: Record<string, string>;
  scaleLabels: Record<string, string>;
  cultureTypes: Record<string, string>;
  virtues: Record<string, string>;
  factionCategories: Record<string, string>;
  factionArchetypes: Record<string, string>;
  factionAssets: Record<string, string>;
  heroArchetypes: Record<string, string>;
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

/**
 * A setting's plausible development band: the genre envelope around its cultures.
 * The band constrains generated cultures and settled land; `feral` is the separate,
 * deliberately low-tech band for unclaimed and primitive worlds.
 */
export interface SettingDevelopment {
  /** the lowest level a normal, settled culture gets */
  min: number;
  /** the highest level a culture gets */
  max: number;
  /** a new or unspecified culture's level */
  baseline: number;
  /** random variation around the baseline, in points */
  spread?: number;
  /** the band for unclaimed and deliberately primitive worlds */
  feral?: { min: number; max: number };
  /** the era ladder this setting reads in; absent uses the setting's default */
  eras?: Era[];
}

/** Per-type marker overrides inside a setting pack (top-level labels, weights, and prose). */
export interface SettingMarkerTypeOverride {
  /** Anomaly / display reading label for this marker type in this setting. */
  reading?: string;
  /** Pin glyph / emoji override for rendering and native generation. */
  icon?: string;
  /** Override anomaly family bucket for legend pools and hook boosts. */
  family?: string;
  /** Density multiplier; `0` suppresses automatic generation in this setting. */
  multiplier?: number;
  min?: number;
  each?: number;
  /** Optional title patterns or proper names (`{state}`, `{culture}`, `{religion}`, `{burg}`, `{good}`). */
  names?: string[];
  /** Setting-specific legend lead sentences for this marker type. */
  leads?: string[];
  /** Setting-specific legend coda sentences for this marker type. */
  codas?: string[];
}

/** Per-family legend sentence pool overrides for a setting pack. */
export interface SettingMarkerFamilyText {
  leads?: string[];
  codas?: string[];
}

/** Top-level marker configuration overrides for a setting pack. */
export interface SettingMarkerConfig {
  types?: Record<string, SettingMarkerTypeOverride>;
  families?: Record<string, SettingMarkerFamilyText>;
}

/** Power-tier axis for a setting pack: labels, roll weights and battle-power units per tier. */
export interface SettingPowersConfig {
  /** tier labels by level, over the defaults; a shorter array caps the ladder */
  labels?: string[];
  /** rarity weights for tiers 0..N among hero/villain rolls; absent = no powers */
  weights?: number[];
  /** battle-power units per tier, over the shared table */
  power?: number[];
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
  /** the setting's system-population scale; absent keeps the map's fantasy population units */
  systemPopulation?: SystemPopulationScale;
  /** the setting's economy default; absent means market */
  economy?: SettingEconomy;
  /** the setting's development envelope; absent keeps the map's 1–100 fantasy scale */
  development?: SettingDevelopment;
  /** Organization archetype labels, defaults, visibility and starting-package overrides. */
  organizations?: SettingOrganizationConfig;
  /** Top-level marker type weights, icons, labels, and legend overrides. */
  markers?: SettingMarkerConfig;
  /** Power-tier axis: absent means the setting has no powers. */
  powers?: SettingPowersConfig;
}
