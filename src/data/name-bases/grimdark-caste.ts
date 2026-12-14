import type { WrittenNameBase } from "@/types/names";

export const grimdarkCaste: WrittenNameBase = {
  description:
    "Caste expansionists: clean, consonant-vowel hyphenated names of sept-enclaves, pulse-spires and accord hubs",
  length: [4, 12],
  places: {
    names: [
      "Kael'en",
      "Syr'an",
      "Tor'va",
      "Nyr'al",
      "Vael'or",
      "Kor'en",
      "Myr'al",
      "Tael'is",
      "Zyr'on",
      "Lyr'va",
      "Bael'en",
      "Car'on",
      "Dyr'al",
      "Elyn'or",
      "Far'el",
      "Gyr'an",
      "Hael'is",
      "Ior'va",
      "Jyr'en",
      "Khor'is",
      "Lor'va",
      "Mar'is",
      "Nor'en",
      "Or'var",
      "Par'en",
      "Quo'var",
      "Rel'is",
      "Sor'en",
      "Tar'var",
      "Ur'is",
      "Val'en",
      "Wor'is",
      "Xal'en",
      "Yor'var",
      "Zar'is",
      "Al'var",
      "Bel'or",
      "Cor'is",
      "Dar'en",
      "El'var",
      "For'en",
      "Gal'en",
      "Har'is",
      "Ir'var",
      "Jor'en",
      "Kal'is",
      "Myn'or",
      "Pha'el",
      "Qor'ath",
      "Ryn'al",
      "Syr'el",
      "Thal'en",
      "Vor'en",
      "Zor'el",
      "Kyr'ath",
      "Vyr'el",
      "Accord Hub",
      "Caste Spire",
      "Pulse Array",
      "Unity Dome"
    ]
  },
  extends: "grimdark-core",
  lexicon: `
# settlements
city: enclave 4, spire 3, nexus 3, dome 2
town: cadre-base 3, array 3, hub 2, port 2
village: outpost 3, dome 3, station 2
hamlet: relay 3, post 2

# places
home: dome 3, caste-hall 2
hall: council 4, concord 3
fort: bastion 4, shield-line 3
tower: pulse-spire 4, array 3
harbour: sky-port 4, dock 2

# modifiers
new: first 3, prime 3
old: elder 3, root 2
white: ivory 4, pure 3
blue: azure 4, sky 3
golden: ochre 3, solar 2
clear: bright 3, lucid 3
true: unified 4, loyal 2

# lands
land: sphere 4, enclave 3, sector 2
realm: accord 4, commonwealth 3, coalition 2
domain: mandate 3, zone 2
`,
  people: {
    male: {
      names: ["Kael'or", "Syr'en", "Tor'al", "Bael'or", "Dal'en", "Kor'or", "Vor'en", "Ryn'al", "Tar'is", "Sor'en"]
    },
    female: {
      names: ["Kael'ia", "Syr'la", "Tor'ra", "Myr'ea", "Dal'ia", "Lyr'a", "Elyn'a", "Syr'el", "Rel'ia", "Val'en"]
    }
  },
  settled: 0.65,
  patterns: {
    "modifier-generic": { weight: 30, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 24, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 18, templates: "{root} {generic} 6, {root}-{generic} 4" },
    "generic-of": { weight: 12, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 4, female: 0.5, templates: "{root}'s {generic} 7, {root} {generic} 3" }
  },
  rules: [{ match: "([^lnrs])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Caste Accord",
      "Unity Coalition",
      "Pulse-Guild Sphere",
      "Enclave Directorate",
      "Greater Accord",
      "Cadre League",
      "Sky-Caste Union",
      "Earth-Caste Works",
      "Water-Caste Envoys",
      "Strike-Cadre Command",
      "High Caste Council",
      "First Sphere",
      "Second Sphere",
      "Third Sphere",
      "Border Enclaves",
      "Harmony Compact",
      "Caste Commonwealth",
      "Pulse Directorate",
      "Star-Accord League",
      "Auxiliary Compact"
    ]
  }
};
