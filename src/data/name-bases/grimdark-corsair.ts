import type { WrittenNameBase } from "@/types/names";

export const grimdarkCorsair: WrittenNameBase = {
  description: "Shadow-elf raiders: sibilant, razor-edged names of dark spires, slave-pits and corsair kabals",
  length: [5, 13],
  places: {
    names: [
      "Vhael",
      "Khorath",
      "Draskor",
      "Slyth",
      "Zhael",
      "Malkor",
      "Nyssara",
      "Vexarion",
      "Thraex",
      "Kaelis Dark",
      "Syrith",
      "Vhorak",
      "Xhael",
      "Rhaek",
      "Dhael",
      "Ghael",
      "Jhael",
      "Lhael",
      "Nhael",
      "Phael",
      "Qhael",
      "Shael",
      "Thael",
      "Whael",
      "Yhael",
      "Bladespire",
      "Bloodport",
      "Bonecrucible",
      "Chainwharf",
      "Darkdock",
      "Duskspire",
      "Fleshmarket",
      "Gloomwharf",
      "Nightgate",
      "Painspire",
      "Razerock",
      "Shadowport",
      "Shriekhold",
      "Slashpit",
      "Sorrowspire",
      "Spinegate",
      "Thornspire",
      "Venomdock",
      "Voidspire",
      "Wraithport",
      "Abyssal Quay",
      "Bleak Blade",
      "Cruel Spire",
      "Daggerfall",
      "Ebon Jetty",
      "Flayyard",
      "Grim Quay",
      "Hookharbor",
      "Lashgate",
      "Malice Port",
      "Noosewharf",
      "Obsidian Pier",
      "Ruinblade",
      "Scourge Quay",
      "Vilehaven"
    ]
  },
  extends: "grimdark-core",
  lexicon: `
# settlements
city: spire 4, crucible 3, cabal 3, port 2
town: den 3, dock 3, pit 2, spire 2
village: camp 3, pen 3, quay 2
hamlet: cage 2, post 2

# places
home: spire 3, den 2
hall: cabal 4, arena 3
fort: spire 4, bastion 3
harbour: raid-port 4, dock 3, quay 2
market: slave-market 3, exchange 2
tower: spire 5, needle 2

# modifiers
new: dark 3, sharp 2
old: ancient 3, pale 2
black: midnight 4, obsidian 3
red: crimson 4, blood 4
white: bone 4, pale 3
grim: grim 4, bleak 3
sharp: razor 4, sharp 3
hidden: veiled 3, shadow 3

# lands
land: domain 3, raid-zone 3, reach 2
realm: cabal 4, syndicate 3, fleet 2
domain: crucible 3, dominion 2
`,
  people: {
    male: { names: ["Drask", "Khor", "Malkor", "Rhaek", "Slyth", "Thraex", "Vexar", "Vhael", "Vhorak", "Zhael"] },
    female: {
      names: ["Dhaela", "Khaela", "Nyssara", "Phaela", "Shaela", "Syrith", "Vexia", "Vhaela", "Xhaela", "Zhaela"]
    }
  },
  settled: 0.55,
  patterns: {
    "modifier-generic": { weight: 32, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 26, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 16, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 10, templates: "{generic} of {root} 8, {root}'s {generic} 2" },
    "owner-generic": { weight: 6, female: 0.45, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^lsrk])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Dusk-Corsairs",
      "Shadow-Spire Cabal",
      "Crimson Reavers",
      "Night-Blade Fleet",
      "Crucible Syndicate",
      "Obsidian Raiders",
      "Veiled Coven",
      "Thorn-Fleet Compact",
      "Midnight Cabal",
      "Ebon Corsairs",
      "Ruin-Blade League",
      "Void-Pirate Union",
      "Arena Lords",
      "Venom-Quay Pact",
      "Bleak Fleet",
      "Sorrow-Spire Court",
      "Chain-Harbor Syndicate",
      "Razor Armada",
      "Dark-Gate Raiders",
      "Shadow-Elf Compact"
    ]
  }
};
