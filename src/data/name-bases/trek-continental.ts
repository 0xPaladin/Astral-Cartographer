import type { WrittenNameBase } from "@/types/names";

export const trekContinental: WrittenNameBase = {
  description: "Classic Trek Continental base imported from the pre-1.160 fork data",
  length: [5, 13],
  places: {
    names: [
      "Valmont",
      "Auberive",
      "Cervin",
      "Douran",
      "Estere",
      "Ferran",
      "Garibal",
      "Hollen",
      "Ivria",
      "Jarnac",
      "Kelvar",
      "Lucerne",
      "Mirabel",
      "Novara",
      "Obernd",
      "Provenza",
      "Quintal",
      "Rossel",
      "Sarenza",
      "Tivoli",
      "Urdan",
      "Vellin",
      "Wendel",
      "Xanthe",
      "Yonne",
      "Zerma",
      "Albre",
      "Belmonte",
      "Corvino",
      "Durbel",
      "Escalona",
      "Fontena",
      "Granval",
      "Hautecourt",
      "Iveron",
      "Jarnaud",
      "Lacroix",
      "Montreuil",
      "Novarre",
      "Orlens",
      "Perance",
      "Quiberon",
      "Rivelle",
      "Sancerre",
      "Tournefe",
      "Vascourt",
      "Yvelines",
      "Zellwood",
      "Bourdon",
      "Cazene",
      "Derval",
      "Esteval",
      "Girardin",
      "Hauteville",
      "Jonville",
      "Laroche",
      "Merance",
      "Noval",
      "Ozoir",
      "Perrand",
      "Quatreville",
      "Roussac",
      "Sivrac",
      "Terval",
      "Urville",
      "Varenne",
      "Wierre",
      "Yssandon",
      "Amboise",
      "Brenneville",
      "Cernay",
      "Doulevant",
      "Esvres",
      "Fontenay",
      "Guerville",
      "Harfleur",
      "Ivry",
      "Joinville",
      "Kerveur",
      "Limours",
      "Mantes",
      "Noisy",
      "Orsay",
      "Palaiseau",
      "Rambouillet",
      "Sceaux",
      "Tergnier",
      "Vaucresson",
      "Yvetot"
    ]
  },
  extends: "trek-core",
  lexicon: `
# settlements
city: ville 4, port 3, cite 3, bourg 2
town: bourg 3, ville 3, village 2, port 2
village: village 4, hameau 2, bourg 2
hamlet: hameau 3, ferme 2

# places
home: maison 3, ferme 2
farm: ferme 4, domaine 2, verger 2
wood: bois 3, foret 2
hill: colline 3, mont 2
ford: guet 3, pont 2
harbour: port 4, rade 3, quai 2
valley: vallee 4, val 2
market: marche 3, place 2
castle: chateau 3, forteresse 2
shore: cote 3, rive 2
island: ile 3
lake: lac 3, etang 2
marsh: marais 3, fange 2
meadow: pre 3, prairie 2
grove: bosquet 3
bay: baie 3
cape: cap 3, pointe 2
tower: tour 3, phare 2
river: riviere 4, fleuve 3
brook: ruisseau 3

# modifiers
new: nouveau 4, neuf 2
old: vieux 3, ancien 2, premier 2
great: grand 4
little: petit 3
high: haut 3
low: bas 2
north: nord 4
south: sud 4
east: est 4
west: ouest 4
black: noir 3
white: blanc 3
red: rouge 3
green: vert 3
golden: or 3, dore 2
grey: gris 2
blue: bleu 3
iron: fer 3
stone: pierre 3

# lands
land: province 4, territoire 3, domaine 2, colonie 2
realm: republique 3, union 2, etat 2
march: frontiere 3, marche 2
domain: domaine 2, territoire 2
reach: etendue 3
crown: couronne 2
folk: peuple 2
coast: cote 2
isles: iles 2
`,
  settled: 0.55,
  patterns: {
    "modifier-generic": { weight: 30, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 28, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 12, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 8, templates: "{generic} de {root} 7, {root} {generic} 3" },
    "owner-generic": { weight: 6, female: 0.5, templates: "{root} {generic} 7, {root}'s {generic} 3" }
  },
  rules: [{ match: "([^nlrs])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Federation of Terra",
      "Continental Union",
      "Concord of Terra",
      "United Continents",
      "Terrestrial Compact",
      "Old Republic",
      "Solar League",
      "Concordance of Terra",
      "Union of States",
      "Terrestrial Assembly",
      "Chamber of Nations",
      "Pan-Terra Union",
      "Continental Compact",
      "Grand Concord",
      "Terrestrial Federation",
      "Union of the Continents",
      "Reformed Assembly",
      "Confederate Nations",
      "Euro-Terra Compact",
      "Continental Council"
    ]
  }
};
