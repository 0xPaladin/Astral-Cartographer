import { OrogenCache } from "./orogen-cache";
import { runOrogenGeneration, runOrogenTerrain } from "./orogen-runner";
import {
  hashOrogenSpec,
  normalizeOrogenSpec,
  type OrogenProgress,
  type OrogenSpec,
  type OrogenWorldData
} from "./orogen-spec";
import type { OrogenWorkerMessage, OrogenWorkerRequest } from "./orogen-worker";
import { runSkinGeneration } from "./skin/skin-generator";
import { hashSkinSpec, normalizeSkinSpec, type SkinSpec } from "./skin/skin-spec";
import type { PlanetWorldData, SkinWorldData } from "./world-data";

export interface OrogenGenerateOptions {
  onProgress?: (progress: OrogenProgress) => void;
  skipCache?: boolean;
  signal?: AbortSignal;
  /** interactive owns the worker; background waits and is preempted by interactive */
  priority?: "interactive" | "background";
  /** override output raster width (e.g. 256 for fast previews) */
  rasterWidth?: number;
}

type WorldRequest =
  | { kind: "orogen"; spec: OrogenSpec; cacheKey: string }
  | { kind: "terrain"; spec: OrogenSpec; cacheKey: string; rasterWidth?: number }
  | { kind: "skin"; spec: SkinSpec; cacheKey: string; rasterWidth?: number };

interface PendingJob {
  id: number;
  resolve: (world: PlanetWorldData) => void;
  reject: (err: unknown) => void;
  onProgress?: (progress: OrogenProgress) => void;
}

interface BackgroundJob {
  request: WorldRequest;
  options: OrogenGenerateOptions;
  resolve: (world: PlanetWorldData) => void;
  reject: (err: unknown) => void;
}

export interface OrogenServiceRunners {
  orogen?: (
    spec: OrogenSpec,
    options: { onProgress?: (p: OrogenProgress) => void; signal?: AbortSignal }
  ) => Promise<OrogenWorldData>;
  terrain?: (
    spec: OrogenSpec,
    options: { onProgress?: (p: OrogenProgress) => void; signal?: AbortSignal; rasterWidth?: number }
  ) => Promise<OrogenWorldData>;
  skin?: (spec: SkinSpec, options?: { rasterWidth?: number }) => SkinWorldData | Promise<SkinWorldData>;
}

function createAbortError(message = "Orogen generation cancelled"): DOMException {
  return new DOMException(message, "AbortError");
}

function applyResolvedAntimeridian(world: OrogenWorldData, spec: OrogenSpec): OrogenWorldData {
  if (spec.antimeridianLon === "auto") return world;
  if (world.antimeridianLon === spec.antimeridianLon && world.spec.antimeridianLon === spec.antimeridianLon) {
    return world;
  }
  return {
    ...world,
    spec: { ...world.spec, antimeridianLon: spec.antimeridianLon },
    antimeridianLon: spec.antimeridianLon
  };
}

/**
 * Coordinates world generation in a dedicated Web Worker (with Node fallback for unit tests),
 * a single-job queue — interactive requests preempt background previews — and IndexedDB caching.
 */
export class OrogenService {
  private readonly cache: OrogenCache;
  private readonly runners: Required<OrogenServiceRunners>;
  private worker: Worker | null = null;
  private pending: PendingJob | null = null;
  private queue: BackgroundJob[] = [];
  private backgroundActive = false;
  private interactive = 0;
  private nextJobId = 1;
  private currentWorld: OrogenWorldData | null = null;

  constructor(cache = new OrogenCache(), runners: OrogenServiceRunners = {}) {
    this.cache = cache;
    this.runners = {
      orogen: runners.orogen ?? ((spec, opts) => runOrogenGeneration(spec, opts)),
      terrain: runners.terrain ?? ((spec, opts) => runOrogenTerrain(spec, opts)),
      skin: runners.skin ?? ((spec, opts) => runSkinGeneration(spec, opts))
    };
  }

