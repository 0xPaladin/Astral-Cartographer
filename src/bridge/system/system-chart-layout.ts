import type { CelestialBody } from "@/model/system/solar-system";
import type { PackedGraph } from "@/types/packed-graph";
import { bodyRadiusEarth, bodySwatchColor, starColor } from "./system-look";
import type { SystemModel } from "./system-model";
import { bodySceneRadius, orbitSceneRadius } from "./system-scale";

export type ChartOrientation = "horizontal" | "vertical";

export interface ChartToggles {
  claims: boolean;
  cultures: boolean;
  patronage: boolean;
  lineage: boolean;
  lanes: boolean;
  portals: boolean;
  moons: boolean;
  orbits: boolean;
  zones: boolean;
  labels: boolean;
}

export const DEFAULT_CHART_TOGGLES: ChartToggles = {
  claims: true,
  cultures: false,
  patronage: true,
  lineage: false,
  lanes: true,
  portals: true,
  moons: true,
  orbits: true,
  zones: true,
  labels: true
};

export interface ChartShare {
  id: string;
  name: string;
  color: string;
  share: number;
}

export interface ChartClaim extends ChartShare {
  kind: string;
  originBodyId?: string;
  /** the bloc whose polity this arc is, so patron ties can find the patron's own arc */
  cultureId: string;
}

/** One drawn world: a planet or a claimed moon, at its position along the log-distance axis. */
export interface ChartWorld {
  bodyId: string;
  name: string;
  kind: "planet" | "moon";
  x: number;
  y: number;
  /** the world's distance along the axis (log orbit radius), scene units */
  along: number;
  radius: number;
  color: string;
  /** which side of the axis the world sits on: +1 above (horizontal) or right (vertical) */
  side: 1 | -1;
  mapped: boolean;
  isCore: boolean;
  claims: ChartClaim[];
  cultures: ChartShare[];
}

export interface ChartMoonCount {
  x: number;
  y: number;
  count: number;
}

/** An asteroid belt: a band along the axis between the two log radii, claims as length segments. */
export interface ChartBelt {
  id: string;
  name: string;
  start: number;
  end: number;
  halfHeight: number;
  claims: Array<ChartClaim & { from: number; to: number }>;
}

/** A dependency or descent tie between two worlds. */
export interface ChartTie {
  id: string;
  kind: "patronage" | "lineage";
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** bow control point, pushed to the from-world's side of the axis */
  ctrl: { x: number; y: number };
  color: string;
  tip: string;
}

/** A delta-V lane between two settled worlds. */
export interface ChartLane {
  id: string;
  kind: "trunk" | "feeder";
  fromBodyId: string;
  toBodyId: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  ctrl: { x: number; y: number };
  deltaVMs: number;
  transferDays: number;
  synodicDays: number;
}

/** One major power for the chart legend: its seat and every holding elsewhere. */
export interface ChartLegendEntry {
  cultureId: string;
  name: string;
  color: string;
  seat: string;
  seatShare: number;
  holdings: Array<{ bodyId: string; name: string; share: number; kind: string }>;
}

/** A hand-placed portal chord between two worlds. */
export interface ChartPortal {
  id: string;
  name: string;
  fromBodyId: string;
  toBodyId: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
}

export interface ChartLayout {
  /** how the axis runs: horizontal is left-to-right with the sun at the left, vertical is bottom-up */
  orientation: ChartOrientation;
  star: { name: string; spectral: string; color: string; radius: number; x: number; y: number };
  /** habitable-zone band and snow-line position along the axis, scene units; null without a luminosity */
  zones: { habitableStart: number; habitableEnd: number; snow: number } | null;
  auTicks: Array<{ at: number; label: string }>;
  worlds: ChartWorld[];
  moons: ChartWorld[];
  moonCounts: ChartMoonCount[];
  belts: ChartBelt[];
  portals: ChartPortal[];
  ties: ChartTie[];
  lanes: ChartLane[];
  legend: ChartLegendEntry[];
  maxD: number;
}

