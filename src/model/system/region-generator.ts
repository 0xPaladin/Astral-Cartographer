// Region-level society: burgs, cultures, states, routes and population on the RegionMap.
// Pure and deterministic: the foundation already supplies the seeded regions and variation.
import { Names } from "@/model/society/names/names-generator";
import type { SystemCultureRegime, SystemPolityKind } from "@/model/system/system-society";
import {
  buildRegionFoundation,
  burgCount,
  type RegionEconomy,
  type RegionFoundationInput,
  type RegionGoodId,
  type WorldBurg,
  type WorldRegion,
  type WorldRegionMap
} from "@/model/system/world-regions";
import { seeded } from "@/utils/probability-utils";
import { createRng } from "@/utils/rng";
import { normalizeRegionRegime, regionGoodsForRegime } from "./region-goods";
import { usesSystemEconomy } from "./system-economy";
import { computeRegionCorruption, computeRegionProsperity, wildlandDefaultDevelopment } from "./wildland-economy";

export interface RegionCultureSeed {
  id: string;
  /** the culture's name base, used to name its regions and burgs */
  base?: string;
  /** how hard the culture pushes into neighbouring regions; 1 by default */
  expansionism?: number;
}

export interface RegionStateSeed {
  id: string;
  cultureId: string;
  /** the share of the world's regions the state claims; the rest is frontier */
  share?: number;
  kind?: SystemPolityKind;
  development?: number;
  offworldOrigin?: boolean;
}

export interface RegionGeneratorInput extends RegionFoundationInput {
  population: number;
  /** requested burgs; defaults to the detail-aware count */
  burgs?: number;
  capitalRegionId?: string;
  /** the system's requested regime; decides the goods catalog */
  regime?: SystemCultureRegime;
  development?: number;
  cultures: readonly RegionCultureSeed[];
  states: readonly RegionStateSeed[];
}

/** Build the whole RegionMap: foundation, burgs, cultures, states, population and routes. */
export function generateRegionMap(input: RegionGeneratorInput): WorldRegionMap {
  const map = buildRegionFoundation(input);
  if (!map.regions.length) return map;

  const validStates = input.states.filter(state => input.cultures.some(culture => culture.id === state.cultureId));
  map.cultures = [...new Set(input.cultures.map(culture => culture.id))];
  map.states = [...new Set(validStates.map(state => state.id))];

  const targetBurgs = Math.min(map.regions.length, Math.max(0, Math.round(input.burgs ?? burgCount(input))));
  placeBurgs(map, targetBurgs, input.capitalRegionId);
  growCultures(map, input.cultures);
  growStates(map, validStates);
  namePlaces(map, input.cultures);
  distributePopulation(map, input.population);
  upgradeBurgKinds(map);
  connectBurgs(map);
  if (!usesSystemEconomy(input.regime)) buildWildlandRegionEconomy(map, input);
  return map;
}

/** Place the capital first, then the best remaining sites with congestion pressure pushing outward. */
function placeBurgs(map: WorldRegionMap, count: number, capitalRegionId?: string): void {
  if (count <= 0) return;
  const preferred = capitalRegionId ? map.regions.find(region => region.id === capitalRegionId) : undefined;
  const land = map.regions.filter(region => region.terrain !== "sea");
  addBurg(map, preferred ?? bestRegion(land.length ? land : map.regions), true);
  for (let index = 1; index < count; index++) {
    const remaining = map.regions.filter(region => !region.burgId);
    if (!remaining.length) break;
    const landRemaining = remaining.filter(region => region.terrain !== "sea");
    addBurg(map, bestBurgRegion(map, landRemaining.length ? landRemaining : remaining), false);
  }
}

function addBurg(map: WorldRegionMap, region: WorldRegion, capital: boolean): WorldBurg {
  const site = siteFor(region, capital);
  const kind: WorldBurg["kind"] = capital
    ? "capital"
    : site === "harbor"
      ? "port"
      : site === "sealed-habitat"
        ? "station"
        : region.suitability < 25
          ? "outpost"
          : "town";
  const burg: WorldBurg = {
    id: `burg-${map.burgs.length}`,
    regionId: region.id,
    name: `Burg ${map.burgs.length + 1}`,
    population: 0,
    kind,
    site
  };
  map.burgs.push(burg);
  region.burgId = burg.id;
  return burg;
}

function bestRegion(regions: readonly WorldRegion[]): WorldRegion {
  return regions.reduce((best, region) => (region.suitability > best.suitability ? region : best));
}

function bestBurgRegion(map: WorldRegionMap, regions: readonly WorldRegion[]): WorldRegion {
  return regions.reduce((best, region) => (burgScore(map, region) > burgScore(map, best) ? region : best));
}

