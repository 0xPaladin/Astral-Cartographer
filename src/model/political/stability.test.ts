import { beforeEach, describe, expect, it, vi } from "vitest";
import { Accounts } from "@/model/economy/accounts";
import { FactionEffects } from "@/model/economy/faction-effects";
import { Goods } from "@/model/economy/goods-generator";
import { PolityEconomy } from "@/model/economy/polity-economy";
import { Prosperity } from "@/model/economy/prosperity";
import { Military, UPKEEP_COST } from "./military-generator";
import { Stability } from "./stability";
import { noFinance } from "./states-generator";

const army = (troops: number) => [{ a: troops, u: { infantry: troops } }]; // the fork stores headcounts

beforeEach(() => {
  options.map.units.population.scale = 1000;
  options.map.units.population.urbanization.rate = 1;
  options.map.military.units = [{ name: "infantry", power: 1 }] as any;
  globalThis.pack = {
    deals: [[1]],
    burgs: [{ i: 0 }],
    cells: { i: [0, 1], state: [1, 1], culture: [1, 1], religion: [0, 0], pop: [50, 50], burg: [0, 0], f: [1, 1] },
    states: [
      { i: 0, name: "Neutrals", economy: noFinance() },
      {
        i: 1,
        culture: 1,
        capital: 0,
        cells: 10,
        burgs: 1,
        rural: 100, // 100 000 people
        urban: 0,
        military: army(500), // half a percent of them
        economy: { ...noFinance(), spent: { ...noFinance().spent, military: UPKEEP_COST } }
      }
    ]
  } as any;
});

describe("Military.getUpkeep", () => {
  it("is the military spending against what the forces' power needs, up to 1", () => {
    expect(Military.getUpkeep(1)).toBe(1); // 500 troops of power 1 need half of it
    pack.states[1].military = army(2000) as any;
    expect(Military.getUpkeep(1)).toBe(0.5);
  });

  it("scales the forces' power in battle, never below 0.05", () => {
    pack.states[1].military = army(2000) as any;
    expect(Military.getPower(1)).toBe(1); // 2 points of troops of power 1, half kept
    pack.states[1].military = army(100000) as any;
    expect(Military.getBattleUpkeep(1)).toBe(0.05); // 1% kept
    expect(Military.getPower(1)).toBe(5);
  });

  it("gives a regiment's power with its state's battle upkeep", () => {
    pack.states[1].military = [...army(1500), ...army(500)].map(regiment => ({ ...regiment, state: 1 })) as any;
    expect(Military.getRegimentPower(pack.states[1].military![1])).toBe(0.25); // half a point of troops, the state's forces half kept
  });

  it("is 1 before the economy has run, for the neutral lands and for anarchies", () => {
    expect(Military.getUpkeep(0)).toBe(1);
    pack.states[1].military = army(2000) as any;
    pack.states[1].form = "Anarchy";
    expect(Military.getUpkeep(1)).toBe(1);
    pack.states[1].form = "Monarchy";
    pack.deals = [];
    pack.states[1].military = army(2000) as any;
    expect(Military.getUpkeep(1)).toBe(1);
  });
});

