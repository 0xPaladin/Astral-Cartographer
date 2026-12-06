// The watched battle: the tactical engine on screen with play, pause, step and speed.

import { DEFAULT_BATTLE_OPTIONS, DEFAULT_BATTLE_SETTINGS } from "@/data/battle-options";
import { BATTLE_TACTIC_LABELS } from "@/data/id-labels";
import type { BattleSession } from "@/model/battle/battle";
import { type TacticalOptions, toTacticalSetup } from "@/model/battle/tactical/adapter";
import { type Battle, Battles, ROUND_TICKS } from "@/model/political/battle/battle";
import { BattleTime } from "@/model/political/battle/time";
import { BattleCamera, type Camera } from "@/renderers/battle/battle-camera";
import { BattleOverlayView } from "@/renderers/battle/draw-battle-overlay";
import { BattleSceneView, SIDE_COLORS } from "@/renderers/battle/draw-battle-scene";
import { Dialog } from "@/ui/dialog/dialog";
import { ensureEl, escapeHtml } from "@/utils";

const TICK_MS = 160; // a tick at ×1
const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];
const LOOK = { ...DEFAULT_BATTLE_OPTIONS.rendering, flags: false };

export interface TacticalBattleOptions extends TacticalOptions {
  onFinish: (battle: Battle) => void;
  onCancel?: () => void;
}

let current: Battle | null = null;
let setup: ReturnType<typeof toTacticalSetup> | null = null;
let camera: Camera | null = null;
let playing = false;
let speed = 1;
let lastFrame = 0;
let accumulator = 0;
let frame: number | null = null;
let closed = false;
let callbacks: Pick<TacticalBattleOptions, "onFinish" | "onCancel"> | null = null;

const maxTick = (battle: Battle): number => battle.settings.maxRounds * ROUND_TICKS;

const isOver = (battle: Battle): boolean => Boolean(battle.result) || battle.tick >= maxTick(battle);

const sideLabel = (side: "attackers" | "defenders"): string => (side === "attackers" ? "Attackers" : "Defenders");

const tacticLabel = (battle: Battle, side: "attackers" | "defenders"): string => {
  const tactic = battle[side].tactic;
  return tactic ? (BATTLE_TACTIC_LABELS[tactic] ?? tactic) : "—";
};

const sideBlock = (battle: Battle, side: "attackers" | "defenders"): string => {
  const troops = Battles.getTroops(battle, side);
  const value = (label: string, text: string): string =>
    `<div class="tacticalStat"><span>${label}</span><b>${escapeHtml(text)}</b></div>`;
  return `<div class="tacticalSide ${side}">
    <h4>${sideLabel(side)}</h4>
    ${value("Initial", String(troops.initial))}
    ${value("Left", String(troops.left))}
    ${value("Losses", String(troops.initial - troops.left - troops.captured))}
    ${value("Captured", String(troops.captured))}
    ${value("Morale", `${Math.round(battle[side].morale)}`)}
    ${value("Phase", battle[side].phase)}
    ${value("Tactic", tacticLabel(battle, side))}
  </div>`;
};

const logBlock = (battle: Battle): string =>
  battle.log
    .slice(-10)
    .map(entry => {
      const side = entry.side ? ` · ${entry.side}` : "";
      const params = entry.params ? ` ${Object.values(entry.params).join(" ")}` : "";
      return `<div>t${entry.tick} · ${escapeHtml(entry.event)}${escapeHtml(side)}${escapeHtml(params)}</div>`;
    })
    .join("");

