import type { WrittenNameBase } from "@/types/names";

export const verseArchon: WrittenNameBase = {
  description: "Classic Verse Archon base imported from the pre-1.160 fork data",
  length: [5, 15],
  places: {
    names: [
      "Anvil of Aegis",
      "Tribunal of the Ascendant",
      "The Veil",
      "Bastion of First Light",
      "Forge of Conviction",
      "Vigil Bastion",
      "Aurumite Hold",
      "Marble Sentinel",
      "Granite Oath",
      "Obsidian Verdict",
      "Basalt Bulwark",
      "Order of the Sword",
      "Order of the Shield",
      "Order of the Crown",
      "Order of the Lantern",
      "Iron Oath",
      "Gold Aegis",
      "Stone Verdict",
      "Radiant Blade",
      "Dawn Shield",
      "Righteous Spear",
      "Unyielding Wall",
      "Silver Mantle",
      "Golden Etching",
      "Sacred Bulwark",
      "Judicator Spire",
      "Paragon Watch",
      "Virtue Keep",
      "Covenant Rock",
      "Pillar of Justice",
      "Adamant Gate",
      "Aegis Orbital",
      "Vanguard Citadel",
      "Oathkeeper",
      "Valiant Reach",
      "Steadfast Hold",
      "Unbroken Lance",
      "Alabaster Throne",
      "Porphyry Bastion",
      "Quartz Garrison",
      "Flint Redoubt",
      "Onyx Watchtower",
      "Bright Anvil",
      "High Tribunal",
      "Lantern Outpost",
      "Crown Sanctum",
      "Shield Wall",
      "Sword Point",
      "Mercy's Edge",
      "Lawgiver",
      "Tempered Soul",
      "Burning Halo",
      "Stalwart Crest",
      "Resolute Spire",
      "Shining Rampart",
      "Eternal Guard",
      "Solemn Vigil",
      "Justicar's Rest",
      "Valor's Peak",
      "Honor's Crucible",
      "Gilded Bastion",
      "Unwavering Star",
      "Stern Decree",
      "Pious Citadel",
      "Sanctified Rock",
      "Dawn's Hammer",
      "Light's Palisade",
      "Ivory Keep",
      "Titan's Oath",
      "Bulwark Prime"
    ]
  },
  extends: "verse-accord",
  lexicon: `
# settlements
city: tribunal 4, bastion 3, citadel 2, aegis 2, sanctum 2
town: bastion 3, vigil 2, ward 2, hold 2
village: ward 2, hold 2, stead 2
hamlet: ward 2, watch 2

# places
hall: tribunal 4, court 2
fort: aegis 4, bastion 4, bulwark 3, redoubt 2
temple: tribunal 4, basilica 3, sanctum 3, reliquary 2
tower: watchtower 4, spire 3, beacon 2
gate: gate 4, threshold 3
mount: summit 2, anvil 2
rock: marble 3, granite 3, basalt 2
crag: crag 2, anvil 2

# modifiers
black: obsidian 3, onyx 2
white: marble 4, alabaster 3
grey: granite 3, basalt 2
golden: aurumite 4, aurum 3, gold 2
iron: steel 3, iron 3
red: crimson 2
holy: sacred 3, pure 2
fair: just 3, fair 2
true: true 2
last: last 2
dread: dread 2
grim: grim 2
proud: proud 3
sharp: sharp 2
strong: strong 2
hard: hard 2
clear: clear 2
cursed: cursed 2
blessed: blessed 2

# lands
land: protectorate 4, march 3, dominion 3, covenant 2
realm: dominion 3, covenant 2
march: march 4
domain: domain 3, protectorate 2
reach: reach 2
crown: crown 2
coast: coast 2
isles: isles 2
`,
  settled: 0.55,
  patterns: {
    "modifier-generic": { weight: 35, templates: "{modifier} {generic} 6, {modifier}{generic} 3" },
    compound: { weight: 20, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    "root-land": { weight: 12, templates: "{root} {generic} 6, {root}{generic} 3" },
    "generic-of": { weight: 10, templates: "{generic} of {root} 7, {root}'s {generic} 3" },
    "owner-generic": { weight: 5, female: 0.4, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^lnrt])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The Archon Host",
      "The Order of the Sword",
      "The Order of the Shield",
      "The Order of the Crown",
      "The Order of the Lantern",
      "Haven Bastion",
      "The Adamantine Haven",
      "The Tribunal of the Ascendant",
      "The Anvil of Aegis",
      "The Bastion of First Light",
      "The Forge of Conviction",
      "The Vigilant Crusade",
      "The Aurumite Legion",
      "The Living Stone Guard",
      "The Righteous Vanguard",
      "The Covenant of Justice",
      "The Radiant Bulwark",
      "The High Judicature",
      "The Lantern Network",
      "The Unyielding Wall",
      "The Paragon Chapters",
      "The Oathbound Host",
      "The Shield of the Havens",
      "The Sovereign Verdict"
    ]
  }
};
