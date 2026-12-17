import type { WrittenNameBase } from "@/types/names";

export const cosmicMorphic: WrittenNameBase = {
  description: "Morphics: a shapeshifter diaspora with liquid, mirror-silver names that never sit still",
  length: [5, 12],
  places: {
    names: [
      "Sylpha",
      "Miradel",
      "Velquor",
      "Amorphane",
      "Duskshape",
      "Flowspire",
      "Quessalin",
      "Ombriel",
      "Liquenne",
      "Vessathin",
      "Glimmerhold",
      "Naiyara",
      "Shiftdell",
      "Unduine",
      "Crysele",
      "Mirrormere",
      "Silquivel",
      "Thalassa Reach",
      "Eluvian",
      "Wavereach",
      "Zephyrine",
      "Aluvean",
      "Brochanne",
      "Callimere",
      "Dravessel",
      "Ephyra",
      "Fluidal",
      "Glasswing Bay",
      "Hydranne",
      "Illusory Vale",
      "Jadouille",
      "Kaleid Port",
      "Lumivelle",
      "Murethil",
      "Nimueve",
      "Ophaline",
      "Pluvienne",
      "Quilverra",
      "Rivulette",
      "Soluvane",
      "Tidebloom",
      "Umbriel Haven",
      "Vaporelle",
      "Wavestride",
      "Xantheine",
      "Ylvenne",
      "Zephilune",
      "Amphitrite Sker",
      "Beliquor",
      "Currach Reach",
      "Deluvian",
      "Evermelt",
      "Fathomless Well",
      "Glimmerveil",
      "Hyaline",
      "Innuvelle",
      "Jadeveil"
    ]
  },
  extends: "cosmic-core",
  lexicon: `
# settlements
city: miradel 4, haven 3, spire 3, domme 2
town: dale 3, haven 4, fold 3
village: dell 4, fold 3, rest 2
hamlet: rest 3, dell 2

# places
home: hearth 4, sanctum 3
farm: tilthe 3, field 2
hall: hall 3, court 3
field: mead 3, field 2
wood: glen 4, grove 3
hill: rise 3, barrow 2
fort: hold 4, bastion 3
bridge: span 3, bridge 2
harbour: haven 4, quay 3
valley: dell 4, hollow 3
market: exchange 2, court 2
castle: keep 4, fastness 3
mount: crown 3, height 2
shore: strand 3, shore 2
island: isle 4, skerry 3
lake: mere 4, mirror 3
haven: haven 5, refuge 3
spring: fount 4, well 3
meadow: lea 3, mead 2
bay: bight 3, bay 3
tower: spire 5, vane 3
ridge: crest 3, ridge 2
pool: mere 4, mirror 2
glade: glade 4
hollow: hollow 4, dell 2
glen: glen 4
crossing: ford 3, crossing 2
gate: gate 3, threshold 3
landing: landing 3, stair 2
shrine: shrine 4, fane 3
temple: sanctum 4, fane 3
song: song 3, hymn 2
way: way 3, path 2
hope: hope 3
guard: ward 3, guard 2
beacon: lumen 3, beacon 3

# modifiers
new: nova 3, new 2
old: elder 4, ancient 2
great: sovereign 3, great 2
little: lesser 3
long: long 2
broad: broad 2
deep: fathom 4, deep 3
high: high 3
north: boreal 3
south: austral 3
east: orient 3
west: occident 3
black: umbral 3
white: mirror 4, silver 2
red: crimson 3
green: verdant 3
golden: aurel 3, golden 2
grey: argent 3
blue: cerulean 3
dark: umbral 3
bright: lucent 4, radiant 3
cold: crystalline 3
storm: tempest 3
mist: gossamer 4, mist 3
night: nocturne 3
sun: helio 3
moon: lunar 3, tide 2
star: astral 4, stellar 2
fire: empyrean 2
dawn: aurora 4
dusk: vesper 3
silver: argent 4, mirror 3
gold: auric 3
crystal: crystal 3
quiet: serene 4, placid 3
holy: consecrated 2
fair: fair 3
free: unbound 3
true: true 2
far: ulterior 2
hidden: veiled 4, unseen 3
lost: lost 3
lone: lone 3
pale: pale 3
wild: wild 3
last: final 2
peace: pacific 3

# lands
land: demesne 3, land 2
realm: realm 3
march: pale 3, march 2
domain: domain 3, demesne 2
reach: reach 4, expanse 3
country: land 2
crown: crown 2
folk: kin 3, manyfold 2
coast: littoral 3, coast 2
isles: isles 3, skerries 2
`,
  rules: [{ match: "([^lnrs])\\1+", replace: "$1" }],
  joining: ["of"],
  people: {
    male: {
      names: [
        "Velquor",
        "Mirandor",
        "Sylvein",
        "Ombriel",
        "Quessar",
        "Luvian",
        "Thalasse",
        "Ephyros",
        "Nimuel",
        "Solvan",
        "Dravess",
        "Illuvio",
        "Kaleid",
        "Muren",
        "Zephyros",
        "Beluve"
      ]
    },
    female: {
      names: [
        "Sylpha",
        "Miradel",
        "Naiyara",
        "Liquenne",
        "Vessathine",
        "Crysele",
        "Eluvian",
        "Ephyra",
        "Lumivelle",
        "Murethil",
        "Nimueve",
        "Ophaline",
        "Pluvienne",
        "Quilverra",
        "Rivulette",
        "Ylvenne"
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
      "Morphic Union",
      "The Manyfold",
      "Diaspora of Shapes",
      "Mirror Court",
      "Veiled Kinship",
      "Union of Faces",
      "Sylpha Communes",
      "The Fluid Compact",
      "Amorphane Union",
      "Kindred of the Still Water",
      "The Shifting Assembly",
      "Velquor Union",
      "Court of Silver Faces",
      "The Undying Shapes",
      "Miradel Union",
      "Compact of Veils",
      "Ombriel Communes",
      "The Tideward Kin",
      "Quessalin Union",
      "Assembly of Whispers",
      "The Liquid Realm",
      "Eluvian Kinship",
      "The Nameless Assembly",
      "Ephyra Communes"
    ]
  }
};
