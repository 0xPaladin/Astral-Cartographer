import { beforeEach, describe, expect, it, vi } from "vitest";
import { Corruption } from "@/model/economy/corruption";
import { DevelopmentEffects } from "@/model/economy/development-effects";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import { FactionEffects } from "@/model/economy/faction-effects";
import { StateOrders } from "@/model/economy/state-orders";
import { Pack } from "@/model/graph/pack-generator";
import type { Burg } from "@/model/political/burgs-generator";
import { noFinance, type State } from "@/model/political/states-generator";
import { SystemEconomy } from "./system-economy";

const good = {
  i: 1,
  name: "Rations",
  value: 1,
  tags: [],
  unit: "ton",
  icon: "",
  color: "",
  carriage: 1,
  demandCoverage: { food: 1 }
};

function makeState(mode = "command"): State {
  return {
    i: 1,
    name: "Test Polity",
    capital: 1,
    burgs: 1,
    culture: 1,
    form: "Monarchy",
    rural: 1,
    urban: 1,
    economy: { ...noFinance(), mode } as never
  } as unknown as State;
}

function makeBurg(population: number): Burg {
  return { i: 1, name: "Test System", cell: 1, state: 1, population, habitable: true } as Burg;
}

beforeEach(() => {
  vi.restoreAllMocks();
  DevelopmentEffects.clear();
  globalThis.options = {
    generation: { setting: "astralTrek" },
    map: {
      goods: [good],
      graph: { width: 100, height: 100 },
      astralEconomy: { profiles: {} }
    }
  } as unknown as typeof options;
  globalThis.pack = {
    deals: [],
    burgs: [null as never, makeBurg(1)],
    states: [null as never, makeState()],
    cultures: [null as never, { i: 1, name: "Terran", base: "TRKCORE" }],
    provinces: [null as never, { i: 1, state: 1 }],
    cells: {
      i: [0, 1],
      h: new Uint8Array([0, 30]),
      c: [[], []],
      state: new Uint16Array([0, 1]),
      province: new Uint16Array([0, 1]),
      development: new Uint8Array([0, 50]),
      market: new Uint16Array([0, 1])
    }
  } as unknown as typeof pack;
  vi.spyOn(Corruption, "ofCell").mockReturnValue({
    id: 1,
    remoteness: 0,
    diversity: 0,
    share: 1,
    people: 1,
    factor: 1
  } as never);
  vi.spyOn(Corruption, "getTendency").mockReturnValue(5);
  vi.spyOn(StateOrders, "getInfrastructure").mockReturnValue(new Map([[1, 0.5]]));
});

