import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/model/graph/pack-generator", () => ({ Pack: { markChanged: vi.fn() } }));
vi.mock("@/model/economy/accounts", () => ({
  Accounts: { ofState: vi.fn(() => ({ people: 1200, product: 10, wealth: 1, prosperity: 0.6, taxes: 2 })) }
}));
vi.mock("@/model/political/stability", () => ({ Stability: { get: vi.fn(() => ({ stability: 0.7, parts: {} })) } }));
vi.mock("@/model/society/development-generator", () => ({ Development: { getAverages: vi.fn(() => [40, 55]) } }));
vi.mock("@/model/economy/corruption", () => ({
  Corruption: { ofState: vi.fn(() => 20), getStateTendency: vi.fn(() => 20) }
}));

import { HEX_AREA_SQ_MI } from "@/data/kingmaker";
import { abilityMod, Kingdom } from "./kingdom";
import { kingdomHexArea } from "./kingdom-seed";

type Pack = Record<string, unknown>;

function makePack(): Pack {
  return {
    cells: {
      i: [1, 2, 3, 4],
      h: [30, 25, 80, 25],
      biome: [4, 4, 11, 6],
      r: [0, 5, 0, 0],
      f: [0, 0, 0, 0],
      province: [1, 1, 2, 0],
      state: [1, 1, 1, 1],
      good: [0, 0, 0, 0],
      burg: [0, 1, 0, 0]
    },
    features: [],
    markers: [],
    provinces: [
      { i: 1, name: "Alsdorf", state: 1 },
      { i: 2, name: "Highlands", state: 1 }
    ],
    burgs: [
      { i: 0, name: "Neutral", state: 0, cell: 0, population: 0 },
      { i: 1, name: "Capital", state: 1, cell: 2, population: 1.2 }
    ],
    states: [
      { i: 0, name: "Neutrals", economy: { collected: 0 } },
      {
        i: 1,
        name: "Valoria",
        fullName: "Kingdom of Valoria",
        form: "Monarchy",
        capital: 1,
        color: "#ff0000",
        area: 500,
        cells: 10,
        rural: 5,
        urban: 2,
        alert: 1,
        neighbors: [],
        diplomacy: {},
        economy: { collected: 10 }
      }
    ]
  };
}

