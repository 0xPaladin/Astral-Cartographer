import { COSMIC_SUPERS_ERAS } from "@/data/development";
import type { SettingPack } from "./types";

/** Cosmic Supers: a superhero sci-fi galaxy — power-born enclaves, peacekeeper corps and a scum-and-villainy Rim. */
export const COSMIC_SUPERS_PACK: SettingPack = {
  id: "cosmicSupers",
  label: "Cosmic Supers",
  sciFi: true,
  cultureSet: "cosmicSupers",
  nameBases: ["SUPCC", "SUPTE", "SUPCO", "SUPAS", "SUPGE", "SUPRV", "SUPPR", "SUPMP", "SUPMU", "SUPMY", "SUPSY"],
  vocabulary: {
    capitals: { magic: "Cosmic Power" },
    skills: { magic: "Power Mastery" },
    charters: {
      conquest: "War Writ",
      expansion: "Frontier Claim",
      exploration: "Star-Chart",
      grant: "Charter of Haven",
      open: "Free Pact"
    },
    governments: {
      despotism: "Conqueror's Dominion",
      feudalism: "Dynastic Holdings",
      oligarchy: "Elder Council",
      republic: "Free Worlds League",
      thaumocracy: "Gifted Theocracy",
      yeomanry: "Homesteader Clans"
    },
    roles: {
      ruler: "Prime",
      counselor: "Consul",
      general: "Warlord",
      prophet: "Oracle",
      rebel: "Renegade",
      adventurer: "Freebooter",
      agent: "Operative",
      magister: "Cosmic Advisor",
      emissary: "Emissary",
      treasurer: "Factor",
      viceroy: "World-Governor",
      warden: "Warden"
    },
    structures: {
      arcanistsTower: "Savant's Spire",
      castle: "Hero Citadel",
      cathedral: "Cosmic Cathedral",
      magicShop: "Relic Bazaar",
      militaryAcademy: "Academy of Powers",
      monument: "Heroes' Memorial",
      museum: "Heroes' Archive",
      tavernDive: "Rim Cantina",
      gladiatorialArena: "Grand Arena",
      thievesGuild: "Crime Syndicate",
      watchtower: "Watchtower"
    },
    activities: {
      hireAdventurers: "Recruit Freelancers",
      prognostication: "Precognition",
      supernaturalSolution: "Cosmic Intervention"
    },
    events: {
      goblinBacklash: "Rim Backlash",
      monsterActivity: "Kaiju Incursion",
      monsterHunt: "Bounty Hunt",
      undeadUprising: "Necro-Swarm Uprising"
    },
    teams: { mage: "Adept", priest: "Counselor" },
    organizations: {
      cult: "Cult Cell",
      thieves_guild: "Crime Syndicate",
      vagabonds: "Ravagers",
      ship_crew: "Starship Crew"
    },
    rooms: { magical_repository: "Power Archive", scrying_room: "Precognition Array" },
    buildings: {
      casters_tower: "Savant's Spire",
      magical_academy: "Academy of Powers",
      magic_shop: "Relic Bazaar"
    },
    managers: { underboss: "Crime Lord", lieutenant: "Field Commander" },
    vehicleKinds: { ship: "Starship", ships: "Starships" },
    cultureTypes: { Hunting: "Rimworld", Nomadic: "Starfarers" },
    virtues: { chaste: "selfless", temperate: "measured", zealous: "driven" },
    factionCategories: {
      commercial: "Corporate",
      adventuring: "Heroic",
      underworld: "Underworld",
      religious: "Cosmic Creed",
      political: "Political",
      martial: "Peacekeeping"
    },
    factionArchetypes: {
      adventurer_guild: "Hero League",
      ranger_wardens: "Peacekeeper Corps",
      holy_order: "Cosmic Church",
      heretical_cult: "Doomsday Cult",
      shadow_syndicate: "Galactic Underworld",
      mercenary_company: "Bounty Guild",
      dread_host: "World-Devourer's Horde",
      intelligence_agency: "Shadow Bureau",
      arcane_college: "Academy of Powers",
      xeno_order: "Watchers' Circle",
      noble_league: "Celestial Court",
      media_network: "Flashcast Network"
    },
    factionAssets: {
      chapter_lodge: "League Hall",
      ritual_sanctum: "Cosmic Sanctum",
      war_citadel: "Hero Bastion",
      alchemical_lab: "Power Lab"
    },
    heroArchetypes: {
      warden: "Paragon",
      ranger: "Star Ranger",
      scholar: "Savant",
      priest: "Luminary",
      shadow: "Vigilante",
      factor: "Fixer",
      envoy: "Emissary",
      alchemist: "Gadgeteer",
      warlock: "Mystic",
      freeblade: "Freebooter"
    }
  },
  goods: {},
  commodityFor: {},
  economy: "mixed",
  powers: { weights: [55, 25, 12, 5, 2, 0.9, 0.1] },
  systemPopulation: { peopleAtOne: 20_000_000, exponent: 2, corePoints: 4 },
  development: {
    min: 30,
    max: 100,
    baseline: 64,
    spread: 14,
    feral: { min: 3, max: 28 },
    eras: [...COSMIC_SUPERS_ERAS]
  },
  organizations: {
    packages: {
      adventurer_guild: { name: "League HQ" },
      ranger_wardens: { name: "Corps Citadel" },
      xeno_order: { name: "Watchstation" },
      intelligence_agency: { name: "Bureau HQ" },
      mercenary_company: { name: "Bounty Guild Hall" },
      heretical_cult: { name: "Cult Cell" },
      holy_order: { name: "Cosmic Church" },
      shadow_syndicate: { name: "Underworld Den" },
      dread_host: { name: "Horde Warcamp" },
      megacorp: { name: "Corporate Tower" },
      trade_league: { name: "Trade Authority Office" },
      research_institute: { name: "Frontier Science Lab" },
      media_network: { name: "Flashcast Studio" }
    },
    namePatterns: {
      adventurer_guild: ["The {name}", "{name} League", "Guardians of {name}"],
      ranger_wardens: ["{name} Corps", "{name} Peacekeepers"],
      mercenary_company: ["{name} Bounty Guild", "Guild of {name}"],
      heretical_cult: ["Church of {name}", "Order of the {name}"],
      intelligence_agency: ["{name} Bureau", "The {name} Directive"],
      xeno_order: ["Circle of {name}", "Watchers of {name}"],
      holy_order: ["Church of the {name}", "{name} Crusade"],
      shadow_syndicate: ["The {name} Syndicate", "{name} Cartel"],
      dread_host: ["Horde of {name}", "The {name} Devourer"],
      media_network: ["{name} Flashcast", "Channel {name}"]
    }
  },
  markers: {
    types: {
      "listening-array": {
        multiplier: 1.6,
        reading: "Watch Beacon",
        names: ["Sentinel Network of {state}", "{culture} Watch Relay", "Beacon {reading}"]
      },
      "sleeper-ark": {
        multiplier: 1.3,
        reading: "Ark of the Vanished",
        names: ["Last Fleet of {culture}", "Vanished Ark of {burg}", "The Long Sleep"]
      },
      "quarantine-buoy": {
        multiplier: 1.2,
        reading: "Containment Cordon",
        names: ["{burg} Containment Line", "Cordon of {state}", "The Quiet Fence"]
      },
      "dyson-fragment": {
        multiplier: 1.5,
        reading: "Celestial Forge Shard",
        names: ["Shard of the Forge", "{culture} Engine Fragment", "Broken Finger of Light"]
      },
      "warp-storm": {
        multiplier: 1.5,
        reading: "Dimensional Rift",
        names: ["Rift of {burg}", "{state} Anomaly Field", "The Folded Sky"]
      },
      "conduit-anchor": {
        multiplier: 1.6,
        reading: "Jump Nexus",
        names: ["Nexus of {burg}", "{state} Jump Gate", "Anchor of the Lane"]
      },
      dungeons: {
        multiplier: 1.2,
        reading: "Supervillain Lair",
        names: ["Lair of {culture}", "The Hidden Base", "{burg} Under-Hall"]
      },
      ruins: {
        reading: "Dead World Relics",
        names: ["Relics of {culture}", "The Broken World", "{state} Memorial Field"]
      },
      battlefields: {
        reading: "Crisis Sites",
        names: ["Crisis Site of {burg}", "Where {culture} Fell", "The Last Stand"]
      },
      brigands: {
        multiplier: 1.5,
        reading: "Sky Raiders",
        names: ["Raider Roost of {culture}", "The Sky Wolf Den"]
      },
      pirates: { multiplier: 1.4, reading: "Corsair Anchorages" },
      portals: {
        multiplier: 1.4,
        reading: "Dimensional Breach",
        names: ["Breach Near {burg}", "The Thin Place"]
      },
      libraries: {
        multiplier: 1.3,
        reading: "Archive of Heroes",
        names: ["{state} Hall of Records", "Atheneum of {culture}"]
      },
      lighthouses: {
        multiplier: 1.3,
        reading: "Sentinel Buoy",
        names: ["{burg} Sentinel", "Watchlight of {state}"]
      },
      mirage: {
        multiplier: 1.3,
        reading: "Holographic Decoy",
        names: ["Decoy of {culture}", "The False Sky"]
      },
      "hot-springs": {
        multiplier: 1.2,
        reading: "Energy Nexus",
        names: ["Charged Spring of {culture}", "The Humming Well"]
      },
      "hill-monsters": { multiplier: 0 }
    },
    families: {
      phenomena: {
        leads: [
          "A dimensional shear hangs over this stretch of the chart.",
          "Instruments disagree about what happened here, and when.",
          "The local star flickers in no pattern anyone admits to."
        ],
        codas: [
          "Watch teams rotate out every cycle; nobody stays past the second.",
          "Heroes are advised to approach in pairs.",
          "The anomaly file is stamped in red ink."
        ]
      },
      relics: {
        leads: [
          "A dead civilization's engines still turn, somewhere below.",
          "The wreck predates every charter on the books.",
          "Something enormous was disassembled here, deliberately."
        ],
        codas: [
          "Salvage rights are contested by three banners and a museum.",
          "Bounty postings warn against waking what sleeps in the hold.",
          "Even idle, its plating shrugs off survey scans."
        ]
      },
      encounters: {
        leads: [
          "A cape was seen here last cycle; the paperwork is still settling.",
          "Local feeds show a running battle across the upper decks.",
          "Someone with impossible strength has been paying in foreign scrip."
        ],
        codas: [
          "The bounty board lists a name and a warning, nothing else.",
          "Peacekeepers ask questions in pairs and leave in a hurry.",
          "The cantina keeps a stool empty and a tab open, just in case."
        ]
      },
      raiders: {
        leads: [
          "Raiders work this lane from a roost nobody has charted.",
          "Convoys fly armed here, and the insurances know why."
        ],
        codas: ["The guild pays better answers than the patrols do.", "Fly bright, fly armed, and never alone."]
      },
      stations: {
        leads: [
          "A cordon holds the traffic lane at gunpoint.",
          "The station answers hails in six languages and one silence."
        ],
        codas: [
          "Quarantine flags fly for reasons the manifest omits.",
          "Toll schedules change without notice and without apology."
        ]
      },
      derelicts: {
        leads: ["An ark drifts here, found where nothing should be.", "The hulk's registry matches no living flag."],
        codas: ["Salvagers dock in shifts and never alone.", "Its airlock cycles for someone who isn't aboard."]
      }
    }
  }
};
