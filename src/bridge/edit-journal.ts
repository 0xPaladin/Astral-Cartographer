import { AddedLabels } from "@/model/annotations/added-labels";
import { Routes } from "@/model/economy/routes-generator";
import { Biomes } from "@/model/physical/biomes-generator";
import { Features } from "@/model/physical/features-generator";
import { Burgs } from "@/model/political/burgs-generator";
import { Provinces } from "@/model/political/provinces-generator";
import { States } from "@/model/political/states-generator";
import { Zones } from "@/model/political/zones-generator";
import { Cultures } from "@/model/society/cultures-generator";
import { Religions } from "@/model/society/religions-generator";
import { Markers } from "@/model/story/markers-generator";
import type { EditJournalEntry, JournalModel } from "./system/edit-journal-schema";

/**
 * The edit journal: validated model setters are wrapped once, and every call made while a world is
 * attached is stored as a replayable `(model, method, args)` tuple. Replaying the tuples after a
 * recipe rebuild reproduces text/ownership edits without a full world snapshot.
 *
 * Terrain and cell painting cannot be replayed; those editors call `markUnjournaled()` so the
 * world escalates to a snapshot on its next save.
 */

const MODELS = {
  States,
  Provinces,
  Burgs,
  Cultures,
  Religions,
  Biomes,
  Zones,
  Routes,
  Features,
  Markers,
  AddedLabels
} as const;

const JOURNAL_METHODS: Record<JournalModel, readonly string[]> = {
  States: ["rename", "recolor", "setFullName", "setForm", "setType", "setPopulation", "remove"],
  Provinces: ["rename", "recolor", "setFullName", "setForm", "setCapital", "setPopulation", "remove"],
  Burgs: [
    "rename",
    "setPopulation",
    "setGroup",
    "setType",
    "setBuilding",
    "setPort",
    "setCapital",
    "setWorldTags",
    "setSystemHook",
    "setHabitable",
    "move",
    "remove"
  ],
  Cultures: ["rename", "recolor", "setType", "setAncestry", "setDevelopment", "setPopulation", "remove"],
  Religions: ["rename", "recolor", "setType", "setForm", "setDeity", "setPopulation", "remove"],
  Biomes: ["rename", "recolor", "setHabitability", "setDevelopment"],
  Zones: ["rename", "recolor", "setType", "setHidden", "setPopulation", "remove"],
  Routes: ["rename", "setGroup", "remove"],
  Features: ["rename", "setGroup"],
  Markers: ["rename", "setType", "setIcon", "setHidden", "move", "remove"],
  AddedLabels: ["rename", "remove"]
};

/** Creating an entity carries randomness: its exact result cannot be replayed, so pin a snapshot. */
const UNJOURNALED_METHODS: Record<JournalModel, readonly string[]> = {
  States: ["add"],
  Provinces: ["add"],
  Burgs: ["add"],
  Cultures: ["add"],
  Religions: ["add"],
  Biomes: [],
  Zones: ["add"],
  Routes: ["add", "create", "addMeandering", "connect"],
  Features: [],
  Markers: ["add"],
  AddedLabels: ["add"]
};

export interface JournalAttachment {
  /** recipe: the base can be rebuilt from the spec; snapshot: the base only exists in a `.map` */
  base?: "recipe" | "snapshot";
  entries?: EditJournalEntry[];
  unjournaled?: boolean;
}

interface JournalState {
  base: "recipe" | "snapshot";
  entries: EditJournalEntry[];
  unjournaled: boolean;
  /** every recorded or explicitly unjournaled change; the dirty baseline compares against it */
  revision: number;
}

const MAX_ENTRIES = 4000;
const states = new Map<string, JournalState>();
let activeSeed: string | null = null;
let suspended = 0;
let callDepth = 0;
let installed = false;

const trimArgs = (args: unknown[]): Array<string | number | boolean | null> | null => {
  const trimmed = [...args];
  while (trimmed.length && trimmed[trimmed.length - 1] === undefined) trimmed.pop();
  const clean: Array<string | number | boolean | null> = [];
  for (const arg of trimmed) {
    if (arg === null || typeof arg === "string" || typeof arg === "number" || typeof arg === "boolean") {
      clean.push(arg);
      continue;
    }
    return null;
  }
  return clean;
};

const activeState = (): JournalState | null => (activeSeed ? (states.get(activeSeed) ?? null) : null);

