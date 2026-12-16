import { beforeEach, describe, expect, it } from "vitest";
import { noFinance } from "@/model/political/states-generator";
import type { Faction } from "@/types/factions";
import {
  defaultFactionCorruption,
  defaultFactionStability,
  effectiveFactionMode,
  factionCorruptionOf,
  factionPersonnelSeed,
  factionStabilityOf,
  isMartialCrew,
  nodeEconomyMode,
  seedNodeFactionPersonnel
} from "./living-faction-economy";

function faction(overrides: Partial<Faction> = {}): Faction {
  return {
    i: 1,
    name: "Test Org",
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
    influence: 50,
    hq: { cell: 5, burgId: 1, fortified: false, secrecy: 0 },
    outposts: [],
    stateRelations: {},
    factionRelations: {},
    agenda: null,
    seasonsActive: 0,
    color: "#000",
    removed: false,
    ...overrides
  } as Faction;
}

describe("living-faction-economy (PF1e Downtime defaults & host helpers)", () => {
  beforeEach(() => {
    globalThis.pack = {
      cells: { state: [0, 1, 1, 1, 1, 1] },
      burgs: [undefined, { i: 1, cell: 5, state: 1 }],
      states: [undefined, { i: 1, economy: { ...noFinance(), mode: "market" } }]
    } as unknown as typeof pack;
  });

  it("derives default corruption and stability and respects clamped user overrides", () => {
    const f = faction({ category: "underworld", alignment: "chaotic", allegiance: "clandestine" });
    expect(defaultFactionCorruption("underworld", "chaotic")).toBe(20);
    expect(defaultFactionStability("clandestine")).toBe(60);
    expect(factionCorruptionOf(f)).toBe(20);
    expect(factionStabilityOf(f)).toBe(60);

    f.corruption = 140;
    f.stability = -10;
    expect(factionCorruptionOf(f)).toBe(100);
    expect(factionStabilityOf(f)).toBe(0);

    f.corruption = 12;
    f.stability = 85;
    expect(factionCorruptionOf(f)).toBe(12);
    expect(factionStabilityOf(f)).toBe(85);
  });

  it("identifies martial crews and host economy mode", () => {
    expect(isMartialCrew("soldiers")).toBe(true);
    expect(isMartialCrew("guards")).toBe(true);
    expect(isMartialCrew("clerks")).toBe(false);

    const f = faction();
    expect(effectiveFactionMode(f)).toBe("market");
    expect(nodeEconomyMode(f.hq)).toBe("market");

    pack.states[1].economy = { ...noFinance(), mode: "command" };
    expect(effectiveFactionMode(f)).toBe("command");
    expect(nodeEconomyMode(f.hq)).toBe("command");
  });

  it("retains deterministic personnel seeding helpers for saves", () => {
    const seed = factionPersonnelSeed({ influence: 60 }, true, "martial", "dread_host");
    expect(seed).toEqual({ extraStaff: 18, extraGuards: 18 });
    const hq = faction().hq;
    seedNodeFactionPersonnel(hq, true, "commercial");
    expect(hq.personnel?.extraStaff).toBeGreaterThan(0);
  });
});
