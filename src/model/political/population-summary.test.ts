import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Pack } from "@/model/graph/pack-generator";
import { peopleOf } from "@/model/physical/astral-naming";
import type { Burg } from "@/model/political/burgs-generator";
import {
  provincePopulationSummary,
  scaleBurgsToPeople,
  statePopulationSummary
} from "@/model/political/population-summary";
import type { Province } from "@/model/political/provinces-generator";
import type { State } from "@/model/political/states-generator";

function makePack() {
  return {
    burgs: [
      { i: 0 },
      { i: 1, state: 1, cell: 0, population: 4, habitable: true },
      { i: 2, state: 1, cell: 1, population: 5, habitable: true },
      { i: 3, state: 2, cell: 2, population: 2, habitable: true }
    ],
    cells: { province: [1, 1, 2], state: [1, 1, 2] },
    states: [
      { i: 0, rural: 0, urban: 0 },
      { i: 1, rural: 10, urban: 9 },
      { i: 2, rural: 1, urban: 2 }
    ],
    provinces: [
      { i: 0, rural: 0, urban: 0 },
      { i: 1, rural: 10, urban: 9 }
    ]
  };
}

function stub() {
  vi.stubGlobal("options", {
    map: { seed: "population-test", units: { population: { scale: 1000, urbanization: { rate: 0.1 } } } },
    generation: { setting: "astralTrek" }
  });
  vi.stubGlobal("pack", makePack());
}

beforeEach(stub);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("state and province population summaries", () => {
  it("counts a state's systems on a setting with a system scale", () => {
    vi.spyOn(Pack, "markChanged").mockImplementation(() => {});
    const state = (globalThis.pack as unknown as ReturnType<typeof makePack>).states[1] as State;

    expect(statePopulationSummary(state)).toMatchObject({
      total: 820_000_000,
      rural: 0,
      urban: 820_000_000,
      systems: 2,
      bySystems: true
    });
  });

  it("counts a province's systems by cell", () => {
    const province = (globalThis.pack as unknown as ReturnType<typeof makePack>).provinces[1] as Province;
    expect(provincePopulationSummary(province)).toMatchObject({
      total: 820_000_000,
      rural: 0,
      urban: 820_000_000,
      systems: 2,
      bySystems: true
    });
  });

  it("scales system points to a target people total", () => {
    vi.spyOn(Pack, "markChanged").mockImplementation(() => {});
    const burgs = (globalThis.pack as unknown as { burgs: Burg[] }).burgs.filter(burg => burg.state === 1);

    scaleBurgsToPeople(burgs, 100_000_000);

    const total = burgs.reduce((sum, burg) => sum + Math.round(20_000_000 * (burg.population ?? 0) ** 2), 0);
    expect(total).toBeCloseTo(100_000_000, -6);
  });

  it("keeps the void share for a system with no habitable world, and its inverse", () => {
    vi.spyOn(Pack, "markChanged").mockImplementation(() => {});
    const { pack: world } = globalThis as unknown as { pack: ReturnType<typeof makePack> };
    const burgs = (world.burgs as Burg[]).filter(burg => burg.state === 1);
    burgs[1]!.habitable = false;

    const state = world.states[1] as State;
    expect(statePopulationSummary(state)).toMatchObject({ total: 345_000_000, systems: 2, bySystems: true }); // 320M + 25M

    scaleBurgsToPeople(burgs, 100_000_000);
    const people = burgs.reduce((sum, burg) => sum + peopleOf(burg, "astralTrek"), 0);
    expect(people).toBeCloseTo(100_000_000, -5);
  });

  it("keeps the fantasy rural/urban units when the setting has no system scale", () => {
    (options as unknown as { generation: { setting: string } }).generation.setting = "fantasy";
    const state = (globalThis.pack as unknown as ReturnType<typeof makePack>).states[1] as State;

    expect(statePopulationSummary(state)).toMatchObject({
      total: 10_900,
      rural: 10_000,
      urban: 900,
      bySystems: false
    });
  });
});
