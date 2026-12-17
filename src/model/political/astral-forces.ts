// Strategic force planning for Astral: survey systems, partition theaters, and (later) form fleets
// and armies. The containers are optional on the state; state.military stays the tactical list.
// See docs/plans/astral-military.md.

import { patrolPosture } from "@/model/physical/formation-posture";

export type FormationEchelon =
  | "fleet"
  | "army"
  | "corps"
  | "combinedArmsGroup"
  | "strikeGroup"
  | "heroTeam"
  | "taskForce"
  | "division"
  | "garrison";

/** A user-created battle group under a fleet or army. */
export function isFormationGroup(formation: Formation): boolean {
  return formation.echelon === "combinedArmsGroup" || formation.echelon === "strikeGroup";
}

/** A hero strike team: named characters fielded as champion blocks. */
export function isHeroTeam(formation: Formation): boolean {
  return formation.echelon === "heroTeam";
}

export type FormationRole =
  | "command"
  | "reserve"
  | "frontier"
  | "picket"
  | "patrol"
  | "strike"
  | "escort"
  | "logistics"
  | "survey"
  | "garrison"
  | "occupation"
  | "militia";

export type FormationPosture = "deployed" | "patrol" | "home" | "reserve";

export interface Theater {
  i: number;
  state: number;
  name: string;
  /** burg ids / star systems in the command */
  systemIds: number[];
  /** burg id of the command system */
  hqSystem: number;
  /** formation ids; empty until Phase 2 */
  fleetIds: number[];
  armyIds: number[];
  garrisonIds: number[];
}

export interface Formation {
  i: number;
  state: number;
  theater: number;
  parent?: number;
  echelon: FormationEchelon;
  role: FormationRole;
  name: string;
  icon: string;
  /** burg id of the homeport or depot */
  homeSystem: number;
  /** burg id where the formation is stationed */
  stationSystem: number;
  /** components in state.military; leaf formations only */
  regimentIds: number[];
  /** child formation ids; parent formations sum their descendants */
  childIds: number[];
  /** attached characters (pack.history.figures ids) */
  characterIds?: number[];
  readiness: number;
  /** current Living World posture and the tick it began */
  posture?: FormationPosture;
  since?: number;
  /** 0..1 supply state from the last posture step */
  supply?: number;
  /** station to return to after refit */
  deploySystem?: number;
  tags?: string[];
  note?: string;
}

export interface Located {
  id: number;
  cell: number;
  x: number;
  y: number;
}

export interface SurveyedSystem extends Located {
  province: number;
  population: number;
  development: number;
  capital: boolean;
  port: boolean;
  junction: number;
  border: boolean;
  /** 0..1: how exposed the system is */
  threat: number;
  /** 0..1: population, development, capital, shipyard and junction value */
  value: number;
  /** 0..1: value plus centrality, for choosing a command system */
  command: number;
}

/** junction degree that counts as a full hyperlane hub */
const JUNCTION_FULL = 3;
/** systems per theater before another command is formed */
const THEATER_SYSTEMS = 6;
const MAX_THEATERS = 4;

export interface Distances {
  between: (a: Located, b: Located) => number;
  centrality: Map<number, number>;
}

export interface SurveyedState {
  systems: SurveyedSystem[];
  distances: Distances;
}

