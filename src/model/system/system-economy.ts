// Distribute a star system's snapshotted burg economy over its RegionMaps. Auto worlds get
// goods, roles and ports from above; wildlands keep their own local economy.
import type { OriginBurgEconomy, OriginGoodRecord } from "@/types/planetary";
import type { BodySociety } from "./system-society";
import type { RegionEconomyRole, RegionTerrain, WorldBurg, WorldRegion } from "./world-regions";

export interface SystemEconomyInput {
  bodies: Record<string, BodySociety>;
  snapshot?: OriginBurgEconomy;
  cradleBodyId: string;
  /** the sector's prosperity, the baseline the regional roles move from */
  prosperity?: number;
}

interface Candidate {
  bodyId: string;
  region: WorldRegion;
  score: number;
}

/** True for the regimes whose economy is copied down from the sector burg. */
export function usesSystemEconomy(regime: string | undefined): boolean {
  return regime === "auto" || regime === "sectorColony";
}

const ROLE_RANK: Record<RegionEconomyRole, number> = { rural: 0, local: 1, mfg: 2, port: 3 };

const ROLE_PROSPERITY: Record<RegionEconomyRole, number> = { port: 0.1, mfg: 0, local: -0.04, rural: -0.1 };

const TAG_TERRAIN: Record<string, Partial<Record<RegionTerrain, number>>> = {
  agricultural: { plain: 2.4, coast: 1.2, forest: 1.0 },
  livestock: { plain: 2.2, forest: 1.4, coast: 1.0 },
  food: { plain: 2.0, coast: 1.8, forest: 1.2 },
  aquatic: { coast: 2.6, sea: 1.5 },
  fuel: { desert: 1.8, ice: 1.8, sealed: 1.2 },
  ore: { highland: 2.6, desert: 1.6 },
  metal: { highland: 2.2, desert: 1.2 },
  mineral: { highland: 2.4, desert: 1.8, ice: 1.0 },
  construction: { plain: 1.2, forest: 1.4, highland: 1.2 },
  structural: { plain: 1.2, sealed: 1.4 },
  luxury: { coast: 1.2, plain: 1.2 },
  cultural: { coast: 1.2, plain: 1.2 },
  tool: { sealed: 1.8, plain: 0.8, highland: 0.6 },
  component: { sealed: 1.8, plain: 0.8 },
  consumer: { sealed: 1.4, plain: 1.2, coast: 1.0 },
  advanced: { sealed: 1.8, plain: 1.0 },
  "cutting-edge": { sealed: 2.2, ice: 0.8 },
  rare: { highland: 1.8, desert: 1.4, ice: 1.2 },
  biotech: { forest: 1.8, sealed: 1.2 },
  survival: { sealed: 1.6, desert: 0.8, ice: 1.2 },
  military: { highland: 1.4, sealed: 1.6 },
  bulky: { plain: 1.0, coast: 1.0 },
  common: { plain: 0.6, coast: 0.6, highland: 0.6 },
  "low-tech": { plain: 0.8, coast: 0.8 }
};

const MANUFACTURED_TERRAIN: Partial<Record<RegionTerrain, number>> = {
  sealed: 1.4,
  plain: 1.0,
  coast: 0.8,
  highland: 0.4,
  forest: 0.4,
  desert: 0.3,
  ice: 0.3
};

const RAW_TERRAIN: Partial<Record<RegionTerrain, number>> = {
  highland: 0.6,
  forest: 0.6,
  desert: 0.6,
  coast: 0.5,
  plain: 0.4,
  ice: 0.4,
  sealed: 0.1
};

const SITE_TERRAIN: Partial<Record<WorldBurg["site"], Partial<Record<RegionTerrain, number>>>> = {
  harbor: { coast: 0.8, sea: 0.4 },
  mine: { highland: 0.8, desert: 0.4 },
  farmland: { plain: 0.8, forest: 0.3 },
  river: { plain: 0.6, forest: 0.3, coast: 0.3 },
  crossroads: { plain: 0.6, sealed: 0.6 },
  "sealed-habitat": { sealed: 1.0, ice: 0.4 }
};

const BIOME_TERRAIN: Record<number, RegionTerrain> = {
  0: "sea",
  1: "desert",
  2: "desert",
  3: "plain",
  4: "plain",
  5: "forest",
  6: "forest",
  7: "forest",
  8: "forest",
  9: "forest",
  10: "ice",
  11: "ice",
  12: "coast"
};

