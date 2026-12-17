import { beforeEach, describe, expect, it } from "vitest";
import { factionPersonnelSeed } from "@/model/physical/living-faction-economy";
import type { Burg } from "@/model/political/burgs-generator";
import { createTeamInstance } from "@/model/political/downtime-engine";
import { FactionArmies } from "@/model/political/faction-armies";
import {
  ensureFactionNodeSim,
  Factions,
  factionDowntimeMetrics,
  generateFactionName,
  nodeBuildings,
  seedFactionCapacityReserve,
  syncFactionState
} from "@/model/political/factions-generator";
import type { State } from "@/model/political/states-generator";
import { Characters } from "@/model/society/characters";
import type { Marker } from "@/model/story/markers-generator";
import type { FactionOutpost } from "@/types/factions";
import type { PackedGraph } from "@/types/packed-graph";
import type { BurgTeamInstance } from "@/types/pathfinder-downtime";
import { createRng } from "@/utils/rng";

describe("FactionsGenerator", () => {
  beforeEach(() => {
    // Setup minimal pack graph mock
    const burgs: Burg[] = [
      { i: 0 } as Burg,
      { i: 1, name: "Oakhaven", cell: 10, state: 1, culture: 1, population: 50, x: 100, y: 100 } as Burg,
      { i: 2, name: "Riverbend", cell: 20, state: 1, culture: 1, population: 30, x: 150, y: 120 } as Burg,
      { i: 3, name: "Ironport", cell: 30, state: 2, culture: 2, population: 45, port: 1, x: 300, y: 250 } as Burg,
      { i: 4, name: "Sunspire", cell: 40, state: 2, culture: 2, population: 20, x: 350, y: 280 } as Burg
    ];

    const states: State[] = [
      { i: 0 } as State,
      { i: 1, name: "Verdantia", capital: 1 } as State,
      { i: 2, name: "Ironmarch", capital: 3 } as State
    ];

    const markers: Marker[] = [
      { i: 0 } as Marker,
      { i: 1, type: "brigands", name: "Blackfang Hideout", cell: 15, x: 120, y: 110, icon: "⚔️" } as Marker,
      { i: 2, type: "dungeons", name: "Crypt of Shadows", cell: 25, x: 220, y: 180, icon: "☠️" } as Marker,
      { i: 3, type: "inns", name: "The Prancing Pony", cell: 12, x: 105, y: 102, icon: "🍺" } as Marker
    ];

    const cells = {
      i: Array.from({ length: 50 }, (_, i) => i),
      p: Array.from({ length: 50 }, (_, i) => [i * 10, i * 10]),
      culture: new Uint16Array(50).fill(1),
      religion: new Uint16Array(50).fill(1),
      state: new Uint16Array(50).fill(1),
      province: new Uint16Array(50).fill(1)
    };

    const religions = [
      { i: 0, name: "No religion" },
      { i: 1, name: "Order of the Sun", type: "Organized" }
    ];

    globalThis.options = {
      map: {
        seed: "factions-test-seed",
        lore: { calendar: { year: 1000 } }
      }
    } as unknown as typeof globalThis.options;

    globalThis.pack = {
      burgs,
      states,
      markers,
      cells,
      religions,
      factions: [{ i: 0 }]
    } as unknown as PackedGraph;
  });

  it("reserves index 0, spawns at most 10 unique epic factions, and caps each archetype at 1", () => {
    Factions.generate();
    expect(pack.factions).toBeDefined();
    expect(pack.factions[0].i).toBe(0);
    const active = Factions.active();
    expect(active.length).toBeGreaterThan(1);
    expect(active.length).toBeLessThanOrEqual(10);
    const types = active.map(f => f.type);
    expect(new Set(types).size).toBe(types.length);
  });

  it("is deterministic when generated with the same seed", () => {
    Factions.generate();
    const firstRun = JSON.stringify(pack.factions);

    Factions.generate();
    const secondRun = JSON.stringify(pack.factions);

    expect(firstRun).toBe(secondRun);
  });

  it("guarantees at least one adventurer guild", () => {
    Factions.generate();
    const adventurerGuilds = pack.factions.filter(f => f.type === "adventurer_guild");
    expect(adventurerGuilds).toHaveLength(1);
  });

  it("creates epic danger-marker factions (Dread Sovereign Host & Apocalyptic Cult) without exceeding the cap", () => {
    Factions.generate();
    const lairFactions = pack.factions.filter(f => f.hq?.markerId !== undefined);
    expect(lairFactions.length).toBeGreaterThanOrEqual(1);
    expect(lairFactions.length).toBeLessThanOrEqual(2);

    const brigandFaction = lairFactions.find(f => f.hq.markerId === 1);
    expect(brigandFaction).toBeDefined();
    expect(brigandFaction?.type).toBe("dread_host");
    expect(brigandFaction?.allegiance).toBe("hostile");
    expect(FactionArmies.get(brigandFaction!).length).toBeGreaterThanOrEqual(1);
    expect(FactionArmies.get(brigandFaction!)[0].cell).toBe(15);
  });

  it("generates factions with 10x Pathfinder teams/buildings and without legacy tier", () => {
    Factions.generate();
    for (const faction of pack.factions.slice(1)) {
      expect(faction).toBeDefined();
      expect(faction.scale).toBe(10);
      expect(faction.hq.teams?.length).toBeGreaterThan(0);
      expect(nodeBuildings(faction.hq)[0]?.rooms.length).toBeGreaterThan(0);
      expect((faction as unknown as { tier?: unknown }).tier).toBeUndefined();
    }
  });

  it("provides helper lookup methods on Factions singleton", () => {
    Factions.generate();
    const active = Factions.active();
    expect(active.length).toBe(pack.factions.length - 1);

    const f1 = Factions.get(1);
    expect(f1).toBeDefined();
    expect(f1?.i).toBe(1);

    const commercial = Factions.byCategory("commercial");
    expect(commercial.length).toBeGreaterThan(0);

    const burg1Factions = Factions.atBurg(1);
    expect(burg1Factions.length).toBeGreaterThan(0);

    const state1Factions = Factions.byState(1);
    expect(state1Factions.length).toBeGreaterThan(0);
  });

  it("adds and removes factions", () => {
    Factions.generate();
    const initialCount = Factions.active().length;

    const added = Factions.add({
      name: "The New Consortium",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 10, burgId: 1, fortified: false, secrecy: 0 },
      outposts: [
        { burgId: 2, cell: 20, tier: 1, influence: 50, secrecy: 0, establishedYear: 990 },
        { burgId: 3, cell: 30, tier: 1, influence: 50, secrecy: 0, establishedYear: 995 }
      ]
    });

    expect(added.i).toBeGreaterThan(0);
    expect(Factions.active().length).toBe(initialCount + 1);

    // Removal
    const removed = Factions.remove(added.i);
    expect(removed).toBe(true);
    expect(Factions.get(added.i)).toBeUndefined();
    expect(Factions.active().length).toBe(initialCount);
  });

  it("converts personnel extras into real crews on every generated node", () => {
    Factions.generate();
    for (const faction of Factions.active()) {
      for (const [node, _isHq] of [[faction.hq, true], ...faction.outposts.map(op => [op, false] as const)] as const) {
        expect(node.personnel).toEqual({ extraStaff: 0, extraGuards: 0 });
        expect(node.teams?.length).toBeGreaterThan(0);
        expect(node.teams?.some(team => team.teamId === "guards")).toBe(true);
        expect(node.teams?.some(team => team.teamId === "legacy_staff" || team.teamId === "legacy_guards")).toBe(false);
        expect(node.hostAdjustments).toEqual({});
      }
    }
  });

  it("migrates legacy personnel extras into real crews", () => {
    const faction = Factions.add({
      name: "Legacy Crew Test",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 10, burgId: 1, fortified: false, secrecy: 0 }
    });
    faction.hq.teams = undefined;
    faction.hq.personnel = { extraStaff: 12, extraGuards: 4 };

    syncFactionState(faction);

    const teams = faction.hq.teams as unknown as BurgTeamInstance[];
    expect(teams).toHaveLength(2);
    expect(teams.some(team => team.teamId === "driver")).toBe(true);
    expect(teams.some(team => team.teamId === "guards")).toBe(true);
    expect(teams.some(team => team.teamId === "legacy_staff" || team.teamId === "legacy_guards")).toBe(false);
    expect(faction.hq.personnel).toEqual({ extraStaff: 0, extraGuards: 0 });
  });

  it("replaces legacy staff and guard crews already stored on a save", () => {
    const faction = Factions.add({
      name: "Stored Legacy Crews",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 10, burgId: 1, fortified: false, secrecy: 0 }
    });
    faction.hq.teams = [
      { id: "t1", teamId: "legacy_staff", targetCapital: "gp", count: 20 },
      { id: "t2", teamId: "legacy_guards", targetCapital: "gp", count: 10 }
    ];
    faction.hq.personnel = { extraStaff: 20, extraGuards: 10 };

    syncFactionState(faction);

    const teams = faction.hq.teams as unknown as BurgTeamInstance[];
    expect(teams.some(team => team.teamId === "legacy_staff" || team.teamId === "legacy_guards")).toBe(false);
    expect(teams.filter(team => team.teamId === "driver")).toHaveLength(1);
    expect(teams.find(team => team.teamId === "driver")?.count).toBe(20);
    expect(teams.filter(team => team.teamId === "guards")).toHaveLength(1);
    expect(teams.find(team => team.teamId === "guards")?.count).toBe(2);
    expect(faction.hq.personnel).toEqual({ extraStaff: 0, extraGuards: 0 });
  });

  it("derives faction armies from martial crews without persisting them", () => {
    const faction = Factions.add({
      name: "Derived Host",
      category: "martial",
      type: "mercenary_company",
      hq: { cell: 10, burgId: 1, fortified: false, secrecy: 0 }
    });
    const before = FactionArmies.get(faction).length;
    expect(before).toBeGreaterThan(0);
    expect(Object.keys(faction)).not.toContain("military");
    expect(JSON.stringify(faction)).not.toContain('"military"');

    faction.hq.teams ??= [];
    faction.hq.teams.push(createTeamInstance(faction.hq.teams, "soldiers"));
    expect(FactionArmies.get(faction).length).toBeGreaterThanOrEqual(before);
  });

  it("sizes personnel from influence, tier, category and node kind", () => {
    // urban HQ at 60 influence: 16 + 0.6 × 14 staff, 4 + 0.6 × 8 guards
    expect(factionPersonnelSeed({ influence: 60, burgId: 1 }, true, "commercial")).toEqual({
      extraStaff: 24,
      extraGuards: 9
    });
    // wilderness dread host HQ: staff ×0.75, guards ×2
    expect(factionPersonnelSeed({ influence: 60 }, true, "martial", "dread_host")).toEqual({
      extraStaff: 18,
      extraGuards: 18
    });
    // martial outpost tier 2 at 40 influence: staff 4 + 4 + 2, guards (2 + 1) × 1.5
    expect(factionPersonnelSeed({ influence: 40, burgId: 2, tier: 2 }, false, "martial")).toEqual({
      extraStaff: 10,
      extraGuards: 5
    });
  });

  it("creates a node sim without legacy civ building duplicates", () => {
    const outpost: FactionOutpost = {
      burgId: 2,
      cell: 20,
      tier: 1,
      influence: 50,
      secrecy: 0,
      establishedYear: 990
    };

    const sim = ensureFactionNodeSim(outpost, false);
    expect(sim.burgId).toBe(2);
    expect(sim.baseTier).toBe(1);
    expect(sim.civBuildings).toBeUndefined();
    expect(sim.buildings).toEqual([]);
    expect(sim.hp).toBe(100);
    expect(sim.maxHp).toBe(100);
    expect(sim.isMajor).toBe(true);

    const reconciled = ensureFactionNodeSim(outpost, false);
    expect(reconciled).toBe(sim);
    expect(reconciled.civBuildings).toBeUndefined();
    expect(reconciled.buildings).toEqual([]);
  });

  it("initializes BurgSimState on HQs/Outposts and ArmyBlock[] on military regiments", () => {
    Factions.generate();
    for (const faction of Factions.active()) {
      expect(faction.rosterId).toBeDefined();

      // HQ BurgSimState and canonical building/crews
      expect(faction.hq.sim).toBeDefined();
      expect(faction.hq.sim?.civBuildings).toBeUndefined();
      expect(faction.hq.sim?.buildings).toEqual([]);
      expect(faction.hq.sim?.hp).toBeGreaterThan(0);
      expect(faction.hq.sim?.maxHp).toBeGreaterThanOrEqual(faction.hq.sim?.hp ?? 0);
      expect(faction.hq.sim?.isMajor).toBe(true);
      expect(nodeBuildings(faction.hq).length).toBeGreaterThan(0);
      expect(faction.hq.teams?.length).toBeGreaterThan(0);

      // Outpost BurgSimState and canonical building/crews
      for (const outpost of faction.outposts) {
        expect(outpost.sim).toBeDefined();
        expect(outpost.sim?.civBuildings).toBeUndefined();
        expect(outpost.sim?.buildings).toEqual([]);
        expect(outpost.sim?.hp).toBeGreaterThan(0);
        expect(outpost.sim?.maxHp).toBeGreaterThanOrEqual(outpost.sim?.hp ?? 0);
        expect(nodeBuildings(outpost).length).toBeGreaterThan(0);
        expect(outpost.teams?.length).toBeGreaterThan(0);
      }

      // Derived armies have ArmyBlock[] populated
      for (const reg of FactionArmies.get(faction)) {
        expect(reg.units).toBeDefined();
        expect(reg.units?.length).toBeGreaterThan(0);
        expect(reg.units?.[0].hp).toBeGreaterThan(0);
      }
    }
  });

  it("creates a leader character with alignment and traits for every organization", () => {
    pack.cultures = [
      { i: 0, name: "Wildlands" },
      { i: 1, name: "Aeloran" }
    ] as never;
    const faction = Factions.add({
      name: "Led Guild",
      category: "commercial",
      type: "merchant_consortium",
      culture: 1,
      hq: { cell: 10, burgId: 1, fortified: false, secrecy: 0 }
    });

    expect(faction.leaderId).toBeDefined();
    const leader = Characters.get(faction.leaderId!);
    expect(leader).toBeDefined();
    expect(leader?.roles.some(role => role.target.kind === "faction" && role.target.id === faction.i)).toBe(true);
    expect(leader?.alignment).toBeDefined();
    expect((leader?.virtues?.length ?? 0) + (leader?.vices?.length ?? 0)).toBeGreaterThan(0);
  });

  it("seeds scope-respecting outposts and tiered influence so no initial faction is HQ-only", () => {
    Factions.generate();
    const active = Factions.active();
    expect(active.length).toBeGreaterThanOrEqual(7);

    const hqInfluences = new Set<number>();
    for (const faction of active) {
      expect(faction.outposts.length).toBeGreaterThanOrEqual(1);
      expect(faction.hq.influence).toBeGreaterThanOrEqual(60);
      expect(faction.hq.influence).toBeLessThanOrEqual(85);
      hqInfluences.add(faction.hq.influence!);

      const burgIds = faction.outposts.map(op => op.burgId);
      expect(new Set(burgIds).size).toBe(burgIds.length);
      if (faction.hq.burgId) expect(burgIds).not.toContain(faction.hq.burgId);

      for (const op of faction.outposts) {
        expect(op.influence).toBeGreaterThanOrEqual(20);
        expect(op.influence).toBeLessThanOrEqual(60);
        expect(nodeBuildings(op).length).toBeGreaterThan(0);
      }
    }
    expect(hqInfluences.size).toBeGreaterThan(1);

    const merc = active.find(f => f.type === "mercenary_company");
    if (merc?.patronStateId) {
      expect(merc.stateRelations[merc.patronStateId]).toBe("Friendly");
    }
  });

  it("migrates legacy treasury into capital.gp across economy modes", () => {
    (pack.states[1] as State).economy = { mode: "command" } as never;
    const cmdFaction = Factions.add({
      name: "Legacy Guild",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 10, burgId: 1, fortified: false, secrecy: 0 },
      treasury: 120
    });
    cmdFaction.capital = undefined;
    seedFactionCapacityReserve(cmdFaction);
    expect(Factions.get(cmdFaction.i)?.capital?.gp).toBe(120);

    (pack.states[1] as State).economy = { mode: "market" } as never;
    const mktFaction = Factions.add({
      name: "Market Guild",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 10, burgId: 1, fortified: false, secrecy: 0 },
      treasury: 150
    });
    mktFaction.capital = undefined;
    seedFactionCapacityReserve(mktFaction);
    expect(Factions.get(mktFaction.i)?.capital?.gp).toBe(150);
  });

  it("supports unlimited buildings per site and user-editable corruption and stability", () => {
    const faction = Factions.add({
      name: "Multi-Holding Guild",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 10, burgId: 1, fortified: false, secrecy: 0 }
    });
    const list = nodeBuildings(faction.hq);
    expect(list.length).toBe(1);
    list.push({
      id: "hq-bld-2",
      name: "Bonded Warehouse",
      rooms: [{ id: "r-extra", roomId: "storage", targetCapital: "goods" }]
    });
    faction.hq.buildings = list;
    syncFactionState(faction);

    expect(nodeBuildings(faction.hq).length).toBe(2);
    expect(factionDowntimeMetrics(faction).buildingCount).toBeGreaterThanOrEqual(2);

    Factions.setCorruption(faction.i, 22);
    Factions.setStability(faction.i, 88);
    expect(faction.corruption).toBe(22);
    expect(faction.stability).toBe(88);
  });
});