const AXIS_PERP = 2.9; // how far a world sits off the axis, alternating sides
const BELT_HALF = 3.2; // the belt band's half height across the axis
const MOON_GAP = 1.5;
const MOON_STEP = 1.7;
const AU_TICKS = [0.1, 0.5, 1, 2, 5, 10, 20, 40, 60];

/** The axis distance of a world: the same log compression the orrery uses. */
export const chartOrbitRadius = (orbitAU: number): number => orbitSceneRadius(orbitAU);

/** An SVG arc for one claim ring around a world disc; a full sweep becomes two arcs. */
export function ringArc(cx: number, cy: number, radius: number, startAngle: number, sweep: number): string {
  const full = Math.min(Math.max(sweep, 1e-4), Math.PI * 2) >= Math.PI * 2 - 1e-3;
  const sx = cx + radius * Math.cos(startAngle);
  const sy = cy + radius * Math.sin(startAngle);
  const r = radius.toFixed(2);
  if (full) {
    const mx = (cx + radius * Math.cos(startAngle + Math.PI)).toFixed(2);
    const my = (cy + radius * Math.sin(startAngle + Math.PI)).toFixed(2);
    return `M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${r} ${r} 0 1 1 ${mx} ${my} A ${r} ${r} 0 1 1 ${sx.toFixed(2)} ${sy.toFixed(2)}`;
  }
  const ex = cx + radius * Math.cos(startAngle + sweep);
  const ey = cy + radius * Math.sin(startAngle + sweep);
  const large = sweep > Math.PI ? 1 : 0;
  return `M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${ex.toFixed(2)} ${ey.toFixed(2)}`;
}

/** Real-map claims: land area per state over all land area; the neutral remainder stays unclaimed. */
export function claimsFromPack(pack: PackedGraph): ChartClaim[] {
  const cells = pack.cells;
  if (!cells?.h || !cells.state || !cells.area) return [];
  const areas = new Map<number, number>();
  let land = 0;
  for (let cell = 0; cell < cells.h.length; cell++) {
    if ((cells.h[cell] ?? 0) < 20) continue;
    const area = cells.area[cell] ?? 0;
    land += area;
    const state = cells.state[cell] ?? 0;
    if (state > 0) areas.set(state, (areas.get(state) ?? 0) + area);
  }
  if (land <= 0) return [];
  const states = pack.states ?? [];
  return [...areas.entries()]
    .map(([id, area]) => ({
      id: `state-${id}`,
      cultureId: `state-${id}`,
      name: states[id]?.name ?? `State ${id}`,
      color: states[id]?.color ?? "#94a3b8",
      share: area / land,
      kind: states[id]?.formName ?? "State"
    }))
    .sort((a, b) => b.share - a.share);
}

/** Real-map cultures: land area per culture over all land area. */
export function culturesFromPack(pack: PackedGraph): ChartShare[] {
  const cells = pack.cells;
  if (!cells?.h || !cells.culture || !cells.area) return [];
  const areas = new Map<number, number>();
  let land = 0;
  for (let cell = 0; cell < cells.h.length; cell++) {
    if ((cells.h[cell] ?? 0) < 20) continue;
    const area = cells.area[cell] ?? 0;
    land += area;
    const culture = cells.culture[cell] ?? 0;
    if (culture > 0) areas.set(culture, (areas.get(culture) ?? 0) + area);
  }
  if (land <= 0) return [];
  const cultures = pack.cultures ?? [];
  return [...areas.entries()]
    .map(([id, area]) => ({
      id: `culture-${id}`,
      name: cultures[id]?.name ?? `Culture ${id}`,
      color: cultures[id]?.color ?? "#94a3b8",
      share: area / land
    }))
    .sort((a, b) => b.share - a.share);
}

