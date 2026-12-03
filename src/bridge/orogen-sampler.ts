import type { OrogenWorldData } from "./orogen-spec";
import { clampLatDeg, fmgPointToLonLat, wrapLonDeg } from "./world-projection";

const DEG_TO_RAD = Math.PI / 180;
const samplers = new WeakMap<OrogenWorldData, OrogenSampler>();

export interface OrogenSample {
  lonDeg: number;
  latDeg: number;
  /** Canonical longitude fraction, 0 at −180°. */
  u: number;
  /** Latitude fraction, 0 at the north pole. */
  v: number;
}

/**
 * One geographic sample shared by every Orogen field for a cell. Grid samples are
 * precomputed; pack cells read their parent grid sample (`pack.cells.g`) so the
 * physical fields agree with the height the pack was built from.
 */
export class OrogenSampler {
  readonly world: OrogenWorldData;
  readonly width: number;
  readonly height: number;
  readonly grid: typeof grid;
  private readonly gridU: Float64Array;
  private readonly gridV: Float64Array;

  constructor(world: OrogenWorldData, width: number, height: number) {
    this.world = world;
    this.width = width;
    this.height = height;
    this.grid = grid;

    const count = grid.points.length;
    this.gridU = new Float64Array(count);
    this.gridV = new Float64Array(count);
    for (let cellId = 0; cellId < count; cellId++) {
      const [x, y] = grid.points[cellId]!;
      const [lonDeg, latDeg] = fmgPointToLonLat(x, y, width, height, world.antimeridianLon);
      this.gridU[cellId] = (wrapLonDeg(lonDeg) + 180) / 360;
      this.gridV[cellId] = (90 - clampLatDeg(latDeg)) / 180;
    }
  }

  sampleAt(x: number, y: number): OrogenSample {
    const [lonDeg, latDeg] = fmgPointToLonLat(x, y, this.width, this.height, this.world.antimeridianLon);
    return {
      lonDeg,
      latDeg,
      u: (wrapLonDeg(lonDeg) + 180) / 360,
      v: (90 - clampLatDeg(latDeg)) / 180
    };
  }

  gridSample(cellId: number): OrogenSample {
    const u = this.gridU[cellId] ?? 0;
    const v = this.gridV[cellId] ?? 0;
    return { lonDeg: u * 360 - 180, latDeg: 90 - v * 180, u, v };
  }

  packSample(cellId: number): OrogenSample {
    const [x, y] = pack.cells.p[cellId]!;
    return this.sampleAt(x, y);
  }

  /** Real-area factor of a map y coordinate: 1 at the equator, 0 at the poles. */
  areaFactorAtY(y: number): number {
    return Math.cos((90 - (y / this.height) * 180) * DEG_TO_RAD);
  }

  bilinear(arr: ArrayLike<number>, w: number, h: number, sample: OrogenSample): number {
    const px = sample.u * w - 0.5;
    const py = Math.max(0, Math.min(h - 1, sample.v * h - 0.5));
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const fx = px - x0;
    const fy = py - y0;
    const cx0 = ((x0 % w) + w) % w;
    const cx1 = (cx0 + 1) % w;
    const cy0 = Math.max(0, Math.min(h - 1, y0));
    const cy1 = Math.max(0, Math.min(h - 1, y0 + 1));
    const v00 = arr[cy0 * w + cx0] ?? 0;
    const v10 = arr[cy0 * w + cx1] ?? 0;
    const v01 = arr[cy1 * w + cx0] ?? 0;
    const v11 = arr[cy1 * w + cx1] ?? 0;
    return v00 * (1 - fx) * (1 - fy) + v10 * fx * (1 - fy) + v01 * (1 - fx) * fy + v11 * fx * fy;
  }

  nearest(arr: ArrayLike<number>, w: number, h: number, sample: OrogenSample): number {
    const px = Math.floor(sample.u * w);
    const py = Math.floor(sample.v * h);
    const cx = ((px % w) + w) % w;
    const cy = Math.max(0, Math.min(h - 1, py));
    return arr[cy * w + cx] ?? 0;
  }
}

/** The sampler for this world, rebuilt if the map size or the active grid changes. */
export function samplerFor(world: OrogenWorldData): OrogenSampler {
  const { width, height } = options.map.graph;
  const existing = samplers.get(world);
  if (existing && existing.width === width && existing.height === height && existing.grid === grid) return existing;
  const sampler = new OrogenSampler(world, width, height);
  samplers.set(world, sampler);
  return sampler;
}
