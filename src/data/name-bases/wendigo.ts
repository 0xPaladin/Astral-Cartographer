import type { WrittenNameBase } from "@/types/names";

export const wendigo: WrittenNameBase = {
  description: "Xothian aspect of Wendigo, Spirit of the Black Woods: lycanthropes, beasts and mutated wilds",
  extends: "verse-xothian",
  length: [4, 13],
  places: {
    names: [
      "Wendigo's Silence",
      "Black Woods",
      "Lycanthrope Moon",
      "Howling Waste",
      "Briarheart",
      "Feral Wildfire",
      "Wolf Pack Den",
      "Great Dire Beast",
      "Moon-Touched Glade",
      "Frost Fang",
      "Thorn Warren",
      "Blackwood Court",
      "Howling Peak",
      "Winter Den",
      "Beast Lair",
      "Antler Throne",
      "Feral Hollow",
      "Dire Grove",
      "Moonlit Mire",
      "Bramble Gate",
      "Hunger Wood",
      "Stag Crown",
      "Frost Howl",
      "Wild Court",
      "Devouring Glade"
    ]
  },
  lexicon: `
# settlements
city: lair 4, den 4, grove 3, camp 2, court 2
town: den 3, camp 3, lair 2, thicket 2
village: den 3, camp 2, hollow 2
hamlet: den 3, nest 2

# places
home: lair 4, den 4, nest 2
wood: blackwood 4, briar 4, thicket 3
hill: mound 2, fell 2
marsh: mire 3, fen 2
mount: peak 2, fang 2
temple: shrine 2, grove 2
cave: cave 3, den 3
den: den 5
# modifiers
black: black 4, shadow 3
white: frost 4, pale 3
green: moss 3, verdant 2
grey: ash 2, stone 2
red: blood 3, crimson 2
dark: shadow 3, dark 3
cold: winter 4, frost 4
night: night 3, moon 3
wolf: wolf 5
bear: bear 4
deer: stag 4, deer 3
hound: hound 3
hidden: hidden 3
wild: wild 4
lost: lost 2
weeping: weeping 2
# lands
land: wilds 4, dominion 2, reach 3
realm: wilds 3, dominion 2
march: march 2, reach 2
domain: wilds 2, domain 2
reach: reach 3
crown: crown 2
folk: pack 4
coast: coast 2
isles: isles 2
`,
  settled: 0.65,
  groups: {
    polities: [
      "The Pack of Wendigo",
      "The Spirit of the Black Woods",
      "The Great Dire Beasts",
      "The Moon-Touched",
      "The Briarheart Court",
      "The Winter Pack",
      "The Feral Host",
      "The Howling Wilds"
    ]
  }
};
