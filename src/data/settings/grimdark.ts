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
    developments: {
      smithy: "Manufactorum",
      tannery: "Corp-Rendering Vat"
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
  },
  markers: {
    types: {
      "warp-storm": {
        multiplier: 2,
        icon: "🌀",
        reading: "Warp Riptide",
        names: ["{state} Empyrean Tempest", "Blight-Vortex {culture}", "Screaming Warp Rift"]
      },
      "quarantine-buoy": {
        multiplier: 1.9,
        icon: "💀",
        reading: "Exterminatus Buoy",
        names: ["Sanctified Purge Buoy", "{burg} Dead-World Cordon", "Blight-Seal Beacon"]
      },
      battlefields: {
        multiplier: 1.7,
        reading: "Crusade Wreck-Field",
        names: ["Crusade Field of {state}", "{culture} Iron-Grave", "Shattered Crusade Orbit"]
      },
      necropolises: {
        multiplier: 1.6,
        reading: "Reliquary Tomb",
        names: ["Saint-Crypt {burg}", "{religion} Ossuary Vault"]
      },
      "sleeper-ark": {
        multiplier: 1.5,
        reading: "Space Hulk",
        names: ["Drifting Hulk {culture}", "Cursed Ark-Maelstrom"]
      },
      statues: {
        multiplier: 1.5,
        reading: "Null Obelisk",
        names: ["Blackstone Pylon {culture}", "Silent Warp-Spire"]
      },
      "sacred-mountains": {
        multiplier: 1.4,
        reading: "Machine-Shrine",
        names: ["{religion} Cog-Shrine", "Iron Sanctum of {culture}"]
      },
      pirates: {
        multiplier: 1.5,
        reading: "Corsair Redoubt",
        names: ["Void-Reaver Rock", "{culture} Raider Lair"]
      },
      brigands: { multiplier: 1.4, reading: "Mutant Warband" },
      circuses: { multiplier: 0 },
      fairs: { multiplier: 0.3, reading: "Pennant Tithe-Market" },
      "hot-springs": { multiplier: 0.2, reading: "Chem-Vent" },
      inns: { multiplier: 0.4, reading: "Void-Cantina" }
    },
    families: {
      phenomena: {
        leads: [
          "The Empyrean bleeds raw madness across this sector.",
          "Vox-buoys howl a single litany before static drowns them."
        ],
        codas: [
          "Navigators weep blood if forced within half a system.",
          "Fleet orders stand: shoot any ship drifting out without Litany."
        ]
      },
      stations: {
        leads: [
          "Skull-turrets and orbital quarantine chains guard the approach.",
          "Servitor scribes log every pilgrim barge arriving in chains."
        ],
        codas: [
          "Failure of seal integrity invokes immediate orbital cleansing.",
          "Heretics and contraband alike burn in the outer incinerators."
        ]
      },
      derelicts: {
        leads: [
          "A fused Space Hulk lurches through realspace wrapped in warp-crust.",
          "Generations of shattered warships weld into one haunted hulk."
        ],
        codas: [
          "Reclaimers board for sacred archeotech and rarely return whole.",
          "Bulkheads echo with scrap-code and things older than the Imperium."
        ]
      },
      worlds: {
        leads: [
          "Incense and machine-oil choke the consecrated gantry.",
          "Votive lanterns ring an ancient cogitator altar."
        ],
        codas: [
          "Tech-priests chant maintenance hymns lest the seals fail.",
          "Petitioners pay in relic-metal and blood-oaths."
        ]
      }
    }
  }
};
