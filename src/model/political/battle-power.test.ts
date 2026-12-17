import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Formation } from "@/model/political/astral-forces";
import { sideBattleMultiplier, sideCharacterPower } from "@/model/political/battle-power";
import { Military, type Regiment } from "@/model/political/military-generator";

function formation(overrides: Partial<Formation> = {}): Formation {
  return {
    i: 0,
    state: 1,
    theater: 0,
    echelon: "fleet",
    role: "frontier",
    name: "Fleet",
    icon: "x",
    homeSystem: 1,
    stationSystem: 1,
    regimentIds: [],
    childIds: [],
    readiness: 1,
    ...overrides
  };
}

function figure(i: number, powerTier?: number, extra: Record<string, unknown> = {}) {
  return {
    i,
    name: `Hero ${i}`,
    culture: 1,
    birth: 900,
    roles: [],
    ...(powerTier !== undefined ? { powerTier } : {}),
    ...extra
  };
}

function regiment(i: number, overrides: Partial<Regiment> = {}): Regiment {
  return {
    i,
    name: `Regiment ${i}`,
    a: 1_000,
    cell: 0,
    x: 0,
    y: 0,
    bx: 0,
    by: 0,
    u: {},
    n: 0,
    icon: "x",
    state: 1,
    ...overrides
  } as Regiment;
}

function setup(setting = "cosmicSupers", figures: ReturnType<typeof figure>[] = []): void {
  globalThis.options = { generation: { setting } } as unknown as typeof options;
  globalThis.pack = {
    history: { figures },
    states: [
      { i: 0 },
      {
        i: 1,
        name: "State",
        removed: false,
        formations: [
          formation({ i: 0, characterIds: [1, 2] }),
          formation({ i: 1, parent: 0, echelon: "strikeGroup", childIds: [] })
        ]
      }
    ]
  } as unknown as typeof pack;
}

describe("side battle multiplier", () => {
  beforeEach(() => {
    vi.spyOn(Military, "getBattleMultiplier").mockReturnValue(1);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the readiness-averaged military multiplier when no characters are attached", () => {
    setup("cosmicSupers", [figure(1, 0), figure(2)]);
    vi.spyOn(Military, "getBattleMultiplier").mockImplementation(regiment => (regiment.i === 1 ? 1.2 : 0.8));
    const mult = sideBattleMultiplier([
      regiment(1, { a: 300, formationId: 0 }),
      regiment(2, { a: 100, formationId: 0 })
    ]);
    expect(mult).toBeCloseTo((1.2 * 300 + 0.8 * 100) / 400, 10);
  });

  it("multiplies the side by attached character tiers", () => {
    setup("cosmicSupers", [figure(1, 3), figure(2)]);
    const mult = sideBattleMultiplier([regiment(1, { a: 1_000, formationId: 0 })]);
    expect(mult).toBeCloseTo(1 + 1_500 / 1_000, 10);
  });

  it("counts crew commanders and formation attaches once across the side", () => {
    setup("cosmicSupers", [figure(1, 2), figure(2, 0)]);
    const mult = sideBattleMultiplier([
      regiment(1, { a: 500, formationId: 0, crew: [1, 2] }),
      regiment(2, { a: 500, formationId: 0, crew: [1] }),
      regiment(3, { a: 0, crew: [1] })
    ]);
    expect(mult).toBeCloseTo(1 + 250 / 1_000, 10);
  });

  it("walks child formations to the top-level attach", () => {
    setup("cosmicSupers", [figure(1, 3)]);
    const mult = sideBattleMultiplier([regiment(1, { a: 1_000, formationId: 1 })]);
    expect(mult).toBeCloseTo(2.5, 10);
  });

  it("ignores dead and removed characters", () => {
    setup("cosmicSupers", [figure(1, 5, { death: 990 }), figure(2, 5, { removed: true })]);
    const mult = sideBattleMultiplier([regiment(1, { a: 100, formationId: 0 })]);
    expect(mult).toBe(1);
    expect(sideCharacterPower([regiment(1, { a: 100, formationId: 0 })]).entries).toEqual([]);
  });

  it("clamps the tier factor at three times", () => {
    setup("cosmicSupers", [figure(1, 6)]);
    const mult = sideBattleMultiplier([regiment(1, { a: 100, formationId: 0 })]);
    expect(mult).toBe(3);
  });

  it("leaves packs without powers untouched", () => {
    setup("fantasy", [figure(1, 5)]);
    const mult = sideBattleMultiplier([regiment(1, { a: 100, formationId: 0 })]);
    expect(mult).toBe(1);
    expect(sideCharacterPower([regiment(1, { a: 100, formationId: 0 })])).toEqual({ mult: 1, entries: [] });
  });

  it("reports the per-character breakdown for the modifiers line", () => {
    setup("cosmicSupers", [figure(1, 3, { name: "Admiral Vex" }), figure(2, 0)]);
    const summary = sideCharacterPower([regiment(1, { a: 1_000, formationId: 0 })]);
    expect(summary.mult).toBeCloseTo(2.5, 10);
    expect(summary.entries).toEqual([
      { figureId: 1, name: "Admiral Vex", tier: 3, label: "Planetary", power: 1_500, bonus: 1.5 }
    ]);
  });

  it("keeps hero-team members out of the multiplier while counting top-level attaches", () => {
    setup("cosmicSupers", [figure(1, 3), figure(2, 5), figure(3, 4)]);
    const state = pack.states[1] as unknown as { formations: Formation[] };
    state.formations[0].characterIds = [1];
    state.formations.push(formation({ i: 2, parent: 0, echelon: "heroTeam", role: "strike", characterIds: [2, 3] }));
    const teamReg = regiment(3, { a: 200, formationId: 2, crew: [2, 3], tags: ["hero_team"] });
    const plainReg = regiment(4, { a: 1_000, formationId: 0 });
    const mult = sideBattleMultiplier([teamReg, plainReg]);
    expect(mult).toBeCloseTo(1 + 1_500 / 1_200, 10);
    expect(sideCharacterPower([teamReg, plainReg]).entries.map(entry => entry.figureId)).toEqual([1]);
  });

  it("lets a held relic set the figure's effective tier at the funnel", () => {
    setup("cosmicSupers", [figure(1, 1, { name: "Nerath" }), figure(2, 2)]);
    const history = pack.history as unknown as { relics: unknown[] };
    history.relics = [
      {
        i: 1,
        name: "The Crown of Dawn",
        kind: "crown",
        at: { cell: 0 },
        grantsTier: 4,
        holder: { kind: "figure", id: 1 }
      },
      { i: 2, name: "The Quiet Orb", kind: "orb", at: { cell: 0 }, grantsTier: 5, holder: { kind: "state", id: 1 } }
    ];
    const state = pack.states[1] as unknown as { formations: Formation[] };
    state.formations[0].characterIds = [1];

    const mult = sideBattleMultiplier([regiment(1, { a: 10_000, formationId: 0 })]);
    expect(mult).toBeCloseTo(1 + 9_000 / 10_000, 10);
    const summary = sideCharacterPower([regiment(1, { a: 10_000, formationId: 0 })]);
    expect(summary.entries[0]).toMatchObject({ figureId: 1, tier: 4, label: "Galactic", fromRelic: true });
  });
});
