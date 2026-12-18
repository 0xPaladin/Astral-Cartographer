import { beforeEach, describe, expect, it, vi } from "vitest";
import { Corruption } from "@/model/economy/corruption";
import { DevelopmentEffects } from "@/model/economy/development-effects";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import { FactionEffects } from "@/model/economy/faction-effects";
import { polityProfileForState } from "@/model/economy/polity-profiles";
import { accessFromParts } from "@/model/economy/prosperity";
import { StateOrders } from "@/model/economy/state-orders";
import { Pack } from "@/model/graph/pack-generator";
import type { Burg } from "@/model/political/burgs-generator";
import { noFinance, type State } from "@/model/political/states-generator";
import {
  EMPTY_DEVELOPMENT_EFFECTS,
  resolveDevelopmentEffects,
  type SystemDevelopmentEffects
} from "@/model/system/development-effects";
import type { SystemDevelopment } from "@/types/development";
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

function effectsWith(overrides: Partial<SystemDevelopmentEffects>): SystemDevelopmentEffects {
  return { ...EMPTY_DEVELOPMENT_EFFECTS, ...overrides, lines: overrides.lines ?? [] };
}

function setEffects(overrides: Partial<SystemDevelopmentEffects>): void {
  DevelopmentEffects.set(1, effectsWith(overrides));
  SystemEconomy.refresh();
}