describe("system economy shadow ledger", () => {
  it("scales gross production with actual system people", () => {
    SystemEconomy.refresh();
    const small = SystemEconomy.get(1)!;
    expect(small.people).toBe(20_000_000);
    expect(small.gross).toBeCloseTo(40, 5); // 20M people × 2 productivity × development 1

    pack.burgs[1].population = 10;
    Pack.markChanged();
    SystemEconomy.refresh();
    const large = SystemEconomy.get(1)!;
    expect(large.people).toBe(2_000_000_000);
    expect(large.gross / small.gross).toBeCloseTo(100, 5); // 10× points = 100× people
  });

  it("keeps the void share for a system with no habitable world", () => {
    pack.burgs[1].habitable = false;
    Pack.markChanged();
    SystemEconomy.refresh();
    const ledger = SystemEconomy.get(1)!;
    expect(ledger.people).toBe(1_000_000); // 20M × 0.05
    expect(ledger.gross).toBeCloseTo(2, 5);
  });

  it("pays local friction and upkeep before net", () => {
    SystemEconomy.refresh();
    const ledger = SystemEconomy.get(1)!;
    expect(ledger.friction).toBeGreaterThan(0);
    expect(ledger.distributable).toBeLessThan(ledger.gross);
    expect(ledger.upkeep.total).toBeGreaterThan(0);
    expect(ledger.net).toBeCloseTo(ledger.distributable - ledger.upkeep.total, 5);
    expect(ledger.stockpile).toBe(0);
  });

  it("records a local shortage instead of a central transfer", () => {
    options.map.goods = [{ ...good, value: 20 }];
    pack.burgs[1].population = 1;
    SystemEconomy.refresh();
    const ledger = SystemEconomy.get(1)!;
    expect(ledger.shortage).toBeGreaterThan(0);
    expect(ledger.net).toBe(0);
  });

  it("applies the profile access floor", () => {
    options.map.astralEconomy.profiles.imperium = {
      adminFriction: 0.06,
      empireSizeThreshold: 120,
      empireSizeRate: 0.004,
      unrestMultiplier: 1.1,
      needsFloor: 0.8,
      accessFloor: 0.95
    };
    SystemEconomy.refresh();
    expect(SystemEconomy.get(1)!.access).toBeGreaterThanOrEqual(0.95);
  });

  it("leaves market systems out of the shadow ledger", () => {
    pack.states[1] = makeState("market");
    SystemEconomy.refresh();
    expect(effectiveEconomyMode(pack.states[1])).toBe("market");
    expect(SystemEconomy.get(1)).toBeUndefined();
  });

  it("applies faction host effects to capacity, unrest and access", () => {
    FactionEffects.clear();
    SystemEconomy.refresh();
    const base = SystemEconomy.get(1)!;

    FactionEffects.set({
      factionId: 1,
      factionName: "Test Faction",
      nodeKey: "hq",
      burgId: 1,
      provinceId: 1,
      cell: 1,
      capacity: 0.5,
      unrest: 0.1,
      stability: 3,
      access: 0.05,
      lines: []
    });
    SystemEconomy.refresh();
    const affected = SystemEconomy.get(1)!;

    expect(affected.distributable).toBeCloseTo(base.distributable + 0.5, 3);
    expect(affected.unrest).toBeCloseTo(base.unrest + 0.1, 3);
    expect(affected.access).toBeCloseTo(base.access + 0.05, 2); // comfort shifts a little with the people scale
    FactionEffects.clear();
  });

  it("exposes friction breakdown and applies custom burg adjustments to distributable and net", () => {
    SystemEconomy.refresh();
    const base = SystemEconomy.get(1)!;
    const fb = base.frictionBreakdown!;
    expect(fb.reach + fb.corruption + fb.admin).toBeCloseTo(base.friction, 6);

    pack.burgs[1].adjustments = [{ name: "Orbital grant", value: 1.5 }];
    SystemEconomy.refresh();
    const boosted = SystemEconomy.get(1)!;
    expect(boosted.adjustments!.user).toBeCloseTo(1.5, 5);
    expect(boosted.distributable).toBeCloseTo(base.distributable + 1.5, 5);
    expect(boosted.net).toBeCloseTo(base.net + 1.5, 5);
  });

  it("exposes development effects and breakdown fields without changing ledger formulas yet", () => {
    SystemEconomy.refresh();
    const base = SystemEconomy.get(1)!;
    expect(base.development).toBeDefined();
    expect(base.development!.lines).toEqual([]);
    expect(base.prosperityBreakdown!.developmentAccess).toBe(0);
    expect(base.prosperityBreakdown!.developmentUnrest).toBe(0);

    const summary = {
      ...base.development!,
      productivityPct: 0.05,
      accessFlat: 0.02,
      unrestFlat: -0.01,
      lines: [
        {
          developmentId: "dev-1",
          defId: "smithy",
          name: "Smithy",
          status: "active" as const,
          tier: "station" as const,
          scale: 1,
          effects: { productivityPct: 0.03, accessFlat: 0.02, unrestFlat: -0.01 }
        }
      ]
    };
    DevelopmentEffects.set(1, summary);
    SystemEconomy.refresh();
    const withEffects = SystemEconomy.get(1)!;

    expect(withEffects.development).toEqual(summary);
    expect(withEffects.prosperityBreakdown!.developmentAccess).toBe(0.02);
    expect(withEffects.prosperityBreakdown!.developmentUnrest).toBe(-0.01);
    // Phase 5B is observability only: the ledger itself does not consume the summary yet.
    expect(withEffects.productivity).toBeCloseTo(base.productivity, 10);
    expect(withEffects.gross).toBeCloseTo(base.gross, 10);
    expect(withEffects.friction).toBeCloseTo(base.friction, 10);
    expect(withEffects.distributable).toBeCloseTo(base.distributable, 10);
    expect(withEffects.upkeep.total).toBeCloseTo(base.upkeep.total, 10);
    expect(withEffects.access).toBeCloseTo(base.access, 10);
    expect(withEffects.unrest).toBeCloseTo(base.unrest, 10);
  });

  it("reduces corruption and reach friction and boosts variety when budget funds them", () => {
    vi.spyOn(Corruption, "ofCell").mockReturnValue({
      id: 1,
      remoteness: 1,
      diversity: 0,
      share: 1,
      people: 1,
      factor: 1
    } as never);
    pack.states[1].economy.budget = { court: 10, administration: 0, infrastructure: 0, military: 20, corruption: 10 };
    SystemEconomy.refresh();
    const zero = SystemEconomy.get(1)!;

    pack.states[1].economy.budget = { court: 10, administration: 25, infrastructure: 25, military: 20, corruption: 10 };
    SystemEconomy.refresh();
    const funded = SystemEconomy.get(1)!;

    expect(funded.frictionBreakdown!.corruptionRate).toBeCloseTo(zero.frictionBreakdown!.corruptionRate * 0.5, 5);
    expect(funded.frictionBreakdown!.adminRate).toBeCloseTo(zero.frictionBreakdown!.adminRate, 5);
    expect(funded.frictionBreakdown!.reachRate).toBeCloseTo(zero.frictionBreakdown!.reachRate * 0.5, 5);
    expect(funded.prosperityBreakdown!.variety).toBeGreaterThan(zero.prosperityBreakdown!.variety);
  });
});
