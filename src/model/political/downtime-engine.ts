import { getPfManager, getPfRoom, getPfTeam, PF_CAPITAL_COSTS } from "@/data/pathfinder-downtime";
import type {
  BurgBuilding,
  BurgManagerAssignment,
  BurgOrganization,
  BurgRoomInstance,
  BurgTeamInstance,
  DowntimeBuildingBreakdown,
  DowntimeBurgBreakdown,
  DowntimeCapitalCost,
  DowntimeCapitalEarnings,
  DowntimeCapitalPool,
  DowntimeCapitalType,
  DowntimeCheckResult,
  DowntimeContribution,
  DowntimeOrganizationBreakdown,
  DowntimeScale,
  DowntimeUpgradeDelta,
  OrgSubtreeRollup,
  PfRoomDef
} from "@/types/pathfinder-downtime";

export const CAPITAL_TYPES = ["gp", "goods", "influence", "labor", "magic"] as const;

export function zeroCapitalPool(): DowntimeCapitalPool {
  return { gp: 0, goods: 0, influence: 0, labor: 0, magic: 0 };
}

export function scaleCost(cost: DowntimeCapitalCost, scale: DowntimeScale = 1): DowntimeCapitalCost {
  return {
    goods: cost.goods,
    influence: cost.influence,
    labor: cost.labor,
    magic: cost.magic,
    gp: cost.gp * scale
  };
}

export function addCost(target: DowntimeCapitalCost, cost: DowntimeCapitalCost, scale: DowntimeScale = 1): void {
  for (const type of CAPITAL_TYPES) {
    target[type] += type === "gp" ? cost[type] * scale : cost[type];
  }
}

export function creditCapital(
  pool: DowntimeCapitalPool,
  cost: DowntimeCapitalCost,
  share: number,
  scale: DowntimeScale = 1
): void {
  for (const type of CAPITAL_TYPES) {
    const amount = type === "gp" ? cost[type] * scale : cost[type];
    pool[type] += Math.floor(amount * share);
  }
}

export function computeUpgradeDelta(
  from: DowntimeCapitalCost,
  to: DowntimeCapitalCost,
  fromTime: number,
  toTime: number,
  scale: DowntimeScale = 1
): DowntimeUpgradeDelta {
  const createCost = zeroCapitalPool();
  for (const type of CAPITAL_TYPES) {
    const raw = Math.max(0, to[type] - from[type]);
    createCost[type] = type === "gp" ? raw * scale : raw;
  }
  return { createCost, timeDays: Math.max(0, toTime - fromTime) };
}

export function nextDowntimeId(prefix: string, items: readonly { id: string }[]): string {
  const existing = new Set(items.map(item => item.id));
  let index = items.length + 1;
  while (existing.has(`${prefix}${index}`)) index++;
  return `${prefix}${index}`;
}

export function managerWageGp(
  managers: readonly BurgManagerAssignment[] | undefined,
  scale: DowntimeScale = 1
): number {
  return (managers ?? []).reduce(
    (sum, manager) =>
      sum + (manager.active ? (manager.wageGp ?? getPfManager(manager.managerId)?.wageGp ?? 0) * scale : 0),
    0
  );
}

export function hasActiveManager(managers: readonly BurgManagerAssignment[] | undefined): boolean {
  return Boolean(managers?.some(manager => manager.active));
}

export function roomInstanceCost(room: BurgRoomInstance, scale: DowntimeScale = 1): DowntimeCapitalCost {
  const total = zeroCapitalPool();
  const definition = getPfRoom(room.roomId);
  if (definition) addCost(total, definition.createCost, scale);
  if (room.furnished) {
    const furnishings = getPfRoom("furnishings");
    if (furnishings) addCost(total, furnishings.createCost, scale);
  }
  if (room.fortified) {
    const fortification = getPfRoom("fortification");
    if (fortification) addCost(total, fortification.createCost, scale);
  }
  return total;
}

export function buildingCreateCost(building: BurgBuilding, scale: DowntimeScale = 1): DowntimeCapitalCost {
  const total = zeroCapitalPool();
  for (const room of building.rooms) addCost(total, roomInstanceCost(room, scale));
  return total;
}