/** Every living system of a state, scored for force planning; distances are reused by the partition. */
export function surveyState(stateId: number): SurveyedState | null {
  const state = pack?.states?.[stateId];
  if (!state || state.removed) return null;

  const systems = (pack.burgs ?? [])
    .filter(burg => burg?.i && !burg.removed && burg.state === stateId)
    .map(burg => {
      const cell = burg.cell;
      const neighbors = pack.cells?.c?.[cell] ?? [];
      const border = neighbors.some(neighbor => (pack.cells?.state?.[neighbor] ?? 0) !== stateId);
      return {
        id: burg.i,
        cell,
        x: burg.x,
        y: burg.y,
        province: pack.cells?.province?.[cell] ?? 0,
        population: burg.population ?? 0,
        development: pack.cells?.development?.[cell] ?? 0,
        capital: Boolean(burg.capital || state.capital === burg.i),
        port: Boolean(burg.port),
        junction: Object.keys(pack.cells?.routes?.[cell] ?? {}).length,
        border
      };
    });
  if (!systems.length) return null;

  const distances = buildDistances(systems);
  const maxPopulation = Math.max(1, ...systems.map(system => system.population));
  const alert = Math.min(1, (state.alert ?? 1) / 20);

  const surveyed = systems
    .map(system => {
      const population = system.population / maxPopulation;
      const development = system.development / 100;
      const junction = Math.min(1, system.junction / JUNCTION_FULL);
      const value =
        0.3 * population +
        0.2 * development +
        0.2 * (system.capital ? 1 : 0) +
        0.15 * (system.port ? 1 : 0) +
        0.15 * junction;
      const threat = (system.border ? 0.7 : 0.1) + 0.3 * alert;
      const centrality = distances.centrality.get(system.id) ?? 0;
      const command = 0.45 * value + 0.35 * centrality + 0.2 * (system.capital ? 1 : 0);
      return { ...system, threat, value, command };
    })
    .sort((a, b) => a.id - b.id);
  return { systems: surveyed, distances };
}

/** Every living system of a state, scored for force planning. */
export function surveyStateSystems(stateId: number): SurveyedSystem[] {
  return surveyState(stateId)?.systems ?? [];
}

/** Partition a state's systems into commands, each with a command system. */
export function planStateTheaters(stateId: number, survey?: SurveyedState | null): Theater[] {
  const surveyed = survey ?? surveyState(stateId);
  const state = pack?.states?.[stateId];
  if (!surveyed?.systems.length || !state) return [];
  const { systems, distances } = surveyed;

  const count = Math.min(MAX_THEATERS, Math.max(1, Math.ceil(systems.length / THEATER_SYSTEMS)));
  const seeds = chooseSeeds(systems, count, distances);
  const groups: SurveyedSystem[][] = seeds.map(() => []);

  for (const system of systems) {
    let chosen = 0;
    let best = Number.POSITIVE_INFINITY;
    for (let index = 0; index < seeds.length; index++) {
      const seed = seeds[index];
      const provincePenalty = system.province && seed.province && system.province !== seed.province ? 0.25 : 0;
      const distance = distances.between(system, seed) + provincePenalty;
      if (distance < best) {
        chosen = index;
        best = distance;
      }
    }
    groups[chosen].push(system);
  }

  const theaters = groups
    .filter(group => group.length)
    .map(group => {
      const hq = group.reduce((best, system) =>
        system.command > best.command || (system.command === best.command && system.id < best.id) ? system : best
      );
      return {
        i: 0,
        state: stateId,
        name: "",
        systemIds: group.map(system => system.id).sort((a, b) => a - b),
        hqSystem: hq.id,
        fleetIds: [],
        armyIds: [],
        garrisonIds: []
      };
    })
    .sort((a, b) => commandOf(b.hqSystem, systems) - commandOf(a.hqSystem, systems) || a.hqSystem - b.hqSystem);

  theaters.forEach((theater, index) => {
    theater.i = index;
    theater.name = `${state.name} Theater ${index + 1}`;
  });
  return theaters;
}

/** Write the planned commands onto the state; returns them. */
export function writeStateTheaters(stateId: number): Theater[] {
  const theaters = planStateTheaters(stateId);
  const state = pack?.states?.[stateId];
  if (state) state.theaters = theaters;
  return theaters;
}

/** A formation's leaf component ids, depth-first. */
export function formationComponentIds(formation: Formation, formations: Formation[]): number[] {
  const byId = new Map(formations.map(candidate => [candidate.i, candidate]));
  const ids = new Set<number>(formation.regimentIds);
  const visit = (current: Formation) => {
    for (const childId of current.childIds) {
      const child = byId.get(childId);
      if (!child) continue;
      for (const id of child.regimentIds) ids.add(id);
      visit(child);
    }
  };
  visit(formation);
  return [...ids];
}

/** Troops across a formation's descendants; components are the flat `state.military` list. */
export function formationTroops(
  formation: Formation,
  formations: Formation[],
  military: readonly { i: number; a: number }[]
): number {
  const byId = new Map(military.map(regiment => [regiment.i, regiment]));
  return formationComponentIds(formation, formations).reduce((total, id) => total + (byId.get(id)?.a ?? 0), 0);
}

