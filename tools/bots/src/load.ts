// Load-test bots (F2). Each bot joins a body through /api/play, wanders around the main pad at
// running speed sending 20 Hz inputs that pass server validation, optionally shoots, and counts
// the bytes it receives. Bots only ever join load-test rooms in production (never the public world).
//
// With --metrics (and LOADTEST_SECRET, as the server has it) it also samples the server's own numbers
// from /api/metrics every 20 s (the room keeps its last 400 ticks, 20 s at 20 Hz): tick time of the
// bots' room (p50 = the median window's, p95 = the worst window's, max), and the process RSS before the
// bots join, at the end, and 10 s after they leave.
//
// Usage:
//   node src/load.ts --url http://localhost:2567 --bots 40 --body arcadia --seconds 120 --dev [--fire] [--metrics]
//   LOADTEST_SECRET=… node src/load.ts --url https://api.firstlight.one4all.dev --bots 40 --seconds 600
// Production also needs LOADTEST_ENABLED=1 on the server for the run, and a strong secret (D-security-1, -2).

import { BODIES, createTerrain, padDirs, type BodyId } from "@firstlight/shared";
import { PROTOCOL_VERSION } from "@firstlight/shared/net/protocol";

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i]!;
  if (a.startsWith("--")) {
    const next = process.argv[i + 1];
    if (next && !next.startsWith("--")) {
      args.set(a.slice(2), next);
      i++;
    } else args.set(a.slice(2), "1");
  }
}
const URL_ = args.get("url") ?? "http://localhost:2567";
const BOTS = Number(args.get("bots") ?? 10);
const BODY = (args.get("body") ?? "arcadia") as BodyId;
const SECONDS = Number(args.get("seconds") ?? 60);
const DEV = args.has("dev");
const FIRE = args.has("fire");
const SECRET = process.env.LOADTEST_SECRET ?? "";
const METRICS = args.has("metrics");

interface RoomTicks {
  roomId: string;
  metadata?: { body?: string; loadtest?: boolean };
  clients: number;
  tickP50: number;
  tickP95: number;
  tickMax: number;
}
/** The server's /api/metrics (needs the load-test secret), or null. */
async function serverMetrics(): Promise<{ rooms: RoomTicks[]; rssMB: number; heapMB: number } | null> {
  if (!METRICS) return null;
  try {
    const r = await fetch(`${URL_}/api/metrics`, { headers: { "x-loadtest-secret": SECRET } });
    return r.ok ? ((await r.json()) as { rooms: RoomTicks[]; rssMB: number; heapMB: number }) : null;
  } catch {
    return null;
  }
}
/** Each 20 s window of the bots' room(s): [p50, p95, max]. */
const tickWindows: [number, number, number][] = [];
const sampleTicks = async () => {
  const m = await serverMetrics();
  for (const r of m?.rooms ?? []) if (r.metadata?.loadtest && r.metadata.body === BODY && r.clients > 0) tickWindows.push([r.tickP50, r.tickP95, r.tickMax]);
  return m;
};
const before = await serverMetrics();
if (METRICS && !before) console.error("--metrics: /api/metrics refused (is LOADTEST_SECRET the server's, and 43+ characters?)");

// Count received bytes per bot by wrapping the global WebSocket before the SDK loads.
let rxBytes = 0;
let rxMsgs = 0;
const Base = globalThis.WebSocket;
class CountingWS extends Base {
  constructor(url: string | URL, protocols?: string | string[]) {
    super(url, protocols);
    this.addEventListener("message", (e: MessageEvent) => {
      const d = e.data as ArrayBuffer | Blob | string;
      rxMsgs++;
      rxBytes += typeof d === "string" ? d.length : d instanceof ArrayBuffer ? d.byteLength : (d as Blob).size;
    });
  }
}
(globalThis as { WebSocket: typeof WebSocket }).WebSocket = CountingWS as typeof WebSocket;
const { Client } = await import("@colyseus/sdk");

const body = BODIES[BODY];
const terrain = createTerrain(body);
const R = body.radius;
const pad = padDirs(body)[0]!;

/** fetch, waiting and retrying while the server says 429 (bots have their own budgets, D-security-1). */
async function fetchPaced(url: string, init: RequestInit): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url, init);
    if (r.status !== 429 || attempt >= 20) return r;
    await new Promise((ok) => setTimeout(ok, 500 + attempt * 250));
  }
}

