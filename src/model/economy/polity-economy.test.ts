import { beforeEach, describe, expect, it, vi } from "vitest";
import { Accounts } from "@/model/economy/accounts";
import { commandLedgerOf } from "@/model/economy/command-ledger";
import { Corruption } from "@/model/economy/corruption";
import { StateOrders } from "@/model/economy/state-orders";
import { Trade } from "@/model/economy/trade";
import { Pack } from "@/model/graph/pack-generator";
import type { Burg } from "@/model/political/burgs-generator";
import { noFinance, type State } from "@/model/political/states-generator";
import { PolityEconomy } from "./polity-economy";
import { SystemEconomy } from "./system-economy";
import { SystemUpkeep } from "./system-upkeep";

const categories = ["food", "utilities", "construction", "military", "luxury"] as const;
const goods = categories.map((category, index) => ({
  i: index + 1,
  name: category,
  value: 1,
  tags: [],
  unit: "unit",
  icon: "",
  color: "#fff",
  carriage: 1,
  demandCoverage: { [category]: 1 }
}));

function state(): State {
  return {
    i: 1,
    name: "Test Polity",
    capital: 1,
    burgs: 1,
    culture: 1,
    form: "Monarchy",
    economy: {
      ...noFinance(),
      mode: "command",
      budget: { court: 10, administration: 20, infrastructure: 20, military: 30, corruption: 0 }
    }
  } as unknown as State;
}

beforeEach(() => {
  vi.restoreAllMocks();
  globalThis.options = {
    generation: { setting: "astralTrek" },
    map: { goods, astralEconomy: { profiles: {} } }
  } as unknown as typeof options;
  globalThis.pack = {
    deals: [],
    burgs: [null as never, { i: 1, name: "Test System", cell: 1, state: 1, population: 1, habitable: true } as Burg],
    states: [null as never, state()],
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
  vi.spyOn(Accounts, "getTrade").mockReturnValue({ imports: 0 } as never);
  vi.spyOn(Trade, "recordDeal").mockImplementation((burgId, marketId, goodId, kind, trade) => {
    pack.deals.push([burgId, marketId, goodId, kind, trade.units, trade.price, trade.tax, 0, 0]);
  });
});

describe("polity economy pool", () => {
  it("aggregates system net into a pool and spends it by budget share", () => {
    SystemEconomy.refresh();
    SystemUpkeep.allocateAll();
    const system = SystemEconomy.get(1)!;
    const polity = PolityEconomy.ofState(pack.states[1])!;

    expect(polity.gross).toBeCloseTo(system.gross, 5);
    expect(polity.net).toBeCloseTo(system.net, 5);
    expect(polity.pool).toBeGreaterThan(0);
    expect(polity.allocated.military).toBeCloseTo(polity.available * 0.3, 5);
    expect(polity.effective.military).toBeLessThanOrEqual(polity.available);
    expect(polity.reserve).toBeGreaterThanOrEqual(0);
  });

  it("feeds the command ledger from the pool instead of central extraction", () => {
    SystemEconomy.refresh();
    SystemUpkeep.allocateAll();
    const polity = PolityEconomy.ofState(pack.states[1])!;
    const ledger = commandLedgerOf(pack.states[1]);

    expect(ledger.capacity).toBeCloseTo(polity.gross, 5);
    expect(ledger.extraction).toBeCloseTo(polity.pool, 5);
    expect(ledger.leaked).toBeCloseTo(polity.friction, 5);
    expect(ledger.access).toBeCloseTo(polity.access, 5);
  });

  it("surges over the establishment at high alert and raises fleet upkeep", () => {
    pack.burgs[1].population = 30; // 18 billion people: an establishment worth surging
    pack.states[1].alert = 9;
    pack.states[1].military = [{ i: 0, a: 1, n: 1, u: {} }] as never;
    SystemEconomy.refresh();
    SystemUpkeep.allocateAll();
    const polity = PolityEconomy.ofState(pack.states[1])!.forces;

    expect(polity.establishment).toBeGreaterThan(0);
    expect(polity.fielded).toBeGreaterThan(polity.establishment);
    expect(polity.fielded).toBeLessThanOrEqual(polity.establishment * 1.5);
    expect(polity.fleetUpkeepMultiplier).toBeGreaterThan(1);
  });

  it("adds empire size overhead from the polity profile", () => {
    options.map.astralEconomy.profiles.imperium = {
      adminFriction: 0.06,
      empireSizeThreshold: 1,
      empireSizeRate: 0.5,
      unrestMultiplier: 1.1,
      needsFloor: 0.8,
      accessFloor: 0.65
    };
    SystemEconomy.refresh();
    SystemUpkeep.allocateAll();
    const empire = PolityEconomy.ofState(pack.states[1])!.empire;

    expect(empire.size).toBeGreaterThan(1);
    expect(empire.overhead).toBeGreaterThan(0);
    expect(empire.costMultiplier).toBeGreaterThan(1);
    expect(empire.stabilityPenalty).toBeGreaterThan(0);
  });

  it("scales empire size logarithmically by setting pop factor and raises threshold with administration", () => {
    pack.states[1].economy.budget = { court: 10, administration: 0, infrastructure: 20, military: 30, corruption: 0 };
    SystemEconomy.refresh();
    const unfunded = PolityEconomy.ofState(pack.states[1])!;

    pack.states[1].economy.budget = { court: 10, administration: 25, infrastructure: 20, military: 30, corruption: 0 };
    SystemEconomy.refresh();
    const funded = PolityEconomy.ofState(pack.states[1])!;

    expect(funded.empire.threshold).toBeCloseTo(unfunded.empire.threshold * 1.5, 5);

    pack.burgs[1].population = 10; // 100× people under exponent 2
    Pack.markChanged();
    SystemEconomy.refresh();
    const giant = PolityEconomy.ofState(pack.states[1])!;
    // logarithmic scaling stays comparable to profile thresholds (~90-140) instead of multiplying linearly by 100
    expect(giant.empire.size).toBeGreaterThan(funded.empire.size);
    expect(giant.empire.size).toBeLessThan(30);
  });

  it("does not pool a market polity", () => {
    pack.states[1].economy.mode = "market";
    expect(PolityEconomy.ofState(pack.states[1])).toBeNull();
  });
});