const refresh = (): void => {
  if (!current) return;
  const battle = current;
  ensureEl("tacticalBattleAttackers").innerHTML = sideBlock(battle, "attackers");
  ensureEl("tacticalBattleDefenders").innerHTML = sideBlock(battle, "defenders");
  ensureEl("tacticalBattleStatus").textContent = `${battle.type} · tick ${battle.tick} · round ${battle.round}`;
  ensureEl("tacticalBattleLog").innerHTML = logBlock(battle);
  const over = isOver(battle);
  const play = ensureEl<HTMLButtonElement>("tacticalBattlePlay");
  play.textContent = playing ? "Pause" : "Play";
  play.disabled = over;
  ensureEl<HTMLButtonElement>("tacticalBattleStep").disabled = over;
  ensureEl<HTMLButtonElement>("tacticalBattleBack").disabled = battle.tick === 0;
  ensureEl<HTMLButtonElement>("tacticalBattleFinish").disabled = !over;
};

const updateScene = (): void => {
  if (!current) return;
  const scene = ensureEl<SVGSVGElement>("tacticalBattleScene");
  BattleSceneView.updateBattalions(scene, current, null, 1);
  BattleSceneView.drawLight(scene, current);
  updateOverlay();
  refresh();
};

const updateOverlay = (): void => {
  if (!current || !camera) return;
  BattleOverlayView.draw(ensureEl<SVGSVGElement>("tacticalBattleOverlay"), {
    title: current.name,
    clock: BattleTime.formatClock(current.hour, current.tick),
    viewWidth: camera.view.width,
    look: LOOK
  });
};

const draw = (): void => {
  if (!current) return;
  const scene = ensureEl<SVGSVGElement>("tacticalBattleScene");
  BattleSceneView.setLook(scene, LOOK, SIDE_COLORS, {});
  BattleSceneView.drawField(scene, current.field, current.scene);
  camera = BattleCamera.create(current.field);
  BattleSceneView.setView(scene, current.field, camera.view);
  BattleSceneView.drawBattalions(scene, current, () => {});
  BattleSceneView.updateBattalions(scene, current, null, 1);
  BattleSceneView.drawLight(scene, current);
  updateOverlay();
  refresh();
};

const pause = (): void => {
  playing = false;
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  lastFrame = 0;
  accumulator = 0;
  refresh();
};

const loop = (now: number): void => {
  if (!playing || !current) return;
  if (!lastFrame) lastFrame = now;
  accumulator += (now - lastFrame) * speed;
  lastFrame = now;

  let advanced = false;
  while (accumulator >= TICK_MS && !isOver(current)) {
    accumulator -= TICK_MS;
    Battles.tick(current);
    advanced = true;
    if (!current.result && current.tick >= maxTick(current)) {
      Battles.settleLosses(current);
      break;
    }
  }

  if (advanced) updateScene();
  if (isOver(current)) {
    pause();
    return;
  }
  frame = requestAnimationFrame(loop);
};

const play = (): void => {
  if (!current || isOver(current) || playing) return;
  playing = true;
  lastFrame = 0;
  accumulator = 0;
  frame = requestAnimationFrame(loop);
  refresh();
};

const step = (): void => {
  if (!current || isOver(current)) return;
  pause();
  Battles.tick(current);
  if (!current.result && current.tick >= maxTick(current)) Battles.settleLosses(current);
  updateScene();
};

const stepBack = (): void => {
  if (!current || !setup || current.tick === 0) return;
  pause();
  const target = current.tick - 1;
  const fresh = Battles.create(structuredClone(setup));
  Battles.plan(fresh);
  while (fresh.tick < target && !isOver(fresh)) Battles.tick(fresh);
  current = fresh;
  draw();
};

const setSpeed = (value: string): void => {
  const next = Number(value);
  if (SPEEDS.includes(next)) speed = next;
};

const cleanup = (): void => {
  if (closed) return;
  closed = true;
  playing = false;
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  current = null;
  setup = null;
  camera = null;
  callbacks = null;
  Dialog.destroy("tacticalBattle");
};

const finish = (): void => {
  if (!current || !isOver(current)) return;
  const battle = current;
  const onFinish = callbacks?.onFinish;
  cleanup();
  onFinish?.(battle);
};

const cancel = (): void => {
  const onCancel = callbacks?.onCancel;
  cleanup();
  onCancel?.();
};