function burgScore(map: WorldRegionMap, region: WorldRegion): number {
  let score = region.suitability + terrainBurgBonus(region.terrain);
  for (const burg of map.burgs) {
    const other = regionForBurg(map, burg);
    if (!other) continue;
    const distance = regionDistance(region, other);
    score -= Math.max(0, 1 - distance / 0.5) * 30;
  }
  return score;
}

function terrainBurgBonus(terrain: WorldRegion["terrain"]): number {
  switch (terrain) {
    case "coast":
      return 8;
    case "plain":
      return 5;
    case "forest":
      return 3;
    case "sealed":
      return 6;
    case "highland":
      return 1;
    case "desert":
      return -3;
    case "ice":
      return -5;
    case "sea":
      return -40;
    default:
      return 0;
  }
}

function siteFor(region: WorldRegion, capital: boolean): WorldBurg["site"] {
  if (region.terrain === "sealed") return "sealed-habitat";
  if (region.terrain === "coast" || region.terrain === "sea") return "harbor";
  if (region.terrain === "highland") return "mine";
  if (region.terrain === "plain" || region.terrain === "forest") return capital ? "crossroads" : "farmland";
  if (region.terrain === "ice") return "sealed-habitat";
  return "crossroads";
}

/** Seed one region per culture, then grow across the Delaunay graph by suitability and expansionism. */
function growCultures(map: WorldRegionMap, cultures: readonly RegionCultureSeed[]): void {
  if (!cultures.length) return;
  const seeds = new Map<string, string>(); // culture id -> region id
  const available = [...map.regions].sort(
    (a, b) =>
      Number(b.terrain !== "sea") - Number(a.terrain !== "sea") ||
      b.suitability - a.suitability ||
      a.id.localeCompare(b.id)
  );
  for (const culture of cultures) {
    const region = available.find(candidate => !candidate.cultureId);
    if (!region) break;
    region.cultureId = culture.id;
    seeds.set(culture.id, region.id);
  }
  const expansion = new Map(cultures.map(culture => [culture.id, clamp(culture.expansionism ?? 1, 0.2, 2)]));

  const frontier: { regionId: string; cultureId: string; score: number }[] = [];
  for (const [cultureId, regionId] of seeds) {
    const region = map.regions.find(entry => entry.id === regionId)!;
    for (const neighbour of neighboursOf(map, region)) {
      if (!neighbour.cultureId)
        frontier.push({ regionId: neighbour.id, cultureId, score: cultureScore(neighbour, cultureId) });
    }
  }

  while (frontier.length) {
    frontier.sort((a, b) => b.score - a.score || a.regionId.localeCompare(b.regionId));
    const next = frontier.shift()!;
    const region = map.regions.find(entry => entry.id === next.regionId)!;
    if (region.cultureId) continue;
    region.cultureId = next.cultureId;
    for (const neighbour of neighboursOf(map, region)) {
      if (!neighbour.cultureId) {
        frontier.push({
          regionId: neighbour.id,
          cultureId: next.cultureId,
          score: cultureScore(neighbour, next.cultureId)
        });
      }
    }
  }

  // A disconnected or unseeded culture: give the rest to the nearest culture seed.
  for (const region of map.regions) {
    if (region.cultureId) continue;
    const cultureId = [...seeds.keys()][0];
    if (cultureId) region.cultureId = cultureId;
  }

  function cultureScore(region: WorldRegion, cultureId: string): number {
    const seaPenalty = region.terrain === "sea" ? -15 : 0;
    return region.suitability + (expansion.get(cultureId) ?? 1) * 10 + (region.burgId ? 4 : 0) + seaPenalty;
  }
}

