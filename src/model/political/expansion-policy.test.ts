import { afterEach, describe, expect, it } from "vitest";
import {
  CULTURE_STEP,
  CURRENT_MIN_FACTOR,
  type CultureStepInput,
  createExpansionPolicy,
  MIN_EXPANSIONISM,
  SECTOR_STATE_STEP,
  SECTOR_VOID_STEP,
  type StateStepInput,
  standardCultureStep,
  standardStateStep
} from "./expansion-policy";

const originalPack = globalThis.pack;
const originalOptions = globalThis.options;

afterEach(() => {
  globalThis.pack = originalPack;
  globalThis.options = originalOptions;
});

function mockPack(cells: Record<string, unknown>) {
  const base = {
    i: [0],
    h: [30],
    culture: [1],
    s: [10],
    biome: [2],
    f: [0],
    area: [1],
    r: [0],
    fl: [0],
    t: [-1],
    ...cells
  };
  globalThis.pack = {
    cells: base,
    biomes: Array.from({ length: 13 }, (_, i) => ({ cost: i + 1 })),
    features: [{ type: "island" }]
  } as unknown as typeof pack;
  return base;
}

const state = { i: 1, type: "Generic", culture: 1, expansionism: 2 };

function input(overrides: Partial<StateStepInput> = {}): StateStepInput {
  return {
    state,
    targetCell: 0,
    sourceBiome: 2,
    next: { p: 5 },
    ...overrides
  };
}

describe("standard state expansion policy", () => {
  it("keeps the exact FMG cost arithmetic", () => {
    mockPack({ r: [1], fl: [200], t: [2] });

    expect(standardStateStep(input())).toBe(30.5); // 5 + 10 + 31 / 2
    expect(createExpansionPolicy({ politicalModel: "standard", sectorCurrents: false }).stateStep(input())).toBe(30.5);
    expect(standardStateStep(input({ next: { p: 5, step: 1, growth: 10 } }))).toBe(9.1); // dominant boost
  });
});

describe("sector state expansion policy", () => {
  const sector = (sectorCurrents: boolean) => createExpansionPolicy({ politicalModel: "sector", sectorCurrents });

  it("ignores biome, height, river, type, culture and population on land when currents are off", () => {
    mockPack({ h: [30], biome: [2], culture: [1], s: [10], r: [1], fl: [200], t: [1] });
    const before = sector(false).stateStep(input());
    expect(before).toBeCloseTo(5 + SECTOR_STATE_STEP / 2);

    mockPack({ h: [70], biome: [9], culture: [99], s: [0], r: [9], fl: [999], t: [4] });
    const after = sector(false).stateStep(input());
    expect(after).toBeCloseTo(5 + SECTOR_STATE_STEP / 2);
  });

  it("does not read river flux when currents are off", () => {
    const cells = mockPack({});
    let reads = 0;
    Object.defineProperty(cells, "r", {
      get: () => {
        reads += 1;
        return [1];
      }
    });
    Object.defineProperty(cells, "fl", {
      get: () => {
        reads += 1;
        return [200];
      }
    });

    expect(sector(false).stateStep(input())).toBeCloseTo(5 + SECTOR_STATE_STEP / 2);
    expect(reads).toBe(0);
  });

  it("gives a flux-scaled, bidirectional discount on river cells when currents are on", () => {
    const cells = mockPack({
      i: [0, 1, 2, 3],
      h: [30, 30, 30, 30],
      r: [1, 1, 1, 0],
      fl: [100, 200, 50, 100]
    });
    const policy = sector(true);

    // max flux 200: strengths are 0.5, 1, 0.25, 0 (not a river)
    expect(policy.stateStep(input({ targetCell: 0 }))).toBeCloseTo(5 + (SECTOR_STATE_STEP * 0.75) / 2);
    expect(policy.stateStep(input({ targetCell: 1 }))).toBeCloseTo(5 + (SECTOR_STATE_STEP * CURRENT_MIN_FACTOR) / 2);
    expect(policy.stateStep(input({ targetCell: 2 }))).toBeCloseTo(
      5 + (SECTOR_STATE_STEP * (1 - (1 - CURRENT_MIN_FACTOR) * 0.25)) / 2
    );
    expect(policy.stateStep(input({ targetCell: 3 }))).toBeCloseTo(5 + SECTOR_STATE_STEP / 2);
    expect(cells.r.length).toBe(4);
  });

  it("normalizes current strength against the 90th percentile river flux", () => {
    const fluxes = Array.from({ length: 10 }, (_, i) => (i + 1) * 10);
    mockPack({
      i: Array.from({ length: 10 }, (_, i) => i),
      h: Array(10).fill(30),
      r: Array(10).fill(1),
      fl: fluxes
    });
    const policy = sector(true);
    // sorted flux p90 is index ceil(10 * .9) - 1 = 8 -> 90
    expect(
      policy.stateStep(input({ targetCell: 8, next: { p: 0 }, state: { ...state, expansionism: 1 } }))
    ).toBeCloseTo(SECTOR_STATE_STEP * CURRENT_MIN_FACTOR);
    expect(
      policy.stateStep(input({ targetCell: 9, next: { p: 0 }, state: { ...state, expansionism: 1 } }))
    ).toBeCloseTo(SECTOR_STATE_STEP * CURRENT_MIN_FACTOR);
    expect(
      policy.stateStep(input({ targetCell: 0, next: { p: 0 }, state: { ...state, expansionism: 1 } }))
    ).toBeCloseTo(SECTOR_STATE_STEP * (1 - (1 - CURRENT_MIN_FACTOR) * (10 / 90)));
  });

  it("charges the fixed void crossing cost for every state type, regardless of currents", () => {
    mockPack({ i: [0, 1], h: [10, 10], r: [1, 1], fl: [100, 200] });
    const policy = sector(true);
    for (const type of ["Generic", "Naval", "Nomadic", "Highland", "Lake", "River"]) {
      expect(policy.stateStep(input({ state: { ...state, type }, targetCell: 0 }))).toBeCloseTo(
        5 + SECTOR_VOID_STEP / 2
      );
    }
  });

  it("scales reach with expansionism and clamps extreme values safely", () => {
    mockPack({});
    const policy = sector(false);
    const cost = (expansionism: number) =>
      policy.stateStep(input({ state: { ...state, expansionism }, next: { p: 0 } }));

    expect(cost(4)).toBeLessThan(cost(1));
    expect(cost(1)).toBeLessThan(cost(0.5));
    expect(Number.isFinite(cost(0))).toBe(true);
    expect(cost(0)).toBeCloseTo(SECTOR_STATE_STEP / MIN_EXPANSIONISM);
    expect(Number.isFinite(cost(-5))).toBe(true);
    expect(cost(-5)).toBeCloseTo(SECTOR_STATE_STEP / MIN_EXPANSIONISM);
    expect(Number.isFinite(cost(99))).toBe(true);
    expect(cost(99)).toBeCloseTo(SECTOR_STATE_STEP / 99);
  });
});