function planShares(model: SystemModel, bodyId: string): { claims: ChartClaim[]; cultures: ChartShare[] } {
  const society = model.society;
  const body = society?.bodies[bodyId];
  const byId = new Map((society?.cultures ?? []).map(cult => [cult.id, cult]));
  const claims: ChartClaim[] = (body?.polities ?? []).map(polity => ({
    id: polity.id,
    cultureId: polity.cultureId,
    name: polity.name,
    color: polity.color,
    share: polity.share,
    kind: polity.kind,
    originBodyId: polity.originBodyId
  }));
  const cultures: ChartShare[] = (body?.cultures ?? []).map(shareEntry => {
    const culture = byId.get(shareEntry.cultureId);
    return {
      id: shareEntry.cultureId,
      name: culture?.name ?? shareEntry.cultureId,
      color: culture?.color ?? "#94a3b8",
      share: shareEntry.share
    };
  });
  return { claims, cultures };
}

/** A point at `along` on the axis, pushed `side * across` perpendicular to it. */
export function axisPoint(orientation: ChartOrientation, along: number, across: number, side: 1 | -1 = 1) {
  return orientation === "horizontal" ? { x: along, y: side * across } : { x: side * across, y: -along };
}

/** How far chart bands (belts, zones, AU labels) reach across the axis. */
export const CHART_AXIS_HALF = 4.8;

function chartWorldFor(
  body: CelestialBody,
  model: SystemModel,
  packs: Map<string, PackedGraph>,
  radius: number,
  orientation: ChartOrientation,
  along: number,
  side: 1 | -1,
  isCore: boolean
): ChartWorld {
  const pack = packs.get(body.id);
  const plan = planShares(model, body.id);
  const claims = pack ? claimsFromPack(pack) : plan.claims;
  const cultures = pack ? culturesFromPack(pack) : plan.cultures;
  const position = axisPoint(orientation, along, AXIS_PERP, side);
  return {
    bodyId: body.id,
    name: body.name,
    kind: body.kind,
    x: position.x,
    y: position.y,
    along,
    radius,
    color: bodySwatchColor(body),
    side,
    mapped: Boolean(pack),
    isCore,
    claims,
    cultures
  };
}

/** The mid angle of one arc on a world's claim/culture ring, in the stage's draw order. */
function arcMidAngle(world: ChartWorld, id: string, ring: "claims" | "cultures"): number | null {
  const list = ring === "claims" ? world.claims : world.cultures;
  let angle = -Math.PI / 2;
  for (const entry of list) {
    const sweep = entry.share * Math.PI * 2;
    if (entry.id === id) return angle + sweep / 2;
    angle += sweep;
  }
  return null;
}

function ringPoint(world: ChartWorld, radius: number, angle: number): { x: number; y: number } {
  return { x: world.x + radius * Math.cos(angle), y: world.y + radius * Math.sin(angle) };
}

function bowControl(
  from: { x: number; y: number },
  to: { x: number; y: number },
  orientation: ChartOrientation,
  side: 1 | -1
) {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const bow = Math.hypot(to.x - from.x, to.y - from.y) * 0.22;
  const normal = orientation === "horizontal" ? { x: 0, y: 1 } : { x: 1, y: 0 };
  return { x: mid.x + normal.x * bow * side, y: mid.y + normal.y * bow * side };
}

/** Patronage: one tie per holding back to the patron's own world. */
function buildTies(worlds: ChartWorld[], orientation: ChartOrientation): ChartTie[] {
  const ties: ChartTie[] = [];
  const byId = new Map(worlds.map(world => [world.bodyId, world]));
  for (const world of worlds) {
    for (const claim of world.claims) {
      if (!claim.originBodyId || claim.originBodyId === world.bodyId) continue;
      const origin = byId.get(claim.originBodyId);
      if (!origin) continue;
      const ringRadius = world.radius + 0.55;
      const toAngle =
        arcMidAngle(world, claim.cultureId, "claims") ?? Math.atan2(world.y - origin.y, world.x - origin.x);
      const fromAngle =
        arcMidAngle(origin, claim.cultureId, "claims") ?? Math.atan2(world.y - origin.y, world.x - origin.x);
      const from = ringPoint(origin, origin.radius + 0.55, fromAngle);
      const to = ringPoint(world, ringRadius, toAngle);
      ties.push({
        id: `tie-patron-${world.bodyId}-${claim.id}`,
        kind: "patronage",
        from,
        to,
        ctrl: bowControl(from, to, orientation, origin.side),
        color: claim.color,
        tip: `${claim.name} — chartered from ${origin.name}`
      });
    }
  }
  return ties;
}

