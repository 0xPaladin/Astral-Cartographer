import type { WrittenNameBase } from "@/types/names";

export const cosmicSkysong: WrittenNameBase = {
  description: "Vanir Aeslings: sky-god enclaves with rolling epithets of storm and mead-hall",
  length: [5, 13],
  places: {
    names: [
      "Aesvane",
      "Gladensheim",
      "Stormsong",
      "Vingmark",
      "Thundar Hold",
      "Skyldheim",
      "Bifmal Gate",
      "Aldis Reach",
      "Ragnfast",
      "Valdris",
      "Himmel Sker",
      "Eldris Spire",
      "Falkheim",
      "Sigrun Vale",
      "Vanatholm",
      "Oskvig",
      "Galdheim",
      "Mjolk Bay",
      "Starharrow",
      "Ulfstrid",
      "Yrnvall",
      "Aldheim",
      "Bolverk Pass",
      "Draumvang",
      "Eikthyrn",
      "Fjellmark",
      "Gungval",
      "Hlodvane",
      "Iskfall",
      "Jarnvid Reach",
      "Kolvind",
      "Ljosgard",
      "Myrkstall",
      "Nordhjem",
      "Ostholt",
      "Rimfald",
      "Skjoldvang",
      "Svalbrand",
      "Tarnheim",
      "Urdvell",
      "Varglid",
      "Vethrfall",
      "Yggdris Vale",
      "Aurvandil Mark",
      "Breidvane",
      "Dvalinholm",
      "Eyrivall",
      "Fimbul Sker",
      "Grimholt",
      "Hervang",
      "Ingjald Reach",
      "Karnstall",
      "Lofnheim",
      "Mistvell",
      "Njordfall",
      "Othinsgard",
      "Runvald"
    ]
  },
  extends: "cosmic-core",
  lexicon: `
# settlements
city: heim 4, gard 3, holm 3, borg 2
town: vang 4, stad 3, mark 3
village: stall 3, thorp 3, vik 2
hamlet: thorp 4, boer 2

# places
home: hall 4, heim 3
farm: garth 3, field 2
hall: mead-hall 4, hall 3
field: vang 4, field 2
wood: holt 4, skog 2
hill: haug 3, rise 2
fort: hold 5, borg 3, fast 2
bridge: span 2, bridge 2
harbour: vik 4, harbor 2, quay 2
valley: vall 4, dale 2
market: strand 2, market 2
castle: borg 4, keep 2
mount: fjell 4, peak 2
shore: strand 4, shore 2
island: sker 4, holm 3, isle 2
lake: tarn 4, mere 2
haven: vik 4, haven 3
spring: kelda 4, well 2
meadow: vang 4, eng 2
bay: vik 4, bight 2
tower: vane 4, spire 3
ridge: ryg 3, ridge 2
pass: gap 2, pass 2
falls: foss 4, falls 3
gate: gate 3, grind 3
landing: landing 3, strand 2
rock: stone 3, rock 2
crag: crag 3
fell: fell 4
peak: peak 3, horn 2
horn: horn 3
spear: spear 3
shield: skjold 4, shield 2
raven: raven 3, hrafn 2
eagle: arn 3, eagle 2
wolf: ulf 4, wolf 2
bear: bjorn 4
song: song 4, kvad 2
way: way 3, vei 2
guard: vard 3, guard 2

# modifiers
new: ny 3, new 2
old: aldr 4, old 2
great: stor 4, great 2
little: liten 3
long: lang 4
broad: breid 4
deep: djup 3
high: hoy 4, high 2
north: nord 4
south: sor 3
east: ost 4
west: vest 4
black: myrk 4, svart 3
white: hvit 4, blank 2
red: rodr 4
green: gronn 3
golden: gull 4, golden 2
grey: gra 4
blue: bla 3
bright: bjar 4
cold: kul 3, cold 2
storm: storm 4, skald 2
mist: dim 3, mist 2
night: natt 4
sun: sol 4
moon: mani 3, moon 2
star: stjern 4, star 3
fire: eld 4, fyra 2
blood: blod 3
bone: ben 3
iron: jarn 4, iron 2
stone: stein 4, stone 2
oak: eik 4
ash: ask 3
thorn: torn 3
silver: solv 4, silver 2
gold: gull 4
swift: snar 3
last: sist 2
holy: veig 3, helg 2
true: true 2

# lands
land: mark 4, land 3, rike 2
realm: rike 4, realm 2
march: mark 4, grense 2
domain: veld 3, domain 2
reach: reach 3, vid 2
country: land 2
crown: krone 3
folk: folk 3, aett 2
coast: kyst 4, coast 2
isles: sker 4, isles 2
`,
  rules: [{ match: "([^lnrsv])\\1+", replace: "$1" }],
  joining: ["of"],
  people: {
    male: {
      names: [
        "Aldis",
        "Bolverk",
        "Dagfinn",
        "Eirikr",
        "Falki",
        "Gunnvald",
        "Hjalmar",
        "Ingvar",
        "Jarlvik",
        "Kolbrand",
        "Magnarr",
        "Nordheim",
        "Osric",
        "Runvald",
        "Sigmarr",
        "Thjodrek",
        "Valdris",
        "Yngvar"
      ]
    },
    female: {
      names: [
        "Alvilda",
        "Brynhild",
        "Dagny",
        "Eldrid",
        "Freydis",
        "Gudruna",
        "Hervor",
        "Ingrun",
        "Kolfinna",
        "Lofna",
        "Misteld",
        "Nanna",
        "Oskvig",
        "Ragnfrid",
        "Sigrun",
        "Thyra",
        "Valdri",
        "Yrsa"
      ]
    }
  },
  settled: 0.6,
  patterns: {
    "modifier-generic": { weight: 38, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 32, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 12, templates: "{root} {generic} 5, {root}{generic} 5" },
    "generic-of": { weight: 5, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 2, female: 0.35, templates: "{root}'s {generic} 6, {root} {generic} 4" }
  },
  groups: {
    polities: [
      "Aesling Realm",
      "Sky Court of Vanir",
      "Thundar Hold",
      "Gladensheim",
      "Stormsong Dominion",
      "Skyldheim Realm",
      "Vingmark",
      "Eldris Reach",
      "Falkheim Realm",
      "Vanatholm",
      "Starharrow",
      "Ostholt",
      "Court of the Long Mead",
      "Sigrun Vale",
      "Aldis Realm",
      "Himmel Sker",
      "Rimfald",
      "Court of Falling Stars",
      "Draumvang",
      "Ljosgard Realm",
      "Iskfall",
      "Oskvig Realm",
      "Ulfstrid",
      "Yrnvall"
    ]
  }
};