/** Top-level map tokens: fleets and armies, including the capital reserve. */
export function topLevelFormations(state: { formations?: Formation[] }): Formation[] {
  return (state.formations ?? []).filter(
    formation => formation.parent === undefined && (formation.echelon === "fleet" || formation.echelon === "army")
  );
}

/** Move a formation and its descendants to a system, grounding its components there. */
export function stationFormation(stateId: number, formationId: number, systemId: number): void {
  const state = pack.states?.[stateId];
  const formation = state?.formations?.find(candidate => candidate.i === formationId);
  if (!stateId || !state?.i || state.removed || !formation)
    throw new Error(`Formation ${stateId}-${formationId} does not exist`);
  const system = pack.burgs?.[systemId];
  if (!system?.i || system.removed) throw new Error(`System ${systemId} does not exist`);
  const formations = state.formations ?? [];

  const station = (target: Formation) => {
    target.stationSystem = systemId;
    for (const childId of target.childIds) {
      const child = formations.find(candidate => candidate.i === childId);
      if (child) station(child);
    }
  };
  station(formation);

  for (const id of formationComponentIds(formation, formations)) {
    const regiment = state.military?.find(candidate => candidate.i === id);
    if (!regiment) continue;
    regiment.cell = system.cell;
    regiment.x = system.x;
    regiment.y = system.y;
    regiment.bx = system.x;
    regiment.by = system.y;
  }

  let top = formation;
  for (let guard = 0; top.parent !== undefined && guard < 16; guard++) {
    const parent = formations.find(candidate => candidate.i === top.parent);
    if (!parent) break;
    top = parent;
  }
  const atHome = top.stationSystem === top.homeSystem;
  top.posture = atHome ? (top.role === "reserve" ? "reserve" : "home") : patrolPosture(top.role);
  top.deploySystem = atHome ? undefined : top.stationSystem;
  top.since = 0;
}

/** Change a formation's homeport; a formation stationed at home moves with it. */
export function setFormationHomeport(stateId: number, formationId: number, systemId: number): void {
  const state = pack.states?.[stateId];
  const formation = state?.formations?.find(candidate => candidate.i === formationId);
  if (!stateId || !state?.i || state.removed || !formation)
    throw new Error(`Formation ${stateId}-${formationId} does not exist`);
  const system = pack.burgs?.[systemId];
  if (!system?.i || system.removed) throw new Error(`System ${systemId} does not exist`);
  const formations = state.formations ?? [];
  const atHome = formation.stationSystem === formation.homeSystem;

  const apply = (target: Formation) => {
    target.homeSystem = systemId;
    for (const childId of target.childIds) {
      const child = formations.find(candidate => candidate.i === childId);
      if (child) apply(child);
    }
  };
  apply(formation);
  if (atHome) stationFormation(stateId, formationId, systemId);
}

export interface FormationToken {
  i: number;
  name: string;
  a: number;
  n: number;
  x: number;
  y: number;
  icon: string;
  state: number;
  formation: true;
  hidden?: boolean;
  angle?: number;
}

/** One map token per fleet/army, placed at its station with a ring offset for shared stations. */
export function formationTokens(state: {
  i: number;
  formations?: Formation[];
  military?: readonly { i: number; a: number; x: number; y: number; n?: number }[];
}): FormationToken[] {
  const formations = state.formations ?? [];
  const military = state.military ?? [];
  const byId = new Map(military.map(regiment => [regiment.i, regiment]));
  const fleets = topLevelFormations(state);
  const byStation = new Map<number, Formation[]>();
  for (const formation of fleets) {
    const list = byStation.get(formation.stationSystem);
    if (list) list.push(formation);
    else byStation.set(formation.stationSystem, [formation]);
  }

  const tokens: FormationToken[] = [];
  for (const formation of fleets) {
    const components = formationComponentIds(formation, formations);
    if (!components.length) continue;
    const troops = components.reduce((total, id) => total + (byId.get(id)?.a ?? 0), 0);
    const first = components.map(id => byId.get(id)).find(Boolean);
    const station = pack?.burgs?.[formation.stationSystem];
    // Follow the first live component so a marching or patrolling formation keeps its token.
    const x = first?.x ?? station?.x;
    const y = first?.y ?? station?.y;
    if (x === undefined || y === undefined) continue;

    const siblings = byStation.get(formation.stationSystem) ?? [];
    const index = siblings.indexOf(formation);
    const angle = siblings.length > 1 ? (index / siblings.length) * 2 * Math.PI : 0;
    const offset = siblings.length > 1 ? 8 : 0;
    tokens.push({
      i: formation.i,
      name: formation.name,
      a: troops,
      n: formation.echelon === "fleet" ? 1 : 0,
      x: x + Math.cos(angle) * offset,
      y: y + Math.sin(angle) * offset,
      icon: formation.icon,
      state: state.i,
      formation: true
    });
  }
  return tokens;
}

