import { KOPPEN_CLASSES } from "@orogen/v2/js/climate/koppen.js";
import { MOD_WORDS, SOIL_WORDS } from "@orogen/v2/js/farming/farming.js";
import { DEPOSITS } from "@orogen/v2/js/geology/deposits.js";
import { ROCK_INFO } from "@orogen/v2/js/geology/rocks.js";
import { Goods } from "@/model/economy/goods-generator";
import { isWater } from "@/utils/height-utils";
import { samplerFor } from "./orogen-sampler";
import type { OrogenWorldData } from "./orogen-spec";
import { clampLatDeg, sampleEquirectBilinear, sampleEquirectNearest, wrapLonDeg } from "./world-projection";

const DEPOSIT_TO_FMG_GOOD: Record<string, string> = {
  porphyry: "Copper",
  epithermal: "Gold",
  orogenicGold: "Gold",
  vms: "Copper",
  skarn: "Copper",
  mvt: "Silver",
  sedex: "Silver",
  tin: "Tin",
  iocg: "Iron",
  magmatic: "Copper",
  layered: "Iron",
  nativeCopper: "Copper",
  kimberlite: "Gemstones",
  greenstoneGold: "Gold",
  bif: "Iron",
  reef: "Gold",
  oil: "Oil",
  gas: "Oil",
  bitumen: "Oil",
  bauxite: "Stone",
  niLaterite: "Iron",
  ironLaterite: "Iron",
  supergene: "Copper",
  gossan: "Gold",
  placerGold: "Gold",
  placerTin: "Tin",
  placerDiamond: "Gemstones",
  salt: "Salt",
  ironstone: "Iron",
  bogIron: "Iron",
  coal: "Coal",
  peat: "Coal",
  wood: "Wood",
  flint: "Stone",
  obsidian: "Gemstones",
  jade: "Gemstones",
  agate: "Gemstones",
  pegmatite: "Gemstones",
  emerald: "Gemstones",
  corundum: "Gemstones",
  lapis: "Gemstones",
  basaltGems: "Gemstones",
  amethyst: "Gemstones",
  opal: "Gemstones",
  turquoise: "Gemstones",
  garnet: "Gemstones",
  gemPlacer: "Gemstones",
  stoneLimestone: "Stone",
  stoneSandstone: "Stone",
  stoneGranite: "Stone",
  stoneMarble: "Marble",
  stoneSlate: "Stone",
  clay: "Clay",
  ironVein: "Iron"
};

// Higher-value strategic minerals take precedence when a deposit grid cell hosts multiple systems.
const STRATEGIC_GOOD_PRIORITY: Record<string, number> = {
  Gold: 10,
  Gemstones: 9,
  Silver: 8,
  Tin: 7,
  Copper: 6,
  Iron: 5,
  Oil: 4,
  Coal: 4,
  Salt: 3,
  Marble: 3,
  Clay: 2,
  Stone: 1,
  Wood: 1
};

export interface OrogenDepositHit {
  id: string;
  name: string;
  group: string;
  richness: number;
  fmgGood: string;
}

export interface OrogenCellInspection {
  lonDeg: number;
  latDeg: number;
  elevationM: number;
  koppenCode: string;
  koppenName: string;
  rockName: string;
  soilDescription: string;
  farmingSuitability: number;
  deposits: OrogenDepositHit[];
}

export class DepositGridLookup {
  private readonly slotByGridCell = new Map<number, number>();
  readonly w: number;
  readonly h: number;

  constructor(private readonly deposits: NonNullable<NonNullable<OrogenWorldData["raster"]["geology"]>["deposits"]>) {
    this.w = deposits.w;
    this.h = deposits.h;
    for (let j = 0; j < deposits.cells.length; j++) {
      this.slotByGridCell.set(deposits.cells[j]!, j);
    }
  }

