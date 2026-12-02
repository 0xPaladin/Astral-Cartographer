import { Pack } from "@/model/graph/pack-generator";
import { Lakes } from "@/model/physical/lakes";
import { DEFAULT_RIVER_GROUP, type River, Rivers } from "@/model/physical/river-generator";
import { isWater } from "@/utils/height-utils";
import { rn } from "@/utils/number-utils";
import type { OrogenWorldData } from "./orogen-spec";
import { lonLatToFmgPoint } from "./world-projection";

interface OrogenReach {
  points: Array<{ x: number; y: number; q: number }>;
  maxQ: number;
}

function qToFmgFlux(q: number): number {
  return Math.min(65000, Math.max(35, Math.round(35 + 14 * Math.sqrt(Math.max(0, q)))));
}

/** Extract Orogen reaches and split any reach that crosses the equirectangular antimeridian seam. */
function extractReaches(world: OrogenWorldData, width: number, height: number): OrogenReach[] {
  const { start, lat, lon, q } = world.rivers;
  const reaches: OrogenReach[] = [];
  const totalPts = lat.length;
  if (!start.length || !totalPts) return reaches;

  for (let r = 0; r < start.length; r++) {
    const s = start[r]!;
    const e = r + 1 < start.length ? start[r + 1]! : totalPts;
    if (e - s < 2) continue;

    let current: Array<{ x: number; y: number; q: number }> = [];
    let maxQ = 0;

    for (let i = s; i < e; i++) {
      const [x, y] = lonLatToFmgPoint(lon[i]!, lat[i]!, width, height, world.antimeridianLon);
      const ptQ = q[i] ?? 0;
      if (current.length > 0) {
        const prev = current[current.length - 1]!;
        if (Math.abs(x - prev.x) > width * 0.5) {
          if (current.length >= 2) reaches.push({ points: current, maxQ });
          current = [];
          maxQ = 0;
        }
      }
      if (ptQ > maxQ) maxQ = ptQ;
      current.push({ x, y, q: ptQ });
    }
    if (current.length >= 2) {
      reaches.push({ points: current, maxQ });
    }
  }

  reaches.sort((a, b) => b.maxQ - a.maxQ);
  return reaches;
}

/**
 * Shortest contiguous land path between `fromCell` and `toCell` (stopping if we hit
 * an existing committed river or water mouth), avoiding already-visited cells.
 */
function findLandBridge(
  fromCell: number,
  toCell: number,
  seen: Set<number>,
  maxHops = 28
): { path: number[]; hitWater: number | null; hitRiver: number | null } {
  if (fromCell === toCell) return { path: [], hitWater: null, hitRiver: null };

  const { cells } = pack;
  const queue: number[] = [fromCell];
  const parent = new Map<number, number>();
  const depth = new Map<number, number>([[fromCell, 0]]);
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head++]!;
    const d = depth.get(cur) ?? 0;
    if (d >= maxHops) continue;

    for (const nb of cells.c[cur]) {
      if (seen.has(nb) || parent.has(nb)) continue;
      parent.set(nb, cur);

      if (nb === toCell) {
        const path: number[] = [];
        let trace = nb;
        while (trace !== fromCell) {
          path.push(trace);
          trace = parent.get(trace)!;
        }
        path.reverse();
        if (isWater(nb, pack)) return { path, hitWater: nb, hitRiver: null };
        if (cells.r[nb]) return { path, hitWater: null, hitRiver: nb };
        return { path, hitWater: null, hitRiver: null };
      }

      if (isWater(nb, pack)) {
        // Don't traverse through water; only accept water if it was the target.
        continue;
      }

      if (cells.r[nb]) {
        // Joining an existing river creates a valid downstream confluence.
        const path: number[] = [];
        let trace = nb;
        while (trace !== fromCell) {
          path.push(trace);
          trace = parent.get(trace)!;
        }
        path.reverse();
        return { path, hitWater: null, hitRiver: nb };
      }

      depth.set(nb, d + 1);
      queue.push(nb);
    }
  }

  return { path: [], hitWater: null, hitRiver: null };
}

function getBasinId(riverId: number, parentById: Map<number, number>): number {
  let cur = riverId;
  const visited = new Set<number>();
  while (parentById.get(cur) && parentById.get(cur) !== cur && !visited.has(cur)) {
    visited.add(cur);
    cur = parentById.get(cur)!;
  }
  return cur;
}

/**
 * Snap Orogen V2 carved rivers onto FMG's packed Voronoi cell graph, populating
 * `pack.rivers`, `pack.cells.r`, `pack.cells.fl`, and `pack.cells.conf` while
 * strictly preserving all MapIntegrity river invariants.
 */
