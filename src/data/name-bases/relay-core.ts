import type { WrittenNameBase } from "@/types/names";

export const relayCore: WrittenNameBase = {
  description: "Classic Relay Core base imported from the pre-1.160 fork data",
  length: [4, 14],
  places: {
    names: [
      "Anchor",
      "Apollo",
      "Arc",
      "Array",
      "Bastion",
      "Beacon",
      "Bridge",
      "Bulwark",
      "Citadel",
      "Concord",
      "Conduit",
      "Core",
      "Crossroads",
      "Crown",
      "Crucible",
      "Dais",
      "Dock",
      "Ember",
      "Enclave",
      "Exchange",
      "Forum",
      "Gateway",
      "Halo",
      "Harbor",
      "Haven",
      "Helix",
      "Hub",
      "Iris",
      "Junction",
      "Keep",
      "Lantern",
      "Link",
      "Lock",
      "Loom",
      "Meridian",
      "Nexus",
      "Obelisk",
      "Orbit",
      "Piazza",
      "Plaza",
      "Port",
      "Prism",
      "Quay",
      "Relay",
      "Ring",
      "Sanctum",
      "Spire",
      "Station",
      "Terrace",
      "Throne",
      "Tower",
      "Transit",
      "Vault",
      "Verge",
      "Vestibule",
      "Ward",
      "Watch",
      "Weave",
      "Well",
      "Zenith"
    ]
  },
  lexicon: `
# settlements
city: hub 4, nexus 4, anchor 3, array 3, bastion 2
town: relay 4, node 3, station 3, beacon 2, camp 2
village: outpost 3, camp 3, station 2, post 2
hamlet: post 3, beacon 2, relay 2

# places
home: habitat 4, node 3, station 2
farm: farm 4, garden 2, dome 2
hall: hub 4, council 3, array 2
field: field 3, array 3, grid 2
wood: garden 3, grove 2, biodome 2
hill: rise 2, ridge 2
ford: crossing 3, transit 2
fort: bastion 4, redoubt 3, station 2, anchor 2
bridge: arc 4, span 3, link 2
harbour: port 4, dock 3, anchor 2
valley: basin 3, trench 2
market: exchange 3, market 2, hub 2
castle: bastion 3, citadel 2
mouth: mouth 2, delta 2
mount: peak 3, spire 2
shore: shore 2, coast 2
island: isle 3, world 2
lake: basin 2, pool 2
haven: haven 4, anchor 3, refuge 2
marsh: marsh 2, bog 2
spring: spring 3, well 2
meadow: meadow 2, plain 2
grove: grove 3, garden 2
bank: bank 2
mill: mill 2, plant 2
bay: bay 2, harbor 2
cape: cape 2, point 2
cliff: cliff 2, crag 2
tower: array 4, beacon 4, spire 3, tower 2
ridge: ridge 3, range 2
pass: pass 3, corridor 2, gate 2
heath: heath 2, plain 2
pool: pool 2, basin 2
well: well 2, spring 2
camp: camp 4, outpost 2
mine: mine 3, quarry 2
quarry: quarry 3, pit 2
temple: shrine 3, sanctum 2, temple 2
abbey: abbey 2, retreat 2
river: current 4, flow 3
brook: brook 2, rill 2
water: water 2, sea 2
keep: keep 3, hold 2
hold: hold 3, bastion 2
watch: watch 3, beacon 3
rest: rest 3, refuge 2
end: end 2, terminus 2
landing: landing 4, pad 3, port 2
gate: gate 4, portal 3, arc 2
wall: wall 3, shield 2
rock: rock 2, stone 2
crag: crag 2, outcrop 2
fell: fell 2, moor 2
run: run 2, current 2
falls: falls 2, cascade 2
garden: garden 3, biodome 3
hedge: hedge 2, boundary 2
den: den 2, burrow 2
nest: nest 2, habitat 2
roost: roost 2, perch 2
hearth: hearth 3, commons 2
court: court 3, council 2
seat: seat 2, capital 2
tooth: tooth 2, peak 2
horn: horn 2, peak 2
spear: spear 2, spire 2
shield: shield 3, aegis 2
heart: heart 2, core 3
eye: eye 2, observatory 3
hand: hand 2, reach 2
finger: finger 2, spur 2
claw: claw 2, spur 2
head: head 2, cape 2
point: point 3, cape 2
reef: reef 2, shoal 2
sands: sands 2, dunes 2
dune: dune 2, sand 2
waste: waste 2, desert 2
fen: fen 2, marsh 2
glade: glade 2, clearing 2
glen: glen 2, valley 2
hollow: hollow 2, basin 2
gorge: gorge 2, canyon 2
peak: peak 3, summit 2
spire: spire 3, tower 2
cave: cave 2, cavern 2
forge: forge 3, foundry 2
barrow: barrow 2, mound 2
grave: grave 2, memorial 2
shrine: shrine 2, chapel 2
hermitage: hermitage 2, retreat 2
crossing: crossing 4, junction 3
ferry: ferry 2, shuttle 2
fork: fork 2, junction 2
bend: bend 2, curve 2
beacon: beacon 5, lighthouse 2
square: square 2, plaza 2, hub 2
inn: inn 2, hostel 2
barn: barn 2, storehouse 2
vineyard: vineyard 2, orchard 2
pasture: pasture 2, range 2
lodge: lodge 2, outpost 2
table: table 2, plateau 2
tarn: tarn 2, lake 2
tree: tree 2, grove 2
way: way 3, route 3, road 2
dike: dike 2, levee 2
song: song 2, signal 2
hope: hope 3, prospect 2
guard: guard 3, sentinel 2
stair: stair 2, ascent 2

# modifiers
new: new 4, nova 3, neo 2
old: old 3, elder 2, first 2
great: grand 2, prime 2, high 2
little: minor 2
long: long 2
broad: wide 2
deep: deep 2
high: high 2
low: low 2
upper: upper 2
lower: lower 2
middle: middle 2
north: north 3
south: south 3
east: east 3
west: west 3
black: black 2, dark 2
white: white 2, silver 2
red: red 2, crimson 2
green: green 2, verdant 2
golden: gold 2, amber 2
grey: grey 2, silver 2
blue: blue 2, azure 2
bright: bright 2, clear 2
star: star 4, astra 3, stellar 2
sun: sol 2
moon: luna 2
iron: iron 3, steel 2
crystal: crystal 2
glass: glass 2
cold: cryo 3, frost 2
storm: storm 2
night: night 2
fire: ember 2, plasma 2
oak: oak 2
pine: pine 2
birch: birch 2
ash: ash 2
willow: willow 2
thorn: thorn 2
wolf: wolf 2
bear: bear 2
eagle: eagle 2
raven: raven 2
stone: stone 2
salt: salt 2
dawn: dawn 2
dusk: dusk 2
silver: silver 2
gold: gold 2
quiet: quiet 2
holy: sacred 2
fair: fair 2
free: free 3
true: true 2
last: last 2
far: far 2
lost: lost 2
lone: lone 2
hidden: hidden 2
clear: clear 3
swift: swift 2
sharp: sharp 2
hard: hard 2
strong: strong 2
peace: peace 2
glory: glory 2
hope: hope 2
wonder: wonder 2

# lands
land: network 4, relay 3, reach 3, sector 2
realm: union 3, compact 2, concord 2
march: frontier 3, march 2
domain: territory 3, reach 2
reach: reach 4, expanse 2
country: world 2, land 2
crown: crown 2
folk: folk 2
coast: coast 2
isles: isles 3
`,
  joining: ["of"],
  people: {
    male: {
      names: [
        "Anchor",
        "Apollo",
        "Arc",
        "Array",
        "Bastion",
        "Beacon",
        "Cipher",
        "Delta",
        "Echo",
        "Kestrel",
        "Relay",
        "Vector"
      ]
    },
    female: {
      names: ["Aurora", "Beacon", "Ceres", "Halo", "Iris", "Lyra", "Nova", "Selene", "Signal", "Vega", "Vesper", "Wren"]
    }
  },
  settled: 0.45,
  patterns: {
    "modifier-generic": { weight: 34, templates: "{modifier} {generic} 5, {modifier}{generic} 4" },
    compound: { weight: 24, templates: "{modifier}{generic} 5, {modifier} {generic} 4, {modifier}-{generic} 2" },
    "root-land": { weight: 14, templates: "{root} {generic} 6, {root}{generic} 3" },
    "generic-of": { weight: 9, templates: "{generic} of {root} 6, {root}'s {generic} 3" },
    "owner-generic": { weight: 5, female: 0.5, templates: "{root}'s {generic} 7, {root} {generic} 3" }
  },
  rules: [{ match: "([^lnrst])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Citadel Assembly",
      "Relay Authority",
      "Assembly of Species",
      "Wardens of the Relay",
      "Citadel Compact",
      "Concord of Worlds",
      "Station Assembly",
      "Traffic Directorate",
      "Conduit Authority",
      "Harbor League",
      "Council Guard",
      "Relay Service",
      "Compact of Stations",
      "Forum of Species",
      "Citadel Directorate",
      "Wardens' Council",
      "Transit Union",
      "Beacon Network",
      "Dockworkers' Compact",
      "Quay Authority"
    ],
    provinces: ["Relay", "Cluster", "Nexus", "Circuit", "Ward", "Conduit", "Station", "Sector", "Spur", "Link"]
  }
};
