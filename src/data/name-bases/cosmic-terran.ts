import type { WrittenNameBase } from "@/types/names";

export const cosmicTerran: WrittenNameBase = {
  description: "Rim-drift humans: frontier portmanteaus and surnames carried between the stars",
  length: [4, 12],
  places: {
    names: [
      "Harlan's Rest",
      "Dusthaven",
      "Meridian Flats",
      "Kepler Falls",
      "Wraithmoor",
      "Cobb Station",
      "Juniper Belt",
      "Saltfork",
      "Copperline",
      "Ashfall",
      "Longstar",
      "Vesper Gate",
      "Cooperton",
      "Halden Reach",
      "Timber Sky",
      "Wellspring",
      "Ironvale",
      "Brakerton",
      "Fallowfield",
      "Solace Bend",
      "Rover's Cross",
      "Halfway",
      "Prosperity",
      "Lastout",
      "Quarra",
      "Bendwater",
      "Stilwater",
      "Redrock",
      "Amber Dune",
      "Farrowgate",
      "Nyle Landing",
      "Palliser Bay",
      "Tessaly Vale",
      "Marrowfield",
      "Kinder Pass",
      "Vosk Hollow",
      "Petrichor Flats",
      "Cinder Road",
      "Bellwether",
      "Sook's Corner",
      "Juno Fields",
      "Marigold Terrace",
      "Stackyard",
      "Tinker's Row",
      "Halo Verde",
      "Coldwater Cut",
      "Crosswinds",
      "Dinmont",
      "Ember Row",
      "Whetstone",
      "Cayuse Wash",
      "Mirebolt",
      "Sunday Harbor",
      "Quail Run",
      "Terra Vale",
      "Verity Bluff",
      "Oxbow Sky"
    ]
  },
  extends: "cosmic-core",
  lexicon: `
# settlements
city: sprawl 4, port 3, hub 3, yard 2
town: station 4, camp 3, rest 3, stop 2
village: stead 3, claim 3, settlement 2
hamlet: rest 3, stop 2, camp 2

# places
home: homestead 4, hearth 2
farm: claim 4, grange 3, plot 2
hall: hall 3, exchange 2
field: flat 4, field 3, patch 2
fort: stockade 3, redoubt 3, keep 2
bridge: crossing 3, span 2
harbour: harbor 4, port 3, anchorage 2
valley: vale 3, draw 2
market: exchange 3, bazaar 2
mount: rise 3, bluff 3
shore: shore 3, strand 2
island: isle 3, rock 2
haven: haven 4, refuge 3
spring: spring 3, seep 2
meadow: lea 3, meadow 2
bay: bay 3, cove 2
tower: mast 3, watchtower 2
gate: gate 3, pass 2
landing: landing 4, dock 3
watch: watch 3, sentinel 2
beacon: beacon 3, flare 2
way: way 3, road 2
song: song 2
hope: hope 3
guard: guard 3

# modifiers
new: new 3, bright 2
old: old 3, first 2
great: grand 3, big 2
little: little 3, wee 2
long: long 3
broad: wide 3
high: high 3
low: low 2
north: north 3
south: south 3
east: east 3
west: west 3
black: black 3, soot 2
white: white 3, chalk 2
red: red 3, rust 2
green: green 3, sage 2
golden: gold 3, amber 2
grey: grey 3, ash 2
blue: blue 3, azure 2
bright: bright 3
cold: cold 3, frost 2
storm: storm 3
mist: haze 3, mist 2
night: night 3
sun: sol 3, sunny 2
moon: luna 3, moon 2
star: star 3, astra 2
fire: fire 3, ember 2
dawn: dawn 3, daybreak 2
dusk: dusk 2
silver: silver 3
iron: iron 3
stone: stone 3
salt: salt 2
fair: fair 3
free: free 3
far: far 3
last: last 3
true: true 2
quiet: quiet 3

# lands
land: land 4, reach 3
realm: union 3, realm 2
march: march 3, border 2
domain: territory 3, spread 2
reach: reach 4, expanse 3
country: country 2, land 2
folk: drift 3, folk 2
coast: coast 3, shore 2
isles: isles 3, keys 2
`,
  rules: [{ match: "([^lnrst])\\1+", replace: "$1" }],
  joining: ["of"],
  people: {
    male: {
      names: [
        "Harlan",
        "Cobb",
        "Jase",
        "Marcus",
        "Dev",
        "Wren",
        "Eli",
        "Roark",
        "Tobin",
        "Merek",
        "Silas",
        "Dax",
        "Quill",
        "Nyle",
        "Brander"
      ]
    },
    female: {
      names: [
        "Starla",
        "Juniper",
        "Mara",
        "Kaydi",
        "Vespera",
        "Rosalind",
        "Tess",
        "Immy",
        "Cass",
        "Winnie",
        "Verity",
        "Halo",
        "Quinta",
        "Sunny",
        "Marigold"
      ]
    }
  },
  settled: 0.5,
  patterns: {
    "modifier-generic": { weight: 38, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 32, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 10, templates: "{root} {generic} 5, {root}{generic} 5" },
    "generic-of": { weight: 5, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 2, female: 0.4, templates: "{root} {generic} 8, {root}'s {generic} 2" }
  },
  groups: {
    polities: [
      "Terran Drift",
      "Free Drift Compact",
      "Rim Assembly",
      "Settlers' Union",
      "Homestead Compact",
      "Wayfarers' League",
      "Frontier Cooperative",
      "Longstar Combine",
      "Drifters' Congress",
      "Free Settlements",
      "Rover Compact",
      "Outer Commons",
      "The Long Haul",
      "Skyfield Union",
      "Prosperity Compact",
      "Wanderers' Accord",
      "Border Trails Union",
      "Cinder Road Combine",
      "Free Holds",
      "Rimline Cooperative",
      "Crosswinds Assembly",
      "Lastout League"
    ]
  }
};
