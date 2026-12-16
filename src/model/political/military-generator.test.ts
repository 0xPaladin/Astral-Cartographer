import { beforeEach, describe, expect, it, vi } from "vitest";
import { ASTRAL_GOODS_DATA } from "@/data/astral-goods";
import { Accounts } from "@/model/economy/accounts";
import { Corruption } from "@/model/economy/corruption";
import { Goods } from "@/model/economy/goods-generator";
import { PolityEconomy } from "@/model/economy/polity-economy";
import { StateOrders } from "@/model/economy/state-orders";
import { SystemEconomy } from "@/model/economy/system-economy";
import { SystemUpkeep } from "@/model/economy/system-upkeep";
import { Trade } from "@/model/economy/trade";
import { formationComponentIds } from "@/model/political/astral-forces";
import { fleetHulls, fleetUpkeep } from "@/model/political/fleet-support";
import { Military, type Regiment } from "@/model/political/military-generator";
import {
  astralDoctrineModifier,
  getAstralMilitaryUnits,
  getDefaultMilitaryUnits,
  isAstralMilitaryUnits
} from "@/model/political/military-units";

function setupAstralPack(development: number, rosterId = "verseCelestialBase") {
  globalThis.TIME = false;
  globalThis.options = {
    app: { mode: "" },
    generation: { setting: "astralTrek" },
    map: {
      astral: true,
      seed: "mil-test",
      military: { units: getAstralMilitaryUnits() },
      units: { population: { scale: 1000, urbanization: { rate: 0.1 } } },
      goods: []
    }
  } as unknown as typeof options;

  globalThis.grid = {
    cells: {
      temp: new Int8Array([10, 10, 10, 10])
    }
  } as unknown as typeof grid;

  globalThis.pack = {
    cells: {
      i: [0, 1, 2, 3],
      p: [
        [10, 10],
        [20, 20],
        [30, 30],
        [40, 40]
      ],
      state: new Uint16Array([0, 1, 1, 1]),
      biome: new Uint8Array([1, 1, 1, 1]),
      culture: new Uint16Array([0, 1, 1, 1]),
      religion: new Uint16Array([0, 0, 0, 0]),
      f: new Uint16Array([0, 1, 1, 1]),
      t: new Int8Array([1, 1, 1, 1]),
      province: new Uint16Array([0, 0, 0, 0]),
      burg: new Uint16Array([0, 1, 2, 0]),
      pop: new Float32Array([0, 50, 40, 20]),
      s: new Uint16Array([0, 100, 80, 30]),
      haven: new Uint16Array([0, 0, 0, 0]), // landlocked cells — fleets must still form in Astral TL3+
      development: new Uint8Array([0, development, development, development]),
      good: new Uint16Array([0, 0, 0, 0]),
      c: [[1], [0, 2], [1, 3], [2]]
    },
    cultures: [
      { i: 0, name: "Wild", base: "VRCEL" },
      { i: 1, name: "Celestial", base: "VRCEL", type: "Generic", expansionism: 1, development }
    ],
    burgs: [
      0,
      {
        i: 1,
        cell: 1,
        x: 20,
        y: 20,
        name: "Aurelia",
        culture: 1,
        state: 1,
        capital: 1,
        port: 1,
        population: 25,
        habitable: true
      },
      {
        i: 2,
        cell: 2,
        x: 30,
        y: 30,
        name: "Vesper",
        culture: 1,
        state: 1,
        capital: 0,
        port: 0,
        population: 15,
        habitable: true
      }
    ],
    states: [
      { i: 0, name: "Neutrals" },
      {
        i: 1,
        name: "Aurelia",
        form: "Republic",
        type: "Generic",
        capital: 1,
        center: 1,
        culture: 1,
        rosterId,
        area: 120,
        cells: 3,
        burgs: 2,
        diplomacy: ["x", "x"],
        neighbors: [],
        expansionism: 1,
        alert: 1,
        military: []
      }
    ],
    markets: [],
    biomes: [{ habitability: 100 }, { habitability: 100 }],
    deals: []
  } as unknown as typeof pack;
}

