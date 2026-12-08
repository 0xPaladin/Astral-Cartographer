// The watched battle: the tactical engine on screen, with generals, orders and playback.

import { DEFAULT_BATTLE_OPTIONS, DEFAULT_BATTLE_SETTINGS, PAUSE_EVENTS, SPACE_DOCTRINES } from "@/data/battle-options";
import { BATTLE_ORDER_LABELS, BATTLE_TACTIC_LABELS, WEATHER_LABELS } from "@/data/id-labels";
import type { BattleSession } from "@/model/battle/battle";
import { type TacticalOptions, toTacticalSetup } from "@/model/battle/tactical/adapter";
import { type Battle, Battles, type Intervention, ROUND_TICKS, type TaskKind } from "@/model/political/battle/battle";
import { COMMANDS, type Command, type Side } from "@/model/political/battle/battle-rules";
import { SURROUND } from "@/model/political/battle/battle-scale";
import type { TacticName } from "@/model/political/battle/formations";
import { Generals } from "@/model/political/battle/general";
import { BattleTime } from "@/model/political/battle/time";
import { WEATHERS, type Weather } from "@/model/political/battle/weather";
import { BattleCamera, type Camera } from "@/renderers/battle/battle-camera";
import { BattleOverlayView } from "@/renderers/battle/draw-battle-overlay";
import { BattleSceneView, SIDE_COLORS } from "@/renderers/battle/draw-battle-scene";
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

const maxTick = (battle: Battle): number => battle.settings.maxRounds * ROUND_TICKS;

const isOver = (battle: Battle): boolean => Boolean(battle.result) || battle.tick >= maxTick(battle);

const lookFor = (battle: Battle) => (battle.theatre === "space" ? LOOK_SPACE : LOOK);

const doctrineLabel = (battle: Battle): string =>
  SPACE_DOCTRINES.find(doctrine => doctrine.id === battle.doctrine)?.label ?? "Line of Battle";

const sideLabel = (side: Side): string => (side === "attackers" ? "Attackers" : "Defenders");

const tacticLabel = (battle: Battle, side: Side): string => {
  const tactic = battle[side].tactic;
  return tactic ? (BATTLE_TACTIC_LABELS[tactic] ?? tactic) : "—";
};

