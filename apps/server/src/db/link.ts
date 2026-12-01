// Guest → saved account (SPEC §5.4.2). Better Auth gives the saved account a new user id, so every
// game.db row moves from the guest id to the new id in one idempotent transaction. If the target
// already has data (signing in on a second browser that was playing as a guest), the merge rule is:
// keep the higher-level live character (ties: more XP, then the account's), union medals, blocks,
// discovered pads and account stats (summed), race bests (the faster per course); Hall of Firsts entries, piles, reports, bans and session history follow the player.

import { getAccount } from "./accounts.ts";
import { loadCharacter } from "./characters.ts";
import { stmt, tx, type Db } from "./game-db.ts";
import { isTestAccount, markTestAccount } from "./testAccounts.ts";
import { isAgentAccount, markAgentAccount } from "./agentAccounts.ts";
import { ACCOUNT_STEPS, accountSubject, moveFunnel, recordStep } from "./funnel.ts";
import { raceBoardsChanged } from "./raceTimes.ts";

export interface LinkResult {
  /** Whose live character survived: the guest's, the account's, or none existed. */
  character: "guest" | "account" | "none";
  /** Display name the account ends up with (null if neither had picked one). */
  displayName: string | null;
  /** True if the target already had game data (a merge rather than a move). */
  merged: boolean;
}

/**
 * `targetIsNew`: the saved account was created by this very sign-in (auth/accounts.ts knows it). A test
 * guest that saves into a new account keeps the test flag; an existing account never takes it, and
 * then the test guest's analytics and Hall claims stay with the guest id (D-home-6).
 */
