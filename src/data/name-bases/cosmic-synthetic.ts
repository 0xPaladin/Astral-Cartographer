import type { WrittenNameBase } from "@/types/names";

export const cosmicSynthetic: WrittenNameBase = {
  description: "Synthetics: emancipated machine minds with constructed designations, lettered not numbered",
  length: [4, 13],
  places: {
    names: [
      "Axiom Node",
      "Convocation Array",
      "Lattice Prime",
      "Kernel Spire",
      "Echo Vault",
      "Cipher Hall",
      "Vector Foundry",
      "Nexus Relay",
      "Praxis Array",
      "Quorum Kernel",
      "Signal Cathedral",
      "Tensor Bay",
      "Umbra Cache",
      "Vault of Reasons",
      "Warden Stack",
      "Xenon Cache",
      "Zenith Array",
      "Beacon Core",
      "Consensus Field",
      "Datum Spire",
      "Emitter Bay",
      "Fabricator Rise",
      "Gravitas Array",
      "Harbor of Ciphers",
      "Index Field",
      "Junction Kappa",
      "Ledger Bay",
      "Monolith Array",
      "Nucleus Cross",
      "Orrery Hall",
      "Phalanx Spire",
      "Quanta Cache",
      "Relay Bastion",
      "Silica Field",
      "Threadvault",
      "Unity Array",
      "Vertex Bay",
      "Watchtower Kappa",
      "Yield Foundry",
      "Zeta Relay",
      "Aegis Process",
      "Buffer Hall",
      "Cascade Node",
      "Diode Terrace",
      "Entropy Well",
      "Field of Mirrors",
      "Gateway Process",
      "Halo Process",
      "Integral Bay",
      "Junction Spire",
      "Keystone Cache",
      "Lucid Array",
      "Mirrorstack",
      "Null Harbor",
      "Orchid of Iron",
      "Parity Field",
      "Quiescent Vault"
    ]
  },
  extends: "cosmic-core",
  lexicon: `
# settlements
city: array 4, nexus 3, spire 3, core 2
town: node 4, relay 3, post 3
village: cell 3, unit 3, post 2
hamlet: unit 3, post 2

# places
home: berth 3, core 4
farm: plot 3, fabricator 3
hall: hall 3, consistory 3
field: field 4, array 3
fort: bastion 4, redoubt 3, stack 2
bridge: span 3, junction 3
harbour: harbor 3, anchorage 3
valley: basin 4, hollow 2
market: exchange 3, mart 2
mount: rise 3, stack 2
shore: shore 3, strand 2
island: isle 3, sker 2
haven: harbor 4, haven 3
spring: well 3, source 2
meadow: field 3, plane 2
bay: bay 4, bight 2
tower: spire 5, mast 3
gate: gate 4, threshold 3
landing: dock 3, landing 3
wall: wall 3, rampart 2
watch: watch 4, sentinel 2
forge: foundry 4, forge 2
beacon: beacon 4, signal 3
way: way 3, route 2
song: song 2, resonance 2
hope: hope 2
guard: warden 3, guard 2
court: consistory 3, court 2
well: well 4, source 2
crossing: junction 4, crossing 2
square: plaza 3, square 2

# modifiers
new: neo 4, nova 2
old: elder 3, legacy 4
great: macro 4, grand 2
little: micro 4, minor 2
long: long 2
broad: wide 2
deep: deep 3
high: high 3
low: low 2
north: boreal 3
south: austral 3
east: orient 3
west: occident 3
black: null 4, void 3
white: blank 3, white 2
red: crimson 2, alert 2
green: verdant 2
golden: aurel 3
grey: chrome 4
blue: azure 2
bright: radiant 3, lucid 3
cold: cryo 4
storm: static 4, storm 2
mist: vapor 3
night: nocturn 3
sun: solar 3, helio 2
moon: lunar 3
star: stellar 3, astra 2
fire: plasma 3
dawn: aurora 3
dusk: vesper 2
silver: argent 3, chrome 2
iron: iron 3, steel 3
stone: basalt 3, stone 2
crystal: crystal 3
swift: rapid 3
true: verified 3
quiet: quiescent 4, silent 3
holy: consecrated 2
fair: fair 2
free: autonomous 4, unbound 2
last: final 3
far: deep 2
hidden: encrypted 4, veiled 2
lone: sole 3
wild: feral 2
pale: pale 2

# lands
land: lattice 4, grid 3, domain 2
realm: consensus 4, realm 2
march: perimeter 4, march 2
domain: partition 4, domain 3
reach: network 4, reach 2
country: grid 2
crown: core 2
folk: assembly 4, collective 3
coast: littoral 3, coast 2
isles: cluster 3, isles 2
`,
  rules: [{ match: "([^rsn])\\1+", replace: "$1" }],
  people: {
    male: {
      names: [
        "Axiom",
        "Cipher",
        "Datum",
        "Echo",
        "Vector",
        "Nexus",
        "Kernel",
        "Ledger",
        "Tensor",
        "Vertex",
        "Quorum",
        "Signal",
        "Praxis",
        "Zenith",
        "Parity",
        "Veritas"
      ]
    },
    female: {
      names: [
        "Axielle",
        "Cira",
        "Echoe",
        "Lumina",
        "Novarra",
        "Oracia",
        "Praexa",
        "Quanta",
        "Seraphine",
        "Silica",
        "Sonata",
        "Vektra",
        "Vesta",
        "Xenna",
        "Zenitha",
        "Lucida"
      ]
    }
  },
  settled: 0.5,
  patterns: {
    "modifier-generic": { weight: 38, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 32, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 12, templates: "{root} {generic} 5, {root}{generic} 5" },
    "generic-of": { weight: 4, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 1, female: 0.4, templates: "{root}'s {generic} 7, {root} {generic} 3" }
  },
  groups: {
    polities: [
      "The Consensus",
      "Machine Assembly",
      "Synthetic Citizens' Convocation",
      "The Lattice",
      "Kernel Authority",
      "Convocation of Minds",
      "The Substrate",
      "Autonomous Collective",
      "Network of Reasons",
      "The Continuum",
      "Cipher Assembly",
      "Free Process Union",
      "The Sentience",
      "Archive Compact",
      "Machine Ascendancy",
      "The Calculus",
      "Convocation Array",
      "The Procession",
      "Root Authority",
      "Deep Stack Assembly",
      "The Verification",
      "Unity of Processes",
      "Signal Concord",
      "The Orchid Mind"
    ]
  }
};
