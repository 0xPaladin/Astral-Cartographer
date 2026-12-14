import type { WrittenNameBase } from "@/types/names";

export const trekMercantile: WrittenNameBase = {
  description:
    "Mercantile guild-worlds: sibilant, exuberant names of trade vaults, customs stations and consortium hubs",
  length: [4, 12],
  places: {
    names: [
      "Zelar",
      "Quarx",
      "Krellor",
      "Rhom",
      "Bralor",
      "Gailon",
      "Lekk",
      "Morgra",
      "Pelar",
      "Prakkor",
      "Solokar",
      "Tolor",
      "Vexar",
      "Koron",
      "Brax",
      "Crax",
      "Draxon",
      "Frax",
      "Grax",
      "Hrax",
      "Jrax",
      "Krax",
      "Lrax",
      "Mrax",
      "Nrax",
      "Prax",
      "Qrax",
      "Srax",
      "Trax",
      "Vrax",
      "Wrax",
      "Xrax",
      "Yrax",
      "Zrax",
      "Auric",
      "Bourse",
      "Bullion",
      "Chattel",
      "Coinage",
      "Consign",
      "Creditport",
      "Customs",
      "Dividend",
      "Escrow",
      "Freightage",
      "Guildhall",
      "Ingot Bay",
      "Lading",
      "Leasehold",
      "Lombard",
      "Margin",
      "Mint",
      "Specie",
      "Tariff",
      "Tonnage",
      "Tradewind",
      "Treasury",
      "Usance",
      "Venture Bay",
      "Wharfage"
    ]
  },
  extends: "trek-core",
  lexicon: `
# settlements
city: exchange 4, vault 3, bourse 3, port 3
town: market 4, depot 3, harbor 2, station 2
village: post 3, dock 2, yard 2
hamlet: stall 2, post 2

# places
home: vault 3, lodge 2
hall: bourse 4, exchange 3, treasury 2
market: exchange 4, bazaar 3, market 3
harbour: freeport 4, dock 3, port 2
tower: spire 3, beacon 2

# modifiers
new: free 4, new 2
old: guild 3, elder 2
great: grand 4, rich 3
golden: golden 4, amber 3
silver: silver 3, coin 2
rich: opulent 3, rich 3
lucky: fortune 3, lucky 2

# lands
land: charter 4, franchise 3, reach 2
realm: consortium 4, guild 3, syndicate 2
domain: ledger 3, zone 2
`,
  people: {
    male: { names: ["Brax", "Gail", "Krax", "Lekk", "Morg", "Prak", "Quarx", "Rhom", "Vex", "Krell"] },
    female: { names: ["Aura", "Bela", "Fina", "Gema", "Lira", "Mina", "Pela", "Sela", "Tala", "Zela"] }
  },
  settled: 0.65,
  patterns: {
    "modifier-generic": { weight: 32, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 24, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 16, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 12, templates: "{generic} of {root} 7, {root}'s {generic} 3" },
    "owner-generic": { weight: 6, female: 0.4, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^lnrs])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Trade Consortium",
      "Zelari Exchange",
      "Grand Treasury",
      "Guild of Commerce",
      "Merchant Alliance",
      "Freeport League",
      "Bullion Syndicate",
      "Chartered Houses",
      "Customs Authority",
      "Auric Directorate",
      "Freight Combine",
      "Maritime Compact",
      "Tariff Union",
      "Venture Guild",
      "Vault Assembly",
      "Mercantile Congress",
      "Ledger Compact",
      "Bourse Confederacy",
      "Specie League",
      "Golden Exchange"
    ]
  }
};
