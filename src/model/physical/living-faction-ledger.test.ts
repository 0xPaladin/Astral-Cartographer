import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Corruption } from "@/model/economy/corruption";
import { Deals } from "@/model/economy/deals";
import { Prosperity } from "@/model/economy/prosperity";
import { SystemEconomy, type SystemEconomyLedger } from "@/model/economy/system-economy";
import { Taxes } from "@/model/economy/taxes";
import { noFinance } from "@/model/political/states-generator";
import type { Faction } from "@/types/factions";
import type { BurgBuilding, BurgTeamInstance } from "@/types/pathfinder-downtime";
import {
  computeFactionLedger,
  FACTION_MAX_EMBEDDED_SHARE,
  FACTION_OUTPUT_PER_HEAD,
  factionHostEffects,
  nodeEconomyMode
} from "./living-faction-economy";
import { Living } from "./living-generator";

function team(teamId: string): BurgTeamInstance {
  return { id: teamId, teamId, targetCapital: "gp" };
}

function building(roomIds: string[]): BurgBuilding {
  return {
    id: "test-building",
    name: "Test Building",
    rooms: roomIds.map((roomId, index) => ({ id: `room-${index}`, roomId, targetCapital: "gp" }))
  };
}

function host(gross: number): SystemEconomyLedger {
  return {
    burgId: 1,
    stateId: 1,
    mode: "command",
    profileId: "test",
    people: 1_000_000,
    peopleMillions: 1,
    productivity: 2,
    gross,
    frictionRate: 0,
    friction: 0,
    distributable: gross,
    upkeep: { population: 0, infrastructure: 0, garrison: 0, station: 0, total: 0 },
    upkeepPaid: 0,
    shortage: 0,
    net: gross,
    stockpile: 0,
    access: 0.5,
    unrest: 0
  };
}

function faction(overrides: Partial<Faction> = {}): Faction {
  return {
    i: 1,
    name: "Test Faction",
    category: "commercial",
    type: "merchant_consortium",
    allegiance: "autonomous",
    culture: 1,
    alignment: "neutral",
    values: [],
    expansionism: 1,
    expansionScope: "state",
    sovereignAmbition: false,
    foundedYear: 0,
    memberIds: [],
    treasury: 0,
    capacityReserve: 0,
    influence: 50,
    hq: {
      cell: 5,
      burgId: 1,
      fortified: false,
      secrecy: 0,
      influence: 60,
      personnel: { extraStaff: 5000, extraGuards: 1000 },
      assets: []
    },
    outposts: [],
    stateRelations: {},
    factionRelations: {},
    military: [],
    agenda: null,
    seasonsActive: 0,
    ...overrides
  } as Faction;
}

