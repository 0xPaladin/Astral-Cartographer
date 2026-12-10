// The region-level goods catalog. It reuses the surface catalog's names, units, tags and values,
// but each regime sees only the goods that make sense for its technology and economy.
import { ASTRAL_GOODS_DATA } from "@/data/astral-goods";
import { GOODS_DATA } from "@/data/goods";
import type { DemandCategory } from "@/types/economy";
import type { SystemCultureRegime } from "./system-society";
import type { RegionGood, RegionGoodId } from "./world-regions";

export type RegionGoodRegime = Exclude<SystemCultureRegime, "auto">;

interface SurfaceGood {
  name: string;
  unit: string;
  tags: string[];
  value: number;
  carriage?: number;
  recipes?: Record<string, number>[];
  demandCoverage?: Partial<Record<DemandCategory, number>>;
  icon: string;
  color: string;
}

const OFFWORLD_TAGS = new Set(["compact", "rare", "cutting-edge", "astronautic", "maltech"]);
const ZERO_G_BULK_TAGS = new Set(["fuel", "mineral", "survival", "tool"]);
const OFFWORLD_VALUE_CARRIAGE_MIN = 8;

export interface OffworldGoodOptions {
  regime?: SystemCultureRegime;
  zeroGOnly?: boolean;
}

/** True when a good is compact or valuable enough to cross offworld routes. */
export function isOffworldGood(
  good: Pick<RegionGood, "tags" | "value" | "carriage">,
  options: OffworldGoodOptions = {}
): boolean {
  const { regime, zeroGOnly = false } = options;
  if (good.tags.includes("bulky")) {
    return (
      zeroGOnly &&
      normalizeRegionRegime(regime ?? "nearFuture") === "nearFuture" &&
      good.tags.some(tag => ZERO_G_BULK_TAGS.has(tag))
    );
  }
  if (good.tags.some(tag => OFFWORLD_TAGS.has(tag))) return true;
  return good.value / Math.max(good.carriage, 0.1) >= OFFWORLD_VALUE_CARRIAGE_MIN;
}

const SURFACE_GOODS = new Map<string, SurfaceGood>();
for (const good of [...GOODS_DATA, ...ASTRAL_GOODS_DATA]) SURFACE_GOODS.set(good.name, good);

/** Build a region good from a surface catalog name, falling back to safe placeholders. */
function define(id: RegionGoodId, surfaceName: string, regimes: readonly RegionGoodRegime[]): RegionGood {
  const surface = SURFACE_GOODS.get(surfaceName);
  const tags = [...(surface?.tags ?? [])];
  const value = surface?.value ?? 1;
  const carriage = surface?.carriage ?? 1;
  return {
    id,
    name: surface?.name ?? surfaceName,
    unit: surface?.unit ?? "unit",
    kind: surface?.recipes?.length ? "manufactured" : "raw",
    tags,
    value,
    carriage,
    offworld: isOffworldGood({ tags, value, carriage }),
    demand: { ...(surface?.demandCoverage ?? {}) },
    icon: surface?.icon ?? "goods-wood",
    color: surface?.color ?? "#94a3b8",
    surfaceName,
    regimes
  };
}

const IMPERIAL: readonly RegionGoodRegime[] = ["sectorColony"];
const NEAR_FUTURE: readonly RegionGoodRegime[] = ["nearFuture"];
const SWORD: readonly RegionGoodRegime[] = ["swordAndPlanet"];
const REMNANT: readonly RegionGoodRegime[] = ["shattered"];
const IMPERIAL_FUTURE: readonly RegionGoodRegime[] = ["sectorColony", "nearFuture"];
const FUTURE_REMNANT: readonly RegionGoodRegime[] = ["nearFuture", "shattered"];
const ANY_FUTURE: readonly RegionGoodRegime[] = ["sectorColony", "nearFuture", "shattered"];

