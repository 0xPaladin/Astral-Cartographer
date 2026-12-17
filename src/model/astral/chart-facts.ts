// Shared chart facts read from a star system's burg and surrounding sector state.
// World tags consume the original nine-fact subset; system hooks consume the extended vocabulary.
// See docs/plans/system-hooks.md §4.3.

import { resolveMarkerFamily } from "@/data/astral-markers";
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

export interface ChartFactPack {
  cells?: {
    c?: number[][];
    state?: ArrayLike<number>;
    development?: ArrayLike<number>;
    routes?: Record<number, Record<number, unknown>>;
    religion?: ArrayLike<number>;
    good?: ArrayLike<number>;
  };
  cultures?: Array<{ development?: number; removed?: boolean } | undefined>;
  states?: Array<
    | {
        i?: number;
        removed?: boolean;
        culture?: number;
        capital?: number;
        alert?: number;
        kingdom?: { unrest?: number };
        campaigns?: Array<{ end?: number }>;
        diplomacy?: string[];
      }
    | undefined
  >;
  provinces?: Array<{ i?: number; removed?: boolean; burg?: number } | undefined>;
  religions?: Array<{ removed?: boolean } | undefined>;
  markets?: Array<{ centerBurgId?: number } | undefined>;
  burgs?: Array<ChartFactBurg | number | undefined>;
  markers?: Array<{ hidden?: boolean; type: string; cell?: number; x: number; y: number }>;
}

function defaultGraph(): ChartFactPack | undefined {
  return typeof pack === "undefined" ? undefined : pack;
}

/** Derive every chart fact for a system from its burg and the surrounding sector state. */
export function chartFacts(burg: ChartFactBurg, graph: ChartFactPack | undefined = defaultGraph()): ChartFacts {
  const stateId = burg.state ?? 0;
  const cultureId = burg.culture ?? 0;
  const neighbors = burg.cell !== undefined ? (graph?.cells?.c?.[burg.cell] ?? []) : [];
  const stateAt = (cellId: number) => graph?.cells?.state?.[cellId] ?? 0;
  const development =
    (burg.cell !== undefined ? graph?.cells?.development?.[burg.cell] : undefined) ??
    graph?.cultures?.[cultureId]?.development ??
    0;
  const state = graph?.states?.[stateId];
  const stateCultureId = state && !state.removed ? (state.culture ?? 0) : 0;

  const stateCapital = isStateCapital(burg, stateId, graph);
  const provinceCapital = !stateCapital && isProvinceCapital(burg.i, graph);
  const core = isCoreOrCapital(burg);

  return {
    anomaly: nearbyAnomalyFamilies(burg.cell, burg.x, burg.y, graph).size > 0,
    bastion: Boolean(burg.citadel),
    border: neighbors.some(neighbor => stateAt(neighbor) !== stateId),
    capital: stateCapital || provinceCapital,
    core,
    founder: isCultureFounder(burg.i, cultureId, graph),
    habitable: systemHabitable(burg),
    highTech: development >= ADVANCED_DEVELOPMENT,
    independent: !stateId || Boolean(state?.removed),
    junction: laneCount(burg.cell, graph) >= 3,
    lowTech: isLowTech(burg.cell, development, stateAt, neighbors, graph),
    market: Boolean(graph?.markets?.some(market => market?.centerBurgId === burg.i)),
    minority: Boolean(
      stateId && state && !state.removed && cultureId > 0 && stateCultureId > 0 && cultureId !== stateCultureId
    ),
    outpost: !core,
    provinceCapital,
    shipyard: Boolean(burg.port),
    stateCapital,
    temple: Boolean(burg.temple),
    unstable: (state?.kingdom?.unrest ?? 0) >= 2 || (state?.alert ?? 0) >= 3,
    war: Boolean(stateId && state && !state.removed && hasOpenWar(state, stateId, graph))
  };
}

function isStateCapital(burg: ChartFactBurg, stateId: number, graph: ChartFactPack | undefined): boolean {
  if (burg.capital) return true;
  if (!graph) return false;
  if (stateId && graph.states?.[stateId]?.capital === burg.i) return true;
  return Boolean(graph.states?.some(s => s?.i && !s.removed && s.capital === burg.i));
}

function isProvinceCapital(burgId: number, graph: ChartFactPack | undefined): boolean {
  if (!graph) return false;
  return Boolean(graph.provinces?.some(p => p?.i && !p.removed && p.burg === burgId && p.i > 0));
}

function hasOpenWar(
  state: { campaigns?: Array<{ end?: number }>; diplomacy?: string[] },
  stateId: number,
  graph: ChartFactPack | undefined
): boolean {
  if (state.campaigns?.some(campaign => campaign.end === undefined)) return true;
  return Boolean(
    state.diplomacy?.some(
      (relation, otherId) =>
        otherId > 0 && otherId !== stateId && !graph?.states?.[otherId]?.removed && relation === "Enemy"
    )
  );
}

function isCultureFounder(burgId: number, cultureId: number, graph: ChartFactPack | undefined): boolean {
  if (cultureId <= 0 || !graph?.burgs) return false;
  let bestId = 0;
  let bestPop = -1;
  for (const other of graph.burgs) {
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
  neighbors: number[],
  graph: ChartFactPack | undefined
): boolean {
  if (cell === undefined || development <= 0 || development >= 54) return false;
  const neighborStates = new Set(neighbors.map(stateAt).filter(state => state > 0 && state !== stateAt(cell)));
  const neighborDevelopment = Math.max(
    0,
    ...[...neighborStates].map(stateId => graph?.cultures?.[graph.states?.[stateId]?.culture ?? 0]?.development ?? 0)
  );
  return neighborDevelopment - development >= 25;
}

function laneCount(cell: number | undefined, graph: ChartFactPack | undefined): number {
  if (cell === undefined) return 0;
  const links = graph?.cells?.routes?.[cell];
  return links ? Object.keys(links).length : 0;
}

/** Anomaly families present on the system's own cell or within a short hop of it. */
export function nearbyAnomalyFamilies(
  cell: number | undefined,
  x: number | undefined,
  y: number | undefined,
  graph: ChartFactPack | undefined = defaultGraph()
): Set<string> {
  const families = new Set<string>();
  if (!graph?.markers?.length) return families;
  const settingId = typeof options === "undefined" ? undefined : options?.generation?.setting;
  const reach = (typeof options === "undefined" ? 1000 : (options?.map?.graph?.width ?? 1000)) * 0.06;
  const reachSq = reach * reach;
  for (const marker of graph.markers) {
    if (marker.hidden) continue;
    const family = resolveMarkerFamily(marker.type, settingId);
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