/** Lineage: one dotted tie per parent culture, from the parent's world to its child's. */
function buildLineage(worlds: ChartWorld[], model: SystemModel, orientation: ChartOrientation): ChartTie[] {
  const ties: ChartTie[] = [];
  const byId = new Map(worlds.map(world => [world.bodyId, world]));
  const cultureById = new Map((model.society?.cultures ?? []).map(cult => [cult.id, cult]));
  for (const culture of model.society?.cultures ?? []) {
    const childWorld = byId.get(culture.homeBodyId);
    if (!childWorld) continue;
    const parents = [culture.parentCultureId, culture.coParentCultureId].filter((id): id is string => Boolean(id));
    for (const parentId of parents) {
      const parent = cultureById.get(parentId);
      if (!parent || parent.homeBodyId === culture.homeBodyId) continue;
      const parentWorld = byId.get(parent.homeBodyId);
      if (!parentWorld) continue;
      const childAngle =
        arcMidAngle(childWorld, culture.id, "cultures") ??
        Math.atan2(childWorld.y - parentWorld.y, childWorld.x - parentWorld.x);
      const parentAngle =
        arcMidAngle(parentWorld, parentId, "cultures") ??
        Math.atan2(parentWorld.y - childWorld.y, parentWorld.x - childWorld.x);
      const from = ringPoint(parentWorld, parentWorld.radius + 0.18, parentAngle);
      const to = ringPoint(childWorld, childWorld.radius + 0.18, childAngle);
      ties.push({
        id: `tie-lineage-${culture.id}-${parentId}`,
        kind: "lineage",
        from,
        to,
        ctrl: bowControl(from, to, orientation, parentWorld.side),
        color: parent.color,
        tip: culture.dialectNote ?? `${culture.name} — diverged from ${parent.name}`
      });
    }
  }
  return ties;
}

/** Delta-V lanes between the settled worlds. */
function buildLanes(model: SystemModel, worlds: ChartWorld[], orientation: ChartOrientation): ChartLane[] {
  const byId = new Map(worlds.map(world => [world.bodyId, world]));
  const lanes: ChartLane[] = [];
  for (const route of model.routes ?? []) {
    const from = byId.get(route.fromBodyId);
    const to = byId.get(route.toBodyId);
    if (!from || !to || from === to) continue;
    lanes.push({
      id: route.id,
      kind: route.kind,
      fromBodyId: route.fromBodyId,
      toBodyId: route.toBodyId,
      from: { x: from.x, y: from.y },
      to: { x: to.x, y: to.y },
      ctrl: bowControl(from, to, orientation, from.side),
      deltaVMs: route.deltaVMs,
      transferDays: route.transferDays,
      synodicDays: route.synodicDays
    });
  }
  return lanes;
}