export const REGION_GOODS: readonly RegionGood[] = [
  // Shared future staples
  define("grainEngineered", "Basic Rations & Organics", ANY_FUTURE),
  define("metalCommon", "Common Metals & Feedstock", ANY_FUTURE),
  define("fuelCells", "Fusion Plants", ANY_FUTURE),
  define("medicineAdvanced", "Medical Supplies, Advanced", ANY_FUTURE),

  // Imperial / near-future industry
  define("machineryIndustrial", "Tools, Industrial", IMPERIAL),
  define("housewaresBasic", "Basic Consumer & Tooling", IMPERIAL_FUTURE),
  define("electronics", "Exotic Circuitry & AI Cores", IMPERIAL_FUTURE),
  define("luxuryAdvanced", "Housewares, Advanced", IMPERIAL),
  define("colonialSupplies", "Colonial Supplies", IMPERIAL_FUTURE),
  define("smallArmsEnergy", "Small Arms, Energy", IMPERIAL),

  // Near-future colonies
  define("livestockCommon", "Basic Rations & Organics", NEAR_FUTURE),
  define("partsBasic", "Basic Consumer & Tooling", NEAR_FUTURE),
  define("clothing", "Basic Consumer & Tooling", NEAR_FUTURE),
  define("smallArmsProjectile", "Conventional Munitions", FUTURE_REMNANT),

  // Sword and planet
  define("grain", "Grain", SWORD),
  define("cattle", "Cattle", SWORD),
  define("fish", "Fish", SWORD),
  define("wood", "Wood", SWORD),
  define("stone", "Stone", SWORD),
  define("iron", "Iron", SWORD),
  define("wool", "Wool", SWORD),
  define("cloth", "Cloth", SWORD),
  define("wine", "Wine", SWORD),
  define("salt", "Salt", SWORD),
  define("tools", "Tools", SWORD),
  define("arms", "Arms", SWORD),

  // Remnant salvage
  define("scrap", "Relic Tech, Salvage", REMNANT),
  define("toolsBasic", "Basic Consumer & Tooling", REMNANT)
];

const BY_ID = new Map(REGION_GOODS.map(good => [good.id, good]));
const BY_SURFACE_NAME = new Map<string, RegionGoodId>();
for (const good of REGION_GOODS)
  if (!BY_SURFACE_NAME.has(good.surfaceName)) BY_SURFACE_NAME.set(good.surfaceName, good.id);

function goodList(regime: RegionGoodRegime): readonly RegionGood[] {
  return REGION_GOODS.filter(good => good.regimes.includes(regime));
}

export const REGION_GOODS_BY_REGIME: Record<RegionGoodRegime, readonly RegionGood[]> = {
  sectorColony: goodList("sectorColony"),
  nearFuture: goodList("nearFuture"),
  swordAndPlanet: goodList("swordAndPlanet"),
  shattered: goodList("shattered")
};

/** Auto resolves to the imperial catalog; the other requests keep their own. */
export function normalizeRegionRegime(regime: SystemCultureRegime): RegionGoodRegime {
  return regime === "auto" ? "sectorColony" : regime;
}

export function regionGoodsForRegime(regime: SystemCultureRegime): readonly RegionGood[] {
  return REGION_GOODS_BY_REGIME[normalizeRegionRegime(regime)];
}

export function regionGoodIdsForRegime(regime: SystemCultureRegime): RegionGoodId[] {
  return regionGoodsForRegime(regime).map(good => good.id);
}

export function regionGood(id: RegionGoodId): RegionGood | undefined {
  return BY_ID.get(id);
}

/** The surface catalog name to match on promotion; undefined for a custom good. */
export function surfaceGoodNameFor(id: RegionGoodId): string | undefined {
  return BY_ID.get(id)?.surfaceName;
}

/** The region good a surface catalog name maps to; undefined for a custom surface good. */
export function regionGoodIdForSurfaceName(name: string): RegionGoodId | undefined {
  return BY_SURFACE_NAME.get(name);
}

export function isRegionGoodForRegime(id: RegionGoodId, regime: SystemCultureRegime): boolean {
  const good = BY_ID.get(id);
  return Boolean(good?.regimes.includes(normalizeRegionRegime(regime)));
}
