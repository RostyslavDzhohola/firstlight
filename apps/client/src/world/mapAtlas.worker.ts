// Web Worker shell for the map atlas (ui/mapAtlasBaker.ts has the logic and its tests): bakes a
// body's atlas off the main thread and draws map views from it, so the main thread only draws
// finished images.

import { AtlasBaker, type MapWorkerIn, type MapWorkerOut } from "../ui/mapAtlasBaker.ts";

export type { MapWorkerIn, MapWorkerOut };

const scope = self as unknown as { postMessage(m: MapWorkerOut, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent<MapWorkerIn>) => void) | null };

const canBitmap = typeof createImageBitmap === "function" && typeof ImageData === "function";
const baker = new AtlasBaker({
  post: (m, transfer) => scope.postMessage(m, transfer),
  toBitmap: async (pixels, w, h) => (canBitmap ? createImageBitmap(new ImageData(pixels, w, h)) : null),
});

scope.onmessage = (e) => baker.handle(e.data);
