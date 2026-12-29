import { beforeEach, describe, expect, it } from "vitest";
import { NEAR_FUTURE_ERAS, SWORD_AND_PLANET_ERAS } from "@/data/development";
import { DEAL_KINDS } from "@/model/economy/deals";
import { Options } from "@/model/options/options-model";
import type { Planet } from "@/model/physical/astral-system/planet";
import type { Province } from "@/model/political/provinces-generator";
import type { State } from "@/model/political/states-generator";
import { noFinance } from "@/model/political/states-generator";
import type { Culture } from "@/model/society/cultures-generator";
import type { Religion } from "@/model/society/religions-generator";
import { SolarSystem } from "@/model/system/solar-system";
import { generateSystemSociety } from "@/model/system/system-society";
import type { PackedGraph } from "@/types/packed-graph";
import type { SystemOriginContext } from "@/types/planetary";
import {
  applySystemPolityContext,
  extractSystemOriginContext,
  preparePlanetaryGenerationConfig,
  seedPlanetaryCultures
} from "../planetary-polity";

describe("planetary-polity module", () => {
  beforeEach(() => {
    globalThis.options = Options.getDefaultOptions();
  });

  const mockContext: SystemOriginContext = {
    burgId: 5,
    burgName: "Epsilon Eridani Prime",
    population: 60,
    isCapital: true,
    port: 1,
    culture: {
      i: 2,
      name: "Solaris",
      base: "ENGLI",
      color: "#2a75d3",
      shield: "heater",
      type: "Generic",
      ancestry: "Human",
      code: "SOL",
      origins: [0]
    } as unknown as Culture,
    state: {
      i: 3,
      name: "United Colonies",
      form: "Republic",
      formName: "Federation",
      color: "#3065b5",
      type: "Generic",
      coa: { shield: "heater" }
    } as unknown as State,
    province: {
      i: 1,
      name: "Sol Sector",
      state: 3
    } as unknown as Province,
    religion: {
      i: 4,
      name: "Starlight Faith",
      type: "Organized",
      form: "Monotheism",
      deity: "The Cosmos",
      color: "#ffd700",
      code: "SF"
    } as unknown as Religion
  };

  it("extracts system origin context from packed graph", () => {
    const pack = {
      burgs: [
        null,
        null,
        null,
        null,
        null,
        { i: 5, name: "New Earth", cell: 10, culture: 1, state: 1, capital: 1, population: 35, port: 1 }
      ],
      cultures: [null, { i: 1, name: "Terran", base: "ENGLI", color: "#112233", origins: [0] }],
      states: [null, { i: 1, name: "Sol Alliance", form: "Republic", color: "#334455" }],
      provinces: [null, { i: 1, name: "Core Province", state: 1 }],
      religions: [null, { i: 1, name: "Solar Creed", type: "Organized", color: "#eedd22" }],
      cells: {
        province: new Uint16Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]),
        religion: new Uint16Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1])
      }
    } as unknown as PackedGraph;

    const ctx = extractSystemOriginContext(pack, 5);
    expect(ctx).toBeDefined();
    expect(ctx!.burgName).toBe("New Earth");
    expect(ctx!.culture?.name).toBe("Terran");
    expect(ctx!.state?.name).toBe("Sol Alliance");
    expect(ctx!.province?.name).toBe("Core Province");
    expect(ctx!.religion?.name).toBe("Solar Creed");
    expect(ctx!.isCapital).toBe(true);
  });

  it("snapshots the burg economy, its deposits and its market quotes", () => {
    globalThis.options.map.goods = [
      {
        i: 1,
        name: "Grain",
        unit: "ton",
        tags: ["food"],
        value: 2,
        carriage: 0.5,
        icon: "goods-grain",
        color: "#aa8844",
        distribution: "biome(4)",
        demandCoverage: { food: 1 }
      },
      {
        i: 2,
        name: "Tools, Basic",
        unit: "crate",
        tags: ["tool"],
        value: 5,
        carriage: 1,
        icon: "goods-tools",
        color: "#445566",
        recipes: [{ 1: 1 }]
      },
      {
        i: 3,
        name: "Salt",
        unit: "bag",
        tags: ["mineral"],
        value: 1,
        carriage: 0.2,
        icon: "goods-salt",
        color: "#ccddee"
      }
    ];
    const cells = {
      i: Array.from({ length: 11 }, (_, index) => index),
      province: new Uint16Array(11),
      religion: new Uint16Array(11),
      good: Uint16Array.from([0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0]),
      biome: Uint16Array.from([0, 4, 0, 4, 0, 0, 0, 0, 0, 0, 0]),
      market: new Uint16Array(11)
    };
    const pack = {
      burgs: [
        null,
        null,
        null,
        null,
        null,
        {
          i: 5,
          name: "New Earth",
          cell: 1,
          culture: 1,
          state: 1,
          capital: 1,
          population: 35,
          port: 1,
          production: [
            [1, 10],
            [2, 4]
          ]
        }
      ],
      cultures: [null, { i: 1, name: "Terran", base: "ENGLI", color: "#112233", origins: [0] }],
      states: [null, { i: 1, name: "Sol Alliance", form: "Republic", color: "#334455" }],
      provinces: [null, { i: 1, name: "Core Province", state: 1 }],
      religions: [null, { i: 1, name: "Solar Creed", type: "Organized", color: "#eedd22" }],
      markets: [
        { i: 0, centerBurgId: 5, color: "#fff", goods: { 1: { stock: 3, price: 2 }, 2: { stock: 1, price: 6 } } }
      ],
      deals: [
        [5, 0, 3, DEAL_KINDS.input, 7, 1, 0, 0, 0],
        [5, 0, 2, DEAL_KINDS.sale, 2, 6, 0, 0, 0],
        [5, 0, 1, DEAL_KINDS.kept, 3, 2, 0, 0, 0],
        [5, 0, 3, DEAL_KINDS.demand, 4, 1, 0, 0, 0]
      ],
      cells
    } as unknown as PackedGraph;

    const ctx = extractSystemOriginContext(pack, 5)!;
    const economy = ctx.economy!;
    expect(economy.burgId).toBe(5);
    expect(economy.goods.map(good => good.key)).toEqual(["tools-basic", "grain", "salt"]);

    const grain = economy.goods.find(good => good.key === "grain")!;
    expect(grain.flow).toBe("LOCAL");
    expect(grain.produced).toBe(10);
    expect(grain.sold).toBe(0);
    expect(grain.deposits).toBe(2);
    expect(grain.depositBiomes).toEqual({ 4: 2 });
    expect(grain.stock).toBe(3);
    expect(grain.price).toBe(2);

    const tools = economy.goods.find(good => good.key === "tools-basic")!;
    expect(tools.flow).toBe("MFG");
    expect(tools.produced).toBe(4);
    expect(tools.sold).toBe(2);

    const salt = economy.goods.find(good => good.key === "salt")!;
    expect(salt.flow).toBe("BUY");
    expect(salt.bought).toBe(11);
    expect(salt.sold).toBe(0);
    expect(salt.deposits).toBeUndefined();
  });

  it("snapshots the active sector state's profile and policy into the origin context", () => {
    const previous = globalThis.pack;
    const state = {
      i: 1,
      name: "Sol Alliance",
      form: "Republic",
      rural: 10,
      urban: 5,
      economy: {
        ...noFinance(),
        salesTax: 0.1,
        pollTax: 2,
        marketFee: 5,
        budget: { court: 10, administration: 20, infrastructure: 30, military: 40, corruption: 7 },
        stabilityAdjustments: [{ name: "Festival", value: 5 }],
        treasury: 500
      }
    } as unknown as State;
    const activePack = {
      burgs: [
        null,
        null,
        null,
        null,
        null,
        { i: 5, name: "New Earth", cell: 10, culture: 1, state: 1, capital: 1, population: 35, port: 1 }
      ],
      cultures: [null, { i: 1, name: "Terran", base: "ENGLI", color: "#112233", origins: [0] }],
      states: [null, state],
      provinces: [null, { i: 1, name: "Core Province", state: 1 }],
      religions: [null, { i: 1, name: "Solar Creed", type: "Organized", color: "#eedd22" }],
      cells: {
        province: new Uint16Array(11),
        religion: new Uint16Array(11)
      }
    } as unknown as PackedGraph;
    globalThis.pack = activePack;
    try {
      const ctx = extractSystemOriginContext(activePack, 5)!;
      expect(ctx.profile).toMatchObject({
        people: 15,
        development: 0,
        stability: null,
        prosperity: null,
        corruption: 7,
        authority: "sector",
        measured: false
      });
      expect(ctx.policy).toMatchObject({
        form: "Republic",
        salesTax: 0.1,
        pollTax: 2,
        marketFee: 5,
        corruption: 7,
        treasury: 500
      });
      expect(ctx.policy?.budget.infrastructure).toBe(30);
      expect(ctx.policy?.stabilityAdjustments).toEqual([{ name: "Festival", value: 5 }]);
    } finally {
      globalThis.pack = previous;
    }
  });

  it("prepares generation config based on habitability and polity context", () => {
    const config = structuredClone(options);

    // Habitable capital world
    preparePlanetaryGenerationConfig(config, { HI: 1, kind: "planet" } as Planet, mockContext);
    expect(config.generation.states.limit).toBe(2); // multiple sub-states for populated capital
    expect(config.generation.states.growthRate).toBe(3.0);
    expect(config.generation.states.freeBurgs).toBe(0);
    expect(config.generation.provinces.ratio).toBe(100);
    expect(config.generation.cultures.limit).toBe(1);
    expect(config.generation.religions.limit).toBe(0);

    // Hostile outpost world
    preparePlanetaryGenerationConfig(config, { HI: 3, kind: "planet" } as Planet, mockContext);
    expect(config.generation.states.limit).toBe(1);
    expect(config.generation.states.growthRate).toBe(1.5);
    expect(config.generation.burgs.limit).toBeLessThanOrEqual(12);

    // Inhabitable world
    preparePlanetaryGenerationConfig(config, { HI: 5, kind: "planet" } as Planet, mockContext);
    expect(config.generation.states.limit).toBe(0);
    expect(config.generation.burgs.limit).toBe(0);
  });

  it("resets a sector map's political model to standard for a planetary world", () => {
    const config = structuredClone(options);
    config.map.politicalModel = "sector";
    config.map.sectorCurrents = false;
    preparePlanetaryGenerationConfig(config, { HI: 1, kind: "planet" } as Planet, mockContext);
    expect(config.map.politicalModel).toBe("standard");
  });

  it("seeds locked cultures preserving sector culture attributes", () => {
    const testPack = {} as PackedGraph;
    seedPlanetaryCultures(testPack, mockContext);

    expect(testPack.cultures).toHaveLength(2);
    expect(testPack.cultures[0].name).toBe("Wildlands");
    expect(testPack.cultures[1].name).toBe("Solaris");
    expect(testPack.cultures[1].base).toBe("ENGLI");
    expect(testPack.cultures[1].color).toBe("#2a75d3");
    expect(testPack.cultures[1].lock).toBe(true);
    expect(testPack.cultures[1].origins).toEqual([0]);
  });

  it("applies sector polity context to generated world", () => {
    const testPack = {
      cultures: [
        { i: 0, name: "Wildlands" },
        { i: 1, name: "RandomCulture", base: "FANTASY", color: "#999999" }
      ],
      states: [
        { i: 0, name: "Neutrals" },
        { i: 1, name: "OldState", type: "Generic", capital: 1, color: "#111111" },
        { i: 2, name: "SubState", type: "Generic", capital: 2, color: "#222222", diplomacy: [] }
      ],
      burgs: [null, { i: 1, name: "Prime City", cell: 10 }, { i: 2, name: "Colony Bay", cell: 20 }],
      provinces: [{ i: 0 }, { i: 1, name: "Northern District" }],
      religions: [
        { i: 0, name: "No religion" },
        { i: 1, name: "Random Cult", type: "Cult", color: "#333333" }
      ],
      cells: {
        i: [0, 1, 2],
        h: new Uint8Array([10, 30, 40]),
        culture: new Uint16Array([0, 1, 1]),
        religion: new Uint16Array([0, 0, 0])
      }
    } as unknown as PackedGraph;

    applySystemPolityContext(testPack, { name: "Astra IV" } as unknown as Planet, mockContext);

    // 1. Culture updated to sector culture
    expect(testPack.cultures[1].name).toBe("Solaris");
    expect(testPack.cultures[1].base).toBe("ENGLI");
    expect(testPack.cultures[1].color).toBe("#2a75d3");

    // 2. States bound to sector polity
    expect(testPack.states[1].name).toBe("United Colonies Authority");
    expect(testPack.states[1].formName).toBe("Administration");
    expect(testPack.states[1].fullName).toBe("United Colonies - Astra IV Administration");
    expect(testPack.states[1].color).toBe("#3065b5");

    // Sub-state bound as charter with allied diplomacy
    expect(testPack.states[2].name).toBe("Colony Bay Charter");
    expect(testPack.states[2].formName).toBe("Charter");
    expect(testPack.states[2].diplomacy?.[1]).toBe("Ally");

    // 3. Religion bound to sector religion
    expect(testPack.religions[1].name).toBe("Starlight Faith");
    expect(testPack.religions[1].type).toBe("Organized");
    expect(testPack.religions[1].form).toBe("Monotheism");
    expect(testPack.religions[1].deity).toBe("The Cosmos");
    expect(testPack.religions[1].color).toBe("#ffd700");
    expect(testPack.religions[1].code).toBe("SF");
    expect(testPack.cells.religion[1]).toBe(1);
    expect(testPack.cells.religion[2]).toBe(1);
  });

  it("configures, seeds, and binds BodySociety for Sword & Planet and Near-Future regimes", () => {
    SolarSystem.initFromPreset();
    const nearFuture = generateSystemSociety({
      systemSeed: "Sol-NF",
      bodies: SolarSystem.bodies,
      homeworldId: SolarSystem.homeworldId ?? "earth",
      regime: "nearFuture",
      isSolPreset: true
    });
    const marsId = SolarSystem.bodies.find(b => b.archetype === "martian")!.id;
    const nfMars = nearFuture.bodies[marsId]!;
    const nfConfig = structuredClone(options);
    preparePlanetaryGenerationConfig(nfConfig, { HI: nfMars.effectiveHI, kind: "planet" } as Planet, undefined, {
      bodySociety: nfMars,
      systemSociety: nearFuture
    });
    expect(nfConfig.generation.setting).toBe("nearFuture");
    expect(nfConfig.generation.cultures.set).toBe("world");
    expect(nfConfig.map.eras).toEqual(NEAR_FUTURE_ERAS);
    expect(nfConfig.generation.states.limit).toBe(nfMars.targetStates);

    const barsoom = generateSystemSociety({
      systemSeed: "Sol-Barsoom",
      bodies: SolarSystem.bodies,
      homeworldId: SolarSystem.homeworldId ?? "earth",
      regime: "swordAndPlanet"
    });
    const marsBody = barsoom.bodies[marsId]!;
    const spConfig = structuredClone(options);
    preparePlanetaryGenerationConfig(spConfig, { HI: marsBody.effectiveHI, kind: "planet" } as Planet, undefined, {
      bodySociety: marsBody,
      systemSociety: barsoom
    });
    expect(spConfig.generation.setting).toBe("swordAndPlanet");
    expect(spConfig.generation.cultures.set).toBe("antique");
    expect(spConfig.map.eras).toEqual(SWORD_AND_PLANET_ERAS);
    expect(spConfig.generation.states.freeBurgs).toBe(1);
    expect(spConfig.generation.states.limit).toBe(marsBody.targetStates);

    const testPack = {} as PackedGraph;
    seedPlanetaryCultures(testPack, undefined, { bodySociety: marsBody, systemSociety: barsoom });
    expect(testPack.cultures.length).toBe(1 + marsBody.cultures.length);
    expect(testPack.cultures[1].lock).toBe(true);
    expect(testPack.cultures[1].development).toBeLessThanOrEqual(38);

    const boundPack = {
      cultures: structuredClone(testPack.cultures),
      states: [
        { i: 0, name: "Neutrals" },
        { i: 1, name: "Random 1", type: "Generic", capital: 1, color: "#111111" },
        { i: 2, name: "Random 2", type: "Generic", capital: 2, color: "#222222" }
      ],
      burgs: [null, { i: 1, name: "Helium", cell: 10 }, { i: 2, name: "Zodanga", cell: 20 }],
      provinces: [{ i: 0 }, { i: 1, name: "Red Wastes" }]
    } as unknown as PackedGraph;
    applySystemPolityContext(boundPack, { name: "Mars" } as unknown as Planet, undefined, {
      bodySociety: marsBody,
      systemSociety: barsoom
    });
    expect(boundPack.states[1].name).toBe(marsBody.polities[0]!.name);
    expect(boundPack.states[1].formName).toBe("Principality");
    expect(boundPack.states[2].name).toBe(marsBody.polities[1]!.name);
  });
});
