import { describe, expect, it } from "vitest";
import { detailPaintedLayer, detailPayloadOf, tileRange } from "./orogen-detail";
import { DEFAULT_PAINTER_OPTIONS } from "./orogen-layer-painter";
import { createDefaultOrogenSpec, type OrogenWorldData } from "./orogen-spec";

function places(lon0: number, lon1: number, lat0: number, lat1: number): Array<readonly [number, number]> {
  const out: Array<readonly [number, number]> = [];
  for (let row = 0; row <= 8; row++) {
    for (let col = 0; col <= 8; col++) {
      out.push([lon0 + ((lon1 - lon0) * col) / 8, lat0 + ((lat1 - lat0) * row) / 8]);
    }
  }
  return out;
}

describe("orogen-detail LOD", () => {
  it("only paints terrain and heightmap with fine tiles", () => {
    expect(detailPaintedLayer({ ...DEFAULT_PAINTER_OPTIONS, layer: "terrain" })).toBe(true);
    expect(detailPaintedLayer({ ...DEFAULT_PAINTER_OPTIONS, layer: "heightmap" })).toBe(true);
    expect(detailPaintedLayer({ ...DEFAULT_PAINTER_OPTIONS, layer: "koppen" })).toBe(false);
  });

  it("asks for tiles only once the view out-resolves the base texture", () => {
    expect(tileRange(places(-180, 180, -85, 85), 900, 2048, 150, 9, 31)).toBeNull();
    const zoomed = tileRange(places(10, 20, 30, 40), 900, 2048, 150, 9, 31);
    expect(zoomed).not.toBeNull();
    expect(zoomed!.L).toBeGreaterThanOrEqual(4);
    expect(zoomed!.tx1).toBeGreaterThanOrEqual(zoomed!.tx0);
  });

  it("builds a detail payload from the finished world", () => {
    const world = {
      mesh: { numCells: 160001 },
      numericSeed: 42,
      raster: { drivers: {} },
      rivers: { lat: new Float32Array(0) },
      climate: {},
      stats: {}
    } as unknown as OrogenWorldData;
    const payload = detailPayloadOf(world);
    expect(payload.cells).toBe(160001);
    expect(payload.seed).toBe(42);
    expect(payload.raster).toBe(world.raster);
    expect(createDefaultOrogenSpec("x").terrainDetail).toBe("fast");
  });
});
