import type { WrittenNameBase } from "@/types/names";

export const imperiumMarches: WrittenNameBase = {
  description: "Classic Imperium Marches base imported from the pre-1.160 fork data",
  length: [4, 14],
  places: {
    names: [
      "Ashfall",
      "Blacklock",
      "Border",
      "Breaker",
      "Brink",
      "Cairn",
      "Caldera",
      "Camp",
      "Cinder",
      "Claim",
      "Colony",
      "Concordat",
      "Crossing",
      "Crucible",
      "Cutter",
      "Deep",
      "Depot",
      "Desolate",
      "Dust",
      "Edge",
      "Fathom",
      "Frontier",
      "Gap",
      "Grit",
      "Hardpan",
      "Hedge",
      "Hollow",
      "Homestead",
      "Horizon",
      "Hostel",
      "Inkwell",
      "Keel",
      "Lattice",
      "Levy",
      "Longshot",
      "March",
      "Marcher",
      "Margin",
      "Mesa",
      "Militia",
      "Morrow",
      "Outpost",
      "Overwatch",
      "Pallisade",
      "Pass",
      "Patrol",
      "Pioneer",
      "Post",
      "Prospect",
      "Rally",
      "Range",
      "Reach",
      "Redoubt",
      "Relief",
      "Remnant",
      "Ridge",
      "Rift",
      "Rim",
      "Roost",
      "Rope",
      "Rust",
      "Saddle",
      "Salient",
      "Scout",
      "Shale",
      "Shelf",
      "Shield",
      "Siding",
      "Spur",
      "Stake",
      "Station",
      "Steppe",
      "Strand",
      "Survey",
      "Threshold",
      "Trench",
      "Venture",
      "Verge",
      "Vigil",
      "Watch",
      "Waystation",
      "Wilds"
    ]
  },
  extends: "imperium-core",
  lexicon: `
# settlements
city: castrum 4, castellum 4, arx 3, statio 2
town: castrum 3, vicus 2, statio 2, praesidium 2
village: vicus 3, pagus 2, castra 2
hamlet: statio 2, casa 2

# places
fort: castrum 5, castellum 5, praesidium 4, arx 3
watch: specula 4, vigilia 2

# modifiers
black: nigra 3
grey: cana 3, argentea 2
iron: ferrum 3
stone: lapis 3, petra 2
cold: frigida 3, hiems 2
storm: tempestas 3
grim: atrox 3
hard: dura 3
sharp: acuta 3
strong: valida 3
last: ultima 2
far: longinqua 2
lost: perdita 2
lone: sola 2

# lands
land: marchia 5, limes 4, fines 3, regio 2
realm: imperium 2, regnum 2
march: marchia 5, limes 3
domain: fines 2, praesidium 2
reach: regio 2
crown: corona 3
folk: populus 2
coast: ora 2
isles: insulae 2
`,
  settled: 0.55,
  patterns: {
    "modifier-generic": { weight: 35, templates: "{modifier} {generic} 6, {modifier}{generic} 3" },
    compound: { weight: 18, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    "root-land": { weight: 18, templates: "{root} {generic} 6, {root}{generic} 3, {root}ia 2" },
    "generic-of": { weight: 10, templates: "{generic} {root} 6, {root} {generic} 4" },
    "owner-generic": { weight: 4, female: 0.4, templates: "{root} {generic} 7, {root}'s {generic} 3" }
  },
  rules: [{ match: "([^lnrst])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "March Assembly",
      "Border Wardens",
      "Frontier Compact",
      "Outland Levy",
      "Rim Protectorate",
      "Marcher Lords",
      "Pioneer Council",
      "Garrison Command",
      "Watch League",
      "Frontier Service",
      "Claimholders' Union",
      "Survey Directorate",
      "Pallisade Authority",
      "Redoubt Compact",
      "Settlers' Assembly",
      "Outreach Ministry",
      "Ranger Corps",
      "Depot Command",
      "Venture Charter",
      "Threshold Guard"
    ],
    provinces: [
      "Sector",
      "Subsector",
      "March",
      "Reach",
      "Frontier",
      "Prefecture",
      "Protectorate",
      "Colony",
      "Claim",
      "Outpost"
    ]
  }
};
