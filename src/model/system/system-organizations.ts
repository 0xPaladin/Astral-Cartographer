import { getFactionArchetype } from "@/data/factions-catalog";
import { getPfBuilding, getPfOrganization, getPfTeam, PF_BUILDINGS_CATALOG } from "@/data/pathfinder-downtime";
import {
  getSettingPack,
  resolveOrganizationArchetype,
  resolveOrganizationArchetypeDisplay,
  resolveOrganizationPackage,
  resolveTerms
} from "@/data/settings";
import { buildingName, organizationName } from "@/data/settings/terms";
import type { ComposedOrgSeed } from "@/data/system-seed-profiles";
import type { Belt } from "@/model/physical/astral-system/system";
import {
  buildingCreateCost,
  computeOrganizationBreakdown,
  computeSubtreeRollup,
  createRoomInstance,
  createTeamInstance,
  nextDowntimeId
} from "@/model/political/downtime-engine";
import { defaultFactionScale, normalizeFactionScale } from "@/model/political/faction-scale";
import {
  generateFactionName,
  getFactionColor,
  nodeBuildings,
  syncFactionState
} from "@/model/political/factions-generator";
import { createPackageBuildings, createPackageTeams } from "@/model/political/organization-packages";
import type { CelestialBody } from "@/model/system/solar-system";
import { composeSystemSeed } from "@/model/system/system-seed";
import type { SystemSociety } from "@/model/system/system-society";
import type { SystemStructure } from "@/model/system/system-structures";
import type { Faction, FactionAllegiance, FactionCategory, FactionHq, FactionOutpost } from "@/types/factions";
import type { OrganizationArchetypeDef } from "@/types/organizations";
import type {
  BurgBuilding,
  BurgManagerAssignment,
  BurgTeamInstance,
  DowntimeOrganizationBreakdown,
  DowntimeScale,
  OrgSubtreeRollup,
  SystemBuilding,
  SystemDowntimeState,
  SystemOrgAnchor,
  SystemOrganization
} from "@/types/pathfinder-downtime";
import { createRng, type Rng } from "@/utils/rng";

export interface SystemAnchorOption {
  value: string; // serialized "region|bodyId|regionId" or "node|nodeId"
  anchor: SystemOrgAnchor;
  nodeId: string;
  label: string;
  group: "region" | "node";
  isNonPlanetoid: boolean;
  population: number;
  cultureId?: string;
  polityId?: string;
}

export interface SystemOrganizationMetrics {
  breakdown: DowntimeOrganizationBreakdown;
  rollup: OrgSubtreeRollup;
}

/** Return the CelestialBody / Belt / Structure nodeId where an anchor's pin lives on the System chart and 3D orrery. */
export function resolveAnchorNodeId(anchor: SystemOrgAnchor): string {
  return anchor.kind === "region" ? anchor.bodyId : anchor.nodeId;
}

export function serializeSystemAnchor(anchor: SystemOrgAnchor): string {
  return anchor.kind === "region" ? `region|${anchor.bodyId}|${anchor.regionId}` : `node|${anchor.nodeId}`;
}

export function parseSystemAnchor(raw: string): SystemOrgAnchor | undefined {
  const parts = raw.split("|");
  if (parts[0] === "region" && parts[1] && parts[2]) {
    return { kind: "region", bodyId: parts[1], regionId: parts[2] };
  }
  if (parts[0] === "node" && parts[1]) {
    return { kind: "node", nodeId: parts[1] };
  }
  return undefined;
}

export function sameSystemAnchor(a: SystemOrgAnchor, b: SystemOrgAnchor): boolean {
  if (a.kind !== b.kind) return false;
  return a.kind === "region" && b.kind === "region"
    ? a.bodyId === b.bodyId && a.regionId === b.regionId
    : a.kind === "node" && b.kind === "node" && a.nodeId === b.nodeId;
}

/** Enumerate every valid Region and Node (including stations, belts, moons, and gas giants) in the system. */
export function collectSystemAnchorOptions(input: {
  society?: SystemSociety;
  bodies: readonly CelestialBody[];
  belts: readonly Belt[];
  structures: readonly SystemStructure[];
}): SystemAnchorOption[] {
  const { society, bodies, belts, structures } = input;
  const effectiveBodies = society?.effectiveBodies ?? bodies;
  const options: SystemAnchorOption[] = [];

  for (const body of effectiveBodies) {
    const bodySoc = society?.bodies[body.id];
    const regionMap = bodySoc?.regionMap;
    if (regionMap?.regions.length) {
      const regions = regionMap.regions
        .filter(r => r.terrain !== "sea" || r.population > 0)
        .sort((a, b) => b.population - a.population);
      for (const region of regions.slice(0, 12)) {
        const regionName = region.name || region.id;
        options.push({
          value: `region|${body.id}|${region.id}`,
          anchor: { kind: "region", bodyId: body.id, regionId: region.id },
          nodeId: body.id,
          label: `${body.name} · ${regionName}`,
          group: "region",
          isNonPlanetoid: false,
          population: region.population,
          cultureId: region.cultureId ?? bodySoc?.cultures[0]?.cultureId ?? society?.cultures[0]?.id,
          polityId: region.stateId ?? bodySoc?.polities[0]?.id
        });
      }
    }
    const isNonPlanetoid = !body.colonizable || body.archetype === "gas_giant" || !regionMap?.regions.length;
    options.push({
      value: `node|${body.id}`,
      anchor: { kind: "node", nodeId: body.id },
      nodeId: body.id,
      label: body.archetype === "gas_giant" ? `${body.name} (Gas Giant)` : body.name,
      group: "node",
      isNonPlanetoid,
      population: bodySoc?.population ?? 0,
      cultureId: bodySoc?.cultures?.[0]?.cultureId ?? society?.cultures?.[0]?.id,
      polityId: bodySoc?.polities?.[0]?.id
    });
  }

  for (const struct of structures) {
    const structSoc = society?.structures?.[struct.id];
    options.push({
      value: `node|${struct.id}`,
      anchor: { kind: "node", nodeId: struct.id },
      nodeId: struct.id,
      label: `${struct.name} (${struct.kind})`,
      group: "node",
      isNonPlanetoid: true,
      population: structSoc?.population ?? 0,
      cultureId:
        structSoc?.cultures?.[0]?.cultureId ?? structSoc?.polities?.[0]?.cultureId ?? society?.cultures?.[0]?.id,
      polityId: structSoc?.polities?.[0]?.id
    });
  }

  for (const belt of belts) {
    const beltSoc = society?.belts[belt.id];
    options.push({
      value: `node|${belt.id}`,
      anchor: { kind: "node", nodeId: belt.id },
      nodeId: belt.id,
      label: `${belt.name} (Belt)`,
      group: "node",
      isNonPlanetoid: true,
      population: beltSoc?.population ?? 0,
      cultureId: beltSoc?.polities?.[0]?.cultureId ?? society?.cultures?.[0]?.id,
      polityId: beltSoc?.polities?.[0]?.id
    });
  }

  return options;
}