const markUnjournaled = (): void => {
  if (suspended) return;
  const state = activeState();
  if (!state) return;
  state.unjournaled = true;
  state.revision += 1;
};

const record = (model: JournalModel, method: string, rawArgs: unknown[]): void => {
  if (suspended) return;
  const state = activeState();
  if (!state) return;
  state.revision += 1;
  if (state.base === "snapshot") {
    state.unjournaled = true;
    return;
  }
  if (state.unjournaled) return;
  const args = trimArgs(rawArgs);
  if (!args) {
    state.unjournaled = true;
    return;
  }
  if (state.entries.length >= MAX_ENTRIES) {
    state.unjournaled = true;
    return;
  }
  state.entries.push({ model, method, args });
};

/** Wrap the validated setters once; the wrappers record only when a world is attached. */
export function installEditJournal(): void {
  if (installed) return;
  installed = true;

  for (const name of Object.keys(MODELS) as JournalModel[]) {
    const model = MODELS[name] as unknown as Record<string, unknown>;
    for (const method of JOURNAL_METHODS[name]) {
      const original = model[method];
      if (typeof original !== "function") continue;
      model[method] = function (this: unknown, ...args: unknown[]) {
        callDepth += 1;
        let result: unknown;
        try {
          result = (original as (...inner: unknown[]) => unknown).apply(this, args);
        } finally {
          callDepth -= 1;
        }
        if (callDepth === 0) record(name, method, args);
        return result;
      };
    }
    for (const method of UNJOURNALED_METHODS[name]) {
      const original = model[method];
      if (typeof original !== "function") continue;
      model[method] = function (this: unknown, ...args: unknown[]) {
        callDepth += 1;
        let result: unknown;
        try {
          result = (original as (...inner: unknown[]) => unknown).apply(this, args);
        } finally {
          callDepth -= 1;
        }
        if (callDepth === 0) markUnjournaled();
        return result;
      };
    }
  }
}

export const editJournal = {
  /** Start (or restart) the journal for a world, replacing whatever was stored for its seed. */
  attach(seed: string, attachment: JournalAttachment = {}): void {
    const base = attachment.base ?? "recipe";
    states.set(seed, {
      base,
      entries: base === "snapshot" ? [] : [...(attachment.entries ?? [])],
      unjournaled: base === "snapshot" || Boolean(attachment.unjournaled),
      revision: 0
    });
    activeSeed = seed;
  },

  /** Switch back to a world whose journal is still in memory, without resetting it. */
  resume(seed: string): void {
    if (!states.has(seed)) states.set(seed, { base: "recipe", entries: [], unjournaled: false, revision: 0 });
    activeSeed = seed;
  },

  detach(): void {
    activeSeed = null;
  },

  reset(): void {
    states.clear();
    activeSeed = null;
  },

  /** Run generation or a replay without recording its model calls. */
  suspend<T>(task: () => T): T {
    suspended += 1;
    try {
      return task();
    } finally {
      suspended -= 1;
    }
  },

  /** A terrain or cell edit the journal cannot reproduce: force a snapshot on the next save. */
  markUnjournaled,

  /** True when this world can be rebuilt from its recipe and this journal alone. */
  canRebuild(seed: string): boolean {
    const state = states.get(seed);
    return Boolean(state && state.base === "recipe" && !state.unjournaled);
  },

  /** Monotonic change counter for dirty detection; 0 before the world is attached. */
  revision(seed: string): number {
    return states.get(seed)?.revision ?? 0;
  },

  snapshot(seed: string): { base: "recipe" | "snapshot"; entries: EditJournalEntry[]; unjournaled: boolean } | null {
    const state = states.get(seed);
    return state ? { base: state.base, entries: [...state.entries], unjournaled: state.unjournaled } : null;
  },

  /** Apply stored edits to the world the globals currently describe. */
  replay(entries: readonly EditJournalEntry[]): void {
    installEditJournal();
    suspended += 1;
    try {
      for (const entry of entries) {
        const model = MODELS[entry.model] as unknown as Record<string, unknown>;
        const method = model[entry.method];
        if (typeof method !== "function") continue;
        try {
          (method as (...args: unknown[]) => unknown).apply(model, entry.args);
        } catch {
          // an entity removed earlier in the journal: the remaining edits still apply
        }
      }
    } finally {
      suspended -= 1;
    }
  }
};
