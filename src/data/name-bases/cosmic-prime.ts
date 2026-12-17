import type { WrittenNameBase } from "@/types/names";

export const cosmicPrime: WrittenNameBase = {
  description: "Primevane: a seeded offshoot, serene and ancient, avoiding the noisy worlds",
  length: [5, 14],
  places: {
    names: [
      "Primevan",
      "Ilumaya",
      "Serethis",
      "Aeloryn",
      "Vanathyra",
      "Silquess",
      "Onduviel",
      "Nymvara",
      "Thessaly Reach",
      "Elovarr",
      "Myriande",
      "Qualessin",
      "Ulanthir",
      "Veyathra",
      "Zephyrion",
      "Alduvess",
      "Caelmira",
      "Dorathiel",
      "Eriyande",
      "Fayolith",
      "Gwyndelis",
      "Halovene",
      "Ithuriel",
      "Jovanthe",
      "Kyravelle",
      "Lysandre",
      "Meridia",
      "Nyxathel",
      "Orivelle",
      "Perathis",
      "Quorvane",
      "Rivendelis",
      "Solvathra",
      "Tirvanye",
      "Umbrathis",
      "Valerith",
      "Wynthara",
      "Xylandra",
      "Ylovarr",
      "Zanthyss",
      "Amathiel",
      "Belthyra",
      "Cirvanne",
      "Delquess",
      "Enthyra",
      "Fenvalis",
      "Gwythira",
      "Hallowmere",
      "Inthyri",
      "Jalvarra",
      "Kirinyva",
      "Luthande",
      "Melvyra",
      "Naravess",
      "Olyrrith",
      "Phaerande",
      "Quillathis"
    ]
  },
  extends: "cosmic-core",
  lexicon: `
# settlements
city: vaneth 4, thyr 3, lith 3, sanctum 2
town: vara 4, lith 3, haven 2
village: denne 3, lith 2, rest 2
hamlet: rest 3, denne 2

# places
home: hearth 4, sanctum 3
farm: tilthe 3, grange 2
hall: hall 3, court 3
field: mead 3, field 2, tilthe 2
wood: glen 4, grove 3
hill: barrow 3, rise 2
fort: hold 4, bastion 3, keep 2
bridge: span 3, bridge 2
harbour: haven 4, quay 3
valley: vale 4, hollow 3
market: exchange 2, court 2
castle: keep 4, fastness 3
mount: crown 3, height 2
shore: strand 3, shore 2
island: isle 4, skerry 2
lake: mere 4, mirror 2
haven: haven 5, refuge 3
spring: well 4, fount 3
meadow: lea 3, mead 2
tower: spire 5, vane 3
ridge: crest 3, ridge 2
grove: grove 4, arbor 3
garden: garden 4, arbor 3
shrine: shrine 4, fane 3
temple: sanctum 4, fane 3
crossing: crossing 3, ford 2
gate: gate 3, threshold 3
landing: landing 3, stair 2
well: well 4, fount 2
pool: pool 3, mere 2
glade: glade 4
hollow: hollow 4, dell 2
fell: fell 3
cave: cavern 3, hollow 2
song: song 3, hymn 3
way: way 3, path 2
hope: hope 3
guard: ward 3, guard 2
beacon: lumen 3, beacon 3

# modifiers
new: nova 3, new 2
old: elder 4, ancient 3, prime 3
great: sovereign 3, great 2
little: lesser 3
long: enduring 3
broad: broad 2
deep: deep 3, fathom 2
high: high 3, exalt 2
north: boreal 3
south: austral 3
east: orient 3
west: occident 3
black: umbral 3
white: alabaster 3, white 2
red: crimson 3
green: verdant 3
golden: aurelian 3, golden 2
grey: argent 3
blue: cerulean 3
dark: umbral 3, vesperal 2
bright: radiant 4, lucent 3
cold: crystalline 3
storm: tempest 3
mist: gossamer 3, mist 2
night: nocturne 3
sun: helio 3, solar 2
moon: lunar 3, selene 2
star: astral 4, stellar 3
fire: empyrean 2
dawn: aurora 4, matins 2
dusk: vespers 4
silver: argent 3
gold: auric 3
crystal: crystalline 3
quiet: serene 4, tranquil 3
holy: consecrated 3
fair: fair 3
free: unbound 3
true: true 3
far: ulterior 2
hidden: veiled 4, unseen 3
last: final 2
peace: pacific 3
glory: glory 2

# lands
land: demesne 4, land 3
realm: realm 3, fastness 2
march: pale 3, march 2
domain: domain 3, demesne 3
reach: reach 4, expanse 3
country: land 2
crown: crown 2
folk: kin 3, people 2
coast: littoral 3, coast 2
isles: isles 3, skerries 2
`,
  rules: [{ match: "([^lnsr])\\1+", replace: "$1" }],
  joining: ["of"],
  people: {
    male: {
      names: [
        "Aeloran",
        "Cirvandel",
        "Eluthar",
        "Fenvaris",
        "Ithuriel",
        "Lysandros",
        "Meridion",
        "Nolanthe",
        "Olyrrin",
        "Perathiel",
        "Quorvan",
        "Solvath",
        "Tirvande",
        "Ulanthir",
        "Valorith",
        "Ylovarr"
      ]
    },
    female: {
      names: [
        "Aelwynne",
        "Bellyra",
        "Caelmire",
        "Dorathia",
        "Enthyra",
        "Fayolith",
        "Gwythira",
        "Hallowmere",
        "Ilumaya",
        "Jalvarra",
        "Kirinyva",
        "Luthande",
        "Melvyra",
        "Nymvara",
        "Onduvess",
        "Phaerande"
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
      "Primevane Enclaves",
      "The Silent Choir",
      "Enclaves of the First Seed",
      "Concord of Ilumaya",
      "Veiled Kin",
      "Order of the Quiet Star",
      "The Watchers Apart",
      "Aeloryn Sanctums",
      "Kindred of the Deep Reach",
      "The Unseen Assembly",
      "Serethis Enclaves",
      "Vanathyra Kin",
      "The Patient Order",
      "Choir of Distant Lights",
      "Nymvara Enclaves",
      "The Long Quiet",
      "Thessaly Kin",
      "Elovarr Assembly",
      "The Seeded Realm",
      "Guardians of the Pale",
      "Myriande Enclaves",
      "The Remote Kin",
      "Ulanthir Order",
      "The Still Deep"
    ]
  }
};