export function describeSystemAnchor(
  anchor: SystemOrgAnchor,
  input: {
    society?: SystemSociety;
    bodies: readonly CelestialBody[];
    belts: readonly Belt[];
    structures: readonly SystemStructure[];
  }
): string {
  const effectiveBodies = input.society?.effectiveBodies ?? input.bodies;
  if (anchor.kind === "region") {
    const body = effectiveBodies.find(b => b.id === anchor.bodyId);
    const region = input.society?.bodies[anchor.bodyId]?.regionMap?.regions.find(r => r.id === anchor.regionId);
    if (body && region) return `${body.name} · ${region.name || region.id}`;
    return body?.name ?? anchor.regionId;
  }
  const body = effectiveBodies.find(b => b.id === anchor.nodeId);
  if (body) return body.name;
  const struct = input.structures.find(s => s.id === anchor.nodeId);
  if (struct) return struct.name;
  const belt = input.belts.find(b => b.id === anchor.nodeId);
  if (belt) return belt.name;
  return anchor.nodeId;
}

/** Collect all descendant org ids under `rootId` (cycle-safe). */
export function descendantOrgIds(organizations: readonly SystemOrganization[], rootId: string): Set<string> {
  const result = new Set<string>();
  const queue = [rootId];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const org of organizations) {
      if (org.removed || org.parentOrgId !== cur || result.has(org.id) || org.id === rootId) continue;
      result.add(org.id);
      queue.push(org.id);
    }
  }
  return result;
}

/** Compute 10x Pathfinder metrics and subtree HQ rollup for one system organization. */
export function systemOrganizationMetrics(state: SystemDowntimeState, orgId: string): SystemOrganizationMetrics {
  const activeOrgs = state.organizations.filter(org => !org.removed);
  const org = activeOrgs.find(item => item.id === orgId);
  if (!org) throw new Error(`System organization ${orgId} not found`);
  const scale = org.scale ?? 10;
  const breakdown = computeOrganizationBreakdown(activeOrgs, state.buildings, orgId, scale);
  const branchIds = descendantOrgIds(activeOrgs, orgId);
  const descendants = activeOrgs.filter(item => branchIds.has(item.id));
  const rollup = computeSubtreeRollup(
    org,
    descendants,
    item =>
      item.buildingIds.map(id => state.buildings.find(b => b.id === id)).filter((b): b is SystemBuilding => Boolean(b)),
    scale
  );
  return { breakdown, rollup };
}

function buildFacilityFromTemplate(
  buildings: readonly SystemBuilding[],
  templateId: string,
  anchor: SystemOrgAnchor,
  settingId: string | undefined,
  customName?: string
): SystemBuilding {
  const template = getPfBuilding(templateId) ?? PF_BUILDINGS_CATALOG.guildhall!;
  const building: SystemBuilding = {
    id: nextDowntimeId("sys-bld-", buildings),
    name: customName || buildingName(template.id, template.name, settingId),
    templateId: template.id,
    anchor,
    rooms: []
  };
  if (template.vehicleKind) {
    building.vehicle = {
      kind: template.vehicleKind,
      status: "docked",
      currentNodeId: resolveAnchorNodeId(anchor),
      ...(anchor.kind === "region" ? { currentRegionId: anchor.regionId } : {})
    };
  }
  for (const recipe of template.rooms) {
    for (let k = 0; k < recipe.count; k++) {
      building.rooms.push(createRoomInstance(building.rooms, recipe.roomId, recipe));
    }
  }
  return building;
}

interface SeedSpec {
  pfOrgId: string;
  pfBuildingId: string;
  category: FactionCategory;
  allegiance: FactionAllegiance;
  anchor: SystemAnchorOption;
  managerId: string;
  withBranch?: { anchor: SystemAnchorOption; pfOrgId: string; pfBuildingId?: string; vehicleTemplateId?: string };
}

interface AnchorPools {
  cradleRegion: SystemAnchorOption;
  secondaryRegions: SystemAnchorOption[];
  stationAnchors: SystemAnchorOption[];
  beltAnchors: SystemAnchorOption[];
  nonPlanetoids: SystemAnchorOption[];
  all: SystemAnchorOption[];
}

function buildAnchorPools(
  candidates: SystemAnchorOption[],
  society: SystemSociety,
  belts: readonly Belt[],
  structures: readonly SystemStructure[]
): AnchorPools {
  const regionCandidates = candidates.filter(c => c.group === "region").sort((a, b) => b.population - a.population);
  const nonPlanetoids = candidates.filter(c => c.isNonPlanetoid);
  const cradleRegion =
    regionCandidates.find(c => c.nodeId === society.cradleBodyId) ??
    regionCandidates[0] ??
    candidates.find(c => c.nodeId === society.cradleBodyId) ??
    candidates[0]!;
  const secondaryRegions = regionCandidates.filter(c => c.value !== cradleRegion.value && c.population > 0);
  const stationAnchors = nonPlanetoids.filter(c => structures.some(s => s.id === c.nodeId));
  const beltAnchors = nonPlanetoids.filter(c => belts.some(b => b.id === c.nodeId));
  return { cradleRegion, secondaryRegions, stationAnchors, beltAnchors, nonPlanetoids, all: candidates };
}

function pickSeedOrgAnchor(
  spec: ComposedOrgSeed,
  archetype: OrganizationArchetypeDef,
  pools: AnchorPools,
  usedValues: Set<string>
): SystemAnchorOption {
  const prefer = (list: SystemAnchorOption[]): SystemAnchorOption | undefined =>
    list.find(entry => !usedValues.has(entry.value));
  const isTag = spec.sources[0]?.startsWith("tag:") ?? false;
  const offworldArchetype =
    archetype.category === "underworld" ||
    archetype.id === "trade_league" ||
    archetype.id === "colonial_company" ||
    archetype.id === "research_institute";

  let chosen: SystemAnchorOption | undefined;
  if (spec.role === "branch") {
    chosen =
      prefer(pools.beltAnchors) ??
      prefer(pools.stationAnchors) ??
      prefer(pools.secondaryRegions) ??
      pools.beltAnchors[0] ??
      pools.stationAnchors[0] ??
      pools.secondaryRegions[0] ??
      pools.cradleRegion;
  } else if (isTag) {
    chosen =
      (offworldArchetype ? (prefer(pools.stationAnchors) ?? prefer(pools.beltAnchors)) : undefined) ??
      prefer(pools.secondaryRegions) ??
      prefer(pools.stationAnchors) ??
      prefer(pools.nonPlanetoids) ??
      pools.secondaryRegions[0] ??
      pools.stationAnchors[0] ??
      pools.cradleRegion;
  } else {
    chosen =
      (offworldArchetype ? (prefer(pools.stationAnchors) ?? prefer(pools.beltAnchors)) : undefined) ??
      (!usedValues.has(pools.cradleRegion.value) ? pools.cradleRegion : undefined) ??
      prefer(pools.stationAnchors) ??
      prefer(pools.secondaryRegions) ??
      pools.cradleRegion;
  }
  usedValues.add(chosen.value);
  return chosen;
}

