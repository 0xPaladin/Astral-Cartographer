import { OrogenCache } from "./orogen-cache";
import { runOrogenGeneration } from "./orogen-runner";
import {
  hashOrogenSpec,
  normalizeOrogenSpec,
  type OrogenProgress,
  type OrogenSpec,
  type OrogenWorldData
} from "./orogen-spec";
import type { OrogenWorkerMessage, OrogenWorkerRequest } from "./orogen-worker";

export interface OrogenGenerateOptions {
  onProgress?: (progress: OrogenProgress) => void;
  skipCache?: boolean;
  signal?: AbortSignal;
}

interface PendingJob {
  id: number;
  resolve: (world: OrogenWorldData) => void;
  reject: (err: unknown) => void;
  onProgress?: (progress: OrogenProgress) => void;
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
 * Coordinates Orogen planet generation in a dedicated Web Worker (with Node fallback
 * for unit tests), cancellation of superseded requests, and IndexedDB caching.
 */
export class OrogenService {
  private readonly cache: OrogenCache;
  private worker: Worker | null = null;
  private pending: PendingJob | null = null;
  private nextJobId = 1;
  private currentWorld: OrogenWorldData | null = null;

  constructor(cache = new OrogenCache()) {
    this.cache = cache;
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

  cancel(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.pending) {
      const job = this.pending;
      this.pending = null;
      job.reject(createAbortError());
    }
  }

  async clearCache(): Promise<void> {
    await this.cache.clear();
  }

  async generate(rawSpec: unknown = {}, options: OrogenGenerateOptions = {}): Promise<OrogenWorldData> {
    const { onProgress, skipCache = false, signal } = options;
    if (signal?.aborted) throw createAbortError();

    const spec = normalizeOrogenSpec(rawSpec);
    const cacheKey = hashOrogenSpec(spec);

    if (!skipCache) {
      const cached = await this.cache.get(cacheKey);
      if (signal?.aborted) throw createAbortError();
      if (cached) {
        const resolved = applyResolvedAntimeridian(cached, spec);
        this.currentWorld = resolved;
        onProgress?.({ stage: "done", pct: 100, label: "Loaded planet from cache" });
        return resolved;
      }
    }

    // Cancel any previous in-flight generation so only the latest request owns the worker.
    this.cancel();

    let generated: OrogenWorldData;
    if (typeof Worker !== "undefined") {
      generated = await this.runInWorker(spec, onProgress, signal);
    } else {
      generated = await runOrogenGeneration(spec, { onProgress, signal });
    }

    if (signal?.aborted) throw createAbortError();

    const resolved = applyResolvedAntimeridian(generated, spec);
    this.currentWorld = resolved;
    await this.cache.set(cacheKey, resolved);
    return resolved;
  }

  private runInWorker(
    spec: OrogenSpec,
    onProgress?: (progress: OrogenProgress) => void,
    signal?: AbortSignal
  ): Promise<OrogenWorldData> {
    const id = this.nextJobId++;
    const worker = this.ensureWorker();

    return new Promise<OrogenWorldData>((resolve, reject) => {
      const cleanupAbort = () => {
        signal?.removeEventListener("abort", onAbort);
      };

      const onAbort = () => {
        if (this.pending?.id === id) {
          this.cancel();
        }
      };

      signal?.addEventListener("abort", onAbort, { once: true });

      this.pending = {
        id,
        onProgress,
        resolve: world => {
          cleanupAbort();
          resolve(world);
        },
        reject: err => {
          cleanupAbort();
          reject(err);
        }
      };

      const message: OrogenWorkerRequest = { type: "generate", id, spec };
      worker.postMessage(message);
    });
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
