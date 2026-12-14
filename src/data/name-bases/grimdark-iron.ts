import type { WrittenNameBase } from "@/types/names";

export const grimdarkIron: WrittenNameBase = {
  description:
    "Star-dwelling deep-kin: rugged, mineral-forged names of ancestor-cores, asteroid holds and mining guilds",
  length: [4, 12],
  places: {
    names: [
      "Corehold",
      "Ancestria",
      "Deepvault",
      "Starforge",
      "Grudgehold",
      "Orepit",
      "Cragvault",
      "Hearthcore",
      "Kilnhold Prime",
      "Dwarvenreach",
      "Drorn",
      "Bramhold",
      "Kragvault",
      "Thulhold",
      "Khorinhold",
      "Balgor",
      "Drakhold",
      "Gundvault",
      "Keld-Star",
      "Vorn-Deep",
      "Anvil-Star",
      "Bellows-Gate",
      "Blast-Hold",
      "Bronze-Vault",
      "Coal-Seam",
      "Copper-Core",
      "Crag-Mine",
      "Deep-Seam",
      "Dross-Hold",
      "Flint-Vault",
      "Forge-Core",
      "Foundry-Deep",
      "Granite-Hold",
      "Hammer-Star",
      "Ingot-Vault",
      "Iron-Core",
      "Kiln-Vault",
      "Lode-Star",
      "Mine-Core",
      "Ore-Hold",
      "Pick-Gate",
      "Quarry-Star",
      "Rivet-Hold",
      "Runeforge",
      "Shaft-Deep",
      "Slag-Hold",
      "Smelt-Vault",
      "Steel-Core",
      "Stone-Hold",
      "Vein-Star",
      "Vorg-Hold",
      "Durak-Core",
      "Krag-Vault",
      "Morn-Hold",
      "Thar-Deep",
      "Grim-Vein",
      "Guild-Vault",
      "Prospect-One",
      "Delve-Hold",
      "Core-Beacon"
    ]
  },
  extends: "grimdark-core",
  lexicon: `
# settlements
city: core-hold 4, ancestor-vault 3, starforge 3, guildhall 2
town: hold 4, forge 3, prospect 3, mine 2
village: delve 3, camp 3, shaft 2
hamlet: claim 3, post 2

# places
home: hearth 4, vault 3
hall: guildhall 4, council-vault 3
mine: deep-mine 4, vein 3, quarry 2
forge: starforge 4, foundry 3, kiln 2
fort: holdfast 4, bastion 3

# modifiers
new: fresh 3, prime 2
old: ancestor 4, elder 3
great: high 4, grand 3
iron: iron 5, steel 4
stone: granite 4, stone 3
golden: bronze 3, brass 3, gold 2
red: copper 3, ember 2
deep: deep 4

# lands
land: prospect 4, hold 3, guild-reach 2
realm: league 4, kindred 3, guild 2
domain: claim 3, territory 2
`,
  people: {
    male: { names: ["Balgor", "Drorn", "Bram", "Durak", "Gund", "Khorin", "Krag", "Thar", "Thul", "Vorg"] },
    female: { names: ["Bera", "Dagna", "Freja", "Gunda", "Helga", "Ingrid", "Kari", "Runa", "Sigrid", "Thora"] }
  },
  settled: 0.65,
  patterns: {
    "modifier-generic": { weight: 32, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 28, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 14, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 10, templates: "{generic} of {root} 8, {root}'s {generic} 2" },
    "owner-generic": { weight: 6, female: 0.4, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^rdkltn])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Deep-Kin League",
      "Core-Hold Guild",
      "Ancestor-Core",
      "Starforge Syndicate",
      "Void-Prospectors",
      "Iron-Vein Compact",
      "Hearth-Kin Union",
      "Granite Guilds",
      "Grand Prospect",
      "Foundry Kindred",
      "Oath-Forged League",
      "Runeforge Combine",
      "Deep-Vault Confederacy",
      "Mining Directorate",
      "Ore-Hold Compact",
      "Steel-Guild Union",
      "Bastion Kindred",
      "Delver Syndicate",
      "Bronze-Core Pact",
      "Kin-Hold League"
    ]
  }
};
