import { describe, expect, it, vi } from "vitest";
import { ASTRAL_GOODS_DATA } from "@/data/astral-goods";
import { CULTURE_SETS } from "@/data/culture-sets";
import { ASTRAL_ERAS, DEFAULT_ERAS } from "@/data/development";
import { ASTRAL_BASE_IDS } from "@/data/name-bases";
import { CORE_VOCABULARY } from "./core-sci-fi";
import {
  applySettingGoods,
  clampToFeralDevelopment,
  clampToSettingDevelopment,
  getSettingBaseline,
  getSettingDevelopment,
  getSettingEconomy,
  getSettingEras,
  getSettingPack,
  resolveTerms,
  SETTING_PACKS,
  SYSTEM_SETTING_PACKS
} from "./index";

describe("setting packs", () => {
  it("keeps ids unique and points every pack at real content", () => {
    const packs = Object.values(SETTING_PACKS);
    expect(new Set(packs.map(pack => pack.id)).size).toBe(packs.length);
    for (const pack of packs) {
      expect(pack.label.length).toBeGreaterThan(0);
      if (pack.cultureSet) expect(CULTURE_SETS[pack.cultureSet]).toBeTruthy();
      for (const base of pack.nameBases) expect(ASTRAL_BASE_IDS.has(base)).toBe(true);
    }
    expect(SETTING_PACKS.fantasy.sciFi).toBe(false);
    expect(SETTING_PACKS.astralTrek.cultureSet).toBe("astralTrek");
    expect(SETTING_PACKS.cosmicSupers.cultureSet).toBe("cosmicSupers");
  });

  it("gives each setting an economy default", () => {
    expect(getSettingEconomy("fantasy")).toBe("market");
    expect(getSettingEconomy("swordAndPlanet")).toBe("market");
    expect(getSettingEconomy("nearFuture")).toBe("market");
    expect(getSettingEconomy("astralTrek")).toBe("mixed");
    expect(getSettingEconomy("verse")).toBe("mixed");
    expect(getSettingEconomy("cosmicSupers")).toBe("mixed");
    expect(getSettingEconomy("astralImperium")).toBe("command");
    expect(getSettingEconomy("grimdark")).toBe("command");
    expect(getSettingEconomy(undefined)).toBe("market");
  });

  it("falls back to the fantasy pack for an unknown or absent id", () => {
    expect(getSettingPack("nope").id).toBe("fantasy");
    expect(getSettingPack(undefined).id).toBe("fantasy");
  });

  it("resolves the fantasy pack to catalog defaults", () => {
    const terms = resolveTerms("fantasy");
    expect(terms.skills).toEqual({});
    expect(terms.commodities).toEqual({});
  });

  it("resolves the shared core for a sci-fi pack, and the pack's words over it", () => {
    const trek = resolveTerms("astralTrek");
    expect(trek.skills.magic).toBe(CORE_VOCABULARY.skills.magic);
    expect(trek.commodities.food).toBe("Food");

    const grimdark = resolveTerms("grimdark");
    expect(grimdark.skills.magic).toBe("Warp");
    expect(grimdark.capitals.magic).toBe("Warp");
    expect(grimdark.commodities.food).toBe("Food");
  });

  it("resolves the Verse and Imperium registers", () => {
    expect(resolveTerms("verse").roles.ruler).toBe("Sovereign");
    expect(resolveTerms("verse").roles.general).toBe("Archon");
    expect(resolveTerms("verse").skills.magic).toBe("Esoteric");
    expect(resolveTerms("verse").capitals.magic).toBe("Essence");
    expect(resolveTerms("verse").governments.thaumocracy).toBe("Esoteric Directorate");

    expect(resolveTerms("astralImperium").roles.ruler).toBe("Sovereign");
    expect(resolveTerms("astralImperium").capitals.influence).toBe("Patronage");
  });

  it("gives every sci-fi setting its own system-population scale", () => {
    expect(getSettingPack("astralTrek").systemPopulation).toEqual({
      peopleAtOne: 20_000_000,
      exponent: 2,
      corePoints: 10
    });
    expect(getSettingPack("astralImperium").systemPopulation).toEqual({
      peopleAtOne: 40_000_000,
      exponent: 2,
      corePoints: 8
    });
    expect(getSettingPack("verse").systemPopulation).toEqual({ peopleAtOne: 100_000_000, exponent: 2, corePoints: 8 });
    expect(getSettingPack("grimdark").systemPopulation).toEqual({
      peopleAtOne: 60_000_000,
      exponent: 2,
      corePoints: 6
    });
    expect(getSettingPack("cosmicSupers").systemPopulation).toEqual({
      peopleAtOne: 20_000_000,
      exponent: 2,
      corePoints: 4
    });
    expect(getSettingPack("fantasy").systemPopulation).toBeUndefined();
  });

  it("gives every sci-fi setting a valid development band and a real era ladder", () => {
    for (const pack of [...Object.values(SETTING_PACKS), ...Object.values(SYSTEM_SETTING_PACKS)]) {
      const band = pack.development;
      if (!band) {
        expect(pack.sciFi).toBe(false);
        continue;
      }
      expect(band.min).toBeGreaterThanOrEqual(1);
      expect(band.min).toBeLessThanOrEqual(band.baseline);
      expect(band.baseline).toBeLessThanOrEqual(band.max);
      expect(band.max).toBeLessThanOrEqual(100);
      if (band.feral) {
        expect(band.feral.min).toBeGreaterThanOrEqual(0);
        expect(band.feral.min).toBeLessThan(band.feral.max);
        expect(band.feral.max).toBeLessThan(band.min);
      }
    }

    expect(getSettingPack("nearFuture").id).toBe("nearFuture");
    expect(getSettingPack("swordAndPlanet").id).toBe("swordAndPlanet");
    expect(getSettingEras("swordAndPlanet").map(era => era.name)).toContain("Canal Dynasties");

    expect(getSettingDevelopment("fantasy")).toBeUndefined();
    expect(getSettingEras("astralTrek")).toEqual([...ASTRAL_ERAS]);
    expect(getSettingEras("fantasy")).toEqual([...DEFAULT_ERAS]);
    expect(getSettingEras("astralTrek").map(era => era.name)).toContain("Interstellar (TL4)");
    expect(getSettingEras("cosmicSupers").map(era => era.name)).toContain("Atomic Age of Capes (TL3)");
  });

  it("clamps a level to the setting's culture and feral bands", () => {
    expect(clampToSettingDevelopment("astralTrek", 20)).toBe(44);
    expect(clampToSettingDevelopment("astralTrek", 120)).toBe(100);
    expect(clampToSettingDevelopment("cosmicSupers", 10)).toBe(30);
    expect(clampToSettingDevelopment("fantasy", 20)).toBe(20);
    expect(clampToFeralDevelopment("astralTrek", 90)).toBe(30);
    expect(clampToFeralDevelopment("cosmicSupers", 90)).toBe(28);
    expect(clampToFeralDevelopment("fantasy", 90)).toBe(90);
    expect(getSettingBaseline("astralTrek")).toBe(72);
    expect(getSettingBaseline("cosmicSupers")).toBe(64);
    expect(getSettingBaseline("fantasy")).toBe(33);
  });

  it("applies each pack's goods renames to the generic catalogue", () => {
    const renameFor = (setting: string) => {
      vi.stubGlobal("options", { generation: { setting } });
      const goods = applySettingGoods(structuredClone(ASTRAL_GOODS_DATA));
      return goods.map(good => good.name);
    };
    try {
      expect(renameFor("verse")).toContain("Immortality Treatment");
      expect(renameFor("verse")).toContain("Esoteric Circuitry & VI Cores");
      expect(renameFor("astralImperium")).toContain("Regenerative Treatment");
      expect(renameFor("fantasy")).toContain("Immortality Tech");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("gives every sci-fi pack a markers profile with valid non-negative multipliers while leaving fantasy classic", () => {
    expect(getSettingPack("fantasy").markers).toBeUndefined();
    const scifiPacks = [...Object.values(SETTING_PACKS), ...Object.values(SYSTEM_SETTING_PACKS)].filter(p => p.sciFi);
    for (const pack of scifiPacks) {
      expect(pack.markers, pack.id).toBeDefined();
      for (const [type, ov] of Object.entries(pack.markers?.types ?? {})) {
        if (ov.multiplier !== undefined) {
          expect(ov.multiplier, `${pack.id}:${type}`).toBeGreaterThanOrEqual(0);
        }
      }
    }
    expect(getSettingPack("grimdark").markers?.types?.["warp-storm"]?.multiplier).toBeGreaterThan(1);
    expect(getSettingPack("nearFuture").markers?.types?.["warp-storm"]?.multiplier).toBe(0);
    expect(getSettingPack("astralTrek").markers?.types?.["listening-array"]?.reading).toBe("Subspace Array");
    expect(getSettingPack("swordAndPlanet").markers?.types?.ruins?.reading).toBe("Elder Citadel");
    expect(getSettingPack("cosmicSupers").markers?.types?.["listening-array"]?.reading).toBe("Watch Beacon");
    expect(getSettingPack("cosmicSupers").markers?.types?.dungeons?.reading).toBe("Supervillain Lair");
    expect(getSettingPack("cosmicSupers").markers?.types?.["hill-monsters"]?.multiplier).toBe(0);
    expect(getSettingPack("cosmicSupers").markers?.families?.phenomena?.leads?.length).toBeGreaterThan(0);
  });

  it("gives only Cosmic Supers a power-tier axis", () => {
    const powered = [...Object.values(SETTING_PACKS), ...Object.values(SYSTEM_SETTING_PACKS)].filter(
      pack => pack.powers?.weights?.length
    );
    expect(powered.map(pack => pack.id)).toEqual(["cosmicSupers"]);
    expect(getSettingPack("cosmicSupers").powers?.weights).toEqual([55, 25, 12, 5, 2, 0.9, 0.1]);
    expect(getSettingPack("fantasy").powers).toBeUndefined();
    expect(getSettingPack("astralTrek").powers).toBeUndefined();
  });
});
