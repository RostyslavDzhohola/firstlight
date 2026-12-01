// The duel ring in Portus on screen (lane worlds, 2026-11-23; content/duels.ts, server duels.ts): the
// ring on the ground (pale when free, gold with an offer, red in a fight), the strip that offers you
// the duel (] accepts, [ declines: keys.ts HOTKEYS, apart from the invites' Y / N) and then shows the countdown, the fight and the
// result to everyone near, the board of wins beside the ring, and a map star.

import "../ui/trial.css";
import "../ui/race.css";
import * as THREE from "three/webgpu";
import { DUEL_RING } from "@firstlight/shared/content/duels";
import type { DuelMsg } from "@firstlight/shared/net/protocol";
import { townDir } from "@firstlight/shared/planet/townFrame";
import { el } from "../ui/dom.ts";
import { HOTKEYS, hits } from "./keys.ts";
import { mapGuides, type MapGuide } from "../ui/mapMarkers.ts";
import { trialMarkerKit } from "../world/TrialMarkers.ts";
import type { Game } from "./Game.ts";
import type { ClientSystem } from "./systems.ts";

const IDLE = new THREE.Color(0.45, 0.6, 0.9);
const OFFER = new THREE.Color(2.6, 1.9, 0.6);
const FIGHT = new THREE.Color(2.6, 0.5, 0.35);
/** Strip and board within this many metres of the ring. */
const NEAR = 30;

/** The strip's words for `me` (pure; exported for the test). */
export function duelLine(m: DuelMsg, me: string, serverNow: number): { title: string; text: string } | null {
  const a = m.a?.name ?? "?", b = m.b?.name ?? "?";
  const mine = m.a?.id === me || m.b?.id === me;
  const other = m.a?.id === me ? b : a;
  switch (m.state) {
    case "offer":
      if (!mine) return { title: "Duel ring", text: `${a} and ${b} are deciding` };
      return (m.accepted ?? []).includes(me)
        ? { title: "Duel", text: `Waiting for ${other} to accept` }
        : { title: "Duel?", text: `${other} is in the ring with you · ${HOTKEYS.duelAccept.caps.join("+")} accept · ${HOTKEYS.duelDecline.caps.join("+")} decline` };
    case "countdown":
      return { title: "Duel", text: `${a} vs ${b} · fight in ${Math.max(1, Math.ceil(((m.at ?? 0) - serverNow) / 1000))}` };
    case "fight":
      return { title: "Duel", text: `${a} vs ${b}${mine ? " · nobody drops anything; stay in the ring" : ""}` };
    case "over":
      if (m.reason === "declined") return { title: "Duel ring", text: "No duel this time" };
      return { title: "Duel over", text: m.winner ? `${m.winner === m.a?.id ? a : b} won${m.reason === "ko" ? " by knock-out" : m.reason === "left" ? ": the other left the ring" : ""}` : "A draw" };
    default:
      return null;
  }
}

/** The duel answer a key press makes, or null (pure; exported for the test). */
export function duelKey(code: string, shift: boolean): "accept" | "decline" | null {
  return hits(HOTKEYS.duelAccept, code, shift) ? "accept" : hits(HOTKEYS.duelDecline, code, shift) ? "decline" : null;
}

class DuelClient implements ClientSystem {
  private readonly game: Game;
  private readonly centre: THREE.Vector3;
  private readonly ring: THREE.InstancedMesh;
  private readonly strip: HTMLElement;
  private readonly title: HTMLElement;
  private readonly text: HTMLElement;
  private readonly board: HTMLElement;
  private readonly rows: HTMLElement;
  private duel: DuelMsg = { state: "idle" };
  private duelAt = 0;
  private key = "";
  private readonly offs: (() => void)[] = [];
  private readonly onKey = (e: KeyboardEvent) => this.keyDown(e);
  private readonly map = (): MapGuide[] => {
    const d = this.centre.clone().normalize();
    return [{ id: "duel-ring", dir: [d.x, d.y, d.z], label: "⚔ Duel ring", colour: "#ff8a6b" }];
  };

