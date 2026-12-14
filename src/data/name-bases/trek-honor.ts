import type { WrittenNameBase } from "@/types/names";

export const trekHonor: WrittenNameBase = {
  description: "Martial honor-clans: guttural consonant-heavy names of great houses, war-fleets and mountain holds",
  length: [4, 11],
  places: {
    names: [
      "Kragh",
      "Qorath",
      "Vorgor",
      "Dhorak",
      "Khelmar",
      "Throgg",
      "Ghorak",
      "Kravosh",
      "Morgath",
      "Zorgh",
      "Brogath",
      "Drakkar",
      "Ghulak",
      "Hroth",
      "Jorath",
      "Kardok",
      "Lorgor",
      "Morak",
      "Norgath",
      "Orvak",
      "Pragh",
      "Qarok",
      "Rorgor",
      "Skarath",
      "Torgath",
      "Urghor",
      "Vargok",
      "Wragh",
      "Xorath",
      "Yorgor",
      "Zorvak",
      "Bargh",
      "Corgath",
      "Durgh",
      "Ergok",
      "Forath",
      "Grak",
      "Hargh",
      "Irghor",
      "Jorgh",
      "Korvak",
      "Largh",
      "Margh",
      "Norvak",
      "Orgh",
      "Pargh",
      "Qurgh",
      "Rargh",
      "Sargh",
      "Tarvak",
      "Urvak",
      "Vorgh",
      "Worvak",
      "Xargh",
      "Yargh",
      "Zarvak",
      "Khelg",
      "Thorg",
      "Gralk",
      "Vholk"
    ]
  },
  extends: "trek-core",
  lexicon: `
# settlements
city: bloodhold 4, fortress 3, citadel 3, hall 2
town: warcamp 3, garrison 3, hold 2, outpost 2
village: steading 3, camp 2, hold 2
hamlet: watch 2, post 2

# places
home: hall 3, hold 3
hall: great hall 4, council 3
fort: fortress 4, bloodhold 3, bastion 2
hill: crag 3, ridge 2
mount: peak 4, fang 2
harbour: fleet-dock 3, port 2

# modifiers
new: young 2, new 2
old: ancestral 4, elder 2
great: great 4, war 3
black: iron 3, obsidian 2
red: blood 4, crimson 3
fire: flame 3, cinder 2
iron: iron 4, steel 3
cold: frost 3, storm 2
wild: fierce 3, wild 2

# lands
land: march 3, sector 3, reach 2
realm: empire 4, high council 3, horde 2
domain: house-domain 3, territory 2
`,
  people: {
    male: { names: ["Kragh", "Korvak", "Dhorak", "Ghor", "Morg", "Throgg", "Vorgh", "Torg", "Khel", "Brog"] },
    female: { names: ["Brena", "Grakha", "Kora", "Lurka", "Margha", "Nora", "Shora", "Torga", "Vorga", "Zora"] }
  },
  settled: 0.5,
  patterns: {
    "modifier-generic": { weight: 30, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 25, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 18, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 10, templates: "{generic} of {root} 7, {root}'s {generic} 3" },
    "owner-generic": { weight: 6, female: 0.4, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^rkgh])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "High Council",
      "Honor-Clan Empire",
      "Blood-Hold Mandate",
      "Great Houses",
      "Iron War-Fleet",
      "Warrior Compact",
      "Crag-Fleet Confederacy",
      "Ancestor-Clan League",
      "Crimson Armada",
      "Border War-Hosts",
      "Battle-Crown Domain",
      "Oath-Sworn Empire",
      "Storm-Clan Pact",
      "Shield-Wall Council",
      "Northern War-Clans",
      "Grand Chieftaincy",
      "Steel Horde",
      "Victory Fleet",
      "Kragh Imperium",
      "Dominion of Blades"
    ]
  }
};
