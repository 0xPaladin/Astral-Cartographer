import type { WrittenNameBase } from "@/types/names";

export const grimdarkGreenskin: WrittenNameBase = {
  description: "Space-faring greenskin raiders: brutal, noisy names of scrap-hulks, rok-forts and warband camps",
  length: [4, 11],
  places: {
    names: [
      "Skraag",
      "Krumhold",
      "Grotpit",
      "Skarrock",
      "Blasta",
      "Smashpit",
      "Clanghold",
      "Bossrock",
      "Scraptop",
      "Teefhold",
      "Basha",
      "Krump",
      "Stompa",
      "Zapp",
      "Boomrock",
      "Burna",
      "Choppa",
      "Clangrock",
      "Fanga",
      "Gashrock",
      "Grindpit",
      "Hackhold",
      "Jawsrock",
      "Klank",
      "Lugg",
      "Mashpit",
      "Mawrock",
      "Gearpit",
      "Nobb",
      "Rippit",
      "Rokfort",
      "Rumble",
      "Rustrock",
      "Shokk",
      "Skab",
      "Skarr",
      "Slamm",
      "Smokestack",
      "Snarlrock",
      "Sporepit",
      "Beastpen",
      "Stikk",
      "Thumpa",
      "Trashhold",
      "Tuskrock",
      "Wreckpit",
      "Bungle",
      "Cragbash",
      "Dregpit",
      "Fangmash",
      "Gorgepit",
      "Grubhold",
      "Junkfort",
      "Krakrock",
      "Muckpit",
      "Rivetbash",
      "Scrag",
      "Slagbash",
      "Spikepit",
      "Warchief Rock"
    ]
  },
  extends: "grimdark-core",
  lexicon: `
# settlements
city: megafort 4, rok 3, scrapcity 3, warcamp 2
town: scrapyard 4, fort 3, pit 3, camp 2
village: camp 4, hovel 3, pen 2
hamlet: pit 3, camp 2

# places
home: hut 3, camp 2
hall: boss-hall 4, pit 2
fort: rok 4, fort 4, junkwall 2
forge: gearworks 4, smithy 3, scrapworks 2
mine: digpit 4, mine 2
tower: watchtower 3, stack 2

# modifiers
new: fresh 3, big 3
old: old 3, rusty 3
great: mega 4, big 4
black: soot 3, black 3
red: red 4, bloody 3
green: green 4, fungus 2
iron: scrap 4, iron 4
fire: burna 4, flame 2
strong: boom 3, clang 3

# lands
land: turf 4, warzone 3, wastes 2
realm: horde 4, mob 3, warband 2
domain: territory 3, turf 2
`,
  people: {
    male: { names: ["Basha", "Grimjaw", "Klank", "Krum", "Maw", "Nobb", "Skraag", "Smash", "Stomp", "Thump"] },
    female: { names: ["Basha", "Grimjaw", "Klank", "Krum", "Maw", "Nobb", "Skraag", "Smash", "Stomp", "Thump"] }
  },
  settled: 0.45,
  patterns: {
    "modifier-generic": { weight: 32, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 30, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 16, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 8, templates: "{generic} of {root} 7, {root}'s {generic} 3" },
    "owner-generic": { weight: 8, female: 0.1, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^gkpz])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Scrap-Clans",
      "Ironjaw Horde",
      "Red-Rok Raiders",
      "Boom-Boyz Fleet",
      "Gear-Mob Compact",
      "Blood-Moon Mob",
      "Teef-Takers",
      "Spore-Horde",
      "Smash-Fleet",
      "Burna-Clans",
      "Rust-Hulk Armada",
      "Big-Boss Warchiefs",
      "Fang-Mob",
      "Rok-Fort League",
      "Junk-Hulk Horde",
      "Choppa Clans",
      "Wreck-Fleet",
      "Skull-Krumpers",
      "Greenskin Horde",
      "Great War-Mob"
    ]
  }
};