describe("Astral military units and generator", () => {
  beforeEach(() => {
    setupAstralPack(85);
  });

  it("reads a command polity's military allocation for upkeep", () => {
    const state = pack.states[1];
    state.form = "Monarchy";
    state.burgs = 5;
    (options as { generation?: unknown }).generation = { setting: "astralImperium" };
    state.economy = { mode: "command" } as never;

    const polity = vi.spyOn(PolityEconomy, "ofState").mockReturnValue({ effective: { military: 5 } } as never);
    const need = vi.spyOn(Military, "getUpkeepNeed").mockReturnValue(10);
    try {
      expect(Military.getUpkeep(1)).toBeCloseTo(0.5);
    } finally {
      need.mockRestore();
      polity.mockRestore();
    }
  });

  it("distinguishes Astral military units from standard fantasy units", () => {
    const standard = getDefaultMilitaryUnits();
    const astral = getAstralMilitaryUnits();

    expect(isAstralMilitaryUnits(standard)).toBe(false);
    expect(isAstralMilitaryUnits(astral)).toBe(true);
    expect(astral.map(u => u.name)).toEqual([
      "militia",
      "marines",
      "garrison",
      "strike_wings",
      "corvette_squadrons",
      "frigate_squadrons",
      "destroyer_squadrons",
      "cruiser_squadrons",
      "carrier_groups",
      "capital_ships",
      "void_fleets",
      "armor",
      "artillery",
      "aviation",
      "logistics",
      "special_operations",
      "survey"
    ]);
    expect(astral.find(unit => unit.name === "armor")?.type).toBe("armor");
    expect(astral.find(unit => unit.name === "survey")?.type).toBe("survey");
    expect(astral.find(unit => unit.name === "strike_wings")?.spaceClass).toBe("fighter");
    expect(astral.find(unit => unit.name === "frigate_squadrons")?.spaceClass).toBe("frigate");
    expect(astral.find(unit => unit.name === "carrier_groups")?.spaceClass).toBe("carrier");
    expect(astral.find(unit => unit.name === "void_fleets")?.spaceClass).toBe("dreadnought");
  });

  it("applies regime doctrine modifiers to force composition", () => {
    expect(astralDoctrineModifier("postScarcity", "capital_ships")).toBeGreaterThan(1);
    expect(astralDoctrineModifier("postScarcity", "marines")).toBeLessThan(1);
    expect(astralDoctrineModifier("stratified", "militia")).toBeGreaterThan(1);
    expect(astralDoctrineModifier("stratified", "special_operations")).toBeLessThan(1);
    expect(astralDoctrineModifier("alienDespotism", "logistics")).toBeLessThan(1);
    expect(astralDoctrineModifier("standardSciFi", "marines")).toBe(1);
  });

  it("raises the federation ship-class ladder", () => {
    setupAstralPack(85, "scifiFederationBase");
    Military.generate();
    const fleetTypes = new Set(
      (pack.states[1].military ?? []).filter(r => r.n === 1).flatMap(r => (r.units ?? []).map(b => b.type))
    );
    expect([...fleetTypes].some(type => type === "strike_wings" || type === "corvette_squadrons")).toBe(true);
    expect([...fleetTypes].some(type => type === "capital_ships" || type === "void_fleets")).toBe(true);
  });

  it("raises generic branch units instead of roster unit ids", () => {
    setupAstralPack(85, "scifiFederationBase");
    Military.generate();
    const branches = new Set((options.map.military.units ?? []).map(unit => unit.name));
    const regiments = pack.states[1].military ?? [];
    const raised = regiments.flatMap(regiment => Object.keys(regiment.u ?? {}));

    expect(raised.length).toBeGreaterThan(0);
    expect(raised.every(id => branches.has(id))).toBe(true);
    expect(raised).not.toContain("cel_paladin");
    expect(regiments.every(regiment => !regiment.composition && !regiment.unitOrigins)).toBe(true);
  });

  it("restricts TL0-2 worlds to ground forces and unlocks orbital fleets for TL3+ landlocked systems", () => {
    setupAstralPack(30); // TL1-2 Industrial/Primitive
    Military.generate();
    const lowTechRegs = pack.states[1].military ?? [];
    expect(lowTechRegs.length).toBeGreaterThan(0);
    expect(lowTechRegs.every(r => r.n === 0)).toBe(true);
    expect(lowTechRegs.reduce((sum, r) => sum + Number(Military.getTotal(r)), 0)).toBeGreaterThan(0);
    const lowTechBranches = lowTechRegs.flatMap(regiment => Object.keys(regiment.u ?? {}));
    for (const branch of ["armor", "artillery", "aviation", "special_operations"])
      expect(lowTechBranches).not.toContain(branch);

    setupAstralPack(85); // TL4 Interstellar
    Military.generate();
    const highTechRegs = pack.states[1].military ?? [];
    const fleetRegs = highTechRegs.filter(r => r.n === 1);
    expect(fleetRegs.length).toBeGreaterThan(0);
    expect(fleetRegs.reduce((sum, r) => sum + Number(Military.getTotal(r)), 0)).toBeGreaterThan(0);
  });

  it("resolves roster unit IDs and applies Astral tech multipliers in getPower", () => {
    setupAstralPack(20, "verseCelestialBase");
    pack.states[1].military = [
      {
        i: 1,
        name: "Test",
        a: 100,
        u: { cel_paladin: 100 },
        cell: 1,
        x: 20,
        y: 20,
        bx: 20,
        by: 20,
        n: 0,
        state: 1,
        icon: "⚔️"
      }
    ];
    const lowTechPower = Military.getPower(1);

    setupAstralPack(110, "verseCelestialBase");
    pack.states[1].military = [
      {
        i: 1,
        name: "Test",
        a: 100,
        u: { cel_paladin: 100 },
        cell: 1,
        x: 20,
        y: 20,
        bx: 20,
        by: 20,
        n: 0,
        state: 1,
        icon: "⚔️"
      }
    ];
    const postScarcityPower = Military.getPower(1);

    expect(lowTechPower).toBeGreaterThan(0);
    expect(postScarcityPower).toBeGreaterThan(lowTechPower * 2);
  });

  it("uses the config unit origin for a regiment's power", () => {
    setupAstralPack(85);
    const regiment: Regiment = {
      i: 1,
      name: "Test",
      a: 100,
      u: { cel_paladin: 100 },
      unitOrigins: { cel_paladin: "marines" },
      cell: 1,
      x: 20,
      y: 20,
      bx: 20,
      by: 20,
      n: 0,
      state: 1,
      icon: "⚔️"
    };
    pack.states[1]!.military = [regiment];
    const marinePower = Military.getPower(1);

    regiment.unitOrigins = { cel_paladin: "capital_ships" };
    const capitalPower = Military.getPower(1);
    expect(capitalPower).toBeGreaterThan(marinePower * 10);
  });

  it("scales battle power by formation readiness", () => {
    setupAstralPack(85);
    pack.states[1]!.military = [
      {
        i: 1,
        name: "Test",
        a: 100,
        u: { cel_paladin: 100 },
        cell: 1,
        x: 20,
        y: 20,
        bx: 20,
        by: 20,
        n: 0,
        state: 1,
        icon: "⚔️",
        formationReadiness: 1
      }
    ];
    const ready = Military.getPower(1);
    pack.states[1]!.military[0]!.formationReadiness = 0.5;
    expect(Military.getPower(1)).toBeCloseTo(ready * 0.5, 5);
  });

  it("reads formation readiness for the battle multiplier", () => {
    setupAstralPack(85);
    const regiment: Regiment = {
      i: 1,
      name: "Test",
      a: 100,
      u: { cel_paladin: 100 },
      cell: 1,
      x: 20,
      y: 20,
      bx: 20,
      by: 20,
      n: 0,
      state: 1,
      icon: "⚔️",
      formationId: 0
    };
    pack.states[1]!.military = [regiment];
    pack.states[1]!.formations = [
      {
        i: 0,
        state: 1,
        theater: 0,
        echelon: "army",
        role: "frontier",
        name: "Test Army",
        icon: "",
        homeSystem: 1,
        stationSystem: 1,
        regimentIds: [1],
        childIds: [],
        readiness: 0.5
      }
    ];
    expect(Military.getBattleMultiplier(regiment)).toBeCloseTo(0.5, 5);
    regiment.formationReadiness = 0.8;
    expect(Military.getBattleMultiplier(regiment)).toBeCloseTo(0.8, 5);
  });

  it("grants post-scarcity systems full equipment in getEquipped", () => {
    setupAstralPack(110);
    const equipped = Military.getEquipped(1, { militia: 100, void_fleets: 50 });
    expect(equipped.militia).toBe(1);
    expect(equipped.void_fleets).toBe(1);
  });

  it("equips a capacity polity in full and keeps the goods gate for a market polity", () => {
    setupAstralPack(85);
    options.map.goods = structuredClone(ASTRAL_GOODS_DATA);
    Goods.sync();
    pack.deals = [[1]] as never; // the economy has run
    vi.spyOn(Accounts, "getConsumption").mockReturnValue({ 11: 5 } as never); // 5 Conventional Munitions
    const state = pack.states[1]!;
    (options as { generation?: unknown }).generation = { setting: "astralImperium" };
    state.economy = { mode: "command" } as never;
    const command = Military.getEquipped(1, { void_fleets: 10, corvette_squadrons: 10 });
    expect(command.void_fleets).toBe(1);
    expect(command.corvette_squadrons).toBe(1);

    state.economy = { mode: "market" } as never;
    const market = Military.getEquipped(1, { void_fleets: 10, corvette_squadrons: 10 });
    expect(market.void_fleets).toBe(0); // nothing it needs was consumed: the ships take the field as levies
    expect(market.corvette_squadrons).toBeCloseTo((5 * 0.365 * 2) / 10); // EQUIPMENT: munitions cover corvettes partly
  });

  it("merges long platoon chains in linear time without duplicating composition counts", () => {
    setupAstralPack(70);
    const state = pack.states[1]!;
    const platoons = Array.from({ length: 60 }, (_, idx) => ({
      cell: 1,
      a: 10 + idx,
      t: 10 + idx,
      x: 20,
      y: 20,
      u: "militia",
      n: 0,
      s: 0,
      type: "melee",
      unitName: "militia"
    }));
    const regiments = (
      Military as unknown as {
        createRegimentsForProvince: (
          nodes: typeof platoons,
          s: typeof state,
          provId: number,
          first: number,
          expected: number
        ) => Array<{ a: number; composition?: Record<string, Record<string, number>> }>;
      }
    ).createRegimentsForProvince(platoons, state, 0, 0, 6000);

    const expectedTotal = platoons.reduce((sum, p) => sum + p.a, 0);
    expect(regiments.length).toBe(1);
    expect(regiments[0]!.a).toBe(expectedTotal);
    expect(regiments[0]!.composition?.militia?.militia).toBe(expectedTotal);
  });

  it("keeps one fleet stack per province, separate from land", () => {
    setupAstralPack(85);
    const state = pack.states[1]!;
    const platoons = [
      { cell: 1, a: 100, t: 100, x: 20, y: 20, u: "militia", n: 0, s: 0, type: "melee", unitName: "militia" },
      { cell: 2, a: 200, t: 200, x: 30, y: 30, u: "militia", n: 0, s: 0, type: "melee", unitName: "militia" },
      { cell: 1, a: 10, t: 10, x: 20, y: 20, u: "cavalry", n: 1, s: 1, type: "mounted", unitName: "strike_wings" },
      {
        cell: 2,
        a: 20,
        t: 20,
        x: 30,
        y: 30,
        u: "artillery",
        n: 1,
        s: 1,
        type: "machinery",
        unitName: "cruiser_squadrons"
      },
      { cell: 3, a: 30, t: 30, x: 40, y: 40, u: "fleet", n: 1, s: 1, type: "naval", unitName: "void_fleets" }
    ];
    const regiments = (
      Military as unknown as {
        createRegimentsForProvince: (
          nodes: typeof platoons,
          s: typeof state,
          provId: number,
          first: number,
          expected: number
        ) => Array<{ a: number; n: number; u: Record<string, number> }>;
      }
    ).createRegimentsForProvince(platoons, state, 0, 0, 6000);

    const fleets = regiments.filter(regiment => regiment.n);
    const land = regiments.filter(regiment => !regiment.n);
    expect(fleets).toHaveLength(1);
    expect(fleets[0]!.a).toBe(60);
    expect(Object.keys(fleets[0]!.u).sort()).toEqual(["artillery", "cavalry", "fleet"]);
    expect(land).toHaveLength(1);
    expect(land[0]!.a).toBe(300);
  });

  it("generates simple top-level fleets and armies with a capital reserve, without sub-formations", () => {
    setupAstralPack(85);
    Military.generate();
    const state = pack.states[1]!;
    const theaters = state.theaters ?? [];
    const formations = state.formations ?? [];

    expect(theaters).toHaveLength(1);
    expect(theaters[0].fleetIds.length + theaters[0].armyIds.length).toBeGreaterThan(0);
    expect(formations.length).toBeGreaterThan(0);
    expect(formations.every(formation => formation.posture)).toBe(true);
    expect(formations.every(formation => formation.readiness === 1)).toBe(true);
    expect(formations.every(formation => formation.childIds.length === 0)).toBe(true);
    expect(formations.every(formation => formation.echelon === "fleet" || formation.echelon === "army")).toBe(true);

    for (const formation of formations) {
      expect(formation.state).toBe(1);
      expect(formation.theater).toBeGreaterThanOrEqual(0);
      expect(formation.theater).toBeLessThan(theaters.length);
      expect(formation.regimentIds).toHaveLength(1);
      expect(formation.regimentIds.every(id => state.military!.some(regiment => regiment.i === id))).toBe(true);
    }

    for (const regiment of state.military ?? []) {
      expect(regiment.formationId).toBeDefined();
      expect(regiment.formationReadiness).toBe(1);
      expect(formations.some(formation => formation.i === regiment.formationId)).toBe(true);
    }

    const fleets = formations.filter(formation => formation.echelon === "fleet");
    const armies = formations.filter(formation => formation.echelon === "army");
    expect(fleets.length).toBeGreaterThan(0);
    expect(armies.length).toBeGreaterThan(0);
    for (const fleet of fleets) expect(Military.getFormationForces(1, fleet.i)).not.toEqual({});
    for (const army of armies) expect(Military.getFormationForces(1, army.i)).not.toEqual({});

    const reserve = formations.filter(formation => formation.role === "reserve");
    expect(reserve.length).toBeGreaterThan(0);
    for (const formation of reserve) {
      expect(formation.stationSystem).toBe(1);
      expect(formation.homeSystem).toBe(1);
    }

    const leaves = formations.flatMap(formation => formation.regimentIds);
    expect(new Set(leaves).size).toBe(leaves.length);
    expect(new Set(leaves)).toEqual(new Set(state.military!.map(regiment => regiment.i)));
  });

  it("moves fleets by the footing and armies by the alert when the alert is set", () => {
    setupAstralPack(85);
    Military.generate();
    const state = pack.states[1]!;
    const fleet = state.military!.find(regiment => regiment.n === 1)!;
    const army = state.military!.find(regiment => !regiment.n)!;
    const fleetBefore = fleet.a;
    const armyBefore = army.a;

    Military.setAlert(1, 16); // footing 0.5 → 2: fleets ×4; alert 1 → 16: armies ×16
    expect(fleet.a).toBeCloseTo(fleetBefore * 4, 1);
    expect(army.a).toBeCloseTo(armyBefore * 16, 1);
    expect((fleet.units ?? []).length).toBeGreaterThan(0); // the rebuilt blocks keep the scaled strength
  });

  it("keeps pre-space Astral worlds ground-only", () => {
    setupAstralPack(30);
    Military.generate();
    const formations = pack.states[1]!.formations ?? [];
    expect(formations.some(formation => formation.echelon === "fleet")).toBe(false);
    expect(formations.some(formation => formation.echelon === "army" || formation.echelon === "garrison")).toBe(true);
  });

  it("drafts a hundred-system polity its footing worth of hulls, funded and within the block cap", () => {
    // a hundred systems of rank-size population with shipyards, a command polity at the standard wartime footing
    const count = 100;
    const points = (i: number) => (i === 1 ? 25 : Math.max(1, Math.round(25 / i ** 0.6)));
    const development = (p: number) => Math.min(95, Math.round(40 + 45 * Math.sqrt(p / 25)));
    globalThis.options = {
      app: { mode: "" },
      generation: { setting: "astralTrek" },
      map: {
        astral: true,
        seed: "fleet-draft",
        military: { units: getAstralMilitaryUnits() },
        units: { population: { scale: 1000, urbanization: { rate: 1 } } },
        goods: structuredClone(ASTRAL_GOODS_DATA),
        graph: { width: 1000, height: 1000 },
        astralEconomy: { profiles: {} }
      }
    } as unknown as typeof options;
    globalThis.grid = { cells: { temp: new Int8Array(count + 1) } } as unknown as typeof grid;
    const burgs: unknown[] = [0];
    for (let i = 1; i <= count; i++) {
      burgs.push({
        i,
        cell: i,
        x: i % 10,
        y: Math.floor(i / 10),
        name: `S${i}`,
        culture: 1,
        state: 1,
        capital: i === 1 ? 1 : 0,
        port: i === 1 || i % 4 === 0 ? 1 : 0,
        population: points(i),
        habitable: true,
        production: []
      });
    }
    globalThis.pack = {
      cells: {
        i: Array.from({ length: count + 1 }, (_, k) => k),
        p: Array.from({ length: count + 1 }, (_, k) => [k % 10, Math.floor(k / 10)] as [number, number]),
        state: new Uint16Array(count + 1).map((_, k) => (k ? 1 : 0)),
        biome: new Uint8Array(count + 1).fill(1),
        culture: new Uint16Array(count + 1).map((_, k) => (k ? 1 : 0)),
        religion: new Uint16Array(count + 1),
        f: new Uint16Array(count + 1).fill(1),
        t: new Int8Array(count + 1).fill(1),
        province: new Uint16Array(count + 1),
        burg: new Uint16Array(count + 1).map((_, k) => (k ? k : 0)),
        pop: new Float32Array(count + 1).map((_, k) => (k ? points(k) : 0)),
        s: new Uint16Array(count + 1).fill(50),
        haven: new Uint16Array(count + 1),
        h: new Uint8Array(count + 1).fill(30),
        development: new Uint8Array(count + 1).map((_, k) => (k ? development(points(k)) : 0)),
        good: new Uint16Array(count + 1),
        c: Array.from({ length: count + 1 }, () => [])
      },
      cultures: [
        { i: 0, name: "Wild", base: "VRCEL" },
        { i: 1, name: "Core", base: "VRCEL", type: "Generic", expansionism: 1, development: 60 }
      ],
      burgs,
      states: [
        { i: 0, name: "Neutrals" },
        {
          i: 1,
          name: "Test Empire",
          form: "Monarchy",
          type: "Generic",
          capital: 1,
          center: 1,
          culture: 1,
          area: 100,
          burgs: count,
          provinces: [],
          diplomacy: ["x", "x"],
          neighbors: [],
          expansionism: 1,
          alert: 4,
          military: [],
          rosterId: "verseCelestialBase",
          economy: {
            mode: "command",
            budget: { court: 15, administration: 20, infrastructure: 15, military: 65, corruption: 0 }
          }
        }
      ],
      provinces: [],
      markets: [],
      biomes: [{ habitability: 100 }],
      deals: []
    } as unknown as typeof pack;
    vi.spyOn(Corruption, "ofCell").mockReturnValue({
      id: 1,
      remoteness: 0.3,
      diversity: 0,
      share: 1,
      people: 1,
      factor: 1
    } as never);
    vi.spyOn(Corruption, "getTendency").mockReturnValue(10);
    vi.spyOn(StateOrders, "getInfrastructure").mockReturnValue(new Map([[1, 0.5]]));
    vi.spyOn(Accounts, "getTrade").mockReturnValue({ imports: 0 } as never);
    vi.spyOn(Accounts, "getConsumption").mockReturnValue({} as never);
    vi.spyOn(Trade, "recordDeal").mockImplementation((burgId, marketId, goodId, kind, trade) => {
      pack.deals.push([burgId, marketId, goodId, kind, trade.units, trade.price, trade.tax, 0, 0]);
    });
    Goods.sync();
    SystemEconomy.refresh();
    SystemUpkeep.allocateAll();

    Military.regenerate([1]);
    const state = pack.states[1]!;
    const types = Military.getUnitTypes();
    const base = PolityEconomy.ofState(state)!.forces;
    const { ships, hulls } = fleetHulls(state.military ?? [], types);
    const armyNeed = Military.getUpkeepNeed(1) - fleetUpkeep(hulls, base.establishment); // the ground forces' share
    const forces = PolityEconomy.ofState(state, { armyNeed })!.forces;

    expect(forces.establishment).toBeGreaterThanOrEqual(4000);
    expect(forces.establishment).toBeLessThanOrEqual(6000);
    expect(forces.fielded).toBeLessThanOrEqual(forces.establishment);
    expect(hulls).toBeCloseTo(forces.fielded, 3); // the draft carries the whole fielded hulls
    expect(ships).toBeGreaterThan(3000);
    expect((state.formations ?? []).every(formation => formation.childIds.length === 0)).toBe(true);
    for (const regiment of state.military ?? []) {
      if (!regiment.n) continue;
      expect((regiment.units ?? []).length).toBeGreaterThan(0);
    }
    expect(Military.getUpkeep(1)).toBe(1); // fully funded
  });

  it("edits formation totals by type and creates, edits and removes groups", () => {
    setupAstralPack(85);
    Military.generate();
    const state = pack.states[1]!;
    const fleet = state.formations!.find(formation => formation.echelon === "fleet")!;
    const army = state.formations!.find(formation => formation.echelon === "army")!;

    Military.setFormationForces(1, fleet.i, { destroyer_squadrons: 12, cruiser_squadrons: 4 });
    expect(Military.getFormationForces(1, fleet.i)).toEqual({
      destroyer_squadrons: 12,
      cruiser_squadrons: 4
    });
    expect(Military.getFleetShips(1, formationComponentIds(fleet, state.formations!))).toBeCloseTo(16, 5);
    expect(() => Military.setFormationForces(1, fleet.i, { marines: 5 })).toThrow(/fleet branch/);

    const groupId = Military.addFormationGroup(1, fleet.i, "strikeGroup", "1st Strike Group", {
      destroyer_squadrons: 5,
      cruiser_squadrons: 1
    });
    const group = state.formations!.find(formation => formation.i === groupId)!;
    expect(group.parent).toBe(fleet.i);
    expect(group.echelon).toBe("strikeGroup");
    expect(fleet.childIds).toContain(groupId);
    expect(Military.getFormationForces(1, groupId)).toEqual({
      destroyer_squadrons: 5,
      cruiser_squadrons: 1
    });
    expect(Military.getFormationForces(1, fleet.i)).toEqual({
      destroyer_squadrons: 12,
      cruiser_squadrons: 4
    });
    const groupReg = state.military!.find(regiment => group.regimentIds.includes(regiment.i))!;
    expect(groupReg.name).toBe("1st Strike Group");
    expect(groupReg.u.destroyer_squadrons).toBe(50);
    expect(() => Military.addFormationGroup(1, fleet.i, "strikeGroup", "Too Big", { destroyer_squadrons: 99 })).toThrow(
      /Not enough/
    );
    expect(() => Military.addFormationGroup(1, fleet.i, "strikeGroup", "Wrong", { marines: 1 })).toThrow(
      /fleet branch/
    );

    Military.setFormationGroup(
      1,
      fleet.i,
      groupId,
      { destroyer_squadrons: 4, cruiser_squadrons: 2 },
      "Strike Group Alpha"
    );
    expect(group.name).toBe("Strike Group Alpha");
    expect(groupReg.name).toBe("Strike Group Alpha");
    expect(Military.getFormationForces(1, fleet.i)).toEqual({
      destroyer_squadrons: 12,
      cruiser_squadrons: 4
    });
    const baseReg = state.military!.find(regiment => fleet.regimentIds.includes(regiment.i))!;
    expect(baseReg.u).toMatchObject({ destroyer_squadrons: 80, cruiser_squadrons: 20 });
    expect(formationComponentIds(fleet, state.formations!).sort()).toEqual([baseReg.i, groupReg.i].sort());
    expect(() => Military.setFormationForces(1, fleet.i, { destroyer_squadrons: 3, cruiser_squadrons: 4 })).toThrow(
      /groups exceed/
    );

    Military.removeFormationGroup(1, fleet.i, groupId);
    expect(state.formations!.some(formation => formation.i === groupId)).toBe(false);
    expect(state.military!.some(regiment => regiment.i === groupReg.i)).toBe(false);
    expect(fleet.childIds).not.toContain(groupId);
    expect(Military.getFormationForces(1, fleet.i)).toEqual({
      destroyer_squadrons: 12,
      cruiser_squadrons: 4
    });

    Military.setFormationForces(1, army.i, { marines: 300, armor: 100 });
    const cagId = Military.addFormationGroup(1, army.i, "combinedArmsGroup", "1st CAG", {
      marines: 200,
      armor: 50
    });
    expect(Military.getFormationForces(1, cagId)).toEqual({ marines: 200, armor: 50 });
    expect(Military.getFormationForces(1, army.i)).toEqual({ marines: 300, armor: 100 });
    const cagReg = state.military!.find(regiment => regiment.formationId === cagId)!;
    expect(cagReg.n).toBe(0);
    expect(cagReg.u).toMatchObject({ marines: 200, armor: 50 });
  });

  it("leaves fantasy military without Astral commands", () => {
    setupAstralPack(85);
    options.map.military.units = getDefaultMilitaryUnits();
    Military.generate();
    expect(pack.states[1]!.theaters).toBeUndefined();
    expect(pack.states[1]!.formations).toBeUndefined();
  });
});

describe("Military.getTotal", () => {
  const total = (a: number, n = 0) => Military.getTotal({ a, n } as Regiment);

  it("labels the map with whole men, never the fractional headcount", () => {
    for (const value of [0.501, 2.1, 2.772, 8.33, 63.785, 788.1]) {
      expect(Number.isInteger(total(value))).toBe(true);
    }
    expect(total(0.501)).toBe(1);
    expect(total(63.785)).toBe(64);
    expect(total(1000.2)).toBe(1001);
    expect(total(100000.2)).toBe("100K");
  });

  it("counts ships for an Astral fleet and men for its armies", () => {
    setupAstralPack(85);
    expect(Military.getTotal({ a: 300, n: 1 } as Regiment)).toBe(30); // ten troop points a ship
    expect(Military.getTotal({ a: 300, n: 0 } as Regiment)).toBe(300);
    options.map.military.units = getDefaultMilitaryUnits();
    expect(Military.getTotal({ a: 300, n: 1 } as Regiment)).toBe(300); // fantasy fleets keep men
  });
});
