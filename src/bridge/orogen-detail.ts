import type { GlobeView } from "@orogen/v2/js/app/globe-view.js";
import { drawRiversWindow, paintWindow } from "@orogen/v2/js/evolution/finish-view.js";
import { heightLutOf } from "@orogen/v2/js/evolution/looks.js";
import {
  cropSource,
  detailSource,
  type OrogenDetailPixels,
  type OrogenDetailWindow
} from "@orogen/v2/js/finish/fine-detail.js";
import type { OrogenPainterOptions } from "./orogen-layer-painter";
import type { OrogenWorldData } from "./orogen-spec";

export const DETAIL_TILE = 256;
export const DETAIL_SLOT = DETAIL_TILE + 2;

export interface OrogenDetailPayload {
  cells: number;
  seed: number;
  raster: OrogenWorldData["raster"];
  rivers: OrogenWorldData["rivers"];
  climate: OrogenWorldData["climate"];
  stats: OrogenWorldData["stats"];
}

export interface OrogenDetailRange {
  L: number;
  tx0: number;
  tx1: number;
  ty0: number;
  ty1: number;
  cx: number;
  cy: number;
}

export interface OrogenDetailTile {
  key: string;
  L: number;
  tx: number;
  ty: number;
  win: OrogenDetailWindow;
  data: OrogenDetailPixels | null;
  canvas: HTMLCanvasElement | null;
  look: string;
  ctl?: AbortController | null;
  ticket?: { order: number } | null;
  used?: number;
}

export function detailPayloadOf(world: OrogenWorldData): OrogenDetailPayload {
  return {
    cells: world.mesh.numCells,
    seed: world.numericSeed,
    raster: world.raster,
    rivers: world.rivers,
    climate: world.climate,
    stats: world.stats
  };
}

export function detailAvailable(world: OrogenWorldData): boolean {
  return typeof Worker !== "undefined" && Boolean(world.raster.drivers);
}

export function detailPaintedLayer(opts: OrogenPainterOptions): boolean {
  return opts.layer === "terrain" || opts.layer === "heightmap";
}

function paintImageData(
  image: ImageData,
  pixels: OrogenDetailPixels,
  win: OrogenDetailWindow,
  opts: OrogenPainterOptions
): void {
  const lut = heightLutOf(opts.layer === "heightmap" ? "heightmap" : opts.palette);
  paintWindow(pixels, win, image.data, lut, {
    exaggeration: 20 * (opts.layer === "satellite" ? 1.25 : 1),
    lakes: opts.water && opts.layer === "terrain",
    shaded: opts.shaded
  });
}

function paintRivers(
  ctx: CanvasRenderingContext2D,
  payload: OrogenDetailPayload,
  opts: OrogenPainterOptions,
  win: OrogenDetailWindow,
  x0: number,
  y0: number,
  w: number,
  h: number
): void {
  if (!opts.water || opts.layer !== "terrain" || !payload.rivers.lat.length) return;
  ctx.save();
  drawRiversWindow(ctx, payload, opts.riverQ, opts.byRegime, win.W, x0, y0, w, h);
  ctx.restore();
}

/** Paint a visible 2D window at the screen's own resolution. */
export function paintDetailWindow(
  canvas: HTMLCanvasElement,
  pixels: OrogenDetailPixels,
  win: OrogenDetailWindow,
  payload: OrogenDetailPayload,
  opts: OrogenPainterOptions
): void {
  if (win.w <= 0 || win.h <= 0) return;
  canvas.width = win.w;
  canvas.height = win.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const image = ctx.createImageData(win.w, win.h);
  paintImageData(image, pixels, win, opts);
  ctx.putImageData(image, 0, 0);
  paintRivers(ctx, payload, opts, win, win.x0, win.y0, win.w, win.h);
}

/** Paint one patch-layer slot (tile plus its one-pixel neighbour margin). */
export function paintDetailTile(
  tile: OrogenDetailTile,
  payload: OrogenDetailPayload,
  opts: OrogenPainterOptions
): HTMLCanvasElement {
  if (!tile.canvas) {
    tile.canvas = document.createElement("canvas");
    tile.canvas.width = DETAIL_SLOT;
    tile.canvas.height = DETAIL_SLOT;
  }
  if (!tile.data) return tile.canvas;

  const ctx = tile.canvas.getContext("2d");
  if (!ctx) return tile.canvas;
  const image = ctx.createImageData(tile.win.w, tile.win.h);
  paintImageData(image, tile.data, tile.win, opts);
  ctx.putImageData(image, -1, -1);
  paintRivers(ctx, payload, opts, tile.win, tile.win.x0 + 1, tile.win.y0 + 1, DETAIL_SLOT, DETAIL_SLOT);
  return tile.canvas;
}

