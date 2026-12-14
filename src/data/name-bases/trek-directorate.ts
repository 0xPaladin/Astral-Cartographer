import type { WrittenNameBase } from "@/types/names";

export const trekDirectorate: WrittenNameBase = {
  description: "Authoritarian censorates: clipped names of military garrisons, state tribunals and arid mining worlds",
  length: [4, 12],
  places: {
    names: [
      "Kardath",
      "Baelor",
      "Torath",
      "Gural",
      "Dakoren",
      "Marek",
      "Kelvar Prime",
      "Sarkath",
      "Velor",
      "Orek",
      "Tarek",
      "Parnor",
      "Cadan",
      "Brelak",
      "Dorak",
      "Fenor",
      "Gralok",
      "Harath",
      "Irek",
      "Jarak",
      "Korath",
      "Larak",
      "Morakhan",
      "Narak",
      "Orath",
      "Prak",
      "Qarak",
      "Rarek",
      "Sorak",
      "Tarak",
      "Urak",
      "Varak",
      "Warak",
      "Xarak",
      "Yarak",
      "Zarak",
      "Adath",
      "Bedath",
      "Cedath",
      "Dedath",
      "Edath",
      "Fedath",
      "Gedath",
      "Hedath",
      "Idath",
      "Jedath",
      "Kedath",
      "Ledath",
      "Medath",
      "Nedath",
      "Oredath",
      "Pedath",
      "Quedath",
      "Redath",
      "Sedath",
      "Tedath",
      "Udath",
      "Vedath",
      "Wedath",
      "Zedath"
    ]
  },
  extends: "trek-core",
  lexicon: `
# settlements
city: command 4, prefecture 3, citadel 3, nexus 2
town: garrison 4, depot 3, station 2, outpost 2
village: labor-camp 3, post 3, compound 2
hamlet: post 3, watch 2

# places
home: compound 3, quarters 2
hall: tribunal 4, bureau 3, command 2
fort: garrison 4, redoubt 3, bastion 2
mine: quarry 4, extraction 3, mine 2
tower: watchtower 3, relay 2

# modifiers
new: central 3, new 2
old: state 3, first 2
great: supreme 4, high 2
black: obsidian 4, iron 3
grey: ash 3, slate 3
red: crimson 3
dry: arid 3, dust 2
hard: stern 3, hard 2

# lands
land: prefecture 4, sector 3, territory 2
realm: union 4, directorate 4, order 2
domain: mandate 3, zone 2
`,
  people: {
    male: { names: ["Baelor", "Cadan", "Doran", "Gralok", "Kardath", "Marek", "Orek", "Tarek", "Torath", "Velor"] },
    female: { names: ["Adara", "Bela", "Cedra", "Dara", "Kela", "Mora", "Nera", "Sora", "Tara", "Vela"] }
  },
  settled: 0.65,
  patterns: {
    "modifier-generic": { weight: 32, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 24, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 16, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 12, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 4, female: 0.4, templates: "{root}'s {generic} 7, {root} {generic} 3" }
  },
  rules: [{ match: "([^rktn])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Central Directorate",
      "Iron Censorate",
      "State Union",
      "Censorate Authority",
      "Garrison Prefecture",
      "Supreme Tribunal",
      "Order of Kardath",
      "Military Directorate",
      "Border Prefecture",
      "Iron Prefecture",
      "Bureau of Order",
      "Occupation Mandate",
      "Mining Syndicate",
      "Tribunal Council",
      "High Directorate",
      "Sovereign Prefecture",
      "Garrison League",
      "State Authority",
      "Sector Censorate",
      "Censorate Union"
    ]
  }
};
