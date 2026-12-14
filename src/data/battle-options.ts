/** The battle screen every browser starts from, and the numbers a new battle is set up with. See docs/domain/battles.md */

import type { BattleType } from "@/model/political/battle/battle-rules";

export type BattleTheatre = "ground" | "sea" | "space";
export type BattleEra = "medieval" | "industrial" | "modern" | "future";
export type SpaceDoctrine = "line" | "missile";

export const DEFAULT_BATTLE_ERA: BattleEra = "medieval";

/** Off-map combined-arms support, one pool per side. `antiAir` is defensive, not a mission. */
export interface BattleSupport {
  artillery: number;
  air: number;
  recon: number;
  ew: number;
  supply: number; // 0..1
  antiAir: number;
}

export const createSupport = (overrides: Partial<BattleSupport> = {}): BattleSupport => ({
  artillery: 0,
  air: 0,
  recon: 0,
  ew: 0,
  supply: 0.8,
  antiAir: 0,
  ...overrides
});

export type SupportMissionKind = "artillery" | "air" | "recon" | "ew";

export const SUPPORT_MISSION_LABELS: Record<SupportMissionKind, string> = {
  artillery: "Artillery",
  air: "Air sortie",
  recon: "Recon",
  ew: "Electronic warfare"
};

/** Ticks between a request and the mission landing: artillery is slowest, recon fastest. */
export const SUPPORT_MISSION_DELAY: Record<SupportMissionKind, number> = {
  artillery: 8,
  air: 4,
  recon: 2,
  ew: 4
};

/** A configured era wins; an Astral map otherwise starts modern. */
export const getBattleEra = (): BattleEra => {
  const configured = typeof options !== "undefined" ? options.map?.battle?.era : undefined;
  if (configured) return configured;
  return typeof options !== "undefined" && options.map?.astral ? "modern" : DEFAULT_BATTLE_ERA;
};

export const DEFAULT_SPACE_DOCTRINE: SpaceDoctrine = "line";
export const SPACE_POPULATION_SCALE = 10; // ships in a population point: keeps a space battalion at 1-30 ships

export const SPACE_DOCTRINES: { id: SpaceDoctrine; label: string; blurb: string; type: BattleType }[] = [
  {
    id: "line",
    label: "Line of Battle",
    blurb: "Capital ships close to broadside range. Shields hold, boarding parties decide.",
    type: "void"
  },
  {
    id: "missile",
    label: "Missile Duel",
    blurb: "Fleets hold the range. Salvo timing, point defence and heat decide.",
    type: "missile"
  }
];

export const BATTLE_SPEEDS = [0.1, 0.2, 0.5, 1, 2, 4, 8, 16]; // playback, ├ù1 the speed a tick is drawn at
export const MAX_FORTUNE = 0.3; // ΓÜÇ still strikes a quarter: at 0.4 it would strike nothing
export const PAUSE_EVENTS = ["clash", "rout", "surrender", "breach", "broken"] as const;
export type PauseEvent = (typeof PAUSE_EVENTS)[number];

/** Copied into each battle when it is set up, and stored in its log */
export interface BattleSettings {
  maxBattalions: number; // the troops are split into no more battalions than that
  minBattalions: number; // and smaller ones when they would make fewer
  maxRounds: number; // a backstop for a battle that neither ends nor dies down
  lullRounds: number; // rounds without losses that end a battle
  orderRounds: number; // an order given by hand stands that long
  planTicks: number; // how far ahead a general plays an open battle through in his mind
  fortune: number; // blows a face of the die adds or takes away; 0: no dice
}

export const DEFAULT_BATTLE_SETTINGS: BattleSettings = {
  maxBattalions: 40,
  minBattalions: 10,
  maxRounds: 600,
  lullRounds: 10,
  orderRounds: 10,
  planTicks: 360,
  fortune: 0.2
};

export type CameraChoice = "follow" | "field";

export interface BattleOptions {
  view: { camera: CameraChoice; speed: number; log: boolean };
  rendering: {
    relief: "hachures" | "contours" | "none";
    shade: boolean;
    light: boolean;
    heights: boolean;
    woods: boolean;
    props: boolean;
    labels: boolean;
    colors: "sides" | "states";
    icons: boolean;
    flags: boolean;
    health: boolean;
    fallen: "fade" | "outline";
    arrows: boolean;
    fire: boolean;
    missiles: boolean;
    clashes: boolean;
    weather: boolean;
    title: boolean;
    scale: boolean;
    north: boolean;
  };
  playback: {
    step: "tick" | "round";
    pause: Record<PauseEvent, boolean>;
  };
  simulation: BattleSettings;
  export: {
    format: "gif" | "svg" | "report";
    quality: "low" | "medium" | "high";
    speed: number;
    camera: CameraChoice;
  };
}

export const DEFAULT_BATTLE_OPTIONS: BattleOptions = {
  view: { camera: "field", speed: 1, log: false },
  rendering: {
    relief: "hachures",
    shade: true,
    light: true,
    heights: true,
    woods: true,
    props: true,
    labels: true,
    colors: "sides",
    icons: true,
    flags: true,
    health: true,
    fallen: "fade",
    arrows: false,
    fire: true,
    missiles: true,
    clashes: true,
    weather: true,
    title: false,
    scale: true,
    north: true
  },
  playback: { step: "tick", pause: { clash: false, rout: false, surrender: false, breach: false, broken: false } },
  simulation: DEFAULT_BATTLE_SETTINGS,
  export: { format: "gif", quality: "medium", speed: 1, camera: "field" }
};

export type BattleLook = BattleOptions["rendering"];