/** Seed states at burgs, then grow them across land regions, crossing sea straits without claiming open ocean. */
function growStates(map: WorldRegionMap, states: readonly RegionStateSeed[]): void {
  if (!states.length || !map.burgs.length) return;
  const habitable = map.regions.filter(region => region.terrain !== "sea");
  const allSea = habitable.length === 0;
  const seeds = new Map<string, string>(); // state id -> region id
  const burgs = [...map.burgs].sort((a, b) => {
    const aRegion = regionForBurg(map, a);
    const bRegion = regionForBurg(map, b);
    return (
      Number(bRegion?.terrain !== "sea") - Number(aRegion?.terrain !== "sea") ||
      Number(b.kind === "capital") - Number(a.kind === "capital") ||
      (bRegion?.suitability ?? 0) - (aRegion?.suitability ?? 0)
    );
  });
  for (const state of states) {
    const burg = burgs.find(candidate => {
      const region = regionForBurg(map, candidate);
      return region && !region.stateId && (allSea || region.terrain !== "sea");
    });
    if (!burg) break;
    const region = regionForBurg(map, burg)!;
    region.stateId = state.id;
    seeds.set(state.id, region.id);
  }
  if (!seeds.size) return;

  const targets = stateTargets(allSea ? map.regions.length : habitable.length, states, seeds);
  const counts = new Map([...seeds.keys()].map(id => [id, 1]));
  const traversed = new Map([...seeds.keys()].map(id => [id, new Set<string>([seeds.get(id)!])]));
  const frontier: { regionId: string; stateId: string; score: number }[] = [];
  for (const [stateId, regionId] of seeds) {
    const region = map.regions.find(entry => entry.id === regionId)!;
    for (const neighbour of neighboursOf(map, region)) {
      if (!neighbour.stateId) {
        traversed.get(stateId)!.add(neighbour.id);
        frontier.push({ regionId: neighbour.id, stateId, score: stateScore(neighbour, stateId) });
      }
    }
  }

  while (frontier.length) {
    frontier.sort((a, b) => b.score - a.score || a.regionId.localeCompare(b.regionId));
    const next = frontier.shift()!;
    const region = map.regions.find(entry => entry.id === next.regionId)!;
    if (region.stateId) continue;
    if ((counts.get(next.stateId) ?? 0) >= (targets.get(next.stateId) ?? 0)) continue;
    const isSea = !allSea && region.terrain === "sea";
    if (!isSea) {
      region.stateId = next.stateId;
      counts.set(next.stateId, (counts.get(next.stateId) ?? 0) + 1);
    }
    const seen = traversed.get(next.stateId)!;
    for (const neighbour of neighboursOf(map, region)) {
      if (neighbour.stateId || seen.has(neighbour.id)) continue;
      seen.add(neighbour.id);
      frontier.push({
        regionId: neighbour.id,
        stateId: next.stateId,
        score: stateScore(neighbour, next.stateId) + (isSea ? -18 : 0)
      });
    }
  }

  function stateScore(region: WorldRegion, stateId: string): number {
    const state = states.find(entry => entry.id === stateId);
    const cultureMatch = state && region.cultureId === state.cultureId ? 15 : 0;
    const seaPenalty = !allSea && region.terrain === "sea" ? -18 : 0;
    return region.suitability + cultureMatch + (region.burgId ? 6 : 0) + seaPenalty;
  }
}

/** Name regions and burgs off the name base of the culture that owns them. */
function namePlaces(map: WorldRegionMap, cultures: readonly RegionCultureSeed[]): void {
  const bases = new Map(cultures.filter(culture => culture.base).map(culture => [culture.id, culture.base!]));
  if (!bases.size) return;
  const name = (base: string, key: string): string => {
    try {
      return seeded(`${map.seed}/${key}`, () => Names.getBase(base));
    } catch {
      return "";
    }
  };
  for (const region of map.regions) {
    const base = region.cultureId ? bases.get(region.cultureId) : undefined;
    if (!base) continue;
    const generated = name(base, `${region.id}/region`);
    if (generated && generated !== "ERROR") region.name = generated;
  }
  for (const burg of map.burgs) {
    const region = map.regions.find(entry => entry.id === burg.regionId);
    const base = region?.cultureId ? bases.get(region.cultureId) : undefined;
    if (!base) continue;
    const generated = name(base, `${burg.id}/burg`);
    if (generated && generated !== "ERROR") burg.name = generated;
  }
}

function stateTargets(
  regions: number,
  states: readonly RegionStateSeed[],
  seeds: ReadonlyMap<string, string>
): Map<string, number> {
  const seeded = [...seeds.keys()];
  const targets = new Map<string, number>();
  const shares = new Map(states.map(state => [state.id, Math.max(0, state.share ?? 0)]));
  const anyShare = seeded.some(id => (shares.get(id) ?? 0) > 0);
  if (!anyShare) {
    const base = Math.floor(regions / seeded.length);
    let remainder = regions - base * seeded.length;
    for (const id of seeded) {
      targets.set(id, base + (remainder-- > 0 ? 1 : 0));
    }
    return targets;
  }
  let total = 0;
  for (const id of seeded) {
    const target = Math.max(1, Math.round((shares.get(id) ?? 0) * regions));
    targets.set(id, target);
    total += target;
  }
  if (total > regions) {
    const scale = regions / total;
    let assigned = 0;
    for (const id of seeded) {
      const target = Math.max(1, Math.floor((targets.get(id) ?? 1) * scale));
      targets.set(id, target);
      assigned += target;
    }
    for (const id of seeded) {
      if (assigned >= regions) break;
      targets.set(id, (targets.get(id) ?? 0) + 1);
      assigned++;
    }
  }
  return targets;
}

