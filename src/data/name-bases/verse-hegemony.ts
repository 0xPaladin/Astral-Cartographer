import type { WrittenNameBase } from "@/types/names";

export const verseHegemony: WrittenNameBase = {
  description: "Verse Hegemony: the Midnight Council, its assizes and fleshworks, over the Ancient root",
  extends: "verse-ancient",
  length: [4, 14],
  places: {
    names: [
      "Midnight Spire",
      "Ocular Assize",
      "Umbral Mandate",
      "Arachnean Weave",
      "Grand Fleshforge",
      "Carapace Marches",
      "Sanguine Chain",
      "Obsidian Spire",
      "Unblinking Eye",
      "Shrouded Throne",
      "Silk of Shadows",
      "Thousand-Vat Crucible",
      "Chitin Bastion",
      "Blood-Tithes",
      "Spires of Silence",
      "Pelagic Assize",
      "Tidal Throne",
      "Vhol-Khorat",
      "Iron Salient",
      "Aberrant Crucible",
      "Fleshshapers' Fringe",
      "Hollow Marches",
      "Bone Quarry",
      "Wound-Gate",
      "Bleeding Corridors",
      "Ashen Chantry",
      "Heretic-Hunt",
      "Rhukoth",
      "Uzollru Deep",
      "Arachne's Web",
      "Midnight Assize",
      "Archive of Wrack",
      "Iron Index",
      "Trench of Leviathans",
      "Drowned Marches",
      "Sunken Sceptre",
      "Flesh Chain",
      "Shadow Silk",
      "Eight Eyes",
      "Lightless Vat",
      "Inquisitor's Hold",
      "High Warden",
      "Tithe World",
      "Penal Asteroid",
      "Bioweapon Reach",
      "Chimera Pit",
      "Flesh Factory",
      "Bio-Dreadnought",
      "Chitin Hull",
      "Echolocation Trench",
      "Benthic Throne",
      "Midnight Cult",
      "Dark Cathedral",
      "Subjugation Core",
      "Thrall Market",
      "Branding Ring",
      "Genetic Census",
      "Extinction Vault",
      "Sanguine Vat",
      "Corsair Gate",
      "Apostate's End",
      "Vhol-Khor",
      "Khorat Prime",
      "Obsidian Altar",
      "Weeping Vat",
      "Spider's Cradle",
      "Shadow Weave",
      "Grim Assize",
      "Iron Mandate",
      "Crucible of Pain"
    ]
  },
  lexicon: `
# settlements
city: assize 4, mandate 3, spire 3, citadel 2
town: assize 3, ward 2, compound 2, spire 2
village: compound 2, warren 2, ward 2
hamlet: ward 2, post 2

# places
home: warren 3, nest 3
farm: vat 4, flesh 2
hall: assize 4, court 2
temple: assize 4, cathedral 3, sanctum 3
tower: spire 5, obelisk 3, monolith 2
fort: bastion 3, citadel 3, chain 2
mine: mine 3, quarry 2
lake: vat 3, pool 2
gate: gate 4, wound 2
square: assize 3, market 2

# modifiers
old: ancient 3, first 2
great: sovereign 3, grand 2
black: midnight 4, obsidian 3, umbral 2
white: bone 3, pale 2
red: sanguine 4, blood 3
golden: arachnean 3, gold 2
grey: ash 3
dark: umbral 3, midnight 2
iron: iron 3, chain 3
blood: sanguine 3, blood 3
bone: bone 3, chitin 3
quiet: quiet 3
dread: dread 3
grim: grim 3
weeping: weeping 3
cursed: cursed 3
dead: dead 3
spider: arachnean 3, spider 3
serpent: serpent 2
witch: witch 2
queen: queen 2
lord: lord 2
priest: priest 2
warden: warden 2
sword: sword 2
feast: feast 2

# lands
land: dominion 4, mandate 4, hegemony 2
realm: hegemony 3, dominion 2
march: march 3
domain: domain 3, protectorate 2
reach: reach 3
crown: crown 2
folk: folk 2
coast: coast 2
isles: worlds 2
`,
  settled: 0.65,
  patterns: {
    "modifier-generic": { weight: 35, templates: "{modifier} {generic} 7, {modifier}{generic} 3" },
    compound: { weight: 20, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 15, templates: "{root} {generic} 6, {root}{generic} 3" },
    "generic-of": { weight: 10, templates: "{generic} of {root} 7, {root}'s {generic} 3" },
    "owner-generic": { weight: 4, female: 0.3, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^rkltn])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The Hegemony",
      "The Midnight Council",
      "The Midnight's Hand",
      "The Order of the Unblinking Eye",
      "The Consortium of the Flesh Chain",
      "The Inevitable Legion",
      "The Fleshshapers' Conclave",
      "The Midnight Assize",
      "The Ocular Assize",
      "The Umbral Mandate",
      "The Arachnean Weave",
      "The Grand Fleshforge",
      "The Carapace Marches",
      "The Sanguine Chain",
      "The Pelagic Assize",
      "The Vhol-Khorat Reaches",
      "The Aberrant Crucible",
      "The Hollow Marches",
      "The Wound-Gate Fief",
      "The Ashen Chantry",
      "The Church of Empress Arachne",
      "The Rhukothi Directorate",
      "The Uzollru Trench Lords",
      "The High Wardens' Court",
      "The Inquisitorial Synod"
    ]
  }
};
