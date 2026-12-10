import type { DemandCategory, Good } from "@/types/economy";

type AstralGoodRawSpec = {
  name: string;
  tags: string[];
  value: number;
  carriage?: number;
  deposits?: [number, number];
  distribution?: string;
  development?: number;
  biomeOutput?: Partial<Record<number, number>>;
  multipliers?: Good["multipliers"];
  icon: string;
  color: string;
  demandCoverage: Partial<Record<DemandCategory, number>>;
  recipes?: Record<string, number>[];
};

const ASTRAL_COMMODITIES_SPECS: AstralGoodRawSpec[] = [
  {
    name: "Grain, Engineered",
    tags: ["common", "agricultural", "bulky", "tl0"],
    value: 1,
    carriage: 1.5,
    deposits: [4, 7],
    distribution: "biome(4, 6) && (river() || random(30))",
    biomeOutput: { 4: 0.06, 6: 0.06, 16: 0.02, 20: 0.02, 23: 0.03 },
    icon: "goods-grain",
    color: "#c8ad55",
    demandCoverage: { food: 3 }
  },
  {
    name: "Metal Ingots, Common",
    tags: ["common", "mineral", "bulky", "tl1"],
    value: 2,
    carriage: 1.8,
    deposits: [4, 8],
    distribution: "minHeight(45) || (biome(12, 13, 17, 26) && nth(5))",
    biomeOutput: { 12: 0.04, 13: 0.04, 14: 0.03, 17: 0.04, 19: 0.04, 26: 0.04 },
    icon: "goods-iron",
    color: "#707982",
    demandCoverage: {}
  },
  {
    name: "Reaction Fuel",
    tags: ["fuel", "mineral", "bulky", "tl2"],
    value: 2,
    carriage: 1.6,
    deposits: [4, 7],
    distribution: "biome(1, 2, 10, 14, 15, 22, 24) || (shore(1, 2) && random(35))",
    biomeOutput: { 14: 0.04, 15: 0.03, 22: 0.04, 24: 0.03 },
    icon: "goods-oil",
    color: "#0ea5e9",
    demandCoverage: { utilities: 1, construction: 1 }
  },
  {
    name: "Industrial Polymers",
    tags: ["common", "mineral", "bulky", "tl2"],
    value: 2,
    carriage: 1.6,
    deposits: [4, 7],
    distribution: "biome(7, 8, 12, 17, 23, 26) || (biome(3, 4) && random(25))",
    biomeOutput: { 7: 0.03, 8: 0.03, 17: 0.04, 23: 0.03, 26: 0.04 },
    icon: "goods-tar",
    color: "#4b5563",
    demandCoverage: {}
  },
  {
    name: "Livestock, Common",
    tags: ["common", "livestock", "bulky", "tl0"],
    value: 3,
    carriage: 2,
    deposits: [3, 5],
    distribution: "(biome(3, 4) && !elevation()) || (biome(6) && random(70))",
    biomeOutput: { 3: 0.03, 4: 0.04, 23: 0.02 },
    icon: "goods-cattle",
    color: "#8c6747",
    demandCoverage: { food: 2, utilities: 1 }
  },
  {
    name: "Drugs, Raw Materials",
    tags: ["agricultural", "biotech", "bulky", "tl0"],
    value: 3,
    carriage: 1.5,
    deposits: [3, 5],
    distribution: "biome(5, 7, 8, 12, 23, 24, 27)",
    biomeOutput: { 5: 0.02, 7: 0.03, 8: 0.02, 23: 0.02, 24: 0.02, 27: 0.02 },
    icon: "goods-tobacco",
    color: "#3e7d58",
    demandCoverage: {}
  },
  {
    name: "Metal Ingots, Rare Alloys",
    tags: ["mineral", "bulky", "rare", "tl3"],
    value: 6,
    carriage: 1.5,
    deposits: [2, 4],
    distribution: "minHeight(60) || (minHeight(30) && elevation()) || biome(15, 27)",
    biomeOutput: { 15: 0.02, 25: 0.02, 27: 0.03 },
    development: 15,
    icon: "goods-bronze",
    color: "#c5832b",
    demandCoverage: {}
  },
  {
    name: "Livestock, Engineered",
    tags: ["livestock", "biotech", "tl0"],
    value: 7,
    carriage: 1.4,
    deposits: [2, 4],
    distribution: "biome(4, 5, 6, 8, 21, 23) && minHabitability(10)",
    biomeOutput: { 21: 0.02, 23: 0.02 },
    development: 20,
    icon: "goods-horses",
    color: "#3aa598",
    demandCoverage: { food: 3, luxury: 1 }
  },
  {
    name: "Native Artwork",
    tags: ["cultural", "luxury", "tl0"],
    value: 9,
    carriage: 0.9,
    deposits: [2, 4],
    distribution: "minHabitability(30) && (shore(1, 2) || river())",
    icon: "goods-amber",
    color: "#b75388",
    demandCoverage: { luxury: 3 }
  },
  {
    name: "Exotic Jewels",
    tags: ["rare", "mineral", "luxury", "compact", "tl0"],
    value: 14,
    carriage: 0.3,
    deposits: [1, 3],
    distribution: "minHeight(65) || (biome(1, 7, 15, 22, 27) && random(25))",
    biomeOutput: { 15: 0.01, 22: 0.01, 27: 0.01 },
    icon: "goods-gemstones",
    color: "#38bdf8",
    demandCoverage: { luxury: 4 }
  },
  {
    name: "Livestock, Luxury Pets",
    tags: ["livestock", "luxury", "tl0"],
    value: 12,
    carriage: 1,
    deposits: [1, 3],
    distribution: "biome(5, 7, 8, 9)",
    icon: "goods-elephants",
    color: "#a855f7",
    demandCoverage: { luxury: 3 }
  },
  {
    name: "Indentured Labor",
    tags: ["sapient", "tl0"],
    value: 8,
    carriage: 1.2,
    deposits: [1, 3],
    distribution: "minHabitability(20) && random(20)",
    icon: "goods-slaves",
    color: "#78716c",
    demandCoverage: { utilities: 2, construction: 1 }
  },
  {
    name: "Relic Tech, Salvage",
    tags: ["cutting-edge", "rare", "tl0"],
    value: 15,
    carriage: 0.6,
    deposits: [2, 4],
    distribution: "(biome(1, 2, 10, 14, 18, 22) && random(20)) || (minHeight(55) && nth(7))",
    biomeOutput: { 14: 0.01, 18: 0.01, 22: 0.01 },
    icon: "goods-unknown",
    color: "#f59e0b",
    demandCoverage: {}
  },
  {
    name: "Clothing",
    tags: ["common", "low-tech", "cultural", "bulky", "tl0"],
    value: 3,
    carriage: 2,
    icon: "goods-garments",
    color: "#3b82f6",
    demandCoverage: { utilities: 2, luxury: 1 },
    recipes: [{ "Grain, Engineered": 1 }, { "Livestock, Common": 0.5 }, { "Industrial Polymers": 0.5 }]
  },
  {
    name: "Housewares, Basic",
    tags: ["low-tech", "consumer", "bulky", "tl1"],
    value: 3,
    carriage: 2,
    icon: "goods-ceramics",
    color: "#f97316",
    demandCoverage: { utilities: 2 },
    recipes: [{ "Metal Ingots, Common": 0.5 }, { "Industrial Polymers": 0.5 }]
  },
  {
    name: "Tools, Basic Hand Tools",
    tags: ["low-tech", "tool", "component", "bulky", "tl1"],
    value: 4,
    carriage: 2,
    icon: "goods-tools",
    color: "#71717a",
    demandCoverage: { utilities: 2, construction: 1 },
    recipes: [{ "Metal Ingots, Common": 1 }]
  },
  {
    name: "Fine Liquor",
    tags: ["luxury", "low-tech", "compact", "tl0"],
    value: 10,
    carriage: 0.5,
    icon: "goods-liquor",
    color: "#991b1b",
    demandCoverage: { luxury: 3, food: 1 },
    recipes: [{ "Grain, Engineered": 2 }]
  },
  {
    name: "Parts, Basic Industry",
    tags: ["low-tech", "tool", "component", "bulky", "tl2"],
    value: 5,
    carriage: 2,
    icon: "goods-tools",
    color: "#64748b",
    demandCoverage: { construction: 3 },
    recipes: [{ "Metal Ingots, Common": 1 }, { "Metal Ingots, Common": 0.5, "Industrial Polymers": 0.5 }]
  },
  {
    name: "Colonial Materials",
    tags: ["survival", "common", "structural", "bulky", "tl2"],
    value: 4,
    carriage: 2.5,
    icon: "goods-sand",
    color: "#eab308",
    demandCoverage: { construction: 2, utilities: 1 },
    recipes: [{ "Metal Ingots, Common": 0.5, "Industrial Polymers": 0.5 }, { "Metal Ingots, Common": 1 }]
  },
  {
    name: "Composite Building Material",
    tags: ["tool", "bulky", "structural", "tl2"],
    value: 8,
    carriage: 4,
    icon: "goods-stone",
    color: "#475569",
    demandCoverage: { construction: 4 },
    recipes: [
      { "Colonial Materials": 1, "Metal Ingots, Common": 1 },
      { "Metal Ingots, Common": 1, "Industrial Polymers": 1, "Metal Ingots, Rare Alloys": 0.25 }
    ]
  },
  {
    name: "Small Arms, Projectile",
    tags: ["military", "low-tech", "tl3"],
    value: 6,
    carriage: 1.5,
    icon: "goods-gunpowder",
    color: "#dc2626",
    demandCoverage: { military: 2 },
    recipes: [{ "Metal Ingots, Common": 1, "Parts, Basic Industry": 0.5 }]
  },
  {
    name: "Bio-Synthetics",
    tags: ["biotech", "medical", "compact", "tl3"],
    value: 6,
    carriage: 0.5,
    icon: "goods-hemp",
    color: "#22c55e",
    demandCoverage: { food: 2, utilities: 2 },
    recipes: [{ "Drugs, Raw Materials": 1, "Grain, Engineered": 1 }, { "Livestock, Engineered": 0.5 }]
  },
  {
    name: "Semiconductors & Avionics",
    tags: ["tool", "component", "compact", "tl3"],
    value: 8,
    carriage: 0.4,
    icon: "goods-ink",
    color: "#6366f1",
    demandCoverage: { utilities: 2, construction: 2 },
    recipes: [
      { "Metal Ingots, Common": 1, "Industrial Polymers": 1, "Metal Ingots, Rare Alloys": 0.25 },
      { "Metal Ingots, Common": 1, "Exotic Jewels": 0.25 }
    ]
  },
  {
    name: "Drugs, Recreational",
    tags: ["luxury", "biotech", "compact", "tl3"],
    value: 13,
    carriage: 0.3,
    icon: "goods-incense",
    color: "#ec4899",
    demandCoverage: { luxury: 4 },
    recipes: [{ "Drugs, Raw Materials": 3 }, { "Bio-Synthetics": 1, "Drugs, Raw Materials": 1 }]
  },
  {
    name: "Colonial Supplies",
    tags: ["agricultural", "survival", "advanced", "structural", "bulky", "tl4"],
    value: 6,
    carriage: 3,
    icon: "goods-barrels",
    color: "#84cc16",
    demandCoverage: { food: 2, utilities: 2 },
    recipes: [
      { "Grain, Engineered": 1, "Livestock, Common": 0.5, "Industrial Polymers": 0.5 },
      { "Bio-Synthetics": 0.5, "Industrial Polymers": 0.5 }
    ]
  },
  {
    name: "Housewares, Advanced",
    tags: ["consumer", "advanced", "bulky", "tl4"],
    value: 8,
    carriage: 2.5,
    icon: "goods-glass",
    color: "#06b6d4",
    demandCoverage: { utilities: 3, luxury: 1 },
    recipes: [
      { "Housewares, Basic": 1, "Parts, Basic Industry": 0.5 },
      { "Industrial Polymers": 1, "Semiconductors & Avionics": 0.5 }
    ]
  },
  {
    name: "Fusion Plants",
    tags: ["advanced", "tool", "bulky", "tl4"],
    value: 12,
    carriage: 3,
    icon: "goods-artillery",
    color: "#0284c7",
    demandCoverage: { construction: 4, utilities: 2, military: 3 },
    recipes: [
      { "Parts, Basic Industry": 1, "Metal Ingots, Rare Alloys": 0.5, "Reaction Fuel": 1 },
      { "Parts, Basic Industry": 1, "Semiconductors & Avionics": 0.5, "Reaction Fuel": 0.5 }
    ]
  },
  {
    name: "Small Arms, Energy",
    tags: ["military", "advanced", "tl4"],
    value: 12,
    carriage: 0.8,
    icon: "goods-arms",
    color: "#ef4444",
    demandCoverage: { military: 3 },
    recipes: [
      { "Small Arms, Projectile": 1, "Metal Ingots, Rare Alloys": 0.5 },
      { "Parts, Basic Industry": 0.5, "Semiconductors & Avionics": 0.5, "Reaction Fuel": 0.5 }
    ]
  },
  {
    name: "Tools, Industrial",
    tags: ["tool", "advanced", "component", "bulky", "tl4"],
    value: 11,
    carriage: 2.2,
    icon: "goods-tools",
    color: "#0d9488",
    demandCoverage: { construction: 3, utilities: 2 },
    recipes: [
      { "Tools, Basic Hand Tools": 1, "Parts, Basic Industry": 1 },
      { "Parts, Basic Industry": 0.5, "Semiconductors & Avionics": 0.5 }
    ]
  },
  {
    name: "Medical Supplies, Advanced",
    tags: ["medical", "advanced", "compact", "tl4"],
    value: 9,
    carriage: 0.4,
    icon: "goods-saltpeter",
    color: "#10b981",
    demandCoverage: { utilities: 4 },
    recipes: [{ "Drugs, Raw Materials": 2 }, { "Bio-Synthetics": 1 }]
  },
  {
    name: "Parts, Starship Maintenance",
    tags: ["advanced", "astronautic", "component", "rare", "tl4"],
    value: 14,
    carriage: 0.7,
    icon: "goods-ships",
    color: "#2563eb",
    demandCoverage: { construction: 3, military: 2 },
    recipes: [
      { "Parts, Basic Industry": 1, "Metal Ingots, Rare Alloys": 1 },
      { "Parts, Basic Industry": 0.5, "Semiconductors & Avionics": 0.5, "Reaction Fuel": 1 }
    ]
  },
  {
    name: "Tools, Astronautic",
    tags: ["tool", "advanced", "astronautic", "component", "tl4"],
    value: 16,
    carriage: 0.8,
    icon: "goods-tools",
    color: "#1d4ed8",
    demandCoverage: { construction: 3, utilities: 2 },
    recipes: [
      { "Tools, Industrial": 1, "Parts, Starship Maintenance": 0.25 },
      { "Tools, Industrial": 0.5, "Semiconductors & Avionics": 0.5, "Metal Ingots, Rare Alloys": 0.5 }
    ]
  },
  {
    name: "Tools, Medical Equipment",
    tags: ["tool", "advanced", "medical", "component", "tl4"],
    value: 16,
    carriage: 0.6,
    icon: "goods-tools",
    color: "#059669",
    demandCoverage: { utilities: 4 },
    recipes: [
      { "Medical Supplies, Advanced": 1, "Tools, Industrial": 0.5 },
      { "Bio-Synthetics": 1, "Semiconductors & Avionics": 0.5 }
    ]
  },
  {
    name: "Parts, Advanced Industry",
    tags: ["cutting-edge", "tool", "component", "tl4"],
    value: 22,
    carriage: 0.6,
    icon: "goods-tools",
    color: "#d97706",
    demandCoverage: { construction: 5, luxury: 2 },
    recipes: [
      { "Parts, Starship Maintenance": 0.5, "Relic Tech, Salvage": 0.5 },
      { "Parts, Starship Maintenance": 1, "Semiconductors & Avionics": 0.5 }
    ]
  },
  {
    name: "Housewares, Cutting-Edge",
    tags: ["consumer", "cutting-edge", "compact", "tl5"],
    value: 18,
    carriage: 0.5,
    icon: "goods-glass",
    color: "#8b5cf6",
    demandCoverage: { luxury: 4, utilities: 2 },
    recipes: [
      { "Housewares, Advanced": 1, "Relic Tech, Salvage": 0.5 },
      { "Housewares, Advanced": 1, "Semiconductors & Avionics": 0.5, "Exotic Jewels": 0.25 }
    ]
  },
  {
    name: "Small Arms, Advanced",
    tags: ["military", "cutting-edge", "compact", "tl5"],
    value: 20,
    carriage: 0.4,
    icon: "goods-arms",
    color: "#b91c1c",
    demandCoverage: { military: 5 },
    recipes: [
      { "Small Arms, Energy": 1, "Relic Tech, Salvage": 0.25 },
      { "Small Arms, Energy": 1, "Semiconductors & Avionics": 0.5 }
    ]
  },
  {
    name: "Medical Supplies, Cutting-Edge",
    tags: ["medical", "cutting-edge", "compact", "tl5"],
    value: 22,
    carriage: 0.2,
    icon: "goods-perfume",
    color: "#14b8a6",
    demandCoverage: { utilities: 5, luxury: 3 },
    recipes: [
      { "Medical Supplies, Advanced": 1, "Relic Tech, Salvage": 0.5 },
      { "Medical Supplies, Advanced": 1, "Bio-Synthetics": 1, "Semiconductors & Avionics": 0.5 }
    ]
  },
  {
    name: "Immortality Tech",
    tags: ["medical", "maltech", "compact", "tl5"],
    value: 24,
    carriage: 0.1,
    icon: "goods-candles",
    color: "#4c1d95",
    demandCoverage: { luxury: 5, military: 2 },
    recipes: [
      { "Medical Supplies, Cutting-Edge": 0.5, "Indentured Labor": 1 },
      { "Medical Supplies, Cutting-Edge": 0.5, "Bio-Synthetics": 1, "Drugs, Raw Materials": 1 }
    ]
  },
  {
    name: "Matter Compiler Matrix",
    tags: ["cutting-edge", "post-scarcity", "tool", "compact", "tl5"],
    value: 24,
    carriage: 0.1,
    development: 90,
    icon: "goods-tools",
    color: "#38bdf8",
    demandCoverage: { construction: 6, utilities: 6, food: 5, military: 5 },
    recipes: [
      { "Parts, Advanced Industry": 0.5, "Fusion Plants": 0.5, "Semiconductors & Avionics": 0.5 },
      { "Fusion Plants": 1, "Exotic Circuitry & AI Cores": 0.25 }
    ]
  },
  {
    name: "Exotic Circuitry & AI Cores",
    tags: ["cutting-edge", "post-scarcity", "cybernetic", "compact", "tl5"],
    value: 24,
    carriage: 0.1,
    development: 90,
    icon: "goods-gemstones",
    color: "#c084fc",
    demandCoverage: { luxury: 6, utilities: 6, military: 5 },
    recipes: [
      { "Semiconductors & Avionics": 1, "Metal Ingots, Rare Alloys": 1, "Exotic Jewels": 0.5 },
      { "Semiconductors & Avionics": 1, "Fusion Plants": 0.5, "Relic Tech, Salvage": 0.25 }
    ]
  }
];