/** Split the body's people by region suitability and burg presence; the sum is exact. */
function distributePopulation(map: WorldRegionMap, people: number): void {
  const budget = Math.max(0, Math.round(people));
  const weights = map.regions.map(region => {
    if (region.terrain === "sea") return 0;
    const base = Math.max(0, region.suitability) + (region.burgId ? 25 : 0) + (region.cultureId ? 3 : 0);
    return region.terrain === "sealed" ? base + 5 : base;
  });
  const counts = allocate(budget, weights);
  for (const [index, region] of map.regions.entries()) region.population = counts[index]!;

  for (const burg of map.burgs) {
    const region = regionForBurg(map, burg);
    if (!region) continue;
    const share = burg.kind === "capital" ? 0.55 : burg.kind === "port" ? 0.4 : burg.kind === "station" ? 0.45 : 0.3;
    burg.population = Math.round(region.population * share);
  }
}

/** Build qualitative wildland niches, gateway ports, intra-world links, prosperity, and corruption. */
function buildWildlandRegionEconomy(map: WorldRegionMap, input: RegionGeneratorInput): void {
  const regime = normalizeRegionRegime(input.regime ?? "nearFuture");
  const goods = regionGoodsForRegime(regime);
  if (!goods.length) return;
  const byId = new Map(goods.map(good => [good.id, good]));
  const regionById = new Map(map.regions.map(region => [region.id, region]));
  const burgById = new Map(map.burgs.map(burg => [burg.id, burg]));
  const stateById = new Map(input.states.map(state => [state.id, state]));
  const rng = createRng(`${map.seed}/${map.bodyId}/economy`);
  const has = (id: RegionGoodId): boolean => byId.has(id);
  const pick = (preferences: readonly RegionGoodId[]): RegionGoodId => preferences.find(has) ?? goods[0]!.id;
  const available = (candidates: readonly RegionGoodId[]): RegionGoodId[] => candidates.filter(has);
  const defaultDev = input.development ?? wildlandDefaultDevelopment(regime);

  const economy: RegionEconomy = {
    regime,
    source: "wildland",
    goods: goods.map(good => good.id),
    markets: [],
    trade: [],
    measured: false
  };
  map.economy = economy;

  const hasLand = map.regions.some(region => region.terrain !== "sea");
  for (const region of map.regions) {
    if (region.terrain === "sea" && hasLand) {
      region.produces = [];
      region.needs = [];
      continue;
    }
    if (input.role === "ruins" || region.population <= 0) {
      if (regime === "shattered" && has("scrap") && region.terrain !== "sea") {
        region.resource = "scrap";
        region.produces = ["scrap"];
      } else {
        region.produces = [];
      }
      continue;
    }
    const primary = pick(TERRAIN_RESOURCE[region.terrain] ?? []);
    const secondaryPool = goods.filter(good => good.id !== primary);
    const secondary =
      secondaryPool.length > 0 && region.suitability >= 30 && rng.chance(0.3 + region.suitability / 200)
        ? rng.choice(secondaryPool).id
        : undefined;
    region.resource = primary;
    region.produces = secondary ? [primary, secondary] : [primary];
  }

  for (const burg of map.burgs) {
    const region = regionById.get(burg.regionId);
    if (!region || region.population <= 0) continue;
    const siteGood = pick(SITE_RESOURCE[burg.site] ?? []);
    const list = region.produces ?? [];
    if (!list.includes(siteGood)) list.push(siteGood);
    region.produces = list;
  }

  const foodPool = available(["grainEngineered", "grain", "fish", "cattle"]);
  const utilityPool = available(["housewaresBasic", "toolsBasic", "cloth", "salt", "wood", "clothing"]);
  const survivalPool = available(["fuelCells", "colonialSupplies", "medicineAdvanced"]);
  const industryPool = available(["machineryIndustrial", "partsBasic", "tools", "metalCommon", "iron", "stone"]);
  const highPool = available([
    "electronics",
    "smallArmsEnergy",
    "smallArmsProjectile",
    "arms",
    "wine",
    "luxuryAdvanced",
    "scrap"
  ]);

  for (const region of map.regions) {
    if (region.population <= 0 || (region.terrain === "sea" && hasLand)) {
      region.needs = [];
      continue;
    }
    const needs = new Set<RegionGoodId>();
    if (foodPool.length) needs.add(rng.choice(foodPool));
    if (utilityPool.length) needs.add(rng.choice(utilityPool));
    if (input.hi >= 3 || region.terrain === "sealed") {
      for (const goodId of survivalPool.slice(0, 2)) needs.add(goodId);
    }
    const burg = region.burgId ? burgById.get(region.burgId) : undefined;
    const dev = (region.stateId ? stateById.get(region.stateId)?.development : undefined) ?? defaultDev;
    if ((burg || input.role === "cradle" || input.role === "colony_multi" || dev >= 45) && industryPool.length) {
      needs.add(rng.choice(industryPool));
    }
    if (burg && (input.role === "cradle" || burg.kind === "capital" || dev >= 55) && highPool.length) {
      needs.add(rng.choice(highPool));
    }
    region.needs = [...needs];
  }

  // Every burg-bearing region is a market; when a world has no burgs, settled land regions act as markets.
  const marketRegions = map.regions.filter(region => region.burgId);
  if (!marketRegions.length) {
    const land = map.regions.filter(region => region.terrain !== "sea");
    marketRegions.push(...(land.length ? land : map.regions));
  }
  economy.markets = marketRegions.map(region => region.id);
  for (const region of map.regions) {
    const market = marketRegions.includes(region)
      ? region
      : marketRegions.reduce((best, candidate) =>
          distance(region, candidate) < distance(region, best) ? candidate : best
        );
    region.marketId = market.id;
  }
  for (const burg of map.burgs) burg.marketId = regionById.get(burg.regionId)?.marketId;

  const portCount = (input.role === "cradle" || input.role === "colony_multi") && marketRegions.length >= 4 ? 2 : 1;
  const portCandidates = marketRegions
    .filter(region => region.terrain !== "sea" || !hasLand)
    .map(region => {
      const burg = region.burgId ? burgById.get(region.burgId) : undefined;
      const hubFactor =
        burg?.site === "sealed-habitat"
          ? 3
          : burg?.site === "harbor" || region.terrain === "coast"
            ? 2.5
            : burg?.kind === "capital"
              ? 1.8
              : 1;
      const score = (region.suitability + 10) * hubFactor * (1 + Math.log1p(region.population) / 10);
      return { region, score };
    })
    .sort((a, b) => b.score - a.score || a.region.id.localeCompare(b.region.id));
  const portIds = new Set(portCandidates.slice(0, portCount).map(entry => entry.region.id));

  for (const region of map.regions) {
    if (region.terrain === "sea" && hasLand) continue;
    if (portIds.has(region.id)) {
      region.economyRole = "port";
    } else if ((region.produces ?? []).some(id => byId.get(id)?.kind === "manufactured")) {
      region.economyRole = "mfg";
    } else if ((region.produces ?? []).length > 0) {
      region.economyRole = "local";
    } else {
      region.economyRole = "rural";
    }
  }

  // Ensure settled worlds give their primary port a regime big-ticket niche and import need.
  const primaryPort = portCandidates[0]?.region;
  if (primaryPort && primaryPort.population > 0 && input.role !== "ruins") {
    const offworldGoods = goods.filter(good => good.offworld);
    const hasOffworldProduce = map.regions.some(region => (region.produces ?? []).some(id => byId.get(id)?.offworld));
    if (!hasOffworldProduce && offworldGoods.length) {
      const specialtyOrder: RegionGoodId[] =
        input.role === "cradle" || input.role === "colony_multi"
          ? ["electronics", "tools", "wine", "scrap", "medicineAdvanced"]
          : ["medicineAdvanced", "scrap", "cloth", "wine", "tools", "electronics"];
      const specialty = specialtyOrder.find(id => byId.get(id)?.offworld) ?? offworldGoods[0]!.id;
      primaryPort.produces = [...(primaryPort.produces ?? []), specialty];
    }
    const hasOffworldNeed = map.regions.some(region => (region.needs ?? []).some(id => byId.get(id)?.offworld));
    if (!hasOffworldNeed && offworldGoods.length) {
      const producedHere = new Set(primaryPort.produces ?? []);
      const desired = offworldGoods.find(good => !producedHere.has(good.id)) ?? offworldGoods[0]!;
      primaryPort.needs = [...(primaryPort.needs ?? []), desired.id];
    }
  }

  const clusterProduces = new Map(marketRegions.map(market => [market.id, new Set<RegionGoodId>()]));
  const clusterNeeds = new Map(marketRegions.map(market => [market.id, new Set<RegionGoodId>()]));
  for (const region of map.regions) {
    const prodSet = clusterProduces.get(region.marketId ?? "");
    const needSet = clusterNeeds.get(region.marketId ?? "");
    for (const id of region.produces ?? []) prodSet?.add(id);
    for (const id of region.needs ?? []) needSet?.add(id);
  }

  const adjacency = marketGraph(map, marketRegions, burgById, regionById);
  const marketPaths = new Map(marketRegions.map(market => [market.id, shortestPaths(adjacency, market.id)]));
  const marketIncoming = new Map(marketRegions.map(market => [market.id, new Set<RegionGoodId>()]));
  const marketExported = new Map(marketRegions.map(market => [market.id, new Set<RegionGoodId>()]));

  const orderedMarkets = [...marketRegions].sort((a, b) => a.id.localeCompare(b.id));
  for (const target of orderedMarkets) {
    const localSet = clusterProduces.get(target.id)!;
    const paths = marketPaths.get(target.id)!;
    for (const goodId of [...clusterNeeds.get(target.id)!].sort()) {
      if (localSet.has(goodId)) continue;
      let bestSource: string | undefined;
      let bestCost = Infinity;
      for (const source of orderedMarkets) {
        if (source.id === target.id) continue;
        if (!clusterProduces.get(source.id)!.has(goodId)) continue;
        const path = paths.get(source.id);
        if (!path || path.cost >= bestCost) continue;
        bestSource = source.id;
        bestCost = path.cost;
      }
      if (!bestSource || !Number.isFinite(bestCost)) continue;
      economy.trade.push({
        fromRegionId: bestSource,
        toRegionId: target.id,
        goodId,
        units: 0,
        cost: bestCost
      });
      marketIncoming.get(target.id)!.add(goodId);
      marketExported.get(bestSource)!.add(goodId);
    }
  }

  const capitalByState = stateCapitalRegions(map);
  for (const region of map.regions) {
    const produces = region.produces ?? [];
    const needs = region.needs ?? [];
    const exported = marketExported.get(region.marketId ?? "");
    region.exportGoods = produces.filter(
      id => id === region.resource || Boolean(byId.get(id)?.offworld) || Boolean(exported?.has(id))
    );
    region.importGoods = needs.filter(id => !produces.includes(id));

    if ((region.terrain === "sea" && hasLand) || region.population <= 0) {
      region.prosperity = 0;
      region.corruption = 0;
      region.product = 0;
      continue;
    }

    const localCluster = clusterProduces.get(region.marketId ?? "");
    const incoming = marketIncoming.get(region.marketId ?? "");
    const isMet = (id: RegionGoodId) =>
      produces.includes(id) || Boolean(localCluster?.has(id)) || Boolean(incoming?.has(id));
    const localNeeds = needs.filter(id => !byId.get(id)?.offworld);
    const offworldNeeds = needs.filter(id => byId.get(id)?.offworld);
    const localCoverage = localNeeds.length ? localNeeds.filter(isMet).length / localNeeds.length : 1;
    const offworldCoverage = offworldNeeds.length ? offworldNeeds.filter(isMet).length / offworldNeeds.length : 1;
    const connectedMarket = region.marketId
      ? (adjacency.get(region.marketId)?.size ?? 0) > 0 || marketRegions.length <= 1
      : false;
    const access = region.economyRole === "port" || region.marketId === region.id ? 1 : connectedMarket ? 0.85 : 0.65;
    region.prosperity = computeRegionProsperity({
      localCoverage,
      offworldCoverage,
      access,
      suitability: region.suitability
    });

    const stateSeed = region.stateId ? stateById.get(region.stateId) : undefined;
    const capRegion = region.stateId ? capitalByState.get(region.stateId) : undefined;
    const remoteness = capRegion ? clamp(distance(region, capRegion) / 2, 0, 1) : 0.35;
    const diverse = Boolean(stateSeed && region.cultureId && region.cultureId !== stateSeed.cultureId);
    const dev = stateSeed?.development ?? defaultDev;
    region.corruption = computeRegionCorruption({
      regime,
      polityKind: stateSeed?.kind,
      remoteness,
      offworldOrigin: stateSeed?.offworldOrigin,
      diverse,
      isPort: region.economyRole === "port",
      development: dev
    });

    const avgValue = produces.length
      ? produces.reduce((sum, id) => sum + (byId.get(id)?.value ?? 1), 0) / produces.length
      : 1;
    region.product = Math.max(
      produces.length ? 1 : 0,
      Math.round((region.population / 1000) * avgValue * (0.6 + region.prosperity * 0.8))
    );
  }
}