export function organizationCreateCost(
  organization: BurgOrganization,
  defaultScale: DowntimeScale = 1
): DowntimeCapitalCost {
  const scale = organization.scale ?? defaultScale;
  const total = zeroCapitalPool();
  for (const team of organization.teams) {
    const definition = getPfTeam(team.teamId);
    if (definition) addCost(total, definition.createCost, scale);
  }
  return total;
}

export function createTeamInstance(teams: readonly BurgTeamInstance[], teamId: string): BurgTeamInstance {
  const definition = getPfTeam(teamId);
  if (!definition) throw new Error(`Unknown team ${teamId}`);
  return {
    id: nextDowntimeId("t", teams),
    teamId,
    targetCapital: definition.earningsTypes.includes("gp") ? "gp" : (definition.earningsTypes[0] ?? "gp")
  };
}

export function createRoomInstance(
  rooms: readonly BurgRoomInstance[],
  roomId: string,
  flags: { furnished?: boolean; fortified?: boolean } = {}
): BurgRoomInstance {
  const definition = getPfRoom(roomId);
  if (!definition) throw new Error(`Unknown room ${roomId}`);
  if (definition.augmentation) throw new Error(`${definition.name} is a room augmentation, not a room`);
  const room: BurgRoomInstance = {
    id: nextDowntimeId("r", rooms),
    roomId,
    targetCapital: definition.earningsTypes.includes("gp") ? "gp" : (definition.earningsTypes[0] ?? "gp")
  };
  if (flags.furnished) room.furnished = true;
  if (flags.fortified) room.fortified = true;
  return room;
}

function teamCapital(team: BurgTeamInstance, earningsTypes: readonly DowntimeCapitalType[]): DowntimeCapitalType {
  if (earningsTypes.includes(team.targetCapital)) return team.targetCapital;
  return earningsTypes[0] ?? "gp";
}

function roomCapital(room: BurgRoomInstance, definition: PfRoomDef): DowntimeCapitalType {
  if (definition.earningsTypes.includes(room.targetCapital)) return room.targetCapital;
  return definition.earningsTypes[0] ?? "gp";
}

function roomBonus(
  building: BurgBuilding,
  room: BurgRoomInstance,
  definition: PfRoomDef
): { bonus: number; full: number } {
  const full = definition.earningsBonus + (room.furnished ? 5 : 0);
  return { bonus: building.broken || room.broken ? Math.floor(full / 2) : full, full };
}

export function computeTeamContributions(
  organization: BurgOrganization,
  hasBuilding: boolean,
  scale: DowntimeScale = 1
): { contributions: DowntimeContribution[]; teamCount: number; headcount: number } {
  const contributions: DowntimeContribution[] = [];
  let headcount = 0;

  for (const team of organization.teams) {
    const definition = getPfTeam(team.teamId);
    if (!definition) continue;
    headcount += definition.sizePeople * scale * (team.count ?? 1);
    if (organization.private || team.private) continue;

    const baseBonus = definition.earningsBonus;
    const modifier = hasBuilding ? baseBonus : Math.floor(baseBonus / 2);
    if (modifier <= 0) continue;
    contributions.push({
      source: "team",
      sourceId: team.id,
      name: team.customName?.trim() || definition.name,
      capitalType: teamCapital(team, definition.earningsTypes),
      modifier,
      baseBonus
    });
  }

  return { contributions, teamCount: organization.teams.length, headcount };
}

