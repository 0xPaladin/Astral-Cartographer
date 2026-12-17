import type { WrittenNameBase } from "@/types/names";

export const cosmicConcord: WrittenNameBase = {
  description: "Velor Concord administrators: treaty Latinate, clean and cold as a charter hall",
  length: [5, 14],
  places: {
    names: [
      "Concordia",
      "Aegis Prime",
      "Meridian Vigil",
      "Tribunal Reach",
      "Velora Station",
      "Custos Gate",
      "Sentinel Meridian",
      "Liminal Port",
      "Accord Spire",
      "Vigil Keep",
      "Pax Velora",
      "Treaty Anchor",
      "Quorum Hall",
      "Lattice of Peace",
      "Bastion Accord",
      "Harmony Docks",
      "Custos Array",
      "Justiciar Reach",
      "Aurelia Station",
      "Bearing Vigil",
      "Calmwater Reach",
      "Vela Concordia",
      "Arbiter's Rest",
      "Serene Bastion",
      "Order of Meridian",
      "Lantern of Accord",
      "True Bearing",
      "Peacekeeper Docks",
      "Tempered Spire",
      "Covenant Light",
      "Grand Tribunal",
      "Stillwater Concord",
      "Velor Cradle",
      "Bastion of Charters",
      "Liminal Vigil",
      "Custos Meridian",
      "The Open Charter",
      "Radiant Quorum",
      "Halcyon Anchorage",
      "Sovereign Peace",
      "Watchful Concord",
      "Lumen of Accord",
      "Quiet Tribunal",
      "Aegis of the Reach",
      "Concord Haven",
      "Steadfast Light",
      "Meridian of Laws",
      "Anchor of Velor",
      "Vigilant Dawn",
      "Chancery Spire",
      "Unbroken Accord",
      "Sea of Calm",
      "Beacon of Treaties",
      "Pillar of Balance",
      "Voice of Quorum",
      "White Mantle Station"
    ]
  },
  extends: "cosmic-core",
  lexicon: `
# settlements
city: citadel 3, concord 4, forum 3, spire 2
town: haven 4, station 3, enclave 3
village: stead 3, rest 3, fold 2
hamlet: rest 3, post 2

# places
home: hearth 4, residence 2
farm: grange 3, field 2
hall: hall 3, forum 3, court 2
field: meadow 3, field 2
fort: bastion 4, aegis 3, keep 2
bridge: span 3, bridge 2
harbour: haven 4, anchorage 3, quay 2
valley: vale 3, hollow 2
market: exchange 3, forum 2
castle: citadel 3, keep 2
mount: summit 3, crown 2
shore: shore 3, strand 2
island: isle 4, sanctuary 2
haven: haven 5, refuge 3
spring: well 3, spring 2
tower: spire 4, watchtower 3, beacon 2
gate: gate 4, threshold 3, portal 2
landing: landing 3, anchorage 2
wall: wall 3, bulwark 2
watch: vigil 4, watch 3
rest: rest 3
beacon: beacon 4, lumen 3
court: court 3
seat: seat 3
shield: shield 3, aegis 3
heart: heart 3
way: way 3, course 2
hope: hope 3
guard: guard 3, ward 2
song: song 2
stair: stair 2

# modifiers
new: nova 3, new 3
old: elder 3, ancient 2
great: grand 3, sovereign 2
little: minor 3
long: long 2
broad: broad 2
deep: deep 2
high: high 3, alti 2
low: low 2
north: boreal 3, north 2
south: austral 3, south 2
east: orient 3, east 2
west: occident 3, west 2
black: umbral 3, sable 2
white: alba 3, white 2
red: crimson 3
green: verdant 3, jade 2
golden: aurel 3, golden 2
grey: cinere 2, silver 2
blue: azure 3, caele 2
dark: umbral 2
bright: radiant 3, lucent 2
cold: frigid 3, cold 2
storm: tempest 3
mist: nebula 3, mist 2
night: nocturn 3, night 2
sun: sol 3, helio 2
moon: luna 3, selen 2
star: astra 4, polaris 3
fire: pyre 2
blood: sanguine 2
dawn: lumen 4, aurora 3
dusk: vesper 3
silver: argent 3
gold: aur 3
crystal: crystal 2
quiet: serene 3, placid 2
holy: consecrate 2
fair: fair 3
free: liberated 2, free 2
true: true 3
last: final 2
far: ultr 2
peace: pacific 3
glory: glory 2

# lands
land: protectorate 4, haven 3, land 2
realm: concord 4, dominion 2
march: frontier 3, march 2
domain: enclave 3, domain 2
reach: reach 4, expanse 3
country: protectorate 2
crown: crown 2
folk: citizenry 2
coast: littoral 3, coast 2
isles: isles 3
`,
  rules: [{ match: "([^lnrs])\\1+", replace: "$1" }],
  joining: ["of"],
  people: {
    male: {
      names: [
        "Aurelian",
        "Cassian",
        "Lucian",
        "Valerius",
        "Octavius",
        "Seraphel",
        "Corin",
        "Elian",
        "Marius",
        "Titus",
        "Varian",
        "Solarion",
        "Cyrus",
        "Lucan",
        "Veloran"
      ]
    },
    female: {
      names: [
        "Cassia",
        "Aurelia",
        "Livia",
        "Serapha",
        "Vela",
        "Lucienne",
        "Maris",
        "Valeria",
        "Cordelia",
        "Selen",
        "Ondine",
        "Aria",
        "Justina",
        "Miranda",
        "Novara"
      ]
    }
  },
  settled: 0.5,
  patterns: {
    "modifier-generic": { weight: 38, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 32, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 10, templates: "{root} {generic} 5, {root}{generic} 5" },
    "generic-of": { weight: 5, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 2, female: 0.4, templates: "{root} {generic} 8, {root}'s {generic} 2" }
  },
  groups: {
    polities: [
      "Velor Concord",
      "Peacekeeper Accord",
      "Concordat of Systems",
      "Grand Tribunal",
      "Charter Union",
      "Aegis Compact",
      "Meridian League",
      "Concord of Lights",
      "Treaty Assembly",
      "Justiciar Concord",
      "The Open Charter",
      "Vigil of Worlds",
      "Accord of Velor",
      "Pax Concordia",
      "Quorum of Stations",
      "Lantern Concord",
      "Sovereign Accord",
      "Custos Union",
      "Bearing League",
      "Chancery of Peace",
      "Lattice Union",
      "Steadfast Concord",
      "Harmony of Worlds",
      "White Mantle Accord"
    ]
  }
};
