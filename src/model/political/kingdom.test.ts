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
vi.mock("@/model/economy/goods-generator", () => ({
  Goods: {
    get: vi.fn((id: number) =>
      id === 1
        ? { name: "Wood", tags: [] }
        : id === 2
          ? { name: "Iron", tags: ["ore"] }
          : id === 3
            ? { name: "Grain", tags: ["food"] }
            : undefined
    )
  }
}));
vi.mock("@/utils/probability-utils", () => ({ rand: vi.fn(() => 0.9) }));

import { KINGDOM_FEATS } from "@/data/kingmaker";
import { rand } from "@/utils/probability-utils";
import { abilityMod, featEligible, Kingdom } from "./kingdom";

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
      good: [0, 1, 2, 0],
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
        provinces: [1, 2],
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

  it("Size tracks the state's provinces (one province = one kingdom hex)", () => {
    expect(Kingdom.size(1)).toBe(2);
    const tier = Kingdom.tier(1);
    expect(tier.nation).toBe("Territory");
    expect(tier.die).toBe("1d4");
    expect(tier.dcMod).toBe(0);
    expect(tier.storage).toBe(4);
    expect(Kingdom.controlDc(1)).toBe(14); // level 1 base 14 + no size modifier
    expect(Kingdom.resourceDice(1)).toEqual({ count: 5, die: "1d4" });
  });

  it("suggests a seeded sheet from FMG data", () => {
    const { sheet, hints, provinces, settlements } = Kingdom.suggest(1);
    expect(sheet.government).toBe("feudalism"); // Monarchy → Feudalism
    expect(sheet.charter).toBe("open"); // no Vassal/Suzerain/Ally neighbors
    expect(sheet.heartland).toBe("mountain"); // the capital sits in the mountains province
    expect(provinces).toHaveLength(2);
    expect(provinces[0]).toMatchObject({
      id: "province:1",
      terrain: "plains",
      hasRiver: true,
      claimed: true,
      cleared: true
    });
    expect(provinces[1]).toMatchObject({ id: "province:2", terrain: "mountains" });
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

  it("seeds Work Sites and Farmland from stability and prosperity at founding", () => {
    const cells = pack.cells as unknown as Record<string, number[]>;
    cells.i.push(4);
    cells.h[4] = 30;
    cells.biome[4] = 4;
    cells.r[4] = 0;
    cells.f[4] = 0;
    cells.province[4] = 3;
    cells.state[4] = 1;
    cells.good[4] = 3;
    cells.burg[4] = 0;
    (pack.provinces as unknown as { i: number; name: string; state: number }[]).push({
      i: 3,
      name: "Fields",
      state: 1
    });
    (pack.states[1].provinces as number[]).push(3);

    vi.mocked(rand).mockReturnValue(0.1); // below stability 0.7 and farmland 0.65
    const developed = Kingdom.suggest(1).sheet;
    expect(developed.provinces?.["province:1"].improvements).toContain("workSite:lumber");
    expect(developed.provinces?.["province:2"].improvements).toContain("workSite:ore");
    expect(developed.provinces?.["province:3"].improvements).toContain("farmland");

    vi.mocked(rand).mockReturnValue(0.9); // above both chances
    const wild = Kingdom.suggest(1).sheet;
    expect(wild.provinces?.["province:1"].improvements?.some(improvement => improvement.startsWith("workSite"))).toBe(
      false
    );
    expect(wild.provinces?.["province:3"].improvements).toContain("farmlandCandidate");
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

  it("recomputes abilities and keeps the government feat when identity selections change", () => {
    const sheet = Kingdom.create(1, { charter: "conquest" });
    // conquest: +Loyalty, −Culture; feudalism: +Stability +Culture; mountain heartland: +Stability
    expect(sheet.abilities).toEqual({ culture: 10, economy: 10, loyalty: 12, stability: 14 });
    expect(sheet.feats).toEqual(["fortifiedFiefs"]); // charter override keeps the government's feat
    Kingdom.setIdentity(1, { government: "despotism" });
    // despotism: +Stability +Economy; conquest: +Loyalty −Culture; mountain: +Stability
    expect(sheet.abilities).toEqual({ culture: 8, economy: 12, loyalty: 12, stability: 14 });
    expect(sheet.feats).toContain("crushDissent");
    expect(sheet.feats).not.toContain("fortifiedFiefs");
    // proficiencies are user-managed and survive the change
    expect(sheet.proficiencies.trade).toBe("trained");
    Kingdom.remove(1);
  });

  it("computes skill modifiers: ability + proficiency + invested status − ruin + unrest tier", () => {
    const sheet = Kingdom.create(1, {});
    // trade: Economy mod 0 + trained (level 1 + 2 = 3) + treasurer invested (+1) = 4
    expect(Kingdom.skillModifier(sheet, "trade")).toBe(4);
    sheet.ruins.crime.penalty = 2;
    sheet.unrest = 5;
    expect(Kingdom.skillModifier(sheet, "trade")).toBe(4 - 2 - 2);
    Kingdom.remove(1);
  });

  it("sets and unsets skill ranks within the trained cap", () => {
    const sheet = Kingdom.create(1, {});
    expect(Object.keys(sheet.proficiencies)).toHaveLength(6);
    // the cap is 6 at level 1: training a 7th skill is refused
    expect(Kingdom.setSkillRank(sheet, "boating", "trained")).toContain("At most 6");
    expect(sheet.proficiencies.boating).toBeUndefined();
    // untraining frees a slot
    expect(Kingdom.setSkillRank(sheet, "trade", "untrained")).toBeNull();
    expect(sheet.proficiencies.trade).toBeUndefined();
    expect(Kingdom.setSkillRank(sheet, "boating", "trained")).toBeNull();
    expect(sheet.proficiencies.boating).toBe("trained");
    Kingdom.remove(1);
  });

  it("adds and removes feats honouring level, duplicates and prerequisites", () => {
    const sheet = Kingdom.create(1, {});
    expect(Kingdom.addFeat(sheet, "fameAndFortune")).toContain("level 11"); // level gate
    expect(Kingdom.addFeat(sheet, "crushDissent")).toContain("Requires trained in Warfare");
    sheet.level = 3; // let the level gate pass to expose the ability prerequisite
    expect(Kingdom.addFeat(sheet, "inspiringEntertainment")).toContain("Requires Culture 14"); // culture is 12
    expect(Kingdom.addFeat(sheet, "skillTraining")).toBeNull();
    expect(Kingdom.addFeat(sheet, "skillTraining")).toBeNull(); // repeatable
    expect(Kingdom.addFeat(sheet, "fortifiedFiefs")).toContain("is already taken"); // granted by government
    const fortifiedFiefs = KINGDOM_FEATS.find(feat => feat.id === "fortifiedFiefs")!;
    expect(featEligible(sheet, fortifiedFiefs)).toBeNull();
    Kingdom.removeFeat(sheet, "skillTraining");
    expect(sheet.feats.filter(feat => feat === "skillTraining")).toHaveLength(1);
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
    expect(Object.keys(sheet.provinces)).toHaveLength(2);
    Kingdom.remove(1);
  });

  it("projects per-turn income from provinces and Farmland", () => {
    const sheet = Kingdom.create(1, {});
    const income = Kingdom.income(1);
    // resource dice: 5×d4 expected 12.5; storage 4 (Territory tier)
    expect(income.rp).toEqual({ count: 5, die: "1d4", expected: 12.5 });
    // province 1 has Wood (Resource → Lumber 2), province 2 has Iron (Resource → Ore 2)
    expect(income.commodities.lumber).toEqual({ perTurn: 0, potential: 2, storage: 4 });
    expect(income.commodities.ore).toEqual({ perTurn: 0, potential: 2, storage: 4 });
    expect(income.consumption).toBe(1);
    // Work Sites produce once improvements are recorded; Farmland offsets Consumption
    sheet.provinces["province:1"].improvements.push("workSite", "farmland");
    const worked = Kingdom.income(1);
    expect(worked.commodities.lumber.perTurn).toBe(2); // a Resource hex doubles the Work Site
    expect(worked.foodOffset).toBe(1);
    Kingdom.remove(1);
  });

  it("scales the farmland offset with the settlements a province feeds", () => {
    const sheet = Kingdom.create(1, {});
    sheet.provinces["province:2"].improvements.push("farmland");
    expect(Kingdom.income(1).foodOffset).toBe(1); // the capital alone
    // a second village in the same province doubles the farmland's food
    (pack.burgs as unknown as { i: number; name: string; state: number; cell: number; population: number }[]).push({
      i: 2,
      name: "Hamlet",
      state: 1,
      cell: 2,
      population: 1.2
    });
    expect(Kingdom.income(1).foodOffset).toBe(2);
    expect(Kingdom.consumption(1)).toBe(2);
    Kingdom.remove(1);
  });

  it("edits the treasury, unrest, ruins and fame with clamping", () => {
    const sheet = Kingdom.create(1, {});
    Kingdom.setRp(1, 17);
    expect(sheet.rp).toBe(17);
    Kingdom.setRp(1, -5);
    expect(sheet.rp).toBe(0);
    Kingdom.setCommodity(1, "food", 99);
    expect(sheet.commodities.food).toBe(4); // storage cap at Size 2
    Kingdom.setCommodity(1, "ore", 3);
    expect(sheet.commodities.ore).toBe(3);
    Kingdom.setUnrest(1, 7);
    expect(sheet.unrest).toBe(7);
    Kingdom.setRuin(1, "crime", { points: 3, penalty: 1 });
    expect(sheet.ruins.crime).toMatchObject({ points: 3, penalty: 1 });
    Kingdom.setFame(1, 9);
    expect(sheet.famePoints).toBe(3);
    Kingdom.remove(1);
  });
});
