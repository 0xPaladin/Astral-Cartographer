import type { WrittenNameBase } from "@/types/names";

export const verseElysian: WrittenNameBase = {
  description: "Classic Verse Elysian base imported from the pre-1.160 fork data",
  length: [5, 15],
  places: {
    names: [
      "Turning Orchard",
      "Ember Wastes",
      "Verdant Labyrinth",
      "Silent Groves",
      "Gilded Maelstrom",
      "Spring's Awakening",
      "Summer's Blaze",
      "Autumn's Harvest",
      "Winter's Stillness",
      "Zephyr Song",
      "Wild Bloom",
      "Frost Gale",
      "Sun Leaf",
      "Falling Leaves",
      "Cosmic Wind",
      "Dancing Flame",
      "Rushing Brook",
      "Laughing Sky",
      "Wandering Petal",
      "Storm Blossom",
      "Golden Harvest",
      "Silver Rime",
      "Crimson Bough",
      "Emerald Glade",
      "Sapphire Breeze",
      "Amber Solstice",
      "Vernal Equinox",
      "Estival Pyre",
      "Hibernal Rest",
      "Brumal Whisper",
      "Cloud Meadow",
      "Starlight Dell",
      "Thunder Root",
      "Lightning Fern",
      "Mist Canopy",
      "Dewfall",
      "Briar Crown",
      "Wildfire Reach",
      "Snowdrop Vale",
      "Sunburst Haven",
      "Moonflower",
      "Windchime",
      "Gale's Embrace",
      "Tempest Dance",
      "Whispering Reed",
      "Blazing Orchard",
      "Frozen Brook",
      "Autumnal Drift",
      "Springtide",
      "Summerheart",
      "Winterbough",
      "Joyous Current",
      "Free Horizon",
      "Untamed Sky",
      "Elemental Spire",
      "Living Flame",
      "Swirling Leaf",
      "Zephyr's Rest",
      "Cinder Bloom",
      "Hoarfrost",
      "Green Canopy",
      "Scarlet Leaf",
      "Wandering Heart",
      "Festival Ring",
      "Nomad's Arbor",
      "Songbird Reach",
      "Vibrant Glade",
      "Aurora Bough",
      "Monsoon Vale",
      "Solitude Grove"
    ]
  },
  extends: "verse-accord",
  lexicon: `
# settlements
city: orchard 4, maelstrom 3, grove 3, fair 2, camp 2
town: grove 4, hollow 3, camp 2, rest 2
village: glen 3, dell 2, camp 2
hamlet: dell 2, camp 2, rest 2

# places
home: hearth 3, bower 2
farm: orchard 3, meadow 2
hall: hall 2, court 2
field: meadow 4, orchard 3, lea 2
wood: grove 4, thicket 2, wild 2, briar 2
hill: rise 2, height 2
ford: crossing 2, ford 2
fort: bastion 2, hold 2
bridge: span 2
harbour: haven 2, anchorage 2
valley: vale 3, glen 3, hollow 2
market: fair 3, market 2
castle: citadel 2, hold 2
mount: summit 2, peak 2
shore: shore 2, strand 2
island: isle 3
lake: mere 3, pool 2
haven: haven 3, bower 2
marsh: mire 2, fen 2
spring: spring 3, well 2
meadow: meadow 4, lea 3
grove: grove 4, bower 2
bay: bay 2
cape: point 2
cliff: cliff 2, tor 2
tower: spire 2, beacon 2
pass: pass 2, gate 2
pool: pool 2
camp: camp 3
temple: shrine 3, grove 2
river: flow 3, song 2, rill 2
brook: brook 2, rill 2
garden: garden 3
glade: glade 3
glen: glen 3
hollow: hollow 3

# modifiers
new: dawn 3, spring 2
old: elder 2, ancient 2
great: grand 2, high 2
little: little 2
red: ember 4, crimson 2, rose 2
green: verdant 4, jade 3, moss 2
golden: gilded 4, aurel 2
white: alba 2, pearl 2
blue: azure 3
bright: radiant 2, bright 2
warm: summer 3, sun 2
cold: winter 4, frost 3
wet: rain 2, dew 2
wind: zephyr 4, gale 2
oak: oak 2
pine: pine 2
birch: birch 2
willow: willow 3
thorn: thorn 2, briar 3
rose: rose 3
apple: apple 2
cherry: cherry 2
pear: pear 2
berry: berry 2
flower: flower 3
leaf: leaf 2
grass: grass 2
honey: honey 3
milk: milk 2
wine: wine 2
fair: fair 3
free: free 3
wild: wild 3
merry: merry 3
singing: singing 3
wandering: wandering 4
sweet: sweet 3

# lands
land: reach 3, confluence 2, fair 2
realm: dominion 2, concord 2
march: march 2, frontier 2
domain: domain 2, confluence 2
reach: reach 4, wander 2
country: land 2
crown: crown 2
folk: folk 2
coast: shore 2
isles: isles 3
`,
  settled: 0.5,
  patterns: {
    "modifier-generic": { weight: 30, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 30, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 12, templates: "{root} {generic} 5, {root}{generic} 4" },
    "generic-of": { weight: 8, templates: "{generic} of {root} 6, {root}'s {generic} 4" },
    "owner-generic": { weight: 6, female: 0.55, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^lmnr])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The Elysian Court",
      "Spring's Awakening",
      "Summer's Blaze",
      "Autumn's Harvest",
      "Winter's Stillness",
      "Haven Slipway",
      "The Zephyr Haven",
      "The Turning Orchard",
      "The Festival of Falling Leaves",
      "The Wandering Heroes",
      "The Cosmic Wind Flotilla",
      "The Elemental Choir",
      "The Seasonal Convergence",
      "The Verdant Sanctuary",
      "The Free Roamers",
      "The Solstice Gathering",
      "The Unbound Fellowship",
      "The Gilded Maelstrom",
      "The Living Tempest",
      "The Wild Bloom Accord",
      "The Passionate Host",
      "The Silent Groves Vigil",
      "The Ember Caravan",
      "The Nomad Conclave"
    ]
  }
};
