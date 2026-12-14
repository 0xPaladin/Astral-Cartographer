import type { WrittenNameBase } from "@/types/names";

export const grimdarkMachine: WrittenNameBase = {
  description:
    "Undying tomb dynasties: ancient, monumental names of slumbering monoliths, crypt-vaults and obsidian spires",
  length: [4, 13],
  places: {
    names: [
      "Khem-Zar",
      "Ankh-Vorn",
      "Thoth-Rel",
      "Nekh-Tor",
      "Sarcophis",
      "Monolith",
      "Obelisk",
      "Tomb-Vault",
      "Crypt-Prime",
      "Stasis-Gate",
      "Black-Pylon",
      "Obsidian-Vault",
      "Silent-Tomb",
      "Awakened-Core",
      "Sepulchre-One",
      "Eternity-Vault",
      "Sunless-Crypt",
      "Necropolis-Prime",
      "Barrow-Star",
      "Pharaoh-Seat",
      "Sovereign-Crypt",
      "Onyx-Obelisk",
      "Iron-Barrow",
      "Star-Sarcophagus",
      "Dead-Sun-Vault",
      "Slumber-Keep",
      "Ashen-Dynasty",
      "Void-Monolith",
      "Grey-Pylon",
      "Cold-Sarcophagus",
      "Null-Obelisk",
      "Zero-Crypt",
      "Undying-Seat",
      "Crown-Tomb",
      "Pillar-of-Ash",
      "Chronos-Vault",
      "Abyssal-Pylon",
      "Obsidian-Throne",
      "Gloom-Monolith",
      "Risen-Crypt",
      "Cinder-Tomb",
      "Starless-Vault",
      "Immortal-Keep",
      "Shattered-Pylon",
      "Aureate-Tomb",
      "Jade-Obelisk",
      "Emerald-Crypt",
      "Wraith-Vault",
      "Spectral-Gate",
      "Tomb-World",
      "Silent-Dynasty",
      "Oakh-Zar",
      "Morn-Khem",
      "Zul-Ankh",
      "Vorn-Khep",
      "Sarn-Thul",
      "Khep-Ra",
      "Thul-Ankh",
      "Set-Khem",
      "Orak-Zar"
    ]
  },
  extends: "grimdark-core",
  lexicon: `
# settlements
city: monolith 4, necropolis 4, tomb-world 3, dynasty 2
town: crypt 4, obelisk 3, pylon 3, vault 2
village: barrow 3, cairn 3, vault 2
hamlet: crypt 3, post 2

# places
home: sarcophagus 3, crypt 3
hall: throne-vault 4, tomb-court 3
fort: monolith 4, pylon 3, bastion 2
tower: obelisk 5, spire 3, pylon 2
grave: tomb 4, barrow 3, sepulchre 2

# modifiers
new: risen 3, awakened 3
old: eternal 4, ancient 4
great: sovereign 4, grand 3
black: obsidian 4, onyx 3
green: emerald 4, jade 3
grey: ash 3, silver 2
cold: silent 4, stasis 3
dead: undying 4, dead 3

# lands
land: dynasty 4, tomb-march 3, expanse 2
realm: dynasty 4, crownworld 3, empire 2
domain: necropolis 3, domain 2
`,
  people: {
    male: {
      names: [
        "Ankh-Set",
        "Khep-Ra",
        "Morn-Zul",
        "Nekh-Tor",
        "Sarn-Vorn",
        "Set-Khem",
        "Thoth-Rel",
        "Thul-Ankh",
        "Vorn-Zar",
        "Zar-Khem"
      ]
    },
    female: {
      names: [
        "Ankh-Ra",
        "Isis-Vorn",
        "Khep-Ta",
        "Maat-Rel",
        "Neith-Zar",
        "Nekh-Ra",
        "Sarn-Ta",
        "Set-Ra",
        "Thul-Ta",
        "Zul-Ra"
      ]
    }
  },
  settled: 0.65,
  patterns: {
    "modifier-generic": { weight: 34, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 28, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 14, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 10, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 4, female: 0.4, templates: "{root}'s {generic} 7, {root} {generic} 3" }
  },
  rules: [{ match: "([^srlm])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Tomb Dynasties",
      "Awakened Crown",
      "Eternal Legion",
      "Obsidian Dynasty",
      "Silent Monolith",
      "Undying Empire",
      "Emerald Phalanx",
      "Star-Crypt Dynasty",
      "Risen Dynasty",
      "Sovereign Necropolis",
      "Stasis Mandate",
      "Immortal Conclave",
      "Onyx Phalanx",
      "Pylon Compact",
      "Ashen Pharaohs",
      "Awakened Court",
      "Chronos Dynasty",
      "Void-Tomb League",
      "Royal Crypts",
      "Iron Sarcophagi"
    ]
  }
};
