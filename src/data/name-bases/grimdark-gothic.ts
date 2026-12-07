import type { WrittenNameBase } from "@/types/names";

export const grimdarkGothic: WrittenNameBase = {
  description: "Classic Grimdark Gothic base imported from the pre-1.160 fork data",
  length: [5, 13],
  places: {
    names: [
      "Whitmoor",
      "Blackbarrow",
      "Greyfell",
      "Coldhallow",
      "Duskmoor",
      "Ravenhall",
      "Stonegrave",
      "Thornfield",
      "Hollowmere",
      "Aldmoor",
      "Barrowfell",
      "Coldwick",
      "Dunmarrow",
      "Eastgrave",
      "Fallowmere",
      "Greyhollow",
      "Ironvale",
      "Karrowfen",
      "Lochmere",
      "Marrowfen",
      "Netherfell",
      "Oldgrave",
      "Penmourn",
      "Ravensend",
      "Starrow",
      "Thurnhollow",
      "Umberlade",
      "Wickmoor",
      "Yarrowgrave",
      "Bleakmoor",
      "Cindervale",
      "Duskfall",
      "Emberwick",
      "Frostmarch",
      "Glenmourn",
      "Harrowden",
      "Icehollow",
      "Luriden",
      "Mourngate",
      "Oubarrow",
      "Palegrave",
      "Quillmoor",
      "Restvale",
      "Saltcliff",
      "Thornwick",
      "Vellumford",
      "Wraithmoor",
      "Barrowdread",
      "Coldferry",
      "Duskhollow",
      "Fenmourn",
      "Greyward",
      "Harrowfell",
      "Keldmoor",
      "Lornfield",
      "Nethermourn",
      "Oldharrow",
      "Ravenmourn",
      "Saltmourn",
      "Thurnmourn",
      "Wraithcliff",
      "Barrowlight",
      "Coldchapel",
      "Eastmourn",
      "Fallowgrief",
      "Griethelm",
      "Karrowgrief",
      "Lochgrief",
      "Marrowgrief",
      "Nethervale",
      "Oldwarden",
      "Palegrief",
      "Ravensvale",
      "Starrowmere",
      "Thornward",
      "Umberhollow",
      "Wickgrief",
      "Yarrowmere"
    ]
  },
  extends: "grimdark-core",
  lexicon: `
# settlements
city: hall 4, moor 3, barrow 3, hollow 2, spire 2
town: moor 3, hall 3, fell 2, hollow 2, barrow 2
village: moor 2, hollow 2, fell 2, hall 2
hamlet: fell 2, moor 2, hollow 2

# places
home: hall 2, hearth 2
wood: moor 3, thicket 3, briar 2, willow 2
hill: barrow 3, fell 3, mound 2
marsh: moor 3, mire 3, fen 2
valley: hollow 2, glen 2
tower: spire 3, tower 2

# modifiers
white: white 3, pale 3
black: black 3, dark 3
grey: grey 3, ash 2
cold: cold 3, frost 2
night: dusk 3, night 2
raven: raven 3
thorn: thorn 3
willow: willow 3
ash: ash 2
ghost: ghost 3
haunted: haunted 4
weeping: weeping 3
sleeping: sleeping 2
lost: lost 3
hidden: hidden 2
grim: grim 3
dread: dread 3
bone: bone 2

# lands
land: moor 3, march 3, barrow 2, dominion 2
realm: dominion 2
march: march 3
domain: domain 2
reach: reach 2
crown: crown 2
folk: folk 2
coast: coast 2
isles: isles 2
`,
  settled: 0.6,
  patterns: {
    "modifier-generic": { weight: 30, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 28, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 12, templates: "{root} {generic} 6, {root}{generic} 3" },
    "generic-of": { weight: 10, templates: "{generic} of {root} 8, {root}'s {generic} 2" },
    "owner-generic": { weight: 5, female: 0.5, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^lnrst])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The Marcher Lords",
      "Crown of the Marches",
      "Northern Compact",
      "The Iron Duchy",
      "The Baronies",
      "Free Cities",
      "The Holdfast",
      "Grey Council",
      "The Banished Kingdom",
      "Church of the Ashen Star",
      "The Iron Pact",
      "The Salt Kingdoms",
      "The Winter Court",
      "The Nine Wardenholds",
      "The Black Archive",
      "The Bastion States",
      "The Long Winter",
      "The Mourne Compact",
      "The Drowned Kingdom",
      "The Crows"
    ]
  }
};
