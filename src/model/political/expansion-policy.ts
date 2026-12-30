import type { Feature } from "@/model/physical/features-generator";
import { minmax } from "@/utils/number-utils";
import type { PoliticalModelConfig } from "./political-model";

export const SECTOR_STATE_STEP = 10;
export const CULTURE_STEP = 10;
export const SECTOR_VOID_STEP = SECTOR_STATE_STEP * 10;
export const MIN_EXPANSIONISM = 0.1;
export const CURRENT_MIN_FACTOR = 0.5;
export const FLUX_REFERENCE_PERCENTILE = 0.9;

export interface ExpansionState {
  i: number;
  type: string;
  culture: number;
  expansionism: number;
}

export interface ExpansionCulture {
  i: number;
  type: string;
  expansionism?: number;
  center?: number;
}

export interface StateStepInput {
  state: ExpansionState;
  targetCell: number;
  sourceBiome: number;
  next: { p: number; step?: number; growth?: number };
}

export interface CultureStepInput {
  culture: ExpansionCulture;
  targetCell: number;
  sourceBiome: number;
  priority: number;
}

export interface ExpansionPolicy {
  stateStep(input: StateStepInput): number;
  cultureStep(input: CultureStepInput): number;
}

function getBiomeCost(sourceBiome: number, biome: number, type: string): number {
  if (sourceBiome === biome) return 10; // tiny penalty for native biome
  if (type === "Hunting") return pack.biomes[biome].cost * 2; // non-native biome penalty for hunters
  if (type === "Nomadic" && biome > 4 && biome < 10) return pack.biomes[biome].cost * 3; // forest biome penalty for nomads
  return pack.biomes[biome].cost; // general non-native biome penalty
}

function getHeightCost(f: Feature | undefined, h: number, type: string): number {
  if (type === "Lake" && f?.type === "lake") return 10; // low lake crossing penalty for Lake cultures
  if (type === "Naval" && h < 20) return 300; // low sea crossing penalty for Navals
  if (type === "Nomadic" && h < 20) return 10000; // giant sea crossing penalty for Nomads
  if (h < 20) return 1000; // general sea crossing penalty
  if (type === "Highland" && h < 62) return 1100; // penalty for highlanders on lowlands
  if (type === "Highland") return 0; // no penalty for highlanders on highlands
  if (h >= 67) return 2200; // general mountains crossing penalty
  if (h >= 44) return 300; // general hills crossing penalty
  return 0;
}

function getRiverCost(r: number, i: number, type: string): number {
  if (type === "River") return r ? 0 : 100; // penalty for river cultures
  if (!r) return 0; // no penalty for others if there is no river
  return minmax(pack.cells.fl[i] / 10, 20, 100); // river penalty from 20 to 100 based on flux
}

function getTypeCost(t: number, type: string): number {
  if (t === 1) return type === "Naval" || type === "Lake" ? 0 : type === "Nomadic" ? 60 : 20; // penalty for coastline
  if (t === 2) return type === "Naval" || type === "Nomadic" ? 30 : 0; // low penalty for land level 2 for Navals and nomads
  if (t !== -1) return type === "Naval" || type === "Lake" ? 100 : 0; // penalty for mainland for navals
  return 0;
}

function getCultureBiomeCost(nativeBiome: number, biome: number, type: string): number {
  if (nativeBiome === biome) return 10;
  if (type === "Hunting") return pack.biomes[biome].cost * 5;
  if (type === "Nomadic" && biome > 4 && biome < 10) return pack.biomes[biome].cost * 10;
  return pack.biomes[biome].cost * 2;
}

function getCultureHeightCost(i: number, h: number, type: string): number {
  const f = pack.features[pack.cells.f[i]];
  const a = pack.cells.area[i];
  if (type === "Lake" && f.type === "lake") return 10;
  if (type === "Naval" && h < 20) return a * 2;
  if (type === "Nomadic" && h < 20) return a * 50;
  if (h < 20) return a * 6;
  if (type === "Highland" && h < 44) return 3000;
  if (type === "Highland" && h < 62) return 200;
  if (type === "Highland") return 0;
  if (h >= 67) return 200;
  if (h >= 44) return 30;
  return 0;
}

