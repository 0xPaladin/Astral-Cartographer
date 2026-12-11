import type { Alignment } from "@/data/culture-traits";
import { getFactionAsset } from "@/data/faction-assets";
import { getFactionArchetype } from "@/data/factions-catalog";
import { getSettingPack } from "@/data/settings";
import type { Belt } from "@/model/physical/astral-system/system";
import { generateFactionName, getFactionColor } from "@/model/political/factions-generator";
import type { SystemSociety } from "@/model/system/system-society";
import type { SystemStructure } from "@/model/system/system-structures";
import type { FactionAllegiance, FactionCategory, FactionRelation } from "@/types/factions";
import { minmax, rn } from "@/utils/number-utils";
import { createRng } from "@/utils/rng";

export interface SystemFactionOutpost {
  nodeId: string;
  tier: 1 | 2 | 3;
  influence: number;
  secrecy: number;
  assets: string[];
  pillaged?: boolean;
}

export interface SystemFactionRecord {
  id: string;
  name: string;
  category: FactionCategory;
  type: string;
  allegiance: FactionAllegiance;
  alignment: Alignment;
  color: string;
  icon: string;
  cultureId?: string;
  patronPolityId?: string;
  hqNodeId: string;
  hqInfluence: number;
  hqSecrecy: number;
  hqAssets: string[];
  outposts: SystemFactionOutpost[];
  treasury: number;
  influence: number;
  forceStrength: number;
  leaderId?: string;
  memberIds: string[];
  relations: Record<string, FactionRelation>;
  note?: string;
  lock?: boolean;
  removed?: boolean;
}

export interface SystemFactionMetrics {
  dailyIncome: number;
  prosperity: number;
  stability: number;
  totalAssets: number;
}

/** Derive daily income, prosperity and stability metrics for a system faction. */
export function systemFactionMetrics(faction: SystemFactionRecord): SystemFactionMetrics {
  const hqAssets = faction.hqAssets ?? [];
  const outpostAssets = faction.outposts.flatMap(op => op.assets ?? []);
  const allAssets = [...hqAssets, ...outpostAssets];
  let assetIncome = 0;
  let stabilityDelta = 0;
  for (const assetId of allAssets) {
    const def = getFactionAsset(assetId);
    if (!def) continue;
    assetIncome += (def.yields.gold ?? 0) + (def.burgImpact?.gold ?? 0) * 0.5 + 1.5 * def.tier;
    stabilityDelta += (def.burgImpact?.stability ?? 0) * 0.015;
  }
  const activeNodes = 1 + faction.outposts.filter(op => !op.pillaged).length;
  const hqFactor = (faction.hqInfluence ?? 70) / 100;
  const outpostFactor = faction.outposts.reduce((sum, op) => sum + (op.pillaged ? 0 : op.influence / 100), 0);
  const dailyIncome = rn(
    Math.max(1, (hqFactor * 8 + outpostFactor * 5 + assetIncome) * (0.75 + activeNodes * 0.12)),
    1
  );
  const prosperity = minmax(rn(0.35 + dailyIncome / 45 + faction.treasury / 1200, 2), 0.1, 0.98);
  const stability = minmax(rn(0.55 + (faction.hqInfluence - 50) / 200 + stabilityDelta, 2), 0.15, 0.98);
  return { dailyIncome, prosperity, stability, totalAssets: allAssets.length };
}

interface NodeCandidate {
  id: string;
  name: string;
  kind: "body" | "belt" | "structure";
  population: number;
  cultureId?: string;
  polityId?: string;
}

function collectNodeCandidates(
  society: SystemSociety,
  belts: readonly Belt[],
  structures: readonly SystemStructure[]
): NodeCandidate[] {
  const candidates: NodeCandidate[] = [];
  for (const body of society.effectiveBodies) {
    const bodySoc = society.bodies[body.id];
    const pop = bodySoc?.population ?? 0;
    if (!bodySoc && !body.colonizable) continue;
    candidates.push({
      id: body.id,
      name: body.name,
      kind: "body",
      population: pop,
      cultureId: bodySoc?.cultures[0]?.cultureId ?? society.cultures[0]?.id,
      polityId: bodySoc?.polities[0]?.id
    });
  }
  for (const belt of belts) {
    const beltSoc = society.belts[belt.id];
    candidates.push({
      id: belt.id,
      name: belt.name,
      kind: "belt",
      population: beltSoc?.population ?? 0,
      cultureId: beltSoc?.polities[0]?.cultureId ?? society.cultures[0]?.id,
      polityId: beltSoc?.polities[0]?.id
    });
  }
  for (const struct of structures) {
    const structSoc = society.structures?.[struct.id];
    candidates.push({
      id: struct.id,
      name: struct.name,
      kind: "structure",
      population: structSoc?.population ?? 0,
      cultureId: structSoc?.cultures[0]?.cultureId ?? structSoc?.polities[0]?.cultureId ?? society.cultures[0]?.id,
      polityId: structSoc?.polities[0]?.id
    });
  }
  return candidates;
}

