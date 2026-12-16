import { beforeEach, describe, expect, it, vi } from "vitest";
import { type ChartFactBurg, chartFacts } from "./chart-facts";

function stubChart(overrides: Record<string, unknown> = {}) {
  const base = {
    cells: {
      c: [[1], [0]],
      state: [1, 1],
      development: [50, 50],
      routes: [{}, {}]
    },
    cultures: [{ i: 0 }, { i: 1, development: 50 }, { i: 2, development: 80 }],
    states: [
      { i: 0 },
      {
        i: 1,
        capital: 1,
        culture: 1,
        alert: 1,
        kingdom: { unrest: 0 },
        campaigns: [],
        diplomacy: ["x", "x", "Neutral"]
      },
      {
        i: 2,
        capital: 4,
        culture: 2,
        alert: 1,
        kingdom: { unrest: 0 },
        campaigns: [],
        diplomacy: ["x", "Neutral", "x"]
      }
    ],
    provinces: [{ i: 0 }],
    markets: [],
    markers: [],
    burgs: [0]
  };
  const pack = { ...base, ...overrides };
  vi.stubGlobal("pack", pack);
  return pack;
}

function burg(overrides: Partial<ChartFactBurg> = {}): ChartFactBurg {
  return {
    i: 1,
    cell: 0,
    x: 100,
    y: 100,
    population: 1,
    state: 1,
    culture: 1,
    ...overrides
  };
}

beforeEach(() => {
  vi.stubGlobal("options", {
    map: { seed: "ChartFacts-Seed", graph: { width: 1000 } },
    generation: { setting: "astralTrek" } // corePoints: 10
  });
});

describe("chartFacts", () => {
  it("splits capital into stateCapital and provinceCapital while keeping capital unchanged", () => {
    const p = stubChart({
      provinces: [
        { i: 0 },
        { i: 1, state: 1, burg: 1 },
        { i: 2, state: 1, burg: 2 },
        { i: 3, state: 1, burg: 3, removed: true }
      ]
    });

    // State capital that is also home-province burg reads stateCapital only
    const cap = chartFacts(burg({ i: 1, capital: 1 }));
    expect(cap.stateCapital).toBe(true);
    expect(cap.provinceCapital).toBe(false);
    expect(cap.capital).toBe(true);

    // Province capital that is not a state capital
    const prov = chartFacts(burg({ i: 2 }));
    expect(prov.stateCapital).toBe(false);
    expect(prov.provinceCapital).toBe(true);
    expect(prov.capital).toBe(true);

    // Removed province does not count
    const removedProv = chartFacts(burg({ i: 3 }));
    expect(removedProv.stateCapital).toBe(false);
    expect(removedProv.provinceCapital).toBe(false);
    expect(removedProv.capital).toBe(false);

    // State capital via state.capital even when burg.capital is 0
    (p.states[1] as { capital: number }).capital = 5;
    const byState = chartFacts(burg({ i: 5 }));
    expect(byState.stateCapital).toBe(true);
    expect(byState.capital).toBe(true);
  });

  it("derives core as the inverse of outpost from the setting threshold or capital status", () => {
    stubChart();

    const small = chartFacts(burg({ i: 2, population: 5 }));
    expect(small.core).toBe(false);
    expect(small.outpost).toBe(true);

    const threshold = chartFacts(burg({ i: 2, population: 10 }));
    expect(threshold.core).toBe(true);
    expect(threshold.outpost).toBe(false);

    const smallCapital = chartFacts(burg({ i: 1, capital: 1, population: 1 }));
    expect(smallCapital.core).toBe(true);
    expect(smallCapital.outpost).toBe(false);
  });

  it("reads habitable from the stored flag or the seeded roll", () => {
    stubChart();
    expect(chartFacts(burg({ i: 2, habitable: false })).habitable).toBe(false);
    expect(chartFacts(burg({ i: 2, habitable: true })).habitable).toBe(true);
    expect(chartFacts(burg({ i: 2, population: 10 })).habitable).toBe(true); // a core world is forced
  });

  it("reads war from open campaigns and active Enemy diplomacy", () => {
    const p = stubChart();
    expect(chartFacts(burg({ i: 2 })).war).toBe(false);

    // Ended campaign alone does not count
    (p.states[1] as { campaigns: Array<{ end?: number }> }).campaigns = [{ end: 500 }];
    expect(chartFacts(burg({ i: 2 })).war).toBe(false);

    // Open campaign counts
    (p.states[1] as { campaigns: Array<{ end?: number }> }).campaigns = [{ end: 500 }, {}];
    expect(chartFacts(burg({ i: 2 })).war).toBe(true);

    // Enemy diplomacy with active state counts; removed enemy does not
    (p.states[1] as { campaigns: Array<{ end?: number }> }).campaigns = [];
    (p.states[1] as { diplomacy: string[] }).diplomacy = ["x", "x", "Enemy"];
    expect(chartFacts(burg({ i: 2 })).war).toBe(true);

    (p.states[2] as { removed?: boolean }).removed = true;
    expect(chartFacts(burg({ i: 2 })).war).toBe(false);
  });

  it("reads independent from missing or removed state", () => {
    const p = stubChart();
    expect(chartFacts(burg({ i: 2, state: 1 })).independent).toBe(false);
    expect(chartFacts(burg({ i: 2, state: 0 })).independent).toBe(true);

    (p.states[1] as { removed?: boolean }).removed = true;
    expect(chartFacts(burg({ i: 2, state: 1 })).independent).toBe(true);
  });

  it("reads temple, bastion and market center flags", () => {
    stubChart({
      markets: [{ i: 1, centerBurgId: 2 }]
    });

    const plain = chartFacts(burg({ i: 3 }));
    expect(plain.temple).toBe(false);
    expect(plain.bastion).toBe(false);
    expect(plain.market).toBe(false);

    const built = chartFacts(burg({ i: 2, temple: 1, citadel: 1 }));
    expect(built.temple).toBe(true);
    expect(built.bastion).toBe(true);
    expect(built.market).toBe(true);
  });

  it("reads minority when a burg's culture differs from its state's culture", () => {
    stubChart();

    expect(chartFacts(burg({ i: 2, state: 1, culture: 1 })).minority).toBe(false);
    expect(chartFacts(burg({ i: 2, state: 1, culture: 2 })).minority).toBe(true);
    expect(chartFacts(burg({ i: 2, state: 0, culture: 2 })).minority).toBe(false);
    expect(chartFacts(burg({ i: 2, state: 1, culture: 0 })).minority).toBe(false);
  });

  it("identifies each culture's most populous non-removed system as founder", () => {
    const b1 = burg({ i: 1, culture: 1, population: 12 });
    const b2 = burg({ i: 2, culture: 1, population: 25 });
    const b3 = burg({ i: 3, culture: 1, population: 40, removed: true });
    const b4 = burg({ i: 4, culture: 2, population: 5 });
    const b5 = burg({ i: 5, culture: 2, population: 5 });
    const b6 = burg({ i: 6, culture: 0, population: 100 });
    stubChart({ burgs: [0, b1, b2, b3, b4, b5, b6] });

    expect(chartFacts(b1).founder).toBe(false);
    expect(chartFacts(b2).founder).toBe(true); // b3 is removed, so b2 leads culture 1
    expect(chartFacts(b4).founder).toBe(true); // tie broken by lowest id
    expect(chartFacts(b5).founder).toBe(false);
    expect(chartFacts(b6).founder).toBe(false); // culture 0 never claims founder
  });
});
