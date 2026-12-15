import type { PolityEconomyProfile } from "@/types/economy";

/** Starting governance profiles for the Astral non-market economy. Values are calibration points. */
export const DEFAULT_POLITY_ECONOMY_PROFILES: Record<string, PolityEconomyProfile> = {
  imperium: {
    id: "imperium",
    name: "Imperium",
    adminFriction: 0.06,
    empireSizeThreshold: 120,
    empireSizeRate: 0.004,
    unrestMultiplier: 1.1,
    needsFloor: 0.8,
    accessFloor: 0.65
  },
  grimdark: {
    id: "grimdark",
    name: "Grimdark",
    adminFriction: 0.1,
    empireSizeThreshold: 80,
    empireSizeRate: 0.006,
    unrestMultiplier: 1.25,
    needsFloor: 0.7,
    accessFloor: 0.5
  },
  federation: {
    id: "federation",
    name: "Federation",
    adminFriction: 0.12,
    empireSizeThreshold: 90,
    empireSizeRate: 0.006,
    unrestMultiplier: 0.85,
    needsFloor: 0.9,
    accessFloor: 0.8
  },
  union: {
    id: "union",
    name: "Union",
    adminFriction: 0.14,
    empireSizeThreshold: 100,
    empireSizeRate: 0.005,
    unrestMultiplier: 0.75,
    needsFloor: 0.95,
    accessFloor: 0.85
  },
  hive: {
    id: "hive",
    name: "Hive",
    adminFriction: 0.08,
    empireSizeThreshold: 140,
    empireSizeRate: 0.004,
    unrestMultiplier: 1,
    needsFloor: 0.9,
    accessFloor: 0.8
  },
  corporate: {
    id: "corporate",
    name: "Corporate",
    adminFriction: 0.1,
    empireSizeThreshold: 70,
    empireSizeRate: 0.007,
    unrestMultiplier: 1.05,
    needsFloor: 0.85,
    accessFloor: 0.75
  }
};

export const POLITY_ECONOMY_PROFILE_IDS = Object.keys(DEFAULT_POLITY_ECONOMY_PROFILES);
