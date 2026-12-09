// Flat, projected layout for a RegionMap. Pure geometry: no pack, cells or renderers.
import { Delaunay } from "d3";
import type { WorldRegionMap } from "@/model/system/world-regions";

export interface MapPoint {
  x: number;
  y: number;
}

export interface RegionPolygon {
  regionId: string;
  points: MapPoint[];
}

export interface RegionMapLayout {
  size: number;
  cx: number;
  cy: number;
  radius: number;
  polygons: Map<string, MapPoint[]>;
  centers: Map<string, MapPoint>;
  burgs: Map<string, MapPoint>;
}

/** Lay a RegionMap out on a flat unit disk projected into a square SVG. */
export function layoutRegionMap(map: WorldRegionMap, size = 420): RegionMapLayout {
  const cx = size / 2;
  const cy = size / 2;
  const radius = Math.max(1, size / 2 - 10);
  const project = (point: { x: number; y: number }): MapPoint => ({
    x: cx + point.x * radius,
    y: cy + point.y * radius
  });
  const centers = new Map(map.regions.map(region => [region.id, project(region)]));
  const polygons = new Map<string, MapPoint[]>();

  if (map.regions.length === 1) {
    polygons.set(map.regions[0]!.id, [
      project({ x: -1, y: -1 }),
      project({ x: 1, y: -1 }),
      project({ x: 1, y: 1 }),
      project({ x: -1, y: 1 })
    ]);
  } else if (map.regions.length > 1) {
    const delaunay = Delaunay.from(
      map.regions,
      region => region.x,
      region => region.y
    );
    const voronoi = delaunay.voronoi([-1.1, -1.1, 1.1, 1.1]);
    for (const [index, region] of map.regions.entries()) {
      const cell = voronoi.cellPolygon(index);
      if (cell)
        polygons.set(
          region.id,
          cell.map(([x, y]) => project({ x, y }))
        );
    }
  }

  const burgs = new Map<string, MapPoint>();
  for (const burg of map.burgs) {
    const region = map.regions.find(entry => entry.id === burg.regionId);
    if (region) burgs.set(burg.id, project(region));
  }

  return { size, cx, cy, radius, polygons, centers, burgs };
}

/** Which region contains a screen point, or undefined outside the disk. */
export function regionAt(layout: RegionMapLayout, x: number, y: number): string | undefined {
  if (Math.hypot(x - layout.cx, y - layout.cy) > layout.radius) return undefined;
  for (const [regionId, points] of layout.polygons) {
    if (pointInPolygon(x, y, points)) return regionId;
  }
  return undefined;
}

/** Which burg is nearest a screen point, within `hitRadius`. */
export function burgAt(layout: RegionMapLayout, x: number, y: number, hitRadius = 9): string | undefined {
  let nearest: { id: string; distance: number } | undefined;
  for (const [burgId, point] of layout.burgs) {
    const distance = Math.hypot(x - point.x, y - point.y);
    if (distance > hitRadius) continue;
    if (!nearest || distance < nearest.distance) nearest = { id: burgId, distance };
  }
  return nearest?.id;
}

/** Ray-casting point-in-polygon for the Voronoi cells. */
export function pointInPolygon(x: number, y: number, points: readonly MapPoint[]): boolean {
  let inside = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    const xi = points[index]!.x;
    const yi = points[index]!.y;
    const xj = points[previous]!.x;
    const yj = points[previous]!.y;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