function stateCapitalRegions(map: WorldRegionMap): Map<string, WorldRegion> {
  const regionById = new Map(map.regions.map(region => [region.id, region]));
  const result = new Map<string, WorldRegion>();
  for (const burg of map.burgs) {
    if (!burg.stateId) continue;
    const region = regionById.get(burg.regionId);
    if (!region) continue;
    const current = result.get(burg.stateId);
    if (!current || burg.kind === "capital" || region.population > current.population) {
      result.set(burg.stateId, region);
    }
  }
  for (const region of map.regions) {
    if (!region.stateId) continue;
    const current = result.get(region.stateId);
    if (!current || region.population > current.population) result.set(region.stateId, region);
  }
  return result;
}

const TERRAIN_RESOURCE: Partial<Record<WorldRegion["terrain"], readonly RegionGoodId[]>> = {
  coast: ["fish", "grain", "grainEngineered", "colonialSupplies"],
  plain: ["grain", "grainEngineered", "cattle", "livestockCommon"],
  forest: ["wood", "grain", "grainEngineered", "scrap"],
  highland: ["iron", "metalCommon", "stone"],
  desert: ["salt", "metalCommon", "fuelCells"],
  ice: ["fuelCells", "grainEngineered", "scrap"],
  sealed: ["machineryIndustrial", "colonialSupplies", "scrap", "toolsBasic"],
  sea: ["fish", "fuelCells"]
};