  getCurrentWorld(): OrogenWorldData | null {
    return this.currentWorld;
  }

  setAntimeridianLon(lon: number): OrogenWorldData | null {
    if (!this.currentWorld) return null;
    const normalizedLon = ((((lon + 180) % 360) + 360) % 360) - 180;
    this.currentWorld = {
      ...this.currentWorld,
      antimeridianLon: normalizedLon,
      spec: { ...this.currentWorld.spec, antimeridianLon: normalizedLon }
    };
    return this.currentWorld;
  }

  /** Terminate whatever runs and drop every queued job. */
  cancel(): void {
    this.cancelActive();
    for (const job of this.queue.splice(0)) job.reject(createAbortError());
  }

  async clearCache(): Promise<void> {
    await this.cache.clear();
  }

  async generate(rawSpec: unknown = {}, options: OrogenGenerateOptions = {}): Promise<OrogenWorldData> {
    const spec = normalizeOrogenSpec(rawSpec);
    const cacheKey = hashOrogenSpec(spec);

    if (!options.skipCache) {
      const cached = await this.cache.get(cacheKey);
      if (options.signal?.aborted) throw createAbortError();
      if (cached?.kind === "orogen") {
        const resolved = applyResolvedAntimeridian(cached, spec);
        this.currentWorld = resolved;
        options.onProgress?.({ stage: "done", pct: 100, label: "Loaded planet from cache" });
        return resolved;
      }
    }

    const request: WorldRequest = { kind: "orogen", spec, cacheKey };
    if (this.priorityOf(options) === "background") {
      return (await this.enqueue(request, options)) as OrogenWorldData;
    }

    this.interactive++;
    try {
      this.cancelActive();
      const world = (await this.execute(request, options)) as OrogenWorldData;
      this.currentWorld = world;
      return world;
    } finally {
      this.interactive--;
      void this.drain();
    }
  }

  /** Fast terrain-only pass (no climate, rivers, geology, or finish); never overwrites the full-world cache. */
  async generateTerrain(rawSpec: unknown = {}, options: OrogenGenerateOptions = {}): Promise<OrogenWorldData> {
    const spec = normalizeOrogenSpec(rawSpec);
    const cacheKey = hashOrogenSpec(spec);

    if (!options.skipCache) {
      const cached = await this.cache.get(cacheKey);
      if (options.signal?.aborted) throw createAbortError();
      if (cached?.kind === "orogen") return applyResolvedAntimeridian(cached, spec);
    }

    const request: WorldRequest = { kind: "terrain", spec, cacheKey, rasterWidth: options.rasterWidth };
    const effectiveOpts = { ...options, skipCache: true };
    if (this.priorityOf(options) === "background") {
      return (await this.enqueue(request, effectiveOpts)) as OrogenWorldData;
    }

    this.interactive++;
    try {
      this.cancelActive();
      return (await this.execute(request, effectiveOpts)) as OrogenWorldData;
    } finally {
      this.interactive--;
      void this.drain();
    }
  }

  async generateSkin(rawSpec: unknown = {}, options: OrogenGenerateOptions = {}): Promise<SkinWorldData> {
    const spec = normalizeSkinSpec(rawSpec);
    const cacheKey = hashSkinSpec(spec);
    const isPreviewWidth = options.rasterWidth !== undefined && options.rasterWidth !== 1024;

    if (!options.skipCache && !isPreviewWidth) {
      const cached = await this.cache.get(cacheKey);
      if (cached?.kind === "skin") return cached;
    }

    const request: WorldRequest = { kind: "skin", spec, cacheKey, rasterWidth: options.rasterWidth };
    const effectiveOpts = isPreviewWidth ? { ...options, skipCache: true } : options;
    if (this.priorityOf(options) === "background") {
      return (await this.enqueue(request, effectiveOpts)) as SkinWorldData;
    }

    this.interactive++;
    try {
      this.cancelActive();
      return (await this.execute(request, effectiveOpts)) as SkinWorldData;
    } finally {
      this.interactive--;
      void this.drain();
    }
  }