/** Copy the snapshot over the RegionMaps: roles, ports, production and deposits. */
export function distributeSystemEconomy({ bodies, snapshot, cradleBodyId, prosperity }: SystemEconomyInput): void {
  const entries = Object.entries(bodies).filter(([, body]) => Boolean(body.regionMap?.regions.length));
  clearEconomies(entries);
  if (!entries.length) return;
  const base = clamp(prosperity ?? 0.5, 0, 1);

  const ports = snapshot?.goods.length ? selectPorts(entries, cradleBodyId) : [];
  for (const port of ports) assignRole(port, "port");

  for (const good of snapshot?.goods ?? []) {
    if (good.produced > 0) distributeProduction(good, entries, cradleBodyId);
    if (good.bought > 0 || good.sold > 0) routeTrade(good, ports, entries, cradleBodyId);
  }

  for (const [, body] of entries) {
    const regions = body.regionMap!.regions;
    for (const region of regions) {
      if (!region.economyRole) region.economyRole = "rural";
      region.prosperity = clamp(base + ROLE_PROSPERITY[region.economyRole], 0, 1);
      if (region.production && snapshot) {
        region.exportGoods = Object.keys(region.production).sort();
        region.resource = bestGood(region.production, snapshot);
      }
    }
    if (snapshot?.goods.length) writeEconomyBlock(body);
  }
}

function clearEconomies(entries: [string, BodySociety][]): void {
  for (const [, body] of entries) {
    const map = body.regionMap!;
    for (const region of map.regions) {
      delete region.economyRole;
      delete region.resource;
      delete region.exportGoods;
      delete region.importGoods;
      delete region.marketId;
      delete region.production;
      delete region.deposits;
      delete region.imports;
      delete region.exports;
      delete region.demand;
      delete region.stock;
    }
    for (const burg of map.burgs) {
      delete burg.production;
      delete burg.demand;
      delete burg.marketId;
    }
    delete map.economy;
  }
}

/** One or two trade hubs, preferring a cradle-world harbor and then another world. */
function selectPorts(entries: [string, BodySociety][], cradleBodyId: string): WorldRegion[] {
  const candidates: Candidate[] = [];
  for (const [bodyId, body] of entries) {
    for (const region of body.regionMap!.regions) {
      if (region.terrain === "sea") continue;
      const burg = body.regionMap!.burgs.find(entry => entry.id === region.burgId);
      const harbor = burg?.site === "harbor" || region.terrain === "coast";
      const score =
        (region.suitability + 10) *
        (harbor ? 2.5 : 1) *
        (1 + Math.log1p(region.population) / 10) *
        (bodyId === cradleBodyId ? 1.3 : 1);
      candidates.push({ bodyId, region, score });
    }
  }
  if (!candidates.length) return [];
  candidates.sort(byScore);
  const first = candidates[0]!;
  const second =
    candidates.find(candidate => candidate.bodyId !== first.bodyId && candidate.score >= first.score * 0.45) ??
    candidates.find(candidate => candidate.region !== first.region && candidate.score >= first.score * 0.45);
  return second ? [first.region, second.region] : [first.region];
}

function distributeProduction(good: OriginGoodRecord, entries: [string, BodySociety][], cradleBodyId: string): void {
  const chosen = chooseRegions(good, entries, cradleBodyId);
  if (!chosen.length) return;
  const weights = chosen.map(candidate => candidate.score);
  const units = splitAmount(good.produced, weights);
  const role: RegionEconomyRole = good.kind === "manufactured" ? "mfg" : "local";
  chosen.forEach(({ region }, index) => {
    const amount = units[index] ?? 0;
    if (amount <= 0) return;
    region.production = { ...(region.production ?? {}), [good.key]: (region.production?.[good.key] ?? 0) + amount };
    assignRole(region, role);
  });

  if (good.deposits && good.deposits > 0) {
    const deposits = splitAmount(good.deposits, weights);
    chosen.forEach(({ region }, index) => {
      const amount = deposits[index] ?? 0;
      if (amount <= 0) return;
      region.deposits = { ...(region.deposits ?? {}), [good.key]: amount };
    });
  }
}

/** BUY and SELL flows land at the ports, split by their trade weight. */
function routeTrade(
  good: OriginGoodRecord,
  ports: WorldRegion[],
  entries: [string, BodySociety][],
  cradleBodyId: string
): void {
  const hubs = ports.length ? ports : chooseRegions(good, entries, cradleBodyId).map(candidate => candidate.region);
  if (!hubs.length) return;
  const weights = hubs.map(region => tradeWeight(region, entries));
  if (good.bought > 0) {
    splitAmount(good.bought, weights).forEach((amount, index) => {
      const region = hubs[index]!;
      if (amount <= 0) return;
      region.imports = { ...(region.imports ?? {}), [good.key]: (region.imports?.[good.key] ?? 0) + amount };
    });
  }
  if (good.sold > 0) {
    splitAmount(good.sold, weights).forEach((amount, index) => {
      const region = hubs[index]!;
      if (amount <= 0) return;
      region.exports = { ...(region.exports ?? {}), [good.key]: (region.exports?.[good.key] ?? 0) + amount };
    });
  }
}