interface DetailWorkerRequest {
  type: "window";
  id: number;
  src: unknown;
  win: OrogenDetailWindow;
}

type DetailWorkerResponse =
  | { type: "done"; id: number; out: OrogenDetailPixels }
  | { type: "error"; id: number; message: string };

interface DetailJob {
  id: number;
  src: unknown;
  win: OrogenDetailWindow;
  signal: AbortSignal | null;
  ticket: { order: number } | null;
  resolve: (pixels: OrogenDetailPixels) => void;
  reject: (error: unknown) => void;
}

/** Orogen's fine-detail worker: draws windows below the finish raster's own resolution. */
export class OrogenDetailService {
  readonly n: number;
  private readonly workers: Worker[] = [];
  private readonly idle: Worker[] = [];
  private readonly queue: DetailJob[] = [];
  private readonly jobs = new Map<number, { job: DetailJob; worker: Worker }>();
  private readonly sources = new WeakMap<object, unknown>();
  private next = 1;

  constructor(n?: number) {
    const cores = typeof navigator === "undefined" ? 4 : navigator.hardwareConcurrency || 4;
    this.n = Math.max(1, n ?? Math.min(4, cores - 1));
  }

  source(fin: object, seed: number): unknown {
    let source = this.sources.get(fin);
    if (!source) {
      source = detailSource(fin, seed);
      this.sources.set(fin, source);
    }
    return source;
  }

  run(
    src: unknown,
    win: OrogenDetailWindow,
    signal: AbortSignal | null = null,
    ticket: { order: number } | null = null
  ): Promise<OrogenDetailPixels> {
    return new Promise<OrogenDetailPixels>((resolve, reject) => {
      this.queue.push({ id: this.next++, src, win, signal, ticket, resolve, reject });
      this.pump();
    });
  }

  async window(
    fin: object,
    seed: number,
    win: OrogenDetailWindow,
    signal: AbortSignal | null = null
  ): Promise<OrogenDetailPixels> {
    const src = this.source(fin, seed);
    const parts = Math.max(Math.min(this.n, Math.floor(win.h / 64)), Math.ceil((win.w * win.h) / 1.5e6), 1);
    const rows = Math.max(16, Math.ceil(win.h / parts));
    const bands: Array<{ y: number; win: OrogenDetailWindow }> = [];
    for (let y = 0; y < win.h; y += rows) {
      bands.push({ y, win: { W: win.W, x0: win.x0, y0: win.y0 + y, w: win.w, h: Math.min(rows, win.h - y) } });
    }

    const out: OrogenDetailPixels = {
      h: new Float32Array(win.w * win.h),
      sea: new Uint8Array(win.w * win.h),
      wat: new Uint8Array(win.w * win.h)
    };

    await Promise.all(
      bands.map(band =>
        this.run(src, band.win, signal).then(pixels => {
          const at = band.y * win.w;
          out.h.set(pixels.h, at);
          out.sea.set(pixels.sea, at);
          out.wat.set(pixels.wat, at);
        })
      )
    );
    return out;
  }

  terminate(): void {
    for (const worker of this.workers) worker.terminate();
    this.workers.length = 0;
    this.idle.length = 0;
    for (const job of this.queue) job.reject(new DOMException("The detail was cancelled", "AbortError"));
    this.queue.length = 0;
    for (const { job } of this.jobs.values()) job.reject(new DOMException("The detail was cancelled", "AbortError"));
    this.jobs.clear();
  }

  private pump(): void {
    while (this.queue.length) {
      let at = 0;
      for (let i = 1; i < this.queue.length; i++) {
        if ((this.queue[i]!.ticket?.order ?? Infinity) < (this.queue[at]!.ticket?.order ?? Infinity)) at = i;
      }
      const job = this.queue[at]!;
      if (job.signal?.aborted) {
        this.queue.splice(at, 1);
        job.reject(new DOMException("The detail was cancelled", "AbortError"));
        continue;
      }
      let worker = this.idle.pop();
      if (!worker && this.workers.length < this.n) worker = this.spawn();
      if (!worker) return;
      this.queue.splice(at, 1);
      this.jobs.set(job.id, { job, worker });
      const message: DetailWorkerRequest = {
        type: "window",
        id: job.id,
        src: cropSource(job.src, job.win),
        win: job.win
      };
      worker.postMessage(message);
    }
  }

