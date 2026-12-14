// The watched battle: the tactical engine on screen, with generals, orders and playback.

import {
  DEFAULT_BATTLE_OPTIONS,
  DEFAULT_BATTLE_SETTINGS,
  PAUSE_EVENTS,
  type PauseEvent,
  SPACE_DOCTRINES,
  SUPPORT_MISSION_LABELS,
  type SupportMissionKind
} from "@/data/battle-options";
import { BATTLE_ORDER_LABELS, BATTLE_TACTIC_LABELS, BATTLE_TYPE_LABELS, WEATHER_LABELS } from "@/data/id-labels";
import type { BattleSession } from "@/model/battle/battle";
import { type TacticalOptions, toTacticalSetup } from "@/model/battle/tactical/adapter";
import {
  type Battle,
  type BattleRegiment,
  Battles,
  type Intervention,
  ROUND_TICKS,
  type TaskKind
} from "@/model/political/battle/battle";
import {
  BATTLE_TYPES,
  type BattleType,
  COMMANDS,
  type Command,
  type Side
} from "@/model/political/battle/battle-rules";
import { SURROUND } from "@/model/political/battle/battle-scale";
import { Battlefields } from "@/model/political/battle/battlefield";
import type { TacticName } from "@/model/political/battle/formations";
import { Generals } from "@/model/political/battle/general";
import { Support } from "@/model/political/battle/support";
import { BattleTime } from "@/model/political/battle/time";
import { WEATHERS, type Weather } from "@/model/political/battle/weather";
import type { Regiment } from "@/model/political/military-generator";
import { BattleCamera, type Camera } from "@/renderers/battle/battle-camera";
import { BattleOverlayView } from "@/renderers/battle/draw-battle-overlay";
import { BattleSceneView, SIDE_COLORS } from "@/renderers/battle/draw-battle-scene";
import { stateEmblemIcon } from "@/renderers/draw-emblems";
import { Dialog } from "@/ui/dialog/dialog";
import { ensureEl, escapeHtml } from "@/utils";

const TICK_MS = 160; // a tick at ×1
const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];
const LOOK = { ...DEFAULT_BATTLE_OPTIONS.rendering, flags: false };
const LOOK_SPACE = {
  ...DEFAULT_BATTLE_OPTIONS.rendering,
  relief: "none" as const,
  woods: false,
  props: false,
  light: false,
  weather: false,
  flags: false
};
const MORALE_STEP = 5;
const TASKS: { task: TaskKind; label: string }[] = [
  { task: "hold", label: "Hold" },
  { task: "defend", label: "Defend" },
  { task: "skirmish", label: "Skirmish" },
  { task: "fortify", label: "Fortify" },
  { task: "retreat", label: "Retreat" },
  { task: "surrender", label: "Surrender" },
  { task: "move", label: "Move here" },
  { task: "attack", label: "Attack here" }
];
type InterventionChange = Intervention extends infer T ? (T extends Intervention ? Omit<T, "tick"> : never) : never;

export interface TacticalBattleOptions extends TacticalOptions {
  onFinish: (battle: Battle) => void;
  onCancel?: () => void;
}

let current: Battle | null = null;
let setup: ReturnType<typeof toTacticalSetup> | null = null;
let sourceSession: BattleSession | null = null;
let camera: Camera | null = null;
let playing = false;
let speed = 1;
let lastFrame = 0;
let accumulator = 0;
let frame: number | null = null;
let closed = false;
let callbacks: Pick<TacticalBattleOptions, "onFinish" | "onCancel"> | null = null;
let hour = 12;
let selected = new Set<number>();
let script: Intervention[] = [];
let pending: Intervention[] = [];
let targeting: TaskKind | null = null;
let pausedOn: string | null = null;
let menuOpen = false;
let menuSide: Side | null = null;

const maxTick = (battle: Battle): number => battle.settings.maxRounds * ROUND_TICKS;

const isOver = (battle: Battle): boolean => Boolean(battle.result) || battle.tick >= maxTick(battle);

const lookFor = (battle: Battle) => (battle.theatre === "space" ? LOOK_SPACE : LOOK);

const doctrineLabel = (battle: Battle): string =>
  SPACE_DOCTRINES.find(doctrine => doctrine.id === battle.doctrine)?.label ?? "Line of Battle";

const sideLabel = (side: Side): string => (side === "attackers" ? "Attackers" : "Defenders");
const suffix = (side: Side): string => (side === "attackers" ? "Attackers" : "Defenders");
const sideColor = (side: Side): string => SIDE_COLORS[side];

const stateIdOf = (battle: Battle, side: Side): number => battle[side].regiments[0]?.state ?? 0;

const sideName = (battle: Battle, side: Side): string => {
  const state = pack.states[stateIdOf(battle, side)];
  return state?.fullName || state?.name || sideLabel(side);
};

const sideEmblem = (battle: Battle, side: Side): string => {
  const id = stateIdOf(battle, side);
  if (id > 0 && pack.states[id]?.coa) return stateEmblemIcon(id);
  return `<span class="tacticalShieldFallback" style="--side-color:${sideColor(side)}"></span>`;
};

const signed = (value: number): string => (value > 0 ? `+${value}` : String(value));

const tacticLabel = (battle: Battle, side: Side): string => {
  const tactic = Generals.getHandTactic(battle, side) ?? battle[side].plan.tactic ?? battle[side].tactic;
  return tactic ? (BATTLE_TACTIC_LABELS[tactic] ?? tactic) : "General's choice";
};

