import type { SettingPack } from "./types";

/**
 * The Verse: a baroque science-fantasy galaxy of transhuman Celestials, Lovecraftian Ancients,
 * panhuman thralls and the independent powers caught between them. Source: the local
 * `AstrumAurumPub/worldbuilding/Verse` corpus (Verse_Intro, factions, tech_and_magic).
 */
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
    capitals: { magic: "Essence" },
    skills: { magic: "Esoteric", trade: "Commerce" },
    charters: {
      conquest: "Conquest Mandate",
      expansion: "Haven Mandate",
      exploration: "Survey Mandate",
      grant: "Accord Grant",
      open: "Open Charter"
    },
    governments: {
      despotism: "Autocratic Domain",
      feudalism: "Feudal Domain",
      oligarchy: "Oligarchic Council",
      republic: "Representative Assembly",
      thaumocracy: "Esoteric Directorate",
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
      ruins: "Precursor Ruin"
    },
    roles: {
      ruler: "Sovereign",
      counselor: "Consul",
      general: "Archon",
      emissary: "Envoy",
      magister: "Esoteric",
      treasurer: "Chamberlain",
      viceroy: "Warden",
      warden: "Guardian"
    },
    structures: {
      alchemyLaboratory: "Esoteric Laboratory",
      arcanistsTower: "Esoteric Spire",
      granary: "Hydroponic Silo",
      herbalist: "Xenobotanist",
      lumberyard: "Fabrication Yard",
      magicShop: "Esoteric Shop",
      magicalStreetlamps: "Sensor Grid",
      mill: "Fabricator",
      occultShop: "Relic Exchange",
      pavedStreets: "Transit Lanes",
      sacredGrove: "Preserve",
      sewerSystem: "Life Support",
      smithy: "Forge",
      stable: "Hangar",
      wallStone: "Shield Wall",
      wallWooden: "Field Barrier"
    },
    activities: { supernaturalSolution: "Esoteric Solution" },
    events: {
      goblinBacklash: "Xothian Flare",
      monsterActivity: "Ancient Activity",
      monsterHunt: "Relic Hunt",
      undeadUprising: "Thrall Uprising"
    },
    teams: { mage: "Esoteric", priest: "Mender" },
    rooms: { scriptorium: "Archive Vault" },
    cultureTypes: {
      Generic: "Cosmopolitan",
      Hunting: "Frontier",
      Highland: "Highland",
      River: "Riverine",
      Lake: "Lacustrine",
      Naval: "Orbital",
      Nomadic: "Nomadic"
    },
    virtues: {
      charitable: "generous",
      courteous: "gracious",
      honorable: "honorbound",
      loyal: "oathbound",
      protective: "watchful",
      zealous: "fervent"
    }
  },
  goods: {
    "Exotic Circuitry & AI Cores": "Esoteric Circuitry & VI Cores",
    "Longevity Treatment": "Immortality Treatment",
    "Matter Compiler Matrix": "Fabricator Matrix",
    "Native Artwork": "Baroque Artwork"
  },
  commodityFor: {
    "esoteric circuitry & vi cores": "lumber",
    "fabricator matrix": "lumber",
    "immortality treatment": "luxuries"
  },
  dossier: {
    slots: {
      place: [
        "The {starClass} star at {system} holds a {worldType} of {population} with {techBand}, and {facilities} to its name.",
        "{system} turns around a {starClass} {starName}: a {worldType} of {population}, with {facilities} to its name.",
        "A {starClass} {starName} lights {system}, a {worldType} of {population} with {techBand} and {facilities} to its name."
      ],
      people: [
        "The {people} keep {values} here, as their ancestors did before the long war.",
        "Its people are the {people}, and they hold {values} against the dark.",
        "The {people} made this place; they hold {values}, and they remember who left them here."
      ],
      power: [
        "{empire} holds the system{seat}; its creed is the {creed}.",
        "The {empire} rules here{seat}, and the {creed} keeps its oaths.",
        "{empire} claims {system}{seat}; the {creed} has the people's ear."
      ],
      pressure: [
        "The pressure here is {pressure}. {good} is its living, and {lanes} {laneWord} reach it.",
        "Its trouble is {pressure}; {lanes} {laneWord} touch the system, and {good} pays its way.",
        "What presses on {system} is {pressure}. {lanes} {laneWord} run through it, and {good} is what it sells."
      ]
    },
    hooks: {
      border: [
        "A frontier runs through {system}, and the Ancients are testing it.",
        "Two powers meet at {system}, and neither trusts the other's patrols.",
        "An Archon fortress-system, the last shield before the dark, and the Ancients are testing it."
      ],
      deposits: [
        "The rich crust of {system} yields minerals that power the sector, and the miners carry the cost.",
        "The deposits at {system} would make a rich world; its rulers cannot hold them.",
        "Every faction wants {system}'s {good}, and none of them can guarantee the dig."
      ],
      anomaly: [
        "{anomaly} hangs within reach of {system}, and the local patrol has sealed the lane.",
        "Ships at {system} report {anomaly}; the approach has been closed.",
        "A precursor beacon at {system} broadcasts a signal no one can translate."
      ],
      independent: [
        "A free hold that has defied its neighbours for generations, {system} answers to no power.",
        "Independent {system} sits beside the {neighborEmpire}, and both pretend the other is not there.",
        "No flag flies at {system}; the {neighborEmpire} next door would like to change that."
      ],
      deadEnd: [
        "One dead lane reaches {system}, and whoever holds it holds the system.",
        "{system} is the end of the line: a single conduit, and no way around.",
        "The final beacon before the intergalactic void; the lane to {system} is where the Verse ends."
      ],
      junction: [
        "A conduit nexus where hyperspace routes collide, and every faction fights for {system}.",
        "{system} is a junction; its rulers tax what they cannot guard.",
        "Every courier in the {sector} passes through {system}, and every one is logged."
      ],
      shipyard: [
        "A forge-world abandoned for millennia, {system} is still half-awake and building.",
        "The orbital yards at {system} are busy, and the system's defenses are not.",
        "A yard without a shield: {system} can build a fleet and cannot protect one."
      ],
      creed: [
        "The {creed} at {system} owes its first loyalty to someone other than the {empire}.",
        "{system}'s {creed} preaches against the {empire}, and the congregation listens.",
        "The {creed} holds {system} more firmly than the {empire} does."
      ],
      lowTech: [
        "Life clings to the rare springs of {system}, and the wasteland forges tough people.",
        "Its rulers protect {system}, but its people live a century behind the next world.",
        "Low technology, high pride: {system} watches its neighbours' drives cross the sky."
      ],
      province: [
        "A new settlement still finding its feet, {system} has hope and hardship in equal measure.",
        "{system} was folded into the {sector} by charter; the old loyalties remain.",
        "A new claim needs a garrison, and {system} has not got one."
      ],
      fallback: [
        "Nothing here is decided yet: {system} waits for a flag or the dark.",
        "{system} keeps its own counsel, and the chart has not caught up.",
        "An old world settled before living memory, {system} buries ancient secrets under layers of history."
      ]
    },
    hookLabels: {
      anomaly: "Precursor anomaly",
      border: "Frontier",
      creed: "Creed at odds",
      deadEnd: "Dead lane",
      deposits: "Deep mine",
      fallback: "Quiet",
      independent: "Independent",
      junction: "Conduit junction",
      lowTech: "Feral world",
      province: "New claim",
      shipyard: "Orbital yard"
    },
    pressures: {
      anomaly: "a precursor anomaly at the edge of the lane",
      border: "a contested frontier",
      creed: "a faith at odds with its rulers",
      deadEnd: "isolation at the end of a dead lane",
      deposits: "a deep mine under a thin claim",
      fallback: "a quiet system between the lanes",
      independent: "independence under a larger power's eye",
      junction: "a conduit junction every power wants to hold",
      lowTech: "a feral world under a high-tech sky",
      province: "a claim newer than its chart",
      shipyard: "an orbital yard without a shield"
    },
    worldTypes: {
      advanced: "high-tech world",
      agricultural: "garden world",
      capital: "throne world",
      frontier: "feral world",
      industrial: "forge world",
      mining: "quarry world",
      settled: "old world",
      subject: "managed world",
      trade: "waystation hub",
      wilderness: "unclaimed world"
    }
  },
  systemPopulation: { peopleAtOne: 5_000_000, exponent: 2, corePoints: 8 },
  development: { min: 54, max: 100, baseline: 86, spread: 10, feral: { min: 3, max: 34 } }
};
