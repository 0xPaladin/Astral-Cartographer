/** The named culture sets the user picks from: how many cultures each holds and how often it is rolled */
export const CULTURE_SETS: Record<string, { name: string; max: number; probability: number }> = {
  world: { name: "All-world", max: 32, probability: 10 },
  european: { name: "European", max: 21, probability: 10 },
  oriental: { name: "Oriental", max: 21, probability: 2 },
  english: { name: "English", max: 10, probability: 5 },
  antique: { name: "Antique", max: 10, probability: 3 },
  highFantasy: { name: "High Fantasy", max: 21, probability: 11 },
  darkFantasy: { name: "Dark Fantasy", max: 18, probability: 3 },
  random: { name: "Random", max: 100, probability: 1 },
  astralTrek: { name: "AstralTrek", max: 100, probability: 5 },
  astralImperium: { name: "Astral Imperium", max: 100, probability: 3 },
  grimdark: { name: "Grimdark", max: 100, probability: 3 },
  verse: { name: "Verse", max: 100, probability: 5 },
  rpgFantasy: { name: "RPG Fantasy", max: 100, probability: 4 },
  cosmicSupers: { name: "Cosmic Supers", max: 100, probability: 5 }
};

/** The culture sets that speak in the star-map register. */
export const ASTRAL_CULTURE_SETS = ["astralTrek", "astralImperium", "grimdark", "verse", "cosmicSupers"] as const;
