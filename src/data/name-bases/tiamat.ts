import type { WrittenNameBase } from "@/types/names";

export const tiamat: WrittenNameBase = {
  description: "Xothian aspect of Tiamat, Mother of Wyrms: dragons, wyrms, wyverns and serpent-people",
  extends: "verse-xothian",
  length: [4, 14],
  places: {
    names: [
      "Tiamat's Maw",
      "Wyrmspawn Hatchery",
      "Mother of Wyrms",
      "Dragon's Cradle",
      "Serpent Throne",
      "Scale Deep",
      "Wyvern Roost",
      "Frost Wyrm Lair",
      "Ember Drake Den",
      "Gold Hoard",
      "Black Scale",
      "Serpent-Kin Warren",
      "Wyrmspawn Nest",
      "Dragonfire Peak",
      "Cinder Wing",
      "Ash Scale",
      "Hoarfrost Wyrm",
      "Venom Fang",
      "Coiled Deep",
      "Winged Terror",
      "Brood of Wyrms",
      "Scaled Court",
      "Serpent's Coil",
      "Drake Hollow",
      "Wyrm Crypt"
    ]
  },
  lexicon: `
# settlements
city: hatchery 4, lair 4, roost 3, spire 2, throne 2
town: lair 3, hatchery 3, roost 2, den 2
village: lair 2, roost 2, nest 2
hamlet: nest 3, lair 2

# places
home: lair 4, nest 3, den 2
wood: blackwood 3, briar 2, thicket 2
mount: peak 3, fang 3
hill: mound 2, barrow 2
marsh: mire 2, fen 2
tower: spire 2, fang 2
tooth: fang 4, tooth 2
horn: horn 3, antler 2
claw: claw 4, talon 4
shield: scale 4, shield 2
wing: wing 4
# modifiers
red: fire 4, ember 3, crimson 2
black: black 3, scale 3
white: frost 4, pale 3, bone 2
green: bile 3, moss 2
golden: gold 4, amber 3
dragon: dragon 5, wyrm 4, drake 3
serpent: serpent 5, wyrm 3
cold: frost 4, winter 3
fire: fire 4, ember 3
blood: blood 2
bone: bone 2
# lands
land: brood 4, dominion 3, horde 3, reach 2
realm: dominion 2, brood 2
march: march 2, reach 2
domain: dominion 3, brood 2
reach: reach 3
crown: crown 2
folk: brood 4
coast: coast 2
isles: isles 2
`,
  settled: 0.7,
  groups: {
    polities: [
      "The Brood of Tiamat",
      "The Mother of Wyrms",
      "The Wyrm Dominion",
      "The Scaled Court",
      "The Dragon's Cradle",
      "The Serpent Throne",
      "The Winged Terror",
      "The Coiled Deep"
    ]
  }
};
