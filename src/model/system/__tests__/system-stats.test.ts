import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Accounts, type GroupLiving } from "@/model/economy/accounts";
import { Stability, type StabilityPart } from "@/model/political/stability";
import { noFinance } from "@/model/political/states-generator";
import { Development } from "@/model/society/development-generator";
import {
  aggregateProfiles,
  type PolityPolicy,
  policyFromState,
  profileFromState,
  profileFromWorld,
  type StatProfile,
  statOwnership
} from "@/model/system/system-stats";

const living = (people: number, prosperity: number): GroupLiving => ({
  people,
  needs: 0.8,
  comfort: 1.2,
  variety: 3,
  infrastructure: 0.5,
  prosperity
});

const parts = (base: number, prosperity: number): Record<StabilityPart, number> => ({
  base,
  prosperity,
  court: 0,
  army: 0,
  remoteness: 0,
  diversity: 0,
  corruption: 0,
  burden: 0,
  adjustments: 0
});

const profile = (overrides: Partial<StatProfile> = {}): StatProfile => ({
  people: 100,
  development: 50,
  stability: 0.5,
  prosperity: 0.5,
  product: 100,
  productPerPerson: 1,
  taxBurden: 0.1,
  corruption: 10,
  authority: "world",
  measured: true,
  ...overrides
});

function state(i: number, form: string) {
  const economy = {
    ...noFinance(),
    salesTax: 0.1,
    pollTax: 2,
    marketFee: 5,
    budget: { court: 10, administration: 20, infrastructure: 30, military: 40, corruption: 7 },
    stabilityAdjustments: [{ name: "Festival", value: 5 }],
    tariffs: [{ goods: [1], rate: 0.1 }],
    treasury: 500
  };
  return { i, form, center: i, rural: 80, urban: 20, economy };
}

