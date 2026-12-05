import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { orogenElevationToFmgHeight } from "../world-projection";
import { runSkinGeneration } from "./skin-generator";
import { defaultSkinSpec, hashSkinSpec, type SkinSpec } from "./skin-spec";

function checksum(arr: Int16Array | Uint8Array): string {
  return createHash("sha1")
    .update(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength))
    .digest("hex");
}

function fmgHeights(world: ReturnType<typeof runSkinGeneration>): number[] {
  const heights: number[] = [];
  for (let i = 0; i < world.raster.heightM.length; i++) {
    heights.push(
      orogenElevationToFmgHeight(world.raster.heightM[i]!, world.raster.ocean[i]! >= 1, world.raster.water[i]!)
    );
  }
  return heights;
}

const spec = (patch: Partial<SkinSpec> = {}): SkinSpec => ({
  ...defaultSkinSpec("lunar", "skin-test", { tempC: "-20", atmosphere: "Trace" }),
  ...patch
});

describe("skin-generator", () => {
  it("is deterministic and keeps the raster's period over longitude", () => {
    const a = runSkinGeneration(spec(), { rasterWidth: 128 });
    const b = runSkinGeneration(spec(), { rasterWidth: 128 });
    expect(a.kind).toBe("skin");
    expect(a.raster.w).toBe(128);
    expect(a.raster.h).toBe(64);
    expect(checksum(a.raster.heightM)).toBe(checksum(b.raster.heightM));
    expect(checksum(a.climate.raster!.tAnnual)).toBe(checksum(b.climate.raster!.tAnnual));
    expect(a.spec.seed).toBe("skin-test");
    expect(a.stats.craters).toBeGreaterThan(0);

    // With no craters the sphere noise is smooth, so the two sides of the seam agree.
    const smoothWorld = runSkinGeneration(spec({ cratering: 0 }), { rasterWidth: 128 });
    let worst = 0;
    for (let y = 0; y < smoothWorld.raster.h; y++) {
      const row = y * smoothWorld.raster.w;
      worst = Math.max(
        worst,
        Math.abs(smoothWorld.raster.heightM[row]! - smoothWorld.raster.heightM[row + smoothWorld.raster.w - 1]!)
      );
    }
    expect(worst).toBeLessThan(800);
  });

  it("authors lunar heights into FMG's exo-biome bands", () => {
    const world = runSkinGeneration(spec({ cratering: 1 }), { rasterWidth: 256 });
    const heights = fmgHeights(world);
    expect(Math.max(...heights)).toBeGreaterThanOrEqual(62); // crater ejecta ridge
    expect(Math.min(...heights)).toBe(20); // dry floors sit at sea level, never below
    expect(world.raster.water.some(value => value !== 0)).toBe(false);
  });

  it("builds a martian shield high enough to be Tharsis", () => {
    const world = runSkinGeneration(spec({ archetype: "martian", cratering: 0.6 }), { rasterWidth: 256 });
    expect(Math.max(...fmgHeights(world))).toBeGreaterThanOrEqual(68);
  });

  it("blends the martian dichotomy smoothly across the equator without a step cliff", () => {
    const world = runSkinGeneration(spec({ archetype: "martian", cratering: 0 }), { rasterWidth: 256 });
    const midY = world.raster.h >> 1;
    const diffs: number[] = [];
    for (let x = 0; x < world.raster.w; x++) {
      const north = world.raster.heightM[(midY - 1) * world.raster.w + x]!;
      const south = world.raster.heightM[midY * world.raster.w + x]!;
      diffs.push(Math.abs(north - south));
    }
    diffs.sort((a, b) => a - b);
    expect(diffs[diffs.length >> 1]!).toBeLessThan(300);
  });

  it("floods only the polar ground on titan", () => {
    const world = runSkinGeneration(spec({ archetype: "titan", liquids: 0.3 }), { rasterWidth: 128 });
    let wet = 0;
    for (let y = 0; y < world.raster.h; y++) {
      const lat = 90 - ((y + 0.5) / world.raster.h) * 180;
      for (let x = 0; x < world.raster.w; x++) {
        if (!world.raster.water[y * world.raster.w + x]) continue;
        wet++;
        expect(Math.abs(lat)).toBeGreaterThan(55);
      }
    }
    expect(wet).toBeGreaterThan(0);
  });

  it("hashes every input into a distinct skin", () => {
    expect(hashSkinSpec(spec())).toBe(hashSkinSpec(spec()));
    expect(hashSkinSpec(spec())).not.toBe(hashSkinSpec(spec({ cratering: 0.2 })));
    expect(hashSkinSpec(spec())).not.toBe(hashSkinSpec(spec({ liquids: 0.4 })));
    expect(hashSkinSpec(spec())).not.toBe(hashSkinSpec(spec({ tempC: 40 })));
  });
});
