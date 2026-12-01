// Open races on screen (lane worlds, 2026-11-23; content/races.ts, server races.ts): the course's
// rings in the world (the start and the ring to pass next in gold, the finish in green), a beam over
// the start line as its post, the board panel beside you while you stand at the start, the strip
// with the clock while you run, and a map star. Drawn with the trial markers' materials
// (world/TrialMarkers.ts trialMarkerKit): nothing new to compile.

import "../ui/trial.css";
import "../ui/race.css";
import * as THREE from "three/webgpu";
import { raceCourseOn, raceRingPositions, type RaceCourse } from "@firstlight/shared/content/races";
import type { RaceBoardMsg, RaceMsg } from "@firstlight/shared/net/protocol";
import { el } from "../ui/dom.ts";
import { mapGuides, type MapGuide } from "../ui/mapMarkers.ts";
import { trialMarkerKit } from "../world/TrialMarkers.ts";
import type { Game } from "./Game.ts";
import { boardLines, raceStrip } from "./raceView.ts";
import type { ClientSystem } from "./systems.ts";

const GOLD = new THREE.Color(2.6, 1.9, 0.6);
const PALE = new THREE.Color(0.45, 0.65, 1.0);
const DIM = new THREE.Color(0.2, 0.22, 0.3);
const FINISH = new THREE.Color(0.6, 2.2, 1.0);
const POST = new THREE.Color(1.2, 0.9, 0.3);
/** The board shows within this many metres of the start ring. */
const BOARD_NEAR = 30;
const RING_SCALE_BASE = 2.6; // the kit's ring torus radius
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _up = new THREE.Vector3();
const _f = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();

class RaceClient implements ClientSystem {
  private readonly game: Game;
  private readonly course: RaceCourse;
  private readonly spots: THREE.Vector3[];
  private readonly rings: THREE.InstancedMesh;
  private readonly post: THREE.InstancedMesh;
  private readonly strip: HTMLElement;
  private readonly title: HTMLElement;
  private readonly progress: HTMLElement;
  private readonly clock: HTMLElement;
  private readonly board: HTMLElement;
  private readonly boardRows: HTMLElement;
  private readonly boardSession: HTMLElement;
  private run: RaceMsg | null = null;
  private runAt = 0;
  private boardMsg: RaceBoardMsg | null = null;
  private readonly offs: (() => void)[] = [];
  private stripKey = "";
  private colourKey = "";
  private readonly map = (): MapGuide[] => {
    const d = this.spots[0]!.clone().normalize();
    return [{ id: `race:${this.course.id}`, dir: [d.x, d.y, d.z], label: `🏁 ${this.course.name}`, colour: "#ffd166" }];
  };

