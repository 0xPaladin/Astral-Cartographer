import type { SettingPack } from "./types";

/** Space-opera federations and exploratory fleets; the sector-first default. */
export const ASTRAL_TREK_PACK: SettingPack = {
  id: "astralTrek",
  label: "Astral Trek",
  sciFi: true,
  cultureSet: "astralTrek",
  nameBases: ["TRKCO", "TRKTE", "TRKSY", "TRKLG", "TRKSK", "TRKHN", "TRKDR", "TRKMR", "TRKDM", "TRKCL"],
  vocabulary: {
    structures: {
      barracks: "Crew Barracks",
      hospital: "Medical Center",
      inn: "Crew Quarters",
      jail: "Security Brig",
      townHall: "Administration Hub",
      watchtower: "Sensor Mast",
      waterfront: "Starbase Concourse"
    },
    buildings: {
      hospital: "Sickbay",
      tavern: "Mess Lounge",
      warship: "Escort Cruiser"
    },
    rooms: {
      bar: "Mess Lounge",
      infirmary: "Sickbay"
    },
    factionArchetypes: {
      megacorp: "Commercial Combine",
      trade_league: "Trade Authority",
      research_institute: "Science Directorate",
      intelligence_agency: "Security Directorate",
      labor_combine: "Labor Cooperative",
      media_network: "Public Broadcast Network",
      colonial_company: "Colonial Development Authority",
      ai_collective: "Synthetic Citizens' Assembly",
      xeno_order: "Order of Seekers",
      ai_order: "Machine Custodians"
    }
  },
  goods: {},
  commodityFor: {},
  economy: "mixed",
  systemPopulation: { peopleAtOne: 20_000_000, exponent: 2, corePoints: 10 },
  development: { min: 44, max: 100, baseline: 72, spread: 12, feral: { min: 3, max: 30 } },
  organizations: {
    packages: {
      megacorp: { name: "Commercial Combine" },
      trade_league: { name: "Trade Authority Office" },
      research_institute: { name: "Science Institute" },
      intelligence_agency: { name: "Security Directorate Office" },
      labor_combine: { name: "Labor Cooperative Hall" },
      media_network: { name: "Broadcast Network" },
      colonial_company: { name: "Colonial Development Office" },
      ai_collective: { name: "Synthetic Assembly" },
      xeno_order: { name: "Seekers' Chapter" },
      ai_order: { name: "Custodian Shrine" }
    },
    namePatterns: {
      megacorp: ["{name} Combine", "United {name}"],
      trade_league: ["{name} Trade Authority"],
      research_institute: ["{name} Science Directorate"],
      xeno_order: ["Order of {name}", "{name} Seekers"]
    }
  },
  markers: {
    types: {
      "listening-array": {
        multiplier: 1.8,
        icon: "📡",
        reading: "Subspace Array",
        names: ["{state} Subspace Relay", "{culture} Telemetry Array", "Deep-Range Beacon {reading}"]
      },
      "dyson-fragment": {
        multiplier: 1.6,
        reading: "Megastructure Shard",
        names: ["Precursor Shell Segment", "{culture} Solar Lattice", "Uncharted Ring Fragment"]
      },
      "conduit-anchor": {
        multiplier: 1.5,
        reading: "Slipstream Anchor",
        names: ["{burg} Corridor Node", "{state} Subspace Anchor"]
      },
      portals: {
        multiplier: 1.5,
        reading: "Subspace Aperture",
        names: ["Spatial Rift {burg}", "{state} Quantum Gate"]
      },
      libraries: {
        multiplier: 1.4,
        reading: "Science Outpost",
        names: ["{state} Xenology Institute", "{burg} Survey Archive"]
      },
      lighthouses: {
        multiplier: 1.3,
        reading: "Navigation Buoy",
        names: ["{burg} Corridor Marker", "{state} Aid-to-Nav"]
      },
      "hot-springs": {
        multiplier: 1.2,
        reading: "Subspace Eddy",
        names: ["Chronometric Eddy", "{culture} Thermal Anomaly"]
      },
      mirage: {
        multiplier: 1.3,
        reading: "Sensor Phantom",
        names: ["Subspace Ghost Image", "{state} Echo Anomaly"]
      },
      brigands: { multiplier: 0.3, reading: "Rogue Raiders" },
      pirates: { multiplier: 0.4, reading: "Unflagged Corsairs" },
      "hill-monsters": { multiplier: 0 }
    },
    families: {
      phenomena: {
        leads: [
          "Long-range sensors flag a persistent subspace distortion here.",
          "Science probes confirm an unstable spatial pocket.",
          "Anomalous radiation readings spike along this vector."
        ],
        codas: [
          "Research vessels maintain a three-light-minute standoff.",
          "Fleet Command classifies the telemetry under treaty review.",
          "Chartered survey teams rotate out every standard quarter."
        ]
      },
      relics: {
        leads: [
          "Pre-warp structural alloys orbit cleanly intact.",
          "Automated beacon telemetry predates known federation charts.",
          "Xeno-archaeology crews catalog dormant precursor machinery."
        ],
        codas: [
          "Preservation directives forbid salvage without council seal.",
          "Even cold, its hull plating deflects active scans."
        ]
      },
      lanes: {
        leads: [
          "Subspace repeaters bridge a sparse stretch of charted space.",
          "Continuous beacon traffic holds the corridor open."
        ],
        codas: [
          "Neutral accords guarantee emergency access for any hull.",
          "Loss of this relay blinds three adjacent sectors."
        ]
      },
      worlds: {
        leads: [
          "Protected under multispecies biosphere accords.",
          "Class-M sanctuary world held off-limits to strip mining."
        ],
        codas: [
          "Only accredited observation domes operate surface-side.",
          "Treaty patrols inspect every approaching shuttle."
        ]
      }
    }
  }
};
