// World events on the client (pure; lane worlds, 2026-11-23): the book of events the server told us
// about (`worldEvent` messages, protocol.ts WorldEventMsg), and the words and markers they become:
// the banner when one starts or pays you, the feed line, the compass marker and the map star, the
// status line under the compass. game/WorldEventClient.ts draws them; content/worldEvents.ts and
// the server's worldEvents.ts decide everything.

import type { WorldEventMsg } from "@firstlight/shared/net/protocol";
import type { Moment } from "../ui/moments.ts";
import { rewardLine } from "../ui/moments.ts";

/** Orange, on the compass, the map and the ring in the world. */
export const EVENT_COLOUR = "#ff9a5c";

export const isOver = (m: Pick<WorldEventMsg, "state">) => m.state === "done" || m.state === "failed" || m.state === "gone";

export interface BookChange {
  /** First time we hear of this event (and it isn't over). */
  started: boolean;
  /** It ended with this message. */
  ended: boolean;
  /** It paid us (a `done` with our share). */
  paid: boolean;
}

/** The events on this body by id, as last told. Ended ones stay a few seconds, then go (prune). */
export class WorldEventBook {
  readonly events = new Map<string, { msg: WorldEventMsg; at: number }>();

  apply(msg: WorldEventMsg, now: number): BookChange {
    const prev = this.events.get(msg.id);
    // A paid `done` reaches us alone, then the room-wide `done` without our share: keep the share.
    const keep = prev && prev.msg.state === "done" && prev.msg.xp !== undefined && msg.state === "done" && msg.xp === undefined;
    if (!keep) this.events.set(msg.id, { msg, at: now });
    const was = prev ? isOver(prev.msg) : false;
    return { started: !prev && !isOver(msg), ended: isOver(msg) && !was, paid: msg.state === "done" && msg.xp !== undefined && prev?.msg.xp === undefined };
  }

  /**
   * The server's whole set (`worldEvents`: join, reconnect, sync): events it no longer has go, the
   * rest are applied as single messages (a share we were paid is kept).
   */
  replace(list: readonly WorldEventMsg[], now: number): { msg: WorldEventMsg; change: BookChange }[] {
    const ids = new Set(list.map((m) => m.id));
    for (const id of [...this.events.keys()]) if (!ids.has(id)) this.events.delete(id);
    return list.map((msg) => ({ msg, change: this.apply(msg, now) }));
  }

  /** Drop events that ended more than `ms` ago. */
  prune(now: number, ms = 15_000) {
    for (const [id, e] of this.events) if (isOver(e.msg) && now - e.at > ms) this.events.delete(id);
  }

  active(): WorldEventMsg[] {
    return [...this.events.values()].map((e) => e.msg).filter((m) => !isOver(m));
  }

  clear() {
    this.events.clear();
  }
}

const KIND_WORD: Record<WorldEventMsg["kind"], string> = { skyfall: "Skyfall", surge: "Surge", herd: "Migration" };

/** The banner when an event starts. */
export function startMoment(m: WorldEventMsg): Moment {
  return {
    kind: "event", kicker: `World event · ${KIND_WORD[m.kind]}`, title: m.name,
    reward: `${m.near ? `Near ${m.near} · ` : ""}level ${m.level} · ${m.blurb}`, sprite: "flag", ms: 4200, merge: `event:${m.id}`,
  };
}

/** The banner when an event pays you your share. */
export function paidMoment(m: WorldEventMsg): Moment {
  return { kind: "event", kicker: "World event won", title: m.name, reward: rewardLine(m.xp ?? 0, m.coins ?? 0, "your share"), sprite: "trophy", ms: 3600 };
}

/** The feed line for a start or an end. */
export function feedLine(m: WorldEventMsg): string {
  if (m.state === "done") return `${m.name} is over: won together`;
  if (m.state === "failed") return `${m.name} failed`;
  if (m.state === "gone") return `${m.name} passed with nobody there`;
  return `World event: ${m.name}${m.near ? ` near ${m.near}` : ""} (level ${m.level})`;
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** The status line for the strip under the compass: what to do and how it is going. */
export function statusLine(m: WorldEventMsg, serverNow: number, dist: number): string {
  const far = `${Math.round(dist)} m`;
  const left = m.endsAt ? clock(m.endsAt - serverNow) : "";
  switch (m.kind) {
    case "skyfall":
      return m.state === "falling" ? `${m.name}: landing in ${left} · ${far}` : `${m.name}: guards ${m.progress}/${m.goal} down · ${far}`;
    case "surge":
      return m.state === "waiting"
        ? `${m.name}: step into the ring to start it · ${far} · ${left}`
        : `${m.name}: wave ${Math.min(m.goal, m.progress + 1)}/${m.goal} · ${m.inside ?? 0} in the ring · ${far}`;
    case "herd":
      return `${m.name}: ${m.progress} of ${m.goal} woolbacks left · keep the wolves off · ${far}`;
  }
}