  private spawn(): Worker {
    const worker = new Worker(new URL("./orogen-detail-worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<DetailWorkerResponse>) => {
      const msg = event.data;
      const entry = this.jobs.get(msg.id);
      this.jobs.delete(msg.id);
      this.idle.push(worker);
      if (!entry) return;
      if (msg.type === "done") entry.job.resolve(msg.out);
      else entry.job.reject(new Error(msg.message));
      this.pump();
    };
    worker.onerror = event => {
      for (const [id, entry] of this.jobs) {
        if (entry.worker !== worker) continue;
        this.jobs.delete(id);
        entry.job.reject(new Error(event.message || "The detail worker stopped"));
      }
      const index = this.workers.indexOf(worker);
      if (index >= 0) this.workers.splice(index, 1);
      worker.terminate();
      this.pump();
    };
    this.workers.push(worker);
    return worker;
  }
}

const keyOf = (level: number, tx: number, ty: number): string => {
  const n = 1 << level;
  return `${level}/${((tx % n) + n) % n}/${ty}`;
};

/**
 * The tiles a zoomed view wants. Adapted from Orogen's `DetailTiles`: nearest the view's middle first,
 * kept across pans, dropped least-recently-used past `keep`.
 */
export class OrogenDetailTiles {
  range: OrogenDetailRange | null = null;
  private fin: object | null = null;
  private seed = 0;
  private clock = 0;
  private readonly tiles = new Map<string, OrogenDetailTile>();
  private readonly service: OrogenDetailService;
  private readonly keep: number;
  private readonly most: number;
  private readonly maxLevel: number;
  private readonly maxSpan: number;

  constructor(
    service: OrogenDetailService,
    opts: { keep?: number; most?: number; maxLevel?: number; maxSpan?: number } = {}
  ) {
    this.service = service;
    this.keep = opts.keep ?? 200;
    this.most = opts.most ?? 150;
    this.maxLevel = opts.maxLevel ?? 9;
    this.maxSpan = opts.maxSpan ?? 31;
  }

  reset(fin: object | null = null, seed = 0): void {
    for (const tile of this.tiles.values()) tile.ctl?.abort();
    this.tiles.clear();
    this.fin = fin;
    this.seed = seed;
    this.range = null;
  }

  want(
    fin: object,
    seed: number,
    places: Array<readonly [number, number] | null>,
    screenPx: number,
    textureW: number
  ): OrogenDetailRange | null {
    if (fin !== this.fin) this.reset(fin, seed);
    const range = tileRange(places, screenPx, textureW, this.most, this.maxLevel, this.maxSpan);
    this.range = range;
    const wanted = new Set<string>();
    const list: Array<{ tx: number; ty: number; d: number }> = [];

    if (range) {
      for (let ty = range.ty0; ty <= range.ty1; ty++) {
        for (let tx = range.tx0; tx <= range.tx1; tx++) {
          const key = keyOf(range.L, tx, ty);
          const tile = this.tiles.get(key);
          const distance = (tx + 0.5 - range.cx) ** 2 + (ty + 0.5 - range.cy) ** 2;
          wanted.add(key);
          if (tile) {
            tile.used = ++this.clock;
            if (tile.ticket) tile.ticket.order = distance;
          } else list.push({ tx, ty, d: distance });
        }
      }
    }

    for (const [key, tile] of this.tiles) {
      if (!tile.data && !wanted.has(key)) {
        tile.ctl?.abort();
        this.tiles.delete(key);
      }
    }
    if (!range) return null;

    list.sort((a, b) => a.d - b.d);
    for (const { tx, ty, d } of list) this.request(range.L, tx, ty, d);
    this.trim();
    return range;
  }

  tile(level: number, tx: number, ty: number): OrogenDetailTile | undefined {
    return level < 0 ? undefined : this.tiles.get(keyOf(level, tx, ty));
  }

  private request(level: number, tx: number, ty: number, order = 0): void {
    const n = 1 << level;
    const x = ((tx % n) + n) % n;
    const key = keyOf(level, x, ty);
    const controller = new AbortController();
    const ticket = { order };
    const tile: OrogenDetailTile = {
      key,
      L: level,
      tx: x,
      ty,
      win: {
        W: DETAIL_TILE * n,
        x0: x * DETAIL_TILE - 2,
        y0: ty * DETAIL_TILE - 2,
        w: DETAIL_TILE + 4,
        h: DETAIL_TILE + 4
      },
      data: null,
      canvas: null,
      look: "",
      ctl: controller,
      ticket,
      used: ++this.clock
    };
    this.tiles.set(key, tile);
    this.service
      .run(this.service.source(this.fin!, this.seed), tile.win, controller.signal, ticket)
      .then(pixels => {
        if (this.tiles.get(key) !== tile) return;
        tile.data = pixels;
        tile.ctl = null;
        tile.ticket = null;
      })
      .catch(error => {
        if (this.tiles.get(key) === tile) this.tiles.delete(key);
        if ((error as Error)?.name !== "AbortError") console.error(error);
      });
  }

