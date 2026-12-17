// Attached characters for Astral formations: generation, attachment and detachment.
import { rollPowerTier } from "@/data/character-powers";
import { rollAlignment, rollFigureTraits, traitsRng } from "@/data/culture-traits";
import { Characters } from "@/model/society/characters";
import { Names } from "@/model/society/names-generator";
import type { HistoricalFigure } from "@/types/history";
import { rand } from "@/utils/probability-utils";
import type { Formation } from "./astral-forces";
import type { State } from "./states-generator";

function requireFormation(stateId: number, formationId: number): { state: State; formation: Formation } {
  const state = pack.states?.[stateId];
  const formation = state?.formations?.find(candidate => candidate.i === formationId);
  if (!stateId || !state?.i || state.removed || !formation)
    throw new Error(`Formation ${stateId}-${formationId} does not exist`);
  return { state, formation };
}

function currentYear(): number {
  return options?.map?.lore?.calendar?.year ?? 1000;
}

function cultureForCharacter(state: State): number {
  const capitalCulture = state.capital ? pack.burgs?.[state.capital]?.culture : undefined;
  const culture =
    state.culture ??
    capitalCulture ??
    pack.burgs?.find(burg => burg?.i && !burg.removed && burg.state === state.i)?.culture ??
    pack.cultures?.find(entry => entry?.i && !entry.removed)?.i;
  if (culture === undefined || !pack.cultures?.[culture]) throw new Error("No culture available for a new character");
  return culture;
}

/** Characters attached to a formation, in attachment order. */
export function formationCharacters(stateId: number, formationId: number): HistoricalFigure[] {
  const { formation } = requireFormation(stateId, formationId);
  return (formation.characterIds ?? [])
    .map(id => Characters.get(id))
    .filter((character): character is HistoricalFigure => Boolean(character));
}

/** Attach an existing living character to a formation. */
export function attachFormationCharacter(stateId: number, formationId: number, characterId: number): void {
  const { formation } = requireFormation(stateId, formationId);
  const character = Characters.get(characterId);
  if (!character || character.removed || character.death !== undefined)
    throw new Error(`Character ${characterId} is not available`);
  formation.characterIds ??= [];
  if (!formation.characterIds.includes(characterId)) formation.characterIds.push(characterId);
}

/** Remove a character from a formation without deleting the character record. */
export function detachFormationCharacter(stateId: number, formationId: number, characterId: number): void {
  const { formation } = requireFormation(stateId, formationId);
  formation.characterIds = (formation.characterIds ?? []).filter(id => id !== characterId);
  if (!formation.characterIds.length) delete formation.characterIds;
}

/** Generate a new general for the formation's state and attach them. */
export function generateFormationCharacter(stateId: number, formationId: number): number {
  const { state, formation } = requireFormation(stateId, formationId);
  const culture = cultureForCharacter(state);
  const year = currentYear();
  const id = Characters.nextId();
  const seedKey = `figure:${id}`;
  const rng = traitsRng(options?.map?.seed ?? "", "figure", seedKey);
  const alignment = rollAlignment(rng, pack.cultures?.[culture]?.alignment);
  const { virtues, vices } = rollFigureTraits(rng, alignment);
  const station = pack.burgs?.[formation.stationSystem];
  const tier = rollPowerTier(seedKey);
  const character = Characters.add({
    name: Names.getCulture(culture),
    culture,
    birth: year - rand(20, 55),
    alignment,
    virtues,
    vices,
    roles: [{ type: "general", target: { kind: "state", id: state.i }, from: year }],
    seedKey,
    ...(tier !== undefined ? { powerTier: tier } : {}),
    ...(station?.cell !== undefined ? { cell: station.cell } : {})
  });
  formation.characterIds ??= [];
  formation.characterIds.push(character.i);
  return character.i;
}

/** Living figures attached to a side's regiments: top-level formation attaches plus crew commanders, deduped. */
export function regimentCharacterFigures(
  regiments: readonly { state?: number; formationId?: number; crew?: number[]; tags?: string[] }[]
): HistoricalFigure[] {
  const ids = new Set<number>();
  for (const regiment of regiments) {
    const formations = (regiment.state ? pack.states?.[regiment.state]?.formations : undefined) ?? [];
    let formation =
      regiment.formationId === undefined
        ? undefined
        : formations.find(candidate => candidate.i === regiment.formationId);
    // Hero-team members fight as champion blocks, so their crew must not also add the tier multiplier.
    const team = formation?.echelon === "heroTeam" || Boolean(regiment.tags?.includes("hero_team"));
    if (!team) for (const figureId of regiment.crew ?? []) ids.add(figureId);
    for (let guard = 0; formation?.parent !== undefined && guard < 16; guard++) {
      const parent = formation.parent;
      formation = formations.find(candidate => candidate.i === parent);
    }
    for (const figureId of formation?.characterIds ?? []) ids.add(figureId);
  }
  return [...ids]
    .map(id => Characters.get(id))
    .filter((figure): figure is HistoricalFigure => Boolean(figure && !figure.removed && figure.death === undefined));
}
