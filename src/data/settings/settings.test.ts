import { describe, expect, it } from "vitest";
import { CULTURE_SETS } from "@/data/culture-sets";
import { ASTRAL_BASE_IDS } from "@/data/name-bases";
import { CORE_VOCABULARY } from "./core-sci-fi";
import { getSettingPack, resolveDossier, resolveTerms, SETTING_PACKS } from "./index";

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
});