const tacticOptions = (battle: Battle, side: Side): { value: string; label: string }[] => {
  const tactics = Generals.getTactics(battle, side);
  const options = [{ value: "", label: "General's choice" }];
  for (const tactic of tactics) options.push({ value: tactic, label: BATTLE_TACTIC_LABELS[tactic] ?? tactic });
  const currentTactic = battle[side].tactic;
  if (currentTactic && !tactics.includes(currentTactic))
    options.push({ value: currentTactic, label: BATTLE_TACTIC_LABELS[currentTactic] ?? currentTactic });
  return options;
};

const selectedBattalions = (): NonNullable<Battle["battalions"]> => {
  if (!current) return [];
  return current.battalions.filter(battalion => selected.has(battalion.id));
};

const selectionText = (): string => {
  const battalions = selectedBattalions();
  if (!battalions.length) return targeting ? `Click the field to ${targeting}` : "No battalion selected";
  const sides = [...new Set(battalions.map(battalion => battalion.side))].join(", ");
  return `${battalions.length} battalion${battalions.length === 1 ? "" : "s"} · ${sides}`;
};

const logBlock = (battle: Battle): string =>
  battle.log
    .slice(-12)
    .map(entry => {
      const side = entry.side ? ` · ${entry.side}` : "";
      const params = entry.params ? ` ${Object.values(entry.params).join(" ")}` : "";
      return `<div>t${entry.tick} · ${escapeHtml(entry.event)}${escapeHtml(side)}${escapeHtml(params)}</div>`;
    })
    .join("");

const sideCardMarkup = (side: Side): string => {
  const name = suffix(side);
  return `<div class="tacticalSideCard ${side}" style="--side-color:${sideColor(side)}">
    <div class="tacticalShield" id="tacticalEmblem${name}"></div>
    <div class="tacticalSideText">
      <div class="tacticalArmyName" id="tacticalArmy${name}">${sideLabel(side)}</div>
      <button class="tacticalTacticBadge" id="tacticalTactic${name}" type="button"></button>
      <div class="tacticalStatLine">
        <div class="tacticalMoraleTrack"><span class="tacticalMoraleFill" id="tacticalMoraleFill${name}"></span></div>
        <span class="tacticalUnitCount" id="tacticalTroops${name}">0 / 0</span>
      </div>
    </div>
  </div>`;
};

const rosterMarkup = (battle: Battle, side: Side): string => {
  const rows = battle[side].regiments
    .map(regiment => {
      const start = Object.values(regiment.troops).reduce((sum, count) => sum + count, 0);
      const left = battle.battalions
        .filter(
          battalion =>
            battalion.side === side && battalion.regiment === regiment.i && battalion.state === regiment.state
        )
        .reduce((sum, battalion) => sum + battalion.troops, 0);
      return `<div class="tacticalRegiment">
        <span class="tacticalRegimentName">${escapeHtml(regiment.name)}</span>
        <span class="tacticalRegimentCount">${left} / ${start} <em>${signed(left - start)}</em></span>
        <button type="button" class="tacticalRegimentRemove" data-state="${regiment.state}" data-regiment="${regiment.i}" data-tip="Remove regiment">✕</button>
      </div>`;
    })
    .join("");
  return rows || `<div class="tacticalEmpty">No regiments</div>`;
};

const menuMarkup = (battle: Battle, side: Side): string => {
  // the fleet is already drawn up: only orders, tasks and morale can still be given
  const tacticItems = battle.tick
    ? ""
    : `<div class="tacticalMenuHeader">Tactic</div>${tacticOptions(battle, side)
        .map(option => {
          const active = (battle[side].tactic ?? "") === option.value ? " active" : "";
          return `<button type="button" class="tacticalMenuItem${active}" data-action="tactic" data-value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</button>`;
        })
        .join("")}`;
  const commands = Object.keys(COMMANDS[battle.type][side])
    .map(command => {
      const label = BATTLE_ORDER_LABELS[command as Command] ?? command;
      return `<button type="button" class="tacticalMenuItem" data-action="order" data-value="${escapeHtml(command)}">${escapeHtml(label)}</button>`;
    })
    .join("");
  const tasks = TASKS.filter(task => !(battle.theatre === "space" && task.task === "fortify"))
    .map(
      task =>
        `<button type="button" class="tacticalMenuItem" data-action="task" data-value="${task.task}">${escapeHtml(task.label)}</button>`
    )
    .join("");
  return `${tacticItems}
    <div class="tacticalMenuHeader">Orders</div>${commands}
    <div class="tacticalMenuHeader">Battalions</div>${tasks}
    <div class="tacticalMenuHeader">Morale</div>
    <div class="tacticalMenuRow">
      <button type="button" class="tacticalMenuItem" data-action="morale" data-value="-${MORALE_STEP}">Morale −${MORALE_STEP}</button>
      <button type="button" class="tacticalMenuItem" data-action="morale" data-value="${MORALE_STEP}">Morale +${MORALE_STEP}</button>
    </div>
    ${supportMarkup(battle, side)}`;
};

const SUPPORT_KINDS: SupportMissionKind[] = ["artillery", "air", "recon", "ew"];

const supportMarkup = (battle: Battle, side: Side): string => {
  if (battle.theatre === "space" || battle.era === "medieval") return "";
  const support = battle.support[side];
  if (!support) return "";
  const pending = battle.supportMissions.filter(mission => mission.side === side).length;
  return `<div class="tacticalMenuHeader">Support${pending ? ` (${pending} in flight)` : ""}</div>
    <div class="tacticalMenuRow">${SUPPORT_KINDS.map(kind => {
      const count = support[kind];
      return `<button type="button" class="tacticalMenuItem" data-action="support" data-value="${kind}" ${count <= 0 ? "disabled" : ""}>${escapeHtml(SUPPORT_MISSION_LABELS[kind])} (${count})</button>`;
    }).join("")}</div>`;
};

