import { fineWindow, type OrogenDetailPixels, type OrogenDetailWindow } from "@orogen/v2/js/finish/fine-detail.js";

interface DetailWindowRequest {
  type: "window";
  id: number;
  src: unknown;
  win: OrogenDetailWindow;
}

type DetailWindowResponse =
  | { type: "done"; id: number; out: OrogenDetailPixels }
  | { type: "error"; id: number; message: string };

const workerScope = self as unknown as {
  postMessage: (message: DetailWindowResponse, transfer?: Transferable[]) => void;
  onmessage: ((event: MessageEvent<DetailWindowRequest>) => void) | null;
};

workerScope.onmessage = (event: MessageEvent<DetailWindowRequest>) => {
  const data = event.data;
  if (data?.type !== "window") return;
  try {
    const out = fineWindow(data.src, data.win);
    workerScope.postMessage({ type: "done", id: data.id, out }, [out.h.buffer, out.sea.buffer, out.wat.buffer]);
  } catch (error) {
    const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
    workerScope.postMessage({ type: "error", id: data.id, message });
  }
};
