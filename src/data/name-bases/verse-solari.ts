import type { WrittenNameBase } from "@/types/names";

export const verseSolari: WrittenNameBase = {
  description: "Classic Verse Solari base imported from the pre-1.160 fork data",
  length: [5, 15],
  places: {
    names: [
      "Aeon Spire",
      "Watchtower of Midnight Suns",
      "Cradle of Dawning Light",
      "Observatorium",
      "Forge of Flickering Hope",
      "Sanctum Enclave",
      "Nexus Operations",
      "Silver Dawn",
      "Blazing Zenith",
      "Setting Sun",
      "Starry Host",
      "First Dawn",
      "Opal Eye",
      "Pearl Gaze",
      "Luminous Path",
      "Quiet Aphorism",
      "Gentle Beacon",
      "Radiant Haven",
      "Scribe Haven",
      "Guardian Haven",
      "Frontier Haven",
      "Morning Star",
      "Evening Ember",
      "Twilight Vigil",
      "Noon Zenith",
      "Solaris Reach",
      "Corona Sanctum",
      "Photosphere",
      "Helios Watch",
      "Lumen Cradle",
      "Aureole",
      "Halcyon Spire",
      "Serene Orbit",
      "Wisdom's Well",
      "Oracle's Perch",
      "Unseen Path",
      "Flickering Hope",
      "Dawning Light",
      "Midnight Sun",
      "Starlight Sanctuary",
      "Peaceful Harbor",
      "Shepherd's Watch",
      "Free Will",
      "Merciful Ray",
      "Prismatic Dawn",
      "Celestial Accord",
      "Golden Horizon",
      "Pale Lantern",
      "Distant Gleam",
      "Clear Vision",
      "Silent Guardian",
      "Waking Star",
      "Astral Refuge",
      "Bright Parable",
      "Kindred Light",
      "Soft Glow",
      "Humble Sun",
      "Patient Dawn",
      "Watchful Eye",
      "Benevolent Sky",
      "Sanctuary Ring",
      "Guiding Beam",
      "Solstice Beacon",
      "Horizon's Promise",
      "Daybreak Hold",
      "Lustrous Dome",
      "Ethereal Watch",
      "Sovereign Light",
      "Tranquil Star",
      "Aegis of Dawn"
    ]
  },
  extends: "verse-accord",
  lexicon: `
# settlements
city: observatory 4, sanctum 3, spire 3, enclave 2, haven 2
town: enclave 3, nexus 2, rest 2, haven 2
village: enclave 2, stead 2, haven 2
hamlet: rest 2, watch 2

# places
home: hearth 3, rest 2
hall: hall 2, observatory 2
field: meadow 3, field 2
wood: grove 3, wood 2
hill: rise 2, height 2
fort: bastion 2, aegis 2
harbour: haven 2, anchorage 2
valley: vale 3, hollow 2
market: concord 2, market 2
mount: summit 3, height 2
island: isle 3
lake: mere 2, pool 2
haven: haven 4, sanctum 2
meadow: meadow 3, lea 2
grove: grove 3
tower: watchtower 4, beacon 4, spire 3
temple: observatory 4, sanctum 4, chapel 2
gate: gate 3, threshold 2
garden: garden 3
glade: glade 2

# modifiers
new: dawn 4, aeon 3, nova 2
old: elder 2, ancient 2
great: grand 2, sovereign 2
little: minor 2
white: opal 3, pearl 3, alba 2
golden: aurel 3, gold 2
grey: silver 2
blue: azure 2
bright: radiant 4, luminous 4, lucent 2
holy: sacred 3
fair: fair 2
true: true 2
hope: hope 3
peace: peace 2
glory: glory 3
wonder: wonder 2
dawn: dawn 3, lumen 3
dusk: dusk 2
sun: sol 3
moon: luna 3
star: astra 3, star 3
crystal: crystal 2
amber: amber 2
clear: clear 3

# lands
land: concord 3, enclave 2, sanctum 2
realm: concord 3, dominion 2
march: march 2
domain: domain 2, enclave 2
reach: reach 3
crown: crown 2
folk: folk 2
coast: coast 2
isles: isles 2
`,
  settled: 0.45,
  patterns: {
    "modifier-generic": { weight: 35, templates: "{modifier} {generic} 7, {modifier}{generic} 3" },
    compound: { weight: 18, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    "root-land": { weight: 12, templates: "{root} {generic} 7, {root}{generic} 3" },
    "generic-of": { weight: 10, templates: "{generic} of {root} 7, {root}'s {generic} 3" },
    "owner-generic": { weight: 5, female: 0.5, templates: "{root}'s {generic} 8, {root} {generic} 2" }
  },
  rules: [{ match: "([^lnrs])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "The Solari Accord",
      "The Celestial Accord",
      "The Guardians",
      "Dawn's First Light",
      "Blazing Zenith",
      "Embers of the Setting Sun",
      "Oracles of the Starry Host",
      "Haven Core",
      "The Radiant Haven",
      "Haven Nexus",
      "The Guardian Haven",
      "Haven Veritas",
      "The Scribe Haven",
      "Haven Borealis",
      "The Frontier Haven",
      "The Sanctum Enclave",
      "The Aeon Spire",
      "The Watchtower of Midnight Suns",
      "The Cradle of Dawning Light",
      "The Observatorium",
      "The Shepherd Council",
      "The Circle of Aphorisms",
      "The Luminous Fellowship",
      "The First Responders"
    ]
  }
};
