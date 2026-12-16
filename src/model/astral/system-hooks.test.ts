import { beforeEach, describe, expect, it, vi } from "vitest";
import { editJournal, installEditJournal } from "@/bridge/edit-journal";
import { SYSTEM_HOOK_IDS, type SystemHook, systemHook } from "@/data/system-hooks";
import { Burgs } from "@/model/political/burgs-generator";
import { eligibleHooks, hookReadingHtml, nextHook, systemHookFor, systemHooksMap } from "./system-hooks";

interface TestBurg {
  i: number;
  cell: number;
  x: number;
  y: number;
  population: number;
  state: number;
  culture: number;
  capital?: number;
  port?: number;
  temple?: number;
  citadel?: number;
  removed?: boolean;
  systemHook?: string;
}

function makeSector(burgCount: number, overrides: Record<string, unknown> = {}) {
  const burgs: Array<0 | TestBurg> = [0];
  const neighbors: number[][] = [];
  const statesByCell: number[] = [];
  const religionByCell: number[] = [];
  const development: number[] = [];
  const routes: Array<Record<number, number>> = [];

  for (let i = 1; i <= burgCount; i++) {
    const cell = i - 1;
    const state = i % 3 === 0 ? 0 : (i % 2) + 1;
    const culture = (i % 2) + 1;
    burgs.push({
      i,
      cell,
      x: i * 40,
      y: 100,
      population: i === 1 || i === 2 ? 20 : 5,
      state,
      culture,
      capital: i === 1 || i === 2 ? 1 : 0,
      port: i <= 6 ? 1 : 0,
      temple: i <= 6 ? 1 : 0,
      citadel: i <= 4 ? 1 : 0
    });
    neighbors.push(cell + 1 < burgCount ? [cell + 1] : [0]);
    statesByCell.push(state);
    religionByCell.push((i % 2) + 1);
    development.push(i % 2 === 0 ? 82 : 45);
    routes.push(i % 4 === 0 ? { 1: 1, 2: 1, 3: 1 } : { 1: 1 });
  }

  const base = {
    cells: {
      c: neighbors,
      state: statesByCell,
      religion: religionByCell,
      development,
      routes
    },
    cultures: [{ i: 0 }, { i: 1, development: 50 }, { i: 2, development: 82 }],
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
        capital: 2,
        culture: 2,
        alert: 3,
        kingdom: { unrest: 0 },
        campaigns: [],
        diplomacy: ["x", "Neutral", "x"]
      }
    ],
    religions: [{ i: 0 }, { i: 1 }, { i: 2 }],
    provinces: [{ i: 0 }],
    markets: [{ i: 1, centerBurgId: 1 }],
    markers: [] as Array<{ type: string; hidden: boolean; cell: number; x: number; y: number }>,
    burgs
  };
  const pack = { ...base, ...overrides };
  vi.stubGlobal("pack", pack);
  return pack;
}

beforeEach(() => {
  vi.stubGlobal("options", {
    map: { seed: "SystemHooks-Seed", graph: { width: 1000 } },
    generation: { setting: "astralTrek" }
  });
  editJournal.reset();
});

