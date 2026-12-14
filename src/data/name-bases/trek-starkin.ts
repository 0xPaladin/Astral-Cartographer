import type { WrittenNameBase } from "@/types/names";

export const trekStarkin: WrittenNameBase = {
  description: "Senatorial star-kin: Latinate twin-world names of praetorians, proconsuls and secret tribunals",
  length: [5, 13],
  places: {
    names: [
      "Rhaeva",
      "Rhaemus",
      "Vesperia",
      "Caelia",
      "Valerian",
      "Tullius",
      "Sullis",
      "Cassian",
      "Drusilla",
      "Octavia",
      "Flavius",
      "Aurelia",
      "Lucius",
      "Marcellus",
      "Vespian",
      "Severus",
      "Claudius",
      "Nerva",
      "Domitia",
      "Cornelia",
      "Quintus",
      "Fabian",
      "Aemilia",
      "Gaius",
      "Livia",
      "Sabina",
      "Sextus",
      "Tiberis",
      "Valens",
      "Cato",
      "Brutus",
      "Decimus",
      "Fulvia",
      "Gracchus",
      "Horatia",
      "Junia",
      "Licinia",
      "Manlius",
      "Nero",
      "Otho",
      "Pliny",
      "Pompeia",
      "Regulus Prime",
      "Scipio",
      "Tacitus",
      "Trajan",
      "Vespasian",
      "Appia",
      "Brundis",
      "Capua",
      "Dacia",
      "Etruria",
      "Falernum",
      "Gallia",
      "Hispania",
      "Illyria",
      "Judea",
      "Latium",
      "Moesia",
      "Noricum"
    ]
  },
  extends: "trek-core",
  lexicon: `
# settlements
city: praetorium 4, metropolis 3, senate 3, citadel 2
town: castra 4, colonia 3, municipium 2, port 2
village: vicus 3, villa 3, outpost 2
hamlet: villa 3, post 2

# places
home: domus 3, villa 2
hall: senate 4, curia 3, forum 2
fort: castra 4, bastion 3, citadel 2
harbour: portus 3, dock 2
market: forum 4, market 2
tower: watchtower 3, spire 2

# modifiers
new: nova 4, new 2
old: elder 3, ancient 2
great: grand 4, high 2
black: obsidian 3, shadow 3
white: marble 3, silver 2
red: crimson 3, imperial 2
green: emerald 3, jade 2
golden: aureate 3, gold 2
star: astral 3, stellar 2

# lands
land: province 4, sector 3, march 2
realm: star-empire 3, republic 3, senate 2
domain: prefecture 3, domain 2
`,
  people: {
    male: {
      names: ["Cassian", "Decius", "Flavius", "Lucius", "Marcellus", "Nero", "Quintus", "Severus", "Tullius", "Valens"]
    },
    female: {
      names: ["Aurelia", "Cornelia", "Drusilla", "Fulvia", "Junia", "Livia", "Octavia", "Sabina", "Valeria", "Vespera"]
    }
  },
  settled: 0.6,
  patterns: {
    "modifier-generic": { weight: 30, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 22, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 16, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 12, templates: "{generic} of {root} 7, {root} {generic} 3" },
    "owner-generic": { weight: 4, female: 0.5, templates: "{root}'s {generic} 7, {root} {generic} 3" }
  },
  rules: [{ match: "([^lnrs])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Star Senate",
      "Twin-World Imperium",
      "Praetorian Guard",
      "Rhaevan Republic",
      "Consular Directorate",
      "Grand Prefecture",
      "Imperial Tribunal",
      "Senatorial Compact",
      "Emerald Fleet",
      "Outer Marches",
      "Proconsular League",
      "Shadow Directorate",
      "Patrician Assembly",
      "Star-Kin Empire",
      "First Consulate",
      "Imperial Curia",
      "Border Legions",
      "Vesperian Union",
      "Tribunal Authority",
      "Crown Prefecture"
    ]
  }
};