  sampleDeposits(lonDeg: number, latDeg: number, minRichness = 0.25): OrogenDepositHit[] {
    const px = Math.floor(((wrapLonDeg(lonDeg) + 180) / 360) * this.w);
    const py = Math.floor(((90 - clampLatDeg(latDeg)) / 180) * this.h);
    const cx = ((px % this.w) + this.w) % this.w;
    const cy = Math.max(0, Math.min(this.h - 1, py));
    const slot = this.slotByGridCell.get(cy * this.w + cx);
    if (slot === undefined) return [];

    const K = this.deposits.cells.length;
    const data = this.deposits.data;
    const hits: OrogenDepositHit[] = [];

    for (let row = 0; row < DEPOSITS.length; row++) {
      const richness = (data[row * K + slot] ?? 0) / 255;
      if (richness < minRichness) continue;
      const def = DEPOSITS[row]!;
      hits.push({
        id: def.id,
        name: def.name,
        group: def.group,
        richness,
        fmgGood: DEPOSIT_TO_FMG_GOOD[def.id] ?? "Stone"
      });
    }

    hits.sort((a, b) => b.richness - a.richness);
    return hits;
  }
}

/**
 * Blend Orogen V2's farming/soil/floodplain suitability into `pack.cells.s`
 * and recompute `pack.cells.pop` so populations and capitals anchor on fertile ground.
 */
export function applyOrogenFarming(world: OrogenWorldData): void {
  const farming = world.raster.farming;
  if (!farming) return;

  const { cells, biomes } = pack;
  const n = cells.i.length;
  const sampler = samplerFor(world);
  let meanRealArea = 0;
  for (let cellId = 0; cellId < n; cellId++) {
    meanRealArea += (cells.area[cellId] ?? 0) * sampler.areaFactorAtY(cells.p[cellId]![1]);
  }
  meanRealArea = meanRealArea / n || 1;

  for (let cellId = 0; cellId < n; cellId++) {
    if (isWater(cellId, pack)) {
      cells.s[cellId] = 0;
      cells.pop[cellId] = 0;
      continue;
    }
    const biome = biomes[cells.biome[cellId]];
    if (!biome || biome.habitability <= 0) {
      cells.s[cellId] = 0;
      cells.pop[cellId] = 0;
      continue;
    }

    // The pack split inherits its grid cell's sample, so farming agrees with the cell's height.
    const sample = sampler.gridSample(cells.g[cellId] ?? cellId);

    const rainFarm = sampler.bilinear(farming.rain, farming.w, farming.h, sample) / 255;
    const warmFarm = sampler.bilinear(farming.warm, farming.w, farming.h, sample) / 255;
    const floodFarm = sampler.bilinear(farming.flood, farming.w, farming.h, sample) / 255;
    const canalFarm = sampler.bilinear(farming.canal, farming.w, farming.h, sample) / 255;
    const soilFert = sampler.bilinear(farming.soil, farming.w, farming.h, sample) / 255;
    const pasture = sampler.bilinear(farming.pasture, farming.w, farming.h, sample) / 255;
    const slope = sampler.bilinear(farming.slope, farming.w, farming.h, sample) / 255;

    // Best agricultural potential combining rain-fed crops, irrigation/floodplains, and pastoral land.
    const cropPotential = Math.max(rainFarm, Math.min(1, warmFarm * Math.max(floodFarm, canalFarm)));
    const agScore = (cropPotential * 0.55 + soilFert * 0.25 + pasture * 0.2) * (0.35 + 0.65 * slope);
    const orogenSuitability = Math.round(agScore * 42);

    const blended = Math.max(1, Math.round(cells.s[cellId] * 0.55 + orogenSuitability * 0.75));
    const realArea = (cells.area[cellId] ?? 0) * sampler.areaFactorAtY(cells.p[cellId]![1]);
    cells.s[cellId] = blended;
    cells.pop[cellId] = (blended * realArea) / meanRealArea;
  }
}

/**
 * Override/enrich `pack.cells.good` with Orogen V2's geological mineral deposit districts.
 */
