import { beforeEach, describe, expect, it, vi } from "vitest";
import { Corruption } from "@/model/economy/corruption";
import { Deals } from "@/model/economy/deals";
import { Prosperity } from "@/model/economy/prosperity";
import { SystemEconomy, type SystemEconomyLedger } from "@/model/economy/system-economy";
import { Taxes } from "@/model/economy/taxes";
import { seedFactionNode } from "@/model/political/factions-generator";
import { noFinance } from "@/model/political/states-generator";
import type { Faction, FactionOutpost } from "@/types/factions";
import { computeFactionLedger, factionHostEffects, seedNodeFactionPersonnel } from "./living-faction-economy";

const HOST_GROSS = 5;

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
    name: "Calibration Faction",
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
    scale: 1000,
    hq: { cell: 5, burgId: 1, fortified: false, secrecy: 0, influence: 70 },
    outposts: [],
    stateRelations: {},
    factionRelations: {},
    agenda: null,
    seasonsActive: 0,
    ...overrides
  } as Faction;
}

function outposts(count: number): FactionOutpost[] {
  return Array.from({ length: count }, (_, index) => ({
    burgId: 1,
    cell: 5,
    tier: (index < 2 ? 1 : 2) as 1 | 2 | 3,
    secrecy: 0,
    influence: 40,
    establishedYear: 0
  }));
}

/** Build a faction the way generation does: personnel, then canonical crews and building. */
function build(overrides: Partial<Faction> = {}) {
  const f = faction(overrides);
  seedNodeFactionPersonnel(f.hq, true, f.category, f.type);
  seedFactionNode(f, f.hq, true);
  for (const op of f.outposts ?? []) {
    seedNodeFactionPersonnel(op, false, f.category, f.type);
    seedFactionNode(f, op, false);
  }
  const ledger = computeFactionLedger(f)!;
  return { faction: f, ledger, effects: factionHostEffects(f, ledger) };
}

describe("Faction capacity calibration", () => {
  beforeEach(() => {
    globalThis.options = {
      map: { goods: [{ i: 0, name: "None" }], units: { population: { scale: 1, urbanization: { rate: 1 } } } }
    } as unknown as typeof options;
    globalThis.pack = {
      cells: {
        i: [0, 1, 2, 3, 4, 5],
        state: [0, 1, 1, 1, 1, 1],
        province: [0, 1, 1, 1, 1, 1],
        market: [0, 0, 0, 0, 0, 1]
      },
      burgs: [undefined, { i: 1, cell: 5, state: 1, product: 8 }],
      states: [undefined, { i: 1, culture: 1, capital: 1, burgs: 1, economy: { ...noFinance(), mode: "command" } }],
      cultures: [undefined, { i: 1, values: [] }],
      deals: [[1, 1, 0, 2, 1, 1, 0, 0, 0]],
      markets: [{ i: 1 }],
      history: { figures: [], living: { states: {} } }
    } as unknown as typeof pack;

    vi.spyOn(SystemEconomy, "get").mockReturnValue(host(HOST_GROSS));
    vi.spyOn(Corruption, "ofCell").mockReturnValue({ remoteness: 0.2, share: 0.5 } as never);
    vi.spyOn(Deals, "getGoodsValue").mockReturnValue(0);
    vi.spyOn(Prosperity, "getBurg").mockReturnValue({ prosperity: 0.5 } as never);
    vi.spyOn(Taxes, "getTaxesByState").mockReturnValue({ salesTax: [], tariffs: [0, 0] } as never);
  });

  it("keeps a routine commercial faction profitable and adds trade capacity", () => {
    const { ledger, effects } = build();

    expect(ledger.net).toBeGreaterThan(0);
    expect(ledger.net / ledger.gross).toBeLessThan(0.4);
    expect(ledger.output.trade).toBeGreaterThan(0.2);
    expect(effects[0].capacity).toBeGreaterThan(0);
  });

  it("gives a political network a visible admin drag, capacity cost and stability", () => {
    const single = build({ category: "political", type: "noble_league" });
    const network = build({ category: "political", type: "noble_league", outposts: outposts(4) });

    expect(network.ledger.upkeep.administration).toBeGreaterThan(single.ledger.upkeep.administration);
    expect(network.ledger.net / network.ledger.gross).toBeLessThan(0.1);
    expect(network.effects[0].capacity).toBeLessThan(0);
    const stability = network.effects.reduce((sum, effect) => sum + effect.stability, 0);
    const access = network.effects.reduce((sum, effect) => sum + effect.access, 0);
    expect(stability).toBeGreaterThan(0);
    expect(access).toBeGreaterThan(0);
  });

  it("keeps the underworld profitable but costly in host capacity and unrest", () => {
    const routine = build();
    const { ledger, effects } = build({ category: "underworld", type: "shadow_syndicate" });

    expect(ledger.net).toBeGreaterThan(0);
    expect(ledger.output.extraction).toBeGreaterThan(0.4);
    expect(effects[0].capacity).toBeLessThan(0);
    expect(effects[0].unrest).toBeGreaterThan(routine.effects[0].unrest);
  });

  it("makes a temple a small capacity cost with stability and access", () => {
    const { ledger, effects } = build({ category: "religious", type: "holy_order" });

    expect(ledger.net).toBeGreaterThanOrEqual(0);
    expect(ledger.net / ledger.gross).toBeLessThan(0.4);
    expect(ledger.output.influence).toBeGreaterThan(0.4);
    expect(effects[0].capacity).toBeLessThan(0);
    expect(effects[0].stability).toBeGreaterThan(0);
    expect(effects[0].access).toBeGreaterThan(0);
  });

  it("lets a hostile warband run a large deficit without a credit debt", () => {
    const { ledger, effects } = build({ category: "martial", type: "dread_host", allegiance: "hostile" });

    expect(ledger.net).toBe(0);
    expect(ledger.shortage).toBeGreaterThan(0);
    expect(effects[0].capacity).toBeLessThan(-0.2);
    expect(effects[0].unrest).toBeGreaterThan(0.2);
  });

  it("reads stored host adjustments as capacity and stability on a non-market node", () => {
    const base = build({ category: "religious", type: "holy_order" });
    const adjusted = build({ category: "religious", type: "holy_order" });
    adjusted.faction.hq.hostAdjustments = { gold: 0.5, stability: 2 };
    const ledger = computeFactionLedger(adjusted.faction)!;
    const effect = factionHostEffects(adjusted.faction, ledger)[0];

    expect(effect.capacity).toBeCloseTo(base.effects[0].capacity + 0.5, 2);
    expect(effect.stability).toBeCloseTo(base.effects[0].stability + 2, 2);
    expect(effect.lines.filter(line => line.label === "Host adjustment")).toHaveLength(2);
  });
});
