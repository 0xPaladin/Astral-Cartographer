// The bridge between the abstract RegionMap and a full surface map. Region centres seed
// cultures and capitals; a generated surface writes measured areas, people and ownership back.
import { peopleOf } from "@/model/physical/astral-naming";
import { regionGood, regionGoodIdForSurfaceName } from "@/model/system/region-goods";
import type { BodySociety, SystemPolityRecord } from "@/model/system/system-society";
import type { RegionGoodId, WorldRegion, WorldRegionMap } from "@/model/system/world-regions";
import type { PackedGraph } from "@/types/packed-graph";

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Seed each seeded culture's centre from its region. Called before Cultures.generate. */
export function seedRegionCultureCenters(
  pack: PackedGraph,
  regionMap: WorldRegionMap,
  cultures: readonly { cultureId: string }[]
): void {
  const bounds = mapBounds(pack);
  if (!bounds) return;
  if (!pack.cells.culture) pack.cells.culture = new Uint16Array(pack.cells.i.length);
  for (const [index, share] of cultures.entries()) {
    const region = regionMap.regions.find(entry => entry.cultureId === share.cultureId);
    if (!region) continue;
    const cell = nearestCell(pack, region, bounds, regionMap.centerLonDeg);
    const culture = pack.cultures?.[index + 1];
    if (cell >= 0 && culture && !culture.removed) culture.center = cell;
  }
}

/** Move each polity's capital to the cell nearest its region burg. Called before routes/development. */
export function seedRegionCapitals(
  pack: PackedGraph,
  regionMap: WorldRegionMap,
  polities: readonly SystemPolityRecord[]
): void {
  const bounds = mapBounds(pack);
  if (!bounds) return;
  for (const [index, polity] of polities.entries()) {
    const state = pack.states?.[index + 1];
    if (!state || state.removed) continue;
    const region = regionMap.regions.find(entry => entry.stateId === polity.id);
    if (!region) continue;
    const capital = pack.burgs?.[state.capital];
    if (!capital || capital.removed) continue;
    const cell = nearestCell(
      pack,
      region,
      bounds,
      regionMap.centerLonDeg,
      candidate =>
        pack.cells.state[candidate] === state.i &&
        (!pack.cells.burg[candidate] || pack.cells.burg[candidate] === capital.i)
    );
    if (cell < 0 || cell === capital.cell) continue;
    if (pack.cells.burg[capital.cell] === capital.i) pack.cells.burg[capital.cell] = 0;
    capital.cell = cell;
    capital.x = Math.round(pack.cells.p[cell][0] * 100) / 100;
    capital.y = Math.round(pack.cells.p[cell][1] * 100) / 100;
    capital.feature = pack.cells.f[cell];
    pack.cells.burg[cell] = capital.i;
    state.center = cell;
  }
}

/**
 * Seed the generated surface's markets from the region economy: market centers at the nearest
 * surface burg and opening stock for that market's export goods. Called after Markets.generate.
 */
export function seedSurfaceEconomy(pack: PackedGraph, regionMap: WorldRegionMap): void {
  const economy = regionMap.economy;
  const bounds = mapBounds(pack);
  if (!economy || economy.source === "system" || !bounds) return;
  const goods = typeof options !== "undefined" ? (options.map.goods ?? []) : [];
  if (!goods.length) return;
  const byName = new Map(goods.map(good => [good.name, good]));

  for (const marketId of economy.markets) {
    const marketRegion = regionMap.regions.find(region => region.id === marketId);
    if (!marketRegion) continue;
    const burg = nearestSurfaceBurg(pack, marketRegion, bounds);
    if (!burg) continue;
    const surfaceMarketId = pack.cells.market?.[burg.cell];
    const market = pack.markets?.find(entry => entry.i === surfaceMarketId);
    if (!market) continue;
    const served = regionMap.regions.filter(region => region.marketId === marketId);
    for (const region of served) {
      const entries = Object.entries(region.production ?? {});
      const list = entries.length
        ? entries
        : (region.produces ?? region.exportGoods ?? []).map(goodId => [goodId, 1] as const);
      for (const [goodId, units] of list) {
        if (units <= 0) continue;
        const name = regionGood(goodId)?.surfaceName;
        const good = name ? byName.get(name) : undefined;
        if (!good) continue;
        const existing = market.goods[good.i];
        market.goods[good.i] = {
          stock: (existing?.stock ?? 0) + units,
          price: existing?.price ?? good.value
        };
      }
    }
  }
}

/**
 * Summarize a generated surface by nearest region: land area, people, and the dominant culture
 * and state on its cells. The measured body profile already comes from measureBodyProfile.
 */
