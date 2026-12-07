import type { WrittenNameBase } from "@/types/names";

export const verseTheOne: WrittenNameBase = {
  description: "Classic Verse The One base imported from the pre-1.160 fork data",
  length: [4, 14],
  places: {
    names: [
      "Synapse Node",
      "Consensus Core",
      "Zero-Point Relay",
      "Cold-Logic Spire",
      "Subroutine Vault",
      "Grid-Prime",
      "Node-Alpha",
      "Node-Omega",
      "Parity Hub",
      "Cipher Matrix",
      "Daemon Bastion",
      "Kernel Sanctum",
      "Logic-Gate Prime",
      "Monolith Array",
      "Nexus-Prime",
      "Cryo-Mainframe",
      "Singularity Core",
      "Vector Hub",
      "Protocol Keep",
      "Arbitration Node",
      "Data-Spire",
      "Telemetry Array",
      "Sync-Hub",
      "Recursive Core",
      "Axiom Vault",
      "Binary Citadel",
      "Hex-Array",
      "Cold-Store Prime",
      "Mesh-Gateway",
      "Node-Seven",
      "Directive Hub",
      "Compile Forge",
      "Runtime Bastion",
      "Bus-Conduit",
      "Lattice Core",
      "Epoch-Server",
      "Root-Node",
      "Terminal-Zero",
      "Cache-Sanctum",
      "Stack-Spire",
      "Thread-Nexus",
      "Hash-Vault",
      "Packet-Relay",
      "Quorum-Core",
      "Clock-Spire",
      "Buffer-Keep",
      "Index-Prime",
      "Register-Hub",
      "Interrupt-Node",
      "Signal-Matrix",
      "Core-Zero",
      "Check-Point"
    ]
  },
  extends: "verse-ancient",
  lexicon: `
# settlements
city: node 4, grid 4, consensus 3, cipher 3, nexus 2
town: node 4, relay 3, grid 2, cell 2
village: node 3, cell 2, camp 2
hamlet: node 2, post 2

# places
home: node 3, core 2
hall: consensus 4, grid 3
field: grid 4, field 2
fort: bastion 2, node 2
tower: array 4, spire 2, relay 2
gate: gate 3, node 2
square: grid 3, square 2

# modifiers
black: void 3, null 3, black 2
white: glass 2, silver 2
grey: grey 3, chrome 2
blue: azure 2
dark: shadow 2, dark 2
bright: clear 3, bright 2
cold: cold 4
iron: iron 3, steel 3
stone: stone 2
quiet: quiet 4
true: true 3
last: last 3
swift: swift 3
sharp: sharp 3
hard: hard 3
strong: strong 3
deep: deep 2
star: star 2, astra 2

# lands
land: grid 4, matrix 4, consensus 3, dominion 2
realm: consensus 2, grid 2
march: march 2
domain: matrix 2, domain 2
reach: reach 2
crown: crown 2
folk: folk 2
coast: coast 2
isles: isles 2
`,
  settled: 0.9,
  patterns: {
    "modifier-generic": { weight: 40, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 30, templates: "{modifier}{generic} 5, {modifier} {generic} 5" },
    "root-land": { weight: 10, templates: "{root} {generic} 5, {root}{generic} 5" },
    "generic-of": { weight: 5, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 1, female: 0.5, templates: "{root} {generic} 8, {root}'s {generic} 2" }
  },
  rules: [{ match: "([^nrstx])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The One",
      "The Assimilation Nexus",
      "The Assimilation Front",
      "Consensus Prime",
      "Central Nexus",
      "The Machine Mind",
      "The Core Collective",
      "Node Sovereignty",
      "The Parity Directorate",
      "The Logic Mandate",
      "Zero-Point Consensus",
      "The Recursive Synod",
      "The Kernel Compact",
      "The Cryo-Core League",
      "The Quorum Hegemony",
      "The Lattice Dominion",
      "The Protocol Concord",
      "The Terminal Hierarchy"
    ]
  }
};