describe("culture expansion policy", () => {
  const culture = { i: 1, type: "Generic", expansionism: 2, center: 0 };
  const cultureInput = (overrides: Partial<CultureStepInput> = {}): CultureStepInput => ({
    culture,
    targetCell: 0,
    sourceBiome: 2,
    priority: 7,
    ...overrides
  });
  const culturePack = (overrides: Record<string, unknown> = {}) =>
    mockPack({
      i: [0, 1, 2],
      h: [30, 30, 30],
      biome: [2, 2, 2],
      culture: [1, 0, 0],
      s: [10, 10, 10],
      f: [0, 0, 0],
      area: [1, 1, 1],
      r: [0, 0, 0],
      fl: [0, 0, 0],
      t: [-1, -1, -1],
      ...overrides
    });

  it("keeps the exact standard FMG culture arithmetic", () => {
    culturePack();
    expect(standardCultureStep(cultureInput({ targetCell: 1 }))).toBe(12); // 7 + 10 / 2
    expect(
      createExpansionPolicy({ politicalModel: "standard", sectorCurrents: false }).cultureStep(
        cultureInput({ targetCell: 1 })
      )
    ).toBe(12);
  });

  it("sector culture cost ignores terrain and goods when currents are off", () => {
    culturePack();
    const policy = createExpansionPolicy({ politicalModel: "sector", sectorCurrents: false });
    expect(policy.cultureStep(cultureInput({ targetCell: 1 }))).toBeCloseTo(7 + CULTURE_STEP / 2);

    culturePack({ h: [70, 70, 70], biome: [9, 9, 9], culture: [99, 99, 99], s: [0, 0, 0], t: [4, 4, 4] });
    expect(policy.cultureStep(cultureInput({ targetCell: 1 }))).toBeCloseTo(7 + CULTURE_STEP / 2);
  });

  it("charges fixed void cost and never discounts it with currents", () => {
    culturePack({ h: [30, 10, 30], r: [0, 1, 0], fl: [0, 200, 0] });
    const policy = createExpansionPolicy({ politicalModel: "sector", sectorCurrents: true });
    expect(policy.cultureStep(cultureInput({ targetCell: 1 }))).toBeCloseTo(7 + SECTOR_VOID_STEP / 2);
  });

  it("uses the same flux-scaled bidirectional current discount as states", () => {
    culturePack({ r: [0, 1, 0], fl: [0, 100, 200] });
    const policy = createExpansionPolicy({ politicalModel: "sector", sectorCurrents: true });
    // only river cell 1 has positive flux, so it is the reference and gets the full discount
    expect(policy.cultureStep(cultureInput({ targetCell: 1 }))).toBeCloseTo(
      7 + (CULTURE_STEP * CURRENT_MIN_FACTOR) / 2
    );
    expect(policy.cultureStep(cultureInput({ targetCell: 2 }))).toBeCloseTo(7 + CULTURE_STEP / 2);
  });

  it("scales culture reach with expansionism and clamps zero safely", () => {
    culturePack();
    const policy = createExpansionPolicy({ politicalModel: "sector", sectorCurrents: false });
    const cost = (expansionism: number) =>
      policy.cultureStep(cultureInput({ culture: { ...culture, expansionism }, targetCell: 1, priority: 0 }));

    expect(cost(4)).toBeLessThan(cost(1));
    expect(Number.isFinite(cost(0))).toBe(true);
    expect(cost(0)).toBeCloseTo(CULTURE_STEP / MIN_EXPANSIONISM);
    expect(cost(99)).toBeCloseTo(CULTURE_STEP / 99);
  });
});