  constructor(game: Game, course: RaceCourse) {
    this.game = game;
    this.course = course;
    const t = game.planet.terrain;
    this.spots = raceRingPositions(course, (x, y, z) => t.groundHeight(x, y, z)).map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const kit = trialMarkerKit();
    this.rings = new THREE.InstancedMesh(kit.geos.ring, kit.solid, this.spots.length);
    this.rings.name = "raceRings";
    this.rings.frustumCulled = false;
    this.spots.forEach((p, i) => {
      // Each ring stands upright, facing the next (the finish faces back to the one before it).
      const to = this.spots[i + 1] ?? this.spots[i - 1]!;
      _up.copy(p).normalize();
      _f.copy(to).sub(p);
      _f.addScaledVector(_up, -_f.dot(_up)).normalize();
      if (i === this.spots.length - 1) _f.negate();
      _x.crossVectors(_up, _f).normalize();
      _y.copy(_up);
      _m.makeBasis(_x, _y, _f);
      _q.setFromRotationMatrix(_m);
      const k = course.radius / RING_SCALE_BASE;
      _m.compose(p, _q, _s.set(k, k, k));
      this.rings.setMatrixAt(i, _m);
      this.rings.setColorAt(i, PALE);
    });
    game.ctx.scene.add(this.rings);
    // The start line's post: a gold beam over the start ring.
    this.post = new THREE.InstancedMesh(kit.geos.column, kit.soft, 1);
    this.post.name = "racePost";
    this.post.frustumCulled = false;
    _up.copy(this.spots[0]!).normalize();
    _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _up);
    _p.copy(this.spots[0]!).addScaledVector(_up, 14);
    _m.compose(_p, _q, _s.set(1.6, 30 / 7, 1.6));
    this.post.setMatrixAt(0, _m);
    this.post.setColorAt(0, POST);
    game.ctx.scene.add(this.post);
    const top = game.hud.root.querySelector<HTMLElement>(".fl-hud__top") ?? game.hud.root;
    this.strip = el("section", "fl-trial fl-holo fl-corners fl-race", top);
    this.strip.dataset.e2e = "race-hud";
    this.strip.hidden = true;
    const text = el("div", "fl-trial__text", this.strip);
    this.title = el("span", "fl-trial__title", text);
    this.progress = el("span", "fl-trial__progress", text);
    this.clock = el("span", "fl-trial__clock", this.strip);
    this.board = el("aside", "fl-raceboard fl-holo fl-corners", game.hud.root);
    this.board.dataset.e2e = "race-board";
    this.board.hidden = true;
    el("div", "fl-raceboard__title", this.board, course.name);
    el("div", "fl-raceboard__sub", this.board, "Best times · pass the gold ring to start");
    this.boardRows = el("ol", "fl-raceboard__rows", this.board);
    el("div", "fl-raceboard__sub", this.board, "Today in this world");
    this.boardSession = el("ul", "fl-raceboard__rows is-session", this.board);
    mapGuides.add(this.map);
    const room = game.net.room;
    if (room) {
      const on = (type: string, cb: (m: never) => void) => {
        const off = room.onMessage(type, cb as (m: unknown) => void) as unknown;
        if (typeof off === "function") this.offs.push(off as () => void);
      };
      on("race", (m: RaceMsg) => this.onRace(m));
      on("raceBoard", (m: RaceBoardMsg) => this.onBoard(m));
      // The join's board went out before these handlers existed: ask for it (and our run) now.
      room.send("raceSync", {});
    }
  }

  private onRace(m: RaceMsg) {
    if (m.course !== this.course.id) return;
    if (m.state === "idle") {
      // No run of ours (a reconnect after the drop ended it, or a sync): the strip clears, quietly.
      this.run = null;
      window.dispatchEvent(new CustomEvent("fl:race", { detail: m }));
      return;
    }
    const a = this.game.audio;
    const prev = this.run;
    this.run = m;
    this.runAt = performance.now();
    if (m.state === "done") {
      a.play("levelUp");
      a.play("coins", null, 0.8, 1.25);
    } else if (m.state === "failed") a.play("denied");
    else if (!prev || prev.state !== "running") a.play("portal", null, 0.5, 1.4);
    else a.play("coins", null, 0.7, 1 + Math.min(0.6, (m.next / Math.max(1, m.of)) * 0.6));
    window.dispatchEvent(new CustomEvent("fl:race", { detail: m }));
  }

  private onBoard(b: RaceBoardMsg) {
    if (b.course !== this.course.id) return;
    this.boardMsg = b;
    const { rows, session } = boardLines(b);
    this.boardRows.replaceChildren(...rows.map((r) => el("li", "", undefined, r)));
    this.boardSession.replaceChildren(...(session.length ? session : ["No runs yet"]).map((r) => el("li", "", undefined, r)));
    window.dispatchEvent(new CustomEvent("fl:raceBoard", { detail: b }));
  }

  update(_dt: number, now: number) {
    const g = this.game;
    const serverNow = Date.now() + g.net.serverOffset;
    // A finished or failed run shows for 6 s, then the course goes back to idle.
    if (this.run && this.run.state !== "running" && now - this.runAt > 6000) this.run = null;
    const running = this.run?.state === "running" ? this.run : null;
    const key = running ? `r${running.next}` : "idle";
    if (key !== this.colourKey) {
      this.colourKey = key;
      const last = this.spots.length - 1;
      for (let i = 0; i <= last; i++) {
        const c = running ? (i < running.next ? DIM : i === running.next ? GOLD : i === last ? FINISH : PALE) : i === 0 ? GOLD : i === last ? FINISH : PALE;
        this.rings.setColorAt(i, c);
      }
      if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    }
    // The board beside you at the start line.
    const me = g.player.pos;
    const near = me.distanceTo(this.spots[0]!) < BOARD_NEAR && !running;
    if (this.board.hidden === near) this.board.hidden = !near;
    // The strip.
    const s = this.run ? raceStrip(this.run, serverNow) : null;
    const sk = s ? `${s.title}|${s.progress}|${s.clock}|${s.tone}` : "";
    if (sk === this.stripKey) return;
    this.stripKey = sk;
    this.strip.hidden = !s;
    if (!s) return;
    this.title.textContent = s.title;
    this.progress.textContent = s.progress;
    this.clock.textContent = s.clock;
    this.strip.className = `fl-trial fl-holo fl-corners fl-race is-${s.tone}`;
  }

  /** The e2e hook: where the rings are (ground + lift) and the board as last told. */
  snapshot() {
    return { course: this.course.id, rings: this.spots.map((p) => [p.x, p.y, p.z]), board: this.boardMsg };
  }

  dispose() {
    for (const off of this.offs) off();
    mapGuides.delete(this.map);
    for (const m of [this.rings, this.post]) {
      m.removeFromParent();
      m.dispose();
    }
    this.strip.remove();
    this.board.remove();
  }
}

/** CLIENT_SYSTEMS entry: online, on a body with a course. */
export function createRaceClient(game: Game): ClientSystem | null {
  const course = raceCourseOn(game.bodyId);
  return course && game.net.room ? new RaceClient(game, course) : null;
}
