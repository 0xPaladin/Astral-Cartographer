import type { SettingPack } from "./types";

/** Feudal hive worlds, gothic crusaders and machine cults. */
export const GRIMDARK_PACK: SettingPack = {
  id: "grimdark",
  label: "Grimdark",
  sciFi: true,
  cultureSet: "grimdark",
  nameBases: ["GRMCO", "GRMGO", "GRMIR", "GRMCH", "GRMVE", "GRMCS", "GRMGS", "GRMSW", "GRMRN", "GRMCA"],
  vocabulary: {
    skills: { magic: "Warp" },
    capitals: { magic: "Warp" },
    roles: {
      ruler: "Lord Commander",
      general: "Warmaster",
      prophet: "Confessor",
      adventurer: "Free Charterer",
      agent: "Inquisitor"
    },
    structures: {
      barracks: "Home Guard Barracks",
      castle: "Fortress Citadel",
      cathedral: "Grand Basilica",
      foundry: "Forge Complex",
      guildhall: "Guild Manufactory",
      hospital: "Surgeon's Bay",
      jail: "Penal Block",
      palace: "Governor's Bastion",
      tavernDive: "Dockside Taproom",
      temple: "Creed Shrine",
      townHall: "Prefecture Hall"
    },
    teams: {
      mage: "Sanctioned Psyker",
      priest: "Confessor",
      soldiers: "Sector Militia",
      elite_soldiers: "Storm-Guard Squad",
      scofflaws: "Hive Gangers"
    },
    organizations: {
      artisans_guild: "Forge-Cult Factorum",
      cabal: "Psyker Schola",
      cult: "Heretic Cult",
      thieves_guild: "Underhive Cartel"
    },
    rooms: {
      clockwork_shop: "Cogitator Shrine",
      forge: "Manufactorum Floor",
      summoning_chamber: "Warp Sanctum"
    },
    buildings: {
      cathedral: "High Basilica",
      hospital: "Chirurgeon Bay",
      smithy: "Manufactorum",
      tannery: "Corp-Rendering Vat",
      tavern: "Underhive Taproom",
      temple: "Creed Shrine",
      sailing_ship: "Chartist Vessel",
      warship: "Void-Frigate"
    },
    managers: {
      abbot: "Confessor-Abbot",
      guildmaster_artisans: "Magos-Fabricator",
      innkeeper: "Tap-Boss"
    },
    vehicleKinds: { ship: "Void-Ship", ships: "Void-Ships", caravan: "Crawler Convoy", caravans: "Crawler Convoys" },
    factionArchetypes: {
      merchant_consortium: "Free Charter Dynasty",
      holy_order: "Crusade Chapter",
      heretical_cult: "Ruinous Cult",
      arcane_college: "Forge-Cult Conclave",
      megacorp: "Forge Combine",
      trade_league: "Chartist Syndicate",
      research_institute: "Schola Institute",
      intelligence_agency: "Inquisition Directorate",
      labor_combine: "Hive Labor Combine",
      media_network: "Ministry of Truth",
      colonial_company: "Colonization Charter",
      ai_collective: "Abominable Intelligence",
      xeno_order: "Xenos Cult",
      ai_order: "Cogitator Cult"
    },
    heroArchetypes: {
      priest: "Confessor",
      warlock: "Sanctioned Psyker",
      freeblade: "Free Charterer"
    }
  },
  goods: {},
  commodityFor: {},
  economy: "command",
  systemPopulation: { peopleAtOne: 60_000_000, exponent: 2, corePoints: 6 },
  development: { min: 24, max: 90, baseline: 48, spread: 14, feral: { min: 3, max: 20 } },
  organizations: {
    packages: {
      megacorp: { name: "Forge Combine" },
      trade_league: { name: "Chartist Syndicate" },
      research_institute: { name: "Schola Institute" },
      intelligence_agency: { name: "Inquisition Directorate" },
      labor_combine: { name: "Hive Labor Combine" },
      media_network: { name: "Ministry of Truth" },
      colonial_company: { name: "Colonization Charter" },
      ai_collective: { name: "Abominable Intelligence" },
      xeno_order: { name: "Xenos Cult" },
      ai_order: { name: "Cogitator Cult" }
    },
    archetypes: {
      forge_cult: {
        id: "forge_cult",
        name: "Forge-Cult",
        category: "religious",
        defaultAllegiance: "autonomous",
        defaultExpansionScope: "culture",
        defaultScale: 100,
        defaultAlignment: "lawful",
        icon: "⚙️",
        description: "Machine-worshipping manufactorum cult guarding ancient fabrication secrets.",
        startingPackageId: "ai_order",
        namePatterns: ["Forge of {name}", "{name} Cogitator Cult"]
      }
    },
    defaults: {
      ai_collective: { icon: "💀" }
    },
    namePatterns: {
      megacorp: ["{name} Forge-Combine", "{name} Manufactorum"],
      forge_cult: ["Forge of {name}", "{name} Cogitator Cult"]
    }
  }
};
