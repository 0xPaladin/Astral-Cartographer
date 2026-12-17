import { describe, expect, it } from "vitest";
import type { PackedGraph } from "@/types/packed-graph";
import type { Scheme } from "@/types/schemes";
import { renderSchemeCard } from "./schemes-card";

function setup() {
  globalThis.pack = {
    states: [{ i: 0 }, { i: 1, name: "Terran Union" }],
    religions: [{ i: 0, name: "None" }],
    history: {
      figures: [{ i: 0 }, { i: 1, name: "Nerath", culture: 1, birth: 950, roles: [] }],
      relics: [
        {
          i: 1,
          name: "The Crown of Dawn",
          kind: "crown",
          at: { cell: 10 },
          grantsTier: 4,
          holder: { kind: "figure", id: 1 }
        },
        { i: 2, name: "The Quiet Orb", kind: "orb", at: { cell: 11 } }
      ]
    }
  } as unknown as PackedGraph;
}

function scheme(): Scheme {
  return {
    i: 1,
    goal: "divine_ascension",
    mastermind: { kind: "state", id: 1 },
    villainFigure: 1,
    template: "test",
    secrecy: 50,
    status: "active",
    startedYear: 990,
    steps: [
      { verb: "seize_relic", targets: [], status: "done", relicId: 1 },
      { verb: "seize_relic", targets: [], status: "active", relicId: 2 }
    ]
  } as Scheme;
}

describe("renderSchemeCard", () => {
  it("names the relic on a seize step and tags a granting one with its tier", () => {
    setup();
    const html = renderSchemeCard(scheme());
    expect(html).toContain("The Crown of Dawn (Galactic relic) — seized");
    expect(html).toContain("The Quiet Orb");
    expect(html).not.toContain("The Quiet Orb (");
  });
});
