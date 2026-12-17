import { afterEach, describe, expect, it } from "vitest";
import { SETTING_PACKS } from "@/data/settings";
import {
  CHAMPION_BLOCK_QUANTITY,
  championUnitTypeId,
  championUnitTypes,
  characterPowerMult,
  characterPowerSummary,
  clampPowerTier,
  effectivePowerTier,
  ensurePowerTier,
  MAX_POWER_MULTIPLIER,
  POWER_TIERS,
  powerTierLabel,
  powerTierMax,
  powerTierReadsAs,
  rollPowerTier,
  rollRelicGrantTier,
  tierPower,
  tierPowerOf
} from "./character-powers";

function useSetting(setting: string | undefined): void {
  globalThis.options = { generation: { setting } } as unknown as typeof options;
}

describe("character power tiers", () => {
  afterEach(() => {
    useSetting("fantasy");
  });

  it("ships a seven-rung ladder with monotonic battle power", () => {
    expect(POWER_TIERS.map(tier => tier.level)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(tierPower(0, "cosmicSupers")).toBe(0);
    for (let level = 1; level < POWER_TIERS.length; level++) {
      expect(tierPower(level, "cosmicSupers")).toBeGreaterThan(tierPower(level - 1, "cosmicSupers"));
    }
    expect(tierPower(5, "cosmicSupers")).toBe(60_000);
    expect(tierPower(6, "cosmicSupers")).toBe(400_000);
    expect(tierPower(-2, "cosmicSupers")).toBe(0);
    expect(tierPowerOf({ powerTier: 3 }, "cosmicSupers")).toBe(1_500);
    expect(tierPowerOf({}, "cosmicSupers")).toBe(0);
  });

  it("resolves labels and reads-as lines from the shared table", () => {
    expect(powerTierLabel(3, "cosmicSupers")).toBe("Planetary");
    expect(powerTierLabel(5, "cosmicSupers")).toBe("Cosmic");
    expect(powerTierReadsAs(5)).toContain("outweighs a fleet");
    expect(powerTierReadsAs(1)).toBe("a platoon");
  });

  it("only unlocks the ladder for packs that define powers", () => {
    expect(powerTierMax("cosmicSupers")).toBe(6);
    expect(powerTierMax("fantasy")).toBe(0);
    expect(powerTierMax("astralTrek")).toBe(0);
    expect(clampPowerTier(9, "cosmicSupers")).toBe(6);
    expect(clampPowerTier(9, "fantasy")).toBe(0);
  });

  it("honours pack label, weight and power overrides", () => {
    const pack = SETTING_PACKS.cosmicSupers;
    const previous = pack.powers;
    pack.powers = { labels: ["Mortal", "Gifted", "Titan"], weights: [1, 1, 1], power: [0, 100, 1_000] };
    try {
      expect(powerTierMax("cosmicSupers")).toBe(2);
      expect(powerTierLabel(1, "cosmicSupers")).toBe("Gifted");
      expect(tierPower(2, "cosmicSupers")).toBe(1_000);
      expect(clampPowerTier(5, "cosmicSupers")).toBe(2);
    } finally {
      pack.powers = previous;
    }
  });

  it("rolls deterministically from the figure seed and returns nothing without powers", () => {
    expect(rollPowerTier("seed-a", "cosmicSupers")).toBe(rollPowerTier("seed-a", "cosmicSupers"));
    expect(rollPowerTier("seed-a", "fantasy")).toBeUndefined();
    expect(rollPowerTier("seed-a", "astralTrek")).toBeUndefined();
  });

  it("follows the rarity curve over many seeds", () => {
    const counts = new Array(POWER_TIERS.length).fill(0);
    const samples = 20_000;
    for (let i = 0; i < samples; i++) {
      const tier = rollPowerTier(`rarity-${i}`, "cosmicSupers")!;
      expect(tier).toBeGreaterThanOrEqual(0);
      expect(tier).toBeLessThanOrEqual(6);
      counts[tier] += 1;
    }
    expect(counts[0] / samples).toBeGreaterThan(0.5);
    expect(counts[0] / samples).toBeLessThan(0.6);
    expect(counts[1] / samples).toBeGreaterThan(0.22);
    expect(counts[1] / samples).toBeLessThan(0.28);
    expect(counts[5]).toBeGreaterThan(100);
    expect(counts[5]).toBeLessThan(300);
    expect(counts[6]).toBeGreaterThan(3);
    expect(counts[6]).toBeLessThan(40);
  });

  it("shifts villains one band up, clamped at the top", () => {
    for (let i = 0; i < 200; i++) {
      const base = rollPowerTier(`villain-${i}`, "cosmicSupers")!;
      const shifted = rollPowerTier(`villain-${i}`, "cosmicSupers", 1)!;
      expect(shifted).toBe(Math.min(base + 1, 6));
      expect(shifted).toBeGreaterThanOrEqual(1);
    }
  });

  it("caches a rolled tier via ensurePowerTier and never overwrites an existing one", () => {
    useSetting("cosmicSupers");
    const fresh: { i: number; seedKey?: string; powerTier?: number } = { i: 7, seedKey: "figure:7" };
    const rolled = ensurePowerTier(fresh);
    expect(rolled).toBeGreaterThanOrEqual(0);
    expect(fresh.powerTier).toBe(rolled);

    const locked = { i: 8, seedKey: "figure:8", powerTier: 4 };
    expect(ensurePowerTier(locked)).toBe(4);
    expect(locked.powerTier).toBe(4);

    const anon = { i: 9 };
    expect(ensurePowerTier(anon)).toBe(rollPowerTier("character:9", "cosmicSupers"));
  });

  it("leaves figures untouched when the setting has no powers", () => {
    useSetting("fantasy");
    const figure: { i: number; seedKey: string; powerTier?: number } = { i: 1, seedKey: "x" };
    expect(ensurePowerTier(figure)).toBe(0);
    expect(figure.powerTier).toBeUndefined();
  });

  it("ships one dual-domain champion unit type per tier", () => {
    const types = championUnitTypes();
    for (let tier = 0; tier <= 6; tier++) {
      const id = championUnitTypeId(tier);
      expect(id).toBe(`champion_t${tier}`);
      const type = types[id]!;
      expect(type.domain).toBe("dual");
      expect(type.quantity).toBe(CHAMPION_BLOCK_QUANTITY);
      expect(type.men).toBe(CHAMPION_BLOCK_QUANTITY);
    }
    for (let tier = 1; tier <= 6; tier++) {
      const prev = types[championUnitTypeId(tier - 1)]!;
      const current = types[championUnitTypeId(tier)]!;
      expect(current.attack + current.defense).toBeGreaterThan(prev.attack + prev.defense);
    }
    expect(championUnitTypeId(99)).toBe("champion_t6");
    expect(championUnitTypeId(-3)).toBe("champion_t0");
  });

  it("converts attached tiers into a clamped side multiplier", () => {
    expect(characterPowerMult([], 1_000, "cosmicSupers")).toBe(1);
    expect(characterPowerMult([{ powerTier: 3 }], 0, "cosmicSupers")).toBe(1);
    expect(characterPowerMult([{ powerTier: 0 }], 1_000, "cosmicSupers")).toBe(1);
    expect(characterPowerMult([{ powerTier: 3 }], 1_000, "cosmicSupers")).toBeCloseTo(2.5, 10);
    expect(characterPowerMult([{ powerTier: 4 }, { powerTier: 4 }], 10_000, "cosmicSupers")).toBeCloseTo(2.8, 10);
    expect(characterPowerMult([{ powerTier: 6 }], 100, "cosmicSupers")).toBe(MAX_POWER_MULTIPLIER);
    expect(characterPowerMult([{ powerTier: 6 }], 100, "fantasy")).toBe(1);
  });

  it("resolves a holder's effective tier from their relics", () => {
    const relics = [
      { grantsTier: 4, holder: { kind: "figure", id: 7 } },
      { grantsTier: 2, holder: { kind: "figure", id: 8 } },
      { grantsTier: 5, holder: { kind: "state", id: 7 } }
    ];
    expect(effectivePowerTier({ i: 7, powerTier: 1 }, relics)).toBe(4);
    expect(effectivePowerTier({ i: 8, powerTier: 3 }, relics)).toBe(3);
    expect(effectivePowerTier({ i: 9 }, relics)).toBe(0);
    expect(effectivePowerTier({ i: 7 }, relics)).toBe(4);
    expect(effectivePowerTier({ i: 7, powerTier: 2 })).toBe(2);
    expect(effectivePowerTier({ i: 7, powerTier: 6 }, relics)).toBe(6);
  });

  it("rolls tier-granting relics deterministically under a powers pack only", () => {
    expect(rollRelicGrantTier("relic:1", "fantasy")).toBeUndefined();
    expect(rollRelicGrantTier("relic:1", "cosmicSupers")).toBe(rollRelicGrantTier("relic:1", "cosmicSupers"));
    const counts = new Array(6).fill(0);
    let granted = 0;
    const samples = 20_000;
    for (let i = 0; i < samples; i++) {
      const tier = rollRelicGrantTier(`relic-${i}`, "cosmicSupers");
      if (tier === undefined) continue;
      granted += 1;
      expect(tier).toBeGreaterThanOrEqual(1);
      expect(tier).toBeLessThanOrEqual(6);
      counts[tier - 1] += 1;
    }
    expect(granted / samples).toBeGreaterThan(0.21);
    expect(granted / samples).toBeLessThan(0.29);
    expect(counts[0]).toBeGreaterThan(counts[1]);
    expect(counts[1]).toBeGreaterThan(counts[2]);
    expect(counts[4]).toBeLessThan(counts[3]);
    expect(counts[5]).toBeLessThan(counts[4]);
    expect(counts[5]).toBeGreaterThan(0);
  });

  it("marks relic-granted tiers in the battle summary", () => {
    const summary = characterPowerSummary(
      [{ i: 3, name: "Nerath", powerTier: 4, fromRelic: true }],
      10_000,
      "cosmicSupers"
    );
    expect(summary.entries[0]).toMatchObject({ figureId: 3, tier: 4, label: "Galactic", fromRelic: true });
    const plain = characterPowerSummary([{ i: 4, name: "Vex", powerTier: 2 }], 10_000, "cosmicSupers");
    expect("fromRelic" in plain.entries[0]).toBe(false);
  });

  it("summarises the per-character breakdown for the modifiers line", () => {
    const summary = characterPowerSummary(
      [
        { i: 1, name: "Admiral Vex", powerTier: 3 },
        { i: 2, name: "Bystander" }
      ],
      1_000,
      "cosmicSupers"
    );
    expect(summary.mult).toBeCloseTo(2.5, 10);
    expect(summary.entries).toEqual([
      { figureId: 1, name: "Admiral Vex", tier: 3, label: "Planetary", power: 1_500, bonus: 1.5 }
    ]);
    expect(characterPowerSummary([{ i: 1, powerTier: 3 }], 1_000, "fantasy")).toEqual({ mult: 1, entries: [] });
  });
});
