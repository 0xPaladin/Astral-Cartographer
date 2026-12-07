import type { WrittenNameBase } from "@/types/names";

export const nurgle: WrittenNameBase = {
  description: "Xothian aspect of Nurgle, Prince of Plagues: vermin, plague-bearing hybrids and rotting gardens",
  extends: "verse-xothian",
  length: [4, 13],
  places: {
    names: [
      "Nurgle's Cauldron",
      "Prince of Plagues",
      "Plague Vermin",
      "Rotting Throne",
      "Festering Mire",
      "Bone Pyre",
      "Ash Crater",
      "Swarm Wake",
      "Cursed Relic",
      "Awakened Seed",
      "Vermin Warren",
      "Fly Hive",
      "Mosquito Fen",
      "Rat Court",
      "Pox Hollow",
      "Blight Garden",
      "Maggot Deep",
      "Fever Mire",
      "Rotwood",
      "Carrion Field",
      "Worm Cradle",
      "Bile Lake",
      "Plague Gate",
      "Fester Hold",
      "Miasma Throne"
    ]
  },
  lexicon: `
# settlements
city: hive 4, warren 4, mire 3, court 2
town: warren 3, mire 3, camp 2, hive 2
village: warren 3, mire 2, camp 2
hamlet: mire 3, nest 2

# places
home: warren 4, nest 3, mire 2
farm: garden 3, vat 3
wood: moss 3, mushroom 3, thicket 2
hill: mound 2, barrow 2
marsh: mire 5, fen 4, rot 3
lake: pool 2, bile 3
den: den 4, warren 3
nest: nest 4
# modifiers
green: bile 5, moss 4, mushroom 4
golden: amber 2, gold 2
grey: ash 3, dust 3
black: black 3, shadow 2
white: bone 3, pale 3
red: blood 2, crimson 2
dark: shadow 2, dark 2
moss: moss 4
mushroom: mushroom 4
mud: mud 4, rot 3
dust: dust 3
rat: rat 4
bat: bat 3
crow: crow 3
spider: spider 2
weeping: weeping 4
bitter: bitter 3
cursed: cursed 4
grim: grim 2
# lands
land: mire 4, dominion 2, reach 3
realm: mire 3, dominion 2
march: march 2, reach 2
domain: mire 2, domain 2
reach: reach 3
crown: crown 2
folk: swarm 4, brood 3
coast: coast 2
isles: isles 2
`,
  settled: 0.75,
  groups: {
    polities: [
      "The Choir of Nurgle",
      "The Prince of Plagues",
      "The Plague Host",
      "The Rotting Court",
      "The Vermin Swarm",
      "The Festering Garden",
      "The Carrion Legion",
      "The Miasma Throne"
    ]
  }
};
