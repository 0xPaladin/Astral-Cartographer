import { resolveTerms } from "@/data/settings";
import {
  createRoomInstance,
  createTeamInstance,
  nextDowntimeId,
  zeroCapitalPool
} from "@/model/political/downtime-engine";
import type { OrganizationArchetypeDef, OrganizationStartingPackage } from "@/types/organizations";
import type { BurgBuilding, BurgTeamInstance, DowntimeCapitalPool } from "@/types/pathfinder-downtime";

/** Instantiate a package's team recipes as real team instances. */
export function createPackageTeams(seed: OrganizationStartingPackage | undefined): BurgTeamInstance[] {
  const teams: BurgTeamInstance[] = [];
  for (const recipe of seed?.teams ?? []) {
    for (let count = 0; count < recipe.count; count++) {
      if (recipe.teamId) teams.push(createTeamInstance(teams, recipe.teamId));
    }
  }
  return teams;
}

/** Instantiate a package's building templates and rooms. */
export function createPackageBuildings(
  seed: OrganizationStartingPackage | undefined,
  existing: readonly { id: string }[] = []
): BurgBuilding[] {
  const buildings: BurgBuilding[] = [];
  const allocated = [...existing];
  for (const spec of seed?.buildings ?? []) {
    const id = nextDowntimeId("b", allocated);
    const building: BurgBuilding = {
      id,
      name: spec.name?.trim() || spec.templateId || "Building",
      ...(spec.templateId ? { templateId: spec.templateId } : {}),
      rooms: [],
      roomsSeeded: true
    };
    for (const room of spec.rooms) {
      for (let count = 0; count < room.count; count++) {
        building.rooms.push(createRoomInstance(building.rooms, room.roomId));
      }
    }
    buildings.push(building);
    allocated.push(building);
  }
  return buildings;
}

/** A package's starting capital pool, if it defines one. */
export function packageCapital(seed: OrganizationStartingPackage | undefined): DowntimeCapitalPool | undefined {
  if (!seed?.capital) return undefined;
  return { ...zeroCapitalPool(), ...seed.capital };
}

/** Fill an archetype's name pattern for a blank name field. */
export function generateOrganizationName(
  archetype: OrganizationArchetypeDef,
  settingId?: string,
  baseName?: string
): string {
  const patterns = archetype.namePatterns?.length ? archetype.namePatterns : [`{name} ${archetype.name}`];
  const pattern = patterns[Math.floor(Math.random() * patterns.length)] ?? patterns[0]!;
  const base = baseName?.trim() || archetype.name;
  const terms = resolveTerms(settingId);
  const category = terms.factionCategories[archetype.category] ?? archetype.category;
  const tokens: Record<string, string> = {
    name: base,
    prefix: base.split(/\s+/)[0] ?? base,
    suffix: category,
    archetype: archetype.name,
    category
  };
  return pattern.replace(/\{(\w+)\}/g, (_match, key: string) => tokens[key] ?? key).trim();
}
