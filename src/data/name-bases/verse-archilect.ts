import type { WrittenNameBase } from "@/types/names";

export const verseArchilect: WrittenNameBase = {
  description: "Verse Archilect: machine geometry, foundries and lattices over the Celestial Accord root",
  extends: "verse-accord",
  length: [5, 15],
  places: {
    names: [
      "Foundry Verge",
      "Solace",
      "Resonance Spire",
      "Vault Eternal",
      "Deep Transit",
      "Microforge Epsilon",
      "Charged Epsilon",
      "Axiom Core",
      "Kepler Prime",
      "Poinsot",
      "Dodecahedron",
      "Icosahedron",
      "Octahedron",
      "Tetrahedron",
      "Hexahedron",
      "Stellated Core",
      "Great Slingshot",
      "Wright Foundry",
      "Myrmidon Trench",
      "Scolar Vault",
      "Prime Lattice",
      "Bronze Shell",
      "Silver Polyhedron",
      "Golden Circuit",
      "Iron Manifold",
      "Vector Prime",
      "Calculus Ring",
      "Theorem Orbital",
      "Blueprint Anchor",
      "Tangent Station",
      "Asymptote",
      "Parallax Forge",
      "Gyroscope",
      "Harmonic Node",
      "Cybernetic Reach",
      "Membrane Prime",
      "Scaffolding",
      "Catapult Alpha",
      "Conduit Anchor",
      "Waystation Prime",
      "Tesseract Forge",
      "Hyperalloy",
      "Quantum Glyph",
      "Equilibrium",
      "Symmetry Core",
      "Optimum",
      "Precision Ring",
      "Iteration Zero",
      "Convergence Node",
      "Singularity Forge",
      "Mersenne",
      "Euler Spire",
      "Gauss Orbital",
      "Riemann Reach",
      "Noether Vault",
      "Hilbert Space",
      "Topology Prime",
      "Geodesic Ring",
      "Fractal Spindle",
      "Tensor Gate",
      "Eigenvalue",
      "Modulus",
      "Radiant Matrix",
      "Crystalline Logic",
      "Kinetic Foundry",
      "Aethelgard Forge",
      "Vanguard Shell",
      "Orrery Prime",
      "Chronometric Core",
      "Automaton Cradle",
      "Synapse Array",
      "Fulcrum Prime",
      "Meridian Forge",
      "Zenith Manifold",
      "Apogee Ring"
    ]
  },
  lexicon: `
# settlements
city: prime 4, node 3, lattice 3, core 2
town: node 4, relay 3, foundry 2, forge 2
village: array 3, node 2, station 2
hamlet: station 3, post 2

# places
home: shell 3, core 2
farm: foundry 3, forge 2
hall: consensus 3, core 2
field: grid 3, array 2
wood: lattice 3, garden 2
hill: rise 2
fort: bastion 2, redoubt 2, aegis 2
bridge: span 2
harbour: dock 2, station 2
valley: trench 2
market: exchange 3, market 2
castle: bastion 3, citadel 2
mount: peak 2, array 2
island: platform 3, world 2
lake: reservoir 3
haven: haven 2
tower: array 3, obelisk 2, spire 2
pass: gate 2, junction 2
gate: gate 4, junction 3, threshold 2
forge: forge 4, foundry 3
square: grid 2, square 2
beacon: beacon 3, array 2
cave: vault 3, core 2
mine: mine 3, forge 2
temple: core 3, sanctum 2

# modifiers
new: neo 3, prime 2
old: prime 2, first 2
great: prime 3, grand 2
little: minor 3
high: prime 2, high 2
black: obsidian 3, iron 2
white: chrome 3, silver 2
red: crimson 2
green: verdant 2
golden: aurum 3, gold 2
grey: chrome 2, silver 2
blue: azure 2
bright: radiant 2
stone: stone 2, alloy 2
iron: iron 3, ferrum 2
cold: cryo 3
storm: flux 2
night: night 2
star: astra 3, vector 2
fire: plasma 2
silver: chrome 2, silver 2
gold: aurum 2
crystal: crystal 2
quiet: quiet 2
fair: optimal 3, prime 2
true: true 2
last: omega 2
far: far 2

# lands
land: lattice 3, manifold 3, array 2, verge 2
realm: lattice 2, manifold 2
march: array 2, verge 2
domain: manifold 2, lattice 2
reach: array 3, manifold 2
crown: prime 2
folk: chorus 2
coast: verge 2
isles: arrays 2
`,
  settled: 0.4,
  patterns: {
    "modifier-generic": { weight: 35, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 30, templates: "{modifier}{generic} 5, {modifier} {generic} 5" },
    "root-land": { weight: 12, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 8, templates: "{generic} of {root} 6, {root} {generic} 4" },
    "owner-generic": { weight: 2, female: 0.4, templates: "{root} {generic} 6, {root}'s {generic} 4" }
  },
  rules: [{ match: "([^lrt])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The Archilect Chorus",
      "The Wrights",
      "The Myrmidons",
      "The Scolars",
      "Haven Foundry",
      "The Optimal Haven",
      "The Foundry Verge",
      "The Design Consensus",
      "The Prime Manifold",
      "The Geometric Synod",
      "The Polyhedral Accord",
      "The Forge Primarchs",
      "The Vault Eternal",
      "The Resonance Directorate",
      "The Blueprint Collective",
      "The Orbital Architects",
      "The Slingshot Authority",
      "The Stellar Engineers",
      "The Cybernetic Continuum",
      "The Axiom Assembly",
      "The Eternal Order",
      "The Great Scaffolding",
      "The Tessera Compact",
      "The Calculus Choir"
    ]
  }
};