  private trim(): void {
    if (this.tiles.size <= this.keep) return;
    const drawn = [...this.tiles.values()].filter(tile => tile.data).sort((a, b) => (a.used ?? 0) - (b.used ?? 0));
    for (const tile of drawn) {
      if (this.tiles.size <= this.keep) break;
      this.tiles.delete(tile.key);
    }
  }
}

interface DetailLayerState {
  L: number;
  cols: number;
  rows: number;
  slots: Float64Array | null;
  count: number;
  view: { n: number; tx0: number; ty0: number; nx: number; ny: number } | null;
}

/**
 * The tile patch layered over the globe texture. Adapted from Orogen's `TileLayers`; two slot layers
 * let a finer level stand in over the coarser one until its own tiles arrive.
 */
export class OrogenTileLayers {
  private readonly globe: GlobeView;
  private readonly maxSpan: number;
  private readonly layers: DetailLayerState[] = [0, 1].map(() => ({
    L: -1,
    cols: 0,
    rows: 0,
    slots: null,
    count: 0,
    view: null
  }));
  private look = "";
  private shown = false;

  constructor(globe: GlobeView, maxSpan = 31) {
    this.globe = globe;
    this.maxSpan = maxSpan;
  }

  hide(): void {
    if (!this.shown) return;
    this.globe.showPatchLayer(0, null);
    this.globe.showPatchLayer(1, null);
    this.shown = false;
  }

  clear(): void {
    this.hide();
    this.empty(0);
    this.empty(1);
  }

  lay(
    tiles: OrogenDetailTiles,
    look: string,
    paint: (tile: OrogenDetailTile) => HTMLCanvasElement,
    budgetMs: number
  ): void {
    const range = tiles.range;
    if (!range) {
      this.hide();
      return;
    }

    const n = 1 << range.L;
    const nx = range.tx1 - range.tx0 + 1;
    const ny = range.ty1 - range.ty0 + 1;
    if (look !== this.look) {
      this.look = look;
      this.empty(0);
      this.empty(1);
    }

    let layer = this.layers[0]!;
    if (layer.L !== range.L || nx > layer.cols || ny > layer.rows) {
      const under = this.layers[1]!;
      const fits = under.L === range.L && nx <= under.cols && ny <= under.rows;
      if (fits || this.cover(layer, range) >= this.cover(under, range)) this.swap();
      if (!fits) this.start(range.L, nx, ny);
      layer = this.layers[0]!;
    }

    const tx0 = range.tx0 + (layer.view ? Math.round((layer.view.tx0 - range.tx0) / n) * n : 0);
    const shift = tx0 - range.tx0;
    layer.view = { n, tx0, ty0: range.ty0, nx, ny };
    this.globe.showPatchLayer(0, layer.view);
    this.globe.showPatchLayer(1, this.layers[1]!.count ? this.layers[1]!.view : null);
    this.shown = true;

    const todo: Array<{ tile: OrogenDetailTile; tx: number; ty: number; slot: number; key: number; d: number }> = [];
    for (let ty = range.ty0; ty <= range.ty1; ty++) {
      for (let tx = tx0; tx < tx0 + nx; tx++) {
        const slot = (ty % layer.rows) * layer.cols + (((tx % layer.cols) + layer.cols) % layer.cols);
        const key = tx * 1e5 + ty;
        if (layer.slots![slot] === key) continue;
        const tile = tiles.tile(range.L, ((tx % n) + n) % n, ty);
        if (tile?.data) {
          todo.push({ tile, tx, ty, slot, key, d: (tx + 0.5 - range.cx - shift) ** 2 + (ty + 0.5 - range.cy) ** 2 });
        }
      }
    }
    if (!todo.length) return;

    todo.sort((a, b) => a.d - b.d);
    const start = performance.now();
    for (const item of todo) {
      this.globe.putPatchTile(
        0,
        item.slot % layer.cols,
        Math.floor(item.slot / layer.cols),
        item.tx,
        item.ty,
        paint(item.tile)
      );
      if (Number.isNaN(layer.slots![item.slot])) layer.count++;
      layer.slots![item.slot] = item.key;
      if (performance.now() - start > budgetMs) break;
    }
  }

  private swap(): void {
    this.layers.reverse();
    this.globe.swapPatchLayers();
  }

