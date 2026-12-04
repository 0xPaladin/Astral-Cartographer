import { z } from "zod";

// Authored RPG and note data a recipe carries across a rebuild. Sheets are small, hand-written
// state; unlike journaled setters they cannot be replayed, so they are stored as data instead.
const NOTE_KINDS = ["province", "culture", "religion", "marker", "feature", "river", "route", "zone", "label"] as const;

const StateAuthoredSchema = z.object({
  id: z.number().int().positive(),
  kingdom: z.unknown().optional(),
  fateKingdom: z.unknown().optional(),
  note: z.string().optional()
});

const BurgAuthoredSchema = z.object({
  id: z.number().int().positive(),
  downtime: z.unknown().optional(),
  fate: z.unknown().optional(),
  kingdom: z.unknown().optional(),
  note: z.string().optional()
});

const NoteAuthoredSchema = z.object({
  kind: z.enum(NOTE_KINDS),
  id: z.number().int().positive(),
  note: z.string().min(1)
});

export const AuthoredStateSchema = z.object({
  states: z.array(StateAuthoredSchema).optional(),
  burgs: z.array(BurgAuthoredSchema).optional(),
  notes: z.array(NoteAuthoredSchema).optional()
});
export type AuthoredState = z.infer<typeof AuthoredStateSchema>;

/** The note kinds stored in their own pack array, keyed by the note kind */
const NOTE_ARRAYS = {
  province: "provinces",
  culture: "cultures",
  religion: "religions",
  marker: "markers",
  feature: "features",
  river: "rivers",
  route: "routes",
  zone: "zones",
  label: "addedLabels"
} as const;

interface NoteEntity {
  i?: number;
  note?: string;
  removed?: boolean;
}

interface StateEntity extends NoteEntity {
  kingdom?: unknown;
  fateKingdom?: unknown;
}

interface BurgEntity extends NoteEntity {
  downtime?: unknown;
  fate?: unknown;
  kingdom?: unknown;
}

interface AuthoredPack {
  states?: Array<StateEntity | undefined>;
  burgs?: Array<BurgEntity | undefined>;
  provinces?: NoteEntity[];
  cultures?: NoteEntity[];
  religions?: NoteEntity[];
  markers?: NoteEntity[];
  features?: NoteEntity[];
  rivers?: NoteEntity[];
  routes?: NoteEntity[];
  zones?: NoteEntity[];
  addedLabels?: NoteEntity[];
}

const hasNote = (entity: NoteEntity | undefined): entity is NoteEntity & { i: number; note: string } =>
  Boolean(entity?.i && !entity.removed && typeof entity.note === "string" && entity.note.length);

/** The RPG sheets and notes currently in the pack, in pack order so the same state hashes the same. */
export function captureAuthored(pack: AuthoredPack | undefined): AuthoredState | undefined {
  if (!pack) return undefined;

  const states = (pack.states ?? [])
    .filter((state): state is StateEntity & { i: number } => Boolean(state?.i && !state.removed))
    .map(({ i, kingdom, fateKingdom, note }) => ({
      id: i,
      ...(kingdom !== undefined ? { kingdom } : {}),
      ...(fateKingdom !== undefined ? { fateKingdom } : {}),
      ...(note ? { note } : {})
    }))
    .filter(entry => entry.kingdom !== undefined || entry.fateKingdom !== undefined || entry.note);

  const burgs = (pack.burgs ?? [])
    .filter((burg): burg is BurgEntity & { i: number } => Boolean(burg?.i && !burg.removed))
    .map(({ i, downtime, fate, kingdom, note }) => ({
      id: i,
      ...(downtime !== undefined ? { downtime } : {}),
      ...(fate !== undefined ? { fate } : {}),
      ...(kingdom !== undefined ? { kingdom } : {}),
      ...(note ? { note } : {})
    }))
    .filter(
      entry => entry.downtime !== undefined || entry.fate !== undefined || entry.kingdom !== undefined || entry.note
    );

  const notes = Object.entries(NOTE_ARRAYS).flatMap(([kind, array]) =>
    ((pack[array] ?? []) as NoteEntity[]).filter(hasNote).map(({ i, note }) => ({ kind, id: i, note }))
  );

  if (!states.length && !burgs.length && !notes.length) return undefined;
  return {
    ...(states.length ? { states } : {}),
    ...(burgs.length ? { burgs } : {}),
    ...(notes.length ? { notes: notes as AuthoredState["notes"] } : {})
  };
}

const assign = (target: Record<string, unknown>, key: string, value: unknown): void => {
  if (value === undefined) delete target[key];
  else target[key] = value;
};

/** Put captured sheets and notes back onto a freshly rebuilt pack. */
export function applyAuthored(pack: AuthoredPack | undefined, authored: AuthoredState | undefined): void {
  if (!pack || !authored) return;

  for (const entry of authored.states ?? []) {
    const state = pack.states?.[entry.id];
    if (!state) continue;
    assign(state as Record<string, unknown>, "kingdom", entry.kingdom);
    assign(state as Record<string, unknown>, "fateKingdom", entry.fateKingdom);
    assign(state as Record<string, unknown>, "note", entry.note);
  }

  for (const entry of authored.burgs ?? []) {
    const burg = pack.burgs?.[entry.id];
    if (!burg) continue;
    assign(burg as Record<string, unknown>, "downtime", entry.downtime);
    assign(burg as Record<string, unknown>, "fate", entry.fate);
    assign(burg as Record<string, unknown>, "kingdom", entry.kingdom);
    assign(burg as Record<string, unknown>, "note", entry.note);
  }

  for (const entry of authored.notes ?? []) {
    const entity = (pack[NOTE_ARRAYS[entry.kind]] ?? []).find(candidate => candidate?.i === entry.id);
    if (entity) entity.note = entry.note;
  }
}

/** Stable text for the fingerprint and the recipe: the same authored state always reads the same. */
export const authoredKey = (authored: AuthoredState | undefined): string => JSON.stringify(authored ?? null);
