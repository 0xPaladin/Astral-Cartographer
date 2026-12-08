import type { WrittenNameBase } from "@/types/names";

export const verseCrysik: WrittenNameBase = {
  description: "Classic Verse Crysik base imported from the pre-1.160 fork data",
  length: [4, 14],
  places: {
    names: [
      "Crystalline Heart",
      "Gate Forge",
      "Resonant Archive",
      "Silence Bulwark",
      "The Fracture",
      "Prism Nexus",
      "Crystalline Assize",
      "Geometric Lattice",
      "Resonant Marches",
      "Singing Gates",
      "Glass Spire",
      "Flawless Mandate",
      "Radial Snowflake",
      "Corona Perch",
      "Realspace Interdict",
      "Gravity Agony",
      "Harmonic Key",
      "Aperture Prime",
      "Micro-Gate",
      "Refraction Node",
      "Quartz Bulwark",
      "Diamond Lattice",
      "Beryl Spire",
      "Topaz Gate",
      "Corundum Core",
      "Tourmaline Array",
      "Zirconia Reach",
      "Calcite Fracture",
      "Fluorite Prism",
      "Amethyst Chorus",
      "Crystalline Expanse",
      "Star-Drinker",
      "Solar Facet",
      "Piezoelectric",
      "Bragg Plane",
      "Cleavage Line",
      "Twin Crystal",
      "Hexagonal Axis",
      "Trigonal Point",
      "Cubic System",
      "Triclinic Void",
      "Monoclinic Ridge",
      "Orthorhombic",
      "Birefringence",
      "Diffraction Grating",
      "Laser Cavity",
      "Resonance Chamber",
      "Standing Wave",
      "Overtone Spire",
      "Fundamental Frequency",
      "Acoustic Null",
      "Chladni Figure",
      "Vitrified World",
      "Shattered Facet",
      "Pure Silicon",
      "Silicate Crown",
      "Obsidian Prism",
      "Lustrous Ring",
      "Indestructible Gate",
      "Zero Gravity",
      "Deep Corona",
      "Flare Anchor",
      "Photonic Lattice",
      "Coherent Beam",
      "Crystal Seed",
      "Accretion Facet",
      "Faceted Star",
      "Snowflake Citadel",
      "Refractive Hold",
      "Prismatic Core"
    ]
  },
  extends: "verse-ancient",
  lexicon: `
# settlements
city: nexus 4, lattice 4, heart 3, prism 3, gate 2
town: node 3, gate 3, resonance 3, lattice 2
village: node 2, gate 2, camp 2
hamlet: node 2, post 2

# places
home: lattice 3, core 2
hall: nexus 3, archive 2
fort: bastion 2, bulwark 2
harbour: dock 2
valley: fracture 3, trench 2
mount: fracture 3, prism 2, peak 2
tower: spire 3, obelisk 2, prism 2
pass: gate 3, rift 2
gate: gate 5, rift 3, threshold 3, fracture 2
mine: crystal 3, mine 2
temple: archive 2, shrine 2

# modifiers
white: crystal 4, prism 3, white 2
blue: azure 3, blue 2
grey: silver 2
golden: gold 2
bright: bright 2, clear 3
cold: cold 3, frost 2, ice 2
iron: iron 2
crystal: crystal 4
star: star 2, astra 2
sharp: sharp 3
hard: hard 3
clear: resonant 4, clear 3
last: last 2
singing: singing 3

# lands
land: expanse 4, lattice 3, marches 2, reach 2
realm: dominion 2, lattice 2
march: marches 3
domain: lattice 2, domain 2
reach: reach 3
crown: crown 2
folk: folk 2
coast: coast 2
isles: isles 2
`,
  settled: 0.55,
  patterns: {
    "modifier-generic": { weight: 35, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 25, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 12, templates: "{root} {generic} 5, {root}{generic} 4" },
    "generic-of": { weight: 8, templates: "{generic} of {root} 7, {root}'s {generic} 3" },
    "owner-generic": { weight: 4, female: 0.4, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^ckrst])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The Crysik Expanse",
      "The Harmonic Cartel",
      "The Granite Consensus",
      "The Prism Scholars",
      "The Lattice Wardens",
      "The Crystalline Core",
      "The Crystalline Heart",
      "The Gate Forge Directorate",
      "The Resonant Archive",
      "The Silence Bulwark",
      "The Singing Gates",
      "The Prism Nexus",
      "The Geometric Lattice",
      "The Glass Spire Holding",
      "The Flawless Mandate",
      "The Gatekeepers' Compact",
      "The Realspace Wardens",
      "The Refractive Synod",
      "The Harmonic Sovereignty",
      "The Faceted Conclave",
      "The Corona Elders",
      "The Crystalline Monopoly"
    ]
  }
};