const TL_DEVELOPMENT: Record<string, number> = {
  tl1: 6,
  tl2: 24,
  tl3: 34,
  tl4: 54,
  tl5: 78
};

function inferAstralDevelopment(spec: AstralGoodRawSpec): number | undefined {
  if (spec.development !== undefined) return spec.development;
  for (const tag of spec.tags) {
    if (tag in TL_DEVELOPMENT) return TL_DEVELOPMENT[tag];
  }
  return undefined;
}

export const ASTRAL_GOODS_DATA: Good[] = ASTRAL_COMMODITIES_SPECS.map((spec, index): Good => {
  let recipes: Good["recipes"];
  if (spec.recipes) {
    recipes = spec.recipes.map(recipe => {
      const entries = Object.entries(recipe).map(([name, amount]) => {
        const foundIndex = ASTRAL_COMMODITIES_SPECS.findIndex(s => s.name === name);
        if (foundIndex === -1) throw new Error(`Unknown ingredient ${name} in ${spec.name}`);
        return [foundIndex + 1, amount];
      });
      return Object.fromEntries(entries);
    });
  }

  const development = inferAstralDevelopment(spec);
  return {
    i: index + 1,
    name: spec.name,
    tags: ["astral", ...spec.tags],
    value: spec.value,
    carriage: spec.carriage ?? 1,
    ...(spec.deposits && { deposits: spec.deposits }),
    ...(spec.distribution && { distribution: spec.distribution }),
    ...(development !== undefined && { development }),
    unit: "ton",
    icon: spec.icon,
    color: spec.color,
    biomeOutput: spec.biomeOutput ?? {},
    ...(spec.multipliers && { multipliers: spec.multipliers }),
    demandCoverage: spec.demandCoverage,
    ...(recipes && { recipes })
  };
});

export function isAstralGoodsCatalogue(goods: readonly Good[] = options.map.goods): boolean {
  if (!goods?.length) return false;
  return goods.some(
    good =>
      good.tags?.includes("astral") ||
      good.tags?.includes("astronautic") ||
      good.tags?.includes("advanced") ||
      good.tags?.includes("cutting-edge") ||
      false
  );
}