export function computeRoomContributions(building: BurgBuilding): DowntimeContribution[] {
  if (building.private) return [];

  const contributions: DowntimeContribution[] = [];
  const activeOutputs = new Map<DowntimeCapitalType, number>();
  const buildingCapitalRooms: { room: BurgRoomInstance; definition: PfRoomDef; bonus: number; full: number }[] = [];

  for (const room of building.rooms) {
    if (room.private) continue;
    const definition = getPfRoom(room.roomId);
    if (!definition || definition.augmentation || definition.earningsBonus === 0) continue;
    const { bonus, full } = roomBonus(building, room, definition);
    if (bonus <= 0) continue;

    if (definition.buildingCapital) {
      buildingCapitalRooms.push({ room, definition, bonus, full });
      continue;
    }
    const capitalType = roomCapital(room, definition);
    contributions.push({
      source: "room",
      sourceId: room.id,
      name: room.customName?.trim() || definition.name,
      capitalType,
      modifier: bonus,
      baseBonus: full
    });
    activeOutputs.set(capitalType, (activeOutputs.get(capitalType) ?? 0) + bonus);
  }

  if (buildingCapitalRooms.length && activeOutputs.size) {
    const primary = [...activeOutputs.entries()].sort(
      ([typeA, bonusA], [typeB, bonusB]) =>
        bonusB - bonusA || CAPITAL_TYPES.indexOf(typeA) - CAPITAL_TYPES.indexOf(typeB)
    )[0][0];
    for (const { room, definition, bonus, full } of buildingCapitalRooms) {
      const capitalType = activeOutputs.has(room.targetCapital) ? room.targetCapital : primary;
      contributions.push({
        source: "room",
        sourceId: room.id,
        name: room.customName?.trim() || definition.name,
        capitalType,
        modifier: bonus,
        baseBonus: full
      });
    }
  }

  return contributions;
}

export function capitalEarnings(
  capitalType: DowntimeCapitalType,
  modifier: number,
  scale: DowntimeScale = 1
): DowntimeCapitalEarnings {
  if (capitalType === "gp") {
    return {
      capitalType,
      modifier,
      take10: modifier > 0 ? ((10 + modifier) / 10) * scale : 0,
      earnedCost: 0
    };
  }
  const total = 10 + modifier;
  const points = total >= 20 ? Math.floor(total / 10) : 0;
  return {
    capitalType,
    modifier,
    take10: points,
    earnedCost: points * PF_CAPITAL_COSTS[capitalType].earned * scale
  };
}

export function summarizeContributions(
  contributions: readonly DowntimeContribution[],
  scale: DowntimeScale = 1
): {
  modifiers: DowntimeCapitalPool;
  earnings: DowntimeCapitalEarnings[];
  take10GpPerDay: number;
} {
  const modifiers = zeroCapitalPool();
  for (const contribution of contributions) modifiers[contribution.capitalType] += contribution.modifier;

  const earnings = CAPITAL_TYPES.map(capitalType => capitalEarnings(capitalType, modifiers[capitalType], scale));
  return { modifiers, earnings, take10GpPerDay: earnings[0].take10 };
}

export function computeOrganizationBreakdown(
  organizations: readonly BurgOrganization[],
  buildings: readonly BurgBuilding[],
  organizationId: string,
  defaultScale: DowntimeScale = 1
): DowntimeOrganizationBreakdown {
  const organization = organizations.find(item => item.id === organizationId);
  if (!organization) throw new Error(`Organization ${organizationId} does not exist`);
  const scale = organization.scale ?? defaultScale;
  const linkedBuildings = organization.buildingIds
    .map(id => buildings.find(building => building.id === id))
    .filter((building): building is BurgBuilding => Boolean(building));
  const hasBuilding = linkedBuildings.length > 0;
  const teams = computeTeamContributions(organization, hasBuilding, scale);
  const contributions = organization.private ? [] : [...teams.contributions];
  if (!organization.private) {
    for (const building of linkedBuildings) contributions.push(...computeRoomContributions(building));
  }
  const summary = summarizeContributions(contributions, scale);
  const rawShare = (organization as { sectorShare?: number }).sectorShare;
  const shareFactor =
    rawShare !== undefined && Number.isFinite(rawShare) ? Math.max(0, Math.min(1, rawShare / 100)) : 1;
  const earnings =
    shareFactor < 1
      ? summary.earnings.map(entry =>
          entry.capitalType === "gp" ? { ...entry, take10: entry.take10 * shareFactor } : entry
        )
      : summary.earnings;
  const take10GpPerDay = summary.take10GpPerDay * shareFactor;
  const dailyManagerWageGp =
    (managerWageGp(organization.managers, scale) +
      linkedBuildings.reduce((sum, building) => sum + managerWageGp(building.managers, scale), 0)) *
    shareFactor;
  const protectedByManager =
    hasActiveManager(organization.managers) || linkedBuildings.some(building => hasActiveManager(building.managers));

  return {
    organizationId: organization.id,
    name: organization.name,
    scale,
    teamCount: teams.teamCount,
    headcount: Math.round(teams.headcount),
    hasBuilding,
    buildingIds: linkedBuildings.map(building => building.id),
    contributions,
    modifiers: summary.modifiers,
    earnings,
    take10GpPerDay,
    dailyManagerWageGp,
    netTake10GpPerDay: take10GpPerDay - dailyManagerWageGp,
    attritionStatus: protectedByManager ? "protected" : "unmanaged"
  };
}

