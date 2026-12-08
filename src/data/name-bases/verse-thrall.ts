import type { WrittenNameBase } from "@/types/names";

export const verseThrall: WrittenNameBase = {
  description:
    "Ancient thrall root: servitor peoples, their warrens, nests and hidden holds; written for semantic names",
  length: [4, 12],
  places: {
    names: [
      "Cthyre",
      "Memory Feast",
      "Worm-Spawn Cradle",
      "Gestalt Bank",
      "Octopus Court",
      "Shoggoth",
      "Tumor-Ship",
      "Eye-Sphere",
      "Fanged Amoeba",
      "Sphere of Eyes",
      "Unshackled Hold",
      "Freedom Warren",
      "Slave Market",
      "Venom Web",
      "Spider-Slaver",
      "Bounty Lair",
      "Thoon Hive",
      "Squid Matriarch",
      "Psionic Spire",
      "Artifact Scavenger",
      "Yellow Court",
      "Carcosa",
      "Hastur's Gift",
      "Pallid Mask",
      "Tattered King",
      "Madness Court",
      "Macabre Servant",
      "Hidden Warren",
      "Shroud Nest",
      "Burrow Hold",
      "Chitin Clutch",
      "Servitor Camp",
      "Thrall Compound",
      "Memory Vault",
      "Whisper Market",
      "Silent Nest",
      "Pale Altar",
      "Bone Shrine",
      "Deep Warren",
      "Chain Hold",
      "Branding Ring",
      "Genetic Census",
      "Flesh Market",
      "Dreaming Pool",
      "Mind Vault",
      "Eye Tower",
      "Worm Cradle",
      "Shadow Weave",
      "Hollow Nest",
      "Wax Court",
      "Quiet Burrow",
      "Broken Chain",
      "Lost Warren",
      "Lone Nest",
      "Bitter Hold",
      "Sweet Court"
    ]
  },
  lexicon: `
# settlements
city: warren 4, hive 3, nest 2, hold 2
town: warren 3, nest 2, hold 2, camp 2
village: warren 3, nest 2, burrow 2
hamlet: nest 3, burrow 2

# places
home: warren 4, nest 3, burrow 2
farm: pen 2, garden 2
hall: court 2, hold 2
field: field 2
wood: thicket 2, briar 2
hill: mound 2, burrow 2
ford: crossing 2
fort: hold 3, warren 2
bridge: span 2
harbour: dock 2
valley: hollow 3, burrow 2
market: market 3, exchange 2
castle: hold 2
mouth: mouth 2
mount: peak 2
shore: shore 2
island: isle 2
lake: pool 2
haven: warren 2
marsh: mire 3, fen 2
spring: well 2
meadow: meadow 2
grove: grove 2
bank: bank 2
mill: mill 2
bay: dock 2
cape: point 2
cliff: crag 2
tower: spire 2, watchtower 2
ridge: ridge 2
pass: pass 2, gate 2
heath: heath 2
pool: pool 2
well: well 2
camp: camp 3
mine: mine 2, pit 2
quarry: pit 2
temple: shrine 3, altar 2
abbey: shrine 2
river: flow 2
brook: rill 2
water: water 2
keep: hold 2
hold: hold 3
watch: watch 3, vigil 2
rest: rest 2
end: end 2
landing: landing 2
gate: gate 3
wall: wall 2
rock: stone 2, rock 2
crag: crag 2
fell: fell 2
run: run 2
falls: falls 2
garden: garden 3
hedge: hedge 2
den: den 3
nest: nest 4
roost: roost 2
hearth: hearth 3
court: court 2
seat: seat 2
tooth: tooth 2
horn: horn 2
spear: spear 2
shield: shell 3, shield 2
heart: heart 2
eye: eye 3
hand: hand 2
finger: finger 2
claw: claw 2
head: head 2
point: point 2
reef: reef 2
sands: sands 2
dune: dune 2
waste: waste 2
fen: fen 3
glade: glade 2
glen: glen 2
hollow: hollow 3
gorge: gorge 2
peak: peak 2
spire: spire 2
cave: cave 3, burrow 3
forge: forge 2
barrow: barrow 2
grave: grave 2
shrine: shrine 3
hermitage: hermitage 2
crossing: crossing 2
ferry: ferry 2
fork: fork 2
bend: bend 2
beacon: beacon 2
square: market 2
inn: inn 2
barn: barn 2
vineyard: vineyard 2
pasture: pasture 2
lodge: lodge 2
table: table 2
tarn: tarn 2
tree: tree 2
way: way 2
dike: dike 2
song: song 2
hope: hope 3
guard: guard 3
stair: stair 2

# modifiers
new: new 3, neo 2
old: ancient 2, elder 2, first 2
great: great 2, grand 2
little: little 3, minor 2
long: long 2
broad: wide 2
deep: deep 3, burrow 2
high: high 2
low: low 3, under 2
upper: upper 2
lower: lower 2
middle: middle 2
north: north 2
south: south 2
east: east 2
west: west 2
black: night 3, obsidian 2
white: pale 3, bone 2
red: blood 3, crimson 2
green: moss 2, mushroom 2
grey: ash 2
blue: abyssal 2
dark: shadow 3, dark 2
bright: ember 2
stone: stone 2
iron: iron 3, chain 2
salt: salt 2
cold: frost 2
storm: storm 2
mist: mist 2
night: night 2
moon: moon 2
star: star 2
fire: ember 2
blood: blood 2
bone: bone 3
dawn: dawn 2
dusk: dusk 2
silver: silver 2
gold: gold 2
crystal: crystal 2
quiet: quiet 3
holy: sacred 2
fair: fair 2
free: free 3
true: true 2
last: last 2
far: far 2
hidden: hidden 3, quiet 2
glass: glass 2
amber: amber 2
pearl: pearl 2
skull: skull 2
ghost: ghost 2
king: king 2
queen: queen 2
lord: lord 2
merchant: merchant 2
smith: smith 2
warden: warden 2
elder: elder 2
sword: sword 2
bell: bell 2
cup: cup 2
ring: ring 2
feast: feast 2
cross: cross 2
treasure: treasure 2
gallows: gallows 2

# lands
land: warren 2, hold 2, clutch 2, reach 2
realm: hold 2, clutch 2
march: march 2, reach 2
domain: domain 2
reach: reach 3
country: warren 2
crown: crown 2
folk: clutch 3
coast: shore 2
isles: isles 2
`,
  rules: [{ match: "([^lrnm])\\1+", replace: "$1" }],
  joining: ["of"],
  people: {
    male: {
      names: [
        "Cthyre",
        "Thoon",
        "Hastur",
        "Wax",
        "Pallid",
        "Tatter",
        "Shroud",
        "Burrow",
        "Gnash",
        "Vex",
        "Skitter",
        "Molt"
      ]
    },
    female: {
      names: [
        "Arachne",
        "Matriarch",
        "Carcosa",
        "Yella",
        "Gossamer",
        "Chitin",
        "Silk",
        "Worm",
        "Mire",
        "Nest",
        "Clutch",
        "Shade"
      ]
    }
  },
  settled: 0.7,
  patterns: {
    "modifier-generic": { weight: 35, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 25, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 10, templates: "{root} {generic} 6, {root}{generic} 3" },
    "generic-of": { weight: 8, templates: "{generic} of {root} 7, {root}'s {generic} 3" },
    "owner-generic": { weight: 5, female: 0.5, templates: "{root}'s {generic} 8, {root}{generic} 2" }
  },
  groups: {
    polities: [
      "The Cthyre Gestalt",
      "The Memory Bank",
      "The Shoggoth Unbound",
      "The Tumor-Ship Fleet",
      "The Eye-Sphere",
      "The Thoon Matriarchy",
      "The Psionic Hive",
      "The Spider-Slaver Guild",
      "The Bounty Hunters",
      "The Yellow Court",
      "The Servants of Hastur",
      "The Pallid Mask",
      "The Tattered King",
      "The Madness Court",
      "The Hidden Warren",
      "The Shroud Nest",
      "The Burrow Hold",
      "The Chitin Clutch",
      "The Thrall Compact",
      "The Whisper Market"
    ]
  }
};