describe("Stability.get", () => {
  it("sums its parts: a kept army supports it, an unkept one undermines it", () => {
    vi.spyOn(Accounts, "ofState").mockReturnValue({ prosperity: 0.25, taxes: 0, product: 100 } as any);
    vi.spyOn(Prosperity, "getRuralCell").mockReturnValue({ living: { prosperity: 0.25 } } as any);
    const kept = Stability.get(1)!;
    expect(kept.parts.prosperity).toBeCloseTo(0.25);
    expect(kept.parts.army).toBeCloseTo(0.15);
    expect(kept.stability).toBeCloseTo(0.5 + 0.25 + 0.15);

    pack.states[1].military = army(4000) as any; // a quarter kept
    expect(Stability.get(1)!.parts.army).toBeCloseTo(-0.075);
  });

  it("is null for the neutral lands and before the economy has run", () => {
    vi.spyOn(Accounts, "ofState").mockReturnValue(null);
    expect(Stability.get(1)).toBeNull();
    expect(Stability.get(0)).toBeNull();
  });

  it("applies state and province stability adjustments (user and sim) weighted by province share", () => {
    vi.spyOn(Accounts, "ofState").mockReturnValue({ prosperity: 0.25, taxes: 0, product: 100 } as any);
    vi.spyOn(Prosperity, "getRuralCell").mockReturnValue({ living: { prosperity: 0.25 } } as any);
    pack.provinces = [
      { i: 0 },
      { i: 1, state: 1, burg: 0, stabilityAdjustments: [{ name: "Local Shrine", value: 10 }] }
    ] as any;
    pack.cells.province = new Uint16Array([1, 1]);
    pack.states[1].economy.stabilityAdjustments = [{ name: "Festival", value: 5 }];
    pack.states[1].economy.simStabilityAdjustments = [{ name: "War Exhaustion", value: -20 }];

    const result = Stability.get(1)!;
    expect(result.parts.adjustments).toBeCloseTo(-0.05);
    expect(result.stability).toBeCloseTo(0.5 + 0.25 + 0.15 - 0.05);
  });

  it("includes active markers in provincial and state stability adjustments", () => {
    vi.spyOn(Accounts, "ofState").mockReturnValue({ prosperity: 0.25, taxes: 0, product: 100 } as any);
    vi.spyOn(Prosperity, "getRuralCell").mockReturnValue({ living: { prosperity: 0.25 } } as any);
    pack.provinces = [{ i: 0 }, { i: 1, state: 1, burg: 0 }] as any;
    pack.cells.province = new Uint16Array([1, 1]);
    pack.cells.h = new Uint8Array([30, 30]);
    pack.markers = [
      { i: 0, type: "brigands", name: "Red Bandits", cell: 0, x: 0, y: 0 }, // -5%
      { i: 1, type: "libraries", name: "Royal Archive", cell: 1, x: 1, y: 1 } // +4%
    ] as any;

    const prov = Stability.getProvince(1)!;
    expect(prov.parts.adjustments).toBeCloseTo(-0.01);
    expect(Stability.get(1)!.parts.adjustments).toBeCloseTo(-0.01);
  });

  it("sums faction host stability effects per province", () => {
    FactionEffects.clear();
    FactionEffects.set({
      factionId: 1,
      factionName: "Test Faction",
      nodeKey: "hq",
      burgId: 1,
      provinceId: 1,
      cell: 1,
      capacity: 0,
      unrest: 0,
      stability: 5,
      access: 0,
      lines: []
    });
    expect(FactionEffects.stabilityForProvince(1)).toBe(5);
    FactionEffects.clear();
  });
});

describe("Military.getEquipped", () => {
  beforeEach(() => {
    options.map.military.units = [
      { name: "infantry", type: "melee" },
      { name: "cavalry", type: "mounted", goods: [2, 3] },
      { name: "knights", type: "mounted", goods: [2] },
      { name: "fleet", type: "naval", goods: [4] }
    ] as any;
    options.map.goods = [
      { i: 1, name: "Arms" },
      { i: 2, name: "Horses", demandCoverage: { military: 0.5 } },
      { i: 3, name: "Camels", demandCoverage: { utilities: 1 } }, // no military coverage: a unit each
      { i: 4, name: "Boats", demandCoverage: { military: 1 } }
    ] as any;
    Goods.sync();
  });

  it("equips a unit by what the state consumes of its goods and their military coverage, shared goods split by troops", () => {
    vi.spyOn(Accounts, "getConsumption").mockReturnValue([0, 0, 2, 1, 0]);
    // horses: 2 × 0.365 × 0.5 = 0.365 points equipped, 3/4 to cavalry; camels: 0.365, all to cavalry
    const equipped = Military.getEquipped(1, { infantry: 5, cavalry: 0.9, knights: 0.3, fleet: 0.01 });
    expect(equipped.infantry).toBe(1); // needs no goods
    expect(equipped.cavalry).toBeCloseTo((0.365 * 0.75 + 0.365) / 0.9);
    expect(equipped.knights).toBeCloseTo((0.365 * 0.25) / 0.3);
    expect(equipped.fleet).toBe(0);
  });

  it("needs no goods for a unit without the goods field, as in maps and rosters saved before it", () => {
    options.map.military.units = [{ name: "legion", type: "melee" }] as any;
    vi.spyOn(Accounts, "getConsumption").mockReturnValue([]);
    expect(Military.getEquipped(1, { legion: 5 })).toEqual({ legion: 1 });
  });

  it("is full when goods suffice, and before the economy has run", () => {
    vi.spyOn(Accounts, "getConsumption").mockReturnValue([0, 0, 100, 0, 1]);
    expect(Military.getEquipped(1, { cavalry: 0.1, knights: 0.1, fleet: 0.01 })).toEqual({
      infantry: 1,
      cavalry: 1,
      knights: 1,
      fleet: 1
    });
    pack.deals = [];
    expect(Military.getEquipped(1, { cavalry: 0.1 }).cavalry).toBe(1);
  });
});

