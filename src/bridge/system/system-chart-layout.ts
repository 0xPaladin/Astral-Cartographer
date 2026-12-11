import { Delaunay } from "d3";
import type { SectorVessel } from "@/model/astral/sector-vessels";
import type { CelestialBody } from "@/model/system/solar-system";
import type { StructureKind, SystemStructure } from "@/model/system/system-structures";
import type { PackedGraph } from "@/types/packed-graph";
import { createRng } from "@/utils/rng";
import { bodySwatchColor, hasRings, starColor } from "./system-look";
import type { SystemModel } from "./system-model";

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
  factions: boolean;
  characters: boolean;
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
  labels: true,
  factions: true,
  characters: true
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
  /** the bloc whose polity this territory belongs to */
  cultureId: string;
}

type Point = { x: number; y: number };
type Polygon = Point[];

export interface ChartBeltAsteroid {
  id: string;
  polygon: Polygon;
  center: Point;
  radius: number;
  shade: string;
}

export interface ChartBeltRegion {
  id: string;
  polygon: Polygon;
  centroid: Point;
  fill: string;
  asteroids: ChartBeltAsteroid[];
}

/** One territory of the voronoi treemap: a world's cell, a belt band, or a moon's sub-cell. */
export interface ChartCell {
  id: string;
  kind: "world" | "belt";
  polygon: Polygon;
  centroid: Point;
  /** the choropleth fill: the dominant claimant's colour, or neutral for unclaimed space */
  fill: string;
  /** a world cell whose orbit sits inside the habitable zone (green outline on the chart) */
  habitable: boolean;
  world?: ChartWorld;
  belt?: { name: string; claims: ChartClaim[]; regions: ChartBeltRegion[] };
  /** claimed moons, each in its own sub-cell of this cell */
  moonCells: Array<{ polygon: Polygon; centroid: Point; world: ChartWorld }>;
}

/** One drawn world or artificial node: a planet, claimed moon, or structure. */
export interface ChartWorld {
  bodyId: string;
  name: string;
  kind: "planet" | "moon" | StructureKind | "megaship";
  x: number;
  y: number;
  radius: number;
  color: string;
  /** drives the procedural disc art: bands, craters, caps, or structure glyph */
  archetype: string;
  /** gas giants and odd-indexed planets wear rings */
  ringed: boolean;
  mapped: boolean;
  isCore: boolean;
  orbitAU: number;
  unclaimedMoons: number;
  claims: ChartClaim[];
  cultures: ChartShare[];
}

export interface ChartPortal {
  id: string;
  name: string;
  fromBodyId: string;
  toBodyId: string;
  from: Point;
  to: Point;
}

/** A dependency or descent tie between two worlds. */
export interface ChartTie {
  id: string;
  kind: "patronage" | "lineage";
  from: Point;
  to: Point;
  ctrl: Point;
  color: string;
  tip: string;
}

