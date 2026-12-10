import { resolveEntityPoint } from "@/renderers/overlays/story-triggers";
import type { StoryEntityKind, StoryEntityRef } from "@/types/story";
import { zoomTo } from "./zoom";

export type StoryClickInterceptor = (ref: StoryEntityRef) => boolean;

let clickInterceptor: StoryClickInterceptor | null = null;
let playLockActive = false;

export function setStoryClickInterceptor(handler: StoryClickInterceptor | null): void {
  clickInterceptor = handler;
}

export function setStoryPlayLock(locked: boolean): void {
  playLockActive = locked;
}

export function isStoryPlayLocked(): boolean {
  return playLockActive;
}

export function resolveMapElementEntity(element: Element): StoryEntityRef | null {
  const sys = element.closest<SVGElement>("#systems [data-id]");
  if (sys?.dataset.id) {
    const id = Number(sys.dataset.id);
    if (Number.isInteger(id)) return { kind: "system", id };
  }

  const burgIcon = element.closest<SVGElement>("#burgIcons [data-id]");
  if (burgIcon?.dataset.id) {
    const id = Number(burgIcon.dataset.id);
    if (Number.isInteger(id)) return { kind: "burg", id };
  }

  const label = element.closest<SVGTextElement>("#labels text[data-label-type]");
  if (label?.dataset.id && label.dataset.labelType) {
    const id = Number(label.dataset.id);
    const kind = label.dataset.labelType === "added" ? "addedLabel" : (label.dataset.labelType as StoryEntityKind);
    if (Number.isInteger(id)) return { kind, id };
  }

  const marker = element.closest<SVGElement>("#markers [data-id], #markers [id^='marker']");
  if (marker) {
    const raw = marker.dataset.id ?? marker.id.replace(/^marker/, "");
    const id = Number(raw);
    if (Number.isInteger(id) && id > 0) return { kind: "marker", id };
  }

  const army = element.closest<SVGElement>("#armies > g[id^='regiment']");
  if (army) {
    const match = army.id.match(/^regiment(\d+-\d+)$/);
    if (match) return { kind: "regiment", id: match[1]! };
  }

  const route = element.closest<SVGElement>("#routes path[id^='route']");
  if (route) {
    const id = Number(route.id.replace(/^route/, ""));
    if (Number.isInteger(id)) return { kind: "route", id };
  }

  const zone = element.closest<SVGElement>("#zones [data-id], #zones [id^='zone']");
  if (zone) {
    const id = Number(zone.dataset.id ?? zone.id.replace(/^zone/, ""));
    if (Number.isInteger(id)) return { kind: "zone", id };
  }

  return null;
}

export function handleStoryCanvasClick(element: Element): boolean {
  if (!clickInterceptor) return false;
  const ref = resolveMapElementEntity(element);
  if (!ref) return false;
  return clickInterceptor(ref);
}

export function focusMapEntity(ref: StoryEntityRef, zoom = 6, duration = 900): boolean {
  const pt = resolveEntityPoint(ref);
  if (!pt) return false;
  zoomTo(pt[0], pt[1], zoom, duration);
  return true;
}

export function focusMapCell(cell: number, zoom = 6, duration = 900): boolean {
  const pt = typeof pack !== "undefined" ? pack?.cells?.p?.[cell] : undefined;
  if (!pt) return false;
  zoomTo(pt[0]!, pt[1]!, zoom, duration);
  return true;
}

export function focusMapCoords(x: number, y: number, zoom = 6, duration = 900): void {
  zoomTo(x, y, zoom, duration);
}
