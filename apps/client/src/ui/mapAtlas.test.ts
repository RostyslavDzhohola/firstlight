import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_RESTARTS, MapAtlasClient, RESTART_MS, retryMs, type AtlasWorker, type ViewImage } from "./mapAtlas.ts";
import type { MapWorkerIn, MapWorkerOut } from "./mapAtlasBaker.ts";
import { newFogMask } from "./mapFog.ts";

class FakeWorker implements AtlasWorker {
  sent: MapWorkerIn[] = [];
  dead = false;
  onmessage: ((e: { data: MapWorkerOut }) => void) | null = null;
  onerror: ((e: { message?: string }) => void) | null = null;
  onmessageerror: ((e: unknown) => void) | null = null;
  postMessage(m: MapWorkerIn) {
    this.sent.push(m);
  }
  terminate() {
    this.dead = true;
  }
  reply(m: MapWorkerOut) {
    this.onmessage?.({ data: m });
  }
  renders() {
    return this.sent.filter((m) => m.type === "render") as Extract<MapWorkerIn, { type: "render" }>[];
  }
}

function rig() {
  const workers: FakeWorker[] = [];
  const timers: { fn: () => void; ms: number }[] = [];
  const client = new MapAtlasClient(() => {
    const w = new FakeWorker();
    workers.push(w);
    return w;
  }, (fn, ms) => void timers.push({ fn, ms }));
  const bitmap = () => ({ close: vi.fn() }) as unknown as ImageBitmap & { close: ReturnType<typeof vi.fn> };
  const rendered = (id: number, b: ImageBitmap | null, baked = 6): MapWorkerOut => ({ type: "rendered", id, body: "arcadia", baked, w: 8, h: 8, bitmap: b, pixels: null });
  return { client, workers, timers, bitmap, rendered };
}
const req = (x = 0) => ({ c: [x, 0, 1] as [number, number, number], rot: 0, ppr: 100, w: 8, h: 8 });