function nextSeedOrgId(source: string, counters: { hookCount: number; tagCounts: Map<string, number> }): string {
  if (source.startsWith("hook:")) {
    counters.hookCount += 1;
    return `sys-org-hook-${counters.hookCount}`;
  }
  const tagId = source.startsWith("tag:") ? source.slice(4) : source;
  const count = (counters.tagCounts.get(tagId) ?? 0) + 1;
  counters.tagCounts.set(tagId, count);
  return `sys-org-tag-${tagId}-${count}`;
}

function formatPatternName(
  archetype: OrganizationArchetypeDef,
  settingId: string | undefined,
  locWord: string,
  rng: Rng,
  sciFi: boolean
): string {
  if (archetype.namePatterns?.length) {
    const pattern = archetype.namePatterns[Math.floor(rng.next() * archetype.namePatterns.length)]!;
    const terms = resolveTerms(settingId);
    const category = terms.factionCategories[archetype.category] ?? archetype.category;
    const base = locWord.trim() || archetype.name;
    const tokens: Record<string, string> = {
      name: base,
      prefix: base.split(/\s+/)[0] ?? base,
      suffix: category,
      archetype: archetype.name,
      category
    };
    const rendered = pattern.replace(/\{(\w+)\}/g, (_match, key: string) => tokens[key] ?? key).trim();
    if (rendered) return rendered;
  }
  return generateFactionName(archetype.category, archetype.id, 0, locWord, undefined, rng, sciFi);
}

function withFixedBuildingId(building: SystemBuilding, id: string): SystemBuilding {
  return { ...building, id };
}

function buildSeededSystemOrganizations(input: {
  seed: string;
  settingId?: string;
  sciFi: boolean;
  pools: AnchorPools;
  composedOrgs: readonly ComposedOrgSeed[];
}): SystemDowntimeState {
  const { seed, settingId, sciFi, pools, composedOrgs } = input;
  const organizations: SystemOrganization[] = [];
  const buildings: SystemBuilding[] = [];
  const usedAnchorValues = new Set<string>();
  const counters = { hookCount: 0, tagCounts: new Map<string, number>() };
  let firstPrimaryId: string | undefined;

  for (let i = 0; i < composedOrgs.length; i++) {
    const spec = composedOrgs[i]!;
    const archetype =
      resolveOrganizationArchetype(spec.archetypeId, settingId) ??
      resolveOrganizationArchetypeDisplay(spec.archetypeId, settingId);
    if (!archetype) continue;

    const pkg =
      resolveOrganizationPackage(spec.packageId ?? archetype.startingPackageId, settingId) ??
      resolveOrganizationPackage(archetype.startingPackageId, settingId);
    const leadSource = spec.sources[0] ?? "hook:seed";
    const orgId = nextSeedOrgId(leadSource, counters);
    const rng = createRng(`${seed}/system-org/${orgId}`);
    const anchorOpt = pickSeedOrgAnchor(spec, archetype, pools, usedAnchorValues);

    const orgBuildings: SystemBuilding[] = [];
    if (spec.buildingTypeId) {
      orgBuildings.push(
        withFixedBuildingId(
          buildFacilityFromTemplate([], spec.buildingTypeId, anchorOpt.anchor, settingId),
          `${orgId}-bld-1`
        )
      );
    } else if (pkg?.buildings?.length) {
      const created = createPackageBuildings(pkg);
      for (let k = 0; k < created.length; k++) {
        const bld = created[k]!;
        const tmpl = bld.templateId ? getPfBuilding(bld.templateId) : undefined;
        const localizedName = bld.templateId ? buildingName(bld.templateId, bld.name, settingId) : bld.name;
        const nextBld: SystemBuilding = {
          id: `${orgId}-bld-${k + 1}`,
          name: localizedName,
          ...(bld.templateId ? { templateId: bld.templateId } : {}),
          anchor: anchorOpt.anchor,
          rooms: bld.rooms,
          roomsSeeded: bld.roomsSeeded,
          ...(tmpl?.vehicleKind
            ? {
                vehicle: {
                  kind: tmpl.vehicleKind,
                  status: "docked" as const,
                  currentNodeId: resolveAnchorNodeId(anchorOpt.anchor),
                  ...(anchorOpt.anchor.kind === "region" ? { currentRegionId: anchorOpt.anchor.regionId } : {})
                }
              }
            : {})
        };
        orgBuildings.push(nextBld);
      }
    }
    if (spec.vehicleTemplateId && !orgBuildings.some(b => b.templateId === spec.vehicleTemplateId)) {
      orgBuildings.push(
        withFixedBuildingId(
          buildFacilityFromTemplate([], spec.vehicleTemplateId, anchorOpt.anchor, settingId),
          `${orgId}-veh-1`
        )
      );
    }
    if (orgBuildings.length === 0) {
      orgBuildings.push(
        withFixedBuildingId(buildFacilityFromTemplate([], "guildhall", anchorOpt.anchor, settingId), `${orgId}-bld-1`)
      );
    }
    for (const bld of orgBuildings) buildings.push(bld);

    const teams = createPackageTeams(pkg);
    const locWord = anchorOpt.label.split(" (")[0]?.split(" · ").pop() ?? anchorOpt.label.split(" · ")[0] ?? "";
    const isBranch = spec.role === "branch" && Boolean(firstPrimaryId);
    const name =
      spec.nameHint ??
      (isBranch
        ? `${locWord || archetype.name} ${organizationName(pkg?.id ?? archetype.id, archetype.name, settingId)}`
        : formatPatternName(archetype, settingId, locWord, rng, sciFi));
    const color = getFactionColor(i + 1, archetype.category);
    const primaryBuilding = orgBuildings[0]!;
    const hqCost = buildingCreateCost(primaryBuilding, 10);

    if (!isBranch && !firstPrimaryId) firstPrimaryId = orgId;

    organizations.push({
      id: orgId,
      name,
      templateId: pkg?.id ?? archetype.startingPackageId,
      scale: 10,
      anchor: anchorOpt.anchor,
      ...(isBranch && firstPrimaryId ? { parentOrgId: firstPrimaryId, remitPercent: 25 } : {}),
      color,
      icon: archetype.markerIcon ?? archetype.icon ?? "⚔️",
      allegiance: archetype.defaultAllegiance,
      patronPolityId: anchorOpt.polityId,
      alignment: archetype.defaultAlignment,
      teams,
      buildingIds: orgBuildings.map(b => b.id),
      ...(spec.managerId ? { managers: [{ id: "m1", managerId: spec.managerId, active: true }] } : {}),
      treasury: {
        gp: Math.round(hqCost.gp * 0.25 + rng.next() * 800),
        goods: Math.round(2 + rng.next() * 4),
        influence: Math.round(2 + rng.next() * 4),
        labor: Math.round(2 + rng.next() * 4),
        magic: archetype.category === "adventuring" || archetype.category === "religious" ? 3 : 0
      },
      lock: false,
      relations: {}
    });
  }

  return { organizations, buildings };
}

