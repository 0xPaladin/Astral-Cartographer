import { collectOrogenTransfers, runOrogenGeneration, runOrogenTerrain } from "./orogen-runner";
import type { OrogenProgress, OrogenSpec } from "./orogen-spec";
import { collectSkinTransfers, runSkinGeneration } from "./skin/skin-generator";
import type { SkinSpec } from "./skin/skin-spec";
import type { PlanetWorldData } from "./world-data";

export type OrogenWorkerRequest =
  | { type: "generate"; id: number; spec: OrogenSpec }
  | { type: "terrain"; id: number; spec: OrogenSpec; rasterWidth?: number }
  | { type: "skin"; id: number; spec: SkinSpec; rasterWidth?: number };

export type OrogenWorkerMessage =
  | { type: "progress"; id: number; progress: OrogenProgress }
  | { type: "done"; id: number; world: PlanetWorldData }
  | { type: "error"; id: number; message: string };

const workerScope = self as unknown as {
  postMessage: (message: OrogenWorkerMessage, transfer?: Transferable[]) => void;
  onmessage: ((event: MessageEvent<OrogenWorkerRequest>) => void) | null;
};

workerScope.onmessage = async (event: MessageEvent<OrogenWorkerRequest>) => {
  const data = event.data;
  if (!data) return;

  const { id } = data;
  try {
    if (data.type === "skin") {
      const world = runSkinGeneration(data.spec, { rasterWidth: data.rasterWidth });
      workerScope.postMessage({ type: "done", id, world }, collectSkinTransfers(world));
      return;
    }
    if (data.type === "terrain") {
      const world = await runOrogenTerrain(data.spec, {
        rasterWidth: data.rasterWidth,
        onProgress: progress => {
          workerScope.postMessage({ type: "progress", id, progress });
        }
      });
      workerScope.postMessage({ type: "done", id, world }, collectOrogenTransfers(world));
      return;
    }
    if (data.type !== "generate") return;
    const world = await runOrogenGeneration(data.spec, {
      onProgress: progress => {
        workerScope.postMessage({ type: "progress", id, progress });
      }
    });
    workerScope.postMessage({ type: "done", id, world }, collectOrogenTransfers(world));
  } catch (error) {
    const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
    workerScope.postMessage({ type: "error", id, message });
  }
};
