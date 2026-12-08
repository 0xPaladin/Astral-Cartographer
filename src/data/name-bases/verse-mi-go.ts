import type { WrittenNameBase } from "@/types/names";

export const verseMiGo: WrittenNameBase = {
  description: "Classic Verse Mi-Go base imported from the pre-1.160 fork data",
  length: [4, 14],
  places: {
    names: [
      "Yuggoth",
      "Weeping Lattice",
      "Spore-Weaver Artery",
      "Gestation Spire",
      "Deep-Node Current",
      "First Garden",
      "Living Canopy",
      "Nursery Nebula",
      "Hyperspace Drift",
      "Crystal Forges",
      "Archive-World",
      "Million Blooms",
      "Warning Beacon",
      "Spore-Mine Field",
      "Lattice-Mind",
      "Gestation-Vats",
      "Reclamation Pits",
      "Hatchery-World",
      "Silent System",
      "Exile's End",
      "World of Forgotten Names",
      "The Silence",
      "The Confluence",
      "Mycelia",
      "Spore-Crystal",
      "Vault-Mind",
      "Lemure Hold",
      "Biomancer's Garden",
      "Quiet Sleeper",
      "Fungal Bloom",
      "Mycorrhizal Node",
      "Chitinous Plate",
      "Pheromone Spire",
      "Spore Cloud",
      "Nodal Relay",
      "Crystalline Brain",
      "Pruning Ground",
      "Compost World",
      "Fertilizer Reach",
      "Ordered Biosphere",
      "Sterilized Moon",
      "Oxygen Canopy",
      "Wasp Hive",
      "Antennae Array",
      "Psychic Shriek",
      "Hyperspace Eddy",
      "Conduit Junction",
      "Mycelial Thread",
      "Dormant Cocoon",
      "Gas-Bag Drift",
      "Brute Vat",
      "Cultivated Star",
      "Patient Garden",
      "Harmonic Spore",
      "Crystalline Carapace",
      "Biomantic Vault",
      "Sleeper Cell",
      "Infiltration Node",
      "Spore-Caster",
      "Memory Harvest",
      "Garden-Keeper",
      "Living Crystal",
      "Fungal Fortress",
      "Mycelial Web",
      "Spore-Phial",
      "Rooted Mind",
      "Silent Communion",
      "Grown Bastion",
      "Hive-Mind Core",
      "The Pruning"
    ]
  },
  extends: "verse-ancient",
  lexicon: `
# settlements
city: hive 4, spire 3, garden 3, lattice 2, nursery 2
town: hive 3, node 2, garden 2, weave 2, warren 2
village: hive 2, warren 2, camp 2
hamlet: nest 2, camp 2

# places
home: hive 4, nest 3, warren 2
farm: garden 3, vat 2
hall: hive 2, court 2
field: garden 3, field 2
wood: canopy 4, garden 3, weave 2, thicket 2
hill: mound 2, rise 2
marsh: mire 2, fen 2, moss 2
temple: shrine 2, garden 2
tower: spire 3, obelisk 2

# modifiers
green: fungal 4, moss 3, mushroom 3, green 2
white: pale 2, bone 2
golden: amber 3, gold 2
red: blood 2
blue: azure 2
grey: ash 2
deep: deep 2
weeping: weeping 4
dark: shadow 2
quiet: quiet 2
hidden: hidden 2
sweet: sweet 2
bitter: bitter 2
last: last 2

# lands
land: primacy 4, garden 3, nursery 3, weave 2
realm: dominion 2, primacy 2
march: march 2
domain: garden 2, domain 2
reach: reach 2
crown: crown 2
folk: folk 2
coast: coast 2
isles: isles 2
`,
  settled: 0.6,
  patterns: {
    "modifier-generic": { weight: 32, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 26, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 12, templates: "{root} {generic} 5, {root}{generic} 4" },
    "generic-of": { weight: 8, templates: "{generic} of {root} 7, {root}'s {generic} 3" },
    "owner-generic": { weight: 5, female: 0.45, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^glnr])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The Mi-Go Primacy",
      "The Spore-Weavers",
      "The Vault-Minds",
      "The Crystalline Legion",
      "The Deep-Node Navigators",
      "The Quiet Ones",
      "The Yuggoth Nexus",
      "The First Garden",
      "The Weeping Lattice",
      "The Spore-Weaver Artery",
      "The Living Canopy",
      "The Gestation Spire",
      "The Nursery Nebula",
      "The Deep-Node Current",
      "The Hyperspace Drift",
      "The Mycelial Gestalt",
      "The Elder Gestalt",
      "The Biomantic Order",
      "The Garden-Keepers",
      "The Law of the Stars",
      "The Crystalline Thought",
      "The Spore Communion"
    ]
  }
};
