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
  getSettingEras,
  getSettingPack,
  resolveDossier,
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

  it("resolves the shared dossier core for every pack", () => {
    const trek = resolveDossier("astralTrek");
    expect(trek.slots.place.length).toBeGreaterThan(0);
    expect(trek.hooks.shipyard.length).toBeGreaterThan(0);
    expect(trek.hookLabels.border).toBe("Border");
    expect(trek.worldTypes.capital).toBe("capital world");

    const fantasy = resolveDossier("fantasy");
    expect(fantasy.slots.people).toEqual(trek.slots.people);
  });

  it("resolves the Verse, Imperium and Relay registers", () => {
    expect(resolveTerms("verse").roles.ruler).toBe("Sovereign");
    expect(resolveTerms("verse").roles.general).toBe("Archon");
    expect(resolveTerms("verse").skills.magic).toBe("Esoteric");
    expect(resolveTerms("verse").capitals.magic).toBe("Essence");
    expect(resolveTerms("verse").governments.thaumocracy).toBe("Esoteric Directorate");
    expect(resolveDossier("verse").worldTypes.capital).toBe("throne world");
    expect(resolveDossier("verse").hookLabels.border).toBe("Frontier");

    expect(resolveTerms("astralImperium").roles.ruler).toBe("Sovereign");
    expect(resolveTerms("astralImperium").capitals.influence).toBe("Patronage");
    expect(resolveDossier("astralImperium").worldTypes.capital).toBe("subsector capital");

    expect(resolveTerms("astralRelay").capitals.magic).toBe("Biotics");
    expect(resolveTerms("astralRelay").skills.magic).toBe("Biotics");
    expect(resolveDossier("astralRelay").worldTypes.trade).toBe("relay hub");
  });

  it("gives every sci-fi setting its own system-population scale", () => {
    expect(getSettingPack("astralTrek").systemPopulation).toEqual({
      peopleAtOne: 1_000_000,
      exponent: 2,
      corePoints: 10
    });
    expect(getSettingPack("astralImperium").systemPopulation).toEqual({
      peopleAtOne: 2_000_000,
      exponent: 2,
      corePoints: 8
    });
    expect(getSettingPack("astralRelay").systemPopulation).toEqual({
      peopleAtOne: 500_000,
      exponent: 2,
      corePoints: 8
    });
    expect(getSettingPack("verse").systemPopulation).toEqual({ peopleAtOne: 5_000_000, exponent: 2, corePoints: 8 });
    expect(getSettingPack("grimdark").systemPopulation).toEqual({
      peopleAtOne: 3_000_000,
      exponent: 2,
      corePoints: 6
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
  });

  it("clamps a level to the setting's culture and feral bands", () => {
    expect(clampToSettingDevelopment("astralTrek", 20)).toBe(44);
    expect(clampToSettingDevelopment("astralTrek", 120)).toBe(100);
    expect(clampToSettingDevelopment("fantasy", 20)).toBe(20);
    expect(clampToFeralDevelopment("astralTrek", 90)).toBe(30);
    expect(clampToFeralDevelopment("fantasy", 90)).toBe(90);
    expect(getSettingBaseline("astralTrek")).toBe(72);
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
      expect(renameFor("astralRelay")).toContain("Gene-Mod Treatment");
      expect(renameFor("fantasy")).toContain("Longevity Treatment");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
