import { describe, expect, it, vi } from "vitest";
import type { OrogenCache } from "./orogen-cache";
import { collectOrogenTransfers, runOrogenGeneration } from "./orogen-runner";
import { OrogenService } from "./orogen-service";
import {
  createDefaultOrogenSpec,
  findBestAntimeridianLon,
  hashOrogenSpec,
  normalizeOrogenSpec,
  type OrogenProgress,
  type OrogenWorldData,
  simulationParams,
  terrainParams
} from "./orogen-spec";

function checksumBytes(arr: ArrayLike<number>): number {
  let hash = 2166136261;
  const step = Math.max(1, Math.floor(arr.length / 4096));
  for (let i = 0; i < arr.length; i += step) {
    hash ^= Math.round(arr[i] ?? 0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

describe("orogen-spec", () => {
  it("normalizes defaults and validates ranges", () => {
    const spec = createDefaultOrogenSpec("AstralTest");
    expect(spec.seed).toBe("AstralTest");
    expect(spec.quality).toBe("fast");
    expect(spec.terrainDetail).toBe("fast");
    expect(spec.plates.count).toBe(80);
    expect(spec.climate.precipScale).toBe(1);
    expect(spec.antimeridianLon).toBe("auto");

    expect(() => normalizeOrogenSpec({ plates: { count: 2 } })).toThrow();
    expect(() => normalizeOrogenSpec({ antimeridianLon: 180 })).toThrow();
  });

  it("keeps simulation and terrain detail independent", () => {
    expect(simulationParams("fast").meshCells).toBe(40000);
    expect(terrainParams("fast").terrainCells).toBe(160000);
    expect(terrainParams("high").terrainCells).toBe(640000);
    expect(terrainParams("high").rasterWidth).toBe(4096);

    const crisp = createDefaultOrogenSpec("split", { quality: "preview", terrainDetail: "high" });
    expect(crisp.quality).toBe("preview");
    expect(crisp.terrainDetail).toBe("high");
    expect(hashOrogenSpec(normalizeOrogenSpec({ ...crisp, terrainDetail: "fast" }))).not.toBe(hashOrogenSpec(crisp));
  });

  it("hashes physical inputs deterministically and ignores seam longitude", () => {
    const a = createDefaultOrogenSpec("world-1", { antimeridianLon: "auto" });
    const b = createDefaultOrogenSpec("world-1", { antimeridianLon: 45 });
    const c = createDefaultOrogenSpec("world-2", { antimeridianLon: 45 });

    expect(hashOrogenSpec(a)).toBe(hashOrogenSpec(b));
    expect(hashOrogenSpec(a)).not.toBe(hashOrogenSpec(c));
  });

  it("finds the widest open-ocean corridor including wrap-around seams", () => {
    const w = 72;
    const h = 36;
    // All land except a 10-column ocean strip centered around lon 0 (px = 36).
    const ocean = new Uint8Array(w * h);
    for (let py = 0; py < h; py++) {
      for (let px = 31; px <= 41; px++) {
        ocean[py * w + px] = 1;
      }
    }
    const lon = findBestAntimeridianLon(ocean, w, h);
    expect(Math.abs(lon)).toBeLessThan(15);
  });
});

describe("orogen-runner and OrogenService", () => {
  it("deterministically runs Present + Finish and populates climate, rivers, geology, and farming", {
    timeout: 60000
  }, async () => {
    const spec = createDefaultOrogenSpec("determinism-seed", {
      quality: "preview",
      terrainDetail: "preview",
      plates: { count: 24, continents: 3, landCoverage: 0.35 }
    });

    const stages: OrogenProgress[] = [];
    const first = await runOrogenGeneration(spec, { onProgress: p => stages.push(p) });
    const second = await runOrogenGeneration(spec);

    expect(stages.length).toBeGreaterThan(5);
    expect(stages.at(-1)?.pct).toBe(100);

    expect(first.raster.w).toBe(512);
    expect(first.raster.h).toBe(256);
    expect(first.antimeridianLon).toBe(second.antimeridianLon);

    // Identical physical outputs for identical seed + spec.
    expect(checksumBytes(first.raster.heightM)).toBe(checksumBytes(second.raster.heightM));
    expect(checksumBytes(first.raster.ocean)).toBe(checksumBytes(second.raster.ocean));
    expect(checksumBytes(first.climate.raster!.koppen)).toBe(checksumBytes(second.climate.raster!.koppen));

    // Verify Orogen V2 subsystems are populated.
    expect(first.climate.raster?.koppen.length).toBe(512 * 256);
    expect(first.raster.geology?.rock.length).toBe(512 * 256);
    expect(first.raster.geology?.deposits).toBeTruthy();
    expect(first.raster.geology!.deposits!.cells.length).toBeGreaterThan(0);
    expect(first.raster.farming?.soil.length).toBe(512 * 256);
    expect(first.raster.farming?.kind.length).toBe(512 * 256);
    expect(first.rivers.lat.length).toBeGreaterThan(0);
    expect(first.rivers.q.length).toBe(first.rivers.lat.length);

    // Auto-antimeridian selects a meridian at least as oceanic as the global mean.
    const totalPixels = first.raster.w * first.raster.h;
    let totalOcean = 0;
    for (let i = 0; i < totalPixels; i++) totalOcean += first.raster.ocean[i];
    const globalOceanShare = totalOcean / totalPixels;

    const seamCol = Math.max(
      0,
      Math.min(first.raster.w - 1, Math.floor(((first.antimeridianLon + 180) / 360) * first.raster.w))
    );
    let seamOcean = 0;
    for (let py = 0; py < first.raster.h; py++) {
      seamOcean += first.raster.ocean[py * first.raster.w + seamCol];
    }
    expect(seamOcean / first.raster.h).toBeGreaterThanOrEqual(globalOceanShare * 0.9);

    // Transferable list contains unique ArrayBuffers.
    const transfers = collectOrogenTransfers(first);
    expect(transfers.length).toBeGreaterThan(10);
    expect(new Set(transfers).size).toBe(transfers.length);
  });

  it("serves cached worlds and updates antimeridian override without regenerating", { timeout: 60000 }, async () => {
    const store = new Map<string, OrogenWorldData>();
    const memoryCache = {
      get: vi.fn(async (key: string) => store.get(key) ?? null),
      set: vi.fn(async (key: string, world: OrogenWorldData) => {
        store.set(key, world);
      }),
      clear: vi.fn(async () => {
        store.clear();
      })
    } as unknown as OrogenCache;

    const service = new OrogenService(memoryCache);
    const spec = createDefaultOrogenSpec("cache-seed", { quality: "preview", terrainDetail: "preview" });

    const created = await service.generate(spec);
    expect(memoryCache.set).toHaveBeenCalledTimes(1);

    const cached = await service.generate({ ...spec, antimeridianLon: -42.5 });
    expect(memoryCache.get).toHaveBeenCalledTimes(2);
    expect(memoryCache.set).toHaveBeenCalledTimes(1);
    expect(cached.antimeridianLon).toBe(-42.5);
    expect(cached.raster.heightM).toBe(created.raster.heightM);
  });
});