/** Deterministically seed 10x System Pathfinder Organizations across Regions and Non-Planetoids. */
export function generateSystemOrganizations(input: {
  systemSeed: string;
  societySeed?: string;
  society: SystemSociety;
  belts: readonly Belt[];
  structures: readonly SystemStructure[];
  systemHook?: string;
  worldTags?: readonly string[];
  isSolPreset?: boolean;
}): SystemDowntimeState {
  const { systemSeed, societySeed, society, belts, structures, systemHook, worldTags, isSolPreset } = input;
  const candidates = collectSystemAnchorOptions({
    society,
    bodies: society.effectiveBodies,
    belts,
    structures
  });
  if (!candidates.length) return { organizations: [], buildings: [] };

  const settingId = society.settingId;
  const sciFi = getSettingPack(settingId).sciFi;
  const pools = buildAnchorPools(candidates, society, belts, structures);
  const seed = societySeed ?? systemSeed;

  if (!isSolPreset && (systemHook || worldTags?.length)) {
    const composed = composeSystemSeed(systemHook, worldTags);
    if (composed.orgs.length > 0) {
      return buildSeededSystemOrganizations({
        seed,
        settingId,
        sciFi,
        pools,
        composedOrgs: composed.orgs
      });
    }
  }

  const { cradleRegion, secondaryRegions, stationAnchors, beltAnchors, nonPlanetoids } = pools;
  const secondaryRegion =
    secondaryRegions[0] ?? nonPlanetoids[0] ?? candidates.find(c => c.value !== cradleRegion.value) ?? cradleRegion;
  const stationAnchor = stationAnchors[0];
  const beltAnchor = beltAnchors[0];
  const otherNonPlanetoid = nonPlanetoids.find(c => c.value !== stationAnchor?.value && c.value !== beltAnchor?.value);

  const specs: SeedSpec[] = [
    {
      pfOrgId: "artisans_guild",
      pfBuildingId: "guildhall",
      category: "commercial",
      allegiance: "chartered",
      anchor: stationAnchor ?? cradleRegion,
      managerId: "guildmaster_artisans",
      withBranch:
        secondaryRegion.value !== (stationAnchor ?? cradleRegion).value
          ? {
              anchor: secondaryRegion,
              pfOrgId: "caravan_crew",
              pfBuildingId: "trade_shop",
              vehicleTemplateId: sciFi ? "sailing_ship" : "wagon"
            }
          : undefined
    },
    {
      pfOrgId: "mercenary_company",
      pfBuildingId: "barracks",
      category: "martial",
      allegiance: "autonomous",
      anchor: cradleRegion,
      managerId: "lieutenant",
      withBranch: otherNonPlanetoid
        ? { anchor: otherNonPlanetoid, pfOrgId: "bounty_hunters", pfBuildingId: "watchtower" }
        : undefined
    }
  ];

  if (beltAnchor || nonPlanetoids.length > 0) {
    specs.push({
      pfOrgId: "thieves_guild",
      pfBuildingId: "black_market",
      category: "underworld",
      allegiance: "clandestine",
      anchor: beltAnchor ?? secondaryRegion,
      managerId: "guildmaster_thieves",
      withBranch:
        stationAnchor && beltAnchor
          ? { anchor: stationAnchor, pfOrgId: "ship_crew", vehicleTemplateId: "sailing_ship" }
          : undefined
    });
  }

  if (settingId === "verse" || settingId === "grimdark" || society.regime === "shattered") {
    specs.push({
      pfOrgId: "cabal",
      pfBuildingId: "casters_tower",
      category: "adventuring",
      allegiance: "chartered",
      anchor: cradleRegion,
      managerId: "headmaster"
    });
  }

  const organizations: SystemOrganization[] = [];
  const buildings: SystemBuilding[] = [];

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i]!;
    const template = getPfOrganization(spec.pfOrgId);
    if (!template) continue;
    const rng = createRng(`${seed}/system-org/${i + 1}`);
    const archType =
      spec.category === "commercial"
        ? "merchant_consortium"
        : spec.category === "underworld"
          ? "shadow_syndicate"
          : spec.category === "martial"
            ? "mercenary_company"
            : "arcane_college";
    const arch = getFactionArchetype(archType);
    const hqBuilding = buildFacilityFromTemplate(buildings, spec.pfBuildingId, spec.anchor.anchor, settingId);
    buildings.push(hqBuilding);

    const teams: BurgTeamInstance[] = [];
    for (const recipe of template.teams) {
      if (!getPfTeam(recipe.teamId)) continue;
      for (let k = 0; k < recipe.count; k++) teams.push(createTeamInstance(teams, recipe.teamId));
    }

    const hqId = nextDowntimeId("sys-org-", organizations);
    const hqName = generateFactionName(
      spec.category,
      archType,
      0,
      spec.anchor.label.split(" · ")[0] ?? "",
      undefined,
      rng,
      sciFi
    );
    const color = getFactionColor(i + 1, spec.category);
    const hqCost = buildingCreateCost(hqBuilding, 10);

    organizations.push({
      id: hqId,
      name: hqName,
      templateId: template.id,
      scale: 10,
      anchor: spec.anchor.anchor,
      color,
      icon: arch?.markerIcon ?? "⚔️",
      allegiance: spec.allegiance,
      patronPolityId: spec.anchor.polityId,
      alignment: arch?.defaultAlignment ?? "neutral",
      teams,
      buildingIds: [hqBuilding.id],
      managers: [{ id: "m1", managerId: spec.managerId, active: true }],
      treasury: {
        gp: Math.round(hqCost.gp * 0.25 + rng.next() * 800),
        goods: Math.round(2 + rng.next() * 4),
        influence: Math.round(2 + rng.next() * 4),
        labor: Math.round(2 + rng.next() * 4),
        magic: spec.category === "adventuring" ? 3 : 0
      },
      relations: {}
    });

    if (spec.withBranch) {
      const br = spec.withBranch;
      const brTemplate = getPfOrganization(br.pfOrgId);
      if (!brTemplate) continue;
      const branchBuildingIds: string[] = [];
      if (br.pfBuildingId) {
        const fac = buildFacilityFromTemplate(buildings, br.pfBuildingId, br.anchor.anchor, settingId);
        buildings.push(fac);
        branchBuildingIds.push(fac.id);
      }
      if (br.vehicleTemplateId) {
        const veh = buildFacilityFromTemplate(buildings, br.vehicleTemplateId, br.anchor.anchor, settingId);
        buildings.push(veh);
        branchBuildingIds.push(veh.id);
      }
      const brTeams: BurgTeamInstance[] = [];
      for (const recipe of brTemplate.teams) {
        if (!getPfTeam(recipe.teamId)) continue;
        for (let k = 0; k < recipe.count; k++) brTeams.push(createTeamInstance(brTeams, recipe.teamId));
      }
      const brId = nextDowntimeId("sys-org-", organizations);
      const shortLoc = br.anchor.label.split(" (")[0]?.split(" · ").pop() ?? br.anchor.label;
      organizations.push({
        id: brId,
        name: `${hqName.split(" ").slice(0, 2).join(" ")} — ${shortLoc} ${organizationName(brTemplate.id, brTemplate.name, settingId)}`,
        templateId: brTemplate.id,
        scale: 10,
        anchor: br.anchor.anchor,
        parentOrgId: hqId,
        color,
        icon: arch?.markerIcon ?? "◆",
        allegiance: spec.allegiance,
        patronPolityId: br.anchor.polityId,
        alignment: arch?.defaultAlignment ?? "neutral",
        teams: brTeams,
        buildingIds: branchBuildingIds,
        remitPercent: 25,
        relations: {}
      });
    }
  }

  return { organizations, buildings };
}

