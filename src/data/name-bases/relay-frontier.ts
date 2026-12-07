import type { WrittenNameBase } from "@/types/names";

export const relayFrontier: WrittenNameBase = {
  description: "Classic Relay Frontier base imported from the pre-1.160 fork data",
  length: [4, 14],
  places: {
    names: [
      "Approach",
      "Beachhead",
      "Camp",
      "Claim",
      "Colony",
      "Crossing",
      "Dawn",
      "Drift",
      "Edge",
      "Endeavour",
      "Fathom",
      "Frontier",
      "Gate",
      "Homestead",
      "Horizon",
      "Landing",
      "Outpost",
      "Pioneer",
      "Prospect",
      "Reach",
      "Redoubt",
      "Rim",
      "Roost",
      "Scout",
      "Settlement",
      "Shore",
      "Spur",
      "Strand",
      "Survey",
      "Threshold",
      "Venture",
      "Vigil",
      "Waypoint",
      "Wilds",
      "Anchorage",
      "Berth",
      "Boom",
      "Cairn",
      "Delta",
      "Estuary",
      "Expanse",
      "Foothold",
      "Founding",
      "Gulch",
      "Hinterland",
      "Hold",
      "Inlet",
      "March",
      "Mesa",
      "Mile",
      "Pass",
      "Post",
      "Range",
      "Ridge",
      "Rise",
      "Rope",
      "Shelf",
      "Siding",
      "Spring",
      "Stake",
      "Steppe",
      "Stone",
      "Trail",
      "Trench",
      "Watchpost",
      "Wellspring"
    ]
  },
  extends: "relay-core",
  lexicon: `
# settlements
city: colony 4, camp 4, claim 3, landing 3, outpost 2
town: camp 3, colony 3, claim 2, outpost 2, crossing 2
village: camp 3, outpost 2, claim 2
hamlet: camp 2, outpost 2, post 2

# places
farm: farm 4, ranch 2, claim 2

# modifiers
new: new 4
free: free 4
wild: wild 3
far: far 3
last: last 2
lost: lost 2
lone: lone 2
hidden: hidden 2
broken: broken 2
burnt: burnt 2
clear: clear 2
true: true 2
swift: swift 2
sharp: sharp 2
hard: hard 2
strong: strong 2
grey: dust 2, ash 2
white: salt 2

# lands
land: frontier 4, claim 4, colony 3, territory 3
realm: frontier 2, compact 2
march: frontier 4, march 2
domain: claim 3, territory 2
reach: frontier 3, reach 2
crown: crown 2
folk: folk 2
coast: coast 2
isles: isles 2
`,
  settled: 0.6,
  patterns: {
    "modifier-generic": { weight: 32, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 26, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 12, templates: "{root} {generic} 6, {root}{generic} 3" },
    "generic-of": { weight: 8, templates: "{generic} of {root} 7, {root}'s {generic} 3" },
    "owner-generic": { weight: 6, female: 0.5, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^lnrst])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Frontier Compact",
      "Colony Assembly",
      "Pioneer League",
      "Outreach Directorate",
      "Settlers' Council",
      "Relay Wardens",
      "Frontier Service",
      "Claimholders' Union",
      "Survey Corps",
      "Rim Patrol",
      "Haven Compact",
      "Threshold Authority",
      "Venture Charter",
      "Diaspora Council",
      "Warden Command",
      "Outland Assembly",
      "Pioneer Corps",
      "Settlement Union",
      "Beacon League",
      "Waypoint Authority"
    ],
    provinces: ["Colony", "Frontier", "Reach", "March", "Sector", "Outpost", "Settlement", "Claim", "Spur", "Expanse"]
  }
};
