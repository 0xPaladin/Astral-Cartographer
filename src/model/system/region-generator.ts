// Region-level society: burgs, cultures, states, routes and population on the RegionMap.
// Pure and deterministic: the foundation already supplies the seeded regions and variation.
import { Names } from "@/model/society/names/names-generator";
import {
  buildRegionFoundation,
  burgCount,
  type RegionFoundationInput,
  type WorldBurg,
  type WorldRegion,
  type WorldRegionMap
} from "@/model/system/world-regions";
import { seeded } from "@/utils/probability-utils";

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
}

export interface RegionGeneratorInput extends RegionFoundationInput {
  population: number;
  /** requested burgs; defaults to the detail-aware count */
  burgs?: number;
  capitalRegionId?: string;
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
  return map;
}

/** Place the capital first, then the best remaining sites with congestion pressure pushing outward. */
function placeBurgs(map: WorldRegionMap, count: number, capitalRegionId?: string): void {
  if (count <= 0) return;
  const preferred = capitalRegionId ? map.regions.find(region => region.id === capitalRegionId) : undefined;
  addBurg(map, preferred ?? bestRegion(map.regions), true);
  for (let index = 1; index < count; index++) {
    const remaining = map.regions.filter(region => !region.burgId);
    if (!remaining.length) break;
    addBurg(map, bestBurgRegion(map, remaining), false);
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
    const distance = Math.hypot(region.x - other.x, region.y - other.y);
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
    default:
      return 0;
  }
}

function siteFor(region: WorldRegion, capital: boolean): WorldBurg["site"] {
  if (region.terrain === "sealed") return "sealed-habitat";
  if (region.terrain === "coast") return "harbor";
  if (region.terrain === "highland") return "mine";
  if (region.terrain === "plain" || region.terrain === "forest") return capital ? "crossroads" : "farmland";
  if (region.terrain === "ice") return "sealed-habitat";
  return "crossroads";
}

/** Seed one region per culture, then grow across the Delaunay graph by suitability and expansionism. */
function growCultures(map: WorldRegionMap, cultures: readonly RegionCultureSeed[]): void {
  if (!cultures.length) return;
  const seeds = new Map<string, string>(); // culture id -> region id
  const available = [...map.regions].sort((a, b) => b.suitability - a.suitability || a.id.localeCompare(b.id));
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
    return region.suitability + (expansion.get(cultureId) ?? 1) * 10 + (region.burgId ? 4 : 0);
  }
}

/** Seed states at burgs, then grow them across regions, respecting each state's share. */
function growStates(map: WorldRegionMap, states: readonly RegionStateSeed[]): void {
  if (!states.length || !map.burgs.length) return;
  const seeds = new Map<string, string>(); // state id -> region id
  const burgs = [...map.burgs].sort((a, b) => {
    const aRegion = regionForBurg(map, a);
    const bRegion = regionForBurg(map, b);
    return (
      Number(b.kind === "capital") - Number(a.kind === "capital") ||
      (bRegion?.suitability ?? 0) - (aRegion?.suitability ?? 0)
    );
  });
  for (const state of states) {
    const burg = burgs.find(candidate => {
      const region = regionForBurg(map, candidate);
      return region && !region.stateId;
    });
    if (!burg) break;
    const region = regionForBurg(map, burg)!;
    region.stateId = state.id;
    seeds.set(state.id, region.id);
  }
  if (!seeds.size) return;

  const targets = stateTargets(map.regions.length, states, seeds);
  const counts = new Map([...seeds.keys()].map(id => [id, 1]));
  const frontier: { regionId: string; stateId: string; score: number }[] = [];
  for (const [stateId, regionId] of seeds) {
    const region = map.regions.find(entry => entry.id === regionId)!;
    for (const neighbour of neighboursOf(map, region)) {
      if (!neighbour.stateId) frontier.push({ regionId: neighbour.id, stateId, score: stateScore(neighbour, stateId) });
    }
  }

  while (frontier.length) {
    frontier.sort((a, b) => b.score - a.score || a.regionId.localeCompare(b.regionId));
    const next = frontier.shift()!;
    const region = map.regions.find(entry => entry.id === next.regionId)!;
    if (region.stateId) continue;
    if ((counts.get(next.stateId) ?? 0) >= (targets.get(next.stateId) ?? 0)) continue;
    region.stateId = next.stateId;
    counts.set(next.stateId, (counts.get(next.stateId) ?? 0) + 1);
    for (const neighbour of neighboursOf(map, region)) {
      if (!neighbour.stateId)
        frontier.push({ regionId: neighbour.id, stateId: next.stateId, score: stateScore(neighbour, next.stateId) });
    }
  }

  function stateScore(region: WorldRegion, stateId: string): number {
    const state = states.find(entry => entry.id === stateId);
    const cultureMatch = state && region.cultureId === state.cultureId ? 15 : 0;
    return region.suitability + cultureMatch + (region.burgId ? 6 : 0);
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
        distance: Math.hypot(first.x - second.x, first.y - second.y)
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