export interface SectorSiteTeamTarget {
  key: string;
  teamId: string;
  name: string;
  targetCapital: BurgTeamInstance["targetCapital"];
  private?: boolean;
  customName?: string;
  sizePeople: number;
  unitSize: number;
  totalStaff: number;
}

export interface SectorOrgSplitRow {
  anchor: SystemOrgAnchor;
  teamStaff: Record<string, number>;
  buildingIds: string[];
}

export interface SectorOrgSplitValidation {
  valid: boolean;
  errors: string[];
  teamSummary: { key: string; name: string; allocated: number; required: number; delta: number }[];
  buildingSummary: { assignedCount: number; requiredCount: number; duplicates: string[]; missing: string[] };
  computedShares: number[];
}

/** Resolve the primary region (or node fallback) on the system's Main World. */
export function resolveMainWorldAnchor(input: {
  homeworldId: string;
  society?: {
    cradleBodyId?: string;
    bodies: Record<string, { regionMap?: { regions: readonly { id: string; terrain: string; population: number }[] } }>;
  };
}): SystemOrgAnchor {
  const mainWorldId = input.society?.cradleBodyId ?? input.homeworldId;
  const regions = input.society?.bodies[mainWorldId]?.regionMap?.regions ?? [];
  const populated = regions
    .filter(r => r.terrain !== "sea" || r.population > 0)
    .sort((a, b) => b.population - a.population);
  if (populated.length) return { kind: "region", bodyId: mainWorldId, regionId: populated[0].id };
  return { kind: "node", nodeId: mainWorldId };
}

/** Return the active HQ or outpost node of a Sector Organization in `burgId`, preferring HQ. */
export function sectorSiteForBurg(
  faction: Faction,
  burgId: number
): { node: FactionHq | FactionOutpost; isHq: boolean } | undefined {
  if (!faction?.i || faction.removed || !burgId) return undefined;
  if (faction.hq && !faction.hq.pillaged && faction.hq.burgId === burgId) {
    return { node: faction.hq, isHq: true };
  }
  const op = (faction.outposts ?? []).find(entry => !entry.pillaged && entry.burgId === burgId);
  return op ? { node: op, isHq: false } : undefined;
}

/** Extract exact per-team manpower targets from a Sector Organization site at `scale`. */
export function sectorSiteTeamTargets(node: FactionHq | FactionOutpost, scale: DowntimeScale): SectorSiteTeamTarget[] {
  const targets: SectorSiteTeamTarget[] = [];
  for (let i = 0; i < (node.teams ?? []).length; i++) {
    const team = node.teams![i]!;
    const def = getPfTeam(team.teamId);
    if (!def) continue;
    const unitSize = def.sizePeople * scale;
    const totalStaff = Math.round(unitSize * (team.count ?? 1));
    targets.push({
      key: team.id || `t${i + 1}`,
      teamId: team.teamId,
      name: team.customName?.trim() || def.name,
      targetCapital: team.targetCapital,
      ...(team.private ? { private: true } : {}),
      ...(team.customName ? { customName: team.customName } : {}),
      sizePeople: def.sizePeople,
      unitSize,
      totalStaff
    });
  }
  return targets;
}

function cloneSectorBuildings(
  factionId: number,
  sourceBuildings: readonly BurgBuilding[],
  anchor: SystemOrgAnchor
): SystemBuilding[] {
  return sourceBuildings.map((b, idx) => ({
    ...structuredClone(b),
    id: `sec-bld-${factionId}-${idx + 1}`,
    anchor
  }));
}

function collectNodeManagers(node: FactionHq | FactionOutpost): BurgManagerAssignment[] {
  const list: BurgManagerAssignment[] = [...(node.managers ?? [])];
  for (const b of nodeBuildings(node)) {
    for (const m of b.managers ?? []) {
      if (!list.some(existing => existing.id === m.id)) list.push(m);
    }
  }
  return structuredClone(list);
}

/** Purely compute each location's percentage share from manpower and buildings, summing to 100. */
export function computeSplitShares(rows: readonly { staff: number; buildingCount: number }[]): number[] {
  if (!rows.length) return [];
  const totalStaff = rows.reduce((sum, r) => sum + Math.max(0, r.staff), 0);
  const totalBuildings = rows.reduce((sum, r) => sum + Math.max(0, r.buildingCount), 0);
  const rawShares = rows.map(row => {
    const s = Math.max(0, row.staff);
    const b = Math.max(0, row.buildingCount);
    if (totalStaff > 0 && totalBuildings > 0) return 0.5 * (s / totalStaff) + 0.5 * (b / totalBuildings);
    if (totalStaff > 0) return s / totalStaff;
    if (totalBuildings > 0) return b / totalBuildings;
    return 1 / rows.length;
  });
  const rounded = rawShares.map(w => Math.round(w * 1000) / 10);
  const sum = rounded.reduce((a, b) => a + b, 0);
  const diff = Math.round((100 - sum) * 10) / 10;
  if (diff !== 0) {
    let maxIdx = 0;
    for (let i = 1; i < rounded.length; i++) {
      if (rounded[i] > rounded[maxIdx]) maxIdx = i;
    }
    rounded[maxIdx] = Math.max(0, Math.round((rounded[maxIdx] + diff) * 10) / 10);
  }
  return rounded;
}

