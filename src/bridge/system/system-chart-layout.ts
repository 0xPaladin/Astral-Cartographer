import type { CelestialBody } from "@/model/system/solar-system";
import type { PackedGraph } from "@/types/packed-graph";
import { bodyRadiusEarth, bodySwatchColor, starColor } from "./system-look";
import type { SystemModel } from "./system-model";
import { bodySceneRadius, orbitSceneRadius } from "./system-scale";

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

/** One drawn world: a planet or a claimed moon, at its fixed-spread chart position. */
export interface ChartWorld {
  bodyId: string;
  name: string;
  kind: "planet" | "moon";
  x: number;
  y: number;
  radius: number;
  color: string;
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

/** A dependency or descent tie between two worlds' rings. */
export interface ChartTie {
  id: string;
  kind: "patronage" | "lineage";
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** bow control point, pulled away from the star so ties clear the rings */
  ctrl: { x: number; y: number };
  color: string;
  tip: string;
}

/** A delta-V lane between two settled worlds, curved away from the star. */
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

/** An asteroid belt on the chart: a dotted annulus with claim arcs along it. */
export interface ChartBelt {
  id: string;
  name: string;
  inner: number;
  outer: number;
  claims: ChartClaim[];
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
  star: { name: string; spectral: string; color: string; radius: number };
  /** habitable-zone band and snow line, scene units; null without a star luminosity */
  zones: { inner: number; outer: number; snow: number } | null;
  auTicks: Array<{ at: number; label: string }>;
  worlds: ChartWorld[];
  moons: ChartWorld[];
  moonCounts: ChartMoonCount[];
  belts: ChartBelt[];
  portals: ChartPortal[];
  ties: ChartTie[];
  lanes: ChartLane[];
  legend: ChartLegendEntry[];
  maxRadius: number;
}

const MOON_GAP = 2.7;
const MOON_STEP = 1.9;
const AU_TICKS = [0.1, 0.5, 1, 2, 5, 10, 20, 40, 60];

/** The ring a planet sits on: the same log compression the orrery uses. */
export const chartOrbitRadius = (orbitAU: number): number => orbitSceneRadius(orbitAU);

/** The chart angle of planet `index` in orbit order: an even spread, fixed whatever the clock says. */
export const chartAngle = (index: number, count: number): number => -Math.PI / 2 + (index * Math.PI * 2) / count;

/** An SVG arc for one ring segment; a full sweep becomes two arcs so the path stays closed. */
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

function chartWorldFor(
  body: CelestialBody,
  model: SystemModel,
  packs: Map<string, PackedGraph>,
  radius: number,
  x: number,
  y: number,
  isCore: boolean
): ChartWorld {
  const pack = packs.get(body.id);
  const plan = planShares(model, body.id);
  const claims = pack ? claimsFromPack(pack) : plan.claims;
  const cultures = pack ? culturesFromPack(pack) : plan.cultures;
  return {
    bodyId: body.id,
    name: body.name,
    kind: body.kind,
    x,
    y,
    radius,
    color: bodySwatchColor(body),
    mapped: Boolean(pack),
    isCore,
    claims,
    cultures
  };
}

/** The mid angle of one arc on a world's ring, in the same accumulation order the stage draws. */
function arcMidAngle(
  world: ChartWorld,
  id: string,
  ring: "claims" | "cultures",
  match: (entry: { id: string }) => boolean = entry => entry.id === id
): number | null {
  const list = ring === "claims" ? world.claims : world.cultures;
  let angle = -Math.PI / 2;
  for (const entry of list) {
    const sweep = entry.share * Math.PI * 2;
    if (match(entry)) return angle + sweep / 2;
    angle += sweep;
  }
  return null;
}

function ringPoint(world: ChartWorld, radius: number, angle: number): { x: number; y: number } {
  return { x: world.x + radius * Math.cos(angle), y: world.y + radius * Math.sin(angle) };
}

/** Patronage: one tie per holding back to the patron's arc on its own world. */
function buildTies(worlds: ChartWorld[]): ChartTie[] {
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
      const bow = Math.hypot(to.x - from.x, to.y - from.y) * 0.22;
      const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
      const len = Math.hypot(mid.x, mid.y) || 1;
      ties.push({
        id: `tie-patron-${world.bodyId}-${claim.id}`,
        kind: "patronage",
        from,
        to,
        ctrl: { x: mid.x + (mid.x / len) * bow, y: mid.y + (mid.y / len) * bow },
        color: claim.color,
        tip: `${claim.name} — chartered from ${origin.name}`
      });
    }
  }
  return ties;
}