export function snapOrogenRivers(world: OrogenWorldData): void {
  const { cells, features } = pack;
  const n = cells.i.length;

  cells.fl = new Uint16Array(n);
  cells.r = new Uint16Array(n);
  cells.conf = new Uint8Array(n);
  pack.rivers = [];

  const { width, height, points: desiredPoints } = options.map.graph;
  const reaches = extractReaches(world, width, height);
  if (!reaches.length) {
    Lakes.cleanupLakeData();
    return;
  }

  const maxRivers = Math.max(40, Math.round(n / 35));
  const defaultWidthFactor = rn(1 / (desiredPoints / 10000) ** 0.25, 2);
  const mainStemWidthFactor = defaultWidthFactor * 1.2;
  const parentById = new Map<number, number>();
  let nextRiverId = 1;

  for (const reach of reaches) {
    if (pack.rivers.length >= maxRivers) break;

    const course: number[] = [];
    const pointFlux: number[] = [];
    const seen = new Set<number>();
    let parentRiverId = 0;
    let terminated = false;

    for (let i = 0; i < reach.points.length && !terminated; i++) {
      const pt = reach.points[i]!;
      const snapped = Pack.findCell(pt.x, pt.y);
      if (snapped === undefined || snapped < 0 || snapped >= n) continue;

      if (course.length === 0) {
        if (isWater(snapped, pack) || cells.r[snapped]) continue;
        course.push(snapped);
        pointFlux.push(qToFmgFlux(pt.q));
        seen.add(snapped);
        continue;
      }

      const prev = course[course.length - 1]!;
      if (snapped === prev) {
        pointFlux[pointFlux.length - 1] = Math.max(pointFlux[pointFlux.length - 1]!, qToFmgFlux(pt.q));
        continue;
      }
      if (seen.has(snapped)) continue;

      // Direct neighbor step
      if (cells.c[prev].includes(snapped)) {
        course.push(snapped);
        pointFlux.push(qToFmgFlux(pt.q));
        seen.add(snapped);
        if (isWater(snapped, pack)) {
          terminated = true;
        } else if (cells.r[snapped]) {
          parentRiverId = cells.r[snapped]!;
          terminated = true;
        }
        continue;
      }

      // Bridge gap across Voronoi cells
      const bridge = findLandBridge(prev, snapped, seen);
      if (!bridge.path.length) break;

      const targetQ = qToFmgFlux(pt.q);
      for (const stepCell of bridge.path) {
        if (seen.has(stepCell)) {
          terminated = true;
          break;
        }
        course.push(stepCell);
        pointFlux.push(targetQ);
        seen.add(stepCell);
        if (isWater(stepCell, pack)) {
          terminated = true;
          break;
        }
        if (cells.r[stepCell]) {
          parentRiverId = cells.r[stepCell]!;
          terminated = true;
          break;
        }
      }
    }

    if (course.length < 3) continue;

    // If the river ended on land without hitting water or a confluence, try stepping into an adjacent water/river cell.
    const lastCell = course[course.length - 1]!;
    if (!isWater(lastCell, pack) && !cells.r[lastCell]) {
      const waterNb = cells.c[lastCell].find(nb => isWater(nb, pack));
      if (waterNb !== undefined) {
        course.push(waterNb);
        pointFlux.push(pointFlux[pointFlux.length - 1]!);
      } else {
        const riverNb = cells.c[lastCell].find(nb => cells.r[nb] > 0 && !seen.has(nb));
        if (riverNb !== undefined) {
          course.push(riverNb);
          pointFlux.push(pointFlux[pointFlux.length - 1]!);
          parentRiverId = cells.r[riverNb]!;
        }
      }
    }

    // Enforce invariant: all cells except the final sink must be land cells.
    if (course.slice(0, -1).some(cell => isWater(cell, pack))) continue;

    const riverId = nextRiverId++;
    const source = course[0]!;
    const mouth = course[course.length - 2]!;
    const sink = course[course.length - 1]!;

    // Propagate monotonic downstream flux and claim river cells.
    let runningFlux = 0;
    for (let i = 0; i < course.length; i++) {
      const cell = course[i]!;
      const isLast = i === course.length - 1;
      const cellFlux = Math.max(runningFlux, pointFlux[i] ?? 35);
      runningFlux = cellFlux;

      if (isWater(cell, pack)) {
        const feature = features[cells.f[cell]];
        if (feature?.type === "lake") {
          feature.flux += cellFlux;
          if (!feature.river || cellFlux > (feature.enteringFlux ?? 0)) {
            feature.river = riverId;
            feature.enteringFlux = cellFlux;
          }
          if (!feature.inlets) feature.inlets = [riverId];
          else if (!feature.inlets.includes(riverId)) feature.inlets.push(riverId);
        }
        continue;
      }

      if (isLast && cells.r[cell]) {
        // Confluence on existing river cell
        cells.conf[cell] = Math.min(255, cells.conf[cell]! + Math.min(200, Math.round(cellFlux / 10)));
        cells.fl[cell] = Math.min(65000, cells.fl[cell]! + cellFlux);
      } else if (!cells.r[cell]) {
        cells.r[cell] = riverId;
        cells.fl[cell] = Math.min(65000, Math.max(cells.fl[cell]!, cellFlux));
      }
    }

    const parent = parentRiverId || 0;
    parentById.set(riverId, parent);

    const widthFactor = !parent || parent === riverId ? mainStemWidthFactor : defaultWidthFactor;
    const meanderedPoints = Rivers.addMeandering(course);
    const discharge = cells.fl[mouth] || runningFlux;
    const length = Rivers.getApproximateLength(meanderedPoints.map(([x, y]) => [x, y]));
    const sourceWidth = Rivers.getSourceWidth(cells.fl[source] || 35);
    const widthKm = Rivers.getWidth(
      Rivers.getOffset({
        flux: discharge,
        pointIndex: meanderedPoints.length,
        widthFactor,
        startingWidth: sourceWidth
      })
    );

    const hasFrozen = course.slice(0, -1).some(cell => grid.cells.temp[cells.g[cell]] <= 0);
    const group = hasFrozen && !isWater(sink, pack) ? "frozen" : DEFAULT_RIVER_GROUP;

    pack.rivers.push({
      i: riverId,
      source,
      mouth,
      discharge,
      length,
      width: widthKm,
      widthFactor,
      sourceWidth,
      parent,
      basin: getBasinId(riverId, parentById),
      name: "",
      type: "River",
      group: group || DEFAULT_RIVER_GROUP,
      cells: course,
      tags: []
    } satisfies River);
  }

  Lakes.cleanupLakeData();
}