async function token(i: number): Promise<string> {
  if (DEV) return `dev:bot${i}:Bot${i}:loadtest`;
  const r = await fetchPaced(`${URL_}/api/test/bot-token`, { method: "POST", headers: { "x-loadtest-secret": SECRET, "Content-Type": "application/json" }, body: JSON.stringify({ name: `Bot${i}` }) });
  if (!r.ok) throw new Error(`bot-token ${r.status}`);
  return ((await r.json()) as { token: string }).token;
}

function tangentBasis(up: number[]) {
  const ref = Math.abs(up[2]!) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const d = ref[0]! * up[0]! + ref[1]! * up[1]! + ref[2]! * up[2]!;
  const t = [ref[0]! - d * up[0]!, ref[1]! - d * up[1]!, ref[2]! - d * up[2]!];
  const tl = Math.hypot(t[0]!, t[1]!, t[2]!);
  const a = t.map((v) => v / tl);
  const b = [up[1]! * a[2]! - up[2]! * a[1]!, up[2]! * a[0]! - up[0]! * a[2]!, up[0]! * a[1]! - up[1]! * a[0]!];
  return { a, b };
}

interface Bot {
  i: number;
  room: any;
  pos: number[];
  heading: number;
  seq: number;
}

const bots: Bot[] = [];
const t0 = Date.now();
let joinFailures = 0;
/** Each bot's join: /api/play to its player replicated in the room state (ms). */
const joinMs: number[] = [];

