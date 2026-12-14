import type { SettingPack } from "./types";

/** Feudal hive worlds, gothic crusaders and machine cults. */
export const GRIMDARK_PACK: SettingPack = {
  id: "grimdark",
  label: "Grimdark",
  sciFi: true,
  cultureSet: "grimdark",
  nameBases: ["GRMCO", "GRMGO", "GRMIR", "GRMCH"],
  vocabulary: {
    skills: { magic: "Warp" },
    capitals: { magic: "Warp" },
    roles: {
      ruler: "Lord Commander",
      general: "Warmaster",
      prophet: "Confessor",
      adventurer: "Rogue Trader",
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
      soldiers: "PDF Troopers",
      elite_soldiers: "Tempestus Squad",
      scofflaws: "Hive Gangers"
    },
    organizations: {
      artisans_guild: "Mechanicum Factorum",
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
      cathedral: "Ecclesiarchy Basilica",
      hospital: "Chirurgeon Bay",
      smithy: "Manufactorum",
      tannery: "Corp-Rendering Vat",
      tavern: "Underhive Taproom",
      temple: "Ecclesiarchy Shrine",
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
      merchant_consortium: "Rogue Trader Dynasty",
      holy_order: "Crusade Chapter",
      heretical_cult: "Ruinous Cult",
      arcane_college: "Mechanicum Forge-Conclave"
    },
    heroArchetypes: {
      priest: "Confessor",
      warlock: "Sanctioned Psyker",
      freeblade: "Rogue Trader"
    }
  },
  goods: {},
  commodityFor: {},
  economy: "command",
  systemPopulation: { peopleAtOne: 3_000_000, exponent: 2, corePoints: 6 },
  development: { min: 24, max: 90, baseline: 48, spread: 14, feral: { min: 3, max: 20 } }
};
