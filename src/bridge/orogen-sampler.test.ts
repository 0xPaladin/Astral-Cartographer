import { beforeEach, describe, expect, it } from "vitest";
import "@/model/globals";
import { OrogenSampler, samplerFor } from "./orogen-sampler";
import type { OrogenWorldData } from "./orogen-spec";

const world = { antimeridianLon: -180 } as OrogenWorldData;

beforeEach(() => {
  globalThis.options = { map: { graph: { width: 1440, height: 720 } } } as unknown as typeof options;
  grid.points = [
    [720, 360],
    [360, 360],
    [1080, 360]
  ] as typeof grid.points;
  pack.cells = { p: [[720, 360]] } as typeof pack.cells;
});

describe("OrogenSampler", () => {
  it("precomputes one canonical sample per grid cell", () => {
    const sampler = new OrogenSampler(world, 1440, 720);
    const center = sampler.gridSample(0);
    expect(center.lonDeg).toBeCloseTo(0);
    expect(center.latDeg).toBeCloseTo(0);
    expect(center.u).toBeCloseTo(0.5);
    expect(center.v).toBeCloseTo(0.5);
    expect(sampler.gridSample(1).u).toBeCloseTo(0.25);
    expect(sampler.gridSample(2).u).toBeCloseTo(0.75);
    expect(sampler.packSample(0).u).toBeCloseTo(0.5);
  });

  it("reads fields through the same sample and converts latitude to a real-area factor", () => {
    const sampler = new OrogenSampler(world, 1440, 720);
    const sample = sampler.gridSample(0);
    const values = new Float32Array([0, 10, 20, 30]);
    expect(sampler.bilinear(values, 2, 2, sample)).toBeCloseTo(15);
    expect(sampler.nearest(values, 2, 2, sample)).toBe(30);
    expect(sampler.areaFactorAtY(360)).toBeCloseTo(1);
    expect(sampler.areaFactorAtY(0)).toBeCloseTo(0);
  });

  it("reuses a sampler until the map size or grid changes", () => {
    const first = samplerFor(world);
    expect(samplerFor(world)).toBe(first);
    options.map.graph.width = 1000;
    expect(samplerFor(world)).not.toBe(first);
  });
});
