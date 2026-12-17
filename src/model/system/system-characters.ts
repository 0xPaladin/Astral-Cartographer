import { heroStartingPackage, rollHeroAttributes } from "@/data/character-actions";
import { type Alignment, rollAlignment, rollFigureTraits } from "@/data/culture-traits";
import { defaultHeroCondition } from "@/data/hero-vitals";
import { Names } from "@/model/society/names-generator";
import { resolveAnchorNodeId } from "@/model/system/system-organizations";
import type { SystemSociety } from "@/model/system/system-society";
import type { CharacterStatus, HeroSheet } from "@/types/character";
import type { FactionRelation } from "@/types/factions";
import type { FateSheet } from "@/types/fate";
import type { HistoricalRoleType } from "@/types/history";
import type { HeroArchetypeId } from "@/types/living";
import type { SystemOrganization } from "@/types/pathfinder-downtime";
import { createRng } from "@/utils/rng";

export type SystemRoleTargetKind = "polity" | "body" | "belt" | "structure" | "faction" | "culture";

export interface SystemCharacterRole {
  type: HistoricalRoleType;
  targetKind: SystemRoleTargetKind;
  targetId: string;
  from: number;
  to?: number;
  specialty?: string;
}

export interface SystemCharacterRecord {
  id: string;
  name: string;
  cultureId?: string;
  birth: number;
  death?: number;
  gender?: string;
  alignment?: Alignment;
  virtues?: string[];
  vices?: string[];
  locationNodeId?: string;
  roles: SystemCharacterRole[];
  factionIds: string[];
  relations?: Record<string, FactionRelation>;
  powerTier?: number;
  hero?: HeroSheet;
  fateHero?: FateSheet;
  tags?: string[];
  note?: string;
  manual?: boolean;
  lock?: boolean;
  removed?: boolean;
}

const FALLBACK_NAMES = [
  "Kaelen Vance",
  "Soraia Thorne",
  "Darius Solis",
  "Lyra Chen",
  "Orin Calder",
  "Talia Marek",
  "Ronan Kessler",
  "Nadia Valen"
];

/** Compute active/dead/retired status from death year, open roles, and faction ties. */
export function systemCharacterStatus(character: SystemCharacterRecord): CharacterStatus {
  if (character.death !== undefined) return "dead";
  const openRole = character.roles.some(role => role.to === undefined);
  return openRole || character.factionIds.length > 0 ? "active" : "retired";
}

function generateSystemPersonName(baseId: string | undefined, seed: string, index: number): string {
  const rng = createRng(seed);
  const oldRandom = Math.random;
  Math.random = () => rng.next();
  try {
    if (baseId) {
      const first = Names.getBase(baseId);
      const second = Names.getBase(baseId);
      if (first && first !== "ERROR" && second && second !== "ERROR") {
        return first === second ? first : `${first} ${second}`;
      }
    }
  } catch {
    // headless tests may omit loaded namebases
  } finally {
    Math.random = oldRandom;
  }
  return FALLBACK_NAMES[index % FALLBACK_NAMES.length]!;
}

/** Build a fresh HeroSheet for a system character. */
export function buildSystemHeroSheet(seed: string, archetype: HeroArchetypeId = "freeblade"): HeroSheet {
  const start = heroStartingPackage(archetype);
  return {
    archetype,
    attributes: rollHeroAttributes(createRng(`${seed}:attrs`)),
    actions: { ...start.actions },
    abilities: [start.ability],
    xp: 0,
    condition: defaultHeroCondition(archetype, 1)
  };
}

interface OrgCharacterProfile {
  archetype: HeroArchetypeId;
  role: HistoricalRoleType;
  hero?: boolean;
}

const ORG_CHARACTER_PROFILES: Record<string, OrgCharacterProfile> = {
  artisans_guild: { archetype: "factor", role: "specialist" },
  caravan_crew: { archetype: "factor", role: "specialist" },
  ship_crew: { archetype: "ranger", role: "specialist" },
  bounty_hunters: { archetype: "ranger", role: "adventurer", hero: true },
  hunting_party: { archetype: "ranger", role: "adventurer" },
  thieves_guild: { archetype: "shadow", role: "agent" },
  vagabonds: { archetype: "shadow", role: "adventurer" },
  cult: { archetype: "priest", role: "prophet" },
  entourage: { archetype: "envoy", role: "specialist" },
  mercenary_company: { archetype: "warden", role: "general", hero: true },
  brute_squad: { archetype: "warden", role: "general" },
  cabal: { archetype: "warlock", role: "specialist", hero: true },
  fight_club: { archetype: "freeblade", role: "adventurer" },
  theater_company: { archetype: "envoy", role: "specialist" },
  megacorp: { archetype: "factor", role: "specialist" },
  trade_league: { archetype: "factor", role: "specialist" },
  colonial_company: { archetype: "ranger", role: "adventurer" },
  research_institute: { archetype: "scholar", role: "specialist", hero: true },
  intelligence_agency: { archetype: "shadow", role: "agent", hero: true },
  labor_combine: { archetype: "warden", role: "specialist" },
  media_network: { archetype: "envoy", role: "specialist" },
  ai_collective: { archetype: "alchemist", role: "specialist", hero: true },
  xeno_order: { archetype: "scholar", role: "prophet", hero: true },
  ai_order: { archetype: "priest", role: "prophet", hero: true }
};

