// Shared chart facts read from a star system's burg and surrounding sector state.
// World tags consume the original nine-fact subset; system hooks consume the extended vocabulary.
// See docs/plans/system-hooks.md §4.3.

import { ANOMALY_FAMILIES } from "@/data/astral-markers";
import type { SystemHookRequirement } from "@/data/system-hooks";
import type { WorldTagRequirement } from "@/data/world-tags";
import { isCoreOrCapital, systemHabitable } from "@/model/physical/astral-naming";

/** the development a chart needs before its high-tech tags/hooks roll */
const ADVANCED_DEVELOPMENT = 78;

export type ChartFactKey = WorldTagRequirement | SystemHookRequirement;
export type ChartFacts = Record<ChartFactKey, boolean>;

export interface ChartFactBurg {
  i: number;
  removed?: boolean;
  cell: number;
  x: number;
  y: number;
  population?: number;
  capital?: number;
  port?: number;
  citadel?: number;
  temple?: number;
  state?: number;
  culture?: number;
  habitable?: boolean;
}

/** Derive every chart fact for a system from its burg and the surrounding sector state. */
export function chartFacts(burg: ChartFactBurg): ChartFacts {
  const stateId = burg.state ?? 0;
  const cultureId = burg.culture ?? 0;
  const neighbors = burg.cell !== undefined ? (pack.cells?.c?.[burg.cell] ?? []) : [];
  const stateAt = (cellId: number) => pack.cells?.state?.[cellId] ?? 0;
  const development =
    (burg.cell !== undefined ? pack.cells?.development?.[burg.cell] : undefined) ??
    pack.cultures?.[cultureId]?.development ??
    0;
  const state = pack.states?.[stateId];
  const stateCultureId = state && !state.removed ? (state.culture ?? 0) : 0;

  const stateCapital = isStateCapital(burg, stateId);
  const provinceCapital = !stateCapital && isProvinceCapital(burg.i);
  const core = isCoreOrCapital(burg);

  return {
    anomaly: nearbyAnomalyFamilies(burg.cell, burg.x, burg.y).size > 0,
    bastion: Boolean(burg.citadel),
    border: neighbors.some(neighbor => stateAt(neighbor) !== stateId),
    capital: stateCapital || provinceCapital,
    core,
    founder: isCultureFounder(burg.i, cultureId),
    habitable: systemHabitable(burg),
    highTech: development >= ADVANCED_DEVELOPMENT,
    independent: !stateId || Boolean(state?.removed),
    junction: laneCount(burg.cell) >= 3,
    lowTech: isLowTech(burg.cell, development, stateAt, neighbors),
    market: Boolean(pack.markets?.some(market => market?.centerBurgId === burg.i)),
    minority: Boolean(
      stateId && state && !state.removed && cultureId > 0 && stateCultureId > 0 && cultureId !== stateCultureId
    ),
    outpost: !core,
    provinceCapital,
    shipyard: Boolean(burg.port),
    stateCapital,
    temple: Boolean(burg.temple),
    unstable: (state?.kingdom?.unrest ?? 0) >= 2 || (state?.alert ?? 0) >= 3,
    war: Boolean(stateId && state && !state.removed && hasOpenWar(state, stateId))
  };
}

function isStateCapital(burg: ChartFactBurg, stateId: number): boolean {
  if (burg.capital) return true;
  if (typeof pack === "undefined" || !pack) return false;
  if (stateId && pack.states?.[stateId]?.capital === burg.i) return true;
  return Boolean(pack.states?.some(s => s?.i && !s.removed && s.capital === burg.i));
}

function isProvinceCapital(burgId: number): boolean {
  if (typeof pack === "undefined" || !pack) return false;
  return Boolean(pack.provinces?.some(p => p?.i && !p.removed && p.burg === burgId && p.i > 0));
}

function hasOpenWar(state: { campaigns?: Array<{ end?: number }>; diplomacy?: string[] }, stateId: number): boolean {
  if (state.campaigns?.some(campaign => campaign.end === undefined)) return true;
  return Boolean(
    state.diplomacy?.some(
      (relation, otherId) =>
        otherId > 0 && otherId !== stateId && !pack.states?.[otherId]?.removed && relation === "Enemy"
    )
  );
}

function isCultureFounder(burgId: number, cultureId: number): boolean {
  if (cultureId <= 0 || typeof pack === "undefined" || !pack?.burgs) return false;
  let bestId = 0;
  let bestPop = -1;
  for (const other of pack.burgs) {
    if (!other || typeof other !== "object" || !other.i || other.removed) continue;
    if ((other.culture ?? 0) !== cultureId) continue;
    const pop = other.population ?? 0;
    if (pop > bestPop || (pop === bestPop && other.i < bestId)) {
      bestPop = pop;
      bestId = other.i;
    }
  }
  return bestId === burgId;
}

function isLowTech(
  cell: number | undefined,
  development: number,
  stateAt: (cellId: number) => number,
  neighbors: number[]
): boolean {
  if (cell === undefined || development <= 0 || development >= 54) return false;
  const neighborStates = new Set(neighbors.map(stateAt).filter(state => state > 0 && state !== stateAt(cell)));
  const neighborDevelopment = Math.max(
    0,
    ...[...neighborStates].map(stateId => pack.cultures?.[pack.states?.[stateId]?.culture ?? 0]?.development ?? 0)
  );
  return neighborDevelopment - development >= 25;
}

function laneCount(cell: number | undefined): number {
  if (cell === undefined) return 0;
  const links = pack.cells?.routes?.[cell];
  return links ? Object.keys(links).length : 0;
}

/** Anomaly families present on the system's own cell or within a short hop of it. */
export function nearbyAnomalyFamilies(
  cell: number | undefined,
  x: number | undefined,
  y: number | undefined
): Set<string> {
  const families = new Set<string>();
  if (typeof pack === "undefined" || !pack?.markers?.length) return families;
  const reach = (typeof options === "undefined" ? 1000 : (options?.map?.graph?.width ?? 1000)) * 0.06;
  const reachSq = reach * reach;
  for (const marker of pack.markers) {
    if (marker.hidden) continue;
    const family = ANOMALY_FAMILIES[marker.type];
    if (!family) continue;
    if (cell !== undefined && marker.cell === cell) {
      families.add(family);
      continue;
    }
    if (x === undefined || y === undefined) continue;
    const dx = marker.x - x;
    const dy = marker.y - y;
    if (dx * dx + dy * dy <= reachSq) families.add(family);
  }
  return families;
}
