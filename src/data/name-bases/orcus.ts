import type { WrittenNameBase } from "@/types/names";

export const orcus: WrittenNameBase = {
  description: "Xothian aspect of Orcus, Lord of the Undead: lich-kings, crypts and the risen dead",
  extends: "verse-xothian",
  length: [4, 14],
  places: {
    names: [
      "Lord of the Undead",
      "Orcus Crypt",
      "Lich-King's Throne",
      "Bone Throne",
      "Skull Court",
      "Grave Tide",
      "Wraithfen",
      "Barrowgate",
      "Cryptmoor",
      "Ossuary",
      "Mournhold",
      "Dead City",
      "Pale Legion",
      "Cold Sepulcher",
      "Ash Tomb",
      "Ghost Gate",
      "Hollow Court",
      "Bone Pyre",
      "Wight Warren",
      "Necropolis",
      "Skeleton Field",
      "Grave Mire",
      "Shadow Crypt",
      "Risen Hold",
      "Tomb of Kings"
    ]
  },
  lexicon: `
# settlements
city: crypt 5, ossuary 4, barrow 3, necropolis 3, hold 2
town: crypt 3, barrow 3, grave 3, rest 2
village: barrow 3, grave 2, rest 2
hamlet: grave 3, barrow 2, rest 2

# places
home: crypt 4, barrow 3, rest 2
wood: yew 3, thicket 2
hill: barrow 4, mound 3
fort: barrow 3, keep 3
temple: ossuary 5, crypt 4, shrine 3
grave: grave 5, tomb 4
cave: crypt 4, cave 2
den: crypt 3, den 2
# modifiers
black: black 4, night 3
white: bone 5, pale 4
grey: ash 4, dust 3
red: blood 3, crimson 2
green: moss 2, yew 2
cold: cold 3, frost 2
dark: shadow 3, dark 3
night: night 4, midnight 3
dead: dead 5, undead 4
ghost: ghost 4, wraith 4
bone: bone 5
skull: skull 5
grave: grave 5, tomb 4
cursed: cursed 4
weeping: weeping 3
sleeping: sleeping 4
haunted: haunted 4
# lands
land: dominion 3, barrow 4, grave 3, reach 2
realm: dominion 2, covenant 2
march: march 2, barrow 2
domain: dominion 3, grave 2
reach: reach 2
crown: crown 2
folk: folk 2
coast: coast 2
isles: isles 2
`,
  settled: 0.75,
  groups: {
    polities: [
      "The Legion of Orcus",
      "The Lord of the Undead",
      "The Lich-Kings",
      "The Bone Throne",
      "The Pale Legion",
      "The Grave Court",
      "The Risen Host",
      "The Crypt Dynasty"
    ]
  }
};