export function applyOrogenDeposits(world: OrogenWorldData): void {
  const deposits = world.raster.geology?.deposits;
  if (!deposits) return;

  Goods.sync();
  const goodIdByName = new Map<string, number>();
  for (const good of options.map.goods) {
    goodIdByName.set(good.name.toLowerCase(), good.i);
  }

  const lookup = new DepositGridLookup(deposits);
  const { cells, biomes } = pack;
  const n = cells.i.length;
  const sampler = samplerFor(world);

  if (!cells.good || cells.good.length !== n) {
    cells.good = new Uint16Array(n);
  }

  for (let cellId = 0; cellId < n; cellId++) {
    if (isWater(cellId, pack)) continue;
    if (cells.biome[cellId] === 11 && biomes[11]?.habitability === 0) continue;

    const sample = sampler.gridSample(cells.g[cellId] ?? cellId);
    const hits = lookup.sampleDeposits(sample.lonDeg, sample.latDeg, 0.35);
    if (!hits.length) continue;

    let bestGoodId = 0;
    let bestScore = 0;
    for (const hit of hits) {
      const gid = goodIdByName.get(hit.fmgGood.toLowerCase());
      if (!gid) continue;
      const priority = STRATEGIC_GOOD_PRIORITY[hit.fmgGood] ?? 1;
      const score = hit.richness * (1 + priority * 0.15);
      if (score > bestScore) {
        bestScore = score;
        bestGoodId = gid;
      }
    }

    if (bestGoodId > 0) {
      cells.good[cellId] = bestGoodId;
    }
  }
}

/** Inspect all Orogen V2 physical, geological, soil, and deposit attributes at a geographic point. */
export function inspectOrogenPoint(world: OrogenWorldData, lonDeg: number, latDeg: number): OrogenCellInspection {
  const { raster, climate } = world;
  const elevationM = Math.round(sampleEquirectBilinear(raster.heightM, raster.w, raster.h, lonDeg, latDeg));

  const koppenId = climate.raster
    ? sampleEquirectNearest(climate.raster.koppen, climate.raster.w, climate.raster.h, lonDeg, latDeg)
    : 0;
  const koppen = KOPPEN_CLASSES[koppenId] ?? KOPPEN_CLASSES[0]!;

  const rockId = raster.geology
    ? sampleEquirectNearest(raster.geology.rock, raster.geology.w, raster.geology.h, lonDeg, latDeg)
    : 0;
  const rockName = ROCK_INFO[rockId]?.name ?? "Unknown";

  let soilDescription = "";
  let farmingSuitability = 0;
  if (raster.farming) {
    const f = raster.farming;
    const kindByte = sampleEquirectNearest(f.kind, f.w, f.h, lonDeg, latDeg);
    const soilKind = SOIL_WORDS[kindByte & 0x0f] ?? "";
    const soilMod = MOD_WORDS[(kindByte >> 4) & 0x0f] ?? "";
    soilDescription = soilMod && soilKind ? `${soilMod} (${soilKind})` : soilKind || soilMod || "";

    const rain = sampleEquirectBilinear(f.rain, f.w, f.h, lonDeg, latDeg) / 255;
    const warm = sampleEquirectBilinear(f.warm, f.w, f.h, lonDeg, latDeg) / 255;
    const flood = sampleEquirectBilinear(f.flood, f.w, f.h, lonDeg, latDeg) / 255;
    const soil = sampleEquirectBilinear(f.soil, f.w, f.h, lonDeg, latDeg) / 255;
    farmingSuitability = Number((Math.max(rain, warm * flood) * 0.7 + soil * 0.3).toFixed(2));
  }

  const deposits = raster.geology?.deposits
    ? new DepositGridLookup(raster.geology.deposits).sampleDeposits(lonDeg, latDeg, 0.25)
    : [];

  return {
    lonDeg: wrapLonDeg(lonDeg),
    latDeg: clampLatDeg(latDeg),
    elevationM,
    koppenCode: koppen.code,
    koppenName: koppen.name,
    rockName,
    soilDescription,
    farmingSuitability,
    deposits
  };
}
