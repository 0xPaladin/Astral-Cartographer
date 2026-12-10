// Projected Natural Earth 1 layout for a RegionMap. Pure geometry: no pack, cells or renderers.
import { Delaunay, type GeoRawProjection, geoGraticule10, geoNaturalEarth1, geoNaturalEarth1Raw, geoPath } from "d3";
import type { WorldRegion, WorldRegionMap } from "@/model/system/world-regions";

export const DEFAULT_REGION_MAP_WIDTH = 620;
export const DEFAULT_REGION_MAP_HEIGHT = 320;
const MAP_PADDING = 8;
const naturalEarthRaw = geoNaturalEarth1Raw as unknown as GeoRawProjection;

export interface MapPoint {
  x: number;
  y: number;
}

export interface RegionMapSize {
  width: number;
  height: number;
}

export interface RegionMapLayout {
  width: number;
  height: number;
  padding: number;
  centerLonDeg: number;
  scale: number;
  tx: number;
  ty: number;
  spherePath: string;
  graticulePath: string;
  polygons: Map<string, MapPoint[]>;
  centers: Map<string, MapPoint>;
  burgs: Map<string, MapPoint>;
  routePaths: Map<string, string>;
}

function wrapLon(lonDeg: number): number {
  return ((((lonDeg + 180) % 360) + 360) % 360) - 180;
}

function regionLonLat(region: WorldRegion, centerLonDeg: number): [number, number] {
  const lon = region.lon ?? wrapLon(region.x * 180 + centerLonDeg);
  const lat = region.lat ?? Math.max(-89.5, Math.min(89.5, -region.y * 90));
  return [lon, lat];
}

function resolveSize(size: number | RegionMapSize): RegionMapSize {
  if (typeof size === "number") {
    const width = Math.max(120, Math.round(size));
    const height = Math.max(64, Math.round((width * DEFAULT_REGION_MAP_HEIGHT) / DEFAULT_REGION_MAP_WIDTH));
    return { width, height };
  }
  return {
    width: Math.max(120, Math.round(size.width)),
    height: Math.max(64, Math.round(size.height))
  };
}

/** Lay a RegionMap out onto a d3.geoNaturalEarth1() projection with Voronoi cells. */
export function layoutRegionMap(
  map: WorldRegionMap,
  size: number | RegionMapSize = { width: DEFAULT_REGION_MAP_WIDTH, height: DEFAULT_REGION_MAP_HEIGHT }
): RegionMapLayout {
  const { width, height } = resolveSize(size);
  const padding = Math.min(MAP_PADDING, Math.floor(Math.min(width, height) * 0.05));
  const centerLonDeg = map.centerLonDeg ?? 0;

  const projection = geoNaturalEarth1()
    .rotate([-centerLonDeg, 0])
    .fitExtent(
      [
        [padding, padding],
        [width - padding, height - padding]
      ],
      { type: "Sphere" }
    );
  const pathGen = geoPath(projection);
  const spherePath = pathGen({ type: "Sphere" }) ?? "";
  const graticulePath = pathGen(geoGraticule10()) ?? "";
  const scale = projection.scale();
  const [tx, ty] = projection.translate();

  const regionById = new Map<string, WorldRegion>();
  const coordsById = new Map<string, [number, number]>();
  const centers = new Map<string, MapPoint>();
  for (const region of map.regions) {
    regionById.set(region.id, region);
    const lonLat = regionLonLat(region, centerLonDeg);
    coordsById.set(region.id, lonLat);
    const projected = projection(lonLat);
    centers.set(region.id, projected ? { x: projected[0], y: projected[1] } : { x: tx, y: ty });
  }

  const polygons = new Map<string, MapPoint[]>();
  if (map.regions.length === 1) {
    polygons.set(map.regions[0]!.id, [
      { x: 0, y: 0 },
      { x: width, y: 0 },
      { x: width, y: height },
      { x: 0, y: height }
    ]);
  } else if (map.regions.length > 1) {
    const delaunay = Delaunay.from(
      map.regions,
      region => centers.get(region.id)!.x,
      region => centers.get(region.id)!.y
    );
    const voronoi = delaunay.voronoi([0, 0, width, height]);
    for (const [index, region] of map.regions.entries()) {
      const cell = voronoi.cellPolygon(index);
      if (cell)
        polygons.set(
          region.id,
          cell.map(([x, y]) => ({ x, y }))
        );
    }
  }

  const burgs = new Map<string, MapPoint>();
  const burgRegionById = new Map<string, string>();
  for (const burg of map.burgs) {
    const center = centers.get(burg.regionId);
    if (center) {
      burgs.set(burg.id, center);
      burgRegionById.set(burg.id, burg.regionId);
    }
  }

  const routePaths = new Map<string, string>();
  for (const route of map.routes) {
    const fromRegionId = burgRegionById.get(route.from);
    const toRegionId = burgRegionById.get(route.to);
    const fromLonLat = fromRegionId ? coordsById.get(fromRegionId) : undefined;
    const toLonLat = toRegionId ? coordsById.get(toRegionId) : undefined;
    if (!fromLonLat || !toLonLat) continue;
    const d = pathGen({ type: "LineString", coordinates: [fromLonLat, toLonLat] });
    if (d) routePaths.set(`${route.from}->${route.to}`, d);
  }

  return {
    width,
    height,
    padding,
    centerLonDeg,
    scale,
    tx,
    ty,
    spherePath,
    graticulePath,
    polygons,
    centers,
    burgs,
    routePaths
  };
}

function naturalEarthContains(layout: RegionMapLayout, x: number, y: number): boolean {
  const raw = naturalEarthRaw.invert?.((x - layout.tx) / layout.scale, (layout.ty - y) / layout.scale);
  return Boolean(raw && Math.abs(raw[0]) <= Math.PI + 1e-4 && Math.abs(raw[1]) <= Math.PI / 2 + 1e-4);
}

/** Which region contains a screen point, or undefined outside the Natural Earth globe. */
export function regionAt(layout: RegionMapLayout, x: number, y: number): string | undefined {
  if (!naturalEarthContains(layout, x, y)) return undefined;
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
