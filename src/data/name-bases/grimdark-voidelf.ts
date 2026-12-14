import type { WrittenNameBase } from "@/types/names";

export const grimdarkVoidelf: WrittenNameBase = {
  description: "Ancient void-elves: melodic, elegiac names of worldships, maiden gardens and star-path shrines",
  length: [5, 13],
  places: {
    names: [
      "Aeloria",
      "Bel-Ael",
      "Calaen",
      "Elariel",
      "Faelond",
      "Ilyndor",
      "Kaelenis",
      "Lothiel",
      "Maeril",
      "Neldor",
      "Orelion",
      "Saelindra",
      "Taelor",
      "Vaelith",
      "Ylrion",
      "Aetheria",
      "Baelith",
      "Caelora",
      "Daelen",
      "Elenwe",
      "Faerion",
      "Galaen",
      "Haelor",
      "Ilmar",
      "Kaeloril",
      "Laerion",
      "Maelor",
      "Naelith",
      "Olenor",
      "Paelor",
      "Quelor",
      "Raelion",
      "Sylvaris",
      "Thaelen",
      "Ulorin",
      "Valenwe",
      "Waelor",
      "Xaelith",
      "Yaelor",
      "Zaelion",
      "Starweave",
      "Crystal Spire",
      "Dreamvault",
      "Glimmerwake",
      "Mist-Path",
      "Mooncrest",
      "Silversheen",
      "Spiritgate",
      "Starloom",
      "Sunpetal",
      "Twilight Dome",
      "Voidgarden",
      "Whisperwind",
      "Aetherhaven",
      "Dawnchorus",
      "Elderwatch",
      "Fatespin",
      "Glassbloom",
      "Lamentis",
      "Sorrowstar"
    ]
  },
  extends: "grimdark-core",
  lexicon: `
# settlements
city: worldship 4, spire 3, haven 3, sanctum 2
town: shrine 4, dome 3, garden 3, watch 2
village: grove 3, refuge 3, waystation 2
hamlet: shrine 3, vigil 2

# places
home: dome 3, haven 2
hall: conclave 4, court 3
wood: garden 4, glade 3, grove 2
temple: shrine 4, sanctum 3
tower: spire 4, beacon 3
gate: star-gate 4, portal 3

# modifiers
new: crystal 3, maiden 2
old: ancient 4, elder 3
white: ivory 3, pearl 3
black: obsidian 3, twilight 3
blue: astral 3, azure 2
green: emerald 3, verdant 2
golden: solar 3, amber 2
lost: exiled 3, lost 2
ghost: spirit 4, phantom 2

# lands
land: domain 3, path 3, reach 2
realm: conclave 4, court 3, worldship 2
domain: sanctuary 3, dominion 2
`,
  people: {
    male: { names: ["Aelor", "Caelen", "Elion", "Faelar", "Ilyan", "Kaelen", "Lothar", "Neldor", "Orel", "Vaelin"] },
    female: {
      names: ["Aeloria", "Belia", "Elariel", "Faelina", "Ilyria", "Lothiel", "Maeril", "Saelia", "Thaelis", "Vaelith"]
    }
  },
  settled: 0.6,
  patterns: {
    "modifier-generic": { weight: 30, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 22, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 16, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 12, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 5, female: 0.5, templates: "{root}'s {generic} 7, {root} {generic} 3" }
  },
  rules: [{ match: "([^lnrs])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Worldship Conclave",
      "Aether-Born Court",
      "Star-Path League",
      "Exile Hosts",
      "Maiden Protectorate",
      "Crystal Seers",
      "Twilight Fleet",
      "Spirit-Gate Concord",
      "Dawn Choir",
      "Elder Sanctuary",
      "Astral Weavers",
      "Ivory Citadel",
      "Sorrowful Host",
      "Moon-Crest Fleet",
      "Web-Path Watchers",
      "Verdant Enclave",
      "Golden Armada",
      "Luminous Exiles",
      "Solar Conclave",
      "Void-Elf League"
    ]
  }
};
