import { getFactionArchetype } from "@/data/factions-catalog";
import { getPfBuilding, getPfOrganization, getPfTeam, PF_BUILDINGS_CATALOG } from "@/data/pathfinder-downtime";
import { getSettingPack } from "@/data/settings";
import { buildingName, organizationName } from "@/data/settings/terms";
import type { Belt } from "@/model/physical/astral-system/system";
import {
  buildingCreateCost,
  computeOrganizationBreakdown,
  computeSubtreeRollup,
  createRoomInstance,
  createTeamInstance,
  nextDowntimeId
} from "@/model/political/downtime-engine";
import { generateFactionName, getFactionColor } from "@/model/political/factions-generator";
import type { CelestialBody } from "@/model/system/solar-system";
import type { SystemSociety } from "@/model/system/system-society";
import type { SystemStructure } from "@/model/system/system-structures";
import type { FactionAllegiance, FactionCategory } from "@/types/factions";
import type {
  BurgTeamInstance,
  DowntimeOrganizationBreakdown,
  OrgSubtreeRollup,
  SystemBuilding,
  SystemDowntimeState,
  SystemOrgAnchor,
  SystemOrganization
} from "@/types/pathfinder-downtime";
import { createRng } from "@/utils/rng";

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
      cultureId: bodySoc?.cultures[0]?.cultureId ?? society?.cultures[0]?.id,
      polityId: bodySoc?.polities[0]?.id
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
      cultureId: structSoc?.cultures[0]?.cultureId ?? structSoc?.polities[0]?.cultureId ?? society?.cultures[0]?.id,
      polityId: structSoc?.polities[0]?.id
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
      cultureId: beltSoc?.polities[0]?.cultureId ?? society?.cultures[0]?.id,
      polityId: beltSoc?.polities[0]?.id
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

/** Deterministically seed 10x System Pathfinder Organizations across Regions and Non-Planetoids. */
export function generateSystemOrganizations(input: {
  systemSeed: string;
  societySeed?: string;
  society: SystemSociety;
  belts: readonly Belt[];
  structures: readonly SystemStructure[];
}): SystemDowntimeState {
  const { systemSeed, societySeed, society, belts, structures } = input;
  const candidates = collectSystemAnchorOptions({
    society,
    bodies: society.effectiveBodies,
    belts,
    structures
  });
  if (!candidates.length) return { organizations: [], buildings: [] };

  const settingId = society.settingId;
  const sciFi = getSettingPack(settingId).sciFi;
  const regionCandidates = candidates.filter(c => c.group === "region").sort((a, b) => b.population - a.population);
  const nonPlanetoids = candidates.filter(c => c.isNonPlanetoid);
  const cradleRegion =
    regionCandidates.find(c => c.nodeId === society.cradleBodyId) ??
    regionCandidates[0] ??
    candidates.find(c => c.nodeId === society.cradleBodyId) ??
    candidates[0]!;
  const secondaryRegion =
    regionCandidates.find(c => c.value !== cradleRegion.value && c.population > 0) ??
    nonPlanetoids[0] ??
    candidates.find(c => c.value !== cradleRegion.value) ??
    cradleRegion;
  const stationAnchor = nonPlanetoids.find(c => structures.some(s => s.id === c.nodeId));
  const beltAnchor = nonPlanetoids.find(c => belts.some(b => b.id === c.nodeId));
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

  const seed = societySeed ?? systemSeed;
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