describe("command stability", () => {
  it("reads command burden, leakage and court provision", () => {
    const state = pack.states[1];
    state.form = "Monarchy";
    state.burgs = 5;
    (options as { generation?: unknown }).generation = { setting: "astralImperium" };
    const need = Military.getUpkeepNeed(1);
    state.economy = {
      ...state.economy,
      mode: "command",
      command: {
        capacity: 100,
        extractionRate: 0.4,
        extraction: 40,
        allocated: { court: 10, administration: 5, infrastructure: 5, military: 20 },
        leaked: 4,
        effective: { court: 9.6, administration: 4.8, infrastructure: 4.8, military: need / 2 },
        provision: { court: 0.5, administration: 1, infrastructure: 1, military: 0.5 },
        surplus: 0,
        stockpile: 0,
        shortfall: 0,
        supplySecurity: 1,
        access: 0.25
      }
    } as never;
    vi.spyOn(Accounts, "ofState").mockReturnValue({ prosperity: 0.25, taxes: 0, product: 100 } as any);
    vi.spyOn(Prosperity, "getRuralCell").mockReturnValue({ living: { prosperity: 0.25 } } as any);

    const result = Stability.get(1)!;
    expect(result.parts.court).toBeCloseTo(0.125);
    expect(result.parts.burden).toBeCloseTo(-0.12);
    expect(result.parts.corruption).toBeCloseTo(-0.05);
    expect(result.stability).toBeCloseTo(0.705, 2);
  });

  it("applies empire overhead and local unrest to stability", () => {
    const state = pack.states[1];
    state.form = "Monarchy";
    state.burgs = 5;
    (options as { generation?: unknown }).generation = { setting: "astralImperium" };
    state.economy = {
      ...state.economy,
      mode: "command",
      command: {
        capacity: 100,
        extraction: 40,
        leaked: 4,
        effective: { court: 0, administration: 0, infrastructure: 0, military: 0 },
        provision: { court: 0, administration: 0, infrastructure: 0, military: 0 },
        supplySecurity: 1,
        access: 0.5
      }
    } as never;
    vi.spyOn(Accounts, "ofState").mockReturnValue({ prosperity: 0.5, taxes: 0, product: 100 } as never);
    vi.spyOn(Prosperity, "getRuralCell").mockReturnValue({ living: { prosperity: 0.5 } } as never);
    vi.spyOn(PolityEconomy, "ofState").mockReturnValue({
      effective: { military: 0 },
      empire: { stabilityPenalty: 0.25 },
      unrest: 0.5
    } as never);

    const result = Stability.get(1)!;
    expect(result.parts.overhead).toBeCloseTo(-0.075);
    expect(result.parts.unrest).toBeCloseTo(-0.1);
  });

  it("treats post-scarcity extraction as no burden and uses access", () => {
    const state = pack.states[1];
    state.form = "Monarchy";
    state.burgs = 5;
    (options as { generation?: unknown }).generation = { setting: "astralTrek" };
    const need = Military.getUpkeepNeed(1);
    state.economy = {
      ...state.economy,
      mode: "post-scarcity",
      command: {
        capacity: 100,
        extractionRate: 0.75,
        extraction: 75,
        allocated: { court: 10, administration: 5, infrastructure: 5, military: 20 },
        leaked: 2,
        effective: { court: 9.8, administration: 4.9, infrastructure: 4.9, military: need },
        provision: { court: 0.8, administration: 1, infrastructure: 1, military: 1 },
        surplus: 0,
        stockpile: 1000,
        shortfall: 0,
        supplySecurity: 1,
        access: 0.9
      }
    } as never;
    vi.spyOn(Accounts, "ofState").mockReturnValue({ prosperity: 0.1, taxes: 0, product: 100 } as any);
    vi.spyOn(Prosperity, "getRuralCell").mockReturnValue({ living: { prosperity: 0.1 } } as any);

    const result = Stability.get(1)!;
    expect(result.parts.burden).toBe(0);
    expect(result.parts.prosperity).toBeCloseTo(0.5); // access is 90%, above the 50% prosperity cap
    expect(result.parts.corruption).toBeCloseTo(-0.0133, 3);
  });
});