describe("system hooks model", () => {
  it("resolves deterministically for every living system across seeds and settings", () => {
    for (const setting of ["astralTrek", "astralImperium", "grimdark", "nearFuture", "swordAndPlanet", "verse"]) {
      for (const seed of ["Seed-A", "Seed-B", "Seed-C"]) {
        vi.stubGlobal("options", { map: { seed, graph: { width: 1000 } }, generation: { setting } });
        makeSector(30);
        const firstPass = Array.from({ length: 30 }, (_, idx) => systemHookFor(idx + 1)!.id);
        const secondPass = Array.from({ length: 30 }, (_, idx) => systemHookFor(idx + 1)!.id);
        expect(secondPass).toEqual(firstPass);
        for (const id of firstPass) expect(systemHook(id)).toBeDefined();
      }
    }
  });

  it("reads the stored id over the derived roll and falls back on unknown ids", () => {
    const p = makeSector(6);
    const seeded = systemHookFor(1)!.id;

    (p.burgs[1] as TestBurg).systemHook = "dark-reserve";
    expect(systemHookFor(1)!.id).toBe("dark-reserve");
    expect(systemHookFor(1)!.hook.name).toBe("Dark Reserve");

    for (const junk of ["no-such-hook", "", undefined, 42]) {
      (p.burgs[1] as TestBurg).systemHook = junk as string | undefined;
      expect(systemHookFor(1)!.id, String(junk)).toBe(seeded);
    }
  });

  it("enforces caps across scopes and counts stored picks as claims", () => {
    const p = makeSector(16);
    const state1Burgs = (p.burgs as Array<0 | TestBurg>).filter(
      (b): b is TestBurg => typeof b === "object" && b.state === 1
    );
    expect(state1Burgs.length).toBeGreaterThanOrEqual(4);

    // Pre-claim both fleet-anchorage slots (cap state 2) via stored picks on lower-pop burgs
    const [bA, bB, bC, bD] = state1Burgs;
    bC.systemHook = "fleet-anchorage";
    bD.systemHook = "fleet-anchorage";

    // Remaining state 1 burgs cannot draw fleet-anchorage or roll it
    expect(eligibleHooks(bA.i)).not.toContain("fleet-anchorage");
    expect(eligibleHooks(bB.i)).not.toContain("fleet-anchorage");

    // Even if a GM stores 3 fleet-anchorages (over cap), all stored hooks hold and never shift
    bA.systemHook = "fleet-anchorage";
    expect(systemHookFor(bA.i)!.id).toBe("fleet-anchorage");
    expect(systemHookFor(bC.i)!.id).toBe("fleet-anchorage");
    expect(systemHookFor(bD.i)!.id).toBe("fleet-anchorage");
    expect(eligibleHooks(bB.i)).not.toContain("fleet-anchorage");

    // Another state keeps its own quota
    const state2Burg = (p.burgs as Array<0 | TestBurg>).find(
      (b): b is TestBurg => typeof b === "object" && b.state === 2 && b.port === 1
    )!;
    expect(eligibleHooks(state2Burg.i)).toContain("fleet-anchorage");
  });

  it("respects religion, culture and sector caps", () => {
    const p = makeSector(10);
    const b1 = p.burgs[1] as TestBurg;
    const b2 = p.burgs[2] as TestBurg;
    const b3 = p.burgs[3] as TestBurg;

    // Religion 1 cap 1 for holy-world
    b1.systemHook = "holy-world"; // religion 2 (i=1 -> (1%2)+1 = 2)
    b2.systemHook = "cradle-of-the-folk"; // culture 1 (i=2 -> (2%2)+1 = 1)
    expect(eligibleHooks(3)).not.toContain("holy-world"); // b3 has religion 2
    expect(eligibleHooks(4)).not.toContain("cradle-of-the-folk"); // b4 has culture 1
    expect(eligibleHooks(4)).toContain("holy-world"); // b4 has religion 1 (b4 port/temple: 1)

    // Sector cap 2 for doomed-world across the whole chart
    b1.systemHook = "doomed-world";
    b3.systemHook = "doomed-world";
    expect(eligibleHooks(4)).not.toContain("doomed-world");
    expect(eligibleHooks(5)).not.toContain("doomed-world");
  });

  it("shifts only derived hooks when a neighbour claims, never a stored one", () => {
    const p = makeSector(6);
    const b1 = p.burgs[1] as TestBurg;
    const b2 = p.burgs[2] as TestBurg;
    b1.state = 1;
    b2.state = 1;
    b1.population = 50;
    b2.population = 10;

    // Give b2 a stored hook and record b1's derived hook
    b2.systemHook = "agriworld";
    const derivedBefore = systemHookFor(1)!.id;

    // Claiming a different stored hook on b2 keeps b2 stable even if we fill state 1 quotas
    b2.systemHook = "secret-prison"; // cap state 1
    expect(systemHookFor(2)!.id).toBe("secret-prison");
    expect(eligibleHooks(1)).not.toContain("secret-prison");

    // b1's derived hook may only change when its pool changes, while b2's stored hook never moves
    for (const seed of ["S1", "S2", "S3", "S4"]) {
      vi.stubGlobal("options", { map: { seed, graph: { width: 1000 } }, generation: { setting: "astralTrek" } });
      expect(systemHookFor(2)!.id).toBe("secret-prison");
    }
    expect(derivedBefore).toBeTruthy();
  });

  it("gates eligibility by chart facts without gating GM picks", () => {
    makeSector(6);
    const eligibleStateCap = eligibleHooks(1); // stateCapital, shipyard, temple, market
    expect(eligibleStateCap).toContain("bureau-world");
    expect(eligibleStateCap).not.toContain("vassal-court");
    expect(eligibleStateCap).not.toContain("free-port"); // state 1

    const eligibleIndep = eligibleHooks(3); // state 0, no capital
    expect(eligibleIndep).toContain("free-port");
    expect(eligibleIndep).not.toContain("bureau-world");

    // GM pick is never gated by requires or caps
    Burgs.setSystemHook(3, "bureau-world");
    expect(systemHookFor(3)!.id).toBe("bureau-world");
  });

  it("boosts anomaly-matching hooks without gating them", () => {
    // Compare roll frequency of piracy hook with and without a raiders anomaly nearby
    const rollPiratePort = (withRaiders: boolean): number => {
      let hits = 0;
      for (let i = 0; i < 60; i++) {
        vi.stubGlobal("options", {
          map: { seed: `Boost-${i}`, graph: { width: 1000 } },
          generation: { setting: "astralTrek" }
        });
        const p = makeSector(2);
        (p.burgs[1] as TestBurg).state = 0;
        (p.burgs[2] as TestBurg).removed = true;
        if (withRaiders) {
          p.markers.push({ type: "pirates", hidden: false, cell: 0, x: 40, y: 100 });
        }
        if (systemHookFor(1)!.id === "pirate-port") hits++;
      }
      return hits;
    };

    const boosted = rollPiratePort(true);
    const unboosted = rollPiratePort(false);
    expect(boosted).toBeGreaterThan(unboosted);

    // Without anomaly, pirate-port is still in the eligible pool (boost never gates)
    makeSector(2);
    expect(eligibleHooks(1)).toContain("pirate-port");
  });

  it("rolls a differing legal hook and validates writes through Burgs", () => {
    const p = makeSector(6);
    const before = systemHookFor(1)!.id;

    const candidate = nextHook(1)!;
    expect(candidate).not.toBe(before);
    expect(eligibleHooks(1)).toContain(candidate);

    Burgs.rollSystemHook(1);
    const rolled = systemHookFor(1)!.id;
    expect(rolled).toBe(candidate);
    expect((p.burgs[1] as TestBurg).systemHook).toBe(rolled);

    Burgs.rollSystemHook(1);
    expect(systemHookFor(1)!.id).not.toBe(rolled);

    expect(() => Burgs.setSystemHook(1, "no-such-hook")).toThrow();
    expect(() => Burgs.setSystemHook(99, "black-bazaar")).toThrow();
  });

  it("returns nothing for removed burgs and rejects writes on them", () => {
    const p = makeSector(3);
    (p.burgs[1] as TestBurg).removed = true;
    expect(systemHookFor(1)).toBeNull();
    expect(nextHook(1)).toBeNull();
    expect(eligibleHooks(1)).toEqual([]);
    expect(() => Burgs.rollSystemHook(1)).toThrow();
    expect(() => Burgs.setSystemHook(1, "black-bazaar")).toThrow();
  });

  it("rides the edit journal for recipe rebuilds", () => {
    installEditJournal();
    makeSector(3);
    editJournal.attach("system-hooks-journal", { base: "recipe" });

    Burgs.setSystemHook(1, "black-bazaar");
    const entries = editJournal.snapshot("system-hooks-journal")!.entries;
    expect(entries).toContainEqual({ model: "Burgs", method: "setSystemHook", args: [1, "black-bazaar"] });

    const fresh = makeSector(3);
    editJournal.replay(entries);
    expect((fresh.burgs[1] as TestBurg).systemHook).toBe("black-bazaar");
  });

  it("renders escaped HTML for the hook readout", () => {
    const crafted: SystemHook = {
      name: "<Beacon>",
      group: "knowledge",
      icon: "🛰️",
      reading: "Signals <beyond> the lane."
    };
    const html = hookReadingHtml(crafted);
    expect(html).toContain('class="astral-hook"');
    expect(html).toContain('class="astral-hook__name"');
    expect(html).toContain('class="astral-hook__reading"');
    expect(html).not.toContain("<Beacon>");
    expect(html).not.toContain("<beyond>");
    expect(html).toContain("&lt;Beacon&gt;");
    expect(html).toContain("&lt;beyond&gt;");
    expect(SYSTEM_HOOK_IDS.length).toBe(79);
  });

  it("interpolates {good} per system for major-exporter without mutating the catalog", () => {
    vi.stubGlobal("options", {
      map: {
        seed: "Dynamic-Seed",
        graph: { width: 1000 },
        goods: [
          { i: 1, name: "Common Metals", value: 2 },
          { i: 2, name: "Exotic Jewels", value: 14 },
          { i: 3, name: "Helium-3", value: 6 }
        ]
      },
      generation: { setting: "astralTrek" }
    });
    const p = makeSector(4);
    Object.assign(p.cells, { good: [0, 0, 3, 0] });
    const b1 = p.burgs[1] as TestBurg & { production?: Array<[number, number]> };
    const b2 = p.burgs[2] as TestBurg & { production?: Array<[number, number]> };
    const b3 = p.burgs[3] as TestBurg & { production?: Array<[number, number]> };
    const b4 = p.burgs[4] as TestBurg & { production?: Array<[number, number]> };

    b1.systemHook = "major-exporter";
    b1.production = [
      [1, 5],
      [2, 2]
    ]; // 2*14=28 > 5*2=10 -> Exotic Jewels
    b2.systemHook = "major-exporter";
    b2.production = [[1, 8]]; // Common Metals
    b3.systemHook = "major-exporter"; // no production, falls back to cell 2 deposit -> Helium-3
    b4.systemHook = "major-exporter"; // no production or deposit -> one export

    const map = systemHooksMap();
    expect(systemHookFor(1)!.hook.reading).toBe("Everything else here is logistics; exotic jewels is the point.");
    expect(map.get(2)!.hook.reading).toBe("Everything else here is logistics; common metals is the point.");
    expect(map.get(3)!.hook.reading).toBe("Everything else here is logistics; helium-3 is the point.");
    expect(map.get(4)!.hook.reading).toBe("Everything else here is logistics; one export is the point.");

    // Raw catalog entry stays templated; passing raw hook with/without burgId never leaks "{good}"
    expect(systemHook("major-exporter")!.reading).toContain("{good}");
    expect(hookReadingHtml(systemHook("major-exporter")!, 1)).toContain("exotic jewels is the point.");
    expect(hookReadingHtml(systemHook("major-exporter")!)).toContain("one export is the point.");
  });
});
