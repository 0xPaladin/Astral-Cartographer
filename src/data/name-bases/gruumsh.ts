import type { WrittenNameBase } from "@/types/names";

export const gruumsh: WrittenNameBase = {
  description: "Xothian aspect of Gruumsh, the Orc-Father: barbarian hordes, blood and iron",
  extends: "verse-xothian",
  length: [4, 12],
  places: {
    names: [
      "Blood of Gruumsh",
      "Orc-Father",
      "Skull Throne",
      "Iron Horde",
      "Red Ruin",
      "Bleeding Claw",
      "Broken Skull",
      "Savage Peak",
      "Howling Waste",
      "War Camp",
      "Bone Pyre",
      "Ash Crater",
      "Wrath Scar",
      "Bloodied Spear",
      "Skull Mound",
      "Red Tooth",
      "Iron Fist",
      "Howling Steppe",
      "Warband Hold",
      "Bleeding Ground",
      "Orc Warren",
      "Tusk Ridge",
      "Blood Marsh",
      "Skull Gate",
      "Red Storm"
    ]
  },
  lexicon: `
# settlements
city: camp 4, hold 4, mound 3, kraal 2
town: camp 3, hold 3, kraal 2, palisade 2
village: camp 3, kraal 2, hut 2
hamlet: camp 3, hut 2

# places
home: camp 3, hut 2, den 2
wood: thicket 2, briar 2
hill: mound 3, barrow 2
fort: hold 4, palisade 4, kraal 3
field: field 3, waste 2
marsh: mire 2, fen 2
mount: peak 2, tusk 3
tooth: tusk 4, fang 3
horn: horn 2
spear: spear 4, assegai 2
shield: hide 3, shield 2
# modifiers
red: blood 5, crimson 3
black: black 3, iron 2
grey: iron 4, ash 3
white: bone 3, pale 2
green: bile 2, moss 2
dark: shadow 2, black 2
iron: iron 4, steel 3
blood: blood 4
bone: bone 3
skull: skull 4
wolf: wolf 3
bear: bear 2
boar: boar 3
dread: dread 3
grim: grim 3
proud: proud 3
strong: strong 4
hard: hard 3
sharp: sharp 3
# lands
land: horde 5, warband 4, dominion 2, waste 2
realm: horde 3, dominion 2
march: march 2, waste 2
domain: dominion 2, horde 2
reach: reach 2
crown: crown 2
folk: horde 4
coast: coast 2
isles: isles 2
`,
  settled: 0.7,
  groups: {
    polities: [
      "The Horde of Gruumsh",
      "The Orc-Father",
      "The Blood Drinkers",
      "The Iron Horde",
      "The Skull Throne",
      "The Savage Host",
      "The Warband",
      "The Red Ruin"
    ]
  }
};