export function standardStateStep({ state, targetCell, sourceBiome, next }: StateStepInput): number {
  const { cells } = pack;
  const { type, culture } = state;
  const cultureCost = culture === cells.culture[targetCell] ? -9 : 100;
  const populationCost =
    cells.h[targetCell] < 20 ? 0 : cells.s[targetCell] ? Math.max(20 - cells.s[targetCell], 0) : 5000;
  const biomeCost = getBiomeCost(sourceBiome, cells.biome[targetCell], type);
  const heightCost = getHeightCost(pack.features[cells.f[targetCell]], cells.h[targetCell], type);
  const riverCost = getRiverCost(cells.r[targetCell], targetCell, type);
  const typeCost = getTypeCost(cells.t[targetCell], type);
  const cellCost = Math.max(cultureCost + populationCost + biomeCost + heightCost + riverCost + typeCost, 0);
  return next.p + (next.step ?? 10) + cellCost / (next.growth ?? state.expansionism ?? 1);
}

export function standardCultureStep({ culture, targetCell, sourceBiome, priority }: CultureStepInput): number {
  const { cells } = pack;
  const type = culture.type;
  const targetBiome = cells.biome[targetCell];
  const biomeCost = getCultureBiomeCost(cells.biome[culture.center as number], targetBiome, type);
  const biomeChangeCost = sourceBiome === targetBiome ? 0 : 20;
  const heightCost = getCultureHeightCost(targetCell, cells.h[targetCell], type);
  const riverCost = getRiverCost(cells.r[targetCell], targetCell, type);
  const typeCost = getTypeCost(cells.t[targetCell], type);
  const cellCost = (biomeCost + biomeChangeCost + heightCost + riverCost + typeCost) / (culture.expansionism as number);
  return priority + cellCost;
}

export function createExpansionPolicy(config: PoliticalModelConfig): ExpansionPolicy {
  if (config.politicalModel !== "sector") return { stateStep: standardStateStep, cultureStep: standardCultureStep };

  let referenceFlux: number | null = null;
  const getReferenceFlux = (): number => {
    if (referenceFlux !== null) return referenceFlux;
    const positive: number[] = [];
    for (const i of pack.cells.i) {
      if (!pack.cells.r?.[i]) continue;
      const flux = pack.cells.fl?.[i] ?? 0;
      if (flux > 0) positive.push(flux);
    }
    if (!positive.length) {
      referenceFlux = 0;
      return 0;
    }
    positive.sort((a, b) => a - b);
    referenceFlux = positive[Math.max(0, Math.ceil(positive.length * FLUX_REFERENCE_PERCENTILE) - 1)];
    return referenceFlux;
  };

  const currentFactor = (cell: number): number => {
    if (!config.sectorCurrents || !pack.cells.r?.[cell]) return 1;
    const reference = getReferenceFlux();
    if (!reference) return 1;
    const strength = Math.min(1, Math.max(0, (pack.cells.fl?.[cell] ?? 0) / reference));
    return 1 - (1 - CURRENT_MIN_FACTOR) * strength;
  };

  return {
    stateStep: ({ state, targetCell, next }) => {
      const isVoid = pack.cells.h[targetCell] < 20;
      const expansionism = Math.max(next.growth ?? state.expansionism ?? 1, MIN_EXPANSIONISM);
      const step = isVoid ? SECTOR_VOID_STEP : (next.step ?? SECTOR_STATE_STEP) * currentFactor(targetCell);
      return next.p + step / expansionism;
    },
    cultureStep: ({ culture, targetCell, priority }) => {
      const isVoid = pack.cells.h[targetCell] < 20;
      const expansionism = Math.max(culture.expansionism ?? 1, MIN_EXPANSIONISM);
      const step = isVoid ? SECTOR_VOID_STEP : CULTURE_STEP * currentFactor(targetCell);
      return priority + step / expansionism;
    }
  };
}