/** Lineage: one dotted tie per parent culture, from the parent's arc to its child's. */
function buildLineage(worlds: ChartWorld[], model: SystemModel): ChartTie[] {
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
      const childRadius = childWorld.radius + 0.18;
      const parentRadius = parentWorld.radius + 0.18;
      const childAngle =
        arcMidAngle(childWorld, culture.id, "cultures") ??
        Math.atan2(childWorld.y - parentWorld.y, childWorld.x - parentWorld.x);
      const parentAngle =
        arcMidAngle(parentWorld, parentId, "cultures") ??
        Math.atan2(parentWorld.y - childWorld.y, parentWorld.x - childWorld.x);
      const from = ringPoint(parentWorld, parentRadius, parentAngle);
      const to = ringPoint(childWorld, childRadius, childAngle);
      const bow = Math.hypot(to.x - from.x, to.y - from.y) * 0.22;
      const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
      const len = Math.hypot(mid.x, mid.y) || 1;
      ties.push({
        id: `tie-lineage-${culture.id}-${parentId}`,
        kind: "lineage",
        from,
        to,
        ctrl: { x: mid.x + (mid.x / len) * bow, y: mid.y + (mid.y / len) * bow },
        color: parent.color,
        tip: culture.dialectNote ?? `${culture.name} — diverged from ${parent.name}`
      });
    }
  }
  return ties;
}

