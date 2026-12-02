import type { OrogenWorldData } from "./orogen-spec";

const DB_NAME = "astral-orogen-cache";
const STORE_NAME = "planets";
const DB_VERSION = 1;
const DEFAULT_MAX_ENTRIES = 5;

interface CachedPlanetRecord {
  key: string;
  cachedAt: number;
  lastAccessAt: number;
  world: OrogenWorldData;
}

function getIndexedDbFactory(): IDBFactory | null {
  if (typeof globalThis === "undefined") return null;
  const candidate = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  return candidate ?? null;
}

function openCacheDb(): Promise<IDBDatabase | null> {
  const idb = getIndexedDbFactory();
  if (!idb) return Promise.resolve(null);

  return new Promise(resolve => {
    try {
      const request = idb.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "key" });
          store.createIndex("lastAccessAt", "lastAccessAt", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

function reqResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

export class OrogenCache {
  private readonly maxEntries: number;

  constructor(maxEntries = DEFAULT_MAX_ENTRIES) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  async get(key: string): Promise<OrogenWorldData | null> {
    const db = await openCacheDb();
    if (!db) return null;

    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const record = (await reqResult(store.get(key))) as CachedPlanetRecord | undefined;
      if (!record?.world) {
        await txDone(tx);
        return null;
      }
      record.lastAccessAt = Date.now();
      store.put(record);
      await txDone(tx);
      return record.world;
    } catch {
      return null;
    } finally {
      db.close();
    }
  }

  async set(key: string, world: OrogenWorldData): Promise<void> {
    const db = await openCacheDb();
    if (!db) return;

    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const now = Date.now();
      const record: CachedPlanetRecord = {
        key,
        cachedAt: now,
        lastAccessAt: now,
        world
      };
      store.put(record);

      const allRecords = (await reqResult(store.getAll())) as CachedPlanetRecord[];
      if (allRecords.length > this.maxEntries) {
        allRecords.sort((a, b) => a.lastAccessAt - b.lastAccessAt);
        const overflow = allRecords.length - this.maxEntries;
        for (let i = 0; i < overflow; i++) {
          store.delete(allRecords[i]!.key);
        }
      }
      await txDone(tx);
    } catch {
      // Cache persistence is best-effort; quota/private-mode errors never block generation.
    } finally {
      db.close();
    }
  }

  async clear(): Promise<void> {
    const db = await openCacheDb();
    if (!db) return;

    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      await txDone(tx);
    } catch {
      // Ignore storage clear failures.
    } finally {
      db.close();
    }
  }
}
