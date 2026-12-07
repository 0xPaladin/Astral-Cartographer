import type { WrittenNameBase } from "@/types/names";

export const dagon: WrittenNameBase = {
  description: "Xothian aspect of Dagon, Master of the Deep Abyss: fish-people, kraken and drowned worlds",
  extends: "verse-xothian",
  length: [4, 14],
  places: {
    names: [
      "Dagon's Trench",
      "Deep Abyss",
      "Kraken Deep",
      "Demon-Ray",
      "Drowned Worlds",
      "Abyssal Throne",
      "Spawning Vaults",
      "Tide Fleet",
      "Silent Trenches",
      "Sunken Sceptre",
      "Trench of Leviathans",
      "Benthic Throne",
      "Echolocation Trench",
      "Pressure Gardens",
      "Coral Crown",
      "Brine Hollow",
      "Leviathan Maw",
      "Fish-Kin Warren",
      "Deep One Hold",
      "Kraken Cradle",
      "Abyssal Gate",
      "Drowned City",
      "Tide Warren",
      "Salt Throne",
      "Sunken Star"
    ]
  },
  lexicon: `
# settlements
city: abyss 4, trench 4, reef 3, throne 2, vault 2
town: reef 3, trench 3, pool 2, dock 2
village: reef 2, pool 2, trench 2
hamlet: pool 3, reef 2

# places
home: trench 3, reef 3, pool 2
farm: garden 2, reef 2
wood: kelp 4, coral 3, weed 2
harbour: dock 3, anchorage 2
valley: trench 5, abyss 3
lake: abyss 5, trench 3, pool 2
marsh: mire 3, flood 2
temple: shrine 3, sanctum 2
cave: grotto 4, cave 3
# modifiers
blue: abyssal 5, azure 3, blue 2
green: kelp 3, bile 2
white: pearl 3, pale 2
grey: ash 2
dark: abyss 4, shadow 3
deep: deep 4, abyssal 4
cold: cold 2
wet: drowned 5, tide 4
storm: storm 2, thunder 2
blood: blood 2
bone: bone 2
kraken: kraken 5
serpent: serpent 3
eel: eel 4
crab: crab 3
whale: whale 3
dragon: leviathan 3
# lands
land: abyss 4, sovereignty 3, tide 3, reach 2
realm: abyss 2, dominion 2
march: march 2, reach 2
domain: abyss 3, domain 2
reach: reach 2
crown: crown 2
folk: brood 3
coast: coast 2
isles: isles 3
`,
  settled: 0.7,
  groups: {
    polities: [
      "The Cult of Dagon",
      "The Master of the Deep Abyss",
      "The Kraken Court",
      "The Drowned Host",
      "The Abyssal Throne",
      "The Tide Fleet",
      "The Deep Ones",
      "The Sunken Empire"
    ]
  }
};