const SITE_RESOURCE: Partial<Record<WorldBurg["site"], readonly RegionGoodId[]>> = {
  harbor: ["fish", "colonialSupplies"],
  river: ["grain", "grainEngineered"],
  mine: ["iron", "metalCommon", "stone"],
  farmland: ["grain", "grainEngineered", "cattle", "livestockCommon"],
  crossroads: ["tools", "machineryIndustrial", "housewaresBasic", "consumerGoods"],
  "sealed-habitat": ["fuelCells", "colonialSupplies", "scrap"]
};

function regionDistance(a: WorldRegion, b: WorldRegion): number {
  if (a.lon !== undefined && a.lat !== undefined && b.lon !== undefined && b.lat !== undefined) {
    const toRad = Math.PI / 180;
    const lat1 = a.lat * toRad;
    const lat2 = b.lat * toRad;
    const dLon = (b.lon - a.lon) * toRad;
    const dot = Math.sin(lat1) * Math.sin(lat2) + Math.cos(lat1) * Math.cos(lat2) * Math.cos(dLon);
    return (Math.acos(clamp(dot, -1, 1)) * 2) / Math.PI;
  }
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function distance(a: WorldRegion, b: WorldRegion): number {
  return regionDistance(a, b);
}

/** Market adjacency from burg routes; disconnected markets also get their nearest-neighbour link. */
function marketGraph(
  map: WorldRegionMap,
  markets: readonly WorldRegion[],
  burgById: ReadonlyMap<string, WorldBurg>,
  regionById: ReadonlyMap<string, WorldRegion>
): Map<string, Map<string, number>> {
  const adjacency = new Map(markets.map(market => [market.id, new Map<string, number>()]));
  const add = (a: string, b: string, cost: number) => {
    if (a === b || !adjacency.has(a) || !adjacency.has(b)) return;
    const current = adjacency.get(a)!.get(b);
    if (current === undefined || cost < current) {
      adjacency.get(a)!.set(b, cost);
      adjacency.get(b)!.set(a, cost);
    }
  };
  for (const route of map.routes) {
    const first = burgById.get(route.from);
    const second = burgById.get(route.to);
    if (!first || !second) continue;
    const a = first.regionId;
    const b = second.regionId;
    const firstRegion = regionById.get(a);
    const secondRegion = regionById.get(b);
    if (!firstRegion || !secondRegion) continue;
    const factor = route.kind === "orbital" ? 0.25 : route.kind === "sea" ? 0.5 : 1;
    add(a, b, Math.max(0.05, distance(firstRegion, secondRegion) * factor));
  }
  for (const market of markets) {
    if (adjacency.get(market.id)!.size > 0) continue;
    const nearest = markets
      .filter(other => other.id !== market.id)
      .sort((a, b) => distance(market, a) - distance(market, b))[0];
    if (nearest) add(market.id, nearest.id, Math.max(0.05, distance(market, nearest)));
  }
  return adjacency;
}

function shortestPaths(
  adjacency: ReadonlyMap<string, ReadonlyMap<string, number>>,
  start: string
): Map<string, { cost: number }> {
  const costs = new Map<string, { cost: number }>();
  const visited = new Set<string>();
  costs.set(start, { cost: 0 });
  while (visited.size < adjacency.size) {
    let current: string | undefined;
    let best = Infinity;
    for (const [id, entry] of costs) {
      if (visited.has(id) || entry.cost >= best) continue;
      current = id;
      best = entry.cost;
    }
    if (!current) break;
    visited.add(current);
    for (const [next, edge] of adjacency.get(current) ?? []) {
      if (visited.has(next)) continue;
      const nextCost = best + edge;
      if (nextCost < (costs.get(next)?.cost ?? Infinity)) costs.set(next, { cost: nextCost });
    }
  }
  return costs;
}

function allocate(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((value, weight) => value + Math.max(0, weight), 0);
  const effective = sum > 0 ? weights.map(weight => Math.max(0, weight)) : weights.map(() => 1);
  const effectiveSum = effective.reduce((value, weight) => value + weight, 0);
  const raw = effective.map(weight => (weight / effectiveSum) * total);
  const counts = raw.map(Math.floor);
  let remainder = total - counts.reduce((value, count) => value + count, 0);
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const entry of order) {
    if (remainder <= 0) break;
    counts[entry.index] = counts[entry.index]! + 1;
    remainder--;
  }
  return counts;
}