export function computeBuildingBreakdown(
  organizations: readonly BurgOrganization[],
  buildings: readonly BurgBuilding[],
  buildingId: string,
  scale: DowntimeScale = 1
): DowntimeBuildingBreakdown {
  const building = buildings.find(item => item.id === buildingId);
  if (!building) throw new Error(`Building ${buildingId} does not exist`);
  const contributions = computeRoomContributions(building);
  const summary = summarizeContributions(contributions, scale);
  const linkedOrganizationIds = organizations
    .filter(organization => organization.buildingIds.includes(buildingId))
    .map(organization => organization.id);
  const dailyManagerWageGp = managerWageGp(building.managers, scale);

  return {
    buildingId: building.id,
    name: building.name,
    roomCount: building.rooms.length,
    linkedOrganizationIds,
    contributions,
    ...summary,
    dailyManagerWageGp,
    netTake10GpPerDay: summary.take10GpPerDay - dailyManagerWageGp,
    attritionStatus: hasActiveManager(building.managers) ? "protected" : "unmanaged"
  };
}

export function computeDowntimeBreakdown(
  state: { organizations: readonly BurgOrganization[]; buildings: readonly BurgBuilding[] },
  defaultScale: DowntimeScale = 1
): DowntimeBurgBreakdown {
  if (!state.organizations.length && !state.buildings.length) {
    return {
      organizations: [],
      buildings: [],
      contributions: [],
      ...summarizeContributions([], defaultScale),
      dailyManagerWageGp: 0,
      netTake10GpPerDay: 0,
      attritionStatus: "unmanaged",
      teamCount: 0,
      headcount: 0
    };
  }

  const organizations = state.organizations.map(organization =>
    computeOrganizationBreakdown(state.organizations, state.buildings, organization.id, defaultScale)
  );
  const buildings = state.buildings.map(building => {
    const linked = state.organizations.find(org => org.buildingIds.includes(building.id));
    return computeBuildingBreakdown(state.organizations, state.buildings, building.id, linked?.scale ?? defaultScale);
  });
  const contributions = [
    ...organizations.flatMap(organization => organization.contributions.filter(item => item.source === "team")),
    ...buildings.flatMap(building => building.contributions)
  ];
  const summary = summarizeContributions(contributions, defaultScale);
  const dailyManagerWageGp =
    state.organizations.reduce(
      (sum, organization) => sum + managerWageGp(organization.managers, organization.scale ?? defaultScale),
      0
    ) +
    state.buildings.reduce((sum, building) => {
      const linked = state.organizations.find(org => org.buildingIds.includes(building.id));
      return sum + managerWageGp(building.managers, linked?.scale ?? defaultScale);
    }, 0);
  const protectedByManager =
    state.organizations.some(organization => hasActiveManager(organization.managers)) ||
    state.buildings.some(building => hasActiveManager(building.managers));

  return {
    organizations,
    buildings,
    contributions,
    ...summary,
    dailyManagerWageGp,
    netTake10GpPerDay: summary.take10GpPerDay - dailyManagerWageGp,
    attritionStatus: protectedByManager ? "protected" : "unmanaged",
    teamCount: organizations.reduce((sum, organization) => sum + organization.teamCount, 0),
    headcount: organizations.reduce((sum, organization) => sum + organization.headcount, 0)
  };
}