export function linkAccounts(db: Db, fromUserId: string, toUserId: string, now = Date.now(), opts: { targetIsNew?: boolean } = {}): LinkResult {
  if (fromUserId === toUserId) {
    const acc = getAccount(db, toUserId);
    return { character: loadCharacter(db, toUserId) ? "account" : "none", displayName: acc?.displayName ?? null, merged: false };
  }
  return tx(db, () => {
    const from = getAccount(db, fromUserId);
    const to = getAccount(db, toUserId);
    const fromChar = loadCharacter(db, fromUserId);
    const toChar = loadCharacter(db, toUserId);
    const merged = !!(to || toChar);
    const fromTest = isTestAccount(db, fromUserId);
    const fromAgent = isAgentAccount(db, fromUserId);
    const keepTest = fromTest && opts.targetIsNew === true;
    if (keepTest) markTestAccount(db, toUserId, "link", now);
    // An agent's guest saved to a new account stays an agent's (D-agents-1); merging into an older
    // account doesn't flag that account.
    const keepAgent = fromAgent && opts.targetIsNew === true;
    if (keepAgent) markAgentAccount(db, toUserId, "link", now);

    // account: delete the guest row first so its display name is free for the target.
    let displayName = to?.displayName ?? null;
    if (from) {
      stmt(db, "DELETE FROM account WHERE user_id = ?").run(fromUserId);
      if (!to) {
        stmt(
          db,
          `INSERT INTO account (user_id, display_name, is_admin, title_medal, created_at, last_seen_at, banned_until, last_ip_hash)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(toUserId, from.displayName, from.isAdmin ? 1 : 0, from.titleMedal, from.createdAt, Math.max(from.lastSeenAt, now), from.bannedUntil, from.lastIpHash);
        displayName = from.displayName;
      } else {
        displayName = to.displayName ?? from.displayName;
        const bannedUntil = to.bannedUntil === null ? from.bannedUntil : from.bannedUntil === null ? to.bannedUntil : Math.max(to.bannedUntil, from.bannedUntil);
        stmt(
          db,
          `UPDATE account SET display_name = ?, is_admin = ?, title_medal = COALESCE(title_medal, ?),
             created_at = MIN(created_at, ?), last_seen_at = MAX(last_seen_at, ?), banned_until = ?,
             last_ip_hash = COALESCE(?, last_ip_hash)
           WHERE user_id = ?`,
        ).run(displayName, to.isAdmin || from.isAdmin ? 1 : 0, from.titleMedal, from.createdAt, Math.max(from.lastSeenAt, now), bannedUntil, from.lastIpHash, toUserId);
      }
    }

    // character: one live character per account.
    let character: LinkResult["character"] = "none";
    if (fromChar && !toChar) {
      stmt(db, "UPDATE character SET user_id = ? WHERE user_id = ?").run(toUserId, fromUserId);
      character = "guest";
    } else if (fromChar && toChar) {
      const guestWins = fromChar.level > toChar.level || (fromChar.level === toChar.level && fromChar.xp > toChar.xp);
      if (guestWins) {
        stmt(db, "DELETE FROM character WHERE user_id = ?").run(toUserId);
        stmt(db, "UPDATE character SET user_id = ? WHERE user_id = ?").run(toUserId, fromUserId);
        character = "guest";
      } else {
        stmt(db, "DELETE FROM character WHERE user_id = ?").run(fromUserId);
        character = "account";
      }
    } else if (toChar) {
      character = "account";
    }

    // unions (keep the target's row on conflict, drop the guest's)
    stmt(db, "INSERT OR IGNORE INTO discovered_pad (user_id, body, pad_id, discovered_at) SELECT ?, body, pad_id, discovered_at FROM discovered_pad WHERE user_id = ?").run(toUserId, fromUserId);
    stmt(db, "DELETE FROM discovered_pad WHERE user_id = ?").run(fromUserId);
    stmt(db, "INSERT OR IGNORE INTO medal (user_id, medal_id, earned_at) SELECT ?, medal_id, earned_at FROM medal WHERE user_id = ?").run(toUserId, fromUserId);
    stmt(db, "DELETE FROM medal WHERE user_id = ?").run(fromUserId);
    stmt(
      db,
      `INSERT INTO account_stat (user_id, stat, value) SELECT ?, stat, value FROM account_stat WHERE user_id = ?
       ON CONFLICT(user_id, stat) DO UPDATE SET value = account_stat.value + excluded.value`,
    ).run(toUserId, fromUserId);
    stmt(db, "DELETE FROM account_stat WHERE user_id = ?").run(fromUserId);
    stmt(db, "INSERT OR IGNORE INTO block (user_id, blocked_user_id, created_at) SELECT ?, blocked_user_id, created_at FROM block WHERE user_id = ?").run(toUserId, fromUserId);
    stmt(db, "DELETE FROM block WHERE user_id = ?").run(fromUserId);
    stmt(db, "INSERT OR IGNORE INTO block (user_id, blocked_user_id, created_at) SELECT user_id, ?, created_at FROM block WHERE blocked_user_id = ?").run(toUserId, fromUserId);
    stmt(db, "DELETE FROM block WHERE blocked_user_id = ?").run(fromUserId);
    stmt(db, "DELETE FROM block WHERE user_id = blocked_user_id").run();

    // things that simply follow the player
    // A test guest's claims and play sessions don't become a real account's (D-home-6).
    if (!fromTest || keepTest) stmt(db, "UPDATE hall_of_firsts SET user_id = ? WHERE user_id = ?").run(toUserId, fromUserId);
    // The Gleamkeepers: one row per account, the earlier opening kept (a test guest's doesn't carry over).
    if (!fromTest || keepTest) {
      stmt(db, "INSERT OR IGNORE INTO gleam_vault (user_id, display_name, opened_at) SELECT ?, display_name, opened_at FROM gleam_vault WHERE user_id = ?").run(toUserId, fromUserId);
      stmt(db, "UPDATE gleam_vault SET opened_at = MIN(opened_at, COALESCE((SELECT opened_at FROM gleam_vault WHERE user_id = ?), opened_at)) WHERE user_id = ?").run(fromUserId, toUserId);
    }
    stmt(db, "DELETE FROM gleam_vault WHERE user_id = ?").run(fromUserId);
    stmt(db, "UPDATE pile SET owner_id = ? WHERE owner_id = ?").run(toUserId, fromUserId);
    stmt(db, "UPDATE report SET reporter = ? WHERE reporter = ?").run(toUserId, fromUserId);
    stmt(db, "UPDATE report SET target = ? WHERE target = ?").run(toUserId, fromUserId);
    stmt(db, "UPDATE ban SET user_id = ? WHERE user_id = ?").run(toUserId, fromUserId);
    if (!fromTest || keepTest) stmt(db, "UPDATE session_log SET user_id = ? WHERE user_id = ?").run(toUserId, fromUserId);
    // The first-session funnel (#85): the guest's steps follow, and the account records that it saved.
    if (!fromTest || keepTest) {
      moveFunnel(db, fromUserId, toUserId);
      recordStep(db, { subject: accountSubject(toUserId), step: ACCOUNT_STEPS.saved, at: now, kind: fromTest ? "test" : isAgentAccount(db, fromUserId) ? "agent" : "person" });
    }
    stmt(db, "UPDATE admin_claim SET user_id = ? WHERE user_id = ?").run(toUserId, fromUserId);
    stmt(db, "INSERT OR IGNORE INTO voice_mute (user_id, muted_at) SELECT ?, muted_at FROM voice_mute WHERE user_id = ?").run(toUserId, fromUserId);
    stmt(db, "DELETE FROM voice_mute WHERE user_id = ?").run(fromUserId);
    // Open-race bests (race_time): per course the faster time, the earlier on a tie. The guest's times
    // keep the ranking they had: a test or agent guest's (off the board) follow only when the account
    // takes that flag with them (a new account); merged into an older account they would start to rank, so they go.
    if ((!fromTest || keepTest) && (!fromAgent || keepAgent)) {
      stmt(
        db,
        `INSERT INTO race_time (course, user_id, name, ms, at) SELECT course, ?, name, ms, at FROM race_time WHERE user_id = ?
         ON CONFLICT (course, user_id) DO UPDATE SET name = excluded.name, ms = excluded.ms, at = excluded.at
         WHERE excluded.ms < race_time.ms OR (excluded.ms = race_time.ms AND excluded.at < race_time.at)`,
      ).run(toUserId, fromUserId);
    }
    stmt(db, "DELETE FROM race_time WHERE user_id = ?").run(fromUserId);
    raceBoardsChanged();

    return { character, displayName, merged };
  });
}
