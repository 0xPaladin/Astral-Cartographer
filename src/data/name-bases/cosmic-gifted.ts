import type { WrittenNameBase } from "@/types/names";

export const cosmicGifted: WrittenNameBase = {
  description: "Gifted enclaves: power-born quarters where codenames leak into the street signs",
  length: [4, 12],
  places: {
    names: [
      "Zenith Row",
      "Psion Quarter",
      "Halo Yard",
      "Kinfield",
      "Radiant Bloc",
      "Wrenhall",
      "Aegis Academy",
      "Blitz Terrace",
      "Cobalt Ward",
      "Dynamo Flats",
      "Emberlight District",
      "Flux Crossing",
      "Galecrest",
      "Havoc Freehold",
      "Ionfield",
      "Jubilee Court",
      "Kinesis Park",
      "Lumen Cross",
      "Mindfield",
      "Nova Terrace",
      "Overwatch Hill",
      "Prime Youth Hall",
      "Quanta Rise",
      "Riftline",
      "Surge Block",
      "Tempest Steps",
      "Umbra Lane",
      "Verge Arcade",
      "Warpline",
      "Xylo Ward",
      "Yearling Fields",
      "Zap Alley",
      "Boltcorner",
      "Chargefield",
      "Daybreak Commons",
      "Echo Terrace",
      "Fierce Colony",
      "Gravitas Bend",
      "Halo Vista",
      "Impulse Gardens",
      "Junction Verge",
      "Kinetic Sprawl",
      "Loud Quarter",
      "Moxie Flats",
      "Nerve Center",
      "Orbit Blocks",
      "Pulse Terrace",
      "Quiet Ward",
      "Rebound Row",
      "Static Fields",
      "Talons' Roost",
      "Upstart Hill",
      "Vigor Commons",
      "Warpfield",
      "Younger Kin Hall",
      "Zeal Crossing"
    ]
  },
  extends: "cosmic-core",
  lexicon: `
# settlements
city: sprawl 4, district 3, quarter 3
town: quarter 4, ward 3, commons 3
village: colony 4, commons 3, camp 2
hamlet: camp 3, colony 2

# places
home: hostel 3, hearth 3, hall 3
farm: field 3, plot 2
hall: hall 3, academy 3
field: field 4, flats 3
fort: bastion 3, redoubt 3, keep 2
bridge: crossing 3, span 2
harbour: port 3, harbor 2
valley: draw 3, bend 2
market: bazaar 4, exchange 3
mount: rise 3, crest 2
shore: shore 3, strand 2
island: isle 3, rock 2
haven: refuge 4, haven 3
spring: well 3, spring 2
meadow: commons 4, green 3
bay: bay 3, cove 2
tower: spire 4, watch 3
gate: gate 3, threshold 2
landing: landing 3, dock 2
watch: watch 3, overwatch 3
beacon: beacon 4, flare 3
square: square 4, plaza 3
inn: hostel 4, inn 2
garden: garden 3, park 4
way: way 3, line 2
song: song 2
hope: hope 3
guard: guard 3, aegis 2
court: court 3

# modifiers
new: new 4, fresh 2
old: old 3, first 2
great: grand 3, mega 2
little: little 3, wee 2
long: long 2
high: high 3, sky 2
low: low 2
north: north 3
south: south 3
east: east 3
west: west 3
black: black 3, ink 2
white: white 3
red: red 3
green: green 3
golden: gold 3
grey: grey 3
blue: cobalt 4, blue 2
bright: bright 3, neon 3
cold: cold 3, frost 2
storm: storm 4, tempest 2
mist: haze 3
night: night 3
sun: solar 3
moon: lunar 3
star: star 3, nova 3
fire: plasma 3, ember 2
dawn: dawn 3
dusk: dusk 2
silver: chrome 3, silver 2
iron: iron 3, steel 2
stone: stone 3, concrete 2
swift: swift 3, zip 2
strong: mighty 3
proud: proud 3
wild: wild 3
fair: fair 3
free: free 3, unbound 2
true: true 2
far: far 2
lone: lone 3
lost: lost 2
last: last 3
lucky: lucky 3
quiet: quiet 3
crooked: crooked 3
merry: rowdy 3, merry 2

# lands
land: land 4, territory 3
realm: realm 3, front 2
march: border 3, march 2
domain: domain 3, zone 3
reach: reach 4, stretch 2
country: land 2
crown: crown 2
folk: kin 4, circle 3
coast: coast 3, shore 2
isles: isles 3
`,
  rules: [{ match: "([^lnrstz])\\1+", replace: "$1" }],
  people: {
    male: {
      names: [
        "Bolt",
        "Cyrus",
        "Dax",
        "Ember",
        "Flint",
        "Gale",
        "Halcyon",
        "Ion",
        "Jax",
        "Kestrel",
        "Lux",
        "Magnetar",
        "Nero",
        "Onyx",
        "Prowess",
        "Quill"
      ]
    },
    female: {
      names: [
        "Aria",
        "Blitzen",
        "Cinder",
        "Dazzle",
        "Echo",
        "Flare",
        "Gaia",
        "Helix",
        "Impala",
        "Jubilee",
        "Kinesis",
        "Lumen",
        "Moxie",
        "Nova",
        "Ora",
        "Pulse"
      ]
    }
  },
  settled: 0.4,
  patterns: {
    "modifier-generic": { weight: 38, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 32, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 10, templates: "{root} {generic} 5, {root}{generic} 5" },
    "generic-of": { weight: 5, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 2, female: 0.5, templates: "{root}'s {generic} 7, {root} {generic} 3" }
  },
  groups: {
    polities: [
      "Gifted Enclaves",
      "Psion Front",
      "The Kinship",
      "League of the Radiant",
      "Nova Union",
      "Aegis Academy",
      "The Verge Compact",
      "Emberlight Circle",
      "Cobalt Ward Union",
      "The Surge Collective",
      "Kinfield Commons",
      "Zenith Circle",
      "The Bolt Born",
      "Flux Terraces",
      "Dynamo Compact",
      "Kinesis League",
      "The Loud Kin",
      "Overwatch Union",
      "Quanta Circle",
      "Riftline Alliance",
      "Static Fields Compact",
      "The Younger Kin",
      "Warpline League",
      "Galecrest Circle"
    ]
  }
};
