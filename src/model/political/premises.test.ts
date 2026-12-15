import { afterEach, describe, expect, it, vi } from "vitest";
import { log } from "@/utils/logger";
import { Premises } from "./premises";

const entry = (overrides: Record<string, unknown>) => ({ removed: false, ...overrides }) as any;

function stubMap(premise: Record<string, unknown>): void {
  vi.stubGlobal("options", { generation: { premise }, map: { seed: "premise" } });
  vi.stubGlobal("pack", {
    cultures: [
      entry({ i: 0, name: "Wildlands", center: 0 }),
      entry({ i: 1, name: "Alpha", center: 1 }),
      entry({ i: 2, name: "Beta", center: 2 }),
      entry({ i: 3, name: "Gamma", center: 3 })
    ],
    cells: { s: [0, 10, 30, 5, 20, 6] },
    burgs: [
      0,
      entry({ i: 1, cell: 1, culture: 1, capital: 1 }),
      entry({ i: 2, cell: 2, culture: 1, capital: 1 }),
      entry({ i: 3, cell: 3, culture: 2, capital: 0 }),
      entry({ i: 4, cell: 4, culture: 2, capital: 0 }),
      entry({ i: 5, cell: 5, culture: 1, capital: 0 })
    ]
  });
}

describe("premise empires", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("keeps one capital per culture and promotes a burg when a culture has none", () => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => {});
    stubMap({ oneEmpirePerCulture: true });

    Premises.seatEmpires();

    expect(pack.burgs[1].capital).toBe(0); // the smaller of Alpha's two capitals
    expect(pack.burgs[2].capital).toBe(1); // Alpha's largest
    expect(pack.burgs[4].capital).toBe(1); // Beta had no capital; its largest burg takes the seat
    expect(pack.burgs[5].capital).toBe(0);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain("Gamma"); // no burg to seat
  });

  it("stays out of the way without the rule", () => {
    stubMap({});

    Premises.seatEmpires();

    expect(pack.burgs[1].capital).toBe(1);
    expect(pack.burgs[4].capital).toBe(0);
  });
});

const state = (i: number, capital: number, neighbors: number[] = []) =>
  ({ i, name: `S${i}`, capital, neighbors, removed: false, diplomacy: [] }) as any;

/** Six empires with fixed areas: 6 is largest, then 5, 4, 3, 2, 1 */
function stubWarMap(premise: Record<string, unknown>): void {
  const allocation = [
    [6, 36],
    [5, 24],
    [4, 12],
    [3, 9],
    [2, 6],
    [1, 3]
  ] as const;
  const i: number[] = [];
  const h: number[] = [];
  const territory: number[] = [];
  for (const [id, count] of allocation) {
    for (let k = 0; k < count; k++) {
      i.push(i.length);
      h.push(30);
      territory.push(id);
    }
  }
  vi.stubGlobal("options", { generation: { premise }, map: { seed: "premise" } });
  vi.stubGlobal("pack", {
    states: [
      state(0, 0),
      state(1, 1, [2]),
      state(2, 2, [3, 1]),
      state(3, 3, [6, 4, 2]),
      state(4, 4, [5, 3]),
      state(5, 5, [6, 4]),
      state(6, 6, [5, 3])
    ],
    cells: { i, h, state: territory }
  });
}

describe("premise wars", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("declares wars for exactly the asked share, largest pair first", () => {
    stubWarMap({ atWar: { share: 2 / 3 } });
    const declare = vi.fn();

    Premises.declareWars(declare);

    expect(declare.mock.calls).toEqual([
      [6, 5],
      [4, 3]
    ]);

    stubWarMap({ atWar: { share: 1 / 3 } });
    const third = vi.fn();
    Premises.declareWars(third);
    expect(third.mock.calls).toEqual([[6, 5]]);

    stubWarMap({ atWar: { share: 1 } });
    const all = vi.fn();
    Premises.declareWars(all);
    expect(all.mock.calls).toEqual([
      [6, 5],
      [4, 3],
      [2, 1]
    ]);
  });

  it("joins the largest belligerent for an odd target", () => {
    stubWarMap({ atWar: { share: 0.5 } });
    const declare = vi.fn();

    Premises.declareWars(declare);

    expect(declare.mock.calls).toEqual([
      [6, 5],
      [4, 6]
    ]);
  });

  it("starts no war at a zero share or without the rule", () => {
    stubWarMap({ atWar: { share: 0 } });
    const none = vi.fn();
    Premises.declareWars(none);
    expect(none).not.toHaveBeenCalled();

    stubWarMap({});
    const off = vi.fn();
    Premises.declareWars(off);
    expect(off).not.toHaveBeenCalled();
  });
});

describe("premise dominant power", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("gives the dominant empire a share of the land", () => {
    vi.stubGlobal("options", {
      generation: { premise: { dominantPower: { share: 0.35 } } },
      map: { seed: "premise" }
    });
    vi.stubGlobal("pack", {
      burgs: [
        0,
        entry({ i: 1, cell: 1, culture: 1, capital: 1 }),
        entry({ i: 2, cell: 2, culture: 2, capital: 1 }),
        entry({ i: 3, cell: 3, culture: 3, capital: 1 })
      ],
      cells: { s: [0, 10, 50, 20] }
    });
    const states = [state(1, 1), state(2, 2), state(3, 3)];

    expect(Premises.dominantQuota(states, 100)).toEqual({ state: 2, cells: 35 });

    vi.stubGlobal("options", { generation: { premise: {} }, map: { seed: "premise" } });
    expect(Premises.dominantQuota(states, 100)).toBeUndefined();
  });
});
