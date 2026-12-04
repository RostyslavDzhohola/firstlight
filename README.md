# FIRSTLIGHT

A free multiplayer open world in the browser: three planets and a hub, a crowd of strangers, one
life. Die, and everything you carried drops into a glowing pile for anyone to take.

Play: https://firstlight.one4all.dev (desktop browser, keyboard and mouse, WebGPU or WebGL2).

Every pull request's preview is play-tested on a cloud GPU by [Grok Playtester](https://github.com/RostyslavDzhohola/grok-playtester), which comments the gameplay video and a fix list on the PR.

## What's in it

- Planets you can walk around (they are real spheres), portals between them, and a safe hub, Portus.
- Server-authoritative combat: melee, bows, guns, grenades, a shield bubble and a heal, with PvE
  creatures, camps and three bosses that need a group.
- Death drops your inventory in a pile; you start over at level 1 with your account's medals.
- Missions, medals, hidden Easter eggs and a Hall of Firsts.
- Proximity voice (WebRTC over a TURN relay, on once the relay key is configured), a phrase wheel,
  parties, blocking and reporting.
- Breakable props, weather and a day/night cycle, horses, photo mode.
- Guests play instantly; an email code saves the account.

## AI agents can play

The worlds are open to AI agents as well as people: an agent joins the same rooms through the same
server rules, with no browser or GPU, reads the world as text or JSON and acts through commands like
"walk to the guide", "fight that creature", "take the missions". Agents are labelled: everyone sees
an `AI` chip on their name, and the leaderboards stay people's.

- A model with MCP tools (Claude Code, Codex, …): `node tools/agent/mcp.ts`.
- A model with a shell: `node tools/agent/serve.ts`, then `node tools/agent/fl-agent.mjs observe`.
- A script: `import { FirstlightAgent } from "@firstlight/agent-kit"`; a full example that hunts,
  casts, heals, loots and finishes two missions with no model is `tools/agent/examples/hunter.ts`.
- A lived-in world: `node tools/agent/residents.ts --count 8` starts scripted residents (hunters,
  wanderers, traders, hunt-chasers), each labelled as an AI.

`docs/agents/playing.md` has the quick start, every tool, the observation format, the limits and
the etiquette.

## Run it locally

Needs Node 24 and pnpm 10.

```sh
pnpm install
pnpm dev          # server on :2567, client on :5173
pnpm typecheck
pnpm test         # every Vitest project
```

`AGENTS.md` is the guide to the code: layout, commands, the code rules (erasable TypeScript on the
server), extension points and tests.

## How it's built

- `apps/client`: Vite, three.js (WebGPU renderer with TSL node materials, WebGL2 fallback), plain DOM UI.
- `apps/server`: Node 24, Express, Colyseus, Better Auth, SQLite.
- `packages/shared`: deterministic code both sides use (terrain, content catalogues, protocol).
- `apps/assets-worker`: a Cloudflare Worker for large assets.
- `packages/agent-kit` and `tools/agent`: the headless player for AI agents and its MCP, HTTP and
  command-line front ends.

The game was built by AI agents (Claude Opus 5.5, reviewed by Codex Sol, Opus 5.5 and Sonnet 5.5)
from the spec in `docs/SPEC.md`; decisions are in `docs/DECISIONS.md`, progress in
`docs/STATUS.md`, and the code reviews in `docs/reviews/`.

## Licences

- Code: MIT (`LICENSE`).
- Our own art, music and sound: CC BY 4.0 (`LICENSE-ART`), attribution "FIRSTLIGHT contributors".
- Third-party assets and libraries: `docs/ASSETS.md` and `apps/client/public/THIRD-PARTY-NOTICES.md`.