describe("map atlas client", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("keeps one request in flight per channel and only the newest waiting", () => {
    const { client, workers, bitmap, rendered } = rig();
    const owner = {};
    const got: (ViewImage | null)[] = [];
    client.render("map", owner, "arcadia", req(1), (i) => got.push(i));
    client.render("map", owner, "arcadia", req(2), (i) => got.push(i));
    client.render("map", owner, "arcadia", req(3), (i) => got.push(i));
    client.render("minimap", owner, "arcadia", req(9), () => {});
    const w = workers[0]!;
    expect(w.renders().map((m) => m.c[0])).toEqual([1, 9]);
    w.reply(rendered(w.renders()[0]!.id, bitmap(), 5));
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ baked: 5, body: "arcadia", req: req(1) });
    expect(w.renders().map((m) => m.c[0])).toEqual([1, 9, 3]); // 2 was overtaken
  });

  it("lets every waiting view go when the worker fails, then replaces it with the bake and the fog sent again", () => {
    const { client, workers, timers, bitmap, rendered } = rig();
    const mask = newFogMask(8);
    mask.bits[0] = 0b101;
    client.bake("arcadia", [0, 0, 1]);
    client.fog("arcadia", mask);
    const got: (ViewImage | null)[] = [];
    client.render("map", {}, "arcadia", req(1), (i) => got.push(i));
    client.render("map", {}, "arcadia", req(2), (i) => got.push(i));
    client.render("minimap", {}, "arcadia", req(3), (i) => got.push(i));
    workers[0]!.reply({ type: "face", body: "arcadia", baked: 3, ms: 5 });
    expect(client.baked).toBe(3);
    workers[0]!.onerror!({ message: "boom" });
    expect(got).toEqual([null, null, null]); // in flight and waiting alike
    expect(workers[0]!.dead).toBe(true);
    expect(client.baked).toBe(0);
    // Until the replacement starts, a view that asks is told no at once (it backs off) and no worker is made.
    client.render("map", {}, "arcadia", req(4), (i) => got.push(i));
    expect(got).toHaveLength(4);
    expect(workers).toHaveLength(1);
    expect(timers.map((t) => t.ms)).toEqual([RESTART_MS]);
    mask.bits[1] = 7; // seen more meanwhile: the replay sends the mask as it is now
    timers.shift()!.fn();
    const w = workers[1]!;
    expect(w.sent[0]).toEqual({ type: "bake", body: "arcadia", near: [0, 0, 1] });
    expect(w.sent[1]).toMatchObject({ type: "fog", body: "arcadia", n: 8 });
    expect([...(w.sent[1] as { bits: Uint8Array }).bits.slice(0, 2)]).toEqual([0b101, 7]);
    expect((w.sent[1] as { bits: Uint8Array }).bits).not.toBe(mask.bits);
    // The channels are free again.
    client.render("map", {}, "arcadia", req(5), (i) => got.push(i));
    const b = bitmap();
    w.reply(rendered(w.renders()[0]!.id, b));
    expect(got[4]).toMatchObject({ image: b });
    // A late word from the dead worker changes nothing.
    workers[0]!.reply({ type: "face", body: "arcadia", baked: 6, ms: 1 });
    expect(client.baked).toBe(0);
  });

  it("gives up after a few failures in a row, and counts afresh once a bake comes through", () => {
    const { client, workers, timers } = rig();
    client.bake("arcadia", [0, 0, 1]);
    workers[0]!.onerror!({ message: "1" });
    timers.shift()!.fn();
    workers[1]!.reply({ type: "bakeFailed", body: "arcadia", error: "2" }); // a bake that throws counts too
    expect(workers[1]!.dead).toBe(true);
    timers.shift()!.fn();
    workers[2]!.reply({ type: "face", body: "arcadia", baked: 6, ms: 1 }); // sound again
    for (let i = 0; i < MAX_RESTARTS; i++) {
      workers[workers.length - 1]!.onmessageerror!({});
      expect(timers.map((t) => t.ms)).toEqual([RESTART_MS * 2 ** i]);
      timers.shift()!.fn();
    }
    expect(workers).toHaveLength(3 + MAX_RESTARTS);
    workers[workers.length - 1]!.onerror!({ message: "last" });
    expect(timers).toHaveLength(0);
    const got: unknown[] = [];
    client.render("map", {}, "arcadia", req(), (i) => got.push(i));
    expect(got).toEqual([null]);
    expect(workers).toHaveLength(3 + MAX_RESTARTS);
  });

  it("closes an image that arrives after its owner let go, and never calls the owner", () => {
    const { client, workers, bitmap, rendered } = rig();
    const panel = {}, minimap = {};
    const calls: string[] = [];
    client.render("map", panel, "arcadia", req(1), () => calls.push("panel 1"));
    client.render("map", panel, "arcadia", req(2), () => calls.push("panel 2"));
    client.render("minimap", minimap, "arcadia", req(3), () => calls.push("minimap"));
    client.release(panel); // the map closed
    // Opened again on the same body before the old reply: a new request, behind the one in flight.
    client.render("map", panel, "arcadia", req(4), () => calls.push("panel 4"));
    const w = workers[0]!;
    const late = bitmap();
    w.reply(rendered(w.renders()[0]!.id, late));
    expect(late.close).toHaveBeenCalledOnce();
    expect(calls).toEqual([]);
    expect(w.renders().map((m) => m.c[0])).toEqual([1, 3, 4]);
    w.reply(rendered(w.renders()[2]!.id, bitmap()));
    w.reply(rendered(w.renders()[1]!.id, bitmap()));
    expect(calls).toEqual(["panel 4", "minimap"]);
    // A reply nobody is waiting for is closed too.
    const stray = bitmap();
    w.reply(rendered(999, stray));
    expect(stray.close).toHaveBeenCalledOnce();
  });

  it("backs off a view's retries from a quarter second to four", () => {
    expect([0, 1, 2, 3, 4, 9].map(retryMs)).toEqual([250, 500, 1000, 2000, 4000, 4000]);
  });
});
