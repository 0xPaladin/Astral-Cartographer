import type { StoryEntityRef } from "@/types/story";
import { findEl } from "@/utils/node-utils";

export interface StoryTriggerOverlayPin {
  ref: StoryEntityRef;
  label?: string;
}

const OVERLAY_ID = "storyTriggersOverlay";
const PULSE_ID = "storyEntityPulseOverlay";

let triggerGroup: SVGGElement | null = null;
let pulseGroup: SVGGElement | null = null;

export function resolveEntityPoint(ref: StoryEntityRef): [number, number] | null {
  if (typeof pack === "undefined" || !pack) return null;
  const numId = Number(ref.id);
  if (ref.kind === "burg" || ref.kind === "system") {
    const burg = pack.burgs?.[numId];
    return burg && !burg.removed ? [burg.x, burg.y] : null;
  }
  if (ref.kind === "marker") {
    const marker = pack.markers?.find(m => m.i === numId);
    return marker ? [marker.x, marker.y] : null;
  }
  if (ref.kind === "state") {
    const state = pack.states?.[numId];
    const pole = state?.pole;
    return state && !state.removed && pole && pole.length >= 2 ? [pole[0]!, pole[1]!] : null;
  }
  if (ref.kind === "province") {
    const prov = pack.provinces?.[numId];
    const pole = prov?.pole;
    return prov && !prov.removed && pole && pole.length >= 2 ? [pole[0]!, pole[1]!] : null;
  }
  if (ref.kind === "faction") {
    const faction = pack.factions?.[numId];
    const cell = faction && !faction.removed ? faction.hq?.cell : undefined;
    const pt = typeof cell === "number" ? pack.cells?.p?.[cell] : undefined;
    return pt ? [pt[0]!, pt[1]!] : null;
  }
  if (ref.kind === "regiment") {
    const [stateId, regId] = String(ref.id).split("-").map(Number);
    const reg = pack.states?.[stateId!]?.military?.find(r => r.i === regId);
    return reg ? [reg.x, reg.y] : null;
  }
  return null;
}

function ensureOverlayGroup(id: string): SVGGElement | null {
  const debug = findEl("debug");
  if (!debug) return null;
  const existing = document.getElementById(id);
  if (existing instanceof SVGGElement) return existing;
  const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
  group.id = id;
  group.style.pointerEvents = "none";
  debug.appendChild(group);
  return group;
}

export function drawStoryTriggers(pins: readonly StoryTriggerOverlayPin[]): void {
  if (!pins.length) {
    removeStoryTriggerOverlay();
    return;
  }
  triggerGroup = ensureOverlayGroup(OVERLAY_ID);
  if (!triggerGroup) return;

  const markup: string[] = [];
  for (const pin of pins) {
    const pt = resolveEntityPoint(pin.ref);
    if (!pt) continue;
    const [x, y] = pt;
    markup.push(
      `<g class="story-trigger-pin" data-kind="${pin.ref.kind}" data-id="${pin.ref.id}">`,
      `<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="3 2" opacity="0.9"/>`,
      `<circle cx="${x}" cy="${y}" r="14" fill="rgba(56,189,248,0.14)" stroke="#818cf8" stroke-width="0.9" opacity="0.7"/>`,
      `</g>`
    );
  }
  triggerGroup.innerHTML = markup.join("");
}

export function removeStoryTriggerOverlay(): void {
  triggerGroup?.remove();
  triggerGroup = null;
}

export function pulseStoryEntity(ref: StoryEntityRef): void {
  const pt = resolveEntityPoint(ref);
  if (!pt) {
    clearStoryEntityPulse();
    return;
  }
  pulseGroup = ensureOverlayGroup(PULSE_ID);
  if (!pulseGroup) return;
  const [x, y] = pt;
  pulseGroup.innerHTML = `<circle cx="${x}" cy="${y}" r="16" fill="rgba(251,191,36,0.16)" stroke="#fbbf24" stroke-width="2"/>`;
}

export function clearStoryEntityPulse(): void {
  pulseGroup?.remove();
  pulseGroup = null;
}