function upgradeBurgKinds(map: WorldRegionMap): void {
  const populated = map.burgs.filter(burg => burg.kind !== "capital");
  if (!populated.length) return;
  const average = populated.reduce((sum, burg) => sum + burg.population, 0) / populated.length;
  for (const burg of populated) {
    if (burg.kind === "port" || burg.kind === "station" || burg.kind === "outpost") continue;
    burg.kind = burg.population >= average * 1.5 ? "city" : "town";
  }
}

/** Connect burgs by a minimum spanning tree plus a few short cycles. */
function connectBurgs(map: WorldRegionMap): void {
  if (map.burgs.length < 2) return;
  const edges = new Map<string, { from: string; to: string; distance: number }>();
  for (let a = 0; a < map.burgs.length; a++) {
    for (let b = a + 1; b < map.burgs.length; b++) {
      const first = regionForBurg(map, map.burgs[a]!)!;
      const second = regionForBurg(map, map.burgs[b]!)!;
      const key = edgeKey(map.burgs[a]!.id, map.burgs[b]!.id);
      edges.set(key, {
        from: map.burgs[a]!.id,
        to: map.burgs[b]!.id,
        distance: regionDistance(first, second)
      });
    }
  }
  const visited = new Set<string>([map.burgs[0]!.id]);
  const used = new Set<string>();
  while (visited.size < map.burgs.length) {
    const candidates = [...edges.values()]
      .filter(edge => visited.has(edge.from) !== visited.has(edge.to))
      .sort((a, b) => a.distance - b.distance);
    const next = candidates[0];
    if (!next) break;
    used.add(edgeKey(next.from, next.to));
    visited.add(visited.has(next.from) ? next.to : next.from);
    addRoute(map, next.from, next.to);
  }
  const extras = [...edges.values()]
    .filter(edge => !used.has(edgeKey(edge.from, edge.to)))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, Math.max(1, Math.round(map.burgs.length / 4)));
  for (const edge of extras) addRoute(map, edge.from, edge.to);
}