/** The major powers: their seat, their share of it, and every holding elsewhere. */
function buildLegend(model: SystemModel): ChartLegendEntry[] {
  const society = model.society;
  if (!society) return [];
  const beltName = (beltId: string) => model.belts?.find(belt => belt.id === beltId)?.name ?? beltId;
  const bodyName = (bodyId: string) => model.bodies.find(body => body.id === bodyId)?.name ?? beltName(bodyId);
  const entries: ChartLegendEntry[] = [];
  for (const culture of society.cultures) {
    // the legend lists the major powers seated on core worlds, not local freeholders
    if (!society.cores.includes(culture.homeBodyId)) continue;
    const seat = society.bodies[culture.homeBodyId];
    if (!seat) continue;
    const seatPolity = seat.polities.find(polity => polity.cultureId === culture.id);
    if (!seatPolity) continue;
    const holdings: ChartLegendEntry["holdings"] = [];
    for (const body of Object.values(society.bodies)) {
      if (body.bodyId === culture.homeBodyId) continue;
      for (const polity of body.polities) {
        if (polity.cultureId === culture.id) {
          holdings.push({
            bodyId: body.bodyId,
            name: bodyName(body.bodyId),
            share: polity.share,
            kind: polity.kind
          });
        }
      }
    }
    for (const belt of Object.values(society.belts ?? {})) {
      for (const polity of belt.polities) {
        if (polity.cultureId === culture.id) {
          holdings.push({
            bodyId: belt.beltId,
            name: beltName(belt.beltId),
            share: polity.share,
            kind: polity.kind
          });
        }
      }
    }
    entries.push({
      cultureId: culture.id,
      name: seatPolity.name,
      color: seatPolity.color,
      seat: bodyName(culture.homeBodyId),
      seatShare: seatPolity.share,
      holdings: holdings.sort((a, b) => b.share - a.share)
    });
  }
  return entries.sort((a, b) => b.seatShare - a.seatShare);
}

/**
 * The chart's layout: a log-distance strip. The worlds run along one axis at their compressed
 * orbit distances, alternating sides of it; the orientation decides whether the axis runs
 * left-to-right (sun half off the left edge) or bottom-up (sun half off the bottom edge).
 */
