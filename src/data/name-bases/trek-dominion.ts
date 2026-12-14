import type { WrittenNameBase } from "@/types/names";

export const trekDominion: WrittenNameBase = {
  description:
    "Hierarchical founder empires: fluid, resonant names of vanguards, link-worlds and ordered protectorates",
  length: [4, 12],
  places: {
    names: [
      "Omari",
      "Omalos",
      "Veyra",
      "Shaelor",
      "Kaelis Prime",
      "Morvath",
      "Lumeria",
      "Thalassa",
      "Seraphon",
      "Orinath",
      "Vaelora",
      "Nymara",
      "Sovereign Nexus",
      "Aetheris",
      "Calypso",
      "Delmaris",
      "Elysara",
      "Faelis",
      "Galenis",
      "Halcyon Reach",
      "Ilyria",
      "Jovaris",
      "Kalyx",
      "Lyrath",
      "Meridia",
      "Nereis",
      "Opalis",
      "Pelagia",
      "Quorath",
      "Raelis",
      "Selenis",
      "Tethys",
      "Umbaris",
      "Valoria",
      "Waverly",
      "Xanthia",
      "Ysolde",
      "Zephyris",
      "Alaris",
      "Berenis",
      "Cyrene",
      "Dorath",
      "Elara",
      "Fauna",
      "Gideon Prime",
      "Hespera",
      "Isadora",
      "Jaspar",
      "Kestrel",
      "Leander",
      "Mirage",
      "Naida",
      "Orionis",
      "Phaedra",
      "Quinta",
      "Rhea Prime",
      "Sylva",
      "Thalia",
      "Urania",
      "Veridia"
    ]
  },
  extends: "trek-core",
  lexicon: `
# settlements
city: confluence 4, nexus 3, bastion 3, prime 2
town: vanguard 3, garrison 3, exchange 2, port 2
village: post 3, haven 2, colony 2
hamlet: post 3, relay 2

# places
home: confluence 4, sanctum 2
hall: council 3, command 3
fort: vanguard 4, bastion 3, citadel 2
harbour: port 4, anchorage 3
lake: sea 3, basin 2
market: exchange 3, treasury 2

# modifiers
new: ordered 3, new 2
old: eternal 3, first 2
great: sovereign 4, grand 3
white: pearl 3, silver 2
blue: azure 3, deep 2
golden: golden 3, amber 2
quiet: serene 3, calm 2
true: loyal 3, true 2

# lands
land: protectorate 4, reach 3, sector 2
realm: empire 4, dominion 4, concord 2
domain: mandate 3, domain 2
`,
  people: {
    male: { names: ["Alar", "Dorian", "Galen", "Jovar", "Kaelis", "Leander", "Nereus", "Orin", "Theron", "Valen"] },
    female: {
      names: ["Aetheria", "Calypso", "Elara", "Hesper", "Lumeria", "Miriel", "Naida", "Phaedra", "Selene", "Veyra"]
    }
  },
  settled: 0.65,
  patterns: {
    "modifier-generic": { weight: 30, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 22, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 16, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 12, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 4, female: 0.5, templates: "{root}'s {generic} 7, {root} {generic} 3" }
  },
  rules: [{ match: "([^lnrs])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Morphic Empire",
      "Founders' Dominion",
      "Sovereign Vanguard",
      "Great Confluence",
      "Far Protectorate",
      "Ordered Mandate",
      "Eternal Concord",
      "High Vanguard",
      "Covenant of Order",
      "Imperial Protectorate",
      "Tributary League",
      "Dominion Fleet",
      "Founding Council",
      "Obedience Compact",
      "Sovereign Directorate",
      "Deep-Space Vanguard",
      "Serene Empire",
      "Confluence Authority",
      "Outer Protectorate",
      "Ascendant Order"
    ]
  }
};