function addRoute(map: WorldRegionMap, from: string, to: string): void {
  if (map.routes.some(route => sameEdge(route.from, route.to, from, to))) return;
  const first = map.burgs.find(burg => burg.id === from);
  const second = map.burgs.find(burg => burg.id === to);
  if (!first || !second) return;
  const firstRegion = regionForBurg(map, first);
  const secondRegion = regionForBurg(map, second);
  const kind: WorldRouteKind =
    firstRegion && secondRegion && isSealed(first, firstRegion) && isSealed(second, secondRegion)
      ? "orbital"
      : first.site === "harbor" && second.site === "harbor"
        ? "sea"
        : "road";
  map.routes.push({ from, to, kind });
}

type WorldRouteKind = "road" | "sea" | "orbital";

function isSealed(burg: WorldBurg, region: WorldRegion): boolean {
  return burg.site === "sealed-habitat" || region.terrain === "sealed";
}

function sameEdge(aFrom: string, aTo: string, bFrom: string, bTo: string): boolean {
  return (aFrom === bFrom && aTo === bTo) || (aFrom === bTo && aTo === bFrom);
}

function edgeKey(from: string, to: string): string {
  return from < to ? `${from}|${to}` : `${to}|${from}`;
}

function neighboursOf(map: WorldRegionMap, region: WorldRegion): WorldRegion[] {
  const byId = new Map(map.regions.map(entry => [entry.id, entry]));
  return region.neighbours.map(id => byId.get(id)).filter((entry): entry is WorldRegion => Boolean(entry));
}

function regionForBurg(map: WorldRegionMap, burg: WorldBurg): WorldRegion | undefined {
  return map.regions.find(region => region.id === burg.regionId);
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