async function spawnBot(i: number) {
  try {
    const tj = Date.now();
    const tok = await token(i);
    const r = await fetchPaced(`${URL_}/api/play`, { method: "POST", headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" }, body: JSON.stringify({ body: BODY, loadtest: true, v: PROTOCOL_VERSION }) });
    const res = (await r.json()) as { ok: boolean; reservation?: unknown };
    if (!res.ok) throw new Error(JSON.stringify(res));
    const client = new Client(URL_);
    const room = await client.consumeSeatReservation(res.reservation as never);
    for (const t of ["you", "hit", "shot", "projectile", "explode", "death", "toast", "swing", "phrase", "correct", "denied", "pong", "reborn", "announce", "boss", "broke", "rebuilt", "loggedOut", "updating"]) room.onMessage(t, () => {});
    const bot: Bot = { i, room, pos: [], heading: Math.random() * Math.PI * 2, seq: 0 };
    await new Promise<void>((ok) => {
      const check = () => {
        const me = (room.state as any).players?.get(room.sessionId);
        if (me) {
          bot.pos = [me.x, me.y, me.z];
          ok();
        } else setTimeout(check, 50);
      };
      check();
    });
    room.onMessage("correct", (m: { x: number; y: number; z: number }) => (bot.pos = [m.x, m.y, m.z]));
    joinMs.push(Date.now() - tj);
    bots.push(bot);
  } catch (e) {
    joinFailures++;
    console.error(`bot ${i} failed to join:`, (e as Error).message);
  }
}

for (let i = 0; i < BOTS; i++) {
  await spawnBot(i);
  await new Promise((r) => setTimeout(r, 40));
}
console.log(`${bots.length}/${BOTS} bots joined ${BODY} in ${((Date.now() - t0) / 1000).toFixed(1)} s (${joinFailures} failures)`);

const SPEED = 6;
const DT = 0.05;
let ticks = 0;
const startRx = rxBytes;
const startMsgs = rxMsgs;
const tStart = Date.now();
const iv = setInterval(() => {
  ticks++;
  for (const b of bots) {
    const up = b.pos.map((v) => v / Math.hypot(...(b.pos as [number, number, number])));
    // Wander, but steer back towards a 70 m ring around the main pad.
    const toPad = [pad[0] - up[0]!, pad[1] - up[1]!, pad[2] - up[2]!];
    const distPad = Math.hypot(toPad[0]!, toPad[1]!, toPad[2]!) * R;
    b.heading += (Math.random() - 0.5) * 0.3;
    const { a, b: bb } = tangentBasis(up);
    let dir = [a[0]! * Math.cos(b.heading) + bb[0]! * Math.sin(b.heading), a[1]! * Math.cos(b.heading) + bb[1]! * Math.sin(b.heading), a[2]! * Math.cos(b.heading) + bb[2]! * Math.sin(b.heading)];
    if (distPad > 70) {
      const k = toPad[0]! * up[0]! + toPad[1]! * up[1]! + toPad[2]! * up[2]!;
      const tp = [toPad[0]! - k * up[0]!, toPad[1]! - k * up[1]!, toPad[2]! - k * up[2]!];
      const l = Math.hypot(tp[0]!, tp[1]!, tp[2]!) || 1;
      dir = tp.map((v) => v / l);
    }
    const np = [b.pos[0]! + dir[0]! * SPEED * DT, b.pos[1]! + dir[1]! * SPEED * DT, b.pos[2]! + dir[2]! * SPEED * DT];
    const nl = Math.hypot(np[0]!, np[1]!, np[2]!);
    const nd = np.map((v) => v / nl);
    const g = terrain.groundHeight(nd[0]!, nd[1]!, nd[2]!);
    const r = R + Math.max(g, body.waterLevel - 1.05);
    b.pos = nd.map((v) => v * r);
    b.room.send("input", { seq: ++b.seq, x: b.pos[0], y: b.pos[1], z: b.pos[2], fx: dir[0], fy: dir[1], fz: dir[2], anim: 2, t: Date.now() });
    if (FIRE && ticks % 20 === b.i % 20) {
      const o = b.pos.map((v, k) => v + up[k]! * 1.6);
      b.room.send("fire", { slot: 0, ox: o[0], oy: o[1], oz: o[2], dx: dir[0], dy: dir[1], dz: dir[2], t: Date.now() });
    }
  }
}, DT * 1000);

const sampler = setInterval(() => void sampleTicks(), 20_000);
const report = setInterval(() => {
  const secs = (Date.now() - tStart) / 1000;
  const perBot = (rxBytes - startRx) / Math.max(1, bots.length) / secs;
  console.log(`t=${secs.toFixed(0)}s bots=${bots.filter((b) => b.room.connection?.isOpen !== false).length} rx/bot=${(perBot / 1024).toFixed(1)} KB/s total rx=${((rxBytes - startRx) / 1048576).toFixed(1)} MB`);
}, 10_000);

setTimeout(async () => {
  clearInterval(iv);
  clearInterval(report);
  clearInterval(sampler);
  const end = await sampleTicks();
  const secs = (Date.now() - tStart) / 1000;
  const perBot = (rxBytes - startRx) / Math.max(1, bots.length) / secs;
  const msgs = rxMsgs - startMsgs;
  const js = [...joinMs].sort((x, y) => x - y);
  const q = (p: number) => (js.length ? js[Math.min(js.length - 1, Math.floor(js.length * p))]! : 0);
  const result = {
    bots: bots.length, failures: joinFailures, seconds: Math.round(secs), rxPerBotKBs: +(perBot / 1024).toFixed(2), gbPerPlayerHour: +((perBot * 3600) / 1e9).toFixed(3),
    // messages (state patches and events) per bot per second, and their mean size
    msgsPerBotS: +(msgs / Math.max(1, bots.length) / secs).toFixed(2), bytesPerMsg: msgs ? Math.round((rxBytes - startRx) / msgs) : 0,
    joinMs: { p50: q(0.5), p95: q(0.95), max: q(1) },
  };
  for (const b of bots) await b.room.leave().catch(() => {});
  if (METRICS) {
    await new Promise((ok) => setTimeout(ok, 10_000));
    const after = await serverMetrics();
    const med = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]! : 0);
    Object.assign(result, {
      server: {
        windows: tickWindows.length,
        tickP50: med(tickWindows.map((w) => w[0])),
        tickP95: Math.max(0, ...tickWindows.map((w) => w[1])),
        tickP95Median: med(tickWindows.map((w) => w[1])),
        tickMax: Math.max(0, ...tickWindows.map((w) => w[2])),
        rssMB: { before: before?.rssMB ?? null, end: end?.rssMB ?? null, afterLeave: after?.rssMB ?? null },
        heapMB: { before: before?.heapMB ?? null, end: end?.heapMB ?? null, afterLeave: after?.heapMB ?? null },
      },
    });
  }
  console.log("RESULT", JSON.stringify(result));
  process.exit(0);
}, SECONDS * 1000);