/** Validate a proposed split across system locations against exact manpower and building totals. */
export function validateSectorOrgSplit(
  targets: readonly SectorSiteTeamTarget[],
  sectorBuildings: readonly { id: string; name: string }[],
  rows: readonly SectorOrgSplitRow[]
): SectorOrgSplitValidation {
  const errors: string[] = [];
  if (!rows.length) errors.push("At least one location is required.");

  const allocatedByTeam = new Map<string, number>();
  for (const t of targets) allocatedByTeam.set(t.key, 0);

  const seenBuildings = new Map<string, number>();
  const rowStats: { staff: number; buildingCount: number }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    let rowStaff = 0;
    for (const target of targets) {
      const val = row.teamStaff[target.key] ?? 0;
      if (!Number.isFinite(val) || val < 0) {
        errors.push(`Row ${i + 1} (${target.name}): manpower cannot be negative.`);
      } else {
        rowStaff += val;
        allocatedByTeam.set(target.key, (allocatedByTeam.get(target.key) ?? 0) + val);
      }
    }
    for (const bid of row.buildingIds) {
      seenBuildings.set(bid, (seenBuildings.get(bid) ?? 0) + 1);
    }
    if (rows.length > 1 && rowStaff === 0 && row.buildingIds.length === 0) {
      errors.push(`Location ${i + 1} has no manpower and no assigned buildings.`);
    }
    rowStats.push({ staff: rowStaff, buildingCount: row.buildingIds.length });
  }

  const teamSummary = targets.map(target => {
    const allocated = Math.round(allocatedByTeam.get(target.key) ?? 0);
    const required = target.totalStaff;
    const delta = allocated - required;
    if (delta !== 0) {
      errors.push(
        delta > 0
          ? `${target.name}: ${delta} staff over allocated (${allocated} / ${required}).`
          : `${target.name}: ${-delta} staff unallocated (${allocated} / ${required}).`
      );
    }
    return { key: target.key, name: target.name, allocated, required, delta };
  });

  const duplicates = [...seenBuildings.entries()]
    .filter(([, count]) => count > 1)
    .map(([id]) => sectorBuildings.find(b => b.id === id)?.name ?? id);
  if (duplicates.length) errors.push(`Duplicate building assignment: ${duplicates.join(", ")}.`);

  const missing = sectorBuildings.filter(b => !seenBuildings.has(b.id)).map(b => b.name || b.id);
  if (missing.length) errors.push(`Unassigned buildings: ${missing.join(", ")}.`);

  const computedShares = computeSplitShares(rowStats);
  return {
    valid: errors.length === 0,
    errors,
    teamSummary,
    buildingSummary: {
      assignedCount: seenBuildings.size,
      requiredCount: sectorBuildings.length,
      duplicates,
      missing
    },
    computedShares
  };
}

/** Populate one full-scale Main World entry per Sector Org HQ/outpost at `burgId` and sync unlocked mirrors. */
export function reconcileSectorOrgsForSystem(
  state: SystemDowntimeState,
  input: {
    burgId: number;
    sectorFactions: readonly Faction[];
    mainWorldAnchor: SystemOrgAnchor;
    patronPolityId?: string;
    settingId?: string;
  }
): SystemDowntimeState {
  const { burgId, sectorFactions, mainWorldAnchor, patronPolityId } = input;
  const activeSites = new Map<number, { faction: Faction; node: FactionHq | FactionOutpost }>();
  for (const faction of sectorFactions) {
    const site = sectorSiteForBurg(faction, burgId);
    if (site) {
      if (typeof pack !== "undefined" && (!site.node.teams || !site.node.buildings)) {
        syncFactionState(faction);
      }
      activeSites.set(faction.i, { faction, node: site.node });
    }
  }

  const nextOrgs = [...state.organizations];
  let nextBuildings = [...state.buildings];
  const dropUnusedBuildings = (ids: readonly string[], keepOrgs: readonly SystemOrganization[]) => {
    const referenced = new Set(keepOrgs.flatMap(o => o.buildingIds));
    const dropSet = new Set(ids.filter(id => !referenced.has(id)));
    if (dropSet.size) nextBuildings = nextBuildings.filter(b => !dropSet.has(b.id));
  };

  // Remove unlocked unsplit mirrors whose Sector Org left or was pillaged at this burgId
  for (let i = nextOrgs.length - 1; i >= 0; i--) {
    const org = nextOrgs[i]!;
    if (org.sectorFactionId === undefined || org.lock || org.removed) continue;
    const groupSize = nextOrgs.filter(o => o.sectorFactionId === org.sectorFactionId && !o.removed).length;
    if (groupSize === 1 && !activeSites.has(org.sectorFactionId)) {
      const removedIds = org.buildingIds;
      nextOrgs.splice(i, 1);
      dropUnusedBuildings(removedIds, nextOrgs);
    }
  }

  for (const [factionId, { faction, node }] of activeSites) {
    const matches = nextOrgs.filter(o => o.sectorFactionId === factionId);
    const activeMatches = matches.filter(o => !o.removed);
    if (matches.length > 0 && activeMatches.length === 0) continue; // respect explicit removal tombstone

    const scale = normalizeFactionScale(faction.scale) ?? defaultFactionScale();
    const clonedBlds = cloneSectorBuildings(factionId, nodeBuildings(node), mainWorldAnchor);
    const clonedTeams: BurgTeamInstance[] = structuredClone(node.teams ?? []);
    const clonedManagers = collectNodeManagers(node);

    if (activeMatches.length === 0) {
      const id = nextOrgs.some(o => o.id === `sec-org-${factionId}`)
        ? nextDowntimeId("sec-org-", nextOrgs)
        : `sec-org-${factionId}`;
      nextBuildings.push(...clonedBlds);
      nextOrgs.push({
        id,
        name: faction.name,
        scale,
        anchor: mainWorldAnchor,
        sectorFactionId: factionId,
        sectorShare: 100,
        color: faction.color,
        icon: faction.icon || "⚔️",
        allegiance: faction.allegiance,
        patronPolityId,
        alignment: faction.alignment,
        teams: clonedTeams,
        buildingIds: clonedBlds.map(b => b.id),
        managers: clonedManagers,
        ...(faction.note ? { note: faction.note } : {}),
        lock: false
      });
    } else if (activeMatches.length === 1 && !activeMatches[0]!.lock) {
      const target = activeMatches[0]!;
      const idx = nextOrgs.indexOf(target);
      const oldBuildingIds = target.buildingIds;
      const anchor = target.anchor;
      const reAnchored = clonedBlds.map(b => ({ ...b, anchor }));
      nextBuildings = nextBuildings.filter(b => !oldBuildingIds.includes(b.id));
      nextBuildings.push(...reAnchored);
      nextOrgs[idx] = {
        ...target,
        name: faction.name,
        scale,
        sectorShare: 100,
        color: faction.color,
        icon: faction.icon || "⚔️",
        allegiance: faction.allegiance,
        alignment: faction.alignment,
        teams: clonedTeams,
        buildingIds: reAnchored.map(b => b.id),
        managers: clonedManagers,
        ...(faction.note ? { note: faction.note } : {})
      };
    }
  }

  return {
    ...state,
    organizations: nextOrgs,
    buildings: nextBuildings
  };
}

