import { describe, expect, it, vi } from "vitest";
import { globeUvToLonLat, lonLatToUnitSphere } from "./globe-stage";
import { blitEquirectRotated, fmgToOrogenShiftFraction, orogenToFmgShiftFraction } from "./orogen-layer-painter";

describe("globe-stage & equirectangular shift geometry", () => {
  it("converts GlobeView UV coordinates to canonical lon/lat degrees", () => {
    expect(globeUvToLonLat(0, 0.5)).toEqual([-180, 0]);
    expect(globeUvToLonLat(0.5, 0.5)).toEqual([0, 0]);
    expect(globeUvToLonLat(0.75, 0.5)).toEqual([90, 0]);
    expect(globeUvToLonLat(0.5, 1)).toEqual([0, 90]);
    expect(globeUvToLonLat(0.5, 0)).toEqual([0, -90]);
  });

  it("maps lon/lat onto Orogen's Three.js unit sphere matching lookAt/uvAt axes", () => {
    // lon 0, lat 0 -> +x
    const [x0, y0, z0] = lonLatToUnitSphere(0, 0);
    expect(x0).toBeCloseTo(1, 6);
    expect(y0).toBeCloseTo(0, 6);
    expect(z0).toBeCloseTo(0, 6);

    // lon +90E, lat 0 -> -z
    const [x90, y90, z90] = lonLatToUnitSphere(90, 0);
    expect(x90).toBeCloseTo(0, 6);
    expect(y90).toBeCloseTo(0, 6);
    expect(z90).toBeCloseTo(-1, 6);

    // North pole -> +y
    const [xn, yn, zn] = lonLatToUnitSphere(25, 90);
    expect(xn).toBeCloseTo(0, 6);
    expect(yn).toBeCloseTo(1, 6);
    expect(zn).toBeCloseTo(0, 6);
  });

  it("computes inverse horizontal wrap fractions for any antimeridian longitude", () => {
    for (const lon of [-180, -120, -45, 0, 37.5, 142.5, 179]) {
      const f2o = fmgToOrogenShiftFraction(lon);
      const o2f = orogenToFmgShiftFraction(lon);
      expect(f2o).toBeGreaterThanOrEqual(0);
      expect(f2o).toBeLessThan(1);
      expect(o2f).toBeGreaterThanOrEqual(0);
      expect(o2f).toBeLessThan(1);
      expect((f2o + o2f) % 1).toBeCloseTo(0, 6);
    }
  });

  it("splits rotated equirectangular blits into two wrap-around drawImage slices", () => {
    const drawImage = vi.fn();
    const clearRect = vi.fn();
    const ctx = { drawImage, clearRect } as unknown as CanvasRenderingContext2D;
    const src = {} as CanvasImageSource;

    blitEquirectRotated(src, 2000, 1000, ctx, 1000, 500, 0.25);
    expect(clearRect).toHaveBeenCalledWith(0, 0, 1000, 500);
    expect(drawImage).toHaveBeenCalledTimes(2);
    expect(drawImage).toHaveBeenNthCalledWith(1, src, 500, 0, 1500, 1000, 0, 0, 750, 500);
    expect(drawImage).toHaveBeenNthCalledWith(2, src, 0, 0, 500, 1000, 750, 0, 250, 500);
  });
});