/** Delta-V lanes between the settled worlds, curved away from the star. */
function buildLanes(model: SystemModel, worlds: ChartWorld[]): ChartLane[] {
  const byId = new Map(worlds.map(world => [world.bodyId, world]));
  const lanes: ChartLane[] = [];
  for (const route of model.routes ?? []) {
    const from = byId.get(route.fromBodyId);
    const to = byId.get(route.toBodyId);
    if (!from || !to || from === to) continue;
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const len = Math.hypot(mid.x, mid.y) || 1;
    const bow = Math.hypot(to.x - from.x, to.y - from.y) * 0.16;
    lanes.push({
      id: route.id,
      kind: route.kind,
      fromBodyId: route.fromBodyId,
      toBodyId: route.toBodyId,
      from: { x: from.x, y: from.y },
      to: { x: to.x, y: to.y },
      ctrl: { x: mid.x + (mid.x / len) * bow, y: mid.y + (mid.y / len) * bow },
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

/** The chart's fixed-spread layout: orbits on the orrery's log curve, positions independent of the clock. */
export function buildChartLayout(model: SystemModel, packs: Map<string, PackedGraph> = new Map()): ChartLayout {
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
        inner: chartOrbitRadius(0.95 * Math.sqrt(luminosity)),
        outer: chartOrbitRadius(1.37 * Math.sqrt(luminosity)),
        snow: chartOrbitRadius(2.7 * Math.sqrt(luminosity))
      }
    : null;

  const planets = model.bodies
    .filter(body => body.kind === "planet")
    .sort((a, b) => a.orbit.semiMajorAxisAU - b.orbit.semiMajorAxisAU);
  const worlds: ChartWorld[] = planets.map((body, index) => {
    const orbitRadius = chartOrbitRadius(body.orbit.semiMajorAxisAU);
    const angle = chartAngle(index, planets.length);
    const radius = bodySceneRadius(bodyRadiusEarth(body));
    return chartWorldFor(
      body,
      model,
      packs,
      radius,
      orbitRadius * Math.cos(angle),
      orbitRadius * Math.sin(angle),
      model.society?.cores.includes(body.id) ?? body.id === model.homeworldId
    );
  });

  const moons: ChartWorld[] = [];
  const worldByBody = new Map(worlds.map(world => [world.bodyId, world]));
  for (const body of model.bodies) {
    if (body.kind !== "moon") continue;
    const parent = body.parentId ? worldByBody.get(body.parentId) : undefined;
    if (!parent) continue;
    const pack = packs.get(body.id);
    const claimed = pack ? claimsFromPack(pack).length > 0 : planShares(model, body.id).claims.length > 0;
    if (!claimed) continue;
    const drawn = moons.filter(moon => isMoonOf(moon, parent.bodyId)).length;
    const outward = Math.hypot(parent.x, parent.y) || 1;
    const at = MOON_GAP + drawn * MOON_STEP;
    moons.push(
      chartWorldFor(
        body,
        model,
        packs,
        bodySceneRadius(bodyRadiusEarth(body)) * 0.8,
        parent.x + (parent.x / outward) * at,
        parent.y + (parent.y / outward) * at,
        model.society?.cores.includes(body.id) ?? false
      )
    );
  }
  // collapse each parent's unclaimed moons into one count beside the last drawn moon
  const countsByParent = new Map<string, number>();
  for (const body of model.bodies) {
    if (body.kind !== "moon") continue;
    const pack = packs.get(body.id);
    const claimed = pack ? claimsFromPack(pack).length > 0 : planShares(model, body.id).claims.length > 0;
    if (claimed) continue;
    const parent = body.parentId ?? "";
    countsByParent.set(parent, (countsByParent.get(parent) ?? 0) + 1);
  }
  const collapsed = [...countsByParent.entries()]
    .filter(([, count]) => count > 0)
    .map(([parentId, count]) => {
      const parent = worldByBody.get(parentId);
      if (!parent) return { x: 0, y: 0, count };
      const drawn = moons.filter(moon => isMoonOf(moon, parentId)).length;
      const outward = Math.hypot(parent.x, parent.y) || 1;
      const at = MOON_GAP + drawn * MOON_STEP + 1.1;
      return { x: parent.x + (parent.x / outward) * at, y: parent.y + (parent.y / outward) * at, count };
    });

  const maxOrbit = worlds.reduce((max, world) => Math.max(max, Math.hypot(world.x, world.y)), star.radius);
  const chartBelts: ChartBelt[] = (model.belts ?? []).map(belt => {
    const cultureById = new Map((model.society?.cultures ?? []).map(cult => [cult.id, cult]));
    const claims: ChartClaim[] = (model.society?.belts?.[belt.id]?.polities ?? [])
      .map(polity => {
        const culture = cultureById.get(polity.cultureId);
        return {
          id: polity.id,
          cultureId: polity.cultureId,
          name: culture?.name ?? polity.name,
          color: polity.color,
          share: polity.share,
          kind: polity.kind,
          originBodyId: polity.originBodyId
        };
      })
      .sort((a, b) => b.share - a.share);
    return {
      id: belt.id,
      name: belt.name,
      inner: chartOrbitRadius(belt.innerAU),
      outer: chartOrbitRadius(belt.outerAU),
      claims
    };
  });
  const maxRadius = Math.max(maxOrbit, zones?.snow ?? 0, zones?.outer ?? 0, ...chartBelts.map(belt => belt.outer)) + 6;
  const allWorlds = [...worlds, ...moons];
  const worldById = new Map(allWorlds.map(world => [world.bodyId, world]));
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

  return {
    star,
    zones,
    auTicks: AU_TICKS.filter(at => chartOrbitRadius(at) <= maxOrbit * 1.2).map(at => ({
      at: chartOrbitRadius(at),
      label: `${at} AU`
    })),
    worlds,
    moons,
    moonCounts: collapsed,
    belts: chartBelts,
    portals,
    ties: [...buildTies(allWorlds), ...buildLineage(allWorlds, model)],
    lanes: buildLanes(model, worlds),
    legend: buildLegend(model),
    maxRadius
  };
}

function isMoonOf(world: ChartWorld, parentId: string): boolean {
  return world.bodyId.startsWith(`${parentId}-moon-`);
}