/** A delta-V lane between two settled worlds. */
export interface ChartLane {
  id: string;
  kind: "trunk" | "feeder";
  fromBodyId: string;
  toBodyId: string;
  from: Point;
  to: Point;
  ctrl: Point;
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

export interface ChartLayout {
  /** which edge the sun sits half off: left on a horizontal strip, bottom on a vertical one */
  orientation: ChartOrientation;
  star: { name: string; spectral: string; color: string; radius: number; x: number; y: number };
  /** the voronoi treemap: one territory per world and belt, moon sub-cells nested inside */
  cells: ChartCell[];
  worlds: ChartWorld[];
  moons: ChartWorld[];
  moonCounts: ChartMoonCount[];
  portals: ChartPortal[];
  ties: ChartTie[];
  lanes: ChartLane[];
  legend: ChartLegendEntry[];
}

export interface ChartMoonCount {
  x: number;
  y: number;
  count: number;
}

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

const STRUCTURE_COLORS: Record<StructureKind, string> = {
  station: "#38bdf8",
  orbital: "#22c55e",
  ringworld: "#eab308",
  dyson: "#f59e0b"
};
const VESSEL_COLOR = "#22d3ee";

function planShares(model: SystemModel, nodeId: string): { claims: ChartClaim[]; cultures: ChartShare[] } {
  const society = model.society;
  const node = society?.bodies[nodeId] ?? society?.structures?.[nodeId];
  const byId = new Map((society?.cultures ?? []).map(cult => [cult.id, cult]));
  const claims: ChartClaim[] = (node?.polities ?? []).map(polity => ({
    id: polity.id,
    cultureId: polity.cultureId,
    name: polity.name,
    color: polity.color,
    share: polity.share,
    kind: polity.kind,
    originBodyId: polity.originBodyId
  }));
  const cultures: ChartShare[] = (node?.cultures ?? []).map(shareEntry => {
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

function chartStructureFor(
  structure: SystemStructure,
  model: SystemModel,
  radius: number,
  x: number,
  y: number,
  isCore: boolean,
  orbitAU: number
): ChartWorld {
  const plan = planShares(model, structure.id);
  return {
    bodyId: structure.id,
    name: structure.name,
    kind: structure.kind,
    x,
    y,
    radius,
    color: STRUCTURE_COLORS[structure.kind],
    archetype: structure.kind,
    ringed: false,
    mapped: false,
    isCore,
    orbitAU,
    unclaimedMoons: 0,
    claims: plan.claims,
    cultures: plan.cultures
  };
}

function chartVesselFor(vessel: SectorVessel, radius: number, x: number, y: number, orbitAU: number): ChartWorld {
  return {
    bodyId: vessel.id,
    name: vessel.name,
    kind: "megaship",
    x,
    y,
    radius,
    color: VESSEL_COLOR,
    archetype: vessel.vesselClass,
    ringed: false,
    mapped: false,
    isCore: false,
    orbitAU,
    unclaimedMoons: 0,
    claims: [],
    cultures: []
  };
}

function chartWorldFor(
  body: CelestialBody,
  model: SystemModel,
  packs: Map<string, PackedGraph>,
  radius: number,
  x: number,
  y: number,
  isCore: boolean,
  unclaimedMoons = 0
): ChartWorld {
  const pack = packs.get(body.id);
  const plan = planShares(model, body.id);
  return {
    bodyId: body.id,
    name: body.name,
    kind: body.kind,
    x,
    y,
    radius,
    color: bodySwatchColor(body),
    archetype: String(body.archetype ?? "lunar"),
    ringed: hasRings(body),
    mapped: Boolean(pack),
    isCore,
    orbitAU: body.orbit.semiMajorAxisAU,
    unclaimedMoons,
    claims: pack ? claimsFromPack(pack) : plan.claims,
    cultures: pack ? culturesFromPack(pack) : plan.cultures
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

function ringPoint(world: ChartWorld, radius: number, angle: number): Point {
  return { x: world.x + radius * Math.cos(angle), y: world.y + radius * Math.sin(angle) };
}

/** Bow control point for a quadratic link: pulled off the strip's centre line. */
function bowControl(from: Point, to: Point): Point {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const bow = Math.hypot(to.x - from.x, to.y - from.y) * 0.2;
  return { x: mid.x + bow, y: mid.y - bow * 0.6 };
}

/** Patronage: one tie per holding back to the patron's own world. */
function buildTies(worlds: ChartWorld[]): ChartTie[] {
  const ties: ChartTie[] = [];
  const byId = new Map(worlds.map(world => [world.bodyId, world]));
  for (const world of worlds) {
    for (const claim of world.claims) {
      if (!claim.originBodyId || claim.originBodyId === world.bodyId) continue;
      const origin = byId.get(claim.originBodyId);
      if (!origin) continue;
      const ringRadius = world.radius + 12.5;
      const toAngle =
        arcMidAngle(world, claim.cultureId, "claims") ?? Math.atan2(world.y - origin.y, world.x - origin.x);
      const fromAngle =
        arcMidAngle(origin, claim.cultureId, "claims") ?? Math.atan2(world.y - origin.y, world.x - origin.x);
      const from = ringPoint(origin, origin.radius + 12.5, fromAngle);
      const to = ringPoint(world, ringRadius, toAngle);
      ties.push({
        id: `tie-patron-${world.bodyId}-${claim.id}`,
        kind: "patronage",
        from,
        to,
        ctrl: bowControl(from, to),
        color: claim.color,
        tip: `${claim.name} — chartered from ${origin.name}`
      });
    }
  }
  return ties;
}

/** Lineage: one dotted tie per parent culture, from the parent's world to its child's. */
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
      const childAngle =
        arcMidAngle(childWorld, culture.id, "cultures") ??
        Math.atan2(childWorld.y - parentWorld.y, childWorld.x - parentWorld.x);
      const parentAngle =
        arcMidAngle(parentWorld, parentId, "cultures") ??
        Math.atan2(parentWorld.y - childWorld.y, parentWorld.x - childWorld.x);
      const from = ringPoint(parentWorld, parentWorld.radius + 5, parentAngle);
      const to = ringPoint(childWorld, childWorld.radius + 5, childAngle);
      ties.push({
        id: `tie-lineage-${culture.id}-${parentId}`,
        kind: "lineage",
        from,
        to,
        ctrl: bowControl(from, to),
        color: parent.color,
        tip: culture.dialectNote ?? `${culture.name} — diverged from ${parent.name}`
      });
    }
  }
  return ties;
}

/** Delta-V lanes between settled worlds, belts, and structures. */
function buildLanes(model: SystemModel, nodePoints: ReadonlyMap<string, Point>): ChartLane[] {
  const lanes: ChartLane[] = [];
  for (const route of model.routes ?? []) {
    const from = nodePoints.get(route.fromBodyId);
    const to = nodePoints.get(route.toBodyId);
    if (!from || !to || (from.x === to.x && from.y === to.y)) continue;
    lanes.push({
      id: route.id,
      kind: route.kind,
      fromBodyId: route.fromBodyId,
      toBodyId: route.toBodyId,
      from: { x: from.x, y: from.y },
      to: { x: to.x, y: to.y },
      ctrl: bowControl(from, to),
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
  const structName = (structId: string) => model.structures?.find(s => s.id === structId)?.name ?? structId;
  const nodeName = (nodeId: string) =>
    model.bodies.find(body => body.id === nodeId)?.name ?? model.structures?.find(s => s.id === nodeId)?.name ?? nodeId;
  const entries: ChartLegendEntry[] = [];
  for (const culture of society.cultures) {
    // the legend lists the major powers seated on core worlds, not local freeholders
    if (!society.cores.includes(culture.homeBodyId)) continue;
    const seat = society.bodies[culture.homeBodyId] ?? society.structures?.[culture.homeBodyId];
    if (!seat) continue;
    const seatPolity = seat.polities.find(polity => polity.cultureId === culture.id);
    if (!seatPolity) continue;
    const holdings: ChartLegendEntry["holdings"] = [];
    for (const body of Object.values(society.bodies)) {
      if (body.bodyId === culture.homeBodyId) continue;
      for (const polity of body.polities) {
        if (polity.cultureId === culture.id) {
          holdings.push({ bodyId: body.bodyId, name: nodeName(body.bodyId), share: polity.share, kind: polity.kind });
        }
      }
    }
    for (const belt of Object.values(society.belts ?? {})) {
      for (const polity of belt.polities) {
        if (polity.cultureId === culture.id) {
          holdings.push({ bodyId: belt.beltId, name: beltName(belt.beltId), share: polity.share, kind: polity.kind });
        }
      }
    }
    for (const structure of Object.values(society.structures ?? {})) {
      if (structure.structureId === culture.homeBodyId) continue;
      for (const polity of structure.polities) {
        if (polity.cultureId === culture.id) {
          holdings.push({
            bodyId: structure.structureId,
            name: structName(structure.structureId),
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
      seat: nodeName(culture.homeBodyId),
      seatShare: seatPolity.share,
      holdings: holdings.sort((a, b) => b.share - a.share)
    });
  }
  return entries.sort((a, b) => b.seatShare - a.seatShare);
}

/** Clip a convex subject polygon to a convex clip polygon (Sutherland–Hodgman). */
export function clipConvexPolygon(subject: Polygon, clip: Polygon): Polygon {
  let output = subject;
  for (let edge = 0; edge < clip.length; edge++) {
    const a = clip[edge]!;
    const b = clip[(edge + 1) % clip.length]!;
    const input = output;
    output = [];
    if (!input.length) break;
    const side = (p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    for (let i = 0; i < input.length; i++) {
      const current = input[i]!;
      const next = input[(i + 1) % input.length]!;
      const currentSide = side(current);
      const nextSide = side(next);
      if (currentSide >= 0) output.push(current);
      if ((currentSide >= 0 && nextSide < 0) || (currentSide < 0 && nextSide >= 0)) {
        const t = currentSide / (currentSide - nextSide);
        output.push({
          x: current.x + (next.x - current.x) * t,
          y: current.y + (next.y - current.y) * t
        });
      }
    }
  }
  return output;
}

function polygonCentroid(polygon: Polygon): { x: number; y: number } {
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const cross = a.x * b.y - b.x * a.y;
    area += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  if (Math.abs(area) < 1e-9) {
    const sum = polygon.reduce((sum, p) => ({ x: sum.x + p.x, y: sum.y + p.y }), { x: 0, y: 0 });
    return { x: sum.x / polygon.length, y: sum.y / polygon.length };
  }
  return { x: cx / (3 * area), y: cy / (3 * area) };
}

function polygonArea(polygon: Polygon): number {
  let area = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) / 2;
}

/** Distance from an interior point to the polygon boundary along `angle`. */
function rayDistanceInPolygon(origin: Point, angle: number, polygon: Polygon): number {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const denom = dx * ey - dy * ex;
    if (Math.abs(denom) < 1e-9) continue;
    const vx = a.x - origin.x;
    const vy = a.y - origin.y;
    const t = (vx * ey - vy * ex) / denom;
    const u = (vx * dy - vy * dx) / denom;
    if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6 && t < best) best = t;
  }
  return Number.isFinite(best) ? best : 0;
}

/** Pick the angle from `centroid` with the most room to `polygon`'s boundary (for single-moon placement). */
function roomiestDirection(centroid: Point, polygon: Polygon, fallbackAngle: number): number {
  let bestAngle = fallbackAngle;
  let bestDist = -1;
  for (let step = 0; step < 12; step++) {
    const angle = fallbackAngle + (step / 12) * Math.PI * 2;
    const dist = rayDistanceInPolygon(centroid, angle, polygon);
    if (dist > bestDist) {
      bestDist = dist;
      bestAngle = angle;
    }
  }
  return bestAngle;
}

function pointInPolygon(point: Point, polygon: Polygon): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/** Valtr's algorithm: generate a random convex polygon with `n` vertices around `center`. */
export function randomConvexPolygon(
  n: number,
  center: Point,
  radius: number,
  rng: ReturnType<typeof createRng>
): Polygon {
  const count = Math.max(3, n);
  const xs = Array.from({ length: count }, () => rng.range(0, 1)).sort((a, b) => a - b);
  const ys = Array.from({ length: count }, () => rng.range(0, 1)).sort((a, b) => a - b);
  const minX = xs[0]!;
  const maxX = xs[count - 1]!;
  const minY = ys[0]!;
  const maxY = ys[count - 1]!;

  const xVec: number[] = [];
  const yVec: number[] = [];
  let lastTopX = minX;
  let lastBotX = minX;
  let lastTopY = minY;
  let lastBotY = minY;
  for (let i = 1; i < count - 1; i++) {
    const x = xs[i]!;
    if (rng.next() < 0.5) {
      xVec.push(x - lastTopX);
      lastTopX = x;
    } else {
      xVec.push(lastBotX - x);
      lastBotX = x;
    }
    const y = ys[i]!;
    if (rng.next() < 0.5) {
      yVec.push(y - lastTopY);
      lastTopY = y;
    } else {
      yVec.push(lastBotY - y);
      lastBotY = y;
    }
  }
  xVec.push(maxX - lastTopX, lastBotX - maxX);
  yVec.push(maxY - lastTopY, lastBotY - maxY);

  for (let i = yVec.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = yVec[i]!;
    yVec[i] = yVec[j]!;
    yVec[j] = tmp;
  }

  const vectors = xVec
    .map((dx, i) => ({ dx, dy: yVec[i]! }))
    .sort((a, b) => Math.atan2(a.dy, a.dx) - Math.atan2(b.dy, b.dx));
  const raw: Polygon = [];
  let px = 0;
  let py = 0;
  for (const v of vectors) {
    raw.push({ x: px, y: py });
    px += v.dx;
    py += v.dy;
  }

  const meanX = raw.reduce((s, p) => s + p.x, 0) / raw.length;
  const meanY = raw.reduce((s, p) => s + p.y, 0) / raw.length;
  const maxDist = Math.max(1e-6, ...raw.map(p => Math.hypot(p.x - meanX, p.y - meanY)));
  const scale = radius / maxDist;
  return raw.map(p => ({
    x: center.x + (p.x - meanX) * scale,
    y: center.y + (p.y - meanY) * scale
  }));
}

const ASTEROID_SHADES = ["#64748b", "#71717a", "#78716c", "#57534e", "#6b7280"] as const;

function buildBeltRegions(
  beltId: string,
  polygon: Polygon,
  centroid: Point,
  claims: ChartClaim[],
  width: number,
  height: number,
  rng: ReturnType<typeof createRng>
): ChartBeltRegion[] {
  const regionCount = rng.int(2, 5);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of polygon) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  let seeds: Point[] = [];
  for (let tries = 0; tries < regionCount * 40 && seeds.length < regionCount; tries++) {
    const candidate = { x: rng.range(minX, maxX), y: rng.range(minY, maxY) };
    if (pointInPolygon(candidate, polygon)) seeds.push(candidate);
  }
  while (seeds.length < regionCount) {
    const angle = (seeds.length / regionCount) * Math.PI * 2;
    const dist = rayDistanceInPolygon(centroid, angle, polygon) * 0.4;
    seeds.push({ x: centroid.x + Math.cos(angle) * dist, y: centroid.y + Math.sin(angle) * dist });
  }

  const voronoiClip = (pts: Point[]): Polygon[] => {
    const v = Delaunay.from(
      pts,
      p => p.x,
      p => p.y
    ).voronoi([0, 0, width, height]);
    return pts
      .map((_, i) => v.cellPolygon(i))
      .filter((raw): raw is [number, number][] => Boolean(raw && raw.length >= 3))
      .map(raw =>
        clipConvexPolygon(
          raw.map(([x, y]) => ({ x, y })),
          polygon
        )
      )
      .filter(poly => poly.length >= 3);
  };

  // One Lloyd relaxation step keeps belt regions evenly proportioned.
  const relaxed = voronoiClip(seeds);
  if (relaxed.length >= 2) seeds = relaxed.map(polygonCentroid);
  const regionPolys = voronoiClip(seeds);

  return regionPolys.map((regPoly, regIdx) => {
    const regCentroid = polygonCentroid(regPoly);
    const regRadius = Math.sqrt(polygonArea(regPoly) / Math.PI);
    const asteroidCount = rng.int(2, 5);
    const baseAngle = rng.range(0, Math.PI * 2);
    const asteroids: ChartBeltAsteroid[] = [];
    for (let astIdx = 0; astIdx < asteroidCount; astIdx++) {
      const angle = baseAngle + (astIdx / asteroidCount) * Math.PI * 2 + rng.range(-0.28, 0.28);
      const maxRay = rayDistanceInPolygon(regCentroid, angle, regPoly);
      const dist = maxRay * rng.range(0.24, 0.56);
      const center = { x: regCentroid.x + Math.cos(angle) * dist, y: regCentroid.y + Math.sin(angle) * dist };
      const clearance = Math.min(maxRay - dist, dist + maxRay * 0.2) * 0.72;
      const radius = Math.max(4.5, Math.min(14, Math.min(regRadius * rng.range(0.14, 0.26), Math.max(5, clearance))));
      asteroids.push({
        id: `${beltId}-reg-${regIdx}-ast-${astIdx}`,
        polygon: randomConvexPolygon(rng.int(5, 8), center, radius, rng),
        center,
        radius,
        shade: ASTEROID_SHADES[(regIdx + astIdx) % ASTEROID_SHADES.length]!
      });
    }
    const claim = claims.length ? claims[regIdx % claims.length] : undefined;
    return {
      id: `${beltId}-reg-${regIdx}`,
      polygon: regPoly,
      centroid: regCentroid,
      fill: claim ? claim.color : "#232e44",
      asteroids
    };
  });
}

const NEUTRAL_FILL = "#141d2e";
/**
 * The chart's layout: a voronoi treemap that fills the viewport. One roughly-equal cell per
 * world or belt, scattered across the page; worlds ordered into cells by orbit rank (the cell
 * nearest the sun takes the innermost orbit); a planet's claimed moons subdivide its cell into
 * smaller sub-cells. The choropleth fill shows who holds each territory.
 */
export function buildChartLayout(
  model: SystemModel,
  packs: Map<string, PackedGraph> = new Map(),
  orientation: ChartOrientation = "horizontal",
  width = 1200,
  height = 700
): ChartLayout {
  const primary = model.star?.primary;
  const sunRadius = Math.max(18, Math.min(42, 24 * Math.sqrt(primary?.mass ?? 1)));
  const anchor = orientation === "horizontal" ? { x: 0, y: height / 2 } : { x: width / 2, y: height };
  const star = {
    name: model.name ?? primary?.name ?? "Primary",
    spectral: primary?.spectral ?? "G",
    color: starColor(primary?.spectral),
    radius: sunRadius,
    x: anchor.x,
    y: anchor.y
  };
  const luminosity = primary?.luminosity;
  const hzInner = luminosity ? 0.95 * Math.sqrt(luminosity) : Infinity;
  const hzOuter = luminosity ? 1.37 * Math.sqrt(luminosity) : -Infinity;

  const planets = model.bodies
    .filter(body => body.kind === "planet")
    .sort((a, b) => a.orbit.semiMajorAxisAU - b.orbit.semiMajorAxisAU);
  const belts = model.belts ?? [];
  const structures = model.structures ?? [];
  const starStructures = structures.filter(s => s.anchor.type === "star");
  const dockedVessels = (model.dockedVessels ?? []).filter(
    (v): v is SectorVessel & { location: Extract<SectorVessel["location"], { kind: "system" }> } =>
      v.location.kind === "system"
  );
  const starVessels = dockedVessels.filter(v => v.location.anchor.type === "star");
  const moonParentById = new Map(
    model.bodies.filter(b => b.kind === "moon" && b.parentId).map(m => [m.id, m.parentId!])
  );

  // deterministic seed scatter, then Lloyd relaxation so cells come out roughly equal
  const rng = createRng(`${model.systemSeed}/chart-layout/${width}x${height}`);
  const sites: Point[] = [
    ...planets.map(() => ({ x: rng.range(width * 0.16, width * 0.96), y: rng.range(height * 0.12, height * 0.88) })),
    ...belts.map(() => ({ x: rng.range(width * 0.16, width * 0.96), y: rng.range(height * 0.12, height * 0.88) })),
    ...starStructures.map(() => ({
      x: rng.range(width * 0.16, width * 0.96),
      y: rng.range(height * 0.12, height * 0.88)
    })),
    ...starVessels.map(() => ({
      x: rng.range(width * 0.16, width * 0.96),
      y: rng.range(height * 0.12, height * 0.88)
    }))
  ];
  for (let iteration = 0; iteration < 4 && sites.length; iteration++) {
    const relax = Delaunay.from(
      sites,
      site => site.x,
      site => site.y
    ).voronoi([0, 0, width, height]);
    for (const [idx, site] of sites.entries()) {
      const cell = relax.cellPolygon(idx);
      if (!cell || cell.length < 3) continue;
      const centroid = polygonCentroid(cell.map(([x, y]) => ({ x, y })));
      site.x = centroid.x;
      site.y = centroid.y;
    }
  }

  // rank, not scale: the cells nearest the sun's anchor take the innermost orbits
  const items = [
    ...planets.map(body => ({
      anchorAU: body.orbit.semiMajorAxisAU,
      kind: "world" as const,
      body,
      belt: undefined,
      structure: undefined,
      vessel: undefined
    })),
    ...belts.map(belt => ({
      anchorAU: belt.innerAU,
      kind: "belt" as const,
      body: undefined,
      belt,
      structure: undefined,
      vessel: undefined
    })),
    ...starStructures.map(structure => ({
      anchorAU: structure.anchor.type === "star" ? structure.anchor.orbitAU : 0,
      kind: "structure" as const,
      body: undefined,
      belt: undefined,
      structure,
      vessel: undefined
    })),
    ...starVessels.map(vessel => ({
      anchorAU: vessel.location.anchor.type === "star" ? vessel.location.anchor.orbitAU : 0,
      kind: "vessel" as const,
      body: undefined,
      belt: undefined,
      structure: undefined,
      vessel
    }))
  ].sort((a, b) => a.anchorAU - b.anchorAU);
  const voronoi = Delaunay.from(
    sites,
    site => site.x,
    site => site.y
  ).voronoi([0, 0, width, height]);
  const cellOrder = sites
    .map((site, idx) => {
      const polygon = (voronoi.cellPolygon(idx) ?? []).map(([x, y]) => ({ x, y }));
      return {
        idx,
        distance: Math.hypot(site.x - anchor.x, site.y - anchor.y),
        polygon
      };
    })
    .sort((a, b) => a.distance - b.distance);

  const cells: ChartCell[] = [];
  const worlds: ChartWorld[] = [];
  const moons: ChartWorld[] = [];
  const moonCounts: ChartMoonCount[] = [];
  const cellRng = createRng(`${model.systemSeed}/chart-cells`);

  for (const [rank, item] of items.entries()) {
    const ordered = cellOrder[rank];
    if (!ordered || ordered.polygon.length < 3) continue;
    const polygon = ordered.polygon;
    const centroid = polygonCentroid(polygon);

    if (item.kind === "world" && item.body) {
      const body = item.body;
      // discs size to their territory: a fixed fraction of the cell's incircle
      const radius = Math.max(14, Math.min(46, Math.sqrt(polygonArea(polygon) / Math.PI) * 0.2));
      // claimed moons subdivide the cell; each gets its own sub-cell
      const children = model.bodies.filter(child => child.kind === "moon" && child.parentId === body.id);
      const claimedMoons = children.filter(child => {
        const pack = packs.get(child.id);
        return pack ? claimsFromPack(pack).length > 0 : planShares(model, child.id).claims.length > 0;
      });
      const planetStations = structures.filter(s => {
        if (s.anchor.type !== "body") return false;
        const pid = s.anchor.parentId;
        return pid === body.id || moonParentById.get(pid) === body.id;
      });
      const planetVessels = dockedVessels.filter(v => {
        if (v.location.anchor.type !== "body") return false;
        const pid = v.location.anchor.parentId;
        return pid === body.id || moonParentById.get(pid) === body.id;
      });
      const subItems: Array<
        | { kind: "moon"; body: CelestialBody }
        | { kind: "structure"; structure: SystemStructure }
        | { kind: "vessel"; vessel: SectorVessel }
      > = [
        ...claimedMoons.map(child => ({ kind: "moon" as const, body: child })),
        ...planetStations.map(structure => ({ kind: "structure" as const, structure })),
        ...planetVessels.map(vessel => ({ kind: "vessel" as const, vessel }))
      ];
      const unclaimed = children.length - claimedMoons.length;
      const world = chartWorldFor(
        body,
        model,
        packs,
        radius,
        centroid.x,
        centroid.y,
        societyHasCore(model, body.id),
        unclaimed
      );
      const dominant = [...world.claims].sort((a, b) => b.share - a.share)[0];
      const habitable = body.orbit.semiMajorAxisAU >= hzInner && body.orbit.semiMajorAxisAU <= hzOuter;
      const moonCells: ChartCell["moonCells"] = [];
      const moonWorlds: ChartWorld[] = [];
      if (subItems.length) {
        const baseAngle = roomiestDirection(centroid, polygon, cellRng.range(0, Math.PI * 2));
        const ringReach = Math.max(radius + 20, 28);
        const subSeeds: Point[] =
          subItems.length === 1
            ? [
                {
                  x: centroid.x + Math.cos(baseAngle) * ringReach,
                  y: centroid.y + Math.sin(baseAngle) * ringReach
                },
                {
                  x: centroid.x - Math.cos(baseAngle) * 12,
                  y: centroid.y - Math.sin(baseAngle) * 12
                }
              ]
            : subItems.map((_, idx) => {
                const angle = baseAngle + (idx / subItems.length) * Math.PI * 2;
                return {
                  x: centroid.x + Math.cos(angle) * ringReach,
                  y: centroid.y + Math.sin(angle) * ringReach
                };
              });
        const subDelaunay = Delaunay.from(
          subSeeds,
          seed => seed.x,
          seed => seed.y
        );
        const subVoronoi = subDelaunay.voronoi([0, 0, width, height]);
        subItems.forEach((sub, idx) => {
          const raw = subVoronoi.cellPolygon(idx);
          if (!raw || raw.length < 3) return;
          const clipped = clipConvexPolygon(
            raw.map(([x, y]) => ({ x, y })),
            polygon
          );
          if (clipped.length < 3) return;
          const cellCentroid = polygonCentroid(clipped);
          const subRadius = Math.max(6, Math.min(18, Math.sqrt(polygonArea(clipped) / Math.PI) * 0.32));
          const dx = cellCentroid.x - centroid.x;
          const dy = cellCentroid.y - centroid.y;
          const rawDist = Math.hypot(dx, dy);
          const dirAngle =
            rawDist > 1 ? Math.atan2(dy, dx) : baseAngle + (idx / Math.max(1, subItems.length)) * Math.PI * 2;
          const minClearance = radius + 22 + subRadius;
          const maxRay = rayDistanceInPolygon(centroid, dirAngle, clipped);
          const placedDist =
            rawDist < minClearance ? Math.min(minClearance, Math.max(rawDist, maxRay * 0.78)) : rawDist;
          const moonPos =
            placedDist > rawDist + 0.5
              ? {
                  x: centroid.x + Math.cos(dirAngle) * placedDist,
                  y: centroid.y + Math.sin(dirAngle) * placedDist
                }
              : cellCentroid;
          const subWorld =
            sub.kind === "moon"
              ? chartWorldFor(sub.body, model, packs, subRadius, moonPos.x, moonPos.y, false)
              : sub.kind === "structure"
                ? chartStructureFor(
                    sub.structure,
                    model,
                    subRadius,
                    moonPos.x,
                    moonPos.y,
                    false,
                    body.orbit.semiMajorAxisAU
                  )
                : chartVesselFor(sub.vessel, subRadius, moonPos.x, moonPos.y, body.orbit.semiMajorAxisAU);
          moonCells.push({ polygon: clipped, centroid: moonPos, world: subWorld });
          moonWorlds.push(subWorld);
        });
      }
      if (unclaimed > 0) {
        moonCounts.push({ x: centroid.x, y: centroid.y + radius + 36, count: unclaimed });
      }

      cells.push({
        id: body.id,
        kind: "world",
        polygon,
        centroid,
        fill: dominant ? dominant.color : NEUTRAL_FILL,
        habitable,
        world,
        moonCells
      });
      worlds.push(world);
      moons.push(...moonWorlds);
    } else if (item.belt) {
      const claims = model.society?.belts?.[item.belt.id]?.polities ?? [];
      const cultureById = new Map((model.society?.cultures ?? []).map(cult => [cult.id, cult]));
      const chartClaims: ChartClaim[] = claims.map(polity => ({
        id: polity.id,
        cultureId: polity.cultureId,
        name: cultureById.get(polity.cultureId)?.name ?? polity.name,
        color: polity.color,
        share: polity.share,
        kind: polity.kind,
        originBodyId: polity.originBodyId
      }));
      const beltRng = createRng(`${model.society?.seed ?? "chart"}-${item.belt.id}-regions`);
      const regions = buildBeltRegions(item.belt.id, polygon, centroid, chartClaims, width, height, beltRng);
      cells.push({
        id: item.belt.id,
        kind: "belt",
        polygon,
        centroid,
        fill: "#232e44",
        habitable: false,
        moonCells: [],
        belt: {
          name: item.belt.name,
          claims: chartClaims,
          regions
        }
      });
      const beltStations = structures.filter(s => s.anchor.type === "belt" && s.anchor.beltId === item.belt!.id);
      const beltVessels = dockedVessels.filter(
        v => v.location.anchor.type === "belt" && v.location.anchor.beltId === item.belt!.id
      );
      const beltMidAU = (item.belt.innerAU + item.belt.outerAU) / 2;
      const beltOrbiters: Array<{ world: (x: number, y: number) => ChartWorld }> = [
        ...beltStations.map(station => ({
          world: (x: number, y: number) => chartStructureFor(station, model, 12, x, y, false, beltMidAU)
        })),
        ...beltVessels.map(vessel => ({
          world: (x: number, y: number) => chartVesselFor(vessel, 12, x, y, beltMidAU)
        }))
      ];
      beltOrbiters.forEach((orbiter, idx) => {
        const angle = (idx / Math.max(1, beltOrbiters.length)) * Math.PI * 2;
        const offset = beltOrbiters.length > 1 ? 26 : 0;
        moons.push(orbiter.world(centroid.x + Math.cos(angle) * offset, centroid.y + Math.sin(angle) * offset));
      });
    } else if (item.structure) {
      const s = item.structure;
      const radius = Math.max(14, Math.min(40, Math.sqrt(polygonArea(polygon) / Math.PI) * 0.18));
      const world = chartStructureFor(
        s,
        model,
        radius,
        centroid.x,
        centroid.y,
        societyHasCore(model, s.id),
        item.anchorAU
      );
      const dominant = [...world.claims].sort((a, b) => b.share - a.share)[0];
      const habitable = (s.kind === "orbital" || s.kind === "ringworld") && s.HI <= 2;
      cells.push({
        id: s.id,
        kind: "world",
        polygon,
        centroid,
        fill: dominant ? dominant.color : NEUTRAL_FILL,
        habitable,
        world,
        moonCells: []
      });
      worlds.push(world);
    } else if (item.vessel) {
      const v = item.vessel;
      const radius = Math.max(14, Math.min(36, Math.sqrt(polygonArea(polygon) / Math.PI) * 0.17));
      const world = chartVesselFor(v, radius, centroid.x, centroid.y, item.anchorAU);
      cells.push({
        id: v.id,
        kind: "world",
        polygon,
        centroid,
        fill: NEUTRAL_FILL,
        habitable: false,
        world,
        moonCells: []
      });
      worlds.push(world);
    }
  }

  const nodeNames = new Map<string, string>([
    ...[...worlds, ...moons].map(w => [w.bodyId, w.name] as const),
    ...cells.filter(c => c.kind === "belt" && c.belt).map(c => [c.id, c.belt!.name] as const)
  ]);
  const nodePoints = new Map<string, Point>([
    ...[...worlds, ...moons].map(w => [w.bodyId, { x: w.x, y: w.y }] as const),
    ...cells.filter(c => c.kind === "belt").map(c => [c.id, c.centroid] as const)
  ]);
  const portals: ChartPortal[] = (model.portals ?? [])
    .map(portal => {
      const from = nodePoints.get(portal.fromBodyId);
      const to = nodePoints.get(portal.toBodyId);
      if (!from || !to) return null;
      const fromLabel = nodeNames.get(portal.fromBodyId) ?? portal.fromBodyId;
      const toLabel = nodeNames.get(portal.toBodyId) ?? portal.toBodyId;
      return {
        id: portal.id,
        name: portal.name ?? `${fromLabel} ↔ ${toLabel}`,
        fromBodyId: portal.fromBodyId,
        toBodyId: portal.toBodyId,
        from: { x: from.x, y: from.y },
        to: { x: to.x, y: to.y }
      };
    })
    .filter((portal): portal is ChartPortal => portal !== null);

  return {
    orientation,
    star,
    cells,
    worlds,
    moons,
    moonCounts,
    portals,
    ties: [...buildTies([...worlds, ...moons]), ...buildLineage([...worlds, ...moons], model)],
    lanes: buildLanes(model, nodePoints),
    legend: buildLegend(model)
  };
}

function societyHasCore(model: SystemModel, bodyId: string): boolean {
  return model.society?.cores.includes(bodyId) ?? model.homeworldId === bodyId;
}
