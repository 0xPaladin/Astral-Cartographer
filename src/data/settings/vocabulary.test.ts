import { describe, expect, it } from "vitest";
import { CORE_VOCABULARY } from "./core-sci-fi";
import { getSettingPack, resolveTerms, SETTING_PACKS } from "./index";

describe("setting vocabulary", () => {
  it("relabels the tone-specific catalog entries in the core", () => {
    const terms = resolveTerms("astralTrek");
    expect(terms.structures.magicalStreetlamps).toBe("Sensor Grid");
    expect(terms.structures.sewerSystem).toBe("Life Support");
    expect(terms.structures.academy).toBeUndefined(); // generic names keep the catalog's
    expect(terms.activities.supernaturalSolution).toBe("Psionic Solution");
    expect(terms.activities.prognostication).toBe("Forecasting");
    expect(terms.events.undeadUprising).toBe("Servitor Uprising");
    expect(terms.events.goblinBacklash).toBe("Feral Backlash");
    expect(terms.teams.mage).toBe("Psion");
    expect(terms.governments.thaumocracy).toBe("Technocracy");
    expect(terms.roles.magister).toBe("Psionic Advisor");
    expect(terms.rooms.scriptorium).toBe("Data Archive");
    expect(terms.virtues.chaste).toBe("disciplined");
  });

  it("keeps every core relabel inside its group's key space", () => {
    // the core tables must only rename entries the catalogs actually define
    expect(Object.keys(CORE_VOCABULARY.commodities).sort()).toEqual(["food", "lumber", "luxuries", "ore", "stone"]);
    for (const skill of Object.keys(CORE_VOCABULARY.skills)) {
      expect(CORE_VOCABULARY.skills[skill]).toBeTruthy();
    }
  });

  it("ships every pack in the Create-panel registry", () => {
    expect(Object.keys(SETTING_PACKS).sort()).toEqual([
      "astralImperium",
      "astralRelay",
      "astralTrek",
      "fantasy",
      "grimdark",
      "verse"
    ]);
    expect(getSettingPack("astralTrek").label).toBe("Astral Trek");
  });
});
