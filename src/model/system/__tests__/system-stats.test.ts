import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Accounts, type GroupLiving } from "@/model/economy/accounts";
import { Stability, type StabilityPart } from "@/model/political/stability";
import { noFinance } from "@/model/political/states-generator";
import { Development } from "@/model/society/development-generator";
import type { BodySociety, SystemSociety } from "@/model/system/system-society";
import {
  aggregateProfiles,
  aggregateSocietyProfile,
  applySectorPolicy,
  estimateProfile,
  forState,
  forSystemBurg,
  measureBodyProfile,
  type PolityPolicy,
  policyFromState,
  profileFromState,
  profileFromWorld,
  type StatProfile,
  seedCultureDevelopment,
  setSystemStatResolver,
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

describe("applySectorPolicy", () => {
  const policy: PolityPolicy = {
    form: "Republic",
    salesTax: 0.1,
    pollTax: 2,
    marketFee: 5,
    budget: { court: 10, administration: 20, infrastructure: 30, military: 40, corruption: 7 },
    corruption: 7,
    stabilityAdjustments: [{ name: "Festival", value: 5 }],
    tariffs: [{ states: "all", goods: [1], rate: 0.1 }],
    treasury: 500
  };
  const profile: StatProfile = {
    people: 200,
    development: 60,
    stability: 0.7,
    prosperity: 0.6,
    product: 1000,
    productPerPerson: 5,
    taxBurden: 0.1,
    corruption: 7,
    authority: "sector",
    measured: true
  };

  it("copies taxes, form, budget, tariffs, treasury and the visible sector stability line", () => {
    globalThis.pack.cultures = [{ i: 0 }, { i: 1, development: 12 }, { i: 2, development: 20 }] as never;
    globalThis.pack.burgs = [
      { i: 1, state: 1, population: 10, treasury: 0 },
      { i: 2, state: 1, population: 30, treasury: 0 },
      { i: 3, state: 2, population: 20, treasury: 0 }
    ] as never;
    seedCultureDevelopment(profile);
    applySectorPolicy(pack, policy, profile);

    expect(pack.cultures[1]!.development).toBe(60);
    expect(pack.cultures[2]!.development).toBe(60);
    for (const state of pack.states.slice(1)) {
      expect(state.form).toBe("Republic");
      expect(state.economy.salesTax).toBe(0.1);
      expect(state.economy.pollTax).toBe(2);
      expect(state.economy.marketFee).toBe(5);
      expect(state.economy.budget).toMatchObject({
        court: 10,
        administration: 20,
        infrastructure: 30,
        military: 40,
        corruption: 7
      });
      expect(state.economy.tariffs).toEqual([{ states: "all", goods: [1], rate: 0.1 }]);
      expect(state.economy.treasury).toBe(250);
      expect(state.economy.stabilityAdjustments).toContainEqual({ name: "Sector policy", value: 20 });
    }
    const burg = (id: number) => pack.burgs.find(entry => entry.i === id)!;
    expect(burg(1).treasury).toBeCloseTo(62.5);
    expect(burg(2).treasury).toBeCloseTo(187.5);
    expect(burg(3).treasury).toBe(250);

    const tariffGoods = policy.tariffs[0]!.goods;
    if (Array.isArray(tariffGoods)) tariffGoods.push(9);
    expect(pack.states[1]!.economy.tariffs[0]!.goods).toEqual([1]);
  });

  it("does not invent a sector line without a measured stability", () => {
    applySectorPolicy(pack, policy, { ...profile, stability: null });
    expect(pack.states[1]!.economy.stabilityAdjustments?.some(line => line.name === "Sector policy")).toBe(false);
  });
});

describe("measureBodyProfile", () => {
  it("stores the world run on the body and each polity's state on the polity", () => {
    vi.spyOn(Accounts, "ofState").mockImplementation(
      (stateId: number) =>
        ({
          1: { people: 100, prosperity: 0.4, product: 100, wealth: 1, taxes: 10, living: {} },
          2: { people: 300, prosperity: 0.8, product: 900, wealth: 3, taxes: 90, living: {} }
        })[stateId] as never
    );
    vi.spyOn(Stability, "get").mockReturnValue({ stability: 0.6, parts: parts(0.5, 0.1) });
    vi.spyOn(Development, "getAverages").mockReturnValue([undefined, 40, 80] as never);
    const body = {
      bodyId: "body",
      role: "cradle",
      effectiveArchetype: "terran",
      effectiveHI: 1,
      cultures: [],
      polities: [
        { id: "pol-0", cultureId: "c0", name: "One", kind: "nation", originBodyId: "body", share: 0.5, color: "#fff" },
        { id: "pol-1", cultureId: "c1", name: "Two", kind: "nation", originBodyId: "body", share: 0.4, color: "#000" }
      ],
      targetStates: 2,
      targetBurgs: 10,
      population: 400
    } as unknown as BodySociety;

    measureBodyProfile(globalThis.pack, body);

    expect(body.profile).toMatchObject({
      people: 400,
      development: 70,
      product: 1000,
      productPerPerson: 2.5,
      authority: "world",
      measured: true
    });
    expect(body.polities[0]!.profile).toMatchObject({ people: 100, development: 40, authority: "world" });
    expect(body.polities[1]!.profile).toMatchObject({ people: 300, development: 80, authority: "world" });
  });
});

describe("aggregateSocietyProfile", () => {
  it("keeps measured worlds and estimates the rest from people and culture development", () => {
    const measured: StatProfile = {
      people: 100,
      development: 40,
      stability: 0.7,
      prosperity: 0.6,
      product: 100,
      productPerPerson: 1,
      taxBurden: 0.1,
      corruption: 5,
      authority: "world",
      measured: true
    };
    const society = {
      cultures: [{ id: "c1", development: 80 }],
      profile: undefined,
      bodies: {
        measured: { bodyId: "measured", population: 100, profile: measured, cultures: [] },
        estimated: {
          bodyId: "estimated",
          population: 300,
          cultures: [{ cultureId: "c1", share: 1 }]
        }
      }
    } as unknown as SystemSociety;

    const total = aggregateSocietyProfile(society);

    expect(total).toMatchObject({
      people: 400,
      development: 70,
      product: 100,
      authority: "world",
      measured: false
    });
    expect(society.bodies.estimated!.profile).toMatchObject({
      people: 300,
      development: 80,
      authority: "estimate",
      measured: false
    });
    expect(estimateProfile({ people: 50, development: 20 }).people).toBe(50);
  });
});

describe("forSystemBurg / forState", () => {
  afterEach(() => setSystemStatResolver(undefined));

  it("resolves a system view and aggregates its state's systems", () => {
    globalThis.pack.burgs = [
      { i: 1, state: 1, population: 10 },
      { i: 2, state: 1, population: 30 },
      { i: 3, state: 2, population: 20 }
    ] as never;
    const first = profile({
      people: 10,
      development: 40,
      stability: 0.5,
      prosperity: 0.4,
      product: 100,
      productPerPerson: 10,
      authority: "world"
    });
    const second = profile({
      people: 30,
      development: 80,
      stability: 0.7,
      prosperity: 0.6,
      product: 300,
      productPerPerson: 10,
      authority: "world"
    });
    setSystemStatResolver(burgId =>
      burgId === 1 ? { profile: first } : burgId === 2 ? { profile: second } : undefined
    );

    expect(forSystemBurg(1)?.profile).toBe(first);
    expect(forSystemBurg(3)).toBeUndefined();
    const state = forState(1)!;
    expect(state.profile.people).toBe(40);
    expect(state.profile.development).toBe(70);
    expect(state.profile.product).toBe(400);
    expect(state.profile.productPerPerson).toBe(10);
  });

  it("falls back to the state snapshot when no system profile is registered", () => {
    globalThis.pack.burgs = [] as never;
    vi.spyOn(Accounts, "ofState").mockReturnValue({ prosperity: 0.5, product: 100, people: 10, wealth: 10 } as never);
    vi.spyOn(Stability, "get").mockReturnValue({ stability: 0.6, parts: parts(0.5, 0.1) });
    vi.spyOn(Development, "getAverages").mockReturnValue([undefined, 55, 75] as never);
    expect(forState(1)?.profile).toMatchObject({ people: 10, development: 55, stability: 0.6, prosperity: 0.5 });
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
