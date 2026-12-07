import type { WrittenNameBase } from "@/types/names";

export const maglubiyet: WrittenNameBase = {
  description: "Xothian aspect of Maglubiyet, the Goblin High Chief: small animalistic hordes with elemental cunning",
  extends: "verse-xothian",
  length: [4, 12],
  places: {
    names: [
      "Goblin High Chief",
      "Maglubiyet's Den",
      "Rat Warren",
      "Crow Court",
      "Ember Cave",
      "Frost Burrow",
      "Storm Warren",
      "Little Horde",
      "Goblin Market",
      "Tunnel Nest",
      "Sneak Gate",
      "Cinder Hole",
      "Bat Roost",
      "Spider Web",
      "Pebble Hold",
      "Runt Camp",
      "Cunning Lair",
      "Mud Warren",
      "Bramble Den",
      "Crow Peak",
      "Goblin Deep",
      "Trickster's Nest",
      "Ember Warren",
      "Smoke Hole",
      "Little Court"
    ]
  },
  lexicon: `
# settlements
city: warren 5, camp 4, den 3, hold 2
town: warren 4, camp 3, den 3, nest 2
village: warren 3, camp 2, nest 2
hamlet: nest 3, den 2

# places
home: warren 4, den 3, nest 3
farm: pen 2, garden 2
wood: thicket 2, briar 3
hill: mound 2, burrow 2
marsh: mire 2, fen 2
mount: peak 2, warren 2
mine: mine 2, pit 2
den: den 4
nest: nest 4
# modifiers
black: shadow 2, black 2
red: ember 3, fire 2
green: bile 2, moss 2
grey: ash 2, stone 2
golden: gold 2, amber 2
blue: azure 2
dark: shadow 2, dark 2
bright: ember 2, fire 2
rat: rat 4
bat: bat 4
crow: crow 3
spider: spider 3
little: little 4, minor 2
hidden: hidden 3
swift: swift 3
sharp: sharp 2
# lands
land: warren 4, horde 3, reach 2
realm: warren 2, horde 2
march: march 2, reach 2
domain: warren 2, domain 2
reach: reach 3
crown: crown 2
folk: horde 3, clan 3
coast: coast 2
isles: isles 2
`,
  settled: 0.75,
  groups: {
    polities: [
      "The Host of Maglubiyet",
      "The Goblin High Chief",
      "The Little Horde",
      "The Cunning Court",
      "The Warren Clans",
      "The Ember Cave",
      "The Crow Court",
      "The Trickster's Nest"
    ]
  }
};
