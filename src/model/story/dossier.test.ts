import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Goods } from "@/model/economy/goods-generator";
import {
  buildDossier,
  DOSSIER_DIVIDER,
  DOSSIER_MARKER,
  dossierSalt,
  keepDossier,
  keptDossier,
  rerollDossier
} from "@/model/story/dossier";
import type { Good } from "@/types/economy";

const GOOD: Good = {
  i: 12,
  name: "Grain, Engineered",
  tags: ["astral", "agricultural"],
  value: 5,
  carriage: 0.5,
  unit: "ton",
  icon: "grain",
  color: "#ffffff"
};

const RICH_GOOD: Good = { ...GOOD, i: 13, name: "Exotic Jewels", tags: ["astral", "rare"], value: 18 };

function makePack() {
  return {
    cells: {
      i: [0, 1],
      province: [1, 1],
      religion: [1, 1],
      state: [1, 1],
      c: [[1], [0]],
      development: [40, 40],
      good: [12, 0],
      routes: [{}, {}] as Record<number, Record<number, number> | undefined>
    },
    cultures: [{ i: 0 }, { i: 1, name: "Terran", values: ["cooperation"], development: 40, type: "Generic" }],
    states: [{ i: 0 }, { i: 1, name: "Sol", fullName: "Sol Republic", culture: 1, capital: 1, alert: 1 }],
    provinces: [{ i: 0 }, { i: 1, name: "Core", fullName: "Core Sector", formName: "Sector" }],
    religions: [{ i: 0 }, { i: 1, name: "Starlight", type: "Organized", culture: 1 }],
    burgs: [
      { i: 0 },
      {
        i: 1,
        name: "Altair",
        cell: 0,
        x: 100,
        y: 100,
        population: 250,
        capital: 1,
        state: 1,
        culture: 1,
        port: 0,
        citadel: 0,
        removed: false,
        note: undefined as string | undefined
      }
    ],
    markers: [] as Array<{ i: number; type: string; icon: string; x: number; y: number; cell: number; name: string }>,
    routes: []
  };
}

function stubPack(p: ReturnType<typeof makePack>): ReturnType<typeof makePack> {
  vi.stubGlobal("pack", p);
  return p;
}

beforeEach(() => {
  vi.stubGlobal("options", {
    map: {
      seed: "Dossier-Seed",
      graph: { width: 1000 },
      goods: [GOOD, RICH_GOOD],
      eras: [
        { level: 1, name: "Neolithic (TL0)" },
        { level: 34, name: "Interstellar Postech (TL4)" }
      ],
      units: { population: { scale: 1000, urbanization: { rate: 0.1 } } }
    },
    generation: { setting: "astralTrek" }
  });
  Goods.sync();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("dossier", () => {
  it("builds the same reading from the same seed and salt", () => {
    stubPack(makePack());
    const first = buildDossier(1, 0);
    const again = buildDossier(1, 0);
    expect(first).toEqual(again);
    expect(first?.facts.map(fact => fact.label)).toEqual(["Empire", "People", "Pressure"]);
    expect(first?.facts[0].value).toBe("Sol Republic");
    expect(first?.facts[1].value).toContain("Terran");
  });

  it("changes the drafting with a new salt", () => {
    stubPack(makePack());
    const first = buildDossier(1, 0);
    const second = buildDossier(1, 1);
    expect(second?.salt).toBe(1);
    expect(`${second?.paragraph}${second?.hook.text}`).not.toBe(`${first?.paragraph}${first?.hook.text}`);
  });

  it("draws each hook family from the chart's own facts", () => {
    const cases: Array<{ family: string; mutate: (p: ReturnType<typeof makePack>) => void }> = [
      {
        family: "independent",
        mutate: p => {
          p.cells.state[0] = 0;
          p.burgs[1].state = 0;
        }
      },
      {
        family: "border",
        mutate: p => {
          p.cells.state[1] = 2;
          p.cultures.push({ i: 2, name: "Vela", values: [], development: 40, type: "Generic" });
          p.states.push({ i: 2, name: "Vela", fullName: "Vela Union", culture: 2, capital: 0, alert: 1 });
        }
      },
      {
        family: "anomaly",
        mutate: p => p.markers.push({ i: 1, type: "dungeons", icon: "", x: 100, y: 100, cell: 0, name: "Wreck" })
      },
      {
        family: "deposits",
        mutate: p => {
          p.cells.good[0] = 13;
          p.states[1].alert = 3;
        }
      },
      { family: "creed", mutate: p => (p.religions[1].culture = 2) },
      {
        family: "lowTech",
        mutate: p => {
          p.cells.state[1] = 2;
          p.cultures.push({ i: 2, name: "Vela", values: [], development: 80, type: "Generic" });
          p.states.push({ i: 2, name: "Vela", fullName: "Vela Union", culture: 2, capital: 0, alert: 1 });
        }
      },
      {
        family: "shipyard",
        mutate: p => {
          p.burgs[1].port = 1;
        }
      },
      {
        family: "junction",
        mutate: p => {
          p.cells.routes[0] = { 1: 1, 2: 1, 3: 1 };
        }
      },
      {
        family: "deadEnd",
        mutate: p => {
          p.cells.routes[0] = { 1: 1 };
        }
      },
      {
        family: "province",
        mutate: p => {
          p.provinces[1].formName = "Colony";
        }
      },
      { family: "fallback", mutate: () => {} }
    ];

    for (const { family, mutate } of cases) {
      const p = makePack();
      p.cells.state[1] = 1; // keep the base neighbour in the same empire
      mutate(p);
      stubPack(p);
      expect({ family, actual: buildDossier(1, 0)?.hook.family }).toEqual({ family, actual: family });
    }
  });

  it("keeps the dossier above the divider and the GM's note below it", () => {
    const p = stubPack(makePack());
    p.burgs[1].note = "My own note.";

    expect(keepDossier(1, 0)).toBe(true);
    const note = p.burgs[1].note!;
    expect(note.startsWith(DOSSIER_MARKER)).toBe(true);
    expect(note).toContain(`${DOSSIER_DIVIDER}My own note.`);
    expect(keptDossier(1)).toContain("Empire:");
  });

  it("rerolls only the part above the divider", () => {
    const p = stubPack(makePack());
    p.burgs[1].note = "Keep this line.";
    keepDossier(1, 0);
    const kept = keptDossier(1);
    p.burgs[1].note = `${p.burgs[1].note!.split(DOSSIER_DIVIDER)[0]}${DOSSIER_DIVIDER}Keep this line.${DOSSIER_DIVIDER}And this.`;

    rerollDossier(1);
    expect(keptDossier(1)).not.toBe(kept);
    expect(p.burgs[1].note).toContain(`${DOSSIER_DIVIDER}Keep this line.${DOSSIER_DIVIDER}And this.`);
  });

  it("stores nothing before Keep", () => {
    const p = stubPack(makePack());
    buildDossier(1, 0);
    rerollDossier(1);
    expect(p.burgs[1].note).toBeUndefined();
  });

  it("returns nothing for a removed system", () => {
    const p = stubPack(makePack());
    p.burgs[1].removed = true;
    expect(buildDossier(1, 0)).toBeNull();
    expect(dossierSalt(1)).toBeGreaterThanOrEqual(0);
  });
});
