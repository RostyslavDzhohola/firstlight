import { describe, expect, it } from "vitest";
import { duelKey, duelLine } from "./DuelClient.ts";
import { BINDINGS } from "./keys.ts";

const a = { id: "s1", name: "Ada" }, b = { id: "s2", name: "Bo" };

describe("the duel ring's strip", () => {
  it("offers the duel to the two in the ring, tells spectators, counts down, names the winner", () => {
    expect(duelLine({ state: "offer", a, b, accepted: [] }, "s1", 0)).toEqual({ title: "Duel?", text: "Bo is in the ring with you · ] accept · [ decline" });
    expect(duelLine({ state: "offer", a, b, accepted: ["s1"] }, "s1", 0)!.text).toBe("Waiting for Bo to accept");
    expect(duelLine({ state: "offer", a, b, accepted: [] }, "s9", 0)!.text).toBe("Ada and Bo are deciding");
    expect(duelLine({ state: "countdown", a, b, at: 2500 }, "s9", 0)!.text).toBe("Ada vs Bo · fight in 3");
    expect(duelLine({ state: "over", a, b, winner: "s2", reason: "ko" }, "s9", 0)!.text).toBe("Bo won by knock-out");
    expect(duelLine({ state: "over", a, b, winner: null, reason: "time" }, "s1", 0)!.text).toBe("A draw");
    expect(duelLine({ state: "idle" }, "s1", 0)).toBeNull();
  });

  it("answers on its own keys, never the invites' Y / N (a party invite and a duel offer can stand at once)", () => {
    expect(duelKey("BracketRight", false)).toBe("accept");
    expect(duelKey("BracketLeft", false)).toBe("decline");
    expect(duelKey("KeyY", false)).toBeNull();
    expect(duelKey("KeyN", false)).toBeNull();
    expect(duelKey("BracketRight", true)).toBeNull();
    const codes = (what: string) => BINDINGS.filter((x) => x.what === what).map((x) => x.code);
    for (const k of codes("accept a duel").concat(codes("decline a duel"))) expect(codes("accept an invite").concat(codes("decline an invite"))).not.toContain(k);
  });
});
