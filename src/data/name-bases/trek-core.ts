import type { WrittenNameBase } from "@/types/names";

export const trekCore: WrittenNameBase = {
  description: "Classic Trek Core base imported from the pre-1.160 fork data",
  length: [4, 12],
  places: {
    names: [
      "Vega",
      "Sirius",
      "Rigel",
      "Altair",
      "Deneb",
      "Aldebaran",
      "Antares",
      "Spica",
      "Capella",
      "Procyon",
      "Canopus",
      "Achernar",
      "Betelgeuse",
      "Bellatrix",
      "Pollux",
      "Castor",
      "Regulus",
      "Algol",
      "Mizar",
      "Alcor",
      "Dubhe",
      "Merak",
      "Phecda",
      "Megrez",
      "Alioth",
      "Schedar",
      "Mintaka",
      "Alnilam",
      "Alnitak",
      "Saiph",
      "Meissa",
      "Nunki",
      "Kaus",
      "Ascella",
      "Izar",
      "Muphrid",
      "Denebola",
      "Zosma",
      "Algieba",
      "Rasalgethi",
      "Almach",
      "Hamal",
      "Diphda",
      "Mirach",
      "Alpheratz",
      "Sadalsuud",
      "Sadalmelik",
      "Ankaa",
      "Acamar",
      "Rigil",
      "Hadar",
      "Menkalinan",
      "Atria",
      "Alsephina",
      "Suhail",
      "Regor",
      "Avior",
      "Arneb",
      "Peacock",
      "Alphard",
      "Zubenelgenubi",
      "Unukalhai",
      "Sheratan",
      "Markab",
      "Sadr",
      "Eltanin",
      "Albireo",
      "Rastaban",
      "Alcyone",
      "Maia",
      "Merope",
      "Taygeta",
      "Atlas",
      "Matar",
      "Acubens",
      "Shaula",
      "Sabik",
      "Cebalrai",
      "Cor Caroli",
      "Mebsuta",
      "Propus",
      "Wasat",
      "Nihal",
      "Gienah",
      "Kraz",
      "Alula",
      "Talitha",
      "Kochab",
      "Thuban",
      "Andromeda",
      "Cassiopeia",
      "Cepheus",
      "Perseus",
      "Pegasus",
      "Aquila",
      "Cygnus",
      "Lyra",
      "Draco",
      "Hercules",
      "Auriga",
      "Bootes",
      "Ophiuchus",
      "Centaurus",
      "Carina",
      "Vela",
      "Puppis",
      "Lupus",
      "Apus",
      "Pavo",
      "Phoenix",
      "Grus",
      "Indus",
      "Tucana",
      "Dorado",
      "Volans",
      "Pyxis",
      "Crater",
      "Fornax",
      "Lepus",
      "Corvus",
      "Monoceros",
      "Camelopardalis",
      "Hydrus",
      "Columba",
      "Circinus",
      "Mensa",
      "Norma",
      "Reticulum",
      "Horologium",
      "Pictor",
      "Sculptor",
      "Lynx",
      "Coma",
      "Antlia",
      "Caelum",
      "Octans",
      "Vulpecula",
      "Equuleus",
      "Lacerta",
      "Sagitta",
      "Delphinus",
      "Cetus",
      "Eridanus",
      "Serpens",
      "Corona",
      "Sagittarius",
      "Capricornus",
      "Aquarius",
      "Pisces",
      "Aries",
      "Taurus",
      "Gemini",
      "Cancer",
      "Leo",
      "Virgo",
      "Libra",
      "Proxima Centauri",
      "Barnard's Star",
      "Luyten's Star",
      "Tau Ceti",
      "Epsilon Eridani",
      "Eta Carinae",
      "Van Maanen",
      "Kapteyn's Star",
      "Pi Mensae",
      "Eta Cassiopeiae"
    ]
  },
  lexicon: `
# settlements
city: prime 4, central 3, hub 3, station 3, port 2
town: station 4, colony 4, outpost 3, settlement 2, port 2
village: settlement 3, outpost 3, homestead 2, colony 2
hamlet: outpost 3, station 2, post 2

# places
home: habitat 4, dome 3, station 2
farm: farm 4, agridome 3, colony 2
hall: administration 3, council 3, hall 2
field: field 3, belt 3, ring 2
wood: arboretum 4, biosphere 3, garden 2
hill: rise 2, ridge 2
ford: crossing 3, transit 2
fort: bastion 3, redoubt 3, station 2, outpost 2
bridge: span 3, link 2
harbour: port 4, dock 3, station 2, anchorage 2
valley: valley 3, basin 3, trench 2
market: exchange 3, market 3, bazaar 2
castle: citadel 3, bastion 2
mouth: mouth 2, delta 2
mount: peak 3, summit 3
shore: shore 3, coast 2
island: island 3, isle 2, world 2
lake: lake 3, basin 2
haven: haven 4, refuge 3, station 2
marsh: marsh 2, bog 2
spring: spring 3, well 2
meadow: meadow 3, plain 2
grove: grove 3, garden 2
bank: bank 2, shore 2
mill: mill 2, plant 2
bay: bay 3, harbor 2
cape: cape 2, point 2
cliff: cliff 2, crag 2
tower: tower 3, spire 3, array 3
ridge: ridge 3, range 2
pass: pass 3, corridor 2, gate 2
heath: heath 2, plain 2
pool: pool 2, basin 2
well: well 3, spring 2
camp: camp 3, outpost 2
mine: mine 4, quarry 3, extraction 2
quarry: quarry 3, pit 2
temple: temple 3, chapel 2, shrine 2
abbey: abbey 2, monastery 2
river: river 4, current 2
brook: brook 3, stream 2
water: water 3, sea 2
keep: keep 3, hold 2
hold: hold 3, station 2
watch: watch 3, lookout 2
rest: rest 3, refuge 2
end: end 2, terminus 2
landing: landing 4, pad 3, port 2
gate: gate 3, portal 2, airlock 2
wall: wall 3, bulwark 2
rock: rock 3, stone 2
crag: crag 2, outcrop 2
fell: fell 2, moor 2
run: run 2, current 2
falls: falls 2, cascade 2
garden: garden 3, arboretum 3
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
hollow: hollow 3, basin 2
gorge: gorge 2, canyon 2
peak: peak 3, summit 3
spire: spire 3, tower 2
cave: cave 3, cavern 2
forge: forge 3, foundry 2
barrow: barrow 2, mound 2
grave: grave 2, memorial 2
shrine: shrine 2, chapel 2
hermitage: hermitage 2, retreat 2
crossing: crossing 4, junction 3
ferry: ferry 2, shuttle 2
fork: fork 2, junction 2
bend: bend 2, curve 2
beacon: beacon 4, lighthouse 2
square: square 3, plaza 2
inn: inn 3, hostel 2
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
great: grand 3, prime 3, high 2
little: minor 3, little 2
long: long 2
broad: wide 2
deep: deep 2
high: high 3
low: low 2
upper: upper 2
lower: lower 2
middle: middle 2
north: north 4
south: south 4
east: east 4
west: west 4
black: black 2, dark 2
white: white 2, silver 2, pale 2
red: red 2, crimson 2
green: green 2, verdant 2
golden: gold 2, amber 2
grey: grey 2, silver 2
blue: blue 2, azure 2
bright: bright 2, clear 2
star: star 4, stellar 3, astra 3
sun: sol 3, sun 2
moon: luna 3, moon 2
iron: iron 3, steel 2
crystal: crystal 3
glass: glass 2
cold: cryo 4, frost 2
storm: storm 2, tempest 2
night: night 2, midnight 2
fire: ember 2, plasma 3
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
dawn: dawn 3
dusk: dusk 2
far: far 3
last: last 2
lost: lost 2
lone: lone 2
hidden: hidden 2
clear: clear 3
true: true 2
swift: swift 2
sharp: sharp 2
hard: hard 2
strong: strong 2
fair: fair 2
free: free 3
peace: peace 2
glory: glory 2
hope: hope 2
wonder: wonder 2

# lands
land: sector 4, reach 3, expanse 3, territory 2
realm: union 3, federation 2, compact 2
march: march 2, frontier 3
domain: domain 2, territory 3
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
        "James",
        "Pavel",
        "Spock",
        "Leonard",
        "Montgomery",
        "Hikaru",
        "Julian",
        "Benjamin",
        "William",
        "Data",
        "Geordi",
        "Worf"
      ]
    },
    female: {
      names: [
        "Nyota",
        "Christine",
        "Beverly",
        "Kathryn",
        "Jadzia",
        "Kira",
        "Deanna",
        "Tasha",
        "Guinan",
        "Seven",
        "Michael",
        "Una"
      ]
    }
  },
  settled: 0.4,
  patterns: {
    "modifier-generic": { weight: 32, templates: "{modifier} {generic} 6, {modifier}{generic} 3" },
    compound: { weight: 22, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    "root-land": { weight: 14, templates: "{root} {generic} 6, {root}{generic} 3, {root}-{generic} 2" },
    "generic-of": { weight: 10, templates: "{generic} of {root} 6, {root}'s {generic} 3" },
    "owner-generic": { weight: 5, female: 0.45, templates: "{root}'s {generic} 7, {root} {generic} 3" }
  },
  rules: [{ match: "([^lnrs])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "United Federation",
      "Galactic Union",
      "Core Worlds",
      "Rim Worlds",
      "Free Worlds",
      "Mining Combine",
      "Trade Federation",
      "Inner Reach",
      "Outer Reach",
      "Star League",
      "Border Worlds",
      "Explorer's Guild",
      "Merchant Compact",
      "Colonial Assembly",
      "Systems Directorate",
      "Neutral Zone Authority",
      "Galactic Directorate",
      "Concord of Systems",
      "Compact of Worlds",
      "Union of Worlds",
      "Assembly of Worlds",
      "Rim Confederacy",
      "Reach Protectorate",
      "Solar Assembly",
      "Research Concord",
      "Veteran Coalition",
      "Free Settlements",
      "Inner Systems",
      "Outer Systems",
      "Meridian League",
      "Dominion of the Reach",
      "Federation",
      "Compact",
      "Dominion",
      "Assembly",
      "Republic",
      "Union",
      "Confederacy",
      "Directorate",
      "Hegemony",
      "Combine",
      "Consortium",
      "Accord",
      "Covenant",
      "Commonwealth",
      "Mandate",
      "Alliance",
      "Coalition",
      "League",
      "Enclave"
    ]
  }
};