export function summarizeSurfaceIntoRegions(pack: PackedGraph, body: BodySociety, settingId?: string): void {
  const regionMap = body.regionMap;
  const bounds = mapBounds(pack);
  if (!regionMap || regionMap.economy?.source === "system" || !bounds || !regionMap.regions.length) return;

  const count = regionMap.regions.length;
  const areas = new Float64Array(count);
  const people = new Float64Array(count);
  const cultureCounts = Array.from({ length: count }, () => new Map<string, number>());
  const stateCounts = Array.from({ length: count }, () => new Map<string, number>());
  const prosperitySum = new Float64Array(count);
  const prosperityCount = new Uint32Array(count);
  const production = Array.from({ length: count }, () => ({}) as Record<RegionGoodId, number>);
  const stock = Array.from({ length: count }, () => ({}) as Record<RegionGoodId, number>);
  const surfaceGoods = typeof options !== "undefined" ? (options.map.goods ?? []) : [];
  const surfaceById = new Map(surfaceGoods.map(good => [good.i, good]));
  const regionGoodIdOf = (id: number): RegionGoodId | undefined => {
    const good = surfaceById.get(id);
    return good ? regionGoodIdForSurfaceName(good.name) : undefined;
  };
  const hasGeo = regionMap.regions.some(region => region.lon !== undefined && region.lat !== undefined);
  const centerLon = regionMap.centerLonDeg ?? 0;
  const antimeridianLon = wrapLon(centerLon - 180);
  const regionIndex = (x: number, y: number): number => {
    if (hasGeo) {
      const lon = wrapLon(antimeridianLon + ((x - bounds.minX) / (bounds.maxX - bounds.minX)) * 360);
      const lat = 90 - ((y - bounds.minY) / (bounds.maxY - bounds.minY)) * 180;
      return nearestGeoRegion(regionMap.regions, lon, lat);
    }
    return nearestRegion(
      regionMap.regions,
      ((x - bounds.minX) / (bounds.maxX - bounds.minX)) * 2 - 1,
      ((y - bounds.minY) / (bounds.maxY - bounds.minY)) * 2 - 1
    );
  };

  for (const cell of pack.cells.i) {
    if (pack.cells.h[cell] < 20) continue;
    const index = regionIndex(pack.cells.p[cell][0], pack.cells.p[cell][1]);
    areas[index] += pack.cells.area[cell] ?? 0;
    const culture = body.cultures[pack.cells.culture[cell] - 1]?.cultureId;
    if (culture) cultureCounts[index]!.set(culture, (cultureCounts[index]!.get(culture) ?? 0) + 1);
    const state = body.polities[pack.cells.state[cell] - 1]?.id;
    if (state) stateCounts[index]!.set(state, (stateCounts[index]!.get(state) ?? 0) + 1);
    const cellProsperity = pack.cells.prosperity?.[cell];
    if (cellProsperity !== undefined) {
      prosperitySum[index] += cellProsperity;
      prosperityCount[index] += 1;
    }
  }

  for (const burg of pack.burgs ?? []) {
    if (!burg?.i || burg.removed) continue;
    const index = regionIndex(burg.x, burg.y);
    people[index] += peopleOf(burg, settingId);
    for (const [goodId, units] of burg.production ?? []) {
      const id = regionGoodIdOf(goodId);
      if (id) production[index]![id] = (production[index]![id] ?? 0) + units;
    }
  }
  for (const market of pack.markets ?? []) {
    const center = pack.burgs?.[market.centerBurgId];
    if (!center || center.removed) continue;
    const index = regionIndex(center.x, center.y);
    for (const [goodId, row] of Object.entries(market.goods ?? {})) {
      const id = regionGoodIdOf(Number(goodId));
      if (id) stock[index]![id] = (stock[index]![id] ?? 0) + row.stock;
    }
  }

  const totalArea = areas.reduce((sum, area) => sum + area, 0);
  const totalPeople = people.reduce((sum, value) => sum + value, 0);
  const bodyPeople = body.population ?? totalPeople;
  const populationWeights = totalPeople > 0 ? people : areas;
  const totalWeight = populationWeights.reduce((sum, value) => sum + value, 0);
  const allocated =
    totalPeople > 0 ? people : allocate(Math.max(0, Math.round(bodyPeople)), populationWeights, totalWeight);

  for (const [index, region] of regionMap.regions.entries()) {
    if (totalArea > 0 && body.landAreaKm2 !== undefined)
      region.areaKm2 = (body.landAreaKm2 * areas[index]!) / totalArea;
    region.population = Math.round(allocated[index]!);
    const culture = dominant(cultureCounts[index]!);
    if (culture) region.cultureId = culture;
    else delete region.cultureId;
    const state = dominant(stateCounts[index]!);
    if (state) region.stateId = state;
    else delete region.stateId;
    region.production = production[index];
    region.stock = stock[index];
    region.product = Math.round(
      Object.entries(production[index]!).reduce(
        (sum, [goodId, units]) => sum + units * (regionGood(goodId)?.value ?? 1),
        0
      )
    );
    if (prosperityCount[index]) region.prosperity = prosperitySum[index]! / prosperityCount[index]! / 100;
  }
  if (regionMap.economy) regionMap.economy.measured = true;
  regionMap.measured = true;
}