/** Apply a validated multi-location split for a Sector Organization in `state`. */
export function applySectorOrgSplit(
  state: SystemDowntimeState,
  input: {
    faction: Faction;
    node: FactionHq | FactionOutpost;
    scale: DowntimeScale;
    rows: readonly SectorOrgSplitRow[];
    patronPolityId?: string;
    settingId?: string;
  }
): SystemDowntimeState {
  const { faction, node, scale, rows, patronPolityId } = input;
  const targets = sectorSiteTeamTargets(node, scale);
  const srcBuildings = nodeBuildings(node);
  const secBuildingRefs = srcBuildings.map((b, idx) => ({
    src: b,
    sysId: `sec-bld-${faction.i}-${idx + 1}`,
    name: b.name
  }));
  const validation = validateSectorOrgSplit(
    targets,
    secBuildingRefs.map(r => ({ id: r.sysId, name: r.name })),
    rows
  );
  if (!validation.valid) {
    throw new Error(validation.errors[0] ?? "Invalid sector organization split.");
  }

  const remainingOrgs = state.organizations.filter(o => o.sectorFactionId !== faction.i);
  const oldOwnedIds = new Set(
    state.organizations.filter(o => o.sectorFactionId === faction.i).flatMap(o => o.buildingIds)
  );
  const nextBuildings = state.buildings.filter(b => !oldOwnedIds.has(b.id));

  const rootId = remainingOrgs.some(o => o.id === `sec-org-${faction.i}`)
    ? nextDowntimeId("sec-org-", remainingOrgs)
    : `sec-org-${faction.i}`;
  const managers = collectNodeManagers(node);
  const newOrgs: SystemOrganization[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const sliceId = i === 0 ? rootId : nextDowntimeId(`sec-org-${faction.i}-`, [...remainingOrgs, ...newOrgs]);
    const teams: BurgTeamInstance[] = [];
    for (const target of targets) {
      const staff = row.teamStaff[target.key] ?? 0;
      if (staff <= 0) continue;
      const count = Math.round((staff / Math.max(1, target.unitSize)) * 10000) / 10000;
      teams.push({
        id: nextDowntimeId("t", teams),
        teamId: target.teamId,
        targetCapital: target.targetCapital,
        count,
        ...(target.private ? { private: true } : {}),
        ...(target.customName ? { customName: target.customName } : {})
      });
    }

    const sliceBuildingIds: string[] = [];
    for (const bid of row.buildingIds) {
      const ref = secBuildingRefs.find(r => r.sysId === bid || r.src.id === bid);
      if (!ref) continue;
      nextBuildings.push({
        ...structuredClone(ref.src),
        id: ref.sysId,
        anchor: row.anchor
      });
      sliceBuildingIds.push(ref.sysId);
    }

    newOrgs.push({
      id: sliceId,
      name: faction.name,
      scale,
      anchor: row.anchor,
      ...(i > 0 ? { parentOrgId: rootId } : {}),
      sectorFactionId: faction.i,
      sectorShare: validation.computedShares[i] ?? 0,
      color: faction.color,
      icon: faction.icon || "⚔️",
      allegiance: faction.allegiance,
      patronPolityId,
      alignment: faction.alignment,
      teams,
      buildingIds: sliceBuildingIds,
      ...(i === 0 ? { managers } : {}),
      ...(faction.note ? { note: faction.note } : {}),
      lock: rows.length > 1
    });
  }

  return {
    ...state,
    organizations: [...remainingOrgs, ...newOrgs],
    buildings: nextBuildings
  };
}

/** Collapse all split slices for `faction.i` back into one unlocked Main World entry. */
export function remergeSectorOrgSplit(
  state: SystemDowntimeState,
  input: {
    faction: Faction;
    node: FactionHq | FactionOutpost;
    mainWorldAnchor: SystemOrgAnchor;
    patronPolityId?: string;
    settingId?: string;
  }
): SystemDowntimeState {
  const { faction, node, mainWorldAnchor, patronPolityId } = input;
  const oldOwnedIds = new Set(
    state.organizations.filter(o => o.sectorFactionId === faction.i).flatMap(o => o.buildingIds)
  );
  const nextBuildings = state.buildings.filter(b => !oldOwnedIds.has(b.id));
  const remainingOrgs = state.organizations.filter(o => o.sectorFactionId !== faction.i);
  const scale = normalizeFactionScale(faction.scale) ?? defaultFactionScale();
  const clonedBlds = cloneSectorBuildings(faction.i, nodeBuildings(node), mainWorldAnchor);
  nextBuildings.push(...clonedBlds);

  const rootId = remainingOrgs.some(o => o.id === `sec-org-${faction.i}`)
    ? nextDowntimeId("sec-org-", remainingOrgs)
    : `sec-org-${faction.i}`;

  const merged: SystemOrganization = {
    id: rootId,
    name: faction.name,
    scale,
    anchor: mainWorldAnchor,
    sectorFactionId: faction.i,
    sectorShare: 100,
    color: faction.color,
    icon: faction.icon || "⚔️",
    allegiance: faction.allegiance,
    patronPolityId,
    alignment: faction.alignment,
    teams: structuredClone(node.teams ?? []),
    buildingIds: clonedBlds.map(b => b.id),
    managers: collectNodeManagers(node),
    ...(faction.note ? { note: faction.note } : {}),
    lock: false
  };

  return {
    ...state,
    organizations: [...remainingOrgs, merged],
    buildings: nextBuildings
  };
}

/** Remove an org; if it is one of multiple split slices for a Sector Org, merge its manpower & buildings back onto Main World. */
export function removeSystemOrgSlice(
  state: SystemDowntimeState,
  orgId: string,
  mainWorldAnchor: SystemOrgAnchor
): SystemDowntimeState {
  const target = state.organizations.find(o => o.id === orgId && !o.removed);
  if (!target) return state;

  const siblings =
    target.sectorFactionId !== undefined
      ? state.organizations.filter(
          o => !o.removed && o.sectorFactionId === target.sectorFactionId && o.id !== target.id
        )
      : [];

  if (target.sectorFactionId !== undefined && siblings.length > 0) {
    const mainBodyId = resolveAnchorNodeId(mainWorldAnchor);
    const recipient =
      siblings.find(s => sameSystemAnchor(s.anchor, mainWorldAnchor)) ??
      siblings.find(s => resolveAnchorNodeId(s.anchor) === mainBodyId) ??
      siblings.find(s => !s.parentOrgId) ??
      siblings[0]!;

    const mergedTeams = structuredClone(recipient.teams);
    for (const tm of target.teams) {
      const existing = mergedTeams.find(
        entry =>
          entry.teamId === tm.teamId &&
          entry.targetCapital === tm.targetCapital &&
          Boolean(entry.private) === Boolean(tm.private)
      );
      if (existing) {
        existing.count = Math.round(((existing.count ?? 1) + (tm.count ?? 1)) * 10000) / 10000;
      } else {
        mergedTeams.push({ ...structuredClone(tm), id: nextDowntimeId("t", mergedTeams) });
      }
    }

    const mergedBuildingIds = [...recipient.buildingIds];
    const targetBuildingSet = new Set(target.buildingIds);
    for (const bid of target.buildingIds) {
      if (!mergedBuildingIds.includes(bid)) mergedBuildingIds.push(bid);
    }

    const mergedManagers = [...(recipient.managers ?? [])];
    for (const mgr of target.managers ?? []) {
      if (!mergedManagers.some(m => m.id === mgr.id)) mergedManagers.push(structuredClone(mgr));
    }

    const nextBuildings = state.buildings.map(b =>
      targetBuildingSet.has(b.id) ? { ...b, anchor: recipient.anchor } : b
    );

    const remainingOrgs = state.organizations
      .filter(o => o.id !== target.id)
      .map(o => {
        if (o.id === recipient.id) {
          return {
            ...o,
            ...(siblings.length === 1 || !o.parentOrgId || o.parentOrgId === target.id
              ? { parentOrgId: undefined }
              : {}),
            ...(siblings.length === 1 && sameSystemAnchor(o.anchor, mainWorldAnchor) ? { lock: false } : {}),
            teams: mergedTeams,
            buildingIds: mergedBuildingIds,
            managers: mergedManagers
          };
        }
        return o.parentOrgId === target.id ? { ...o, parentOrgId: recipient.id } : o;
      });

    // Recompute shares strictly from manpower & buildings across all remaining active siblings
    const activeGroup = remainingOrgs.filter(o => !o.removed && o.sectorFactionId === target.sectorFactionId);
    const groupScale = recipient.scale ?? 10;
    const shareStats = activeGroup.map(org => {
      const staff = org.teams.reduce((sum, tm) => {
        const def = getPfTeam(tm.teamId);
        return sum + (def ? def.sizePeople * (org.scale ?? groupScale) * (tm.count ?? 1) : 0);
      }, 0);
      return { staff, buildingCount: org.buildingIds.length };
    });
    const shares = computeSplitShares(shareStats);
    const shareById = new Map(activeGroup.map((org, idx) => [org.id, shares[idx] ?? 100]));

    return {
      ...state,
      buildings: nextBuildings,
      organizations: remainingOrgs.map(o => (shareById.has(o.id) ? { ...o, sectorShare: shareById.get(o.id)! } : o))
    };
  }

  return {
    ...state,
    organizations: state.organizations.map(o =>
      o.id === orgId
        ? { ...o, removed: true, lock: true }
        : o.parentOrgId === orgId
          ? { ...o, parentOrgId: undefined }
          : o
    )
  };
}

