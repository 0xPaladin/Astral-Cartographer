import type { WrittenNameBase } from "@/types/names";

export const trekTerran: WrittenNameBase = {
  description: "Classic Trek Terran base imported from the pre-1.160 fork data",
  length: [5, 12],
  places: {
    names: [
      "Ashford",
      "Bramwell",
      "Catterwick",
      "Dunsmore",
      "Eastvale",
      "Fennwick",
      "Garrick",
      "Hollowbrook",
      "Ilminster",
      "Jarrow",
      "Kestrel Bay",
      "Langmere",
      "Marlowe",
      "Netherby",
      "Oakhurst",
      "Pinehill",
      "Quarrow",
      "Redhaven",
      "Stonebridge",
      "Thistlewood",
      "Underhill",
      "Whitcombe",
      "Yarrowdale",
      "Aldermoor",
      "Birchhollow",
      "Coldstream",
      "Dunmore",
      "Elmsworth",
      "Foxhall",
      "Glenrow",
      "Harrowgate",
      "Inglewood",
      "Jessamine",
      "Kirkbride",
      "Longmoss",
      "Millbrook",
      "Norbury",
      "Overton",
      "Ravensworth",
      "Saltmarsh",
      "Tarnbrook",
      "Vinehall",
      "Weald",
      "Yewtree",
      "Amberwick",
      "Blackthorn",
      "Copperfield",
      "Draycott",
      "Eastwick",
      "Fernlea",
      "Greenhithe",
      "Hartsmere",
      "Ivybridge",
      "Kingsmead",
      "Larkhall",
      "Meadowcroft",
      "Nightingale",
      "Orchard End",
      "Pentland",
      "Quenby",
      "Rowan Hill",
      "Stowmarket",
      "Thurlby",
      "Upwell",
      "Viney Cross",
      "Wexford",
      "Yateley",
      "Marchmont",
      "Ashcombe",
      "Brindle",
      "Chalfont",
      "Denholme",
      "Elmscot",
      "Farleigh",
      "Gowerby",
      "Hawkridge",
      "Ilkeston",
      "Jesmonde",
      "Kirtling",
      "Loxley",
      "Mereworth",
      "Nunburnholme",
      "Oswaldkirk",
      "Padstow",
      "Quorndon",
      "Riddington",
      "Somerby",
      "Tillingham",
      "Upleatham",
      "Warkworth",
      "Yaxley"
    ]
  },
  extends: "trek-core",
  lexicon: `
# settlements
city: port 4, colony 4, settlement 3, station 2
town: settlement 4, colony 3, town 2, port 2
village: village 3, settlement 3, homestead 2, farm 2
hamlet: hamlet 3, stead 2, farm 2

# places
home: homestead 3, farm 2
farm: farm 4, ranch 2, orchard 2
wood: wood 3, grove 2, forest 2
hill: hill 3, rise 2
ford: ford 3, crossing 2
harbour: port 4, harbor 3, dock 2
valley: valley 4, vale 2
market: market 3, town 2
shore: shore 3, coast 2
island: island 3, isle 2
lake: lake 3, pond 2
marsh: marsh 3, fen 2
meadow: meadow 3, field 2
grove: grove 3, wood 2
bay: bay 3, harbor 2
cape: cape 3, point 2
river: river 4, creek 2
brook: brook 3, creek 2

# modifiers
new: new 4, nova 2
old: old 3, elder 2, first 2
great: grand 3, high 2
little: little 2
north: north 4
south: south 4
east: east 4
west: west 4
black: black 2, dark 2
white: white 2, pale 2
red: red 2
green: green 2
golden: golden 2, amber 2
grey: grey 2
blue: blue 2
oak: oak 3
pine: pine 2
birch: birch 2
ash: ash 2
willow: willow 2
wolf: wolf 2
bear: bear 2
eagle: eagle 2
raven: raven 2
deer: deer 3
horse: horse 3
stone: stone 2
iron: iron 2

# lands
land: colony 4, territory 3, province 2, state 2
realm: state 2, republic 2, union 2
march: frontier 3, march 2
domain: province 2, territory 2
reach: reach 3
country: country 2
crown: crown 2
folk: folk 2
coast: coast 2
isles: isles 2
`,
  settled: 0.55,
  patterns: {
    "modifier-generic": { weight: 30, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 26, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 12, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 8, templates: "{generic} of {root} 6, {root}'s {generic} 4" },
    "owner-generic": { weight: 6, female: 0.5, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^lnrs])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Terran Union",
      "United Earth",
      "Earth Assembly",
      "Commonwealth of Earth",
      "Earth Directorate",
      "Solar Compact",
      "United Worlds",
      "Core Assembly",
      "Interstellar Union",
      "Earth League",
      "Coalition of Worlds",
      "Concord of Earth",
      "World Council",
      "Earth Federation",
      "Pact of Worlds",
      "Terran Concord",
      "Union of Mankind",
      "Mankind Compact",
      "Earth Protectorate",
      "Global Assembly",
      "Chamber of Worlds",
      "First Concord",
      "Assembly of Mankind",
      "Republic of Earth",
      "Earth Compact"
    ]
  }
};