export function open(session: BattleSession, options: TacticalBattleOptions): void {
  cleanup();
  closed = false;
  callbacks = { onFinish: options.onFinish, onCancel: options.onCancel };
  setup = toTacticalSetup(session, { ...options, settings: { ...DEFAULT_BATTLE_SETTINGS, ...options.settings } });
  current = Battles.create(setup);
  Battles.plan(current);
  speed = 1;

  Dialog.destroy("tacticalBattle");
  ensureEl("dialogs").insertAdjacentHTML(
    "beforeend",
    `<div id="tacticalBattle" class="dialog stable">
      <style>
        #tacticalBattle { width: min(920px, 92vw); }
        #tacticalBattleStage { position: relative; width: 100%; background: #e8e2d4; border: 1px solid #999; }
        #tacticalBattleScene, #tacticalBattleOverlay { display: block; width: 100%; height: auto; }
        #tacticalBattleOverlay { position: absolute; inset: 0; pointer-events: none; }
        #tacticalBattleSides { display: flex; gap: 1em; margin-top: 0.5em; }
        #tacticalBattleSides > div { flex: 1; padding: 0.4em 0.6em; border: 1px solid #bbb; border-radius: 4px; }
        #tacticalBattleSides .attackers { border-color: #c8473d; }
        #tacticalBattleSides .defenders { border-color: #3f72b3; }
        #tacticalBattleSides h4 { margin: 0 0 0.3em; }
        #tacticalBattleSides .tacticalStat { display: flex; justify-content: space-between; font-size: 0.82em; }
        #tacticalBattleControls { display: flex; flex-wrap: wrap; gap: 0.45em; align-items: center; margin-top: 0.55em; }
        #tacticalBattleLog { margin-top: 0.45em; max-height: 7em; overflow-y: auto; font: 0.76em monospace; background: rgba(0,0,0,0.06); padding: 0.35em 0.5em; border-radius: 3px; }
        #tacticalBattleStatus { margin-left: auto; font-size: 0.82em; color: #555; }
      </style>
      <div id="tacticalBattleSides">
        <div id="tacticalBattleAttackers"></div>
        <div id="tacticalBattleDefenders"></div>
      </div>
      <div id="tacticalBattleStage">
        <svg id="tacticalBattleScene" role="img" aria-label="Battlefield"></svg>
        <svg id="tacticalBattleOverlay" aria-hidden="true"></svg>
      </div>
      <div id="tacticalBattleControls">
        <button id="tacticalBattlePlay" class="btn">Play</button>
        <button id="tacticalBattleStep" class="btn">Step</button>
        <button id="tacticalBattleBack" class="btn">Step back</button>
        <label>Speed
          <select id="tacticalBattleSpeed">${SPEEDS.map(value => `<option value="${value}"${value === 1 ? " selected" : ""}>×${value}</option>`).join("")}</select>
        </label>
        <span id="tacticalBattleStatus"></span>
        <button id="tacticalBattleFinish" class="btn" disabled>Finish battle</button>
        <button id="tacticalBattleClose" class="btn">Close</button>
      </div>
      <div id="tacticalBattleLog"></div>
    </div>`
  );

  draw();
  Dialog.open("tacticalBattle", {
    title: "Battle",
    resizable: true,
    width: "fit-content",
    position: { my: "center", at: "center", of: "#map" },
    onClose: cancel
  });

  ensureEl("tacticalBattlePlay").addEventListener("click", () => (playing ? pause() : play()));
  ensureEl("tacticalBattleStep").addEventListener("click", step);
  ensureEl("tacticalBattleBack").addEventListener("click", stepBack);
  ensureEl("tacticalBattleSpeed").addEventListener("change", event =>
    setSpeed((event.target as HTMLSelectElement).value)
  );
  ensureEl("tacticalBattleFinish").addEventListener("click", finish);
  ensureEl("tacticalBattleClose").addEventListener("click", cancel);
}

export const TacticalBattle = { open };
