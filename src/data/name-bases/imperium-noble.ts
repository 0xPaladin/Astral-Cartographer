import type { WrittenNameBase } from "@/types/names";

export const imperiumNoble: WrittenNameBase = {
  description: "Classic Imperium Noble base imported from the pre-1.160 fork data",
  length: [4, 14],
  places: {
    names: [
      "Alder",
      "Ardent",
      "Ashby",
      "Astor",
      "Aurel",
      "Beaumont",
      "Bellamy",
      "Blackwood",
      "Brant",
      "Cadell",
      "Calvert",
      "Carlisle",
      "Cassian",
      "Corbin",
      "Crest",
      "Dacre",
      "Delacroix",
      "Devane",
      "Drayton",
      "Ellsworth",
      "Everard",
      "Fairfax",
      "Falk",
      "Fontaine",
      "Garland",
      "Greaves",
      "Hallow",
      "Harkness",
      "Harrow",
      "Hawthorne",
      "Hollis",
      "Ives",
      "Jardin",
      "Kestrel",
      "Lancaster",
      "Larkspur",
      "Laurent",
      "Leclair",
      "Lind",
      "Lovell",
      "Marchand",
      "Marlow",
      "Montague",
      "Morcant",
      "Neville",
      "Ormond",
      "Pembroke",
      "Prescott",
      "Ravenscroft",
      "Redmond",
      "Rochford",
      "Rook",
      "Rowan",
      "Sinclair",
      "St. Cyr",
      "Sutherland",
      "Talleyrand",
      "Thorne",
      "Valois",
      "Vance",
      "Vane",
      "Warwick",
      "Whitlock",
      "Wynn",
      "Yarrow",
      "Yorke",
      "Zell"
    ]
  },
  extends: "imperium-core",
  lexicon: `
# settlements
city: villa 4, domus 4, palatium 3, hortus 2
town: villa 3, praedium 3, hortus 2
village: villa 3, praedium 2, casa 2

# places
hall: curia 3, palatium 4, atrium 3
garden: hortus 5, viridarium 3

# modifiers
golden: aurea 4
silver: argentea 3
white: alba 3
red: purpurea 3
old: antiqua 3, prima 2
fair: nobilis 4, pulchra 2
bright: clara 3
lucky: felix 3
great: magna 2
little: parva 2

# lands
land: dominium 5, praedium 3, villa 2, regio 2
realm: regnum 3, imperium 2
march: marchia 2
domain: praedium 4, dominium 3
reach: regio 2
crown: corona 4
folk: populus 3
coast: ora 2
isles: insulae 2
`,
  settled: 0.5,
  patterns: {
    "modifier-generic": { weight: 35, templates: "{modifier} {generic} 7, {modifier}{generic} 3" },
    compound: { weight: 18, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    "root-land": { weight: 16, templates: "{root} {generic} 6, {root}{generic} 3, {root}ia 2" },
    "generic-of": { weight: 10, templates: "{generic} {root} 6, {root} {generic} 4" },
    "owner-generic": { weight: 6, female: 0.45, templates: "{root} {generic} 7, {root}'s {generic} 3" }
  },
  rules: [{ match: "([^lnrst])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "House Alder",
      "House Ardent",
      "House Astor",
      "House Beaumont",
      "House Bellamy",
      "House Blackwood",
      "House Calvert",
      "House Carlisle",
      "House Dacre",
      "House Delacroix",
      "House Drayton",
      "House Fairfax",
      "House Fontaine",
      "House Garland",
      "House Harkness",
      "House Hawthorne",
      "House Lancaster",
      "House Laurent",
      "House Montague",
      "House Neville",
      "House Pembroke",
      "House Ravenscroft",
      "House Sinclair",
      "House Sutherland",
      "House Thorne",
      "House Valois",
      "House Warwick",
      "House Whitlock"
    ],
    provinces: ["Duchy", "County", "Barony", "March", "Earldom", "Viscountcy", "Palatinate", "Domain", "Fief", "Honor"]
  }
};
