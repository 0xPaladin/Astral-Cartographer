import type { WrittenNameBase } from "@/types/names";

export const relaySpecies: WrittenNameBase = {
  description: "Classic Relay Species base imported from the pre-1.160 fork data",
  length: [4, 14],
  places: {
    names: [
      "Aethel",
      "Amar",
      "Anoa",
      "Arcturus",
      "Ashka",
      "Aval",
      "Basra",
      "Bel",
      "Cael",
      "Calla",
      "Cassa",
      "Ceres",
      "Dara",
      "Dessa",
      "Doran",
      "Elan",
      "Eos",
      "Erra",
      "Fara",
      "Fen",
      "Gala",
      "Hala",
      "Hesper",
      "Ilan",
      "Iona",
      "Irra",
      "Jara",
      "Kal",
      "Kara",
      "Kesh",
      "Kira",
      "Lira",
      "Loma",
      "Lyra",
      "Mara",
      "Mera",
      "Mira",
      "Nara",
      "Nima",
      "Nova",
      "Oran",
      "Orin",
      "Ossa",
      "Pala",
      "Pella",
      "Qara",
      "Rana",
      "Rhea",
      "Rila",
      "Sael",
      "Sana",
      "Sera",
      "Shal",
      "Sira",
      "Sola",
      "Sura",
      "Tala",
      "Tara",
      "Thera",
      "Tira",
      "Ulla",
      "Una",
      "Vael",
      "Vala",
      "Vara",
      "Vela",
      "Vira",
      "Wren",
      "Xala",
      "Yara",
      "Zara",
      "Zeta"
    ]
  },
  extends: "relay-core",
  lexicon: `
# settlements
city: hive 4, warren 3, nest 3, roost 2, camp 2
town: warren 3, camp 3, nest 2, roost 2
village: warren 3, nest 2, camp 2
hamlet: nest 3, warren 2

# places
home: hive 4, nest 3, warren 2
farm: garden 3, farm 2
wood: grove 3, thicket 2, garden 2

# modifiers
white: bone 3, pearl 2
red: blood 2
green: moss 3, mushroom 2
golden: amber 3
grey: stone 2
blue: azure 2
dark: shadow 2
bright: crystal 2
stone: stone 2, fossil 2
iron: iron 2
salt: salt 2
wild: wild 3
free: free 3
true: true 2
last: last 2
far: far 2
lost: lost 2
lone: lone 2
hidden: hidden 2

# lands
land: hive 3, warren 3, nest 2, reach 2
realm: hive 2, warren 2
march: march 2, frontier 2
domain: warren 2, nest 2
reach: reach 3
crown: crown 2
folk: clutch 3
coast: shore 2
isles: isles 2
`,
  settled: 0.6,
  patterns: {
    "modifier-generic": { weight: 30, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 30, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 12, templates: "{root} {generic} 5, {root}{generic} 4" },
    "generic-of": { weight: 8, templates: "{generic} of {root} 7, {root}'s {generic} 3" },
    "owner-generic": { weight: 6, female: 0.5, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^lnrst])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Luminous Communion",
      "Sentinel Legions",
      "Ashborn Clans",
      "Drift Fleet",
      "Synthetic Consensus",
      "Colony Compact",
      "Biotic Circle",
      "Homeworld Assembly",
      "Species Council",
      "Voidborn League",
      "Hearth Worlds",
      "Concord of Clans",
      "Adept Order",
      "Fleet Assembly",
      "Colony Directorate",
      "Ancestral Circle",
      "Wanderers' Compact",
      "Deep Council",
      "First Worlds",
      "Hearthfire League"
    ],
    provinces: [
      "Homeworld",
      "Colony",
      "Clanhold",
      "Communion",
      "Circle",
      "Fleet",
      "Reach",
      "Sector",
      "Enclave",
      "Hearth"
    ]
  }
};
