// Phase 0 spike: prove the ported tactical engine builds a field from two regiments.
// Temporary screen; Phase 4 replaces it with the watched-battle viewer.

import type { UnitType } from "@/data/roster-content";
import { Pack } from "@/model/graph/pack-generator";
import { toBattleUnitsMen } from "@/model/physical/living-armies";
import { type Battle, type BattleRegiment, type BattleSetup, Battles } from "@/model/political/battle/battle";
import { BattleSite } from "@/model/political/battle/battle-site";
import type { BattleUnit } from "@/model/political/battle/battle-unit";
import { Battlefields } from "@/model/political/battle/battlefield";
import { Military, type Regiment } from "@/model/political/military-generator";
import { Stability } from "@/model/political/stability";
import { Dialog } from "@/ui/dialog/dialog";
import { ensureEl, escapeHtml } from "@/utils";

const SPIKE_ENABLED = import.meta.env.DEV;
const SPEEDS: Record<string, number> = {
  melee: 4.3,
  ranged: 4,
  cavalry: 9,
  artillery: 2.5,
  monster: 6,
  spellcaster: 4
};

const toBattleUnit = (type: UnitType): BattleUnit => ({
  name: type.id,
  type:
    type.category === "cavalry" || type.category === "monster"
      ? "mounted"
      : type.category === "artillery"
        ? "machinery"
        : type.category === "melee"
          ? "melee"
          : "ranged",
  crew: 1,
  attack: type.attack,
  defense: type.defense,
  speed: SPEEDS[type.category] ?? 4.3,
  range: type.missile > 0 ? Math.min(300, Math.max(60, 60 + type.missile * 40)) : 0,
  morale: 1,
  category: type.category
});

function toBattleRegiment(regiment: Regiment, point: { x: number; y: number }): BattleRegiment {
  const types = Military.getUnitTypes();
  const units = regiment.units?.length
    ? toBattleUnitsMen(regiment.units, types)
    : Object.entries(regiment.u ?? {}).map(([type, count]) => ({ type, count, exp: 0 }));
  const troops: Record<string, number> = {};
  for (const unit of units) troops[unit.type] = (troops[unit.type] ?? 0) + unit.count;

  return {
    state: regiment.state,
    i: regiment.i,
    name: regiment.name,
    icon: regiment.icon ?? "",
    troops,
    upkeep: Military.getBattleUpkeep(regiment.state),
    stability: Stability.get(regiment.state)?.stability ?? 0.5,
    distance: Math.round(Math.hypot(point.y - regiment.by, point.x - regiment.bx) * options.map.units.distance.scale)
  };
}

function buildSetup(attacker: Regiment, defender: Regiment): BattleSetup {
  const types = Military.getUnitTypes();
  const cell = Pack.findCell(defender.x, defender.y) ?? 0;
  const burg = pack.cells.burg[cell] ? pack.burgs[pack.cells.burg[cell]] : null;
  const attackers = toBattleRegiment(attacker, defender);
  const defenders = toBattleRegiment(defender, defender);
  const names = new Set([...Object.keys(attackers.troops), ...Object.keys(defenders.troops)]);
  const units = [...names].flatMap(name => (types[name] ? [toBattleUnit(types[name])] : []));

  return {
    type: burg?.walls ? "siege" : "field",
    name: `${attacker.name} vs ${defender.name}`,
    place: BattleSite.getPlaceName(cell),
    x: defender.x,
    y: defender.y,
    cell,
    axis: Math.atan2(defender.y - (attacker.py ?? attacker.y), defender.x - (attacker.px ?? attacker.x)),
    field: Battlefields.createMapField(defender.x, defender.y),
    units,
    populationScale: options.map.units.population.scale,
    attackers: [attackers],
    defenders: [defenders]
  };
}

function regimentSummary(battle: Battle, side: "attackers" | "defenders"): string {
  const { initial, left, captured } = Battles.getTroops(battle, side);
  return `${initial} men · ${left} left · ${captured} captured`;
}

