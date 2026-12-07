import { describe, expect, it, vi } from "vitest";
import type { OrogenCache } from "./orogen-cache";
import { collectOrogenTransfers, runOrogenGeneration, runOrogenTerrain } from "./orogen-runner";
import { OrogenService } from "./orogen-service";
import {
  createDefaultOrogenSpec,
  findBestAntimeridianLon,
  hashOrogenSpec,
  normalizeOrogenSpec,
  type OrogenProgress,
  type OrogenSpec,
  type OrogenWorldData,
  simulationParams,
  terrainParams
} from "./orogen-spec";
import { defaultSkinSpec, hashSkinSpec, type SkinSpec } from "./skin/skin-spec";
import type { PlanetWorldData, SkinWorldData } from "./world-data";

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

  it("runs fast terrain-only generation without climate, rivers, or cache pollution", { timeout: 60000 }, async () => {
    const spec = createDefaultOrogenSpec("terrain-only-seed", {
      quality: "preview",
      terrainDetail: "preview",
      plates: { count: 24, continents: 3, landCoverage: 0.35 }
    });

    const terrain = await runOrogenTerrain(spec, { rasterWidth: 256 });
    expect(terrain.raster.w).toBe(256);
    expect(terrain.raster.h).toBe(128);
    expect(terrain.raster.heightM.length).toBe(256 * 128);
    expect(terrain.raster.ocean.length).toBe(256 * 128);
    expect(terrain.climate.raster).toBeNull();
    expect(terrain.raster.geology).toBeNull();
    expect(terrain.raster.farming).toBeNull();
    expect(terrain.rivers.lat.length).toBe(0);
    expect(terrain.stats.terrainOnly).toBe(true);

    // OrogenService.generateTerrain must not write terrain-only payloads into the full-world cache.
    const cache = memoryCache();
    const fullRunner = vi.fn(async (s: OrogenSpec) => stubOrogenWorld(s));
    const service = new OrogenService(cache, { orogen: fullRunner });
    const preview = await service.generateTerrain(spec, { priority: "background", rasterWidth: 256 });
    expect(preview.stats.terrainOnly).toBe(true);
    expect(cache.set).not.toHaveBeenCalled();

    await service.generate(spec);
    expect(fullRunner).toHaveBeenCalledTimes(1);
    expect(cache.set).toHaveBeenCalledTimes(1);

    // Subsequent terrain preview reuses the cached full world when present.
    const fromFullCache = await service.generateTerrain(spec);
    expect(fromFullCache.stats.terrainOnly).toBeUndefined();
  });
});

function stubSkinWorld(spec: SkinSpec): SkinWorldData {
  return {
    kind: "skin",
    cacheKey: hashSkinSpec(spec),
    spec,
    numericSeed: 7,
    antimeridianLon: 0,
    raster: {
      w: 4,
      h: 2,
      heightM: new Int16Array(8),
      ocean: new Uint8Array(8),
      water: new Uint8Array(8),
      geology: null,
      farming: null
    },
    rivers: {
      start: new Int32Array(0),
      lat: new Float32Array(0),
      lon: new Float32Array(0),
      q: new Float32Array(0),
      season: new Float32Array(0)
    },
    climate: {} as SkinWorldData["climate"],
    stats: {},
    timingsMs: {}
  };
}

function stubOrogenWorld(spec: OrogenSpec): OrogenWorldData {
  return {
    kind: "orogen",
    cacheKey: hashOrogenSpec(spec),
    spec,
    numericSeed: 9,
    antimeridianLon: 0,
    mesh: { numCells: 1, xyz: new Float32Array(3), adjOffset: new Int32Array(2), adjList: new Int32Array(0) },
    heightKm: new Float32Array(1),
    shade: new Float32Array(1),
    raster: {
      w: 4,
      h: 2,
      heightM: new Int16Array(8),
      ocean: new Uint8Array(8),
      water: new Uint8Array(8),
      geology: null,
      farming: null
    },
    rivers: {
      start: new Int32Array(0),
      lat: new Float32Array(0),
      lon: new Float32Array(0),
      q: new Float32Array(0),
      season: new Float32Array(0)
    },
    climate: {} as OrogenWorldData["climate"],
    stats: {},
    timingsMs: {}
  };
}

function memoryCache(store = new Map<string, PlanetWorldData>()): OrogenCache {
  return {
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    set: vi.fn(async (key: string, world: PlanetWorldData) => {
      store.set(key, world);
    }),
    clear: vi.fn(async () => {
      store.clear();
    })
  } as unknown as OrogenCache;
}

describe("OrogenService background queue", () => {
  it("runs previews FIFO behind each other and leaves currentWorld alone", async () => {
    const order: string[] = [];
    const cache = memoryCache();
    const skin = vi.fn(async (spec: SkinSpec) => {
      order.push(`skin:${spec.seed}`);
      return stubSkinWorld(spec);
    });
    const orogen = vi.fn(async (spec: OrogenSpec) => {
      order.push(`orogen:${spec.seed}`);
      return stubOrogenWorld(spec);
    });
    const service = new OrogenService(cache, { orogen, skin });
    const preset = { archetype: "lunar" as const };

    const first = service.generateSkin({ ...preset, seed: "bg-1" }, { priority: "background", skipCache: true });
    const second = service.generateSkin({ ...preset, seed: "bg-2" }, { priority: "background", skipCache: true });
    const interactive = service.generate(createDefaultOrogenSpec("fg"), { skipCache: true });

    await Promise.all([first, second, interactive]);

    expect(order.filter(entry => entry.startsWith("skin:"))).toEqual(["skin:bg-1", "skin:bg-2"]);
    expect(order).toContain("orogen:fg");
    expect(service.getCurrentWorld()?.spec.seed).toBe("fg");
    // skipCache skips the write too: previews never enter IndexedDB.
    expect(cache.set).not.toHaveBeenCalled();
  });

  it("serves a cached skin without generating a second one", async () => {
    const cache = memoryCache();
    const skin = vi.fn(async (spec: SkinSpec) => stubSkinWorld(spec));
    const service = new OrogenService(cache, { skin });
    const spec = defaultSkinSpec("lunar", "cached-skin");

    await service.generateSkin(spec);
    const cached = await service.generateSkin(spec);

    expect(skin).toHaveBeenCalledTimes(1);
    expect(cached.kind).toBe("skin");
    expect(cache.get).toHaveBeenCalledTimes(2);
  });

  it("skips full-world cache when generating lo-res skin previews", async () => {
    const cache = memoryCache();
    const skin = vi.fn(async (spec: SkinSpec) => stubSkinWorld(spec));
    const service = new OrogenService(cache, { skin });
    const spec = defaultSkinSpec("lunar", "lores-skin");

    await service.generateSkin(spec, { priority: "background", rasterWidth: 256 });
    expect(skin).toHaveBeenCalledWith(spec, { rasterWidth: 256 });
    expect(cache.get).not.toHaveBeenCalled();
    expect(cache.set).not.toHaveBeenCalled();
  });
});