/** Deterministically seed system-level factions from the system's society, belts, and structures. */
export function generateSystemFactions(input: {
  systemSeed: string;
  societySeed?: string;
  society: SystemSociety;
  belts: readonly Belt[];
  structures: readonly SystemStructure[];
}): SystemFactionRecord[] {
  const { systemSeed, societySeed, society, belts, structures } = input;
  const candidates = collectNodeCandidates(society, belts, structures);
  if (!candidates.length) return [];

  const sciFi = getSettingPack(society.settingId).sciFi;
  const sortedByPop = [...candidates].sort((a, b) => b.population - a.population);
  const cradle = candidates.find(c => c.id === society.cradleBodyId) ?? sortedByPop[0]!;
  const secondary = sortedByPop.find(c => c.id !== cradle.id && c.population > 0) ?? sortedByPop[1] ?? cradle;
  const beltNode = candidates.find(c => c.kind === "belt");
  const structNode = candidates.find(c => c.kind === "structure");

  const specs: Array<{ type: string; hq: NodeCandidate; allegiance?: FactionAllegiance }> = [
    { type: "merchant_consortium", hq: structNode ?? cradle, allegiance: "chartered" },
    { type: "adventurer_guild", hq: secondary, allegiance: "autonomous" }
  ];
  if (beltNode || sortedByPop.length > 2) {
    specs.push({ type: "shadow_syndicate", hq: beltNode ?? secondary, allegiance: "clandestine" });
  }
  if (society.cores.length > 1 || Object.values(society.bodies).some(b => b.polities.length > 1)) {
    specs.push({ type: "noble_league", hq: cradle, allegiance: "autonomous" });
  }
  if (society.regime === "shattered" || society.regime === "swordAndPlanet" || sortedByPop.length > 2) {
    specs.push({ type: "mercenary_company", hq: secondary, allegiance: "autonomous" });
  }
  if (society.settingId === "verse" || society.settingId === "grimdark" || society.regime === "shattered") {
    specs.push({ type: "arcane_college", hq: cradle, allegiance: "chartered" });
  }

  const seed = societySeed ?? systemSeed;
  const factions: SystemFactionRecord[] = [];
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i]!;
    const arch = getFactionArchetype(spec.type);
    if (!arch) continue;
    const rng = createRng(`${seed}/system-faction/${i + 1}`);
    const allegiance = spec.allegiance ?? arch.defaultAllegiance;
    const name = generateFactionName(arch.category, arch.type, 0, spec.hq.name, undefined, rng, sciFi);
    const outpostHosts = sortedByPop
      .filter(c => c.id !== spec.hq.id && (c.population > 0 || c.kind === "structure" || c.kind === "belt"))
      .slice(0, Math.min(2, sortedByPop.length - 1));
    const starterAsset = arch.desiredAssets.find(id => getFactionAsset(id)?.location !== "hq_only");

    factions.push({
      id: `sys-faction-${i + 1}`,
      name,
      category: arch.category,
      type: arch.type,
      allegiance,
      alignment: arch.defaultAlignment,
      color: getFactionColor(i + 1, arch.category),
      icon: arch.markerIcon,
      cultureId: spec.hq.cultureId,
      patronPolityId: spec.hq.polityId,
      hqNodeId: spec.hq.id,
      hqInfluence: Math.round(62 + rng.next() * 20),
      hqSecrecy: allegiance === "clandestine" ? Math.round(45 + rng.next() * 25) : 0,
      hqAssets: arch.desiredAssets.slice(0, 2),
      outposts: outpostHosts.map((host, idx) => ({
        nodeId: host.id,
        tier: idx === 0 ? 2 : 1,
        influence: Math.round(25 + rng.next() * 25),
        secrecy: allegiance === "clandestine" ? Math.round(35 + rng.next() * 25) : 0,
        assets: starterAsset ? [starterAsset] : []
      })),
      treasury: Math.round(120 + rng.next() * 220),
      influence: Math.round(30 + rng.next() * 45),
      forceStrength: arch.category === "martial" || allegiance === "hostile" ? Math.round(120 + rng.next() * 180) : 0,
      memberIds: [],
      relations: {}
    });
  }
  return factions;
}
