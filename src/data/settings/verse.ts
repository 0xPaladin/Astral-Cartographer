import type { SettingPack } from "./types";

/** Celestial superpowers, ancient interstellar civilizations and the independent frontier. */
export const VERSE_PACK: SettingPack = {
  id: "verse",
  label: "Verse",
  sciFi: true,
  cultureSet: "verse",
  nameBases: [
    "VRARC",
    "VRACN",
    "VRELY",
    "VRSOL",
    "VRCEL",
    "VRHEG",
    "VRMIG",
    "VRHUI",
    "VRCRY",
    "VRECH",
    "VRGRY",
    "VRXOT",
    "VRFRN",
    "VRONE"
  ],
  vocabulary: {
    charters: {
      conquest: "Conquest Mandate",
      expansion: "Expansion Mandate",
      exploration: "Exploration Mandate",
      grant: "Grant of Domain",
      open: "Open Charter"
    },
    governments: {
      despotism: "Autocratic Domain",
      feudalism: "Feudal Domain",
      oligarchy: "Oligarchic Council",
      republic: "Representative Assembly",
      thaumocracy: "Psionic Directorate",
      yeomanry: "Frontier Commune"
    },
    heartlands: {
      forest: "Garden",
      swamp: "Mire",
      hill: "Ridge",
      plain: "Breadbasket",
      lake: "Lake",
      river: "River",
      mountain: "Crag",
      ruins: "Relic"
    },
    roles: {
      ruler: "Sovereign",
      counselor: "Chancellor",
      general: "High Marshal",
      emissary: "Envoy",
      magister: "Psionic Minister",
      treasurer: "Chamberlain",
      viceroy: "Viceroy",
      warden: "Warden"
    },
    structures: {
      alchemyLaboratory: "Psionic Laboratory",
      arcanistsTower: "Savant Spire",
      granary: "Hydroponic Silo",
      herbalist: "Xenobotanist",
      lumberyard: "Fabrication Yard",
      magicShop: "Psionic Shop",
      magicalStreetlamps: "Sensor Grid",
      mill: "Fabricator",
      occultShop: "Relic Exchange",
      pavedStreets: "Transit Lanes",
      sacredGrove: "Preserve",
      sewerSystem: "Life Support",
      smithy: "Machine Shop",
      stable: "Garage",
      wallStone: "Shield Wall",
      wallWooden: "Field Barrier"
    },
    events: { undeadUprising: "Servitor Uprising" },
    teams: { mage: "Psion" },
    rooms: { scriptorium: "Mind Archive" },
    cultureTypes: {
      Generic: "Cosmopolitan",
      Hunting: "Frontier",
      Highland: "High-Gravity",
      River: "Riverine",
      Lake: "Lacustrine",
      Naval: "Orbital",
      Nomadic: "Nomadic"
    },
    virtues: { zealous: "fervent" }
  },
  goods: {
    "Longevity Treatment": "Ghoul Immortality Tech",
    "Exotic Circuitry & AI Cores": "Esoteric Circuitry & VI Cores"
  },
  commodityFor: {
    "ghoul immortality tech": "luxuries",
    "esoteric circuitry & vi cores": "lumber"
  },
  dossier: {
    worldTypes: {
      advanced: "relic world",
      agricultural: "agri-world",
      capital: "ecumenopolis",
      frontier: "frontier world",
      industrial: "forge world",
      mining: "mining world",
      settled: "settled world",
      subject: "vassal world",
      trade: "trade hub",
      wilderness: "unclaimed world"
    },
    hookLabels: {
      anomaly: "Anomaly",
      border: "Frontier",
      deadEnd: "Dead end",
      independent: "Independent",
      junction: "Junction",
      province: "New claim",
      shipyard: "Shipyard"
    },
    pressures: {
      border: "a contested frontier",
      independent: "independence under a jealous power",
      province: "a claim newer than its loyalties"
    }
  }
};