/** A capital first, then the systems farthest from the chosen commands. */
function chooseSeeds(systems: SurveyedSystem[], count: number, distances: Distances): SurveyedSystem[] {
  const byCommand = [...systems].sort((a, b) => b.command - a.command || a.id - b.id);
  const seeds: SurveyedSystem[] = [systems.find(system => system.capital) ?? byCommand[0]];

  while (seeds.length < count && seeds.length < systems.length) {
    let best: SurveyedSystem | undefined;
    let farthest = -1;
    for (const system of systems) {
      if (seeds.some(seed => seed.id === system.id)) continue;
      const nearest = Math.min(...seeds.map(seed => distances.between(system, seed)));
      if (
        nearest > farthest ||
        (nearest === farthest &&
          (!best || system.command > best.command || (system.command === best.command && system.id < best.id)))
      ) {
        best = system;
        farthest = nearest;
      }
    }
    if (!best) break;
    seeds.push(best);
  }
  return seeds;
}

function commandOf(systemId: number, systems: SurveyedSystem[]): number {
  return systems.find(system => system.id === systemId)?.command ?? 0;
}

/**
 * Route-hop distances when every system is reachable by hyperlane; Euclidean otherwise. Mixing both
 * in one partition would make command areas meaningless.
 */
/** Hyperlane neighbours by cell, built once per distance pass rather than per BFS. */
function routeAdjacency(): Map<number, number[]> {
  const routes = pack.cells?.routes;
  if (!routes) return new Map();
  const adjacency = new Map<number, number[]>();
  for (const [cell, neighbors] of Object.entries(routes)) {
    adjacency.set(Number(cell), Object.keys(neighbors ?? {}).map(Number));
  }
  return adjacency;
}

function buildDistances(systems: Located[]): Distances {
  const adjacency = routeAdjacency();
  const routeMaps = new Map<number, Map<number, number>>();
  const reachable = (cell: number): Map<number, number> => {
    let map = routeMaps.get(cell);
    if (!map) {
      map = routeDistances(cell, adjacency);
      routeMaps.set(cell, map);
    }
    return map;
  };
  const first = reachable(systems[0].cell);
  const onRoutes = systems.every(system => first.has(system.cell));
  const between = onRoutes
    ? (a: Located, b: Located) => reachable(a.cell).get(b.cell) ?? Number.POSITIVE_INFINITY
    : (a: Located, b: Located) => Math.hypot(a.x - b.x, a.y - b.y);

  const averages = new Map<number, number>();
  for (const system of systems) {
    let total = 0;
    for (const other of systems) if (other.id !== system.id) total += between(system, other);
    averages.set(system.id, systems.length > 1 ? total / (systems.length - 1) : 0);
  }
  const values = [...averages.values()];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const centrality = new Map<number, number>();
  for (const [id, average] of averages) centrality.set(id, max > min ? 1 - (average - min) / (max - min) : 1);

  return { between, centrality };
}

/** Breadth-first hop counts over the hyperlane graph from one cell. */
function routeDistances(startCell: number, adjacency = routeAdjacency()): Map<number, number> {
  const distances = new Map<number, number>([[startCell, 0]]);
  if (!adjacency.size) return distances;

  const queue = [startCell];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    for (const id of adjacency.get(cell) ?? []) {
      if (distances.has(id)) continue;
      distances.set(id, (distances.get(cell) ?? 0) + 1);
      queue.push(id);
    }
  }
  return distances;
}
