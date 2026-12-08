import type { WrittenNameBase } from "@/types/names";

export const grimdarkIron: WrittenNameBase = {
  description: "Classic Grimdark Iron base imported from the pre-1.160 fork data",
  length: [4, 11],
  places: {
    names: [
      "Foundry",
      "Kilnworks",
      "Slagheap",
      "Bellows",
      "Anvilhold",
      "Steamworks",
      "Boltworks",
      "Ironworks",
      "Forgehall",
      "Smelter",
      "Rivet",
      "Girder Yard",
      "Pressworks",
      "Cogstack",
      "Turbine",
      "Ashfall Works",
      "Gasholder",
      "Cinderhall",
      "Clinkerfield",
      "Furnace",
      "Blast House",
      "Cupola",
      "Cupola Yard",
      "Rolling Mill",
      "Wireworks",
      "Cinderpath",
      "Crucible",
      "Drosspit",
      "Enginehouse",
      "Flue Tower",
      "Forgepit",
      "Gantry Row",
      "Ingot",
      "Ladle",
      "Moulding Floor",
      "Ore Hopper",
      "Piston Row",
      "Quench Pit",
      "Reduction",
      "Scrapheap",
      "Sinter",
      "Slagline",
      "Steamvent",
      "Tapping Floor",
      "Trundle",
      "Belt Drive",
      "Chimney Head",
      "Coke Works",
      "Conveyor",
      "Drossbin",
      "Emberbed",
      "Fluebank",
      "Gantry Head",
      "Hopper Row",
      "Ingot Hall",
      "Kiln Bank",
      "Ladle Pit",
      "Moulding Hall",
      "Ore Yard",
      "Pig Yard",
      "Rolling Row",
      "Slag Bank",
      "Tapping Hall",
      "Wharf",
      "Yard Head",
      "Zinc Works"
    ]
  },
  extends: "grimdark-core",
  lexicon: `
# settlements
city: foundry 4, works 4, forge 3, kiln 2, anvil 2
town: works 3, foundry 3, kiln 2, yard 2
village: works 2, yard 2, camp 2
hamlet: yard 2, works 2, camp 2

# places
mine: mine 4, pit 3, slag 2
forge: forge 4, foundry 4, kiln 3
tower: spire 2, stack 3

# modifiers
black: iron 5, slag 3
white: steel 4, smoke 3
red: rust 3, cinder 3, ember 2
grey: iron 4, steel 3, slag 3
golden: copper 3, bronze 3, brass 2
dark: smoke 3, cinder 2
bright: fire 2, ember 3
iron: iron 5, steel 4
stone: stone 3, coal 3, flint 2
fire: fire 3, ember 2
hammer: hammer 3
wheel: wheel 2, gear 2

# lands
land: works 3, foundry 3, dominion 2, march 2
realm: dominion 2, works 2
march: march 2, yard 2
domain: works 2, domain 2
reach: reach 2
crown: crown 2
folk: folk 2
coast: coast 2
isles: isles 2
`,
  settled: 0.65,
  patterns: {
    "modifier-generic": { weight: 35, templates: "{modifier} {generic} 5, {modifier}{generic} 5" },
    compound: { weight: 30, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 10, templates: "{root} {generic} 5, {root}{generic} 4" },
    "generic-of": { weight: 8, templates: "{generic} of {root} 8, {root}'s {generic} 2" },
    "owner-generic": { weight: 5, female: 0.4, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^rdkltn])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The Foundries",
      "The Great Works",
      "The Mill Combine",
      "The Industrial Combine",
      "The Foremanate",
      "The Charter of Works",
      "The Smelting League",
      "The Yard Companies",
      "The Workyard Combine",
      "The Steamsyndicate",
      "The Foundry Compact",
      "The Ore Combine",
      "The Chain of Works",
      "The Plant",
      "The Works",
      "The Company Towns",
      "The Smelter Compact",
      "The Yard Council",
      "The Bellows Compact"
    ]
  }
};