  constructor(game: Game) {
    this.game = game;
    const t = game.planet.terrain;
    const R = t.body.radius;
    const d = townDir(DUEL_RING.east, DUEL_RING.north, R);
    const r = R + t.groundHeight(d[0], d[1], d[2]);
    this.centre = new THREE.Vector3(d[0] * r, d[1] * r, d[2] * r);
    const kit = trialMarkerKit();
    this.ring = new THREE.InstancedMesh(kit.geos.flat, kit.solid, 2);
    this.ring.name = "duelRing";
    this.ring.frustumCulled = false;
    const up = this.centre.clone().normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
    const m = new THREE.Matrix4();
    // Two lines: the ring's edge, and an inner one 0.6 m in, so it reads as a ring on the paving.
    m.compose(this.centre.clone().addScaledVector(up, 0.12), q, new THREE.Vector3(DUEL_RING.radius, DUEL_RING.radius, 30));
    this.ring.setMatrixAt(0, m);
    m.compose(this.centre.clone().addScaledVector(up, 0.12), q, new THREE.Vector3(DUEL_RING.radius - 0.6, DUEL_RING.radius - 0.6, 30));
    this.ring.setMatrixAt(1, m);
    for (let i = 0; i < 2; i++) this.ring.setColorAt(i, IDLE);
    game.ctx.scene.add(this.ring);
    const top = game.hud.root.querySelector<HTMLElement>(".fl-hud__top") ?? game.hud.root;
    this.strip = el("section", "fl-trial fl-holo fl-corners fl-duel", top);
    this.strip.dataset.e2e = "duel-hud";
    this.strip.hidden = true;
    const tx = el("div", "fl-trial__text", this.strip);
    this.title = el("span", "fl-trial__title", tx);
    this.text = el("span", "fl-trial__progress", tx);
    this.board = el("aside", "fl-raceboard fl-holo fl-corners", game.hud.root);
    this.board.dataset.e2e = "duel-board";
    this.board.hidden = true;
    el("div", "fl-raceboard__title", this.board, "Duel ring");
    el("div", "fl-raceboard__sub", this.board, "Two step in, both accept · wins today");
    this.rows = el("ol", "fl-raceboard__rows", this.board);
    this.setRows([]);
    mapGuides.add(this.map);
    window.addEventListener("keydown", this.onKey);
    const room = game.net.room;
    if (room) {
      const on = (type: string, cb: (m: never) => void) => {
        const off = room.onMessage(type, cb as (m: unknown) => void) as unknown;
        if (typeof off === "function") this.offs.push(off as () => void);
      };
      on("duel", (msg: DuelMsg) => {
        const prev = this.duel.state;
        this.duel = msg;
        this.duelAt = performance.now();
        if (msg.state === "fight" && prev !== "fight") game.audio.play("portal", null, 0.6, 0.8);
        if (msg.state === "over" && msg.reason !== "declined") game.audio.play("levelUp", null, 0.7, 1.1);
        window.dispatchEvent(new CustomEvent("fl:duel", { detail: msg }));
      });
      on("duelBoard", (b: { rows: { name: string; wins: number }[] }) => this.setRows(b.rows));
      // The join's state and board went out before these handlers existed: ask for them now.
      room.send("duelSync", {});
    }
  }

  private setRows(rows: { name: string; wins: number }[]) {
    const lines = rows.length ? rows.map((r, i) => `${i + 1}. ${r.name} · ${r.wins} win${r.wins === 1 ? "" : "s"}`) : ["No duels yet today"];
    this.rows.replaceChildren(...lines.map((l) => el("li", "", undefined, l)));
  }

  private keyDown(e: KeyboardEvent) {
    const action = duelKey(e.code, e.shiftKey);
    if (!action || e.repeat || this.game.input.suspended) return;
    const me = this.game.net.room?.sessionId;
    const d = this.duel;
    if (!me || d.offer === undefined || d.state !== "offer" || (d.a?.id !== me && d.b?.id !== me) || (d.accepted ?? []).includes(me)) return;
    if ((e.target as HTMLElement | null)?.closest?.("input, textarea")) return;
    this.game.net.room!.send("duel", { action, offer: d.offer });
  }

  update(_dt: number, now: number) {
    const g = this.game;
    const me = g.net.room?.sessionId ?? "";
    if (this.duel.state === "over" && now - this.duelAt > 5000) this.duel = { state: "idle" };
    const c = this.duel.state === "fight" || this.duel.state === "countdown" ? FIGHT : this.duel.state === "offer" ? OFFER : IDLE;
    const ck = this.duel.state;
    const near = g.player.pos.distanceTo(this.centre) < NEAR;
    const line = near || this.duel.a?.id === me || this.duel.b?.id === me ? duelLine(this.duel, me, Date.now() + g.net.serverOffset) : null;
    const key = `${ck}|${line?.title}|${line?.text}|${near}`;
    if (key === this.key) return;
    this.key = key;
    for (let i = 0; i < 2; i++) this.ring.setColorAt(i, c);
    if (this.ring.instanceColor) this.ring.instanceColor.needsUpdate = true;
    this.board.hidden = !near || this.duel.state === "fight";
    this.strip.hidden = !line;
    if (!line) return;
    this.title.textContent = line.title;
    this.text.textContent = line.text;
  }

  dispose() {
    for (const off of this.offs) off();
    window.removeEventListener("keydown", this.onKey);
    mapGuides.delete(this.map);
    this.ring.removeFromParent();
    this.ring.dispose();
    this.strip.remove();
    this.board.remove();
  }
}

/** CLIENT_SYSTEMS entry: Portus, online. */
export function createDuelClient(game: Game): ClientSystem | null {
  return game.bodyId === "portus" && game.net.room ? new DuelClient(game) : null;
}
