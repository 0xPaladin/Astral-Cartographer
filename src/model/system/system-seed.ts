// Compose structure, development, and organization seeds from a system's hook and world tags.

import { HOOK_SEED_PROFILES } from "@/data/hook-profiles";
import type {
  ComposedDevelopmentSeed,
  ComposedOrgSeed,
  ComposedStructureSeed,
  ComposedSystemSeed,
  SeedDevelopmentSpec,
  SeedOrgSpec,
  SeedStructureSpec,
  SystemSeedProfile
} from "@/data/system-seed-profiles";
import { TAG_SEED_PROFILES } from "@/data/tag-profiles";
import type { StationTier, StructureStatus } from "@/model/system/system-structures";

const MAX_STRUCTURES = 3;
const MAX_DEVELOPMENTS = 5;
const MAX_PRIMARY_ORGS = 4;
const MAX_BRANCH_ORGS = 3;

const TIER_RANK: Record<StationTier, number> = {
  outpost: 0,
  station: 1,
  citadel: 2,
  arcology: 3
};

function higherTier(a?: StationTier, b?: StationTier): StationTier | undefined {
  if (!a) return b;
  if (!b) return a;
  return TIER_RANK[a] >= TIER_RANK[b] ? a : b;
}

function mergeSource(sources: string[], source: string): void {
  if (!sources.includes(source)) sources.push(source);
}

function addStructure(list: ComposedStructureSeed[], spec: SeedStructureSpec, source: string): void {
  const status: StructureStatus = spec.status ?? "active";
  const match = list.find(entry => entry.role === spec.role && (entry.status ?? "active") === status);
  if (match) {
    mergeSource(match.sources, source);
    match.minTier = higherTier(match.minTier, spec.minTier);
    if (!match.anchorHint && spec.anchorHint) match.anchorHint = spec.anchorHint;
    if (!match.nameHint && spec.nameHint) match.nameHint = spec.nameHint;
    return;
  }
  if (list.length >= MAX_STRUCTURES) return;
  list.push({ ...spec, status, sources: [source] });
}

function addDevelopment(list: ComposedDevelopmentSeed[], spec: SeedDevelopmentSpec, source: string): void {
  const match = list.find(entry => entry.defId === spec.defId && entry.anchor === spec.anchor);
  if (match) {
    mergeSource(match.sources, source);
    if (!match.targetHint && spec.targetHint) match.targetHint = spec.targetHint;
    if (!match.nameHint && spec.nameHint) match.nameHint = spec.nameHint;
    return;
  }
  if (list.length >= MAX_DEVELOPMENTS) return;
  list.push({ ...spec, sources: [source] });
}

function addOrg(list: ComposedOrgSeed[], spec: SeedOrgSpec, source: string): void {
  const match = list.find(entry => entry.archetypeId === spec.archetypeId);
  const primaryCount = () => list.filter(entry => entry.role === "primary").length;
  const branchCount = () => list.filter(entry => entry.role === "branch").length;

  if (match) {
    mergeSource(match.sources, source);
    if (match.role === "branch" && spec.role === "primary" && primaryCount() < MAX_PRIMARY_ORGS) {
      match.role = "primary";
    }
    if (!match.packageId && spec.packageId) match.packageId = spec.packageId;
    if (!match.managerId && spec.managerId) match.managerId = spec.managerId;
    if (!match.buildingTypeId && spec.buildingTypeId) match.buildingTypeId = spec.buildingTypeId;
    if (!match.vehicleTemplateId && spec.vehicleTemplateId) match.vehicleTemplateId = spec.vehicleTemplateId;
    if (!match.nameHint && spec.nameHint) match.nameHint = spec.nameHint;
    return;
  }

  if (spec.role === "primary") {
    if (primaryCount() >= MAX_PRIMARY_ORGS) return;
  } else if (branchCount() >= MAX_BRANCH_ORGS) {
    return;
  }
  list.push({ ...spec, sources: [source] });
}

/** Merge the system's hook profile and world tag profiles into a capped, deduplicated seed plan. */
export function composeSystemSeed(systemHook?: string, worldTags?: readonly string[]): ComposedSystemSeed {
  const entries: Array<{ source: string; profile: SystemSeedProfile }> = [];
  if (systemHook && HOOK_SEED_PROFILES[systemHook]) {
    entries.push({ source: `hook:${systemHook}`, profile: HOOK_SEED_PROFILES[systemHook] });
  }
  for (const tag of worldTags ?? []) {
    const profile = TAG_SEED_PROFILES[tag];
    if (profile) entries.push({ source: `tag:${tag}`, profile });
  }

  const structures: ComposedStructureSeed[] = [];
  const developments: ComposedDevelopmentSeed[] = [];
  const orgs: ComposedOrgSeed[] = [];

  for (const { source, profile } of entries) {
    for (const spec of profile.structures ?? []) addStructure(structures, spec, source);
    for (const spec of profile.developments ?? []) addDevelopment(developments, spec, source);
    for (const spec of profile.orgs ?? []) addOrg(orgs, spec, source);
  }

  return { structures, developments, orgs };
}
