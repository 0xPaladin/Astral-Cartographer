import type { WrittenNameBase } from "@/types/names";

export const cosmicRavager: WrittenNameBase = {
  description: "Free Ravager Clans: salvage-creole ports stitched from junk, rust and bravado",
  length: [4, 12],
  places: {
    names: [
      "Junkhaul",
      "Rustgate",
      "Slagtown",
      "Broken Keel",
      "Mottle Stand",
      "Boltbone",
      "Scrapper Bay",
      "Gasket Row",
      "Pitstop",
      "Raggmork",
      "Tinshanty",
      "Crankshaft",
      "Wrenchhaven",
      "Dented Halo",
      "Grapnel Dock",
      "Skiffwreck",
      "Clanker Field",
      "Fusebox",
      "Ballast",
      "Bilgewater",
      "Chum Bucket",
      "Spitvalve",
      "Grimy Quay",
      "Hullbreaker",
      "Tatterfall",
      "Scavenge Reach",
      "Cutlass Junction",
      "Shanty Keel",
      "Plunder Shallows",
      "Bottlecaps",
      "Rats' Nest",
      "Piston Flats",
      "Kettleburn",
      "Cinderhold",
      "Sprocket Rise",
      "Lucky Strut",
      "Vulture Perch",
      "Grog Port",
      "Nailbite",
      "Scupper Lane",
      "Torque Row",
      "Winch Yard",
      "Zipline",
      "Hogshead",
      "Fathom Scratch",
      "Boiler Camp",
      "Ratchet Rest",
      "Magnet Cove",
      "Scaffold Bay",
      "Tinroof",
      "Crankcase",
      "Grapple Gut",
      "Slush Fund",
      "Toolbox",
      "Wrecker's Glory",
      "Brassknuckle",
      "Lootpile"
    ]
  },
  extends: "cosmic-core",
  lexicon: `
# settlements
city: sprawl 4, port 3, yard 3
town: shanty 4, camp 3, dock 3
village: camp 4, stop 3, patch 2
hamlet: stop 4, shack 2

# places
home: shack 4, berth 3
farm: patch 3, scrapfield 3
hall: hall 3, mess 3
field: flats 3, patch 3
fort: scrapwall 3, stockade 3, fort 2
bridge: crossing 3, gangway 3
harbour: dock 5, port 4, anchorage 2
valley: draw 3, gully 3
market: bazaar 4, fence 3
mount: rise 3, heap 3
shore: shore 3, scavenge 2
island: sker 3, rock 2, hulk 2
haven: haven 4, refuge 3
spring: seep 3, tap 2
meadow: flats 3
bay: bay 3, cove 3
tower: mast 3, derrick 3
gate: gate 4, airlock 3
landing: landing 4, berth 3
camp: camp 4, sprawl 2
den: den 3, nest 3
nest: nest 4, roost 2
roost: roost 3
way: way 3, track 2
song: shanty 3, song 2
hope: luck 3
guard: watch 3, muscle 2
beacon: flare 4, beacon 3

# modifiers
new: shiny 3, new 2
old: beat 3, old 2, worn 2
great: big 3, grand 2
little: little 3, wee 2
long: long 3
broad: wide 3
high: high 3, stacked 2
low: low 2
black: black 3, soot 2
white: chalky 3, white 2
red: red 3, rust 4
green: green 3, moldy 2
golden: gold 3, brass 3
grey: grey 3, grimy 3
blue: blue 3
bright: bright 3, flashy 2
cold: cold 3, frozen 2
storm: storm 3
mist: smog 4, haze 2
night: night 3
sun: sol 3, sunburnt 2
moon: luna 3, moon 2
star: star 3
fire: fire 3, burnin 2
iron: iron 4, scrap 3
stone: stone 3, concrete 2
salt: salt 3
red: rust 4, red 3
lucky: lucky 4
last: last 3
free: free 3
far: far 2
quiet: quiet 2
grim: grim 3

# lands
land: sprawl 4, land 3
realm: kingdom 2, racket 3
march: stretch 3, march 2
domain: turf 4, patch 2
reach: reach 4, stretch 3
country: land 2
crown: crown 2
folk: clan 4, crew 3, mob 2
coast: coast 3, shore 2
isles: isles 3, sker 2
`,
  rules: [{ match: "([^lrn])\\1+", replace: "$1" }],
  people: {
    male: {
      names: [
        "Brix",
        "Junkett",
        "Rusty",
        "Mott",
        "Gasket",
        "Kraggs",
        "Pit",
        "Wrench",
        "Scud",
        "Bolt",
        "Hauler",
        "Skiv",
        "Torque",
        "Grapp",
        "Dredge",
        "Fathom"
      ]
    },
    female: {
      names: [
        "Jinxa",
        "Roughkeel",
        "Marny",
        "Scrapjack",
        "Winch",
        "Bilge",
        "Tessa",
        "Kettle",
        "Piston",
        "Magpie",
        "Shiv",
        "Grouse",
        "Lucky",
        "Chum",
        "Ratcha",
        "Spanner"
      ]
    }
  },
  settled: 0.4,
  patterns: {
    "modifier-generic": { weight: 38, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 32, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 10, templates: "{root} {generic} 5, {root}{generic} 5" },
    "generic-of": { weight: 5, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 2, female: 0.5, templates: "{root}'s {generic} 6, {root} {generic} 4" }
  },
  groups: {
    polities: [
      "Free Ravager Clans",
      "Clan of the Broken Keel",
      "Junkhaul Combine",
      "Scrapper Guilds",
      "The Loose Crews",
      "Rustgate Compact",
      "Clan of the Dented Halo",
      "Salvage Fleet",
      "Mottle Stand",
      "Boltbone Clans",
      "The Wrecking Crews",
      "Cutlass Clans",
      "Plunder Shallows",
      "The Grog Fleet",
      "Clan of Lucky Struts",
      "Tatterfall",
      "Grapnel Guilds",
      "Hullbreakers",
      "Chum Bucket Compact",
      "Vulture Clans",
      "Rats' Nest",
      "Kettleburn Fleet",
      "The Scrap Armada",
      "Winch Yard Clans"
    ]
  }
};
