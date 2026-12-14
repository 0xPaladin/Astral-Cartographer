import type { WrittenNameBase } from "@/types/names";

export const trekLogician: WrittenNameBase = {
  description: "Ascetic desert logicians: crisp vowel-heavy names of meditation sanctuaries and star-observatories",
  length: [4, 12],
  places: {
    names: [
      "Vaelar",
      "Saelith",
      "Kaelor",
      "Taelis",
      "Sorath",
      "Vorith",
      "Nareen",
      "Tareth",
      "Salor",
      "Khorin",
      "Mareth",
      "Solin",
      "Varis",
      "Toval",
      "Kelin",
      "Solvik",
      "Nirel",
      "Vaelen",
      "Talor",
      "Sereth",
      "Kaelen",
      "Morath",
      "Telaris",
      "Thalin",
      "Virel",
      "Nelis",
      "Kareth",
      "Taren",
      "Savel",
      "Vorin",
      "Aelith",
      "Calis",
      "Darel",
      "Elenis",
      "Faelor",
      "Garel",
      "Halin",
      "Irelis",
      "Jarel",
      "Lorin",
      "Mirel",
      "Orelis",
      "Palor",
      "Quelis",
      "Ralen",
      "Selor",
      "Toris",
      "Urel",
      "Valeth",
      "Warel",
      "Xelis",
      "Yalor",
      "Zarel",
      "Aris",
      "Belor",
      "Coris",
      "Delen",
      "Erel",
      "Faris",
      "Gelin"
    ]
  },
  extends: "trek-core",
  lexicon: `
# settlements
city: sanctum 4, archive 3, conservatory 3, citadel 2
town: cloister 3, observatory 3, sanctuary 2, outpost 2
village: hermitage 3, shrine 2, oasis 2
hamlet: shrine 2, post 2

# places
home: cloister 3, hall 2
hall: conclave 3, forum 3, hall 2
temple: sanctuary 4, shrine 3
tower: observatory 4, spire 3
well: well 3, oasis 3
waste: desert 3, waste 2

# modifiers
new: pure 3, new 2
old: ancient 4, first 2
white: alabaster 3, pale 2
red: ochre 3, rust 2
golden: amber 3, sun 2
quiet: still 4, quiet 3
clear: lucid 4, clear 3
star: astral 3, star 3
sun: solar 4, sun 2

# lands
land: sanctuary 3, expanse 3, reach 2
realm: conclave 3, commonwealth 2
domain: domain 3, archive 2
`,
  people: {
    male: { names: ["Soran", "Tavel", "Kael", "Voren", "Solvik", "Talar", "Taron", "Mirek", "Vorik", "Telar"] },
    female: { names: ["Sael", "Tala", "Vela", "Nira", "Kela", "Sora", "Maren", "Tora", "Lira", "Vira"] }
  },
  settled: 0.6,
  patterns: {
    "modifier-generic": { weight: 30, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 22, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 16, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 12, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 4, female: 0.5, templates: "{root}'s {generic} 7, {root} {generic} 3" }
  },
  rules: [{ match: "([^lnrs])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Logician Conclave",
      "High Conservatory",
      "Scholarly Mandate",
      "Desert Sanctum",
      "Assembly of Reason",
      "Astral Observatory",
      "Covenant of Logic",
      "Silent Archive",
      "Vaelari Commonwealth",
      "First Academy",
      "Council of Elders",
      "Order of Clarity",
      "Sovereign Conservatory",
      "Sanctuary League",
      "Concord of Scholars",
      "Meridian Archive",
      "Outer Cloisters",
      "Solar Sanctum",
      "Enclave of Reason",
      "Rational Directorate"
    ]
  }
};
