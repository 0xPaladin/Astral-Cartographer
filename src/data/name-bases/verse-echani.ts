import type { WrittenNameBase } from "@/types/names";

export const verseEchani: WrittenNameBase = {
  description: "Classic Verse Echani base imported from the pre-1.160 fork data",
  length: [4, 14],
  places: {
    names: [
      "Quiescent Nine",
      "Infinite Stair",
      "Xal' Thur",
      "Crysteel Codex",
      "Chrono-Vault",
      "Fractured Hour",
      "Silent Veil",
      "Mind-Vault",
      "Obsidian Scriptorium",
      "Vault of Millennia",
      "Entropy Cipher",
      "Scribe Marches",
      "Eternal Archive",
      "Chrono-Canyons",
      "Shattered Time",
      "Psionic Nexus",
      "Nine Dead Stars",
      "Ward Labyrinth",
      "Reality Anchor",
      "Crysteel Scythe",
      "Quiescent Hour",
      "Echani Prime",
      "Six Ridges",
      "Moth Antennae",
      "Fan-Wing",
      "Snapping Tentacle",
      "Multifaceted Eye",
      "Relic Dissector",
      "Dimensional Shear",
      "Reality-Decay",
      "Extinction Model",
      "Cryogenic Stasis",
      "Cosmological Alignment",
      "Quarantined Secret",
      "Sentient Library",
      "Rift Canyon",
      "Extinct Era",
      "Temporal Damper",
      "Archive Super-Capital",
      "Precursor Ruin",
      "Lost Knowledge",
      "Quiescent Sector",
      "Dust Lane Vault",
      "Sleeping World",
      "Automated Sentinel",
      "Spatial Geometry",
      "Ancient Repository",
      "Vhor'xal",
      "Thul'ech",
      "Khar'thur",
      "Zhal'vein",
      "Nyx'codex",
      "Omm'stair",
      "Vex'chrono",
      "Qir'vault",
      "Sari'veil",
      "Mna'scribe",
      "Yith'reach",
      "Ul'quiesce",
      "Pha'cipher",
      "Zho'lectern",
      "Kle'index",
      "Abr'scroll",
      "Nyo'tome",
      "Tzar'archive",
      "Xhu'reliquary",
      "Ghro'annal",
      "Vor'chronicle",
      "Ssath'folio",
      "Quo'palimpsest"
    ]
  },
  extends: "verse-ancient",
  lexicon: `
# settlements
city: archive 4, codex 3, vault 3, stair 2, spire 2
town: archive 3, vault 2, post 2, rest 2
village: archive 2, vault 2, camp 2
hamlet: post 2, rest 2

# places
home: vault 3, rest 2
hall: archive 3, court 2
temple: archive 4, reliquary 3, scriptorium 3, vault 2
tower: spire 3, obelisk 2, stair 2
mine: vault 3, mine 2
gate: gate 2, threshold 2

# modifiers
old: quiescent 4, ancient 4, elder 3, first 2
quiet: silent 3, quiet 3, quiescent 3
white: bone 3, pale 2
grey: ash 2, dust 3
golden: amber 2, gold 2
blue: azure 2
dark: umbral 2, shadow 2
iron: iron 2
bone: bone 3
crystal: crystal 2
lost: lost 3
hidden: hidden 3
sleeping: sleeping 3
wandering: wandering 3
clear: clear 2
true: true 2
last: last 2
far: far 2

# lands
land: reach 3, archive 2, repository 2, dominion 2
realm: dominion 2, archive 2
march: march 2
domain: archive 2, repository 2
reach: reach 4
crown: crown 2
folk: folk 2
coast: coast 2
isles: isles 2
`,
  settled: 0.5,
  patterns: {
    "modifier-generic": { weight: 30, templates: "{modifier} {generic} 7, {modifier}{generic} 3" },
    compound: { weight: 18, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    "root-land": { weight: 16, templates: "{root} {generic} 6, {root}{generic} 3" },
    "generic-of": { weight: 12, templates: "{generic} of {root} 7, {root}'s {generic} 3" },
    "owner-generic": { weight: 4, female: 0.4, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^chlnr])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The Echani Reach",
      "The Archivists of the Silent Veil",
      "The Gate-Wrights of the Infinite Stair",
      "The Time-Watchers of the Quiescent Hour",
      "The Psionic Conclave of the Mind-Vault",
      "The Quiescent Nine",
      "The Infinite Stair",
      "The Crysteel Codex",
      "The Library of Xal' Thur",
      "The Chrono-Vault",
      "The Fractured Hour",
      "The Obsidian Scriptorium",
      "The Entropy Cipher",
      "The Scribe Marches",
      "The Eternal Archive Fleet",
      "The Quiescent Conclave",
      "The Seekers of Lost Lore",
      "The Mind-Vault Directorate",
      "The Chrono-Wardens",
      "The Relic Harvesters",
      "The Silent Scriptorium",
      "The Elder Curators"
    ]
  }
};
