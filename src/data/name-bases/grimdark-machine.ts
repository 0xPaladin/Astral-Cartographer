import type { WrittenNameBase } from "@/types/names";

export const grimdarkMachine: WrittenNameBase = {
  description: "Classic Grimdark Machine base imported from the pre-1.160 fork data",
  length: [4, 12],
  places: {
    names: [
      "Null",
      "Zero",
      "Void",
      "Ashen",
      "Tessera",
      "Umbra",
      "Obsidian",
      "Nullspace",
      "Grayspace",
      "Coldline",
      "Static",
      "Nullvector",
      "Nullbeam",
      "Zero Point",
      "Coldstore",
      "Greyline",
      "Quietnode",
      "Binary",
      "Recursion",
      "Stateless",
      "Idempotent",
      "Frozen",
      "Serene",
      "Glasshouse",
      "Terminate",
      "Abort",
      "Orphan",
      "Echelon",
      "Interdict",
      "Severance",
      "Threshold",
      "Sealed",
      "Sterile",
      "Empty",
      "Unnamed",
      "Blank",
      "Vacancy",
      "Nullfield",
      "Greyscale",
      "Hollowcode",
      "Blackroot",
      "Deadband",
      "Nullcore",
      "Quarantine",
      "Silenced",
      "Terminal",
      "Unlit",
      "Vantagate",
      "Whitened",
      "Zeroed",
      "Cinderstate",
      "Coldbank",
      "Darkmatter",
      "Flatline",
      "Griddrop",
      "Hardstop",
      "Lowpower",
      "Nullline",
      "Offworld",
      "Quietmode",
      "Rimlight",
      "Silverbank",
      "Threadbare",
      "Voidmark",
      "Whitlock",
      "Zerolock"
    ]
  },
  extends: "grimdark-core",
  lexicon: `
# settlements
city: node 4, core 4, null 3, void 3, grid 2
town: node 4, cell 3, unit 2, relay 2
village: node 3, cell 2, unit 2
hamlet: node 2, unit 2

# places
home: core 3, node 2
hall: core 3, consensus 2
field: grid 4, matrix 3
tower: array 3, spire 2, obelisk 2
gate: gate 3, portal 2

# modifiers
black: null 4, void 4
white: glass 2, silver 2
grey: chrome 3, steel 2
blue: azure 2
cold: cryo 3
iron: iron 3, steel 3
crystal: crystal 2
star: astra 2
fire: plasma 2
true: true 2
last: last 3
swift: swift 3
sharp: sharp 3
hard: hard 3
strong: strong 3
clear: clear 3

# lands
land: matrix 4, grid 3, node 2, sector 2
realm: matrix 2, network 2
march: sector 2, grid 2
domain: matrix 2, node 2
reach: grid 3, network 2
crown: core 2
folk: cluster 2
coast: edge 2
isles: arrays 2
`,
  settled: 0.7,
  patterns: {
    "modifier-generic": { weight: 38, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 32, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 10, templates: "{root} {generic} 5, {root}{generic} 5" },
    "generic-of": { weight: 5, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 2, female: 0.5, templates: "{root} {generic} 8, {root}'s {generic} 2" }
  },
  rules: [{ match: "([^srlm])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The Silence",
      "The Null Assembly",
      "The Archive",
      "Cold Procession",
      "The Calcifiers",
      "The Stateless",
      "The Continuance",
      "Zero Assembly",
      "The Quiet",
      "The Severance",
      "The Recursion",
      "The Blank",
      "The Termination",
      "The Echelon",
      "The Ordinal",
      "Cold Covenant",
      "The Silence Compact",
      "Null Compact",
      "The Grays",
      "The Eradication",
      "The Unnamed",
      "The Null Procession"
    ]
  }
};
