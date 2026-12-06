import type { CelestialBody } from "@/model/system/solar-system";
import type { PackedGraph } from "@/types/packed-graph";
import { bodyRadiusEarth, bodySwatchColor, starColor } from "./system-look";
import type { SystemModel } from "./system-model";
import { bodySceneRadius } from "./system-scale";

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

/** One drawn world: a planet or a claimed moon, centred in its flex slot. */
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

/** A belt band slot along the strip: claims are proportional segments of the slot width. */
export interface ChartBelt {
  id: string;
  name: string;
  start: number;
  width: number;
  claims: Array<ChartClaim & { from: number; to: number }>;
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

/** A dependency or descent tie between two worlds. */
export interface ChartTie {
  id: string;
  kind: "patronage" | "lineage";
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** bow control point, pushed to the from-world's side of the strip */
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

/** A flex slot on the strip: a world's space, a belt band, or the reserved habitable band. */
export interface ChartSlot {
  id: string;
  kind: "world" | "belt" | "habitable";
  start: number;
  width: number;
  caption: string;
  /** backdrop tint while the slot's own toggle is on */
  tint?: string;
  /** belt claims as fractions of the slot width */
  claims?: Array<{ color: string; name: string; from: number; to: number }>;
}

export interface ChartLayout {
  /** how the strip runs: horizontal is left-to-right with the sun at the left, vertical is bottom-up */
  orientation: ChartOrientation;
  star: { name: string; spectral: string; color: string; radius: number; x: number; y: number };
  /** the strip's total along-axis extent, from the sun's centre to the last slot's edge */
  span: number;
  /** how far the strip reaches across the axis, one side */
  stripHalf: number;
  slots: ChartSlot[];
  worlds: ChartWorld[];
  moons: ChartWorld[];
  moonCounts: ChartMoonCount[];
  portals: ChartPortal[];
  ties: ChartTie[];
  lanes: ChartLane[];
  legend: ChartLegendEntry[];
}

const SLOT_WIDTH = 10.5;
const SLOT_GAP = 1.6;
const STRIP_HALF = 8;
const MOON_RADIUS = 0.5;
const MOON_GAP = 0.6;
const MAX_MOONS_DRAWN = 5;
const AU_TICKS = [0.1, 0.5, 1, 2, 5, 10, 20, 40, 60];
void AU_TICKS;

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

function ringPoint(world: ChartWorld, radius: number, angle: number): { x: number; y: number } {
  return { x: world.x + radius * Math.cos(angle), y: world.y + radius * Math.sin(angle) };
}

function bowControl(from: { x: number; y: number }, to: { x: number; y: number }, orientation: ChartOrientation) {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const bow = Math.hypot(to.x - from.x, to.y - from.y) * 0.22;
  // bows always leave the strip's main line: downward on a horizontal strip, leftward on a vertical one
  const normal = orientation === "horizontal" ? { x: 0, y: 1 } : { x: -1, y: 0 };
  return { x: mid.x + normal.x * bow, y: mid.y + normal.y * bow };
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
        ctrl: bowControl(from, to, orientation),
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
        ctrl: bowControl(from, to, orientation),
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
      ctrl: bowControl(from, to, orientation),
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
 * The chart's layout: a flex strip. The worlds sit in evenly padded slots ordered by orbit
 * distance, moons in their own smaller sub-row beside their planet, belts and the habitable band
 * as their own slots, and the slot captions along the bottom or side edge give each distance.
 */
export function buildChartLayout(
  model: SystemModel,
  packs: Map<string, PackedGraph> = new Map(),
  orientation: ChartOrientation = "horizontal"
): ChartLayout {
  const primary = model.star?.primary;
  const sunRadius = primary ? Math.min(2.6, 1.4 * Math.sqrt(primary.mass)) : 1.6;
  const star = {
    name: model.name ?? primary?.name ?? "Primary",
    spectral: primary?.spectral ?? "G",
    color: starColor(primary?.spectral),
    radius: sunRadius,
    x: 0,
    y: 0
  };
  const luminosity = primary?.luminosity;
  const hzInner = luminosity ? 0.95 * Math.sqrt(luminosity) : 0;
  const hzOuter = luminosity ? 1.37 * Math.sqrt(luminosity) : 0;

  const planets = model.bodies
    .filter(body => body.kind === "planet")
    .sort((a, b) => a.orbit.semiMajorAxisAU - b.orbit.semiMajorAxisAU);

  // flex items ordered by orbit distance: the worlds and belts, plus a reserved habitable band
  // slot when no planet already occupies that range
  type Item = {
    anchorAU: number;
    kind: "world" | "belt" | "habitable";
    body?: CelestialBody;
    belt?: (typeof model.belts)[number];
  };
  const items: Item[] = planets.map(body => ({ anchorAU: body.orbit.semiMajorAxisAU, kind: "world" as const, body }));
  for (const belt of model.belts ?? []) items.push({ anchorAU: belt.innerAU, kind: "belt" as const, belt });
  const hzPlanet = planets.find(body => body.orbit.semiMajorAxisAU >= hzInner && body.orbit.semiMajorAxisAU <= hzOuter);
  if (luminosity && !hzPlanet && hzOuter > 0) {
    items.push({ anchorAU: hzInner, kind: "habitable" as const });
  }
  items.sort((a, b) => a.anchorAU - b.anchorAU);

  // flex placement: fixed slot widths, fixed gap, starting just past the half-off-screen sun
  const slots: ChartSlot[] = [];
  const worlds: ChartWorld[] = [];
  const slotCenter = new Map<string, number>();
  let cursor = sunRadius + 3;
  for (const item of items) {
    if (item.kind === "world" && item.body) {
      const body = item.body;
      const radius = bodySceneRadius(bodyRadiusEarth(body));
      const center = cursor + SLOT_WIDTH / 2;
      const world = chartWorldFor(
        body,
        model,
        packs,
        radius,
        orientation === "horizontal" ? center : 0,
        orientation === "horizontal" ? 0 : -center,
        model.society?.cores.includes(body.id) ?? body.id === model.homeworldId
      );
      const inHz = luminosity ? body.orbit.semiMajorAxisAU >= hzInner && body.orbit.semiMajorAxisAU <= hzOuter : false;
      const au = body.orbit.semiMajorAxisAU;
      slots.push({
        id: body.id,
        kind: "world",
        start: cursor,
        width: SLOT_WIDTH,
        caption: `${au < 10 ? au.toFixed(2) : au.toFixed(1)} AU`,
        ...(inHz ? { tint: "#38f8b0" } : {})
      });
      worlds.push(world);
      slotCenter.set(body.id, center);
    } else if (item.kind === "belt" && item.belt) {
      const belt = item.belt;
      const width = 9;
      const center = cursor + width / 2;
      const cultureById = new Map((model.society?.cultures ?? []).map(cult => [cult.id, cult]));
      const span = belt.outerAU - belt.innerAU || 1;
      let segCursor = 0;
      const claims = (model.society?.belts?.[belt.id]?.polities ?? []).map(polity => {
        const from = segCursor;
        const to = segCursor + polity.share / span;
        segCursor = to;
        return {
          color: polity.color,
          name: cultureById.get(polity.cultureId)?.name ?? polity.name,
          from,
          to
        };
      });
      slots.push({
        id: belt.id,
        kind: "belt",
        start: cursor,
        width,
        caption: `${belt.innerAU < 10 ? belt.innerAU.toFixed(2) : belt.innerAU.toFixed(1)}–${belt.outerAU < 10 ? belt.outerAU.toFixed(2) : belt.outerAU.toFixed(1)} AU`,
        tint: "#6b7d9e",
        claims
      });
      slotCenter.set(belt.id, center);
    } else {
      const width = 8;
      const center = cursor + width / 2;
      slots.push({
        id: "habitable",
        kind: "habitable",
        start: cursor,
        width,
        caption: `Habitable ${hzInner < 10 ? hzInner.toFixed(2) : hzInner.toFixed(1)}–${hzOuter < 10 ? hzOuter.toFixed(2) : hzOuter.toFixed(1)} AU`,
        tint: "#38f8b0"
      });
      slotCenter.set("habitable", center);
    }
    cursor += slots[slots.length - 1]!.width + SLOT_GAP;
  }
  const span = cursor - SLOT_GAP + 2;

  const place = (along: number, across: number) =>
    orientation === "horizontal" ? { x: along, y: across } : { x: across, y: -along };

  // each world disc centres in its slot; its name sits below (horizontal) or beside (vertical)
  for (const world of worlds) {
    const center = slotCenter.get(world.bodyId)!;
    const spot = place(center, 0);
    world.x = spot.x;
    world.y = spot.y;
  }

  // moons: their own smaller sub-row/column beside their planet, in orbit order; the rest
  // collapse into an overflow badge at the row's end
  const moons: ChartWorld[] = [];
  const moonCounts: ChartMoonCount[] = [];
  const moonsOfParent = (parentId: string) =>
    model.bodies.filter(body => body.kind === "moon" && body.parentId === parentId);
  for (const parent of worlds) {
    const children = moonsOfParent(parent.bodyId).sort((a, b) => a.orbit.semiMajorAxisAU - b.orbit.semiMajorAxisAU);
    if (!children.length) continue;
    const claimedChildren = children.filter(body => {
      const pack = packs.get(body.id);
      return pack ? claimsFromPack(pack).length > 0 : planShares(model, body.id).claims.length > 0;
    });
    if (!claimedChildren.length) continue;

    const drawn = claimedChildren.slice(0, MAX_MOONS_DRAWN);
    drawn.forEach((body, idx) => {
      const offset = idx * (MOON_RADIUS * 2 + MOON_GAP);
      const spot =
        orientation === "horizontal"
          ? { x: parent.x - (SLOT_WIDTH / 2 - 1) + offset, y: parent.y - (parent.radius + 1.9) }
          : { x: parent.x - (parent.radius + 1.9), y: parent.y - (SLOT_WIDTH / 2 - 1) + offset };
      moons.push(chartWorldFor(body, model, packs, MOON_RADIUS, spot.x, spot.y, false));
    });

    const overflow = children.length - drawn.length;
    if (overflow > 0) {
      const badgeAlong = SLOT_WIDTH / 2 - 1 + drawn.length * (MOON_RADIUS * 2 + MOON_GAP) + 0.8;
      const spot =
        orientation === "horizontal"
          ? { x: parent.x - (SLOT_WIDTH / 2 - 1) + badgeAlong - 0.5, y: parent.y - (parent.radius + 1.9) }
          : { x: parent.x - (parent.radius + 1.9), y: parent.y - (SLOT_WIDTH / 2 - 1) + badgeAlong - 0.5 };
      moonCounts.push({ ...spot, count: overflow });
    }
  }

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

  return {
    orientation,
    star,
    span,
    stripHalf: STRIP_HALF,
    slots,
    worlds,
    moons,
    moonCounts,
    portals,
    ties: [
      ...buildTies([...worlds, ...moons], orientation),
      ...buildLineage([...worlds, ...moons], model, orientation)
    ],
    lanes: buildLanes(model, worlds, orientation),
    legend: buildLegend(model)
  };
}
