// J9 (lane planet, D-planet-1): Scoria, the forge-world. From Portus a player walks through the ember
// portal, lands in Anvil Rest (safe, inside its walls), walks out of its gate onto the basalt and takes
// a hit from a Kilnborn: the server's damage reaches the client and the HP bar drops.

import { NPC_DEFS } from "@firstlight/shared/content/npcs";
import { expect, test } from "./fixtures.ts";

const KILNBORN = new Set(NPC_DEFS.filter((d) => d.family === "kilnborn").map((d) => d.id));

test.describe("J9 Scoria", () => {
  test("J9.1 · through Portus' ember portal to Anvil Rest, out of the gate, hit by a Kilnborn", { tag: ["@J9", "@J9.1"] }, async ({ player }) => {
    test.setTimeout(240_000);
    await player.joinAsDevAdmin({ starter: "Hexwick", body: "portus" });
    await player.waitInWorld(90_000, "portus");
    const s0 = await player.walkThroughPortal("scoria", 90_000);
    expect(s0.body).toBe("scoria");
    // Anvil Rest: inside the walls is safe, and the Kilnborn are about.
    const arrived = await player.until((s) => s.zone?.server === "safe" && (s.npcs?.length ?? 0) > 0, "safe in Anvil Rest, creatures streamed", 30_000);
    await player.shot("anvil-rest");
    expect(arrived.npcs!.some((n) => KILNBORN.has(n.kind))).toBe(true);
    // Out through the gate toward the nearest Kilnborn: walk until one has hurt us.
    await player.admin("unprotect");
    const hp0 = (await player.snap()).player!.hp!;
    const hurt = await player.walkTo(
      (s) => s.npcs?.filter((n) => KILNBORN.has(n.kind) && !n.dead).sort((a, b) => a.dist - b.dist)[0] ?? null,
      (s) => (s.player?.hp ?? hp0) < hp0,
      { timeoutMs: 120_000, sprint: true },
    );
    const s1 = await player.snap();
    await player.note("hit", { hp0, hp: s1.player?.hp, zone: s1.zone?.server, near: s1.npcs?.slice(0, 3).map((n) => `${n.kind} ${n.dist.toFixed(0)} m`) });
    await player.shot("kilnborn-hit");
    expect(hurt, "walked out of Anvil Rest and took a hit from a Kilnborn").toBe(true);
    expect(s1.player!.hp!).toBeLessThan(hp0);
  });
});