describe("generateFactionName", () => {
  it("reads the active setting pack's name patterns for the faction archetype", () => {
    const previous = globalThis.options;
    try {
      globalThis.options = {
        map: { seed: "pattern-seed", lore: { calendar: { year: 1000 } } },
        generation: { setting: "cosmicSupers" }
      } as unknown as typeof globalThis.options;

      const names = new Set(
        Array.from({ length: 24 }, (_, i) =>
          generateFactionName("adventuring", "adventurer_guild", 0, "Oakhaven", undefined, createRng(`p${i}`))
        )
      );
      expect(names.size).toBeGreaterThan(1);
      for (const name of names) expect(name).toMatch(/^(The Oakhaven|Oakhaven League|Guardians of Oakhaven)$/);

      const corps = generateFactionName("martial", "ranger_wardens", 0, "Ironport", undefined, createRng("corps"));
      expect(corps).toMatch(/^(Ironport Corps|Ironport Peacekeepers)$/);

      const cult = generateFactionName("religious", "heretical_cult", 0, "Sunspire", undefined, createRng("cult"));
      expect(cult).toMatch(/^(Church of Sunspire|Order of the Sunspire)$/);
    } finally {
      globalThis.options = previous;
    }
  });

  it("falls back to category naming when the pack defines no pattern for the archetype", () => {
    const previous = globalThis.options;
    try {
      globalThis.options = {
        map: { seed: "fallback-seed", lore: { calendar: { year: 1000 } } },
        generation: { setting: "fantasy" }
      } as unknown as typeof globalThis.options;

      const name = generateFactionName("adventuring", "adventurer_guild", 0, "Oakhaven", undefined, createRng("fb"));
      expect(name).toBeTruthy();
      expect(name).not.toMatch(/^(The Oakhaven|Oakhaven League|Guardians of Oakhaven)$/);
    } finally {
      globalThis.options = previous;
    }
  });
});
