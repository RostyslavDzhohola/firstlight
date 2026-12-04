import { describe, expect, it } from "vitest";
import { AtlasBaker, KEEP_ATLASES, type MapWorkerIn, type MapWorkerOut } from "./mapAtlasBaker.ts";
import { fogResolution, newFogMask } from "./mapFog.ts";
import type { BodyId } from "@firstlight/shared";

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** A baker with an 8-texel fake bake whose faces go through one at a time (`step`), and bitmaps the test releases. */
function rig(opts: { bitmaps?: boolean; failBakeOn?: BodyId } = {}) {
  const out: MapWorkerOut[] = [];
  const pauses: (() => void)[] = [];
  const bitmaps: ((b: ImageBitmap | null) => void)[] = [];
  let bakes = 0;
  const baker = new AtlasBaker({
    post: (m) => void out.push(m),
    pause: () => new Promise<void>((r) => pauses.push(r)),
    now: () => 0,
    resolution: () => 8,
    site: () => null,
    bakeFace: (terrain) => {
      if (terrain.body.id === opts.failBakeOn) throw new Error("bake broke");
      bakes++;
      return { colour: new Uint32Array(64).fill(0xff336699), height: new Int16Array(64).fill(160) };
    },
    ...(opts.bitmaps ? { toBitmap: () => new Promise<ImageBitmap | null>((r) => bitmaps.push(r)) } : {}),
  });
  const step = async (n = 1) => {
    for (let i = 0; i < n; i++) {
      await tick();
      for (const go of pauses.splice(0)) go(); // a bake left behind is waiting too: it wakes and stops
      await tick();
    }
  };
  const render = (id: number, body: BodyId, w = 8): MapWorkerIn => ({ type: "render", id, body, c: [0, 0, 1], rot: 0, ppr: 6, w, h: 8, limb: false });
  const rendered = () => out.filter((m) => m.type === "rendered");
  const faces = (body: BodyId) => out.filter((m) => m.type === "face" && m.body === body).map((m) => (m as { baked: number }).baked);
  return { baker, out, bitmaps, step, render, rendered, faces, bakes: () => bakes };
}

