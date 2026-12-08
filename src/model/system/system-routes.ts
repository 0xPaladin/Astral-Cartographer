import type { StarSummary } from "@/model/physical/astral-system/stars";
import type { CelestialBody } from "@/model/system/solar-system";
import type { SystemSociety } from "./system-society";

export interface SystemRoute {
  id: string;
  fromBodyId: string;
  toBodyId: string;
  /** a core world's direct line to a major holding; the mesh itself is feeders */
  kind: "trunk" | "feeder";
  /** the Hohmann cost between the two orbits, m/s */
  deltaVMs: number;
  /** half the transfer orbit's period, days */
  transferDays: number;
  /** how often the launch window recurs, days */
  synodicDays: number;
  lock?: boolean;
}

const GM_SUN = 1.32712440018e20; // m^3/s^2
const AU_METRES = 1.495978707e11;
const DAYS_PER_YEAR = 365.25;

/** A planet whose land somebody holds can be sailed to; moons inherit their planet's lanes. */
function isSettledPlanet(body: CelestialBody, society: SystemSociety): boolean {
  return body.kind === "planet" && (society.bodies[body.id]?.polities.length ?? 0) > 0;
}

/** Kepler around the primary: the period in years from a semi-major axis in AU. */
const periodYears = (orbitAU: number, massSolar: number) =>
  Math.sqrt(Math.max(orbitAU, 1e-6) ** 3 / Math.max(massSolar, 1e-6));

/** The Hohmann transfer between two circular orbits: cost in m/s, transit and window in days. */
export function hohmannTransfer(
  fromAU: number,
  toAU: number,
  massSolar: number
): Pick<SystemRoute, "deltaVMs" | "transferDays" | "synodicDays"> {
  const inner = Math.min(fromAU, toAU);
  const outer = Math.max(fromAU, toAU);
  const mu = GM_SUN * Math.max(massSolar, 1e-6);
  const r1 = inner * AU_METRES;
  const r2 = outer * AU_METRES;
  const deltaVMs =
    Math.sqrt(mu / r1) * (Math.sqrt((2 * r2) / (r1 + r2)) - 1) +
    Math.sqrt(mu / r2) * (1 - Math.sqrt((2 * r1) / (r1 + r2)));
  const transferDays = (DAYS_PER_YEAR / 2) * Math.sqrt(((inner + outer) / 2) ** 3 / Math.max(massSolar, 1e-6));
  const synodic = Math.abs(1 / periodYears(inner, massSolar) - 1 / periodYears(outer, massSolar)) || 1e-9;
  return {
    deltaVMs: Math.round(deltaVMs),
    transferDays: Math.round(transferDays),
    synodicDays: Math.round(DAYS_PER_YEAR / synodic)
  };
}

/** The system's lanes: a delta-V mesh over the settled planets, plus each core world's trunk lines. */
export function generateSystemRoutes(
  bodies: CelestialBody[],
  society: SystemSociety,
  star: StarSummary | null
): SystemRoute[] {
  const massSolar = star?.primary.mass;
  if (!massSolar) return [];
  const settled = bodies
    .filter(body => isSettledPlanet(body, society))
    .sort((a, b) => a.orbit.semiMajorAxisAU - b.orbit.semiMajorAxisAU);
  if (settled.length < 2) return [];

  const transfer = (a: CelestialBody, b: CelestialBody) =>
    hohmannTransfer(a.orbit.semiMajorAxisAU, b.orbit.semiMajorAxisAU, massSolar);
  const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

  // A minimum spanning tree by delta-V keeps every settled world reachable at the least total cost.
  const inTree = new Set<number>([0]);
  const lanes = new Map<string, { from: number; to: number; kind: SystemRoute["kind"] }>();
  while (inTree.size < settled.length) {
    let best: { from: number; to: number; cost: number } | null = null;
    for (const from of inTree) {
      for (let to = 0; to < settled.length; to++) {
        if (inTree.has(to)) continue;
        const cost = transfer(settled[from]!, settled[to]!).deltaVMs;
        if (!best || cost < best.cost) best = { from, to, cost };
      }
    }
    if (!best) break;
    lanes.set(pairKey(best.from, best.to), { from: best.from, to: best.to, kind: "feeder" });
    inTree.add(best.to);
  }

  // Each core world runs a trunk of its own to its major colonies.
  for (const coreId of society.cores) {
    const core = settled.findIndex(body => body.id === coreId);
    if (core < 0) continue;
    for (const [index, body] of settled.entries()) {
      if (index === core || society.bodies[body.id]?.role !== "colony_multi") continue;
      lanes.set(pairKey(core, index), { from: Math.min(core, index), to: Math.max(core, index), kind: "trunk" });
    }
  }

  return [...lanes.values()]
    .map(lane => {
      const from = settled[lane.from]!;
      const to = settled[lane.to]!;
      return {
        id: `lane-${from.id}-${to.id}`,
        fromBodyId: from.id,
        toBodyId: to.id,
        kind: lane.kind,
        ...transfer(from, to)
      };
    })
    .sort((a, b) => (a.kind === b.kind ? a.id.localeCompare(b.id) : a.kind === "trunk" ? -1 : 1));
}