/** Check whether the total manpower & buildings of split entries in `state` match the Sector site. */
export function sectorOrgAllocationStatus(
  state: SystemDowntimeState,
  faction: Faction,
  node: FactionHq | FactionOutpost
): {
  valid: boolean;
  allocatedStaff: number;
  requiredStaff: number;
  allocatedBuildings: number;
  requiredBuildings: number;
} {
  const scale = normalizeFactionScale(faction.scale) ?? defaultFactionScale();
  const group = state.organizations.filter(o => !o.removed && o.sectorFactionId === faction.i);
  const targets = sectorSiteTeamTargets(node, scale);
  const requiredStaff = targets.reduce((sum, t) => sum + t.totalStaff, 0);
  const requiredBuildings = nodeBuildings(node).length;

  let allocatedStaff = 0;
  const seenBlds = new Set<string>();
  for (const org of group) {
    const orgScale = org.scale ?? scale;
    for (const tm of org.teams) {
      const def = getPfTeam(tm.teamId);
      if (def) allocatedStaff += def.sizePeople * orgScale * (tm.count ?? 1);
    }
    for (const bid of org.buildingIds) seenBlds.add(bid);
  }
  allocatedStaff = Math.round(allocatedStaff);
  const allocatedBuildings = seenBlds.size;
  return {
    valid: allocatedStaff === requiredStaff && allocatedBuildings === requiredBuildings,
    allocatedStaff,
    requiredStaff,
    allocatedBuildings,
    requiredBuildings
  };
}

/** Upgrade legacy pre-unification SystemFactionRecord[] saves into 10x SystemDowntimeState. */
export function migrateLegacySystemFactions(
  legacyFactions: readonly {
    id: string;
    name: string;
    category: FactionCategory;
    allegiance: FactionAllegiance;
    alignment: "good" | "lawful" | "neutral" | "chaotic" | "evil";
    color: string;
    icon: string;
    patronPolityId?: string;
    hqNodeId: string;
    outposts?: readonly { nodeId: string; pillaged?: boolean }[];
    treasury?: number;
    relations?: Record<string, "Ally" | "Friendly" | "Neutral" | "Suspicion" | "Rival" | "Enemy">;
    note?: string;
    lock?: boolean;
    removed?: boolean;
  }[],
  settingId?: string
): SystemDowntimeState {
  const organizations: SystemOrganization[] = [];
  const buildings: SystemBuilding[] = [];
  const mapByCategory: Record<FactionCategory, { org: string; bld: string; mgr: string }> = {
    commercial: { org: "artisans_guild", bld: "guildhall", mgr: "guildmaster_artisans" },
    adventuring: { org: "cabal", bld: "casters_tower", mgr: "headmaster" },
    underworld: { org: "thieves_guild", bld: "black_market", mgr: "guildmaster_thieves" },
    religious: { org: "cult", bld: "temple", mgr: "abbot" },
    political: { org: "entourage", bld: "town_hall", mgr: "steward" },
    martial: { org: "mercenary_company", bld: "barracks", mgr: "lieutenant" }
  };

  for (const raw of legacyFactions) {
    const preset = mapByCategory[raw.category] ?? mapByCategory.commercial;
    const template = getPfOrganization(preset.org)!;
    const hqAnchor: SystemOrgAnchor = { kind: "node", nodeId: raw.hqNodeId };
    const hqBuilding = buildFacilityFromTemplate(buildings, preset.bld, hqAnchor, settingId);
    buildings.push(hqBuilding);
    const teams: BurgTeamInstance[] = [];
    for (const r of template.teams) {
      for (let k = 0; k < r.count; k++) teams.push(createTeamInstance(teams, r.teamId));
    }
    organizations.push({
      id: raw.id,
      name: raw.name,
      templateId: template.id,
      scale: 10,
      anchor: hqAnchor,
      color: raw.color,
      icon: raw.icon,
      allegiance: raw.allegiance,
      patronPolityId: raw.patronPolityId,
      alignment: raw.alignment,
      teams,
      buildingIds: [hqBuilding.id],
      managers: [{ id: "m1", managerId: preset.mgr, active: true }],
      treasury: { gp: raw.treasury ?? 0, goods: 0, influence: 0, labor: 0, magic: 0 },
      relations: { ...(raw.relations ?? {}) },
      note: raw.note,
      lock: raw.lock,
      removed: raw.removed
    });

    for (const [idx, op] of (raw.outposts ?? []).entries()) {
      if (op.pillaged) continue;
      const opAnchor: SystemOrgAnchor = { kind: "node", nodeId: op.nodeId };
      const opBuilding = buildFacilityFromTemplate(buildings, "watchtower", opAnchor, settingId);
      buildings.push(opBuilding);
      organizations.push({
        id: `${raw.id}-branch-${idx + 1}`,
        name: `${raw.name} Branch`,
        templateId: "bounty_hunters",
        scale: 10,
        anchor: opAnchor,
        parentOrgId: raw.id,
        color: raw.color,
        icon: "◆",
        allegiance: raw.allegiance,
        patronPolityId: raw.patronPolityId,
        alignment: raw.alignment,
        teams: [createTeamInstance([], "guards")],
        buildingIds: [opBuilding.id],
        lock: raw.lock,
        removed: raw.removed
      });
    }
  }

  return { organizations, buildings };
}