function allocate(total: number, weights: Float64Array, sum: number): Float64Array {
  const counts = new Float64Array(weights.length);
  if (!weights.length || sum <= 0) return counts;
  const raw = Array.from(weights, weight => (weight / sum) * total);
  const floors = raw.map(Math.floor);
  let remainder = total - floors.reduce((value, count) => value + count, 0);
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (let index = 0; index < floors.length; index++) counts[index] = floors[index]!;
  for (const entry of order) {
    if (remainder <= 0) break;
    counts[entry.index] = counts[entry.index]! + 1;
    remainder--;
  }
  return counts;
}

function dominant(counts: ReadonlyMap<string, number>): string | undefined {
  let best: string | undefined;
  let value = 0;
  for (const [id, count] of counts) {
    if (count > value) {
      best = id;
      value = count;
    }
  }
  return best;
}

function nearestGeoRegion(regions: readonly WorldRegion[], lon: number, lat: number): number {
  const rad = Math.PI / 180;
  const latRad = lat * rad;
  const lonRad = lon * rad;
  const ux = Math.cos(latRad) * Math.cos(lonRad);
  const uy = Math.cos(latRad) * Math.sin(lonRad);
  const uz = Math.sin(latRad);
  let best = 0;
  let bestDot = -2;
  for (const [index, region] of regions.entries()) {
    const rLat = (region.lat ?? -region.y * 90) * rad;
    const rLon = (region.lon ?? region.x * 180) * rad;
    const dot = ux * Math.cos(rLat) * Math.cos(rLon) + uy * Math.cos(rLat) * Math.sin(rLon) + uz * Math.sin(rLat);
    if (dot > bestDot) {
      bestDot = dot;
      best = index;
    }
  }
  return best;
}

function wrapLon(lonDeg: number): number {
  return ((((lonDeg + 180) % 360) + 360) % 360) - 180;
}

function nearestRegion(regions: readonly WorldRegion[], x: number, y: number): number {
  let best = 0;
  let bestDistance = Infinity;
  for (const [index, region] of regions.entries()) {
    const distance = (region.x - x) ** 2 + (region.y - y) ** 2;
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  }
  return best;
}

function mapBounds(pack: PackedGraph): Bounds | null {
  if (!pack.cells?.p?.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pack.cells.p) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return maxX > minX && maxY > minY ? { minX, minY, maxX, maxY } : null;
}

function nearestSurfaceBurg(
  pack: PackedGraph,
  region: WorldRegion,
  bounds: Bounds
): (typeof pack.burgs)[number] | undefined {
  const targetX = bounds.minX + ((region.x + 1) / 2) * (bounds.maxX - bounds.minX);
  const targetY = bounds.minY + ((region.y + 1) / 2) * (bounds.maxY - bounds.minY);
  let best: (typeof pack.burgs)[number] | undefined;
  let bestDistance = Infinity;
  for (const burg of pack.burgs ?? []) {
    if (!burg?.i || burg.removed) continue;
    const distance = (burg.x - targetX) ** 2 + (burg.y - targetY) ** 2;
    if (distance < bestDistance) {
      best = burg;
      bestDistance = distance;
    }
  }
  return best;
}

function nearestCell(
  pack: PackedGraph,
  region: WorldRegion,
  bounds: Bounds,
  centerLonDeg = 0,
  filter?: (cell: number) => boolean
): number {
  const spanX = Math.max(1e-6, bounds.maxX - bounds.minX);
  const spanY = Math.max(1e-6, bounds.maxY - bounds.minY);
  const antimeridianLon = wrapLon(centerLonDeg - 180);
  const relLon = region.lon !== undefined ? (((region.lon - antimeridianLon) % 360) + 360) % 360 : (region.x + 1) * 180;
  const targetX =
    region.lon !== undefined ? bounds.minX + (relLon / 360) * spanX : bounds.minX + ((region.x + 1) / 2) * spanX;
  const targetY =
    region.lat !== undefined
      ? bounds.minY + ((90 - region.lat) / 180) * spanY
      : bounds.minY + ((region.y + 1) / 2) * spanY;
  let best = -1;
  let bestDistance = Infinity;
  for (const cell of pack.cells.i) {
    if (pack.cells.h[cell] < 20) continue;
    if (filter && !filter(cell)) continue;
    const [x, y] = pack.cells.p[cell];
    const distance = (x - targetX) ** 2 + (y - targetY) ** 2;
    if (distance < bestDistance) {
      best = cell;
      bestDistance = distance;
    }
  }
  return best;
}
