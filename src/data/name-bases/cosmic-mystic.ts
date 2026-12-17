import type { WrittenNameBase } from "@/types/names";

export const cosmicMystic: WrittenNameBase = {
  description: "Mystic Circle: astral-order adepts naming veils, wells and sanctums of the hidden arts",
  length: [5, 14],
  places: {
    names: [
      "Veil Sanctum",
      "Kamarhal",
      "Runespire",
      "Moonwell",
      "Astral Atheneum",
      "Shadowfen Reach",
      "Glyphgate",
      "Sable Cloister",
      "Witchlight Harbor",
      "Cronespire",
      "Oracle's Rest",
      "Starfall Abbey",
      "Candlemere",
      "Duskmire",
      "Emberglyph",
      "Fateweald",
      "Grimoire Hall",
      "Hexenhollow",
      "Incantelle",
      "Jadefeather Shrine",
      "Kellsdeep",
      "Lorelily Pond",
      "Maledict Gate",
      "Ninth Sign",
      "Oathwell",
      "Portalmere",
      "Quietus Vale",
      "Ritual of Stones",
      "Serpent Column",
      "Thaumaturge's Stair",
      "Umbral Atheneum",
      "Vigil of Glass",
      "Wyrdlight Hollow",
      "Xanthic Seal",
      "Yarrow Circle",
      "Zodiac Terrace",
      "Aetherloom",
      "Bellrune Court",
      "Covenrock",
      "Diviner's Walk",
      "Enochian Steps",
      "Feyline Crossing",
      "Gloaming Vault",
      "Hall of Mirrors",
      "Illusionist's Garden",
      "Jinxmoor",
      "Keeper of Gates",
      "Labyrinth Green",
      "Mirrorwood",
      "Nightshade Bower",
      "Otherwhere Dock",
      "Pentacle Rise",
      "Quiet Scriptorium",
      "Reliquary Sky",
      "Sigil Terrace",
      "Tallowmark",
      "Verdigris Shrine",
      "Wraithlight Bay"
    ]
  },
  extends: "cosmic-core",
  lexicon: `
# settlements
city: sanctum 4, spire 3, cloister 3
town: haven 3, cloister 4, rest 3
village: dell 3, rest 3, fold 2
hamlet: rest 3, hermitage 2

# places
home: hearth 4, sanctum 3
farm: tilthe 3, grange 2
hall: hall 3, court 3
field: mead 3, field 2
wood: mirrorwood 3, grove 4, wood 2
hill: barrow 4, rise 2
fort: hold 4, bastion 3
bridge: crossing 3, span 2
harbour: harbor 3, quay 3
valley: vale 4, hollow 3
market: exchange 2, court 2
castle: keep 4, fastness 3
mount: crown 3, height 2
shore: strand 3, shore 2
island: isle 4, skerry 2
lake: mere 4, well 3
haven: haven 5, refuge 3
spring: well 5, fount 3
meadow: lea 3, mead 2
bay: bight 3, bay 2
tower: spire 5, runespire 3
ridge: crest 3, ridge 2
pool: mere 4, well 3
glade: glade 4
hollow: hollow 4, dell 2
glen: glen 4
cave: cavern 4, hollow 2
shrine: shrine 4, fane 3
temple: sanctum 4, fane 3
abbey: abbey 4, cloister 3
hermitage: hermitage 4, cell 2
well: well 5, moonwell 3
gate: gate 4, threshold 3
landing: landing 3, stair 2
garden: garden 4, bower 3
song: hymn 4, song 2
way: way 3, path 2
hope: hope 3
guard: ward 3, vigil 2
beacon: lumen 3, beacon 3
stair: stair 4, stairway 2

# modifiers
new: nova 3, new 2
old: elder 4, ancient 3
great: grand 3, sovereign 2
little: lesser 3
long: long 2
deep: fathom 3, deep 3
high: high 3
north: boreal 3
south: austral 3
east: orient 3
west: occident 3
black: sable 4, umbral 3
white: alba 3, white 2
red: crimson 3
green: verdant 3, nightshade 2
golden: aurel 3, golden 2
grey: argent 3
blue: cerulean 3
dark: umbral 4, gloaming 3
bright: lucent 4, radiant 3
cold: crystalline 3
storm: tempest 3
mist: gossamer 4, mist 3
night: nocturn 4, midnight 3
sun: helio 3, sol 2
moon: lunar 4, selen 2
star: astral 4, wyrd 2
fire: empyrean 3, ember 2
dawn: aurora 4
dusk: vespers 4, gloaming 3
silver: argent 4, moonlit 2
gold: auric 3
crystal: crystal 3, glass 2
quiet: serene 4, silent 3
holy: consecrated 4, hallowed 3
fair: fair 3
free: unbound 3
true: true 3
far: ulterior 2
hidden: veiled 5, unseen 3
lost: lost 3
lone: lone 3
pale: pale 3
wild: wild 3
last: final 2
peace: pacific 3
glory: glory 2
ghost: ghost 3, wraith 3
witch: witch 3, crone 2
god: god 3, elder 2
dragon: dragon 3, wyrm 2
serpent: serpent 3

# lands
land: demesne 3, land 2
realm: realm 3
march: pale 3, march 2
domain: domain 3
reach: reach 4, expanse 2
country: land 2
crown: crown 2
folk: circle 4, coven 3
coast: littoral 3, coast 2
isles: isles 3, skerries 2
`,
  rules: [{ match: "([^lnrs])\\1+", replace: "$1" }],
  joining: ["of"],
  people: {
    male: {
      names: [
        "Alomar",
        "Balthior",
        "Cirinel",
        "Dorian",
        "Enoch",
        "Famian",
        "Grigor",
        "Hesperin",
        "Ivaros",
        "Kamar",
        "Lothaire",
        "Merlach",
        "Naburus",
        "Ostavel",
        "Pellinor",
        "Thessal"
      ]
    },
    female: {
      names: [
        "Cirine",
        "Morgause",
        "Thessaly",
        "Lilithra",
        "Rowena",
        "Sibylla",
        "Nephelia",
        "Ondrissa",
        "Pallia",
        "Vespera",
        "Agamede",
        "Bellona",
        "Cerridwen",
        "Delphine",
        "Eurydice",
        "Hecatine"
      ]
    }
  },
  settled: 0.5,
  patterns: {
    "modifier-generic": { weight: 38, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 32, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 10, templates: "{root} {generic} 5, {root}{generic} 5" },
    "generic-of": { weight: 5, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 2, female: 0.5, templates: "{root}'s {generic} 7, {root} {generic} 3" }
  },
  groups: {
    polities: [
      "Mystic Circle",
      "Order of the Veil",
      "Atheneum of the Star",
      "The Sable Cloister",
      "Convocation of Wells",
      "Guardians of the Gate",
      "The Wyrdwatch",
      "Kamarhal Circle",
      "Sisters of the Moonwell",
      "The Glyphbound",
      "Coven of the Quiet Sign",
      "Watchers of the Threshold",
      "The Runebound Order",
      "Circle of Candlemere",
      "The Sealed Circle",
      "Vigil of Mirrors",
      "The Fatespinners",
      "Order of Nightshade",
      "The Ninth Sign",
      "Adept Circle of Dusk",
      "The Hollow Choir",
      "Oathkeepers of the Well",
      "The Otherwhere Compact",
      "Loreguard of the Atheneum"
    ]
  }
};
