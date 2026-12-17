import type { Province } from "@/model/political/provinces-generator";
import type { State } from "@/model/political/states-generator";
import type { Culture } from "@/model/society/cultures-generator";
import type { Religion } from "@/model/society/religions-generator";
import type { PolityPolicy, StatProfile } from "@/model/system/system-stats";
import type { DemandCategory } from "./economy";

// Surface archetypes bridging astral-system astrophysics (HI, hydrographics, atmosphere,
// temperature) and FMG's physical generators (heightmap template, biomes, rivers, lakes).
// The archetype lives on options.map.geography; when it is absent the map is terran and every
// generator behaves exactly like standard fantasy map generation.

export const PLANETARY_ARCHETYPES = ["terran", "lunar", "martian", "icy_moon", "titan", "volcanic"] as const;

export type PlanetaryArchetype = (typeof PLANETARY_ARCHETYPES)[number];

/** the heightmap template each archetype materializes with; terran keeps the standard globe template */
export const ARCHETYPE_HEIGHTMAP_TEMPLATES: Record<PlanetaryArchetype, string> = {
  terran: "globeWorld",
  lunar: "lunarWorld",
  martian: "martianWorld",
  icy_moon: "icyMoon",
  titan: "titanWorld",
  volcanic: "volcanicWorld"
};

export type OriginGoodFlow = "LOCAL" | "BUY" | "MFG" | "SELL";

/** One good of the sector burg's economy, copied down when the system is adopted. */
export interface OriginGoodRecord {
  /** stable slug of the surface good name, the key regions and later phases share */
  key: string;
  name: string;
  unit: string;
  kind: "raw" | "manufactured";
  tags: string[];
  value: number;
  icon: string;
  color: string;
  /** the dominant action, for the Type column */
  flow: OriginGoodFlow;
  /** units the burg made, by gathering or by recipe */
  produced: number;
  /** units bought from the sector */
  bought: number;
  /** units sold to the sector */
  sold: number;
  price?: number;
  stock?: number;
  demand?: Partial<Record<DemandCategory, number>>;
  /** sector deposit cells carrying this good */
  deposits?: number;
  /** biome id -> deposit cells */
  depositBiomes?: Record<number, number>;
}

/** The burg's economy as read at adoption: a snapshot, not a live view. */
export interface OriginBurgEconomy {
  burgId: number;
  burgName: string;
  goods: OriginGoodRecord[];
}

/** Sector star system context binding a materialized world to its parent polity, culture and religion */
export interface SystemOriginContext {
  burgId: number;
  burgName: string;
  population: number;
  isCapital: boolean;
  port: number;
  culture?: Culture;
  minorityCultures?: Culture[];
  state?: State;
  province?: Province;
  religion?: Religion;
  /** the sector state's stat snapshot when the system is adopted */
  profile?: StatProfile;
  /** the sector state's fiscal policy, for top-down regimes */
  policy?: PolityPolicy;
  /** the star system burg's product, in sector credits */
  product?: number;
  /** the star system burg's treasury balance */
  treasury?: number;
  /** the burg economy copied down at adoption */
  economy?: OriginBurgEconomy;
  /** resolved system hook id (stored or chart-rolled) */
  systemHook?: string;
  /** resolved world tag ids (stored or chart-rolled) */
  worldTags?: string[];
}