const applySelection = (): void => {
  if (!current) return;
  const scene = ensureEl<SVGSVGElement>("tacticalBattleScene");
  const ids = [...selected].filter(id => current!.battalions.some(battalion => battalion.id === id));
  selected = new Set(ids);
  BattleSceneView.selectBattalions(scene, current, ids);
  BattleSceneView.drawSelection(scene, current, { box: null, handle: null });
};

const closeMenu = (): void => {
  menuOpen = false;
  menuSide = null;
  ensureEl("tacticalMenu").hidden = true;
};

const refresh = (): void => {
  if (!current) return;
  const battle = current;

  for (const side of ["attackers", "defenders"] as const) {
    const name = suffix(side);
    const troops = Battles.getTroops(battle, side);
    ensureEl(`tacticalArmy${name}`).textContent = sideName(battle, side);
    ensureEl(`tacticalEmblem${name}`).innerHTML = sideEmblem(battle, side);
    ensureEl(`tacticalTactic${name}`).textContent = tacticLabel(battle, side);
    ensureEl(`tacticalTroops${name}`).textContent =
      `${troops.left} / ${troops.initial} ${signed(troops.left - troops.initial)}`;
    ensureEl<HTMLElement>(`tacticalMoraleFill${name}`).style.width =
      `${Math.max(0, Math.min(100, battle[side].morale))}%`;
    ensureEl(`tacticalPower${name}`).textContent = String(Math.round(battle[side].power));
  }

  const attackerPower = Math.max(0, battle.attackers.power);
  const defenderPower = Math.max(0, battle.defenders.power);
  const totalPower = Math.max(1, attackerPower + defenderPower);
  const attackerShare = attackerPower / totalPower;
  const defenderShare = defenderPower / totalPower;
  const attackerBar = ensureEl<HTMLElement>("tacticalPowerBarAttackers");
  attackerBar.style.width = `${(attackerShare * 100).toFixed(1)}%`;
  attackerBar.style.opacity = String(0.45 + attackerShare * 0.55);
  attackerBar.style.background = sideColor("attackers");
  const defenderBar = ensureEl<HTMLElement>("tacticalPowerBarDefenders");
  defenderBar.style.width = `${(defenderShare * 100).toFixed(1)}%`;
  defenderBar.style.opacity = String(0.45 + defenderShare * 0.55);
  defenderBar.style.background = sideColor("defenders");

  ensureEl("tacticalBattleTitle").textContent = battle.name;
  const stopped = isOver(battle)
    ? battle.result
      ? " · battle over"
      : " · time is up"
    : pausedOn
      ? ` · paused: ${pausedOn}`
      : "";
  ensureEl("tacticalBattleStatus").textContent =
    `${battle.theatre === "space" ? doctrineLabel(battle) : battle.type} · Round ${battle.round} · tick ${battle.tick}${stopped}`;
  ensureEl("tacticalSelection").textContent = selectionText();

  const over = isOver(battle);
  const play = ensureEl<HTMLButtonElement>("tacticalBattlePlay");
  play.textContent = over
    ? battle.result
      ? "Battle over"
      : "Time is up"
    : playing
      ? "Pause"
      : battle.tick === 0
        ? "Start battle"
        : "Play";
  play.disabled = over;
  ensureEl<HTMLButtonElement>("tacticalBattleStep").disabled = over;
  ensureEl<HTMLButtonElement>("tacticalBattleBack").disabled = battle.tick === 0;
  ensureEl<HTMLButtonElement>("tacticalBattleFinish").disabled = !over;
  ensureEl<HTMLButtonElement>("tacticalBattleTargeting").hidden = !targeting;

  const speedInput = ensureEl<HTMLInputElement>("tacticalBattleSpeed");
  speedInput.value = String(Math.max(0, SPEEDS.indexOf(speed)));
  ensureEl("tacticalBattleSpeedValue").textContent = `×${speed}`;

  const hourSelect = ensureEl<HTMLSelectElement>("tacticalHour");
  hourSelect.value = String(battle.hour);
  hourSelect.disabled = battle.tick !== 0;
  const weatherSelect = ensureEl<HTMLSelectElement>("tacticalWeather");
  weatherSelect.value = battle.weather;
  weatherSelect.disabled = battle.tick !== 0;
  const typeSelect = ensureEl<HTMLSelectElement>("tacticalBattleType");
  typeSelect.value = battle.type;
  typeSelect.disabled = battle.tick !== 0 || isOver(battle);

  ensureEl("tacticalRosterAttackers").innerHTML = rosterMarkup(battle, "attackers");
  ensureEl("tacticalRosterDefenders").innerHTML = rosterMarkup(battle, "defenders");
  ensureEl("tacticalRosterTotalAttackers").textContent = `${Battles.getTroops(battle, "attackers").left}`;
  ensureEl("tacticalRosterTotalDefenders").textContent = `${Battles.getTroops(battle, "defenders").left}`;
  ensureEl("tacticalBattleLog").innerHTML = logBlock(battle);

  const menu = ensureEl("tacticalMenu");
  if (menuOpen && menuSide) {
    menu.hidden = false;
    menu.classList.toggle("defenders", menuSide === "defenders");
    menu.innerHTML = menuMarkup(battle, menuSide);
  } else {
    menu.hidden = true;
  }
};

const updateScene = (): void => {
  if (!current) return;
  const scene = ensureEl<SVGSVGElement>("tacticalBattleScene");
  BattleSceneView.updateBattalions(scene, current, null, 1);
  BattleSceneView.drawLight(scene, current);
  applySelection();
  updateOverlay();
  refresh();
};

