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
  patronage: false,
  lineage: false,
  lanes: true,
  portals: false,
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

export interface ChartLayout {
  star: { name: string; spectral: string; color: string; radius: number };
  /** habitable-zone band and snow line, scene units; null without a star luminosity */
  zones: { inner: number; outer: number; snow: number } | null;
  auTicks: Array<{ at: number; label: string }>;
  worlds: ChartWorld[];
  moons: ChartWorld[];
  moonCounts: ChartMoonCount[];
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
  const maxRadius = Math.max(maxOrbit, zones?.snow ?? 0, zones?.outer ?? 0) + 6;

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
    maxRadius
  };
}

function isMoonOf(world: ChartWorld, parentId: string): boolean {
  return world.bodyId.startsWith(`${parentId}-moon-`);
}