function drawField(battle: Battle): string {
  const { width, height } = battle.field;
  const font = Math.max(4, height / 55);
  const battalions = battle.battalions
    .map(battalion => {
      const color = battalion.side === "attackers" ? "#c0392b" : "#2c3e50";
      const label = `${battalion.unit} ${battalion.troops}`;
      return `<g>
        <rect x="${battalion.x - battalion.width / 2}" y="${battalion.y - battalion.depth / 2}" width="${battalion.width}" height="${battalion.depth}" fill="${color}" opacity="0.75" rx="1" />
        <text x="${battalion.x}" y="${battalion.y + font / 3}" font-size="${font}" fill="#fff" text-anchor="middle" font-family="sans-serif">${escapeHtml(label)}</text>
      </g>`;
    })
    .join("");

  return `<svg id="tacticalSpikeField" viewBox="0 0 ${width} ${height}" width="720" height="${Math.round((720 * height) / width)}" style="background:#e8e2d4;border:1px solid #999;display:block">
    <rect x="0" y="0" width="${width}" height="${height}" fill="#e8e2d4" />
    ${battalions}
  </svg>`;
}

function render(battle: Battle): void {
  const content = ensureEl("tacticalSpikeBody");
  content.innerHTML = `
    <div style="display:flex;gap:1.2em;justify-content:space-between;margin-bottom:0.4em;font-size:0.86em">
      <span><b style="color:#c0392b">Attackers</b> ${regimentSummary(battle, "attackers")}</span>
      <span>${battle.type} · ${Math.round(battle.field.width)}×${Math.round(battle.field.height)} m · tick ${battle.tick}</span>
      <span><b style="color:#2c3e50">Defenders</b> ${regimentSummary(battle, "defenders")}</span>
    </div>
    ${drawField(battle)}
    <div style="margin-top:0.4em;font-size:0.82em;color:#555">
      ${battle.battalions.length} battalions · ${battle.result ? `result: ${Battles.getResult(battle).status.join(" / ")}` : "ready"}
    </div>`;
}

let activeBattle: Battle | null = null;

function open(attacker: Regiment, defender: Regiment): void {
  const setup = buildSetup(attacker, defender);
  const battle = Battles.create(setup);
  battle.rehearsal = true; // Phase 0: skip the generals' rehearsal; Phase 5 turns planning on
  activeBattle = battle;

  Dialog.destroy("tacticalSpike");
  ensureEl("dialogs").insertAdjacentHTML(
    "beforeend",
    `<div id="tacticalSpike" class="dialog stable" style="min-width:760px">
      <div id="tacticalSpikeHeader" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5em">
        <b>${escapeHtml(battle.name)}</b>
        <span style="font-size:0.82em;color:#555">${escapeHtml(battle.place ?? "open field")}</span>
      </div>
      <div id="tacticalSpikeBody"></div>
      <div style="display:flex;gap:0.5em;justify-content:flex-end;margin-top:0.6em">
        <button id="tacticalSpikeStep" class="btn">Step</button>
        <button id="tacticalSpikeClose" class="btn">Close</button>
      </div>
    </div>`
  );

  render(battle);
  Dialog.open("tacticalSpike", {
    title: "Tactical battle (Phase 0)",
    resizable: true,
    width: "fit-content",
    position: { my: "center", at: "center", of: "#map" },
    onClose: () => {
      activeBattle = null;
      Dialog.destroy("tacticalSpike");
    }
  });

  ensureEl("tacticalSpikeStep").addEventListener("click", () => {
    if (!activeBattle) return;
    Battles.tick(activeBattle);
    render(activeBattle);
  });
  ensureEl("tacticalSpikeClose").addEventListener("click", () => {
    activeBattle = null;
    Dialog.destroy("tacticalSpike");
  });
}

export const TacticalSpike = { enabled: SPIKE_ENABLED, open };