describe("Faction capacity ledger", () => {
  beforeEach(() => {
    globalThis.options = {
      map: { goods: [{ i: 0, name: "None" }], units: { population: { scale: 1, urbanization: { rate: 1 } } } }
    } as unknown as typeof options;
    globalThis.pack = {
      cells: {
        i: [0, 1, 2, 3, 4, 5],
        state: [0, 1, 1, 2, 1, 1],
        province: [0, 1, 1, 2, 1, 1],
        market: [0, 0, 0, 2, 0, 1]
      },
      burgs: [undefined, { i: 1, cell: 5, state: 1, product: 8 }, { i: 2, cell: 3, state: 2, product: 6 }],
      states: [
        undefined,
        {
          i: 1,
          culture: 1,
          capital: 1,
          burgs: 2,
          economy: { ...noFinance(), mode: "command" }
        },
        {
          i: 2,
          culture: 1,
          capital: 2,
          burgs: 1,
          economy: { ...noFinance(), mode: "market" }
        }
      ],
      cultures: [undefined, { i: 1, values: [] }],
      deals: [[1, 1, 0, 2, 1, 1, 0, 0, 0]],
      markets: [{ i: 1 }],
      history: { figures: [], living: { states: {} } }
    } as unknown as typeof pack;

    vi.spyOn(SystemEconomy, "get").mockReturnValue(host(1));
    vi.spyOn(Corruption, "ofCell").mockReturnValue({ remoteness: 0.2, share: 0.5 } as never);
    vi.spyOn(Deals, "getGoodsValue").mockReturnValue(0);
    vi.spyOn(Prosperity, "getBurg").mockReturnValue({ prosperity: 0.5 } as never);
    vi.spyOn(Taxes, "getTaxesByState").mockReturnValue({ salesTax: [], tariffs: [0, 0] } as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("leaves market factions on the credit ledger", () => {
    pack.states[1].economy.mode = "market";
    expect(computeFactionLedger(faction())).toBeNull();
  });

  it("computes an embedded faction's gross, friction, upkeep and net", () => {
    const ledger = computeFactionLedger(faction());
    expect(ledger).not.toBeNull();
    const value = ledger!;
    const raw = value.effectiveCrew * FACTION_OUTPUT_PER_HEAD * 1.2;

    expect(value.posture).toBe("embedded");
    expect(value.people).toBe(6000);
    expect(value.effectiveCrew).toBeCloseTo(5800, 2);
    expect(value.gross).toBeCloseTo(raw, 4);
    expect(value.frictionRate).toBeCloseTo(0.1, 3);
    expect(value.friction).toBeCloseTo(raw * 0.1, 2);
    expect(value.corruptionRate).toBe(10);
    expect(value.corruption).toBeCloseTo(raw * 0.1, 2);
    expect(value.distributable).toBeCloseTo(raw - value.friction - value.corruption, 2);
    expect(value.upkeep.buildings).toBe(0);
    expect(value.upkeep.forces).toBeCloseTo(0.05, 2);
    expect(value.upkeep.total).toBeGreaterThan(0);
    expect(value.net).toBeGreaterThan(0);
    expect(value.shortage).toBe(0);
    expect(value.reserveAfterSeason).toBeCloseTo(value.net * 90, 1);
  });

  it("caps an embedded faction at half its host system's gross", () => {
    vi.mocked(SystemEconomy.get).mockReturnValue(host(0.1));
    const hq = { ...faction().hq, personnel: { extraStaff: 100_000, extraGuards: 0 } };
    const ledger = computeFactionLedger(faction({ hq }))!;

    expect(ledger.gross).toBeCloseTo(0.1 * FACTION_MAX_EMBEDDED_SHARE, 4);
  });

  it("lets martial and hostile factions keep their own gross", () => {
    vi.mocked(SystemEconomy.get).mockReturnValue(host(0.1));
    const ledger = computeFactionLedger(faction({ category: "martial", allegiance: "hostile", type: "dread_host" }))!;

    expect(ledger.posture).toBe("external");
    expect(ledger.gross).toBeGreaterThan(0.1 * FACTION_MAX_EMBEDDED_SHARE);
  });

  it("turns a local deficit into a shortage and unrest, not negative net", () => {
    vi.mocked(SystemEconomy.get).mockReturnValue(host(0.01));
    const ledger = computeFactionLedger(faction())!;

    expect(ledger.gross).toBeCloseTo(0.005, 4);
    expect(ledger.shortage).toBeGreaterThan(0);
    expect(ledger.net).toBe(0);
    expect(ledger.unrest).toBeGreaterThan(0.1);
  });

  it("adds building upkeep from rooms", () => {
    const hq = { ...faction().hq, building: building(["office", "office"]) };
    const ledger = computeFactionLedger(faction({ hq }))!;

    expect(ledger.upkeep.buildings).toBeCloseTo(0.04, 2);
  });

  it("keeps internal crews on the payroll but out of production", () => {
    const hq = {
      ...faction().hq,
      personnel: { extraStaff: 0, extraGuards: 0 },
      teams: [{ ...team("craftspeople"), private: true, count: 5 }]
    };
    const ledger = computeFactionLedger(faction({ scale: 1000, hq }))!;

    expect(ledger.people).toBeGreaterThan(0);
    expect(ledger.effectiveCrew).toBe(0);
    expect(ledger.gross).toBe(0);
    expect(ledger.shortage).toBeGreaterThan(0);
  });

  it("adds building room yield to gross", () => {
    const plain = computeFactionLedger(faction())!;
    const withRooms = computeFactionLedger(
      faction({ hq: { ...faction().hq, building: building(["workstation", "workstation"]) } })
    )!;

    expect(withRooms.gross - plain.gross).toBeCloseTo(0.08, 2);
  });

  it("weights crew output by category affinity", () => {
    const hq = { ...faction().hq, personnel: { extraStaff: 0, extraGuards: 0 }, teams: [team("craftspeople")] };
    const commercial = computeFactionLedger(faction({ category: "commercial", scale: 1000, hq }))!;
    const martial = computeFactionLedger(faction({ category: "martial", scale: 1000, hq }))!;

    expect(commercial.effectiveCrew).toBeGreaterThan(martial.effectiveCrew);
  });

  it("keeps guards below full economic output", () => {
    const staff = computeFactionLedger(
      faction({ hq: { ...faction().hq, personnel: { extraStaff: 1000, extraGuards: 0 } } })
    )!;
    const guards = computeFactionLedger(
      faction({ hq: { ...faction().hq, personnel: { extraStaff: 0, extraGuards: 1000 } } })
    )!;

    expect(staff.effectiveCrew).toBeCloseTo(1000, 2);
    expect(guards.effectiveCrew).toBeCloseTo(800, 2);
  });

  it("shifts the output mix by crew type and building rooms", () => {
    const hq = { ...faction().hq, personnel: { extraStaff: 0, extraGuards: 0 }, teams: [team("craftspeople")] };
    const traders = computeFactionLedger(faction({ category: "commercial", scale: 1000, hq }))!;
    expect(traders.output.goods).toBeGreaterThan(traders.output.trade);

    const temple = computeFactionLedger(
      faction({ category: "religious", scale: 1000, hq: { ...hq, teams: [team("priest")] } })
    )!;
    expect(temple.output.influence).toBeGreaterThan(0.7);

    const hall = computeFactionLedger(
      faction({
        category: "commercial",
        hq: { ...faction().hq, personnel: { extraStaff: 0, extraGuards: 0 }, building: building(["common_room"]) }
      })
    )!;
    expect(hall.output.influence).toBeGreaterThan(0);
  });

  it("carries the reserve forward by a season of net", () => {
    const ledger = computeFactionLedger(faction({ capacityReserve: 2 }))!;

    expect(ledger.reserve).toBe(2);
    expect(ledger.reserveAfterSeason).toBeCloseTo(2 + ledger.net * 90, 1);
  });

  it("derives host effects from the ledger output mix", () => {
    const hq = {
      ...faction().hq,
      personnel: { extraStaff: 0, extraGuards: 0 },
      teams: [team("craftspeople")],
      building: building(["workstation"])
    };
    const f = faction({ scale: 1000, hq });
    const ledger = computeFactionLedger(f)!;
    const effects = factionHostEffects(f, ledger);

    expect(effects).toHaveLength(1);
    expect(effects[0].burgId).toBe(1);
    expect(effects[0].lines.some(line => line.kind === "capacity")).toBe(true);
  });

  it("exposes the ledger on the faction yield breakdown", () => {
    const breakdown = Living.getFactionYieldBreakdown(faction());

    expect(breakdown.mode).toBe("command");
    expect(breakdown.ledger).not.toBeNull();
    expect(breakdown.ledger?.gross).toBeGreaterThan(0);
  });

  it("leaves the breakdown ledger null for market factions", () => {
    pack.states[1].economy.mode = "market";

    expect(Living.getFactionYieldBreakdown(faction()).ledger).toBeNull();
  });

  it("reads each node's host mode", () => {
    expect(nodeEconomyMode(faction().hq)).toBe("command");
    expect(nodeEconomyMode({ burgId: 2, cell: 3, tier: 1, secrecy: 0, influence: 50 } as never)).toBe("market");
  });

  it("keeps a capacity ledger for a command outpost under a market HQ", () => {
    pack.states[1].economy.mode = "market";
    pack.states[2].economy.mode = "command";
    const f = faction({
      hq: { ...faction().hq, burgId: 2, cell: 3 },
      outposts: [{ burgId: 1, cell: 5, tier: 1, secrecy: 0, influence: 50 } as never]
    });
    const ledger = computeFactionLedger(f)!;

    expect(ledger.mode).toBe("command");
    expect(ledger.mixed).toBe(true);
    expect(ledger.nodes.map(node => node.nodeKey)).toEqual(["hq"]);
    expect(ledger.nodes[0].mode).toBe("command");
  });

  it("excludes market nodes from the capacity ledger and their effects", () => {
    const f = faction({
      outposts: [{ burgId: 2, cell: 3, tier: 1, secrecy: 0, influence: 50 } as never]
    });
    const ledger = computeFactionLedger(f)!;
    const effects = factionHostEffects(f, ledger);

    expect(ledger.mixed).toBe(true);
    expect(ledger.nodes.map(node => node.nodeKey)).toEqual(["hq"]);
    expect(effects.every(effect => effect.burgId === 1)).toBe(true);
  });

  it("pays a non-market charter a share of net capacity to the patron", () => {
    const f = faction({ allegiance: "chartered", patronStateId: 1 });
    const ledger = computeFactionLedger(f)!;

    expect(ledger.titheRate).toBe(15);
    expect(ledger.tithe).toBeCloseTo(ledger.net * 0.15, 4);
    expect(ledger.patronStateId).toBe(1);
    expect(ledger.reserveAfterSeason).toBeCloseTo((ledger.net - ledger.tithe) * 90, 1);

    const tithe = factionHostEffects(f, ledger).find(effect => effect.nodeKey === "tithe");
    expect(tithe?.burgId).toBe(1);
    expect(tithe?.capacity).toBeCloseTo(ledger.tithe, 2);
    expect(tithe?.lines[0]).toMatchObject({ kind: "capacity", label: "Charter tithe" });
  });

  it("leaves autonomous capacity factions without a tithe", () => {
    const ledger = computeFactionLedger(faction())!;

    expect(ledger.titheRate).toBe(0);
    expect(ledger.tithe).toBe(0);
    expect(factionHostEffects(faction(), ledger).some(effect => effect.nodeKey === "tithe")).toBe(false);
  });
});
