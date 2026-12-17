import type { WrittenNameBase } from "@/types/names";

export const cosmicDominion: WrittenNameBase = {
  description: "Ashari Dominion honor-conquerors: guttural clan holds and war-camp names",
  length: [4, 11],
  places: {
    names: [
      "Kargath",
      "Vashkar",
      "Drakmor",
      "Skarnhold",
      "Grulthar",
      "Kazrun",
      "Vorn Pass",
      "Thrax Gate",
      "Ghol Keep",
      "Makdar",
      "Razhkar",
      "Uzgan Fields",
      "Kragova",
      "Sharghul",
      "Volkan Reach",
      "Drukkar",
      "Ghorstok",
      "Zavrash",
      "Karnvek",
      "Tuzgor",
      "Balgrim",
      "Kravod",
      "Shazzar",
      "Gonvak",
      "Urthak",
      "Vazgor Ridge",
      "Khalzar",
      "Morvak",
      "Grumthar",
      "Skorvane",
      "Tarkhul",
      "Vulgash",
      "Zharnok",
      "Bokras",
      "Drashkar",
      "Grukthar Vale",
      "Kozvane",
      "Maghrul",
      "Narzak",
      "Rukhgar",
      "Sarvholt",
      "Tovrash",
      "Ulgarn",
      "Vrakmora",
      "Zarhul",
      "Ganthok",
      "Khruvak",
      "Ozgarn",
      "Ravdok",
      "Skulzar",
      "Trakhem",
      "Voshgar",
      "Zundrak",
      "Garvok",
      "Hulgarn",
      "Karveth",
      "Nuvrash"
    ]
  },
  extends: "cosmic-core",
  lexicon: `
# settlements
city: kar 4, hold 3, gar 3, karth 2
town: kara 4, camp 3, post 3
village: thak 3, grast 2, kesh 2
hamlet: kesh 3, ost 2

# places
home: hearth 3, karth 3
farm: field 3, grast 2
hall: hall 3, mead-hall 2, court 2
field: plain 3, field 2, marches 2
fort: hold 5, bastion 3, watch 2
bridge: span 2, crossing 2
harbour: port 3, harbor 2, anchorage 2
valley: vale 3, gorge 3
market: bazaar 3, market 2
castle: hold 4, keep 3, citadel 2
mount: peak 3, crag 3
shore: shore 2, strand 2
island: isle 3, sker 2
haven: harbor 4, refuge 2
spring: well 3, spring 2
tower: watch 4, spire 2
gate: gate 4, gath 3
landing: landing 3, dock 2
wall: wall 3, rampart 3
watch: watch 4, vigil 2
rock: crag 3, stone 2
crag: crag 4
gorge: gorge 4, chasm 2
peak: peak 4, horn 2
horn: horn 3
spear: spear 3
shield: shield 3, aegis 2
claw: claw 3
tooth: fang 3
way: way 3, road 2
guard: guard 3, ward 2

# modifiers
new: nar 3, new 2
old: var 3, old 2
great: gran 3, great 2
little: kes 3
long: vor 3
broad: dur 3
high: tar 3, high 2
north: norvak 3
south: surath 3
east: ozkar 3
west: veskar 3
black: dorn 3, black 2
white: valk 3, white 2
red: raz 3, red 2
green: gral 3
golden: zol 3
grey: skar 4
blue: azk 3
bright: rad 3
cold: khaz 3
storm: zar 4, storm 2
night: nok 3
sun: sol 3, solk 2
moon: murn 3
star: stark 3, zarn 2
fire: pyr 3, fyr 2
blood: ghor 3
bone: ost 3
iron: zek 4, iron 2
stone: kar 4, stone 2
wolf: varg 3
bear: urg 3
eagle: zur 3
strong: thar 3
swift: vaz 3
last: mor 3
free: drak 3
grim: grim 3

# lands
land: march 4, land 3, reach 2
realm: dominion 4, realm 2
march: marches 4, march 3
domain: domain 3, holding 3
reach: reach 3, expanse 2
country: land 2
crown: crown 3
folk: horde 3, clan 2
coast: coast 2, strand 2
isles: isles 3
`,
  rules: [
    { match: "([aeiou])\\1+", replace: "$1" },
    { match: "([^krvzg])\\1+", replace: "$1" }
  ],
  people: {
    male: {
      names: [
        "Kravus",
        "Draxus",
        "Vashkar",
        "Gorn",
        "Thraz",
        "Kargath",
        "Zul",
        "Bramm",
        "Skarg",
        "Urkon",
        "Vorgath",
        "Zharok",
        "Maldrun",
        "Rakhaz",
        "Kruven"
      ]
    },
    female: {
      names: [
        "Draxa",
        "Kessa",
        "Vasha",
        "Grima",
        "Zhara",
        "Ulla",
        "Skorra",
        "Kargha",
        "Ruzka",
        "Mavra",
        "Thressa",
        "Vozra",
        "Ghalda",
        "Orza",
        "Kravenna"
      ]
    }
  },
  settled: 0.6,
  patterns: {
    "modifier-generic": { weight: 40, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    compound: { weight: 30, templates: "{modifier}{generic} 7, {modifier} {generic} 3" },
    "root-land": { weight: 12, templates: "{root}{generic} 6, {root} {generic} 4" },
    "generic-of": { weight: 4, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 2, female: 0.3, templates: "{root}'s {generic} 7, {root} {generic} 3" }
  },
  groups: {
    polities: [
      "Ashari Dominion",
      "Warlord Ascendancy",
      "Kargath Empire",
      "Clan of the Iron Throat",
      "Vrakmor Dominion",
      "Horde of the Broken Spear",
      "Sovereign Warhost",
      "Throne of Spears",
      "Zarhul Dominion",
      "Clans of the Red Plain",
      "Grumthar Ascendancy",
      "Iron Oath Dominion",
      "Khalzar Empire",
      "Host of the Black Glacier",
      "Vazgor Dominion",
      "Order of the Fist",
      "Uzgarn Horde",
      "Skarn Empire",
      "Conquest of Drakmor",
      "Blood Banner Dominion",
      "Gath of Worlds",
      "Urthak Warhost",
      "Kravod Ascendancy",
      "Banner of the Last March"
    ]
  }
};
