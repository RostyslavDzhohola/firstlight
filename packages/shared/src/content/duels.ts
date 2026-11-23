// The duel ring in Portus (lane worlds, 2026-11-23): an opt-in ring inside the safe town where two
// players who both stand in it and both accept fight each other with their own gear. Nobody drops
// anything and nobody dies: a blow that would kill knocks out instead, and both are healed after.
// Wins are counted for the session on the board beside the ring. The server decides everything
// (apps/server/src/world/duels.ts); the client draws the ring and the board (game/DuelClient.ts).

/** Where the ring is, in Portus' town frame (east, north metres from the plaza centre), and its size. */
export const DUEL_RING = { east: -15, north: -23, radius: 7 } as const;

export const DUEL_RULES = {
  /** An offer stands this long for both to accept (s). */
  offerS: 20,
  /** From both accepting to the first blow (s). */
  countdownS: 3,
  /** A fight with no knock-out by then is a draw (s). */
  maxS: 90,
  /** A fighter more than this far outside the ring's edge forfeits (m). */
  leaveSlack: 1.5,
  /** The board shows this many names. */
  boardRows: 8,
};
