# FIRSTLIGHT run status

**Run start:** 2026-10-12T00:45:59Z (19:45 CDT, 11 Oct). `caffeinate -dimsu` PID 38667.
**Resume protocol:** SPEC §0. Read this file, check running tasks, continue at the first unchecked item.
**Paused 2026-10-14 20:10 CDT by the owner:** their open requests (blinking, weapons, creeps, dodge delay, email-first sign-in, voice/radio removal, 3D characters, ElevenLabs SFX, pad outposts) are in the workspace handoff `../HANDOFF.md` (outside the repo). Start there.

**The 2026-12-04 night run (branch `night3/integration` on `expanse/integration` 23bdd3a5; protocol 8,
props 8, no new migration; NOT deployed):** four lanes, each built, reviewed by GPT-6.2 Sol and Gemini 4
Neon (twice for perf and eco), fixed and merged by the lead (Claude Opus 5.5). Briefs, reports and
reviews: `../fl-go-state/dec04/`.
- **Smooth on a Retina Mac (#87, #66, #49; D-perf-6..12):** a per-tier cap on the 3D buffer's pixels
  (the HUD stays at native resolution), a resolution ladder fed the GPU's real pass-union time with
  refresh-aware missed-frame detection, GTAO's denoise as a separable bilateral blur at AO resolution,
  per-frame allocation cuts (grass, site grass, GPU timer), water batched in 2×2 tiles. Paired runs at
  1728×1117, DPR 2: High on WebGPU 27–30 → 60 fps on Portus, Arcadia and Hollowmere; WebGL2 High
  44–54 → 60; Medium 60 on both before and after.
- **A map worth opening (#71; D-map-5..11):** a printed chart (height tints per planet, hillshade,
  contours, inked shores, one marker family, names that never overlap, one per region), fog of war per
  character and planet kept on the device (a guest's fog follows a save into the account), the minimap
  drawn from the same ground, touch drag and pinch, a Close button, a worker that recovers.
- **Shade that reads (D-polish-12..14, D-light-1..4):** a softer tone-mapper toe by day, more day
  bounce with a low-sun floor, Hollowmere's sunlit fill, site colours lifted for lit surfaces only;
  shaded walls went from sRGB ~41 to ~119 (Shelter Seventeen) and 8 to 31 (Hollowmere chapel); the
  Weeping Crypt roof seam closed; the three walk-in halls built of coursed stone.
- **A living ecosystem (#15; D-eco-1..3):** open-world Woolbacks, Hopbits and Dusk Wolves are regional
  populations per copy: wolves hunt herds (a carcass stays 8 s), herds graze and move, hunting depletes a
  region and it recovers over ~30 min by births and walk-ins from out of view; crowds raise grazer supply
  only; dens with no prey in reach keep the respawn timer. First-hour supply 94 kills/h solo and 104 for
  ten hunters (respawn timers: 42 and 96). Authored, camp, boss, site and quest spawns unchanged.
- **Checked on the merged branch:** `pnpm typecheck` clean; `pnpm balance` 918/918; Vitest 3,470
  passed, 0 failed; `pnpm e2e:gate` 93/93 (WebGL2 47, WebGPU 46) on a quiet machine. The independent quiet-machine High run at
  1728×1117 DPR 2: WebGPU 29–32 → 60 fps (GPU 29–30 → 9–10 ms), WebGL2 51–56 → 60. Server load: 40 bots on Arcadia for 120 s, two back-to-back pairs on a quiet machine, 0 failures. Worst-window tick p95 was 2.7 and 5.1 ms on base and 6.8 and 7.1 ms here. The median-window p95 was 2.4 / 4.1 ms on base and 4.4 / 2.7 ms here, so the order flips between pairs and is noise. The slowest tick was 11–15 ms on base and 17–18 ms here, against a 50 ms tick. One run ended at RSS 369 MB against 308 MB, which is worth watching.
- **Before a deploy:** the Arcadia, Hollowmere and Meridian site GLBs changed (upload with the client);
  everything from the 2026-11-23 entry below still applies.

**The 2026-11-23 expansion run and the 2026-12-01 online-readiness loop (branch `expanse/integration`,
protocol 8, props 8, migration 15; NOT deployed):** the story chains and their cast, world events, open
races, the duel ring in Portus, regions and wildlife, twenty Blender-built wild sites on five planets (the
nine of 2026-11-13, the Quietfall Wreck on Lumen, seven from the worlds lane and Scoria's three), and
Scoria, the sixth body, with the Kilnwright. Then a readiness loop for real people playing together:
- **Fixed:** Portus disconnected every browser while its world was building (the client asked for world
  events Portus doesn't run, and the room had no handler; rooms now drop unknown messages, D-online-1);
  Granny Gust's survival medal came late, which was also `granny.test.ts`'s 50 % flake (D-online-2); a
  MAX_CLIENTS above 40 split a copy at 40 (the room now locks at matchmaking's cap); JW.2 and J-story
  were stale after the integration.
- **Two people together:** journey J10.1 (two guests in two browsers: see each other, a phrase, a party
  while a duel offer stands, a duel to a knock-out, Scoria together) passes on both renderers in ~34 s;
  J9.1, J-story, JW.1, JW.2 and J10.1 are now in the deploy gate (D-online-3).
- **Load (local, quiet M1, `tools/bots` with `--metrics`, 120 s; Scoria 180 s):** tick p95 at most
  4.8 ms (Arcadia, 40 bots firing) against the 50 ms tick, max 13 ms; 80 and 100 bots in one Portus copy
  stay under 2.4 ms p95, and what grows is each player's download (~11 KB/s at 40, ~21 at 80, ~26 at 100:
  everyone in view sees everyone). RSS 190 → 337 MB over seven runs with the heap flat (49–118 MB); no
  server errors. A browser in the loaded Scoria copy drew all 40 others at a steady 60 fps (p95 16.7 ms,
  no frame over 50 ms), no console errors.
- **Gate (`pnpm e2e:gate`, 2026-12-01, local, quiet machine):** WebGL2 47/47; WebGPU 45/46, the one miss
  J4.3 walking into an outpost house on its way to the waypoint (the journey now walks round it and passed
  4/4 on rerun). The run before hit 429s from the funnel ingest's per-address limit on smoke and Jfail.8
  (fixed, D-online-4). `pnpm typecheck` clean, `pnpm balance` 898/898 in band, Vitest 3,313 passed with
  one load-sensitive wait in `scoria.test.ts` that passes alone.
- **Before a deploy:** protocol 8 and props 8 are already bumped; migration 15 runs on boot (back up
  `game.db`); upload the Scoria scatter and site assets with the client.

**The 2026-11-13 run (pull request #89, protocol 7, props 7, migrations 11–14; NOT deployed):** one
overnight run in lanes, each built by Claude Opus 5.5, reviewed by GPT-6.1 Sol (`docs/reviews/2026-11-13-*`,
a fixes table per finding; the three new public surfaces were reviewed three times), fixed by a second
Opus pass and merged by Claude Fable 5.2. What it adds:
- **First-person view:** V, scroll all the way in, hold R3, a touch button; the eye follows the head, the
  head is cut away, the body, hands, weapon and shadow stay; melee and E follow the crosshair; death pulls
  the camera out; journey J8.1 on both renderers (D-view-*, D-fix-view-*). Camera out of walls and the
  head (#34), the jump after a Skipstep (#78), the Kappa's block stance (#76), long weapons carried clear
  of the head (#63).
- **Places:** nine Blender-built wild sites then, three per planet (twenty now: see the 2026-11-23 run
  above; watchtowers you climb, ruins, a shrine, a cave, a landmark each), with a guardian, a pack in a level band, a chest and a once-per-life discovery
  (#72; content §3.7, D-world-*). **Lumen**, Arcadia's moon: a fifth body with a quarter of the gravity,
  reached by a portal on Dawnpad, its own creatures, guide and mission; sky bodies now orbit (#5, #6;
  content §3.8, D-sky-*).
- **Weapons:** the models-as-code tools on main (#55); sculpted Emberglass Staff, Bearded Axe and Yew
  Longbow in game with rendered icons (#56, #61, #62); three new families: Winged Boarspear, Windlass
  Crossbow, Shepherd's Lantern (D-weapons-*).
- **A build tree** (#81): a point per level across five branches, any mix, respec for coins in a safe
  zone, lost on death; decided and saved on the server; the **Traveller**, a plain starter listed first
  (#80, the careful version) (D-progress-*).
- **The owner's play-test list:** a relaxed tutorial with a one-click attack step and no portal step
  (#68); one tracked mission and a collapsible panel on L / Shift+L (#69); compass markers for the
  tracked mission, home and the safe edge (#70); creature level and name tags (#73); slow regeneration
  out of combat, held in boss and trial fights (#77); spell numbers at your level (#79); mission objects
  that say what they are (#86); the right mouse's action under the hotbar (#76); the local-dev sign-in
  code on the card (#84); sky trails removed (#75) (D-play-*).
- **Agents:** a hosted gateway on the game server: remote MCP at `/mcp` and an HTTP API at
  `/api/agent/*`, so an agent joins with one URL and nothing installed; residents you can talk to, with
  authored lines, a scripted brain and an optional model brain under an hourly budget (#82)
  (`docs/agents/playing.md`, D-agents-*, D-sec2-*). Off in production unless `AGENTS_ENABLED=1`.
- **Voices and writing:** rewritten dialogue, 247 spoken lines made with a free local model (Kokoro,
  Apache-2.0; `tools/voice`), positional audio with subtitles and a Voices slider, a better soundtrack.
- **Measuring:** `docs/metrics.md` (every number with an id, unit, direction, noise and one command;
  "Where to climb first"), `pnpm metrics` with `--compare`, a baseline (D-metrics-*); a launch funnel
  measured by our own server with the #85 KPI table in `/stats` (D-ship-*, D-sec2-*); tree detail levels
  cross-fade (#74); nine failure-path journeys (Jfail); client error reports; `docs/launch.md`.
- **Checked on the merged branch:** `pnpm typecheck` clean; `pnpm balance` 860/860 in band; `pnpm test`
  3,239 passed and 12 failed at `334cdfde` under machine load (the real ones, from the sixth starter and a
  write inside the admin sandbox, are being fixed; see the pull request for the final run). The deploy
  gate was reconciled with the new tutorial and gained J8.1 and Jfail.1–9; its final full run is in the
  pull request.
- **Not measured:** frame times. The machine ran at load 60–770 all night (other projects shared it), so
  every timing in the baseline is marked busy and `--compare` will not call it better or worse. Owed on a
  quiet machine: `pnpm metrics --all --repeat 3`, the GTAO sweep (#66), the allocation profile.
- **Before a deploy:** client first, then the server; back up `game.db` (migrations 11–14 run on boot);
  upload `assets-dev/sites/`, `assets-dev/weapons/` and the voice recordings with the client; decide
  `AGENTS_ENABLED` and `FUNNEL_ENABLED`; run `pnpm e2e:gate`, then `pnpm e2e:prod`.
- **Open:** the owner's portfolio link for the credit (#11: one constant, `config.ownerPortfolio`); the
  launch day; agents on the live server; real-device checks for touch and gamepad; the map redesign
  (#71); GTAO's cost (#66); an eclipse and moons for the other planets; the residents' model brain
  choosing actions as well as lines (#82); a first-person fight and a ride filmed in real time (the clips
  are stop-motion: the machine was too loaded to film at speed).

**The 2026-11-12 run (pull request #67, protocol 6; NOT deployed):** one overnight run in lanes, each
reviewed by Codex gpt-6.1-sol (`docs/reviews/2026-11-12-*`, a fixes table per finding), play-tested by
Sonnet 5.5. What it adds:
- **Spellbook:** aether and four spells on Q / F / X / Z (Skipstep, Frostbloom, Wishfall, Glasswing Ward),
  server-decided, spell power per starter (content §2.7, D-spells-*).
- **The Three Gleams:** a three-trial hunt (ring race on Arcadia, beacon defence on Hollowmere, shard
  collecting on Meridian) from Sela Marchbank in Portus, a vault, a Hall line; `race` / `defend` /
  `collect` objective types; missions A4 and H4 (content §5, §5.1, D-hunt-*).
- **Balance:** `pnpm balance` (a model over the real catalogues, 600+ banded checks), tuned outliers,
  starters with their own HP, speed, dodge and spell power (#9; content §2.6, §8.5, D-balance-*).
- **Graphics:** two passes on the planets (meadow, ground cover, terrain layers, water, clouds, haze,
  sky landmarks, foliage shading, shafts, mist, fireflies; D-gfx-worlds-*) and two on the hub (rez-in and
  de-rez, portal vortex, hologram scoreboard with the hunt's state, sky life, lantern light, loot-pile
  beacons, nameplates, tone pass; D-gfx-hub-*); HUD moments and a home page on fresh stills (D-ui-*, D-home-*).
- **Controls:** gamepad through one input layer, experimental touch (D-controls-5…7).
- **Agent play:** `packages/agent-kit`, `tools/agent` (MCP server, HTTP bridge, CLI, hunter, residents),
  the agent flag and "AI" chip, caps, `AGENTS_ENABLED` off in production (`docs/agents/playing.md`, D-agents-*).
- **Fixes:** #3, #12, #31, #32, #33, #35, #44, #46; #34 on the client; the security pass's eight findings
  (D-security-*); the October lanes (frame rate first #49, loader stills #47, art-pack code #48) with
  their review fixes. The HD pack files are still not shipped (over the lane's GPU-memory budget).
- **Measured on the final build (quiet M1, 1280×720, default tier):** 60 fps standing and after a sprint on
  Portus, Arcadia, Hollowmere and Meridian, on WebGPU and on WebGL2 (p50 16.7 ms, p95 16.7–16.8 ms, no
  frame over 100 ms, no console errors). `pnpm typecheck` clean; `pnpm test` 2,837 passed, 0 failed;
  `pnpm balance` 650/650 in band; `pnpm e2e:gate` passed in full (32 journeys on WebGL2, 31 on WebGPU) before the last HUD and
  trial-marker fixes; re-run on the final code it passed 62 of 63: J6.2 on WebGPU timed out once waiting
  for the world in its second browser, and passed when run alone. Two Sonnet 5.5 play-tests found no crash.
  The first (first ten minutes) found night too dark, a three-row mission tracker, a hard-to-read board,
  grass at the camera and no guidance after the tutorial: fixed (D-polish-*). The second won trial T1 by
  hand, cast all four spells, died and rose, and started T2 and T3; its findings (the T2 beacon whiting
  out the screen, rings invisible from the side, a prompt behind the death card) are fixed (D-polish-8…10);
  the beacon was re-shot in a browser; the rings' new light posts were not caught in a shot (two tries
  on the hill: the next ring was behind the slope each time). Seen in those shots and fixed: the mission
  pointer's label sat on the trial strip's clock when the target was straight up the screen (a pinned
  label now drops below the top banners; unit-tested, not re-shot).
- **Before a deploy:** client first, then the server (protocol 6; migrations 8–10 run on boot, back up
  `game.db`); set `LOADTEST_ENABLED` only for load tests and check `LOADTEST_SECRET` is 32+ random bytes
  (D-security-1/2); decide `AGENTS_ENABLED` and the caps; run `pnpm e2e:gate` again and, after,
  `pnpm e2e:prod`.
- **Open:** real-device checks for gamepad and touch (unit and emulated journeys only); trials T2 and T3
  never finished by hand in a browser (server tests only); the board's rows are readable from 5 m, not
  from the pad; the play-tester's fight macro never hit a Linewyrm (cause not found; Arcadia's grass was lowered so it
  shows, D-polish-11); a level-1 character with no help dies to a Hopbit pack in seconds (within the
  content's numbers, D-polish-ux-8, but worth watching with real players); frame times on a weaker machine than the M1 and on the Low tier; the
  planet features' GPU cost on a quiet machine for the frame-rate lane's cost model; the art packs
  within budget (#48); the home page's stats card (#12); whether agents and residents go live; the
  residents' end-to-end no-kill-stealing test depends on the live world (it retries).

**Round 2 (2026-10-16), live at main 9a0ee38, protocol 5:** the owner's picks are in — sculpted A characters
(Kappa and Unit 7 with A/B looks, the ninja Hinoko), shops in every safe zone, admin mode (claim form + a
private sandbox where nothing is saved, D-admin-1..3), a leaderboard of real people only (test accounts
flagged, D-home-6), walled arrival outposts with house A, portal gates A and B, Waystation Nine and the
stilt shelter (D-b2-1..5), and solid trees and rocks (D-solid-1/2). Open: whether creeps beyond the outpost
walls are visible enough from inside; a WebGL dip to ~52 fps on Hollowmere; close trunks can hide the
avatar; the `?meadow` look waits for the owner's OK; the "turbo granny" boss is parked as issue #2.
**Since (main 05b956b):** Resend verified (email sign-in/saving works), Follow on 𝕏 → @dzhohola, DataFast
placeholder until the site id arrives; occluders fade between camera and player (D-view-1); the Hollowmere
WebGL dip documented as Chrome/GPU present stalls (D-view-2); Kappa B hands and B-look stirrups (D-chars-4);
the tutorial end card counts only while the world is on screen.

**Shadows, quality-first loading and loader quips (2026-10-18 evening, client only, protocol 5):** #39 was
decided by a model council (Opus 5.5, Sonnet 5.5, GPT-6-Astra, GPT-6.1-Sol, Fable 5.1; agreed 5/5): no
blob shadows. Characters and horses share one lean shadow build per rig (48 → 2 shadow pipelines), first
draws are priced by new shader stages, and synchronous GL polls wait for an idle GPU process (main-thread
stalls in the warm-up 1.5–5.7 s → ≤ ~256 ms) (D-load-3). Palette and coat colours are per-object uniforms:
7 avatar materials instead of 42 and 1 horse material instead of 6 (first-drawn pipelines 164 → 78, cold
WebGL2 warm-up ~30 s → ~17 s, WebGPU warm 3.2 → 2.3 s; same colours) (D-load-4). The owner's call:
graphics quality over load time, and the loader shows rotating funny lines (D-load-5). WebGPU gets a
second chance after a slow start; the loader waits for the full world and grass (+1–2 s in Portus, +2–3 s
on planets); town art waits up to 50 s and swaps in late; character textures follow the tier up
(D-renderer-2, D-load-6). The #28 re-recording confirmed the glitch fixes (menu/overlay vanishing 5 → 0,
blank world 3 → 0); #28 closed, #29 and #40 closed (no repro; no more recordings, the owner's call).
Open: #42 (cold first visit: load-independent cache test, small shadow programs, compile-phase GPU gaps;
#39 stays open until it lands); the sky/weather eases in for ~4 s after arrival (pre-existing).

**Glitch and first-load fixes (2026-10-18, client only, protocol 5):** from the owner's screen recording
(specs #17, #18; issues #19–#27, #30). The 3D canvas is resized only right before a frame is drawn, so no
blank-world frames (D-view-3). Menus no longer lower the resolution, and an untrusted GPU timer (the M1)
can trial-step back up (D-view-4). No live backdrop blur by default, with `?blur=1` for A/B; the HUD is
hidden under the pause menu (D-ui-1). The home page leaves the page under the loader (D-home-8). Shop
stalls keep the camera out; stalls, keepers, labels and the player's own avatar fade near the camera
(D-view-5). `?framecount` adds frame counters for recordings (D-e2e-2). A failed WebGPU start is
remembered for a week on the device (D-renderer-1). Warm-up progress is real, and the WebGL2 shader
warm-up dropped from ~30 s to ~14 s cold and from 6–17 s to ~3 s warm (D-load-1/2).
Open:
- (since resolved: #28 done, #29 closed, #39 decided without blob shadows; see the evening entry above)
- a post-uniform 2-frame lag seen only by a diagnostic (follow-up issue);
- `weatherDrops` built after warm-up once in ~40 bench runs.

**Resumed 2026-10-15 ("go"); live at main 28e6683, protocol 4.** Merged and deployed today, each after
Codex gpt-6.1-sol review (and CodeRabbit for small fixes):
- **Owner's play-test bugs:** the pause-menu flicker ("blinking") and fullscreen swaps (D-controls-1..4);
  shots now aim at the creature under the crosshair (the wand "didn't work outside", D-combat-1..3);
  faster dodge; the Portus castle town is the safe zone with creeps outside the walls and walls that
  block combat (D-zones-1..3); creeps near arrival on every planet; tutorial training hits go to
  standing dummies.
- **Owner's requests:** home page (leaderboard, online, worlds, my progress, share row; logout lands
  there; D-home-1..5); guest play kept with save-progress-by-email at natural moments and a real Sign in
  button (D-save-1..2); voice and radio hidden ("coming soon", `FEATURE_VOICE` off); F-keys moved to Mac
  keys and Esc resumes; map fix (one north), waypoints and minimap (D-map-1..4); ElevenLabs sound effects
  on the asset Worker `/v/sfx-1/` (D-sfx-1..2); pad outposts and designed pads on the three planets
  (D42–D46, protocol 4).
- **Testing:** Playwright journeys J1–J7 with deploy gates (`pnpm e2e`, `pnpm e2e:gate`, `pnpm e2e:prod`;
  D-e2e-1) and `docs/tests/player-expectations.md`.
- **Waiting on the owner:** the 3D characters + ninja starter (`lane/chars-3d`, merge-ready) and the
  `?meadow` graphics prototype (`lane/graphics-study`) need the owner's pick; Resend domain verification
  (done 2026-10-16); DataFast setup; the 𝕏 handle.
- **Open:** WebGL frame stalls in the first seconds after arrival (`lane/arrival-stalls`, in progress);
  the egg-persistence and movement hill-sprint tests are timing-flaky under load (also on 8b02ce4).

## Infra

| Thing | State |
|---|---|
| GitHub repo | `RostyslavDzhohola/firstlight` (private), branch `main` |
| Railway | project `firstlight`, service `game-server`, volume `/data` 5 GB, US East, 2 vCPU/2 GB, Hobby; live at https://api.firstlight.one4all.dev (dev guest tokens off: `main.ts` refuses to boot production with `ALLOW_DEV_GUESTS` set) |
| Vercel | project `playfirstlight`, https://firstlight.one4all.dev live (A record added), /api/auth + /admin + /stats proxied with origin secret |
| Cloudflare | account `rosty-build` workers.dev; Workers token saved; TURN key pending owner |
| Resend | paid plan; domain firstlight.one4all.dev **verified** (us-east-1, checked through the API 2026-10-16), send-only key set on Railway, sender `login@firstlight.one4all.dev`; live `/api/account/save-status` reports `ok` |

## Milestones

Checked = the milestone's "done when" (SPEC §8) is met; the notes say what is still open. Checked
against the repo, the finish-line table and the lane table on 2026-10-12 (F12 docs lane).

- [x] M0 Setup and skeleton (live client + server; dev-guest tokens disabled in prod 03:40Z)
  - [x] caffeinate, start time
  - [x] Railway project + service + volume
  - [x] workspace scaffold, docs, AGENTS.md, README.md (no CONTRIBUTING.md yet)
  - [x] Vercel project + domain + DNS
  - [x] Railway domain + DNS + env
  - [ ] Cloudflare: account, workers.dev and Workers token done (D24); **TURN key pending the owner**
  - [x] Resend: domain, DNS and send-only key done; domain verified (2026-10-16)
  - [x] hello-world deploys: client, server `/healthz`, WebSocket round trip (F1); the asset Worker
    (`apps/assets-worker`) deploy isn't recorded here
- [x] M1 Renderer gate G1: WebGPU kept; `?bench=g1` 59.9 fps p50, p95 17.6 ms on the M1 (Measured
  numbers, D29). The WebGL2 fallback run isn't recorded.
- [x] M2 Walking multiplayer world (two-browser E2E on a local stack; T1 on production). Player state
  is not view-filtered (D30).
- [x] M3 Combat core (E2E T2 PvE + PvP, T3 death + own pile)
- [ ] M4 Accounts and persistence: merged 61aa332; E2E T5 passes locally. Resend's domain is verified
  and a test send from the production sender is accepted (2026-10-16). Open: a real sign-in code
  received in a real inbox on production.
- [ ] M5 Voice: merged d40d058, tested with bots. Open: E2E T4 needs the owner's TURN key and two
  real browsers with microphones.
- [x] M6 Content: all content lanes merged; E2E T2 and T6 pass. The F12 content fixes (egg-spawn
  caps, Prism Bubble, Patchkit, drop ids, Hollow King solo protection, real-path medal/egg tests)
  merged in c57d406.
- [ ] M7 Look and assets: render look, characters, the UI port and the onboarding tutorial +
  training dummies (1c30f4e, seen live on a fresh guest) merged. Open: concept art (not generated),
  a per-body visual check.
- [x] M8 Social and operations (merged 1a2ee50; E2E T7 passes). The `/stats` test-session check
  isn't recorded.
- [ ] M9 Hardening: F2 load test, perf pass (F10/F11) and the E2E run (T4 blocked) done.
  - [x] F12 three-model review: blockers fixed, all three reviewers sign off (b274af9)
  - [ ] Security pass (auth flows, rate limits, admin routes, input validation, no secrets in the bundle)
    - Codex gpt-6.1-sol source review (2026-11-12): all eight findings fixed on `lane/security` with tests
      (D-security-1…8, fixes table in `docs/reviews/2026-11-12-security-pass-gpt-6.1-sol.md`). Open: verify on
      the deployment whether Railway overwrites a client's `X-Real-IP`, deployed env values, dependency
      advisories and the production bundle (not in the review's scope).
  - [ ] Voice launch items from docs/risk-assessment.md §5: a public complaints/appeals contact and
    a terms page (voice rules, 16+). Admin voice-mutes are persisted in game.db (migration 5, 668ec82).
  - [x] Repo public (2026-10-18): history rewritten once (the old screenshot, Python caches, local
    paths and the personal commit email are gone; every commit hash changed, so older short hashes
    in these docs no longer resolve), gitleaks clean, secret scanning and push protection on. The
    Easter-egg answers stay public by the owner's choice (#41 tracks hiding them).
- [ ] M10 Video-ready: photo mode, `stage <n>` and docs/staged-scenes.md done (F13). Open: the landing
  flythrough video, the final report to the owner (SPEC §12).
- [ ] M11 Extras: photo mode (#1) done; weather + day/night (#3–4) merged 743d651; horses (#2)
  merged acdfcb3; more cosmetics and Easter eggs (#5) merged (8 cosmetics, eggs E10–E12). Final report: docs/final-report.md.

## Finish line (SPEC §1)

| # | State | Evidence |
|---|---|---|
| F1 live | ✅ | https://firstlight.one4all.dev + api health; T3 browser loads and plays |
| F2 40 bots | ✅ | re-run on 668ec82 (all F12 fixes, 08:45Z): 40 bots × 600 s with --fire, 0 failures, tick p95 ≤ 2.86 ms, max 6.67 ms (Measured numbers) |
| F3 < 30 s to play | ✅ | 8.0 s landing → playing (probe 3.5 s, warm-up 2.2 s), T3 browser, 03:20Z |
| F4 fighting | ✅ | browser E2E T2 PvE + PvP (docs/e2e-2026-10-12.md) |
| F5 death + own pile | ✅ | browser E2E T3 |
| F6 voice | ⛔ | built + tested with bots; needs owner's TURN key; mic E2E needs two real browsers |
| F7 email sign-in | 🟡 | browser E2E T5 passes locally (dev outbox); production: Resend domain verified, test send accepted, `save-status` ok (2026-10-16); a real code in a real inbox isn't recorded yet |
| F8 2-player boss | ✅ | browser E2E T6: Tidewrath killed by two players (admin heals) |
| F9 screenshot share | ✅ | browser E2E T7 |
| F10 M1 ≥ 60 fps Medium | ✅* | re-run on 668ec82 (weather, NPCs, horses, collision): ?bench=g1 59.9 fps p50, p95 18.6 ms; night storm 59.9 fps p50, p95 18.5 ms; 0 shader builds (T3 Chromium, not plugged-in Chrome) |
| F11 Low on weak profile | ✅* | re-run on 668ec82: `?bench=g1&tier=low&cpuslow=4`: 59.2 fps p50 (mean 57.0), p95 21.9 ms, p99 25.6 ms, 0 shader builds (D29 emulation) |
| F12 three-model review | ✅ | **All three sign off on b274af9** (docs/reviews/2026-10-12-f12-confirm-{codex-sol,opus-5-5,sonnet-5-5}.md). Round 1: Codex 7, Sonnet 2, Opus 2 blockers; final round: Codex 2, Opus 1; all fixed and verified closed by probes. Remaining should-fixes in lane/t9-fixes and lane/f12-polish |
| F13 photo mode + 5 scenes | ✅ | browser E2E T8; `stage <n>` + docs/staged-scenes.md |

## Lanes (who owns what right now)

| Lane | State | Where |
|---|---|---|
| Render look + G1 gate | MERGED a59d992 (Codex + Opus reviewed, fixed) | — |
| Accounts + persistence | MERGED 61aa332 | — |
| Social, moderation, stats, share | MERGED 1a2ee50 (Codex ×2) | — |
| Enemies, wildlife, bosses | MERGED 7768535 + review fixes ec3f110 (deployed) | — |
| Characters (GLB, animations) | MERGED 2447afe + review fixes 13cf0f5 | — |
| Voice + radio + phrase wheel | MERGED d40d058 (Codex ×2); TURN key pending owner | — |
| Missions, medals, eggs, shop, pads, stage | MERGED f8514dc (Codex) | — |
| Photo mode | MERGED 4214419 | — |
| UI port (design verdict) | MERGED 9f6dc14 (deployed) | — |
| Destruction (§6.9) | MERGED bb54dc3 (deployed) | — |
| Weather + day/night (M11 #3–4) | MERGED 743d651 (deployed 06:39Z) | — |
| F12 server core (Codex B1–B6, S2/S3/S9/S10/S12/S14) | MERGED 668ec82 (Codex round 1 fixed; migration 5) | — |
| F12 content (eggs, items, Patchkit, Prism Bubble, Hollow King, Associates look) | MERGED c57d406 (Codex round 1 fixed; migration 4) | — |
| F12 client robustness (S4–S8, N1, Opus 13–14) | MERGED b020746 (Codex round 1 fixed) | — |
| F12 docs + repo hygiene | MERGED 8535ae7 | — |
| F12 inventory panel + onboarding | MERGED 1c30f4e (Codex round 1 fixed; live: onboarding seen on a fresh guest) | — |
| F12 social/voice (Opus B1, block/party, reports, OTP, guest pruning) | MERGED c45f556 (Codex round 1 fixed) | — |
| F12 NPC/boss (Opus B2 respawn persistence, evade, arena scaling/cover, NPC LOS) | MERGED f787f37 (Codex round 1 fixed; migration 3 = copy_state) | — |
| F12 weather/sky (override broadcast, stage sky, Hollowmere look, nits) | MERGED 5e9d5ce (Codex round 1 fixed) | — |
| Horses (M11 #2) | MERGED acdfcb3 (deployed; Codex-reviewed) | — |
| F12 round 2: payouts, teleport, movement sweep, quest/onboarding nits | MERGED b274af9 | — |
| F12 round 2: auth/social (OTP enumeration and drain, self-delete, prune) | MERGED ae6810b | — |
| T9 findings + confirmation should-fixes (save prompt, portal step, warm-up, payout retry, names, dodge, camera) | MERGED 1c39649 (Codex-reviewed; T9 re-run passes) | — |
| F12 polish (prop-top climb, public OTP budget, load-test pickup, origin-check pin) | MERGED a2f407f (deployed 11:47Z; 1014 tests) | — |
| M11 #5 more cosmetics + 3 Easter eggs | MERGED (Codex-built, Codex-reviewed; atomic egg claims for all eggs) | — |
| Chrome play-test: black world after Settings → Low | MERGED c9ddf29 (deployed) | — |
| Chrome play-test UX (tutorial HUD + T toggle, map labels, menu hints, hostile spawns ≥ 45 m off pads, keyed NPC copy state) | MERGED 9356edb (Codex ×2; deployed 16:08Z; 1081 tests). Deferred nit: OnboardingClient lifecycle tests | — |
| Vegetation (CC0 Quaternius trees/undergrowth, impostors, wind; Medium meshes to 30 m) | MERGED 868fb34 (Codex rounds 1–4; hardware-GPU A/B: no frame-time regression, draws +1–13 %; 1106 tests) | — |
| Portus castle town (Opus 5.5 Blender design; flat floor, shared colliders, 2.8 MB packed town, protocol 3) | MERGED 3eda935 (Codex code ×3 + browser ×3; Medium no measured cost, Low cpuslow=4 p50 60 fps, p95 18.6 → 23.9 ms; 1162 tests) | — |
| Tutorial HUD polish from the live run-through (scrolling list, edge-arrow callouts, moved-on tips, sprint counter) + shader-monitor warm-up fix | MERGED 7aaa796 (Codex code+browser ×3; deployed; 1173 tests) | — |
| Landing pads + pad-0 arrival outposts (Arcadia Dawnpad, Hollowmere Lanternfall, Meridian Waystation 9) | Opus design approved (/tmp/fl-design-pads); Opus integrating (structure sites, D42–D45, protocol 4) | fl-wt-pads, lane/pad-outposts |

## Measured numbers

- 09:30Z F11 re-run on the live site at 668ec82: `?bench=g1&tier=low&cpuslow=4` (4× main-thread slowdown, D29),
  Low, 1125×661 internal, 40-avatar crowd, 180 s warm + 60 s: **59.2 fps p50 (mean 57.0), frame p95 21.9 ms, p99
  25.6 ms, max 40.5 ms, 0 shader builds**, draws mean 182 (was 51.3 fps p50 / p95 29.8 ms at 03:45Z; the cause of the
  improvement wasn't isolated, the F12 client lane's per-frame-allocation removal is one candidate).

- 09:20Z F10 re-run on the live site at 668ec82 (all F12 fixes + weather/day-night, horses, prop collision), T3 Code's
  built-in browser (Chromium/WebGPU) on the owner's M1, 1785×1048 canvas, Medium, `?bench=g1` (180 s warm + 60 s):
  **59.9 fps p50 (vsync-capped), frame p95 18.6 ms, p99 18.7 ms, max 20.5 ms, 0 shader builds**, draws mean 288,
  1.05 M triangles. Night storm pass (`&weather=storm&time=0`, Portus 00:00 storm 90 %): **59.9 fps p50, p95 18.5 ms,
  max 18.8 ms, 0 shader builds**, draws mean 332. Two agent test suites were running on the same machine.

- 08:45Z F2 re-run on production at 668ec82 (every F12 fix, NPCs, destruction, weather, horses): 40 load-test bots on one
  Arcadia copy for 600 s with `--fire`: 0 failures/disconnects, 40/40 clients in all 22 samples; tick p50 ≤ 1.27 ms,
  p95 ≤ 2.86 ms, max 6.67 ms (limit p95 ≤ 25 ms); RSS ≤ 218 MB; CPU ≈ 5.9 % of one core; 7.8 KB/s per bot
  (0.029 GB per player-hour). **F2 still passes.**

- 02:55Z local load test (M1, dev server, no NPCs yet): 40 bots joined Arcadia in 4.1 s, 0 failures;
  36-bot room tick p50 0.55 ms / p95 1.74 ms / max 3.74 ms; RSS 162 MB; downstream 21.8 KB/s per bot
  (0.08 GB per player-hour → ≈ $0.004 per player-hour of Railway egress at $0.05/GB). Optimise in M9.

- 02:40Z F2 on production (Railway 2 vCPU/2 GB, commit c26efad, no NPCs merged yet): 40 load-test bots
  on one Arcadia copy for 600 s with `--fire`, 0 failures/disconnects; tick p50 ≤ 0.65 ms, p95 ≤ 1.88 ms,
  max 10.2 ms (limit p95 ≤ 25 ms); RSS ≤ 192 MB; CPU ≈ 6 % of one core; downstream 11.7 KB/s per bot on
  average (0.043 GB per player-hour). Re-run with NPCs (03:10Z, commit d40d058): 40 bots × 600 s, 0 failures, tick p50 ≤ 1.36 ms, p95 ≤ 2.94 ms, max 5.7 ms, RSS ≤ 218 MB, CPU ≈ 6 %, 8.3 KB/s per bot. **F2 passes.**

- 03:13Z G1 / F10 stand-in: `?bench=g1` on the live site in T3 Code's built-in browser (Chromium 152 /
  Electron 44, WebGPU) on the owner's MacBook Air M1, 1785×1048 canvas, Medium, 40-avatar crowd with
  particle bursts, Portus, 180 s warm-up + 60 s run: **59.9 fps p50, frame p95 17.6 ms, p99 19.4 ms,
  max 78.8 ms, 0 shader builds during the run**, draws mean 296 / max 445, 1.05 M triangles,
  104,699 grass blades, heap ≤ 132 MB. Not plugged-in Chrome as SPEC asks (D23: no Chrome control),
  but same machine and Chromium engine. It exposed a GPU-timer bug (fixed: probe would have picked Low).

- 03:45Z F11 stand-in: `?bench=g1&tier=low&cpuslow=4` (4× main-thread slowdown emulation, D29),
  Low, 1125×661 internal (more pixels than the 1280×720 profile), 40-avatar crowd, 60 s warm + 60 s:
  **51.3 fps p50 (mean 47.5), frame p95 29.8 ms, p99 35.7 ms, 0 shader builds**, draws mean 174.

## Open issues

- Flaky under full-suite load (pass alone 3/3): voice "relays far apart on the same channel…" failed once (81 ms) in a full run at 04:50Z; watching.

- NO CODEX COMPUTER USE (D23): visual/E2E checks run in T3 Code's built-in browser (preview tools). Never Chrome.
- Concept art not generated yet (Codex task cancelled for safety). Retry only without computer use.
- Character floats slightly above terrain (Codex first look) — investigate.
- Cloudflare: Workers token OK (D24). TURN key pending the owner: the saved API token has no Calls permission (06:45Z check), so create the key in the dashboard (Realtime → TURN) and run save-turn-key.sh.
- Resend: resolved 2026-10-16. The domain is verified and the production send-only key and sender work. A temporary full-access key used to confirm this was deleted the same day.
