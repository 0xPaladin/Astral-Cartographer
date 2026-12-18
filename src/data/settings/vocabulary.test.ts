import { describe, expect, it } from "vitest";
import { DEVELOPMENTS_BY_ID } from "@/data/developments";
import { STRUCTURES } from "@/data/kingmaker-structures";
import {
  PF_BUILDINGS_CATALOG,
  PF_MANAGERS_CATALOG,
  PF_ORGANIZATIONS_CATALOG,
  PF_ROOMS_CATALOG,
  PF_TEAMS_CATALOG
} from "@/data/pathfinder-downtime";
import { CORE_VOCABULARY } from "./core-sci-fi";
import { getSettingPack, resolveTerms, SETTING_PACKS, SYSTEM_SETTING_PACKS } from "./index";
import { formatStructureTargets } from "./structure-display";
import {
  buildingName,
  capitalShortLabel,
  developmentName,
  factionArchetypeLabel,
  factionAssetLabel,
  factionCategoryLabel,
  heroArchetypeLabel,
  managerName,
  organizationName,
  roleName,
  scaleLabel,
  teamName,
  vehicleKindLabel
} from "./terms";

describe("setting vocabulary", () => {
  it("relabels the tone-specific catalog entries in the core", () => {
    const terms = resolveTerms("astralTrek");
    expect(terms.structures.magicalStreetlamps).toBe("Sensor Grid");
    expect(terms.structures.sewerSystem).toBe("Life Support");
    expect(terms.structures.castle).toBe("Citadel");
    expect(terms.structures.academy).toBe("Academy"); // generic names keep the catalog's
    expect(terms.activities.supernaturalSolution).toBe("Psionic Solution");
    expect(terms.activities.prognostication).toBe("Forecasting");
    expect(terms.events.undeadUprising).toBe("Servitor Uprising");
    expect(terms.events.goblinBacklash).toBe("Feral Backlash");
    expect(terms.teams.mage).toBe("Psion");
    expect(terms.governments.thaumocracy).toBe("Technocracy");
    expect(terms.roles.magister).toBe("Psionic Advisor");
    expect(terms.rooms.scriptorium).toBe("Data Archive");
    expect(terms.virtues.chaste).toBe("disciplined");
    expect(factionCategoryLabel("adventuring", "astralTrek")).toBe("Expeditionary");
    expect(factionArchetypeLabel("merchant_consortium", "Grand Merchant Consortium", "astralTrek")).toBe(
      "Grand Trade Consortium"
    );
    expect(factionAssetLabel("trade_depot", "Trade Depot", "astralTrek")).toBe("Orbital Depot");
    expect(heroArchetypeLabel("warlock", "Warlock", "astralTrek")).toBe("Psion");
    expect(roleName("general", "General", "astralTrek")).toBe("Admiral");
    expect(organizationName("thieves_guild", "Thieves' Guild", "astralTrek")).toBe("Syndicate");
    expect(buildingName("tavern", "Tavern", "astralTrek")).toBe("Mess Lounge");
    expect(buildingName("smithy", "Smithy", "grimdark")).toBe("Manufactorum");
    expect(managerName("smuggler", "Smuggler", "astralTrek")).toBe("Fixer");
    expect(teamName("soldiers", "Soldiers", "grimdark")).toBe("Sector Militia");
    expect(vehicleKindLabel("ship", "Ship", "grimdark")).toBe("Void-Ship");
    expect(scaleLabel("buildings_100", "Buildings", "astralTrek")).toBe("Compounds");
    expect(scaleLabel("buildings_1000", "Buildings", "astralTrek")).toBe("Installations");
    expect(scaleLabel("rooms_10000", "Rooms", "astralTrek")).toBe("Districts");
    expect(capitalShortLabel("magic", "fantasy")).toBe("M");
    expect(capitalShortLabel("magic", "astralTrek")).toBe("Ps");
    expect(capitalShortLabel("influence", "astralImperium")).toBe("Pt");
    expect(capitalShortLabel("magic", "cosmicSupers")).toBe("C");
  });

  it("resolves the Cosmic Supers register", () => {
    const supers = resolveTerms("cosmicSupers");
    expect(supers.roles.ruler).toBe("Prime");
    expect(supers.roles.general).toBe("Warlord");
    expect(supers.skills.magic).toBe("Power Mastery");
    expect(supers.capitals.magic).toBe("Cosmic Power");
    expect(supers.governments.despotism).toBe("Conqueror's Dominion");
    expect(supers.structures.castle).toBe("Hero Citadel");
    expect(supers.structures.militaryAcademy).toBe("Academy of Powers");
    expect(supers.events.monsterActivity).toBe("Kaiju Incursion");
    expect(supers.teams.mage).toBe("Adept");
    expect(supers.organizations.vagabonds).toBe("Ravagers");
    expect(supers.cultureTypes.Hunting).toBe("Rimworld");
    expect(supers.virtues.chaste).toBe("selfless");
    expect(factionCategoryLabel("adventuring", "cosmicSupers")).toBe("Heroic");
    expect(factionArchetypeLabel("adventurer_guild", "Adventurers' Guild", "cosmicSupers")).toBe("Hero League");
    expect(factionArchetypeLabel("dread_host", "Dread Host", "cosmicSupers")).toBe("World-Devourer's Horde");
    expect(heroArchetypeLabel("warden", "Warden", "cosmicSupers")).toBe("Paragon");
    expect(heroArchetypeLabel("warlock", "Warlock", "cosmicSupers")).toBe("Mystic");
    expect(roleName("general", "General", "cosmicSupers")).toBe("Warlord");
    expect(vehicleKindLabel("ship", "Ship", "cosmicSupers")).toBe("Starship");
  });

  it("keeps every core and pack downtime relabel inside the Pathfinder catalog key spaces", () => {
    const packs = [...Object.values(SETTING_PACKS), ...Object.values(SYSTEM_SETTING_PACKS)].filter(p => p.sciFi);
    for (const pack of packs) {
      const resolved = resolveTerms(pack.id);
      for (const id of Object.keys(resolved.teams)) expect(PF_TEAMS_CATALOG[id]).toBeDefined();
      for (const id of Object.keys(resolved.organizations)) expect(PF_ORGANIZATIONS_CATALOG[id]).toBeDefined();
      for (const id of Object.keys(resolved.rooms)) expect(PF_ROOMS_CATALOG[id]).toBeDefined();
      for (const id of Object.keys(resolved.buildings)) expect(PF_BUILDINGS_CATALOG[id]).toBeDefined();
      for (const id of Object.keys(resolved.managers)) expect(PF_MANAGERS_CATALOG[id]).toBeDefined();
    }
    expect(Object.keys(CORE_VOCABULARY.vehicleKinds).sort()).toEqual(["caravan", "caravans", "ship", "ships"]);
  });

  it("covers every settlement structure in the sci-fi core", () => {
    const ids = STRUCTURES.map(structure => structure.id).sort();
    const terms = resolveTerms("astralTrek");
    expect(Object.keys(terms.structures).sort()).toEqual(ids);
    for (const structure of STRUCTURES) expect(terms.structures[structure.id]).toBeTruthy();

    for (const pack of [...Object.values(SETTING_PACKS), ...Object.values(SYSTEM_SETTING_PACKS)].filter(p => p.sciFi)) {
      for (const id of Object.keys(pack.vocabulary.structures ?? {})) expect(ids).toContain(id);
    }
  });

  it("keeps fantasy structure names and effects out of the astral register", () => {
    const fantasy =
      /\b(castle|cathedral|tavern|temple|thieves|palace|noble villa|shrine|menagerie|opera house|sacred grove|magical|arcane|divine|primal|alchemical|mansion|orphanage|cemetery|jail|keep|inn)\b/i;
    const terms = resolveTerms("astralTrek");
    for (const structure of STRUCTURES) {
      expect(terms.structures[structure.id]).not.toMatch(fantasy);
      expect(structure.effects).not.toMatch(fantasy);
    }
  });

  it("resolves development names through the pack, core, linked structure and catalog fallback", () => {
    expect(developmentName("smithy", undefined, "astralTrek")).toBe("Machine Shop");
    expect(developmentName("tannery", undefined, "astralTrek")).toBe("Synthetics Plant");
    expect(developmentName("smithy", undefined, "grimdark")).toBe("Manufactorum");
    expect(developmentName("tannery", undefined, "grimdark")).toBe("Corp-Rendering Vat");
    expect(developmentName("smithy", undefined, "fantasy")).toBe("Smithy");
    expect(developmentName("tannery", undefined, "fantasy")).toBe("Tannery");

    expect(developmentName("spaceport", undefined, "astralTrek")).toBe("Spaceport");
    expect(developmentName("spaceport", undefined, "fantasy")).toBe("Spaceport");
    expect(developmentName("researchOutpost", undefined, "astralTrek")).toBe("Research Outpost");
    expect(developmentName("refinery", undefined, "astralTrek")).toBe("Refinery");
    expect(developmentName("habitatCluster", undefined, "astralTrek")).toBe("Habitat Cluster");

    // Pack structure overrides flow through when the development has no explicit word.
    expect(developmentName("hospital", undefined, "astralTrek")).toBe("Medical Center");
    expect(developmentName("hospital", undefined, "grimdark")).toBe("Surgeon's Bay");
    expect(developmentName("shrine", undefined, "astralTrek")).toBe("Memorial Beacon");

    for (const id of Object.keys(CORE_VOCABULARY.developments)) expect(DEVELOPMENTS_BY_ID[id]).toBeDefined();
  });

  it("formats structure bonus targets without changing the catalog strings", () => {
    expect(formatStructureTargets("Quell Unrest (Magic); Hire Adventurers", "astralTrek")).toBe(
      "Quell Unrest (Psionics); Hire Specialists"
    );
    expect(formatStructureTargets("Rest and Relax (Scholarship)", "astralTrek")).toBe("Rest and Relax (Scholarship)");
    expect(formatStructureTargets("Establish Work Site (mine)", "astralTrek")).toBe("Establish Work Site (mine)");
    expect(formatStructureTargets("Quell Unrest (Magic)", "fantasy")).toBe("Quell Unrest (Magic)");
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
      "astralTrek",
      "cosmicSupers",
      "fantasy",
      "grimdark",
      "verse"
    ]);
    expect(getSettingPack("astralTrek").label).toBe("Astral Trek");
    expect(getSettingPack("cosmicSupers").label).toBe("Cosmic Supers");
  });
});