describe("map atlas baker", () => {
  it("reports the face count the image was drawn from when the bake finishes while the bitmap is made", async () => {
    const r = rig({ bitmaps: true });
    r.baker.handle({ type: "bake", body: "arcadia", near: [0, 0, 1] });
    await r.step(5);
    expect(r.faces("arcadia")).toEqual([1, 2, 3, 4, 5]);
    r.baker.handle(r.render(1, "arcadia"));
    await tick();
    expect(r.bitmaps).toHaveLength(1); // drawn from five faces, waiting on its bitmap
    await r.step(); // the last face bakes meanwhile
    expect(r.faces("arcadia")).toEqual([1, 2, 3, 4, 5, 6]);
    const bmp = { close() {} } as unknown as ImageBitmap;
    r.bitmaps.shift()!(bmp);
    await tick();
    expect(r.rendered()).toEqual([expect.objectContaining({ id: 1, baked: 5, bitmap: bmp, pixels: null })]);
    // The view asked for again (the client does, below six) is the complete one.
    r.baker.handle(r.render(2, "arcadia"));
    await tick();
    r.bitmaps.shift()!(bmp);
    await tick();
    expect(r.rendered()[1]).toMatchObject({ id: 2, baked: 6 });
  });

  it("answers every request, also one that can't be drawn, and carries on", async () => {
    const r = rig();
    r.baker.handle(r.render(1, "arcadia")); // nothing baked yet
    await tick();
    expect(r.rendered()[0]).toMatchObject({ id: 1, baked: 0, bitmap: null, pixels: null });
    r.baker.handle({ type: "bake", body: "arcadia", near: [0, 0, 1] });
    await r.step(6);
    r.baker.handle(r.render(2, "arcadia", -1)); // an impossible size throws inside the draw
    r.baker.handle(r.render(3, "arcadia"));
    r.baker.handle(r.render(4, "hollowmere")); // another body's atlas
    await tick();
    const [, bad, good, other] = r.rendered() as Extract<MapWorkerOut, { type: "rendered" }>[];
    expect(bad).toMatchObject({ id: 2, bitmap: null, pixels: null });
    expect(bad!.error).toBeTruthy();
    expect(good).toMatchObject({ id: 3, baked: 6 });
    expect(good!.pixels!.byteLength).toBe(8 * 8 * 4); // no bitmaps here: the pixels are sent
    expect(other).toMatchObject({ id: 4, baked: 0, pixels: null });
  });

  it("reports a bake that throws and bakes the body again when asked", async () => {
    const r = rig({ failBakeOn: "hollowmere" });
    r.baker.handle({ type: "bake", body: "hollowmere", near: [0, 0, 1] });
    await r.step();
    expect(r.out).toContainEqual({ type: "bakeFailed", body: "hollowmere", error: "bake broke" });
    r.baker.handle(r.render(1, "hollowmere"));
    await tick();
    expect(r.rendered()[0]).toMatchObject({ id: 1, pixels: null });
    r.baker.handle({ type: "bake", body: "hollowmere", near: [0, 0, 1] });
    await r.step();
    expect(r.out.filter((m) => m.type === "bakeFailed")).toHaveLength(2);
  });

  it("keeps the last three bodies' atlases, resumes a part-baked one and bakes an evicted one again", async () => {
    const r = rig();
    const visit = async (body: BodyId, faces: number) => {
      r.baker.handle({ type: "bake", body, near: [0, 0, 1] });
      await r.step(faces);
    };
    expect(KEEP_ATLASES).toBe(3);
    await visit("arcadia", 6);
    await visit("hollowmere", 2); // left after two faces
    await visit("meridian", 6);
    expect(r.bakes()).toBe(14);
    await visit("hollowmere", 6);
    expect(r.faces("hollowmere")).toEqual([1, 2, 2, 3, 4, 5, 6]); // where it stood, then the four left
    expect(r.bakes()).toBe(18);
    await visit("arcadia", 1);
    expect(r.faces("arcadia").slice(-1)).toEqual([6]); // still in hand: nothing baked
    expect(r.bakes()).toBe(18);
    await visit("scoria", 6); // a fourth body: meridian, the least recently visited, goes
    await visit("meridian", 6);
    expect(r.bakes()).toBe(30);
    expect(r.faces("meridian")).toEqual([1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6]);
    // Asked again for the body in hand (a restarted client): told where the bake stands.
    r.baker.handle({ type: "bake", body: "meridian", near: [0, 0, 1] });
    expect(r.faces("meridian").slice(-1)).toEqual([6]);
  });

  it("veils everything until the player's fog arrives, and again once it is cleared", async () => {
    const r = rig();
    r.baker.handle({ type: "bake", body: "arcadia", near: [0, 0, 1] });
    await r.step(6);
    const centre = async (id: number) => {
      r.baker.handle(r.render(id, "arcadia"));
      await tick();
      const m = r.rendered().find((x) => x.type === "rendered" && x.id === id) as Extract<MapWorkerOut, { type: "rendered" }>;
      return new Uint32Array(m.pixels!)[4 * 8 + 4]!;
    };
    const veiled = await centre(1);
    const all = newFogMask(fogResolution("arcadia"));
    all.bits.fill(255);
    r.baker.handle({ type: "fog", body: "arcadia", n: all.n, bits: all.bits });
    const clear = await centre(2);
    expect(clear).not.toBe(veiled);
    r.baker.handle({ type: "clearFog" }); // another player: the last one's mask must not show
    expect(await centre(3)).toBe(veiled);
    // Portus has no fog: nothing to wait for.
    r.baker.handle({ type: "bake", body: "portus", near: [0, 1, 0] });
    await r.step(6);
    r.baker.handle({ type: "render", id: 9, body: "portus", c: [0, 1, 0], rot: 0, ppr: 6, w: 8, h: 8, limb: false });
    await tick();
    const hub = r.rendered().find((x) => x.type === "rendered" && x.id === 9) as Extract<MapWorkerOut, { type: "rendered" }>;
    expect(new Uint32Array(hub.pixels!)[4 * 8 + 4]).toBe(clear);
  });
});