/** The best one or two regions for a good, at most one per chosen world where possible. */
function chooseRegions(good: OriginGoodRecord, entries: [string, BodySociety][], cradleBodyId: string): Candidate[] {
  const candidates: Candidate[] = [];
  for (const [bodyId, body] of entries) {
    const map = body.regionMap!;
    for (const region of map.regions) {
      if (region.terrain === "sea") continue;
      const burg = map.burgs.find(entry => entry.id === region.burgId);
      const score = affinity(good, region, burg) * (bodyId === cradleBodyId ? 1.1 : 1);
      if (score > 0) candidates.push({ bodyId, region, score });
    }
  }
  if (!candidates.length) return [];
  candidates.sort(byScore);
  const first = candidates[0]!;
  const spread = (candidate: Candidate) => (candidate.bodyId === first.bodyId ? 0.85 : 1);
  const second = candidates.find(
    candidate => candidate.region !== first.region && candidate.score * spread(candidate) >= first.score * 0.35
  );
  if (!second) return [first];
  return [first, { ...second, score: second.score * spread(second) }];
}

function affinity(good: OriginGoodRecord, region: WorldRegion, burg: WorldBurg | undefined): number {
  let score = 0.15;
  for (const tag of good.tags) score += TAG_TERRAIN[tag]?.[region.terrain] ?? 0;
  score +=
    good.kind === "manufactured" ? (MANUFACTURED_TERRAIN[region.terrain] ?? 0) : (RAW_TERRAIN[region.terrain] ?? 0);
  if (burg) score += SITE_TERRAIN[burg.site]?.[region.terrain] ?? 0;
  score *= depositBonus(good, region.terrain);
  score *= 0.5 + region.suitability / 100;
  score *= 1 + Math.log1p(region.population) / 12;
  return Math.max(0, score);
}

/** Deposits found on a biome pull their good toward the matching regional terrain. */
function depositBonus(good: OriginGoodRecord, terrain: RegionTerrain): number {
  const biomes = good.depositBiomes;
  if (!biomes) return 1;
  const total = Object.values(biomes).reduce((sum, count) => sum + count, 0);
  if (total <= 0) return 1;
  let share = 0;
  for (const [biome, count] of Object.entries(biomes)) {
    if (BIOME_TERRAIN[Number(biome)] === terrain) share += count / total;
  }
  return 1 + 1.5 * share;
}

function tradeWeight(region: WorldRegion, entries: [string, BodySociety][]): number {
  const burg = entries.flatMap(([, body]) => body.regionMap?.burgs ?? []).find(entry => entry.id === region.burgId);
  const harbor = burg?.site === "harbor" || region.terrain === "coast";
  return (region.suitability + 10) * (harbor ? 1.5 : 1) * (1 + Math.log1p(region.population) / 10);
}

function assignRole(region: WorldRegion, role: RegionEconomyRole): void {
  if (ROLE_RANK[role] > ROLE_RANK[region.economyRole ?? "rural"]) region.economyRole = role;
}

function bestGood(production: Record<string, number>, snapshot: OriginBurgEconomy): string | undefined {
  const values = new Map(snapshot.goods.map(good => [good.key, good.value]));
  return Object.keys(production).sort(
    (a, b) => (values.get(b) ?? 0) * (production[b] ?? 0) - (values.get(a) ?? 0) * (production[a] ?? 0)
  )[0];
}

function writeEconomyBlock(body: BodySociety): void {
  const map = body.regionMap!;
  const goods = new Set<string>();
  for (const region of map.regions) {
    for (const key of Object.keys(region.production ?? {})) goods.add(key);
    for (const key of Object.keys(region.imports ?? {})) goods.add(key);
    for (const key of Object.keys(region.exports ?? {})) goods.add(key);
  }
  if (!goods.size) return;
  map.economy = {
    regime: "sectorColony",
    source: "system",
    goods: [...goods].sort(),
    markets: map.regions.filter(region => region.economyRole === "port").map(region => region.id),
    trade: [],
    measured: false
  };
}

/** Split an amount by weight, with largest-remainder rounding that preserves the total. */
export function splitAmount(total: number, weights: readonly number[]): number[] {
  if (!weights.length) return [];
  if (weights.length === 1) return [total];
  const sum = weights.reduce((value, weight) => value + Math.max(0, weight), 0);
  const safe = sum > 0 ? weights.map(weight => Math.max(0, weight)) : weights.map(() => 1);
  const safeSum = safe.reduce((value, weight) => value + weight, 0);
  const raw = safe.map(weight => (weight / safeSum) * total);
  if (Number.isInteger(total)) {
    const counts = raw.map(Math.floor);
    let remainder = total - counts.reduce((value, count) => value + count, 0);
    const order = raw
      .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
      .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
    for (const entry of order) {
      if (remainder <= 0) break;
      counts[entry.index] = (counts[entry.index] ?? 0) + 1;
      remainder--;
    }
    return counts;
  }
  const rounded = raw.map(value => Math.round(value * 100) / 100);
  const residual = Math.round((total - rounded.reduce((value, amount) => value + amount, 0)) * 100) / 100;
  if (residual !== 0) {
    const index = raw.indexOf(Math.max(...raw));
    rounded[index] = Math.round(((rounded[index] ?? 0) + residual) * 100) / 100;
  }
  return rounded;
}

function byScore(a: Candidate, b: Candidate): number {
  return b.score - a.score || a.region.id.localeCompare(b.region.id);
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