export function resolveScaledCheck(
  capitalType: DowntimeCapitalType,
  modifier: number,
  roll: number,
  scale: DowntimeScale = 1
): DowntimeCheckResult {
  const total = roll + modifier;
  if (capitalType === "gp") {
    return { capitalType, roll, modifier, total, earned: (Math.max(0, total) / 10) * scale, earnedCost: 0 };
  }
  const points = total >= 20 ? Math.floor(total / 10) : 0;
  return {
    capitalType,
    roll,
    modifier,
    total,
    earned: points,
    earnedCost: points * PF_CAPITAL_COSTS[capitalType].earned * scale
  };
}

/** Resolve a full Pathfinder 1e Downtime day (Take 10 or d20 roll), pay wages/earned costs, and update `capital`. */
export function resolveDowntimeDay(
  breakdown: { earnings: readonly DowntimeCapitalEarnings[]; dailyManagerWageGp: number; scale?: DowntimeScale },
  capital: DowntimeCapitalPool,
  mode: "take10" | "roll",
  defaultScale: DowntimeScale = 1,
  rng: () => number = Math.random
): { results: DowntimeCheckResult[]; managerWageGp: number; netGpDelta: number } {
  const scale = breakdown.scale ?? defaultScale;
  const results: DowntimeCheckResult[] = [];
  let gpEarned = 0;

  for (const earning of breakdown.earnings) {
    if (earning.modifier <= 0) continue;
    const roll = mode === "take10" ? 10 : Math.floor(rng() * 20) + 1;
    const result = resolveScaledCheck(earning.capitalType, earning.modifier, roll, scale);
    results.push(result);
    if (result.capitalType === "gp") gpEarned += result.earned;
  }

  const wage = breakdown.dailyManagerWageGp;
  const gpBeforeCaps = Math.max(0, (capital.gp ?? 0) + gpEarned - wage);
  let gpPool = gpBeforeCaps;

  for (const result of results) {
    if (result.capitalType === "gp" || result.earned <= 0) continue;
    const perPoint = PF_CAPITAL_COSTS[result.capitalType].earned * scale;
    const points = perPoint > 0 ? Math.min(result.earned, Math.floor(gpPool / perPoint)) : result.earned;
    if (points > 0) {
      capital[result.capitalType] = (capital[result.capitalType] ?? 0) + points;
      gpPool = Math.max(0, gpPool - points * perPoint);
    }
    result.earned = points;
    result.earnedCost = points * perPoint;
  }

  const prevGp = capital.gp ?? 0;
  capital.gp = Math.round(gpPool * 100) / 100;
  return { results, managerWageGp: wage, netGpDelta: Math.round((capital.gp - prevGp) * 100) / 100 };
}

/** Aggregate personnel, buildings, vehicles, and daily net income across an HQ + child org subtree. */
export function computeSubtreeRollup<T extends BurgOrganization>(
  root: T,
  descendants: readonly T[],
  buildingsFor: (org: T) => readonly BurgBuilding[],
  defaultScale: DowntimeScale = 1
): OrgSubtreeRollup {
  const allOrgs = [root, ...descendants];
  const seenBuildings = new Set<string>();
  let buildingCount = 0;
  let vehicleCount = 0;
  let headcount = 0;
  let netTake10GpPerDay = 0;

  for (const org of allOrgs) {
    const ownedBuildings = buildingsFor(org);
    const breakdown = computeOrganizationBreakdown([org], ownedBuildings, org.id, org.scale ?? defaultScale);
    headcount += breakdown.headcount;
    netTake10GpPerDay += breakdown.netTake10GpPerDay;
    for (const b of ownedBuildings) {
      if (seenBuildings.has(b.id)) continue;
      seenBuildings.add(b.id);
      buildingCount++;
      if (b.vehicle) vehicleCount++;
    }
  }

  return {
    branchCount: descendants.length,
    buildingCount,
    vehicleCount,
    headcount,
    netTake10GpPerDay
  };
}
