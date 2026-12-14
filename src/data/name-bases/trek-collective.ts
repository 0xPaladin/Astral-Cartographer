import type { WrittenNameBase } from "@/types/names";

export const trekCollective: WrittenNameBase = {
  description: "Cybernetic hive-collectives: grid-matrix designations of omnimatrices, cubes and assimilation nodes",
  length: [4, 13],
  places: {
    names: [
      "Omnimatrix",
      "Nexus Zero",
      "Node Alpha",
      "Grid Prime",
      "Lattice One",
      "Subnode",
      "Vector Hub",
      "Core Matrix",
      "Relay Prime",
      "Beacon Zero",
      "Array One",
      "Sector Grid",
      "Link Matrix",
      "Sphere Prime",
      "Cube Harbor",
      "Dais Zero",
      "Conduit One",
      "Pulse Node",
      "Grid Alpha",
      "Node Prime",
      "Sync Hub",
      "Mesh Core",
      "Vector Zero",
      "Hive Matrix",
      "Axis Prime",
      "Stratum One",
      "Lattice Hub",
      "Subspace Gate",
      "Shard Zero",
      "Vault Matrix",
      "Anchor Node",
      "Cluster One",
      "Protocol Hub",
      "Domain Zero",
      "Grid Spire",
      "Link Zero",
      "Relay Matrix",
      "Core Hub",
      "Mesh One",
      "Node Beta",
      "Grid Beta",
      "Sphere One",
      "Vector One",
      "Pulse Hub",
      "Axis Zero",
      "Stratum Zero",
      "Conduit Zero",
      "Array Zero",
      "Beacon One",
      "Sync Node",
      "Hive Node",
      "Cluster Zero",
      "Vault Zero",
      "Shard One",
      "Matrix Prime",
      "Mesh Zero",
      "Nexus One",
      "Subnode One",
      "Sector One",
      "Relay One"
    ]
  },
  extends: "trek-core",
  lexicon: `
# settlements
city: omnimatrix 4, nexus 4, hub 3, core 2
town: matrix 4, node 3, conduit 3, array 2
village: subnode 3, cell 3, relay 2
hamlet: node 3, relay 2

# places
home: alcove 4, node 2
hall: nexus 4, hub 2
fort: bastion-grid 3, sphere 2
tower: spire 4, beacon 3
gate: vector-gate 4, conduit 2

# modifiers
new: adaptive 3, prime 3
old: primary 3, root 2
great: grand 3, central 3
black: obsidian 3, void 2
grey: chrome 4, steel 3
cold: cryo 4, zero 3
iron: steel 4, alloy 3
strong: unified 3

# lands
land: lattice 4, matrix 4, grid 3
realm: collective 4, hive 2
domain: sector 3, continuum 2
`,
  settled: 0.7,
  patterns: {
    "modifier-generic": { weight: 36, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 30, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 14, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 10, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 2, female: 0.5, templates: "{root} {generic} 8, {root}'s {generic} 2" }
  },
  rules: [{ match: "([^srlm])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The Lattice",
      "The Collective",
      "Omnimatrix Concord",
      "Assimilation Grid",
      "Cybernetic Hive",
      "Central Matrix",
      "Nexus Authority",
      "Conduit Network",
      "Mesh Collective",
      "The Continuum",
      "Prime Consensus",
      "Adaptive Swarm",
      "Subspace Grid",
      "Unified Matrix",
      "Core Assembly",
      "Vector Dominion",
      "Hive Lattice",
      "Node Collective",
      "Grid Ascendancy",
      "Silicon Mandate"
    ]
  }
};