const sideBlock = (battle: Battle, side: Side): string => {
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
    ${battle.theatre === "space" ? value("Doctrine", doctrineLabel(battle)) : ""}
  </div>`;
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

const setOptions = (id: string, options: { value: string; label: string }[], selectedValue: string): void => {
  const select = ensureEl<HTMLSelectElement>(id);
  select.innerHTML = options
    .map(option => `<option value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</option>`)
    .join("");
  select.value = selectedValue;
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

const orderOptions = (battle: Battle, side: Side): { value: string; label: string }[] =>
  Object.keys(COMMANDS[battle.type][side]).map(order => ({
    value: order,
    label: BATTLE_ORDER_LABELS[order as Command] ?? order
  }));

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

const applySelection = (): void => {
  if (!current) return;
  const scene = ensureEl<SVGSVGElement>("tacticalBattleScene");
  const ids = [...selected].filter(id => current!.battalions.some(battalion => battalion.id === id));
  selected = new Set(ids);
  BattleSceneView.selectBattalions(scene, current, ids);
  BattleSceneView.drawSelection(scene, current, { box: null, handle: null });
};

const refresh = (): void => {
  if (!current) return;
  const battle = current;
  ensureEl("tacticalBattleAttackers").innerHTML = sideBlock(battle, "attackers");
  ensureEl("tacticalBattleDefenders").innerHTML = sideBlock(battle, "defenders");
  ensureEl("tacticalBattleStatus").textContent = `${battle.type} · tick ${battle.tick} · round ${battle.round}${
    pausedOn ? ` · paused: ${pausedOn}` : ""
  }`;
  ensureEl("tacticalBattleLog").innerHTML = logBlock(battle);
  ensureEl("tacticalSelection").textContent = selectionText();

  for (const side of ["attackers", "defenders"] as const) {
    const tickZero = battle.tick === 0;
    const tactic = ensureEl<HTMLSelectElement>(`tacticalTactic${side === "attackers" ? "Attackers" : "Defenders"}`);
    if (tickZero)
      setOptions(
        tactic.id,
        tacticOptions(battle, side),
        Generals.getHandTactic(battle, side) ?? battle[side].tactic ?? ""
      );
    tactic.disabled = !tickZero;

    const order = ensureEl<HTMLSelectElement>(`tacticalOrder${side === "attackers" ? "Attackers" : "Defenders"}`);
    setOptions(order.id, orderOptions(battle, side), Generals.getOrder(battle, side));
    order.disabled = isOver(battle);
  }

  if (battle.theatre !== "space") {
    ensureEl<HTMLSelectElement>("tacticalHour").value = String(battle.hour);
    ensureEl<HTMLSelectElement>("tacticalHour").disabled = battle.tick !== 0;
    ensureEl<HTMLSelectElement>("tacticalWeather").value = battle.weather;
    ensureEl<HTMLSelectElement>("tacticalWeather").disabled = battle.tick !== 0;
  }

  const over = isOver(battle);
  const play = ensureEl<HTMLButtonElement>("tacticalBattlePlay");
  play.textContent = playing ? "Pause" : battle.tick === 0 ? "Start battle" : "Play";
  play.disabled = over;
  ensureEl<HTMLButtonElement>("tacticalBattleStep").disabled = over;
  ensureEl<HTMLButtonElement>("tacticalBattleBack").disabled = battle.tick === 0;
  ensureEl<HTMLButtonElement>("tacticalBattleFinish").disabled = !over;
  for (const button of ensureEl("tacticalBattle").querySelectorAll<HTMLButtonElement>("[data-task]"))
    button.disabled = over || battle.tick === 0 || selected.size === 0;
  ensureEl<HTMLButtonElement>("tacticalBattleTargeting").hidden = !targeting;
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
  const pauseEvent = current.log.slice(before).find(entry => (PAUSE_EVENTS as readonly string[]).includes(entry.event));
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
  camera = null;
  callbacks = null;
  selected = new Set();
  script = [];
  pending = [];
  targeting = null;
  pausedOn = null;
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
  hour = current.hour;
  speed = 1;
  selected = new Set();
  script = [];
  pending = [];
  targeting = null;
  pausedOn = null;

  const space = current.theatre === "space";
  const tasks = space ? TASKS.filter(task => task.task !== "fortify") : TASKS;
  const fieldCard = space
    ? `<div class="tacticalCard">
          <h4>Engagement</h4>
          <div class="tacticalRow"><span>Doctrine</span><b>${escapeHtml(doctrineLabel(current))}</b></div>
          <div class="tacticalRow"><span>Scale</span><b>1 unit ≈ 100 km</b></div>
        </div>`
    : `<div class="tacticalCard">
          <h4>Field</h4>
          <div class="tacticalRow"><label>Hour <select id="tacticalHour">${Array.from({ length: 24 }, (_, value) => `<option value="${value}">${String(value).padStart(2, "0")}:00</option>`).join("")}</select></label></div>
          <div class="tacticalRow"><label>Weather <select id="tacticalWeather">${WEATHERS.map(weather => `<option value="${weather}">${WEATHER_LABELS[weather]}</option>`).join("")}</select></label></div>
        </div>`;

  Dialog.destroy("tacticalBattle");
  ensureEl("dialogs").insertAdjacentHTML(
    "beforeend",
    `<div id="tacticalBattle" class="dialog stable">
      <style>
        #tacticalBattle { width: min(980px, 94vw); }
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
        .tacticalPanel { display: flex; flex-wrap: wrap; gap: 0.5em; margin-top: 0.45em; }
        .tacticalCard { flex: 1; min-width: 210px; border: 1px solid #bbb; border-radius: 4px; padding: 0.35em 0.5em; font-size: 0.82em; }
        .tacticalCard h4 { margin: 0 0 0.3em; }
        .tacticalRow { display: flex; flex-wrap: wrap; gap: 0.35em; align-items: center; margin: 0.18em 0; }
        .tacticalRow select { max-width: 10em; }
        .tacticalCard.attackers { border-color: #c8473d; }
        .tacticalCard.defenders { border-color: #3f72b3; }
        #tacticalBattleTargeting { font-weight: bold; color: #8a4b00; }
        .tacticalTask { padding: 0.2em 0.5em; }
      </style>
      <div id="tacticalBattleSides">
        <div id="tacticalBattleAttackers"></div>
        <div id="tacticalBattleDefenders"></div>
      </div>
      <div id="tacticalPreBattle" class="tacticalPanel">
        ${["attackers", "defenders"]
          .map(
            side => `<div class="tacticalCard ${side}">
              <h4>${sideLabel(side as Side)}</h4>
              <div class="tacticalRow"><label>Tactic <select id="tacticalTactic${side === "attackers" ? "Attackers" : "Defenders"}"></select></label></div>
              <div class="tacticalRow">
                <button id="tacticalWait${side === "attackers" ? "Attackers" : "Defenders"}">Wait</button>
                <button id="tacticalAdvance${side === "attackers" ? "Attackers" : "Defenders"}">Advance</button>
                ${space ? "" : `<button id="tacticalFortify${side === "attackers" ? "Attackers" : "Defenders"}">Fortify</button>`}
              </div>
              <div class="tacticalRow">
                <button id="tacticalMoraleDown${side === "attackers" ? "Attackers" : "Defenders"}">Morale −${MORALE_STEP}</button>
                <button id="tacticalMoraleUp${side === "attackers" ? "Attackers" : "Defenders"}">Morale +${MORALE_STEP}</button>
              </div>
            </div>`
          )
          .join("")}
        ${fieldCard}
      </div>
      <div id="tacticalBattleOrders" class="tacticalPanel">
        <div class="tacticalCard" style="flex-basis:100%">
          <div class="tacticalRow"><b id="tacticalSelection">No battalion selected</b><span id="tacticalBattleTargeting" hidden>Targeting</span></div>
          <div class="tacticalRow">${tasks.map(({ task, label }) => `<button class="tacticalTask" data-task="${task}">${label}</button>`).join("")}</div>
          <div class="tacticalRow">
            <label>Attackers <select id="tacticalOrderAttackers"></select></label>
            <label>Defenders <select id="tacticalOrderDefenders"></select></label>
          </div>
        </div>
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
    title: current.name,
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
  ensureEl("tacticalBattleScene").addEventListener("click", clickField);
  for (const button of ensureEl("tacticalBattle").querySelectorAll<HTMLButtonElement>("[data-task]"))
    button.addEventListener("click", () => startTask(button.dataset.task as TaskKind));

  for (const side of ["attackers", "defenders"] as const) {
    const suffix = side === "attackers" ? "Attackers" : "Defenders";
    ensureEl(`tacticalTactic${suffix}`).addEventListener("change", event => {
      const tactic = ((event.target as HTMLSelectElement).value || null) as TacticName | null;
      applyIntervention({ kind: "tactic", side, tactic });
    });
    ensureEl(`tacticalWait${suffix}`).addEventListener("click", () =>
      applyIntervention({ kind: "order", side, order: "hold" })
    );
    ensureEl(`tacticalAdvance${suffix}`).addEventListener("click", () =>
      applyIntervention({ kind: "order", side, order: "attack" })
    );
    if (!space)
      ensureEl(`tacticalFortify${suffix}`).addEventListener("click", () =>
        applyIntervention({ kind: "order", side, order: "fortify" })
      );
    ensureEl(`tacticalMoraleDown${suffix}`).addEventListener("click", () =>
      applyIntervention({ kind: "morale", side, value: -MORALE_STEP })
    );
    ensureEl(`tacticalMoraleUp${suffix}`).addEventListener("click", () =>
      applyIntervention({ kind: "morale", side, value: MORALE_STEP })
    );
    ensureEl(`tacticalOrder${suffix}`).addEventListener("change", event =>
      applyIntervention({ kind: "order", side, order: (event.target as HTMLSelectElement).value as Command })
    );
  }

  if (!space) {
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
  }
}

export const TacticalBattle = { open };
