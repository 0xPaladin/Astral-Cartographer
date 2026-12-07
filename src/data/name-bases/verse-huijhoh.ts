import type { WrittenNameBase } from "@/types/names";

export const verseHuijhoh: WrittenNameBase = {
  description: "Classic Verse Huijhoh base imported from the pre-1.160 fork data",
  length: [4, 14],
  places: {
    names: [
      "Abyssal Throne",
      "Spawning Vaults",
      "Drowned Worlds",
      "Tide Fleet",
      "Silent Trenches",
      "High Sovereign Hive",
      "Brood-Tide Reaches",
      "Abyssal Crown",
      "Dreaming Core",
      "Pressure Gardens",
      "Extinct Species",
      "Thousand Mothers",
      "Imperfect Designs",
      "Silent Wing",
      "City of Silent Screams",
      "Thermal Vents",
      "Memorial Trench",
      "Flagship Leviathan",
      "Spawning Vats",
      "Psychic Chorus",
      "Trench of Forgotten Names",
      "Damping Fields",
      "Wailing Wall",
      "Huijhoh Prime",
      "Thermocline",
      "Hyper-Saline",
      "Bioluminescent Deep",
      "Nucleic Library",
      "Placental Sea",
      "Skum Pool",
      "Deep One Cradle",
      "Chull Foundry",
      "Growth-Vat",
      "Void Kraken",
      "Lamprey Maw",
      "Three Eyes",
      "Acid Rain",
      "Gilled World",
      "Webbed Reach",
      "Sunken Throne",
      "Coral Megacity",
      "Benthic Vault",
      "Kaiju Cradle",
      "Flooded Surface",
      "Genocidal Tide",
      "Bio-Plasma",
      "Corrosive Slime",
      "Harpoon Reef",
      "Mind-Slaver",
      "Warp-Current",
      "Prophetic Tide",
      "Flesh-Clay",
      "Pain-Pigment",
      "Brine Legion",
      "Bio-Titan",
      "Hydrostatic Deep",
      "Pelagic Trench",
      "Submerged Spire",
      "Rushing Tide",
      "Crushing Depth",
      "Genetic Memory",
      "Bloodline Core",
      "Savant Lab",
      "Dominator Spire",
      "Navigator Reef",
      "Overlord Abyss",
      "Endless Water",
      "Drowning Star",
      "Eel's Coil",
      "Leviathan's Wake"
    ]
  },
  extends: "verse-ancient",
  lexicon: `
# settlements
city: throne 4, hive 3, vault 2, spire 2
town: hive 3, nest 2, warren 2, camp 2
village: hive 2, warren 2, camp 2
hamlet: nest 2, camp 2

# places
home: hive 4, nest 3, warren 2
farm: vat 3, garden 2
hall: throne 3, court 2
fort: bastion 2, hold 2
harbour: dock 3, anchorage 2
valley: trench 4, abyss 3
lake: abyss 4, trench 3, pool 2
marsh: mire 3, flood 2
tower: spire 3, obelisk 2
temple: shrine 2, sanctum 2

# modifiers
blue: abyssal 5, blue 2
green: green 2, bile 2, moss 2
white: pearl 3, pale 2
grey: ash 2
deep: deep 4, abyssal 3
dark: shadow 2, dark 2
cold: cold 2
wet: wet 3, drowned 4
storm: storm 2, thunder 2
blood: blood 2
bone: bone 2
dragon: kraken 3, serpent 2
last: last 2

# lands
land: sovereignty 4, abyss 3, tide 3, reaches 2
realm: dominion 2, sovereignty 2
march: march 2
domain: domain 2, abyss 2
reach: reach 2
crown: crown 2
folk: folk 2
coast: coast 2
isles: worlds 2
`,
  settled: 0.65,
  patterns: {
    "modifier-generic": { weight: 30, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 28, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 12, templates: "{root} {generic} 5, {root}{generic} 4" },
    "generic-of": { weight: 8, templates: "{generic} of {root} 7, {root}'s {generic} 3" },
    "owner-generic": { weight: 5, female: 0.45, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^hlru])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The Huijhoh Sovereignty",
      "The Deep Council",
      "The Overlord Clade",
      "The Flesh-Sculptors",
      "The Savant Clade",
      "The Will-Breakers",
      "The Dominator Clade",
      "The Void-Seers",
      "The Navigator Clade",
      "The Spawn-Masters",
      "The Growth-Vat Clade",
      "The High Sovereign Hive",
      "The Coreward Kingdom",
      "The Brood-Tide Reaches",
      "The Rimward Kingdom",
      "The Abyssal Crown",
      "The Spinward Kingdom",
      "The Tide Fleet",
      "The Brine Legions",
      "The Deep Masters",
      "The Sunken Thrones",
      "The Nucleic Dynasty"
    ]
  }
};
