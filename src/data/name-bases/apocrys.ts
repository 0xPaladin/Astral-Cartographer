import type { WrittenNameBase } from "@/types/names";

export const apocrys: WrittenNameBase = {
  description: "Xothian aspect of Apocrys, Queen of the Swarm: chimeric insect broods and living capitals",
  extends: "verse-xothian",
  length: [4, 14],
  places: {
    names: [
      "Queen of the Swarm",
      "Apocrys Hive",
      "Brood Lord",
      "Dino-Swarm",
      "Chimeric Nest",
      "Living Capital",
      "Swarm Wake",
      "Locust Reach",
      "Hive of Queens",
      "Brood-Tide",
      "Insect Throne",
      "Chitin Spire",
      "Larval Sea",
      "Winged Plague",
      "Mantis Court",
      "Beetle Deep",
      "Spider Nursery",
      "Wasp Warren",
      "Crawling Waste",
      "Devoured Star",
      "Brood Cradle",
      "Swarm Gate",
      "Hive Mind",
      "Chitin Bastion",
      "Locust Maw"
    ]
  },
  lexicon: `
# settlements
city: hive 5, hatchery 4, nest 3, warren 2
town: hive 4, nest 3, warren 2, camp 2
village: hive 3, warren 2, nest 2
hamlet: nest 3, warren 2

# places
home: hive 5, nest 4, warren 3
farm: hive 2, garden 2
wood: thicket 2, briar 2
hill: mound 2, hive 2
marsh: mire 2, fen 2
mount: peak 2, hive 2
temple: hatchery 3, nest 2
den: den 2, hive 2
nest: nest 4
# modifiers
green: bile 4, moss 3, verdant 2
golden: amber 4, gold 2
black: chitin 3, black 2
white: bone 2, pale 2
red: blood 2, crimson 2
grey: ash 2
dark: shadow 2, black 2
spider: spider 4, wasp 3, mantis 2
serpent: serpent 2
lizard: lizard 3
bee: bee 3
strong: strong 2
sharp: sharp 3
swift: swift 2
# lands
land: brood 5, swarm 4, hive 3, reach 2
realm: brood 3, hive 2
march: march 2, reach 2
domain: brood 2, hive 2
reach: reach 3
crown: crown 2
folk: brood 4, swarm 3
coast: coast 2
isles: isles 2
`,
  settled: 0.75,
  groups: {
    polities: [
      "The Swarm of Apocrys",
      "The Queen of the Swarm",
      "The Brood Lords",
      "The Living Capital",
      "The Chitin Court",
      "The Locust Horde",
      "The Hive Mind",
      "The Winged Plague"
    ]
  }
};