  private priorityOf(options: OrogenGenerateOptions): "interactive" | "background" {
    return options.priority ?? "interactive";
  }

  private enqueue(request: WorldRequest, options: OrogenGenerateOptions): Promise<PlanetWorldData> {
    return new Promise<PlanetWorldData>((resolve, reject) => {
      this.queue.push({ request, options, resolve, reject });
      void this.drain();
    });
  }

  /** Run the next background job when nothing else owns the worker. */
  private async drain(): Promise<void> {
    if (this.backgroundActive || this.pending || this.interactive > 0 || this.queue.length === 0) return;
    const job = this.queue.shift()!;
    this.backgroundActive = true;
    try {
      job.resolve(await this.execute(job.request, job.options));
    } catch (error) {
      job.reject(error);
    } finally {
      this.backgroundActive = false;
      void this.drain();
    }
  }

  private async execute(request: WorldRequest, options: OrogenGenerateOptions): Promise<PlanetWorldData> {
    const world =
      typeof Worker !== "undefined"
        ? await this.runInWorker(request, options.onProgress, options.signal)
        : await this.runInProcess(request, options);
    if (options.signal?.aborted) throw createAbortError();

    const resolved =
      request.kind === "orogen" || request.kind === "terrain"
        ? applyResolvedAntimeridian(world as OrogenWorldData, request.spec)
        : world;
    if (!options.skipCache && request.kind !== "terrain") await this.cache.set(request.cacheKey, resolved);
    return resolved;
  }

  private async runInProcess(request: WorldRequest, options: OrogenGenerateOptions): Promise<PlanetWorldData> {
    if (request.kind === "skin") return await this.runners.skin(request.spec, { rasterWidth: request.rasterWidth });
    if (request.kind === "terrain") {
      return await this.runners.terrain(request.spec, {
        onProgress: options.onProgress,
        signal: options.signal,
        rasterWidth: request.rasterWidth
      });
    }
    return await this.runners.orogen(request.spec, { onProgress: options.onProgress, signal: options.signal });
  }

  private runInWorker(
    request: WorldRequest,
    onProgress?: (progress: OrogenProgress) => void,
    signal?: AbortSignal
  ): Promise<PlanetWorldData> {
    const id = this.nextJobId++;
    const worker = this.ensureWorker();

    return new Promise<PlanetWorldData>((resolve, reject) => {
      const onAbort = () => {
        if (this.pending?.id === id) this.cancelActive();
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      const cleanup = () => signal?.removeEventListener("abort", onAbort);

      this.pending = {
        id,
        onProgress,
        resolve: world => {
          cleanup();
          resolve(world);
        },
        reject: err => {
          cleanup();
          reject(err);
        }
      };

      const message: OrogenWorkerRequest =
        request.kind === "skin"
          ? { type: "skin", id, spec: request.spec, rasterWidth: request.rasterWidth }
          : request.kind === "terrain"
            ? { type: "terrain", id, spec: request.spec, rasterWidth: request.rasterWidth }
            : { type: "generate", id, spec: request.spec };
      worker.postMessage(message);
    });
  }

  private cancelActive(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    const job = this.pending;
    this.pending = null;
    job?.reject(createAbortError());
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;

    const worker = new Worker(new URL("./orogen-worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<OrogenWorkerMessage>) => {
      const msg = event.data;
      const job = this.pending;
      if (!job || msg.id !== job.id) return;

      if (msg.type === "progress") {
        job.onProgress?.(msg.progress);
        return;
      }

      this.pending = null;
      if (msg.type === "done") {
        job.resolve(msg.world);
      } else {
        job.reject(new Error(msg.message));
      }
    };

    worker.onerror = event => {
      const job = this.pending;
      this.pending = null;
      this.worker = null;
      worker.terminate();
      job?.reject(new Error(event.message || "Orogen worker crashed"));
    };

    this.worker = worker;
    return worker;
  }
}

export const orogenService = new OrogenService();