export function buildChartLayout(
  model: SystemModel,
  packs: Map<string, PackedGraph> = new Map(),
  orientation: ChartOrientation = "horizontal"
): ChartLayout {
  const primary = model.star?.primary;
  const star = {
    name: model.name ?? primary?.name ?? "Primary",
    spectral: primary?.spectral ?? "G",
    color: starColor(primary?.spectral),
    radius: primary ? Math.min(2.6, 1.4 * Math.sqrt(primary.mass)) : 1.6
  };
  const luminosity = primary?.luminosity;
  const zones = luminosity
    ? {
        habitableStart: chartOrbitRadius(0.95 * Math.sqrt(luminosity)),
        habitableEnd: chartOrbitRadius(1.37 * Math.sqrt(luminosity)),
        snow: chartOrbitRadius(2.7 * Math.sqrt(luminosity))
      }
    : null;

  const planets = model.bodies
    .filter(body => body.kind === "planet")
    .sort((a, b) => a.orbit.semiMajorAxisAU - b.orbit.semiMajorAxisAU);
  const worlds: ChartWorld[] = planets.map((body, index) => {
    const along = chartOrbitRadius(body.orbit.semiMajorAxisAU);
    const side: 1 | -1 = index % 2 === 0 ? 1 : -1;
    return chartWorldFor(
      body,
      model,
      packs,
      bodySceneRadius(bodyRadiusEarth(body)),
      orientation,
      along,
      side,
      model.society?.cores.includes(body.id) ?? body.id === model.homeworldId
    );
  });

  const worldByBody = new Map(worlds.map(world => [world.bodyId, world]));
  const moons: ChartWorld[] = [];
  for (const body of model.bodies) {
    if (body.kind !== "moon") continue;
    const parent = body.parentId ? worldByBody.get(body.parentId) : undefined;
    if (!parent) continue;
    const pack = packs.get(body.id);
    const claimed = pack ? claimsFromPack(pack).length > 0 : planShares(model, body.id).claims.length > 0;
    if (!claimed) continue;
    const drawn = moons.filter(moon => isMoonOf(moon, parent.bodyId)).length;
    moons.push(
      chartWorldFor(
        body,
        model,
        packs,
        bodySceneRadius(bodyRadiusEarth(body)) * 0.8,
        orientation,
        parent.along,
        parent.side,
        model.society?.cores.includes(body.id) ?? false
      )
    );
    const last = moons[moons.length - 1]!;
    // stack further out on the parent's side of the axis
    const stack = MOON_GAP + drawn * MOON_STEP;
    if (orientation === "horizontal") last.y = parent.y + parent.side * stack;
    else last.x = parent.x + parent.side * stack;
  }

  const collapsed: ChartMoonCount[] = [];
  const countsByParent = new Map<string, number>();
  for (const body of model.bodies) {
    if (body.kind !== "moon") continue;
    const pack = packs.get(body.id);
    const claimed = pack ? claimsFromPack(pack).length > 0 : planShares(model, body.id).claims.length > 0;
    if (claimed) continue;
    const parent = body.parentId ?? "";
    countsByParent.set(parent, (countsByParent.get(parent) ?? 0) + 1);
  }
  for (const [parentId, count] of countsByParent.entries()) {
    const parent = worldByBody.get(parentId);
    if (!parent) continue;
    const drawn = moons.filter(moon => isMoonOf(moon, parentId)).length;
    const stack = MOON_GAP + drawn * MOON_STEP + 1.2;
    collapsed.push(
      orientation === "horizontal"
        ? { x: parent.x, y: parent.y + parent.side * stack, count }
        : { x: parent.x + parent.side * stack, y: parent.y, count }
    );
  }

  const cultureById = new Map((model.society?.cultures ?? []).map(cult => [cult.id, cult]));
  const belts: ChartBelt[] = (model.belts ?? []).map(belt => {
    const start = chartOrbitRadius(belt.innerAU);
    const end = chartOrbitRadius(belt.outerAU);
    const polities = model.society?.belts?.[belt.id]?.polities ?? [];
    let cursor = start;
    const span = end - start;
    const claims = polities
      .map(polity => {
        const culture = cultureById.get(polity.cultureId);
        const from = cursor;
        const to = cursor + polity.share * span;
        cursor = to;
        return {
          id: polity.id,
          cultureId: polity.cultureId,
          name: culture?.name ?? polity.name,
          color: polity.color,
          share: polity.share,
          kind: polity.kind,
          originBodyId: polity.originBodyId,
          from,
          to
        };
      })
      .sort((a, b) => a.from - b.from);
    return { id: belt.id, name: belt.name, start, end, halfHeight: BELT_HALF, claims };
  });

  const worldById = new Map([...worlds, ...moons].map(world => [world.bodyId, world]));
  const portals: ChartPortal[] = (model.portals ?? [])
    .map(portal => {
      const from = worldById.get(portal.fromBodyId);
      const to = worldById.get(portal.toBodyId);
      if (!from || !to) return null;
      return {
        id: portal.id,
        name: portal.name ?? `${from.name} ↔ ${to.name}`,
        fromBodyId: portal.fromBodyId,
        toBodyId: portal.toBodyId,
        from: { x: from.x, y: from.y },
        to: { x: to.x, y: to.y }
      };
    })
    .filter((portal): portal is ChartPortal => portal !== null);

  const maxD = Math.max(
    ...worlds.map(world => world.along),
    ...belts.map(belt => belt.end),
    zones?.snow ?? 0,
    star.radius,
    20
  );

  return {
    orientation,
    star: { ...star, x: 0, y: 0 },
    zones,
    auTicks: AU_TICKS.filter(at => at <= maxD * 1.15).map(at => ({ at: chartOrbitRadius(at), label: `${at} AU` })),
    worlds,
    moons,
    moonCounts: collapsed,
    belts,
    portals,
    ties: [
      ...buildTies([...worlds, ...moons], orientation),
      ...buildLineage([...worlds, ...moons], model, orientation)
    ],
    lanes: buildLanes(model, worlds, orientation),
    legend: buildLegend(model),
    maxD
  };
}

function isMoonOf(world: ChartWorld, parentId: string): boolean {
  return world.bodyId.startsWith(`${parentId}-moon-`);
}
