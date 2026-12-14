import type { WrittenNameBase } from "@/types/names";

export const grimdarkRuin: WrittenNameBase = {
  description: "Warp-sworn hosts: eldritch, infernal names of rift-bastions, blood-altars and apostate warbands",
  length: [5, 13],
  places: {
    names: [
      "Riftgate",
      "Blightspire",
      "Bloodaltar",
      "Warpcrag",
      "Dreadhold",
      "Skullthrone",
      "Plaguevat",
      "Hexspire",
      "Fellhaven",
      "Fiendforge",
      "Ruin's Tear",
      "Malice Hold",
      "Despair",
      "Torment",
      "Cursed Rift",
      "Black Altar",
      "Screamspire",
      "Ash-Shrine",
      "Bane-Bastion",
      "Brimstone Keep",
      "Cinder-Altar",
      "Corruptia",
      "Crimson Rift",
      "Dark Covenant",
      "Doomspire",
      "Festerhold",
      "Fiendgate",
      "Gloom-Altar",
      "Gore-Citadel",
      "Grim-Rift",
      "Hate-Bastion",
      "Hell-Forge",
      "Heresy-Rock",
      "Hex-Bastion",
      "Iron-Bane",
      "Lament-Gate",
      "Madness-Keep",
      "Maw-of-Ruin",
      "Night-Altar",
      "Oathbreaker",
      "Obsidian-Rift",
      "Pestilence",
      "Pyre-Hold",
      "Rancor-Keep",
      "Rot-Bastion",
      "Ruin-Spire",
      "Scar-Gate",
      "Scourge-Keep",
      "Shadow-Altar",
      "Sin-Bastion",
      "Skull-Keep",
      "Sorrow-Rift",
      "Spite-Hold",
      "Taint-Spire",
      "Terror-Gate",
      "Thorn-Altar",
      "Umbral-Keep",
      "Vile-Bastion",
      "Void-Altar",
      "Wrath-Spire"
    ]
  },
  extends: "grimdark-core",
  lexicon: `
# settlements
city: rift-citadel 4, fiend-forge 3, dreadhold 3, altar 2
town: warband-keep 3, blight-pit 3, shrine 2, bastion 2
village: cult-camp 3, pyre 3, warren 2
hamlet: altar 3, post 2

# places
home: shrine 3, den 2
hall: dark-conclave 4, throne 3
temple: blood-altar 4, heresy-shrine 3
fort: dread-bastion 4, skull-keep 3
forge: fiend-forge 4, hell-foundry 3
gate: warp-rift 4, rift-gate 3

# modifiers
new: tainted 3, fell 3
old: primordial 3, cursed 3
black: abyssal 4, ebon 3
red: blood 4, crimson 4
green: plague 3, blight 3
fire: hellfire 4, brimstone 3
dread: dread 4, ruinous 3
cursed: apostate 3, cursed 3

# lands
land: warp-march 4, scar 3, wasteland 2
realm: ruinous-host 4, covenant 3, legion 2
domain: eye 3, rift-zone 2
`,
  people: {
    male: { names: ["Bael", "Drakon", "Khorv", "Malak", "Mord", "Nox", "Razin", "Thrax", "Vexor", "Zarak"] },
    female: { names: ["Baelis", "Hekate", "Kalyx", "Lilith", "Malika", "Morana", "Nyx", "Sable", "Vespera", "Zaria"] }
  },
  settled: 0.5,
  patterns: {
    "modifier-generic": { weight: 32, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 26, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 16, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 12, templates: "{generic} of {root} 8, {root}'s {generic} 2" },
    "owner-generic": { weight: 5, female: 0.35, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^rnls])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Ruinous Host",
      "Crimson Pact",
      "Warp-Sworn Legions",
      "Apostate Crusade",
      "Abyssal Covenant",
      "Blight-Lord Armada",
      "Blood-Altar League",
      "Fell-Star Warbands",
      "Oathbreaker Host",
      "Fiend-Forge Pact",
      "Rift-Gate Cults",
      "Dread-Throne Legions",
      "Scourge Covenant",
      "Brimstone Host",
      "Hex-Conclave",
      "Dark-Star Apostates",
      "Pyre-Lord Armada",
      "Tainted Compact",
      "Maelstrom Warbands",
      "Void-Rift Pact"
    ]
  }
};
