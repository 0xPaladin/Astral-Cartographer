// Population has two directions. A fully Auto system (Auto regime and Auto core worlds) is top-down:
// the sector burg's people are shared across worlds, belts and structures, then each world's share is
// split again across its regions. Any explicit regime or One/Several core choice is bottom-up:
// region, belt and structure head counts are authored and every parent total and share is derived.
// Shares 0..1 are the authored values only in Auto.
import { splitAmount } from "@/model/system/system-economy";
import type { BodySociety, SystemSociety } from "@/model/system/system-society";

export type PopulationKind = "body" | "belt" | "structure";

/** Top-down only for the fully automatic case: Auto regime and Auto core worlds. */
export function isTopDownPopulation(coreWorlds: string | undefined, requestedRegime: string | undefined): boolean {
  return (coreWorlds ?? "auto") === "auto" && (requestedRegime ?? "auto") === "auto";
}

export interface PopulationEntry {
  kind: PopulationKind;
  id: string;
  share: number;
  population: number;
}

/** Normalize non-negative weights to shares summing to 1; an empty budget yields zeros. */
export function normalizedShares(weights: readonly number[]): number[] {
  const safe = weights.map(value => Math.max(0, value));
  const total = safe.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return safe.map(() => 0);
  return safe.map(value => value / total);
}

/** Keep one edited share and scale the others to fill the remaining budget. */
export function rebalanceShares(shares: readonly number[], index: number, value: number): number[] {
  if (!shares.length) return [];
  const next = shares.map(share => Math.max(0, share));
  const target = Math.max(0, Math.min(1, value));
  next[index] = target;
  const others = next.map((_, i) => i).filter(i => i !== index);
  if (!others.length) {
    next[index] = 1;
    return next;
  }
  const remaining = 1 - target;
  const otherSum = others.reduce((sum, i) => sum + next[i]!, 0);
  for (const i of others) next[i] = otherSum > 0 ? (next[i]! / otherSum) * remaining : remaining / others.length;
  const total = next.reduce((sum, share) => sum + share, 0);
  if (total > 0) next[index] = next[index]! + (1 - total);
  return next;
}

/** Integer head counts by share, with largest-remainder rounding that preserves the total. */
export function allocateShares(total: number, shares: readonly number[]): number[] {
  return splitAmount(Math.max(0, Math.round(total)), shares);
}

/** Shares of the system budget for worlds, belts and structures. */
export function populationEntries(society: SystemSociety): PopulationEntry[] {
  return [
    ...Object.values(society.bodies)
      .filter(body => body.regionMap)
      .map(body => ({
        kind: "body" as const,
        id: body.bodyId,
        share: body.populationShare,
        population: body.population ?? 0
      })),
    ...Object.values(society.belts ?? {}).map(belt => ({
      kind: "belt" as const,
      id: belt.beltId,
      share: belt.populationShare,
      population: belt.population ?? 0
    })),
    ...Object.values(society.structures ?? {}).map(structure => ({
      kind: "structure" as const,
      id: structure.structureId,
      share: structure.populationShare,
      population: structure.population ?? 0
    }))
  ].map(entry => ({ ...entry, share: typeof entry.share === "number" ? entry.share : Number.NaN }));
}

/** Fill shares that predate the share fields from the current head counts. */
export function readPopulationShares(entries: readonly PopulationEntry[]): number[] {
  if (entries.some(entry => !Number.isFinite(entry.share))) {
    return normalizedShares(entries.map(entry => entry.population));
  }
  return entries.map(entry => Math.max(0, entry.share));
}

/** Region shares for one world, filled from current region head counts when absent. */
export function regionShares(regions: ReadonlyArray<{ population: number; populationShare?: number }>): number[] {
  if (regions.some(region => typeof region.populationShare !== "number")) {
    const derived = normalizedShares(regions.map(region => region.population));
    if (derived.some(share => share > 0)) return derived;
    return regions.map(() => 1 / regions.length);
  }
  return regions.map(region => Math.max(0, region.populationShare!));
}

/** Re-split a world's people across its regions using the region shares. */
export function splitBodyRegions(body: BodySociety): BodySociety {
  const map = body.regionMap;
  if (!map?.regions.length) return body;
  const shares = regionShares(map.regions);
  const allocations = allocateShares(body.population ?? 0, shares);
  return {
    ...body,
    regionMap: {
      ...map,
      regions: map.regions.map((region, index) => ({
        ...region,
        populationShare: shares[index] ?? 0,
        population: allocations[index] ?? 0
      }))
    }
  };
}
