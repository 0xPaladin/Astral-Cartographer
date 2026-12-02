import { collectOrogenTransfers, runOrogenGeneration } from "./orogen-runner";
import type { OrogenProgress, OrogenSpec, OrogenWorldData } from "./orogen-spec";

export type OrogenWorkerRequest = {
  type: "generate";
  id: number;
  spec: OrogenSpec;
};

export type OrogenWorkerMessage =
  | { type: "progress"; id: number; progress: OrogenProgress }
  | { type: "done"; id: number; world: OrogenWorldData }
  | { type: "error"; id: number; message: string };

const workerScope = self as unknown as {
  postMessage: (message: OrogenWorkerMessage, transfer?: Transferable[]) => void;
  onmessage: ((event: MessageEvent<OrogenWorkerRequest>) => void) | null;
};

workerScope.onmessage = async (event: MessageEvent<OrogenWorkerRequest>) => {
  const data = event.data;
  if (data?.type !== "generate") return;

  const { id, spec } = data;
  try {
    const world = await runOrogenGeneration(spec, {
      onProgress: progress => {
        workerScope.postMessage({ type: "progress", id, progress });
      }
    });
    const transfers = collectOrogenTransfers(world);
    workerScope.postMessage({ type: "done", id, world }, transfers);
  } catch (error) {
    const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
    workerScope.postMessage({ type: "error", id, message });
  }
};