function dev(id: string, defId: string, extra: Partial<SystemDevelopment> = {}): SystemDevelopment {
  return {
    id,
    defId,
    anchor: { type: "body", bodyId: "planet-1", zone: "high" },
    status: "active",
    ...extra
  };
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
    expect(ledger.stockpileDays).toBe(0);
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

  it("leaves market systems out of the shadow ledger even with development effects", () => {
    pack.states[1] = makeState("market");
    DevelopmentEffects.set(1, effectsWith({ productivityPct: 0.5, stationUpkeepFlat: 1 }));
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
    expect(fb.reach + fb.corruption + fb.admin + (fb.development ?? 0)).toBeCloseTo(base.friction, 6);

    pack.burgs[1].adjustments = [{ name: "Orbital grant", value: 1.5 }];
    SystemEconomy.refresh();
    const boosted = SystemEconomy.get(1)!;
    expect(boosted.adjustments!.user).toBeCloseTo(1.5, 5);
    expect(boosted.distributable).toBeCloseTo(base.distributable + 1.5, 5);
    expect(boosted.net).toBeCloseTo(base.net + 1.5, 5);
  });

  it("applies development productivity and flat capacity to gross", () => {
    SystemEconomy.refresh();
    const base = SystemEconomy.get(1)!;
    expect(base.development).toEqual(EMPTY_DEVELOPMENT_EFFECTS);

    setEffects({ productivityPct: 0.1, capacityFlat: 0.5 });
    const affected = SystemEconomy.get(1)!;

    expect(affected.productivity).toBeCloseTo(base.productivity * 1.1, 10);
    expect(affected.gross).toBeCloseTo(base.gross * 1.1 + 0.5, 10);
    expect(affected.development!.productivityPct).toBeCloseTo(0.1, 10);
  });

  it("applies development corruption, reach, admin and general friction modifiers", () => {
    vi.spyOn(Corruption, "ofCell").mockReturnValue({
      id: 1,
      remoteness: 1,
      diversity: 0,
      share: 1,
      people: 1,
      factor: 1
    } as never);
    SystemEconomy.refresh();
    const base = SystemEconomy.get(1)!;

    setEffects({
      corruptionPoints: 10,
      reachPct: -0.5,
      adminFrictionDelta: 0.02,
      frictionRateDelta: 0.01
    });
    const affected = SystemEconomy.get(1)!;
    const fb = affected.frictionBreakdown!;

    expect(fb.reachRate).toBeCloseTo(base.frictionBreakdown!.reachRate * 0.5, 10);
    expect(fb.corruptionRate).toBeCloseTo(0.8 * 0.15, 10);
    expect(fb.adminRate).toBeCloseTo(base.frictionBreakdown!.adminRate + 0.02, 10);
    expect(affected.frictionRate).toBeCloseTo(fb.reachRate + fb.corruptionRate + fb.adminRate + 0.01, 10);
    expect(affected.friction).toBeCloseTo(affected.gross * affected.frictionRate, 10);
    expect(fb.developmentRate).toBeCloseTo(0.01, 10);
    expect(fb.reach + fb.corruption + fb.admin + (fb.development ?? 0)).toBeCloseTo(affected.friction, 6);
  });

  it("clamps development corruption and friction at their bounds", () => {
    setEffects({ corruptionPoints: 200, frictionRateDelta: 1 });
    const affected = SystemEconomy.get(1)!;
    expect(affected.frictionRate).toBeCloseTo(0.65, 10);

    setEffects({ corruptionPoints: -100, frictionRateDelta: -1 });
    const floored = SystemEconomy.get(1)!;
    expect(floored.frictionRate).toBeCloseTo(0, 10);
    expect(floored.friction).toBeCloseTo(0, 10);
    const flooredBreakdown = floored.frictionBreakdown!;
    expect(
      flooredBreakdown.reach +
        flooredBreakdown.corruption +
        flooredBreakdown.admin +
        (flooredBreakdown.development ?? 0)
    ).toBeCloseTo(0, 6);
  });

  it("applies development upkeep modifiers and flat upkeep components", () => {
    SystemEconomy.refresh();
    const base = SystemEconomy.get(1)!;

    setEffects({
      populationUpkeepPct: 0.1,
      infrastructureUpkeepPct: 0.2,
      garrisonUpkeepFlat: 0.3,
      stationUpkeepFlat: 0.4,
      upkeepFlat: 0.25
    });
    const affected = SystemEconomy.get(1)!;

    expect(affected.upkeep.population).toBeCloseTo(base.upkeep.population * 1.1, 10);
    expect(affected.upkeep.infrastructure).toBeCloseTo(base.upkeep.infrastructure * 1.2, 10);
    expect(affected.upkeep.garrison).toBeCloseTo(0.3, 10);
    expect(affected.upkeep.station).toBeCloseTo(0.4, 10);
    expect(affected.upkeep.general).toBeCloseTo(0.25, 10);
    expect(affected.upkeep.total).toBeCloseTo(
      affected.upkeep.population +
        affected.upkeep.infrastructure +
        affected.upkeep.garrison +
        affected.upkeep.station +
        0.25,
      10
    );
    expect(affected.upkeepPaid).toBeCloseTo(Math.min(affected.upkeep.total, affected.distributable), 10);
    expect(affected.net).toBeCloseTo(Math.max(0, affected.distributable - affected.upkeep.total), 10);
  });

  it("turns development upkeep into a local shortage before net", () => {
    options.map.goods = [{ ...good, value: 20 }];
    pack.burgs[1].population = 1;
    SystemEconomy.refresh();
    const base = SystemEconomy.get(1)!;
    expect(base.shortage).toBeGreaterThan(0);
    expect(base.net).toBe(0);

    setEffects({ stationUpkeepFlat: 0.4 });
    const affected = SystemEconomy.get(1)!;
    expect(affected.shortage).toBeCloseTo(base.shortage + 0.4, 5);
    expect(affected.net).toBe(0);
  });

  it("applies development unrest and access modifiers with infrastructure provision", () => {
    SystemEconomy.refresh();
    const base = SystemEconomy.get(1)!;
    const profile = polityProfileForState(pack.states[1]);

    setEffects({
      accessFlat: 0.05,
      infrastructureProvision: 0.2,
      unrestFlat: 0.05,
      unrestPct: 0.5
    });
    const affected = SystemEconomy.get(1)!;
    const pb = affected.prosperityBreakdown!;
    const basePb = base.prosperityBreakdown!;
    const served = Math.min(1, basePb.infrastructure + 0.2);
    const expectedAccess = Math.min(
      1,
      Math.max(
        profile.accessFloor,
        accessFromParts(basePb.needsMet, basePb.comfort, basePb.variety, served, profile.needsFloor)
      ) + 0.05
    );
    const expectedUnrest = Math.min(
      1,
      (basePb.shortageUnrest + basePb.sizeUnrest) * profile.unrestMultiplier * 1.5 + 0.05
    );

    expect(pb.infrastructure).toBeCloseTo(served, 10);
    expect(affected.access).toBeCloseTo(expectedAccess, 10);
    expect(pb.developmentAccess).toBeCloseTo(0.05, 10);
    expect(affected.unrest).toBeCloseTo(expectedUnrest, 10);
    expect(pb.developmentUnrest).toBeCloseTo(0.05, 10);
  });

  it("tracks development stockpile days without changing the stored stockpile yet", () => {
    setEffects({ stockpileDays: 21 });
    const affected = SystemEconomy.get(1)!;
    expect(affected.stockpileDays).toBe(21);
    expect(affected.stockpile).toBe(0);
  });

  it("scales catalog developments by tier and status and caps stacked contributions", () => {
    SystemEconomy.refresh();
    const base = SystemEconomy.get(1)!;

    DevelopmentEffects.set(1, resolveDevelopmentEffects([dev("a", "spaceport", { tier: "major" })]));
    SystemEconomy.refresh();
    const major = SystemEconomy.get(1)!;
    expect(major.productivity).toBeCloseTo(base.productivity * 1.04, 10);
    expect(major.upkeep.station).toBeCloseTo(0.4, 10);

    DevelopmentEffects.set(1, resolveDevelopmentEffects([dev("a", "spaceport", { tier: "outpost" })]));
    SystemEconomy.refresh();
    const outpost = SystemEconomy.get(1)!;
    expect(outpost.productivity).toBeCloseTo(base.productivity * 1.01, 10);
    expect(outpost.upkeep.station).toBeCloseTo(0.1, 10);

    DevelopmentEffects.set(1, resolveDevelopmentEffects([dev("a", "spaceport", { tier: "major", status: "planned" })]));
    SystemEconomy.refresh();
    const planned = SystemEconomy.get(1)!;
    expect(planned.productivity).toBeCloseTo(base.productivity, 10);
    expect(planned.upkeep.station).toBeCloseTo(0, 10);

    const stacked = Array.from({ length: 20 }, (_, index) => dev(`s-${index}`, "smithy", { tier: "major" }));
    DevelopmentEffects.set(1, resolveDevelopmentEffects(stacked));
    SystemEconomy.refresh();
    const capped = SystemEconomy.get(1)!;
    expect(capped.development!.productivityPct).toBe(0.5);
    expect(capped.productivity).toBeCloseTo(base.productivity * 1.5, 10);
  });

  it("keeps post-scarcity systems active with their profile floors and clamps effects", () => {
    pack.states[1].economy.mode = "post-scarcity";
    SystemEconomy.refresh();
    const base = SystemEconomy.get(1)!;
    const profile = polityProfileForState(pack.states[1]);

    expect(base.mode).toBe("post-scarcity");
    expect(base.profileId).toBe("federation");
    expect(base.access).toBeGreaterThanOrEqual(profile.accessFloor);

    setEffects({
      productivityPct: -0.5,
      capacityFlat: -20,
      accessFlat: -0.25,
      unrestFlat: 0.25,
      unrestPct: 0.5
    });
    const affected = SystemEconomy.get(1)!;
    expect(affected.productivity).toBeGreaterThan(0);
    expect(affected.gross).toBeGreaterThanOrEqual(0);
    expect(affected.access).toBeGreaterThanOrEqual(0);
    expect(affected.access).toBeLessThanOrEqual(1);
    expect(affected.unrest).toBeGreaterThanOrEqual(0);
    expect(affected.unrest).toBeLessThanOrEqual(1);
  });

  it("does not double count a development linked to a PF2e settlement structure", () => {
    const plain = resolveDevelopmentEffects([dev("a", "smithy", { tier: "major" })]);
    const linked = resolveDevelopmentEffects([
      dev("a", "smithy", { tier: "major", kingdomLink: { burgId: 1, structureInstanceId: "structure-1" } })
    ]);
    expect(linked).toEqual(plain);

    SystemEconomy.refresh();
    const base = SystemEconomy.get(1)!;
    DevelopmentEffects.set(1, linked);
    SystemEconomy.refresh();
    const affected = SystemEconomy.get(1)!;
    expect(affected.productivity).toBeCloseTo(base.productivity * (1 + 0.06), 10);
    expect(affected.development).toEqual(linked);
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
