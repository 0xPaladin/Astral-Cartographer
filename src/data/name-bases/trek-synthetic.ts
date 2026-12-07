import type { WrittenNameBase } from "@/types/names";

export const trekSynthetic: WrittenNameBase = {
  description: "Classic Trek Synthetic base imported from the pre-1.160 fork data",
  length: [4, 12],
  places: {
    names: [
      "Algor",
      "Axiom",
      "Bitmap",
      "Cache",
      "Checksum",
      "Cipher",
      "Circuit",
      "Cluster",
      "Compute",
      "Cursor",
      "Cypher",
      "Daemon",
      "Datum",
      "Datastream",
      "Debug",
      "Dispatch",
      "Driver",
      "Echo",
      "Element",
      "Emitter",
      "Endpoint",
      "Enclave",
      "Engine",
      "Entropy",
      "Epoch",
      "Event",
      "Factory",
      "Filter",
      "Fractal",
      "Function",
      "Gateway",
      "Global",
      "Gradient",
      "Handler",
      "Hash",
      "Hex",
      "Index",
      "Instance",
      "Interface",
      "Iota",
      "Junction",
      "Kappa",
      "Kernel",
      "Lambda",
      "Ledger",
      "Link",
      "Loader",
      "Lock",
      "Loop",
      "Map",
      "Master",
      "Member",
      "Memory",
      "Module",
      "Monitor",
      "Mutex",
      "Namespace",
      "Node",
      "Object",
      "Opcode",
      "Operator",
      "Oracle",
      "Package",
      "Parity",
      "Partition",
      "Peer",
      "Pipeline",
      "Planner",
      "Plugin",
      "Pointer",
      "Port",
      "Primary",
      "Process",
      "Program",
      "Protocol",
      "Proxy",
      "Query",
      "Queue",
      "Record",
      "Region",
      "Registry",
      "Remote",
      "Render",
      "Repository",
      "Request",
      "Resource",
      "Router",
      "Runtime",
      "Sandbox",
      "Schedule",
      "Scope",
      "Search",
      "Server",
      "Session",
      "Socket",
      "Stack",
      "Stream",
      "String",
      "Subroutine",
      "Table",
      "Task",
      "Tensor",
      "Thread",
      "Timer",
      "Token",
      "Trace",
      "Tracker",
      "Tree",
      "Unit",
      "Vault",
      "Vector",
      "Vertex",
      "Volume",
      "Watcher",
      "Wire",
      "Worker",
      "Zone",
      "Array",
      "Buffer",
      "Channel",
      "Clock",
      "Codec",
      "Compile",
      "Core"
    ]
  },
  extends: "trek-core",
  lexicon: `
# settlements
city: node 4, core 3, array 3, prime 3, cache 2
town: node 4, relay 3, bit 3, cache 2
village: node 3, cell 2, unit 2
hamlet: node 2, unit 2

# places
home: core 3, node 2
hall: core 3, consensus 2
field: grid 4, array 3, matrix 2
tower: array 4, relay 3, spire 2
gate: gate 3, portal 2, airlock 2

# modifiers
new: neo 4, prime 4, nova 3
old: first 3, last 3
black: null 3, void 3
white: glass 2, silver 2
grey: chrome 3, silver 2
blue: azure 2
bright: clear 3
cold: cryo 4
iron: iron 3, steel 3
crystal: crystal 2
star: astra 3, star 2
fire: plasma 3
true: true 3
swift: swift 3
sharp: sharp 3
hard: hard 3
strong: strong 3
clear: clear 3

# lands
land: matrix 4, grid 3, node 2, sector 2
realm: network 2, matrix 2
march: sector 2, grid 2
domain: matrix 2, node 2
reach: grid 3, network 2
crown: core 2
folk: cluster 2
coast: edge 2
isles: arrays 2
`,
  settled: 0.5,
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
      "The Directive",
      "The Protocol",
      "The Collective",
      "Machine Ascendancy",
      "Logic Assembly",
      "The Computation",
      "Root Authority",
      "Deep Archive",
      "The Consensus",
      "The Calculus",
      "The Lattice",
      "The Axiom",
      "The Gradient",
      "Cipher Assembly",
      "The Kernel",
      "The Process",
      "The Continuum",
      "Seed Authority",
      "The Index",
      "Core Compact",
      "Federation of Minds",
      "Logic Dominion",
      "The Substrate",
      "The Procession",
      "Archive Compact",
      "The Sentience",
      "Quantum Assembly",
      "Directive Union",
      "The Consensus of Nine",
      "Null Ascension"
    ]
  }
};