export function systemCharacterProfileForTemplate(
  templateId: string | undefined,
  allegiance?: SystemOrganization["allegiance"]
): OrgCharacterProfile {
  const profile = templateId ? ORG_CHARACTER_PROFILES[templateId] : undefined;
  if (profile) return profile;
  return { archetype: "freeblade", role: allegiance === "clandestine" ? "agent" : "specialist" };
}

/** Deterministically seed system-level characters from polities and system organizations. */
export function generateSystemCharacters(input: {
  systemSeed: string;
  societySeed?: string;
  society: SystemSociety;
  organizations: readonly SystemOrganization[];
  currentYear?: number;
}): SystemCharacterRecord[] {
  const { systemSeed, societySeed, society, organizations, currentYear = 1000 } = input;
  const seed = societySeed ?? systemSeed;
  const characters: SystemCharacterRecord[] = [];
  const cultureById = new Map(society.cultures.map(c => [c.id, c]));
  let idx = 1;

  // 1. Seed rulers / leaders for top polities across bodies
  const seenPolities = new Set<string>();
  for (const [bodyId, bodySoc] of Object.entries(society.bodies)) {
    for (const polity of bodySoc.polities) {
      if (seenPolities.has(polity.id) || characters.length >= 4) continue;
      seenPolities.add(polity.id);
      const culture = cultureById.get(polity.cultureId) ?? society.cultures[0];
      const rng = createRng(`${seed}/sys-char/polity/${polity.id}`);
      const alignment = rollAlignment(rng, culture?.alignment);
      const { virtues, vices } = rollFigureTraits(rng, alignment);
      const age = Math.floor(28 + rng.next() * 28);
      characters.push({
        id: `sys-char-${idx}`,
        name: generateSystemPersonName(culture?.base, `${seed}/name/${idx}`, idx - 1),
        cultureId: culture?.id,
        birth: currentYear - age,
        alignment,
        virtues,
        vices,
        locationNodeId: bodyId,
        roles: [
          { type: "ruler", targetKind: "polity", targetId: polity.id, from: currentYear - Math.min(12, age - 18) }
        ],
        factionIds: []
      });
      idx += 1;
    }
  }

  // 2. Seed organization leaders / officers / heroes (root HQ orgs first)
  for (const org of organizations) {
    if (org.removed || org.parentOrgId) continue;
    const nodeId = resolveAnchorNodeId(org.anchor);
    const bodyPolity = org.patronPolityId
      ? Object.values(society.bodies)
          .flatMap(b => b.polities)
          .find(p => p.id === org.patronPolityId)
      : undefined;
    const culture = (bodyPolity ? cultureById.get(bodyPolity.cultureId) : undefined) ?? society.cultures[0];
    const rng = createRng(`${seed}/sys-char/org/${org.id}`);
    const alignment = rollAlignment(rng, org.alignment ?? culture?.alignment);
    const { virtues, vices } = rollFigureTraits(rng, alignment);
    const age = Math.floor(24 + rng.next() * 24);
    const profile = systemCharacterProfileForTemplate(org.templateId, org.allegiance);
    const isHero = Boolean(profile.hero || idx <= 3);
    const archetype = profile.archetype;
    const roleType: HistoricalRoleType =
      org.allegiance === "clandestine" && !profile.hero && profile.role === "specialist" ? "agent" : profile.role;

    const charId = `sys-char-${idx}`;
    characters.push({
      id: charId,
      name: generateSystemPersonName(culture?.base, `${seed}/name/${idx}`, idx - 1),
      cultureId: culture?.id,
      birth: currentYear - age,
      alignment,
      virtues,
      vices,
      locationNodeId: nodeId,
      roles: [
        {
          type: roleType,
          targetKind: "faction",
          targetId: org.id,
          from: currentYear - Math.min(10, age - 16)
        }
      ],
      factionIds: [org.id],
      ...(isHero ? { hero: buildSystemHeroSheet(`${seed}/hero/${idx}`, archetype) } : {})
    });
    if (org.managers?.[0] && org.managers[0].characterId === undefined) {
      org.managers[0].characterId = charId;
    }
    idx += 1;
  }

  return characters;
}
