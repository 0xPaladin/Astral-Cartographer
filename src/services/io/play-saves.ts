import { parsePlaySave } from "@/model/story/if-schema";
import { LocalDB } from "@/services/local-db";
import type { PlaySave, StoryMeta } from "@/types/story";
import { downloadFile } from "@/utils/file-utils";

const AUTOSAVE_PREFIX = "astral-if:autosave:";
const SLOTS_PREFIX = "astral-if:slots:";

export interface PlaySaveSlot {
  id: string;
  slotName: string;
  savedAt: string;
  currentScene: string;
  tick: number;
  activePov: number;
  save: PlaySave;
}

export interface ImportedPlaySaveResult {
  save: PlaySave;
  hashMismatch: boolean;
}

function autosaveKey(storyId: string): string {
  return `${AUTOSAVE_PREFIX}${storyId}`;
}

function slotsKey(storyId: string): string {
  return `${SLOTS_PREFIX}${storyId}`;
}

export async function writePlayAutosave(save: PlaySave): Promise<void> {
  if (!LocalDB.isSupported()) return;
  await LocalDB.set(autosaveKey(save.storyMeta.storyId), save);
}

export async function readPlayAutosave(storyId: string): Promise<PlaySave | null> {
  if (!LocalDB.isSupported()) return null;
  const raw = await LocalDB.get<PlaySave>(autosaveKey(storyId));
  if (!raw) return null;
  try {
    return parsePlaySave(JSON.stringify(raw));
  } catch {
    return null;
  }
}

export async function clearPlayAutosave(storyId: string): Promise<void> {
  if (!LocalDB.isSupported()) return;
  await LocalDB.remove(autosaveKey(storyId));
}

export async function listPlaySlots(storyId: string): Promise<PlaySaveSlot[]> {
  if (!LocalDB.isSupported()) return [];
  const raw = await LocalDB.get<PlaySaveSlot[]>(slotsKey(storyId));
  return Array.isArray(raw) ? raw : [];
}

export async function savePlaySlot(save: PlaySave, slotName: string): Promise<PlaySaveSlot> {
  const entry: PlaySaveSlot = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    slotName: slotName.trim() || `Save @ tick ${save.state.tick}`,
    savedAt: save.savedAt,
    currentScene: save.cursor.currentScene,
    tick: save.state.tick,
    activePov: save.cursor.activePov,
    save: { ...save, slotName: slotName.trim() || save.slotName }
  };
  if (LocalDB.isSupported()) {
    const existing = await listPlaySlots(save.storyMeta.storyId);
    const updated = [entry, ...existing].slice(0, 20);
    await LocalDB.set(slotsKey(save.storyMeta.storyId), updated);
  }
  return entry;
}

export async function deletePlaySlot(storyId: string, slotId: string): Promise<PlaySaveSlot[]> {
  const existing = await listPlaySlots(storyId);
  const updated = existing.filter(slot => slot.id !== slotId);
  if (LocalDB.isSupported()) {
    await LocalDB.set(slotsKey(storyId), updated);
  }
  return updated;
}

export function exportPlaySaveFile(save: PlaySave, titleSlug?: string): void {
  const base = (titleSlug || save.storyMeta.storyId).replace(/[^a-z0-9_-]+/gi, "-").replace(/^-|-$/g, "") || "story";
  downloadFile(JSON.stringify(save, null, 2), `${base}-save.play.json`, "application/json");
}

export function importPlaySaveText(
  text: string,
  expectedMeta: Pick<StoryMeta, "id" | "contentHash">
): ImportedPlaySaveResult {
  const save = parsePlaySave(text);
  if (save.storyMeta.storyId !== expectedMeta.id) {
    throw new Error(`Save file belongs to story '${save.storyMeta.storyId}', expected '${expectedMeta.id}'`);
  }
  return {
    save,
    hashMismatch: save.storyMeta.contentHash !== expectedMeta.contentHash
  };
}