beforeEach(() => {
  globalThis.pack = {
    states: [{ i: 0, name: "Neutrals", economy: noFinance() }, state(1, "Monarchy"), state(2, "Republic")],
    cells: {
      state: new Uint16Array([1, 1, 2]),
      development: new Uint8Array([40, 60, 80])
    },
    deals: [[1]]
  } as never;
  options.map.units.population.urbanization.rate = 1;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("profileFromState", () => {
  it("snapshots the state's run, development and policy without touching the economy", () => {
    vi.spyOn(Accounts, "ofState").mockReturnValue({
      people: 100,
      prosperity: 0.6,
      product: 1000,
      wealth: 10,
      taxes: 100,
      living: { urban: living(20, 0.8), rural: living(80, 0.55) }
    } as never);
    vi.spyOn(Stability, "get").mockReturnValue({ stability: 0.7, parts: parts(0.5, 0.2) });
    vi.spyOn(Development, "getAverages").mockReturnValue([undefined, 55, 75] as never);

    const snapshot = profileFromState(1, "sector")!;

    expect(snapshot).toMatchObject({
      people: 100,
      development: 55,
      stability: 0.7,
      prosperity: 0.6,
      product: 1000,
      productPerPerson: 10,
      taxBurden: 0.1,
      corruption: 7,
      authority: "sector",
      measured: true
    });
    expect(snapshot.living?.urban?.prosperity).toBe(0.8);
    expect(snapshot.living?.rural?.people).toBe(80);
    expect(snapshot.stabilityParts?.base).toBe(0.5);
  });

  it("still returns policy and stock when the economy has not run", () => {
    vi.spyOn(Accounts, "ofState").mockReturnValue(null);
    vi.spyOn(Stability, "get").mockReturnValue(null);
    vi.spyOn(Development, "getAverages").mockReturnValue([undefined, 44, 66] as never);

    const snapshot = profileFromState(1, "sector")!;

    expect(snapshot).toMatchObject({
      people: 100, // rural 80 + urban 20 population points
      development: 44,
      stability: null,
      prosperity: null,
      product: 0,
      authority: "sector",
      measured: false
    });
    expect(snapshot.living).toEqual({ urban: null, rural: null });
  });

  it("returns null for a missing or removed state", () => {
    expect(profileFromState(99)).toBeNull();
    pack.states[1]!.removed = true;
    expect(profileFromState(1)).toBeNull();
  });
});

describe("policyFromState", () => {
  it("copies the parent state's fiscal policy independently of the state", () => {
    const policy = policyFromState(1) as PolityPolicy;
    expect(policy).toMatchObject({
      form: "Monarchy",
      salesTax: 0.1,
      pollTax: 2,
      marketFee: 5,
      corruption: 7,
      treasury: 500
    });
    expect(policy.budget.infrastructure).toBe(30);
    expect(policy.stabilityAdjustments).toEqual([{ name: "Festival", value: 5 }]);

    policy.budget.infrastructure = 99;
    policy.stabilityAdjustments[0]!.value = 99;
    expect(pack.states[1]!.economy.budget.infrastructure).toBe(30);
    expect(pack.states[1]!.economy.stabilityAdjustments?.[0]?.value).toBe(5);
  });
});

describe("aggregateProfiles", () => {
  it("weights rates by people and stocks by sum", () => {
    const low = profile({
      people: 100,
      development: 40,
      stability: 0.5,
      prosperity: 0.4,
      product: 100,
      productPerPerson: 1,
      taxBurden: 0.1,
      corruption: 10
    });
    const high = profile({
      people: 300,
      development: 80,
      stability: 0.9,
      prosperity: 0.8,
      product: 900,
      productPerPerson: 3,
      taxBurden: 0.3,
      corruption: 30
    });

    const total = aggregateProfiles([low, high], { authority: "system" });

    expect(total.people).toBe(400);
    expect(total.development).toBe(70);
    expect(total.stability).toBeCloseTo(0.8);
    expect(total.prosperity).toBeCloseTo(0.7);
    expect(total.product).toBe(1000);
    expect(total.productPerPerson).toBe(2.5);
    expect(total.taxBurden).toBeCloseTo(0.28); // weighted by product
    expect(total.corruption).toBeCloseTo(25);
    expect(total.authority).toBe("system");
    expect(total.measured).toBe(true);
  });

  it("ignores null rates and keeps the parts that measured them", () => {
    const first = profile({ stability: null, prosperity: null, stabilityParts: undefined });
    const second = profile({ stability: 0.9, prosperity: 0.7, stabilityParts: parts(0.5, 0.4) });

    const total = aggregateProfiles([first, second], { authority: "system" });

    expect(total.stability).toBe(0.9);
    expect(total.prosperity).toBe(0.7);
    expect(total.stabilityParts?.base).toBe(0.5);
  });

  it("returns an empty estimated profile for no contributors", () => {
    const total = aggregateProfiles([], { authority: "system" });
    expect(total).toMatchObject({
      people: 0,
      product: 0,
      stability: null,
      prosperity: null,
      authority: "system",
      measured: false
    });
  });
});

describe("profileFromWorld", () => {
  it("aggregates every living state of the active pack", () => {
    vi.spyOn(Accounts, "ofState").mockImplementation(
      (stateId: number) =>
        ({
          1: { people: 100, prosperity: 0.4, product: 100, wealth: 1, taxes: 10, living: {} },
          2: { people: 300, prosperity: 0.8, product: 900, wealth: 3, taxes: 90, living: {} }
        })[stateId] as never
    );
    vi.spyOn(Stability, "get").mockReturnValue({ stability: 0.6, parts: parts(0.5, 0.1) });
    vi.spyOn(Development, "getAverages").mockReturnValue([undefined, 40, 80] as never);

    const world = profileFromWorld("world");

    expect(world.people).toBe(400);
    expect(world.development).toBe(70);
    expect(world.prosperity).toBeCloseTo(0.7);
    expect(world.product).toBe(1000);
    expect(world.productPerPerson).toBe(2.5);
    expect(world.authority).toBe("world");
    expect(world.measured).toBe(true);
  });
});

describe("statOwnership", () => {
  it("gives top-down regimes the sector policy and the others the world run", () => {
    for (const regime of ["sectorColony", "shattered"] as const) {
      expect(statOwnership(regime)).toEqual({
        development: "sector",
        stability: "sector",
        prosperity: "sector",
        product: "sector",
        treasury: "sector"
      });
    }
    for (const regime of ["nearFuture", "swordAndPlanet", "auto"] as const) {
      expect(statOwnership(regime)).toEqual({
        development: "world",
        stability: "world",
        prosperity: "world",
        product: "world",
        treasury: "world"
      });
    }
  });
});