const updateOverlay = (): void => {
  if (!current || !camera) return;
  BattleOverlayView.draw(ensureEl<SVGSVGElement>("tacticalBattleOverlay"), {
    title: current.name,
    clock: BattleTime.formatClock(current.hour, current.tick),
    viewWidth: camera.view.width,
    look: lookFor(current),
    space: current.theatre === "space",
    scale: current.field.scale
  });
};

const draw = (): void => {
  if (!current) return;
  const scene = ensureEl<SVGSVGElement>("tacticalBattleScene");
  BattleSceneView.setLook(scene, lookFor(current), SIDE_COLORS, {});
  BattleSceneView.drawField(scene, current.field, current.theatre === "space" ? null : current.scene);
  camera = BattleCamera.create(current.field);
  BattleSceneView.setView(scene, current.field, camera.view);
  BattleSceneView.drawBattalions(scene, current, () => {});
  BattleSceneView.updateBattalions(scene, current, null, 1);
  BattleSceneView.drawLight(scene, current);
  applySelection();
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

const applyIntervention = (change: InterventionChange): void => {
  if (!current || !setup) return;
  const tick = current.tick;
  script = script.filter(entry => entry.tick <= tick);
  pending = pending.filter(entry => entry.tick > tick);
  const applied = { ...change, tick } as Intervention;
  Battles.intervene(current, applied);
  script.push(applied);
  if (!tick) {
    selected.clear();
    targeting = null;
    pausedOn = null;
    draw();
  } else {
    updateScene();
  }
};

const advanceOnce = (): void => {
  if (!current) return;
  const before = current.log.length;
  Battles.applyDue(current, pending);
  Battles.tick(current);
  if (!current.result && current.tick >= maxTick(current)) Battles.settleLosses(current);
  const pauseEvent = current.log
    .slice(before)
    .find(
      entry =>
        (PAUSE_EVENTS as readonly string[]).includes(entry.event) &&
        DEFAULT_BATTLE_OPTIONS.playback.pause[entry.event as PauseEvent]
    );
  if (pauseEvent) {
    pausedOn = pauseEvent.event;
    pause();
  }
};

const loop = (now: number): void => {
  if (!playing || !current) return;
  if (!lastFrame) lastFrame = now;
  accumulator += (now - lastFrame) * speed;
  lastFrame = now;

  let advanced = false;
  while (accumulator >= TICK_MS && !isOver(current) && !pausedOn) {
    accumulator -= TICK_MS;
    advanceOnce();
    advanced = true;
  }

  if (advanced) updateScene();
  if (isOver(current) || pausedOn) {
    pause();
    return;
  }
  frame = requestAnimationFrame(loop);
};

const play = (): void => {
  if (!current || isOver(current) || playing) return;
  playing = true;
  pausedOn = null;
  lastFrame = 0;
  accumulator = 0;
  frame = requestAnimationFrame(loop);
  refresh();
};

const step = (): void => {
  if (!current || isOver(current)) return;
  pause();
  pausedOn = null;
  advanceOnce();
  updateScene();
};

const stepBack = (): void => {
  if (!current || !setup || current.tick === 0) return;
  pause();
  const target = current.tick - 1;
  const fresh = Battles.create(structuredClone(setup));
  if (hour !== fresh.hour) Battles.setHour(fresh, hour);
  const replay = [...script];
  Battles.applyDue(fresh, replay);
  Battles.plan(fresh);
  while (fresh.tick < target && !isOver(fresh)) {
    Battles.tick(fresh);
    Battles.applyDue(fresh, replay);
  }
  current = fresh;
  pending = script.filter(entry => entry.tick > fresh.tick);
  selected.clear();
  targeting = null;
  pausedOn = null;
  draw();
};

const setSpeed = (value: string): void => {
  const next = Number(value);
  if (SPEEDS.includes(next)) speed = next;
  ensureEl("tacticalBattleSpeedValue").textContent = `×${speed}`;
};

const issueTask = (task: TaskKind, x: number, y: number, target: string | null): void => {
  const battalions = selectedBattalions();
  if (!battalions.length) return;
  applyIntervention({
    kind: "task",
    battalions: battalions.map(battalion => battalion.key),
    task,
    x,
    y,
    target
  });
};

const startTask = (task: TaskKind): void => {
  if (!current || isOver(current) || !selected.size) return;
  if (task === "move" || task === "attack") {
    targeting = task;
    refresh();
    return;
  }
  const battalions = selectedBattalions();
  const x = battalions.reduce((sum, battalion) => sum + battalion.x, 0) / battalions.length;
  const y = battalions.reduce((sum, battalion) => sum + battalion.y, 0) / battalions.length;
  issueTask(task, x, y, null);
};

const fieldPoint = (event: MouseEvent): [number, number] => {
  const scene = ensureEl<SVGSVGElement>("tacticalBattleScene");
  const point = scene.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const field = point.matrixTransform(scene.getScreenCTM()!.inverse());
  const [dx, dy] = current?.scene ? [SURROUND[0] * current.field.cell, SURROUND[1] * current.field.cell] : [0, 0];
  return [field.x - dx, field.y - dy];
};

const clickField = (event: MouseEvent): void => {
  if (!current) return;
  closeMenu();
  const element = (event.target as Element).closest("g.battleBattalion") as SVGGElement | null;
  const raw = element?.dataset.id;
  const id = raw === undefined ? null : Number(raw);
  const clicked = id === null ? undefined : current.battalions.find(battalion => battalion.id === id);
  const [x, y] = fieldPoint(event);

  if (targeting) {
    const first = selectedBattalions()[0];
    const target = clicked && first && clicked.side !== first.side ? clicked.key : null;
    const [tx, ty] = target && clicked ? [clicked.x, clicked.y] : [x, y];
    issueTask(targeting, tx, ty, target);
    targeting = null;
    refresh();
    return;
  }

  if (id === null) {
    selected.clear();
    applySelection();
    refresh();
    return;
  }
  if (selected.has(id)) selected.delete(id);
  else selected.add(id);
  applySelection();
  refresh();
};

const cleanup = (): void => {
  if (closed) return;
  closed = true;
  playing = false;
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  current = null;
  setup = null;
  sourceSession = null;
  camera = null;
  callbacks = null;
  selected = new Set();
  script = [];
  pending = [];
  targeting = null;
  pausedOn = null;
  menuOpen = false;
  menuSide = null;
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

const toggleMenu = (side: Side): void => {
  if (menuOpen && menuSide === side) {
    closeMenu();
    refresh();
    return;
  }
  menuOpen = true;
  menuSide = side;
  refresh();
};

const fieldForType = (type: BattleType): ReturnType<typeof Battlefields.createSpace> => {
  if (type === "naval") return Battlefields.createEmpty("sea");
  if (type === "air") return Battlefields.createEmpty("sky");
  if (type === "void" || type === "missile") return Battlefields.createSpace(current?.seed ?? 0);
  return Battlefields.createMapField(current?.x ?? 0, current?.y ?? 0);
};

const restart = (): void => {
  if (!setup) return;
  pause();
  const fresh = Battles.create(structuredClone(setup));
  if (hour !== fresh.hour) Battles.setHour(fresh, hour);
  current = fresh;
  Battles.plan(current);
  hour = current.hour;
  selected.clear();
  script = [];
  pending = [];
  targeting = null;
  pausedOn = null;
  menuOpen = false;
  menuSide = null;
  draw();
};

const toBattleRegiment = (regiment: Regiment): BattleRegiment => {
  const types = sourceSession?.unitTypes ?? {};
  const troops: Record<string, number> = {};
  for (const block of regiment.units ?? []) {
    if (block.type === "fleet" || block.hp <= 0) continue;
    const quantity = types[block.type]?.quantity ?? 100;
    troops[block.type] = (troops[block.type] ?? 0) + Math.max(1, Math.round(block.hp * quantity));
  }
  return {
    state: regiment.state,
    i: regiment.i,
    name: regiment.name,
    icon: regiment.icon ?? "",
    troops,
    upkeep: 1,
    stability: 0.5,
    distance: 0
  };
};

const addRegiment = (side: Side, regiment: BattleRegiment): void => {
  if (!current || !regiment.troops || Object.values(regiment.troops).every(count => count <= 0)) return;
  const change = { tick: current.tick, kind: "add", side, regiment } as Intervention;
  Battles.intervene(current, change);
  script.push(change);
  draw();
};

const removeRegiment = (state: number, regiment: number): void => {
  if (!current) return;
  const change = { tick: current.tick, kind: "withdraw", state, regiment } as Intervention;
  Battles.intervene(current, change);
  script.push(change);
  draw();
};

const openReinforcementSelector = (side: Side): void => {
  if (!current || !sourceSession) return;
  const included = new Set(
    [...current.attackers.regiments, ...current.defenders.regiments].map(r => `${r.state}-${r.i}`)
  );
  const rows = pack.states
    .filter(state => state.military && !state.removed)
    .flatMap(state => state.military!)
    .filter(regiment => !included.has(`${regiment.state}-${regiment.i}`))
    .map(regiment => {
      const state = pack.states[regiment.state];
      return `<button type="button" class="tacticalReinforceAdd" data-state="${regiment.state}" data-regiment="${regiment.i}">
        <span>${escapeHtml(regiment.name)}</span><em>${escapeHtml(state?.name ?? "")}</em><b>${regiment.a ?? 0}</b>
      </button>`;
    })
    .join("");
  Dialog.destroy("tacticalReinforcements");
  ensureEl("dialogs").insertAdjacentHTML(
    "beforeend",
    `<div id="tacticalReinforcements" class="dialog stable">
      <style>
        #tacticalReinforcements { width: 34em; max-width: 92vw; background: #0a1020; color: #e6edf9; padding: 6px; }
        .tacticalReinforceAdd { display: grid; grid-template-columns: 1fr auto auto; gap: 8px; width: 100%; padding: 4px 6px; border: 0; border-bottom: 1px solid #223553; background: none; color: inherit; text-align: left; cursor: pointer; font-size: .84em; }
        .tacticalReinforceAdd:hover { background: #192a48; }
        .tacticalReinforceAdd em { font-style: normal; color: #8fa6c9; }
        .tacticalReinforceAdd b { min-width: 3em; text-align: right; }
      </style>
      ${rows || `<div style="padding:8px;opacity:.7;">No regiments available</div>`}
    </div>`
  );
  for (const button of ensureEl("tacticalReinforcements").querySelectorAll<HTMLButtonElement>(".tacticalReinforceAdd"))
    button.addEventListener("click", () => {
      const state = Number(button.dataset.state);
      const i = Number(button.dataset.regiment);
      const regiment = pack.states[state]?.military?.find(entry => entry.i === i);
      if (!regiment) return;
      addRegiment(side, toBattleRegiment(regiment));
      Dialog.close("tacticalReinforcements");
    });
  Dialog.open("tacticalReinforcements", {
    title: "Add regiment",
    resizable: false,
    width: "fit-content",
    position: { my: "center", at: "center", of: ensureEl("tacticalBattle") }
  });
};

export function open(session: BattleSession, options: TacticalBattleOptions): void {
  cleanup();
  closed = false;
  callbacks = { onFinish: options.onFinish, onCancel: options.onCancel };
  sourceSession = session;
  setup = toTacticalSetup(session, { ...options, settings: { ...DEFAULT_BATTLE_SETTINGS, ...options.settings } });
  current = Battles.create(setup);
  Battles.plan(current);
  hour = current.hour;
  speed = 1;
  selected = new Set();
  script = [];
  pending = [];
  targeting = null;
  pausedOn = null;
  menuOpen = false;
  menuSide = null;

  const space = current.theatre === "space";
  const era = current.era;
  const modernTypes = new Set<BattleType>(["meeting", "hastyDefence", "urban"]);
  const groundTypes = BATTLE_TYPES.filter(
    type => type !== "void" && type !== "missile" && (era !== "medieval" || !modernTypes.has(type))
  );
  const typeOptions = (space ? ["void", "missile"] : groundTypes)
    .map(type => `<option value="${type}">${escapeHtml(BATTLE_TYPE_LABELS[type as BattleType] ?? type)}</option>`)
    .join("");
  const weatherOptions = WEATHERS.map(
    weather => `<option value="${weather}">${escapeHtml(WEATHER_LABELS[weather])}</option>`
  ).join("");
  const hourOptions = Array.from(
    { length: 24 },
    (_, value) => `<option value="${value}">${String(value).padStart(2, "0")}:00</option>`
  ).join("");

  Dialog.destroy("tacticalBattle");
  ensureEl("dialogs").insertAdjacentHTML(
    "beforeend",
    `<div id="tacticalBattle" class="dialog stable">
      <style>
        #tacticalBattle { display: flex; flex-direction: column; width: min(1180px, 98vw); height: min(90vh, 1000px); min-height: 620px; padding: 0; background: #0a1020; color: #e6edf9; border-color: #2a3c5e; }
        #tacticalHeader { display: flex; align-items: stretch; gap: 8px; flex: 0 0 auto; width: 100%; min-height: 64px; max-height: 86px; padding: 8px; box-sizing: border-box; background: linear-gradient(180deg, #111a2e, #0a1020); border-bottom: 1px solid #2a3c5e; }
        .tacticalSideCard { display: flex; align-items: center; gap: 6px; flex: 1 1 0; min-width: 0; padding: 5px 7px; border: 1px solid var(--side-color); border-radius: 4px; background: color-mix(in srgb, var(--side-color) 12%, #0a1020); --side-ink: #0a1020; }
        .tacticalShield { display: flex; align-items: center; justify-content: center; width: 36px; height: 40px; flex: none; filter: drop-shadow(0 1px 1px #0008); }
        .tacticalShield .coaIcon { width: 36px !important; height: 36px !important; }
        .tacticalShieldFallback { display: block; width: 28px; height: 32px; border: 2px solid var(--side-color); border-radius: 4px 4px 50% 50%; background: color-mix(in srgb, var(--side-color) 25%, #0a1020); }
        .tacticalSideText { min-width: 0; flex: 1; }
        .tacticalArmyName { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: bold; font-size: .92em; }
        .tacticalTacticBadge { display: inline-block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 1px 6px; margin: 1px 0; border: 1px solid #0005; border-radius: 3px; background: #e8e2d4; color: #222; font-size: .78em; cursor: pointer; }
        .tacticalStatLine { display: flex; align-items: center; gap: 6px; min-width: 0; }
        .tacticalMoraleTrack { flex: 1 1 auto; min-width: 0; height: 6px; border-radius: 3px; background: #07101e; border: 1px solid #0006; overflow: hidden; }
        .tacticalMoraleFill { display: block; height: 100%; background: #43b06b; transition: width .2s; }
        .tacticalUnitCount { flex: 0 0 auto; white-space: nowrap; font-size: .78em; font-weight: bold; color: #d8e4f8; }
        #tacticalTitleBlock { flex: 0 0 auto; width: 30%; min-width: 0; text-align: center; align-self: center; }
        #tacticalBattleTitle { font-size: 1.1em; font-weight: bold; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .tacticalPowerGauge { display: flex; width: 100%; height: 9px; margin: 3px 0 1px; border: 1px solid #0007; border-radius: 5px; overflow: hidden; background: #07101e; }
        .tacticalPowerGauge span { display: block; height: 100%; transition: width .25s, opacity .25s; }
        .tacticalPowers { display: flex; justify-content: space-between; gap: 10px; font-size: .76em; }
        .tacticalPowers .attackers { color: #ff8b80; }
        .tacticalPowers .defenders { color: #8fbaff; }
        #tacticalFieldWrap { position: relative; display: flex; flex: 1 1 auto; min-height: 0; width: 100%; overflow: hidden; border-top: 1px solid #2a3c5e; border-bottom: 1px solid #2a3c5e; background: #050811; }
        #tacticalBattleScene, #tacticalBattleOverlay { display: block; width: 100%; height: 100%; }
        #tacticalBattleOverlay { position: absolute; inset: 0; pointer-events: none; }
        #tacticalMenu { position: absolute; z-index: 20; top: 8px; left: 10px; width: 236px; max-height: min(460px, 62vh); overflow-y: auto; padding: 4px; background: #111a2e; color: #e6edf9; border: 1px solid #4a648e; border-radius: 4px; box-shadow: 0 6px 20px #000a; }
        #tacticalMenu.defenders { left: auto; right: 10px; }
        .tacticalMenuHeader { margin: 5px 4px 2px; color: #8fa6c9; font-size: .72em; text-transform: uppercase; letter-spacing: .04em; }
        .tacticalMenuItem { display: block; width: 100%; padding: 3px 6px; border: 0; border-radius: 3px; background: none; color: inherit; text-align: left; cursor: pointer; font-size: .82em; }
        .tacticalMenuItem:hover, .tacticalMenuItem.active { background: #23395d; }
        .tacticalMenuRow { display: flex; gap: 2px; }
        .tacticalMenuRow .tacticalMenuItem { flex: 1; text-align: center; }
        #tacticalToolbar { display: flex; flex: 0 0 auto; flex-wrap: wrap; align-items: center; gap: 6px; width: 100%; min-height: 44px; max-height: 60px; padding: 6px 8px; box-sizing: border-box; overflow: hidden; border-bottom: 1px solid #2a3c5e; }
        #tacticalToolbar button, #tacticalToolbar select { border: 1px solid #3d557d; border-radius: 3px; background: #16233b; color: #e6edf9; padding: 3px 7px; font-size: .82em; }
        #tacticalToolbar button:disabled { opacity: .45; }
        #tacticalBattlePlay { font-weight: bold; }
        .tacticalType { flex: 0 0 auto; }
        #tacticalToolbar .tacticalType { width: 16em; min-width: 16em; max-width: 16em; height: auto; min-height: 1.9em; font-size: .9em; padding: 3px 6px; }
        .tacticalTimeControls { display: flex; align-items: center; gap: 6px; }
        .tacticalActions { display: flex; align-items: center; gap: 4px; margin-left: auto; }
        .tacticalSpeed { display: flex; align-items: center; gap: 5px; }
        .tacticalSpeed input { width: 110px; accent-color: #6b9bd2; }
        #tacticalSelection { font-size: .8em; color: #9fb3d1; }
        #tacticalBattleStatus { font-size: .78em; color: #8fa6c9; }
        #tacticalBottom { display: flex; flex-direction: column; flex: 0 0 auto; width: 100%; min-height: 110px; max-height: 190px; margin-top: auto; overflow: auto; }
        #tacticalRosters { display: grid; grid-template-columns: 1fr 1fr; flex: 1 1 auto; gap: 8px; min-height: 96px; max-height: 140px; padding: 6px 8px; box-sizing: border-box; }
        .tacticalRosterPanel { border: 1px solid #2a3c5e; border-radius: 4px; background: #0d1628; overflow: hidden; }
        .tacticalRosterPanel.attackers { border-top: 2px solid #c8473d; }
        .tacticalRosterPanel.defenders { border-top: 2px solid #3f72b3; }
        .tacticalRosterHeader { display: flex; justify-content: space-between; align-items: center; padding: 4px 7px; font-weight: bold; font-size: .82em; background: #14213a; }
        .tacticalRosterActions { display: flex; align-items: center; gap: 6px; font-weight: normal; }
        .tacticalAddRegiment, .tacticalRegimentRemove { padding: 0 5px; border: 1px solid #3d557d; border-radius: 3px; background: #16233b; color: #e6edf9; cursor: pointer; font-size: .82em; }
        .tacticalRegimentRemove { padding: 0 3px; color: #ff9b91; }
        .tacticalRosterList { max-height: 76px; overflow-y: auto; padding: 2px 7px 4px; }
        .tacticalRegiment { display: flex; align-items: center; gap: 6px; padding: 2px 0; border-bottom: 1px solid #1d2d49; font-size: .8em; }
        .tacticalRegimentName { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .tacticalRegimentCount { white-space: nowrap; color: #a9c1e6; }
        .tacticalRegimentCount em { font-style: normal; opacity: .7; }
        .tacticalEmpty { padding: 4px 0; opacity: .6; font-size: .8em; }
        #tacticalLogDetails { flex: 0 0 auto; width: 100%; padding: 0 8px 6px; box-sizing: border-box; color: #8fa6c9; font-size: .76em; }
        #tacticalBattleLog { max-height: 6em; overflow-y: auto; margin-top: 3px; padding: 4px 6px; border: 1px solid #2a3c5e; border-radius: 3px; background: #07101e; font: .9em monospace; }
      </style>
      <div id="tacticalHeader">
        ${sideCardMarkup("attackers")}
        <div id="tacticalTitleBlock">
          <div id="tacticalBattleTitle"></div>
          <div class="tacticalPowerGauge">
            <span class="attackers" id="tacticalPowerBarAttackers"></span>
            <span class="defenders" id="tacticalPowerBarDefenders"></span>
          </div>
          <div class="tacticalPowers">
            <span class="attackers">⚔ <b id="tacticalPowerAttackers">0</b></span>
            <span class="defenders">🛡 <b id="tacticalPowerDefenders">0</b></span>
          </div>
        </div>
        ${sideCardMarkup("defenders")}
      </div>
      <div id="tacticalFieldWrap">
        <div id="tacticalMenu" hidden></div>
        <svg id="tacticalBattleScene" role="img" aria-label="Battlefield" preserveAspectRatio="xMidYMid slice"></svg>
        <svg id="tacticalBattleOverlay" aria-hidden="true" preserveAspectRatio="xMidYMid slice"></svg>
      </div>
      <div id="tacticalToolbar">
        <select id="tacticalBattleType" class="tacticalType" data-tip="Battle type">${typeOptions}</select>
        <div class="tacticalTimeControls">
          <button id="tacticalBattlePlay" type="button">Start battle</button>
          <button id="tacticalBattleBack" type="button" data-tip="Step back">◀</button>
          <button id="tacticalBattleStep" type="button" data-tip="Step">▶</button>
          <label class="tacticalSpeed">Speed
            <input id="tacticalBattleSpeed" type="range" min="0" max="${SPEEDS.length - 1}" step="1" value="${SPEEDS.indexOf(1)}" />
            <span id="tacticalBattleSpeedValue">×1</span>
          </label>
          <select id="tacticalHour" ${space ? "hidden" : ""}>${hourOptions}</select>
          <select id="tacticalWeather" ${space ? "hidden" : ""}>${weatherOptions}</select>
        </div>
        <div class="tacticalActions">
          <button id="tacticalBattleRestart" type="button" data-tip="Restart battle">↻</button>
          <button id="tacticalBattleConfig" type="button" data-tip="Battle orders">⚙</button>
          <button id="tacticalBattleInfo" type="button" data-tip="Battle log">ⓘ</button>
          <button id="tacticalBattleFinish" type="button" data-tip="Apply battle result" disabled>✓</button>
          <button id="tacticalBattleClose" type="button" data-tip="Close">✕</button>
        </div>
        <span id="tacticalBattleStatus"></span>
        <span id="tacticalSelection">No battalion selected</span>
        <span id="tacticalBattleTargeting" hidden>Targeting</span>
      </div>
      <div id="tacticalBottom">
        <div id="tacticalRosters">
          <section class="tacticalRosterPanel attackers">
            <div class="tacticalRosterHeader"><span>Regiments</span><span class="tacticalRosterActions"><span id="tacticalRosterTotalAttackers">0</span><button type="button" class="tacticalAddRegiment" data-side="attackers" data-tip="Add regiment">+</button></span></div>
            <div id="tacticalRosterAttackers" class="tacticalRosterList"></div>
          </section>
          <section class="tacticalRosterPanel defenders">
            <div class="tacticalRosterHeader"><span>Regiments</span><span class="tacticalRosterActions"><span id="tacticalRosterTotalDefenders">0</span><button type="button" class="tacticalAddRegiment" data-side="defenders" data-tip="Add regiment">+</button></span></div>
            <div id="tacticalRosterDefenders" class="tacticalRosterList"></div>
          </section>
        </div>
        <details id="tacticalLogDetails">
          <summary>Battle log</summary>
          <div id="tacticalBattleLog"></div>
        </details>
      </div>
    </div>`
  );

  draw();
  const dialogHeight = Math.max(560, Math.min(Math.round(window.innerHeight * 0.9), 1000));
  Dialog.open("tacticalBattle", {
    title: current.name,
    resizable: true,
    width: "fit-content",
    height: dialogHeight,
    position: { my: "center", at: "center", of: "#map" },
    onClose: cancel
  });

  ensureEl("tacticalBattlePlay").addEventListener("click", () => (playing ? pause() : play()));
  ensureEl("tacticalBattleStep").addEventListener("click", step);
  ensureEl("tacticalBattleBack").addEventListener("click", stepBack);
  ensureEl("tacticalBattleSpeed").addEventListener("input", event =>
    setSpeed(String(SPEEDS[Number((event.target as HTMLInputElement).value)] ?? 1))
  );
  ensureEl("tacticalBattleRestart").addEventListener("click", restart);
  ensureEl("tacticalBattleConfig").addEventListener("click", () => toggleMenu("attackers"));
  ensureEl("tacticalBattleInfo").addEventListener("click", () => {
    const details = ensureEl<HTMLDetailsElement>("tacticalLogDetails");
    details.open = !details.open;
  });
  ensureEl("tacticalBattleFinish").addEventListener("click", finish);
  ensureEl("tacticalBattleClose").addEventListener("click", cancel);
  ensureEl("tacticalBattleScene").addEventListener("click", clickField);

  for (const side of ["attackers", "defenders"] as const)
    ensureEl(`tacticalTactic${suffix(side)}`).addEventListener("click", event => {
      event.stopPropagation();
      toggleMenu(side);
    });

  ensureEl("tacticalBottom").addEventListener("click", event => {
    const add = (event.target as Element).closest<HTMLButtonElement>(".tacticalAddRegiment");
    if (add) {
      openReinforcementSelector(add.dataset.side as Side);
      return;
    }
    const remove = (event.target as Element).closest<HTMLButtonElement>(".tacticalRegimentRemove");
    if (remove) removeRegiment(Number(remove.dataset.state), Number(remove.dataset.regiment));
  });

  ensureEl("tacticalMenu").addEventListener("click", event => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button[data-action]");
    if (!button || !current || !menuSide) return;
    const action = button.dataset.action;
    const value = button.dataset.value ?? "";
    if (action === "tactic") {
      applyIntervention({ kind: "tactic", side: menuSide, tactic: (value || null) as TacticName | null });
      closeMenu();
      refresh();
    } else if (action === "order") {
      applyIntervention({ kind: "order", side: menuSide, order: value as Command });
      closeMenu();
      refresh();
    } else if (action === "task") {
      startTask(value as TaskKind);
      closeMenu();
      refresh();
    } else if (action === "morale") {
      applyIntervention({ kind: "morale", side: menuSide, value: Number(value) });
    } else if (action === "support") {
      Support.requestMission(current, menuSide, value as SupportMissionKind);
      closeMenu();
      refresh();
    }
  });

  ensureEl("tacticalHour").addEventListener("change", event => {
    if (!current || current.tick) return;
    hour = Number((event.target as HTMLSelectElement).value);
    Battles.setHour(current, hour);
    selected.clear();
    draw();
  });
  ensureEl("tacticalWeather").addEventListener("change", event =>
    applyIntervention({ kind: "weather", weather: (event.target as HTMLSelectElement).value as Weather })
  );
  ensureEl("tacticalBattleType").addEventListener("change", event => {
    const type = (event.target as HTMLSelectElement).value as BattleType;
    if (!current) return;
    if (!current.tick) {
      current.field = fieldForType(type);
      current.scene = null;
    }
    applyIntervention({ kind: "type", type });
  });
}

export const TacticalBattle = { open };
