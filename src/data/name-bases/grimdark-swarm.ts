import type { WrittenNameBase } from "@/types/names";

export const grimdarkSwarm: WrittenNameBase = {
  description: "Bio-engineered hive-swarms: organic, chitinous designations of spore-nests, tendrils and feeder worlds",
  length: [4, 13],
  places: {
    names: [
      "Chitin Maw",
      "Sporehive",
      "Tendril Alpha",
      "Bio-Spire",
      "Digestion Pit",
      "Synapse Nest",
      "Carapace",
      "Broodnode",
      "Mycelium",
      "Feeding Pool",
      "Mandible",
      "Ovipositor",
      "Genepool",
      "Swarmspire",
      "Vorax",
      "Nectary",
      "Cysthive",
      "Phageworld",
      "Larval Pit",
      "Siphonspire",
      "Ichorpool",
      "Bilepit",
      "Tendril Beta",
      "Chitin Nest",
      "Sporecloud",
      "Fleshvat",
      "Biomass",
      "Spinehive",
      "Clawnode",
      "Venompit",
      "Stinghive",
      "Huskworld",
      "Pupaenest",
      "Cocoon",
      "Mucuspool",
      "Slimevat",
      "Acidpit",
      "Toxinnode",
      "Blighthive",
      "Rotnest",
      "Maggotpit",
      "Grubspire",
      "Dronehive",
      "Queen-Nest",
      "Swarm-Node",
      "Locust-Maw",
      "Devourer",
      "Consumption",
      "Ravager",
      "Reclamation",
      "Flesh-Tide",
      "Bio-Harbor",
      "Spore-Gate",
      "Synapse-Hub",
      "Chitin-Hold",
      "Tendril-End",
      "Hive-Core",
      "Brood-Well",
      "Marrow-Vat",
      "Prey-World"
    ]
  },
  extends: "grimdark-core",
  lexicon: `
# settlements
city: brood-hive 4, synapse-node 3, bio-spire 3, maw 2
town: spore-nest 4, digestion-pit 3, hatchery 2, node 2
village: cyst 3, nest 3, burrow 2
hamlet: spore 3, pod 2

# places
home: cell 3, nest 3
hall: synapse 4, queen-nest 3
farm: digestion-vat 4, biomass 3
lake: acid-pool 4, feeding-pool 3
tower: bio-spire 4, spore-chimney 3
mouth: maw 4, siphon 2

# modifiers
new: larval 3, budding 2
old: primal 4, apex 3
great: apex 4, hive 3
black: chitin 4, dark 2
red: flesh 3, blood 3
green: spore 4, bile 3
wet: ichor 3, slime 3
wild: ravenous 4, feral 2

# lands
land: tendril 4, biomass 3, brood-zone 2
realm: hive-fleet 4, swarm 4
domain: feeding-ground 3, web 2
`,
  settled: 0.4,
  patterns: {
    "modifier-generic": { weight: 36, templates: "{modifier} {generic} 6, {modifier}{generic} 4" },
    compound: { weight: 32, templates: "{modifier}{generic} 6, {modifier} {generic} 4" },
    "root-land": { weight: 14, templates: "{root} {generic} 6, {root}{generic} 4" },
    "generic-of": { weight: 10, templates: "{generic} of {root} 8, {root} {generic} 2" },
    "owner-generic": { weight: 2, female: 0.5, templates: "{root} {generic} 8, {root}'s {generic} 2" }
  },
  rules: [{ match: "([^srlm])\\1+", replace: "$1" }],
  groups: {
    polities: [
      "Chitin Swarm",
      "Hive-Fleet Vorax",
      "Great Tendril",
      "Spore-Mind Collective",
      "Devourer Brood",
      "Synapse Consensus",
      "Biomass Horde",
      "Apex Hive-Fleet",
      "Locust Tide",
      "Ravenous Swarm",
      "Crimson Tendril",
      "Ichor Brood",
      "Blight Swarm",
      "Carapace Fleet",
      "Acid-Maw Brood",
      "Primal Hive",
      "Flesh-Harvesters",
      "Mycelial Swarm",
      "Swarm-Mind",
      "Outer Tendril"
    ]
  }
};