describe("kingdom model", () => {
  beforeEach(() => {
    vi.stubGlobal("pack", makePack());
    vi.stubGlobal("options", {
      app: { mode: null },
      map: {
        graph: { sampling: "square" },
        units: {
          distance: { unit: "mi", scale: 3 },
          population: { scale: 1000, urbanization: { rate: 0.2 } },
          area: { unit: "square" },
          height: { unit: "m", exponent: 2 }
        },
        goods: []
      }
    });
  });

  it("derives Size from the state's area: area ÷ hex area (one 12-mile hex ≈ 124.71 mi²)", () => {
    expect(kingdomHexArea()).toBeCloseTo(HEX_AREA_SQ_MI, 2);
    // area 500 map-units² × scale 3² = 4500 mi² → floor(4500 / 124.71) = 36 hexes
    expect(Kingdom.size(1)).toBe(36);
    expect(Kingdom.size(1)).toBe(Math.floor(4500 / HEX_AREA_SQ_MI));
  });

  it("maps computed Size onto size tiers, Control DC and Resource Dice", () => {
    const tier = Kingdom.tier(1);
    expect(tier.nation).toBe("State");
    expect(tier.die).toBe("1d8");
    expect(tier.dcMod).toBe(2);
    expect(tier.storage).toBe(12);
    expect(Kingdom.controlDc(1)).toBe(14 + 2); // level 1 base 14 + size modifier
    const dice = Kingdom.resourceDice(1);
    expect(dice).toEqual({ count: 5, die: "1d8" });
  });

  it("suggests a seeded sheet from FMG data", () => {
    const { sheet, hints, hexes, settlements } = Kingdom.suggest(1);
    expect(sheet.government).toBe("feudalism"); // Monarchy → Feudalism
    expect(sheet.charter).toBe("open"); // no Vassal/Suzerain/Ally neighbors
    expect(sheet.heartland).toBe("mountain"); // the capital sits in the mountains province
    expect(hexes).toHaveLength(2);
    expect(hexes[0]).toMatchObject({
      id: "province:1",
      terrain: "plains",
      hasRiver: true,
      claimed: true,
      cleared: true
    });
    expect(hexes[1]).toMatchObject({ id: "province:2", terrain: "mountains" });
    expect(settlements).toHaveLength(1);
    expect(settlements[0]).toMatchObject({
      name: "Capital",
      type: "village",
      people: 240,
      consumption: 1,
      capital: true
    });
    // abilities: 10 + feudalism (stability, culture) + mountain heartland (stability)
    expect(sheet.abilities).toEqual({ culture: 12, economy: 10, loyalty: 10, stability: 14 });
    // hints carry the FMG fractions used to pick free boosts
    expect(hints.economy.fraction).toBeCloseTo(0.6);
    expect(hints.loyalty.fraction).toBeCloseTo(0.7);
    expect(hints.stability.fraction).toBeCloseTo(0.55);
    // ruins seeded from corruption/shanties/prosperity/stability
    expect(sheet.ruins?.corruption.points).toBe(5); // 20% → (20/40)×9
    expect(sheet.ruins?.crime.points).toBe(0);
    expect(sheet.ruins?.decay.points).toBe(4); // 1 − 0.6
    expect(sheet.ruins?.strife.points).toBe(3); // 1 − 0.7
    expect(sheet.unrest).toBe(0);
    // proficiencies: government's 2 + the four invested leaders' picks, ≤ 6 at level 1
    expect(Object.keys(sheet.proficiencies ?? {})).toHaveLength(6);
  });

  it("creates, stores and removes the sheet on the state", () => {
    expect(Kingdom.has(1)).toBe(false);
    const sheet = Kingdom.create(1, { name: "Valoria" });
    expect(sheet.name).toBe("Valoria");
    expect(sheet.version).toBe(1);
    expect(Kingdom.has(1)).toBe(true);
    expect(pack.states[1].kingdom).toBe(sheet);
    // JSON round-trip preserves the sheet (.map saves stringify pack.states)
    const restored = JSON.parse(JSON.stringify(pack.states[1].kingdom));
    expect(restored.ruins.corruption.threshold).toBe(10);
    Kingdom.remove(1);
    expect(Kingdom.has(1)).toBe(false);
  });

  it("recomputes abilities, feats and proficiencies when identity selections are overridden", () => {
    const sheet = Kingdom.create(1, { charter: "conquest" });
    // conquest: +Loyalty, −Culture; feudalism: +Stability +Culture; mountain heartland: +Stability
    expect(sheet.abilities).toEqual({ culture: 10, economy: 10, loyalty: 12, stability: 14 });
    expect(sheet.feats).toEqual(["fortifiedFiefs"]); // charter override keeps the government's feat
    Kingdom.remove(1);
  });

  it("computes skill modifiers: ability + proficiency + invested status − ruin − unrest", () => {
    const sheet = Kingdom.create(1, {});
    // trade: Economy mod 0 + trained (level 1 + 2 = 3) + treasurer invested (+1) = 4
    expect(Kingdom.skillModifier(sheet, "trade")).toBe(4);
    sheet.ruins.crime.penalty = 2;
    sheet.unrest = 5;
    expect(Kingdom.skillModifier(sheet, "trade")).toBe(4 - 2 - 2);
    Kingdom.remove(1);
  });

  it("counts settlement consumption and growth gates", () => {
    expect(Kingdom.consumption(1)).toBe(1);
    expect(Kingdom.settlementType(1500).type).toBe("town");
    expect(Kingdom.settlementType(30000).type).toBe("metropolis");
  });

  it("ability modifiers follow the standard scale", () => {
    expect(abilityMod(8)).toBe(-1);
    expect(abilityMod(10)).toBe(0);
    expect(abilityMod(14)).toBe(+2);
    expect(abilityMod(18)).toBe(+4);
  });

  it("syncFromMap refreshes territory and relations without touching user values", () => {
    const sheet = Kingdom.create(1, {});
    sheet.rp = 12;
    sheet.unrest = 4;
    Kingdom.syncFromMap(1);
    expect(sheet.rp).toBe(12);
    expect(sheet.unrest).toBe(4);
    expect(Object.keys(sheet.hexes)).toHaveLength(2);
    Kingdom.remove(1);
  });
});
