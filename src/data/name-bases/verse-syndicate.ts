import type { WrittenNameBase } from "@/types/names";

export const verseSyndicate: WrittenNameBase = {
  description: "Classic Verse Syndicate base imported from the pre-1.160 fork data",
  length: [4, 14],
  places: {
    names: [
      "Opal Exchange",
      "Flesh Vaults",
      "Stone Forges",
      "Memory Markets",
      "Feast Worlds",
      "Silent Anchorage",
      "Memory Bazaar",
      "Xy'loth",
      "Deep Mind Vault",
      "Fleshweaving Spire",
      "Shadow Ledger",
      "Tze'che Hold",
      "Xsur Forge",
      "Fire Opal",
      "Mottled Gray",
      "Four Hands",
      "Slate Shell",
      "Granite Crab",
      "Gas-Giant Harness",
      "Daemon Lab",
      "Super-Soldier Vat",
      "Farm-World",
      "Pain Market",
      "Pleasure Dome",
      "Black Ledger",
      "Shadowport",
      "Under-Ward",
      "Smuggler's Berth",
      "Illicit Anchor",
      "Neutral Treaty",
      "Highest Bidder",
      "Mercenary Dock",
      "Blood Contract",
      "Soul Collateral",
      "Debt Collector",
      "Indentured Moon",
      "Syndicate Hub",
      "Cartel Station",
      "Broker's Perch",
      "Factor's Rest",
      "Foreman's Yard",
      "Covenant Seat",
      "Aboleth Vault",
      "Gilded Link",
      "Veiled Spire",
      "Silent Market",
      "Crimson Ledger",
      "Obsidian Coin",
      "Platinum Scale",
      "Usury Ring",
      "Contraband Reach",
      "Bribe Gate",
      "Toll Station",
      "Extortion Hold",
      "Laundered Star",
      "Front World",
      "Shell Company",
      "Blind Trust",
      "Escrow Orbital",
      "Syndicate Mint",
      "Liquid Asset",
      "Hostile Takeover",
      "Margin Call",
      "Dead Drop",
      "Safe House",
      "Blackmail Vault",
      "Insider Node",
      "Monopoly Spire",
      "Cartel Exchange",
      "Profit's Edge"
    ]
  },
  extends: "verse-ancient",
  lexicon: `
# settlements
city: exchange 4, bazaar 4, market 3, vault 2, anchorage 2
town: market 3, exchange 3, compound 2, anchorage 2, den 2
village: compound 2, camp 2, den 2
hamlet: camp 2, post 2

# places
home: warren 2, den 2, vault 2
farm: vat 3, farm 2
hall: exchange 3, court 2
fort: vault 3, bastion 2, redoubt 2
harbour: anchorage 4, dock 3, quay 2
market: exchange 4, bazaar 4, market 3
castle: vault 2, citadel 2
mouth: mouth 2
mine: vault 3, mine 2, pit 2
quarry: quarry 2, pit 2
temple: vault 2, shrine 2
tower: spire 2, obelisk 2
gate: gate 3, threshold 2
square: exchange 3, market 2
den: den 3

# modifiers
black: obsidian 2, void 2
white: bone 2, pearl 3
red: sanguine 3, blood 2
golden: opal 4, aurum 2, gold 2
grey: gray 4, ash 2
silver: silver 3
blue: azure 2
dark: umbral 2, shadow 2
iron: iron 3, steel 2
blood: blood 3
bone: bone 2
quiet: silent 4, quiet 2
hidden: hidden 3
rich: rich 3
poor: poor 2
cursed: cursed 2
fair: fair 2
sweet: sweet 2
bitter: bitter 2

# lands
land: syndicate 4, concession 3, market 2, protectorate 2
realm: syndicate 2, dominion 2
march: march 2
domain: concession 3, domain 2
reach: reach 2
crown: crown 2
folk: folk 2
coast: coast 2
isles: worlds 2
`,
  settled: 0.65,
  patterns: {
    "modifier-generic": { weight: 35, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 22, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 12, templates: "{root} {generic} 6, {root}{generic} 3" },
    "generic-of": { weight: 10, templates: "{generic} of {root} 7, {root}'s {generic} 3" },
    "owner-generic": { weight: 5, female: 0.4, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^xzrs])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The Gray Syndicate",
      "The Opal Covenant",
      "The Flesh Treasury",
      "The Stone Registry",
      "The Veiled Hand",
      "The Gilded Chain",
      "The Mnemosyne Guild",
      "The Archivists of the Deep Mind",
      "The Fleshweavers",
      "The Shadow Ledger",
      "The Tze'che Directorate",
      "The Xsur Combinate",
      "The Daemon Mercenary Corps",
      "The Memory Brokers",
      "The Silent Anchorage Pact",
      "The Opal Exchange Board",
      "The Feast World Cartel",
      "The Under-Ward Syndicate",
      "The Black Market Conglomerate",
      "The Free Factorate",
      "The Debt Collectors' Union",
      "The Gilded Directorate"
    ]
  }
};