  private start(level: number, nx: number, ny: number): void {
    const layer = this.layers[0]!;
    const cols = Math.max(layer.cols, Math.min(this.maxSpan, nx + 1));
    const rows = Math.max(layer.rows, Math.min(this.maxSpan, ny + 1));
    if (cols !== layer.cols || rows !== layer.rows) {
      this.globe.sizePatchLayer(0, cols, rows, DETAIL_SLOT);
      layer.cols = cols;
      layer.rows = rows;
      layer.slots = new Float64Array(cols * rows).fill(NaN);
    } else this.empty(0);
    layer.L = level;
    layer.count = 0;
    layer.view = null;
  }

  private empty(k: number): void {
    const layer = this.layers[k]!;
    if (layer.slots) {
      layer.slots.fill(NaN);
      this.globe.emptyPatchLayer(k);
    }
    layer.count = 0;
  }

  private cover(layer: DetailLayerState, range: OrogenDetailRange): number {
    if (layer.L < 0 || !layer.count) return 0;
    const n = 1 << range.L;
    const u0 = range.tx0 / n;
    const u1 = (range.tx1 + 1) / n;
    const v0 = (2 * range.ty0) / n;
    const v1 = (2 * (range.ty1 + 1)) / n;
    const na = 1 << layer.L;
    let sum = 0;
    for (const key of layer.slots ?? []) {
      if (Number.isNaN(key)) continue;
      const tx = Math.floor(key / 1e5);
      const ty = key - tx * 1e5;
      let a0 = tx / na;
      let a1 = (tx + 1) / na;
      const turn = Math.round((u0 + u1) / 2 - (a0 + a1) / 2);
      a0 += turn;
      a1 += turn;
      sum +=
        Math.max(0, Math.min(a1, u1) - Math.max(a0, u0)) *
        Math.max(0, Math.min((2 * (ty + 1)) / na, v1) - Math.max((2 * ty) / na, v0));
    }
    return sum / ((u1 - u0) * (v1 - v0));
  }
}

/**
 * The tiles a view wants: a level about the screen's own resolution, or null where the base picture is
 * already fine enough (or a pole/planet edge is in view).
 */
export function tileRange(
  places: Array<readonly [number, number] | null>,
  screenPx: number,
  textureW: number,
  most: number,
  maxLevel: number,
  maxSpan = Infinity
): OrogenDetailRange | null {
  const points = places.filter(Boolean) as Array<readonly [number, number]>;
  if (points.length < places.length * 0.9) return null;

  const centerLon = points[Math.floor(points.length / 2)]![0];
  let lon0 = Infinity;
  let lon1 = -Infinity;
  let lat0 = Infinity;
  let lat1 = -Infinity;
  for (const [lon, lat] of points) {
    const l = lon - Math.round((lon - centerLon) / 360) * 360;
    lon0 = Math.min(lon0, l);
    lon1 = Math.max(lon1, l);
    lat0 = Math.min(lat0, lat);
    lat1 = Math.max(lat1, lat);
  }

  const latSpan = lat1 - lat0;
  const lonSpan = lon1 - lon0;
  if (!(latSpan > 0) || lonSpan > 120 || lat1 > 85 || lat0 < -85) return null;

  const need = (360 * screenPx) / latSpan;
  const minLevel = Math.round(Math.log2(textureW / DETAIL_TILE)) + 1;
  if (need < 1.6 * textureW) return null;

  const marginLat = 0.12 * latSpan;
  const marginLon = 0.12 * lonSpan;
  for (
    let level = Math.max(minLevel, Math.min(maxLevel, Math.ceil(Math.log2(need / DETAIL_TILE) - 0.25)));
    level >= minLevel;
    level--
  ) {
    const n = 1 << level;
    const rows = n >> 1;
    const tx0 = Math.floor(((lon0 - marginLon + 180) / 360) * n);
    const tx1 = Math.floor(((lon1 + marginLon + 180) / 360) * n);
    const ty0 = Math.max(0, Math.floor(((90 - lat1 - marginLat) / 180) * rows));
    const ty1 = Math.min(rows - 1, Math.floor(((90 - lat0 + marginLat) / 180) * rows));
    const count = (tx1 - tx0 + 1) * (ty1 - ty0 + 1);
    if (count <= most && tx1 - tx0 < maxSpan && ty1 - ty0 < maxSpan) {
      return {
        L: level,
        tx0,
        tx1,
        ty0,
        ty1,
        cx: (((lon0 + lon1) / 2 + 180) / 360) * n,
        cy: ((90 - (lat0 + lat1) / 2) / 180) * rows
      };
    }
    if (level === minLevel) return null;
  }
  return null;
}
