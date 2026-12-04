# FIRSTLIGHT decision log

Every decision the owner made during planning (grilling rounds 1–4, 9–11 Oct 2026), plus
decisions the builder makes during the run. Later entries override earlier ones. During the
run, append new decisions at the bottom under "Run decisions" with the time and the reason.

Source tags: R1–R4 = grilling round, Q = question number in that round.

## Product

- **What it is:** an original-IP multiplayer game in the browser: a persistent multi-planet open world. Free,
  open source, zero monetization. Desktop browsers only; phones get a "play on your computer"
  page with a copy-link button. (initial brief, R1 Q16)
- **Name:** FIRSTLIGHT. Hub planet: Portus. Planets: Arcadia, Hollowmere, Meridian. (R1 Q1, R2 Q1)
- **Purpose:** the owner records a video for X (maybe HN, web-game sites). The experiment is
  "how far can Opus 5.5 + Codex go". Success signal = people play long and come back. (initial brief)
- **Ambition:** maximum. One continuous autonomous run (~20 h, keep going until the finish line).
  Opus 5.5 does the bulk; Fable 5.1 on the side; Codex for tests, review, dashboards, concept art. (R2, R3 Q1)
- **Downloads:** none to install. Everything runs from the link. Large in-browser downloads are
  fine if they're worth it (streamed after you're playing). (R4 Q12 notes)

## Hosting, accounts, domains

- **Client:** Vercel Hobby (account already on Hobby). Address `firstlight.one4all.dev`
  (owner owns one4all.dev, registered via Vercel, renews 26 Jun 2027). `playfirstlight.vercel.app`
  also kept. (R3 Q5, R4 Q1)
- **Big assets:** free Cloudflare Workers static assets on `*.workers.dev`, so Vercel only serves
  ~2 MB per visit. (R3 Q5)
- **Game server:** Railway (owner is on the $5 Hobby plan). Colyseus 0.18 + Express + Better Auth,
  SQLite on a Railway volume. Address `api.firstlight.one4all.dev`. (R2, R4 Q1, Q17)
- **Cost guard (R4 Q17 = a):** no account-wide Railway hard limit (it would take the owner's
  other projects offline). Instead: 40 players per planet copy, at most 2 copies per planet
  (320 online max), then a short queue on the landing page; Railway replica limit on the game
  service of 2 vCPU / 2 GB (≤ $60/month compute at Railway's $20/vCPU and $10/GB prices); a Railway
  email alert at $25 (Railway's alert covers the whole workspace; the owner's other projects ran $3.65
  last month); measure egress during the load test and report it.
- **Sign-in:** Better Auth inside the game server. Guest first (anonymous plugin); after the first
  level-up the game offers "save your character" with a 6-digit email code via the owner's Resend
  account. No Google, no Clerk. (R2 Q11)
- **Email sender:** `FIRSTLIGHT <login@firstlight.one4all.dev>`. Never hiredclaw.com. DNS records
  added via `vercel dns`; Codex adds the domain in the Resend dashboard. (R3 Q6, R4 Q1)
- **Repo:** `firstlight` under GitHub RostyslavDzhohola. Private during the sprint; public at launch
  only with the owner's go-ahead. Code MIT; own art CC BY 4.0; ElevenLabs outputs never in the repo.
  Contributor guides for AI agents (`AGENTS.md`, `CONTRIBUTING.md`). No CI. (R3 Q7, R1 Q18, R4 defaults)
- **Cloudflare:** a free account for voice relay (TURN) and asset hosting. If the owner has none,
  Codex signs up with the owner's email and the owner clicks one verification link. (R4 Q2)
- **Spending stops:** stop and ask before spending money beyond current plans (including a Railway
  plan upgrade). (R4 Q2)

## Graphics

- **Renderer (R4 Q12 = b):** three.js WebGPURenderer + TSL, automatic WebGL2 fallback.
  WebGPU-only extras on High/Ultra (compute grass and particles, GTAO, lake reflections, TRAA).
  May borrow techniques from MIT-licensed Tidewater for Ultra sky/water.
- **Renderer gate:** in the first ~2 hours, a test scene must hold 60 fps on Medium on the owner's
  MacBook Air M1 (measured after warm-up; it throttles) and the WebGL2 fallback must work. If it
  fails, switch to WebGLRenderer + pmndrs postprocessing before game code depends on it, and log why.
- **Look (R3 Q2):** the RPO film crew's rules: muted menus, saturated planets; live-action lighting;
  haze for depth; digital things (spawns, deaths, loot) made of light particles; only what matters
  glows; avatars lean anime. Per-planet colour grade, real sky with other planets visible, textured
  mountains, wind-blown grass and forests, lakes, particles.
- **Bar (R5 refs):** close-up quality like Dan Greenheck's wizard-duel library and Leon Lin's
  glass-box diorama (Opus 5.5). Full detail near the player, Portus, boss lairs and interiors;
  distant terrain simpler but lit and hazy.
- **Quality tiers:** Low / Medium / High / Ultra, auto-picked by a ~2 s benchmark, changeable in an
  in-game graphics menu. Low keeps glow and colour grade. M1 Air lands on Medium.
- **Load:** playable within ~20 s of the first visit with < ~25 MB downloaded; everything else
  (Ultra textures, other planets) streams in the background; repeat visits from cache. Shader
  warm-up hidden behind the loading screen.

## World

- **Layout (R1 Q2, R2 Q2, R3 Q3):** separate safe hub planet Portus (150 m radius). Three planets,
  all gates open from minute one:

  | Planet | Radius | Look | Enemies | Levels | Boss |
  |---|---|---|---|---|---|
  | Arcadia | 500 m | green and turquoise, golden sun | voxel arcade creatures | ~1–7 | Tidewrath, a kaiju that rises from the big lake |
  | Hollowmere | 750 m | violet dusk, misty marshes, ruined chapels | Hollow Court: skeletons and ghouls | ~6–13 | the Hollow King |
  | Meridian | 1,000 m | red canyons, salt lakes, chrome towers | Meridian Oversight: corporate drones and enforcers | ~12–20 | The Receiver, a 12 m mech |

- **Every planet:** lakes, mountains, fields, forests, wildlife (Woolbacks to farm, Dusk Wolves in
  packs, big neutral beasts) and enemy camps. Procedural chunked cube-sphere terrain; fast-travel
  pads (about 12 / 12 / 20); radius is one config number, retuned after M1 testing.
- **One shared world (R4 Q3 rev):** the share link is just the game address. Everyone plays in the
  same world; a planet opens a second copy only when full; new arrivals fill the fullest copy.
  Player cap 40 per planet copy (R4 Q15), max 2 copies (R4 Q17).

## Rules

- **PvP (R2 Q3):** anywhere outside safe zones, any level vs any level, no wanted system, no police,
  no level brackets. Friendly fire on, even inside a party. Safe zones: all of Portus and a ring
  around every fast-travel pad, marked on the ground and with a "SAFE ZONE" sign.
- **Death (R2 Q4, R4 Q4–Q5):** 0 HP = dead, everywhere. No downed state (R2 Q7). Everything carried
  drops into a pile that stays forever; anyone can loot it, including the reborn owner. Safety cap:
  1,000 piles per planet, oldest removed. No bank.
  - **Kept:** account, name, medals (achievements), Hall of Firsts entries.
  - **Lost:** level, XP, every item, every coin.
  - **Rebirth:** in Portus at level 1 with a starter weapon; pick any starter character again.
- **Weapon level gates:** tier 2 needs level 6, tier 3 needs level 12 to equip. Anyone can pick up
  anything (and sell it). (R2 Q4, R3)
- **Logout (R2 Q6):** instant in safe zones. Elsewhere a 30 s countdown (the book's rule); moving or
  taking damage cancels it; can't start within 10 s of combat; hint + compass to nearest safe zone.
  Closing the tab outside a safe zone leaves the body in the world for 30 s. On return you appear
  where you left with 5 s of protection (can't attack during it). Server autosaves; no save button.
- **Alt-tab:** the shared world can't pause. Play goes fullscreen + pointer lock; Esc shows "click to
  resume". "If they accidentally die, they die." (R1 Q6)
- **Bosses (R1 Q7, R2 Q7, R4 Q6):** co-op only; too strong for one player; the game gives no hints.
  Always available; respawn 10 min after a kill, separately in each world copy. Health tuned for 2
  players +35% per extra. Everyone who helped gets their own loot.
- **Missions (R4 Q6):** a guide NPC at each planet's main pad offers 3 short missions (hunt, find,
  reach) paying XP and coins; they steer players toward the boss lair and one Easter egg area.
- **Achievements and Easter eggs (R2 Q5):** ~20 medals (progress, feats, survival, jokes), one
  wearable as a title. 3 secrets per planet (e.g. shrine behind a waterfall, riddle chest, odd-route
  room) each giving a rare item + hidden medal; first finder engraved on the Hall of Firsts in Portus.
- **Progression (R1 Q8):** our own design, RuneScape only as inspiration. Fast early: level 2 in
  ~1 min, level 5 in ~10 min. Level cap 20. Coins from kills, missions and selling; Portus shop.
- **Parties (R4 Q3 rev):** up to 4, formed in-game (Tab, pick someone nearby, invite). Members show on
  each other's compass, share boss credit, and always travel into the same world copy.
- **Destruction (R4 Q16 = a, core):** crates, barrels, fences, statues, pillars, enemy camp walls and
  boss-arena cover shatter under explosions, heavy weapons and spells. Ground, mountains and Portus
  buildings never break. Server decides what broke; clients shatter locally (three-piñata, MIT);
  debris fades after ~10 s; objects rebuild after a few minutes.
- **Empty world (R4 Q7 = a):** no fake players, ever. Bots only for private load tests.

## Characters, weapons, content

- **Starters (R2 Q8):** same skeleton, looks and starting weapon only, no stat differences:
  Hexwick (young wizard, Hexquill wand), Brother Ash (hooded desert monk-knight, Sunbrand energy
  blade), Kappa (turtle-shell ninja from Japanese folklore, straw hat, bo staff), Unit 7 (white-armour
  trooper, Pocket Carbine). 4 starters × 6 colour palettes, picked at creation. Cosmetics on top.
- **Weapons (R3, all genres mixed, 3 tiers each):**

  | Type | Weapons |
  |---|---|
  | Melee | Sunbrand energy blade, bo staff, axe, hammer |
  | Magic | wand (Hexquill), fire staff, chain-lightning caster |
  | Ranged | blaster, shotgun, longbow (arcing arrows), sniper (scope), rocket launcher |
  | Support | grenade, heal kit, shield bubble |
  | Item | radio |

- **IP line (R2 Q9, Dota rule):** never the owner's names or near-misses (no "Jedi", "lightsaber",
  "Hogwarts", "Ninja Turtles", "-zilla", no one-letter variants); never ripped models, sounds, music
  or logos; everything made from scratch. Silhouettes, archetypes, functions and feel may be close.
  If a takedown comes, rename and redraw.
- **Art pipeline (R1 Q13):** Codex concept art (owner's subscription is fine) → Blender on the
  owner's Mac driven by scripts (CC0 rigged bases restyled; bosses/weapons modelled to the concept
  art; planets generated in code). The Mac is available any time for Blender and perf tests.

## Social, voice, safety

- **Voice (R2 Q10, R3 Q4):** proximity voice: full volume within 2 m, silent at 35 m, directional.
  P2P mesh to the 12 nearest players, relay-only through Cloudflare TURN (players never see each
  other's IPs; 1,000 GB/month free). LiveKit Cloud fallback behind a transport interface.
  Off by default; enabling asks for the mic and an "I'm 16 or older" checkbox; push-to-talk V;
  mute/block anyone; "mute strangers" switch; speaking icon; never recorded.
- **Radio:** 100 coins in Portus; channels 1–9; same channel + same planet hear each other at any
  distance with a crackly filter; max 8 per channel; drops on death. Talk on B.
- **Phrase wheel (R2 Q10):** G opens 6 fixed phrases as speech bubbles: "Truce?", "Help!",
  "Follow me", "Boss here", "Thanks", "GG".
- **No text chat.** Names unique, 3–16 characters, slur-filtered. (R4 defaults)
- **Moderation (R4 Q9):** the owner's account is admin: kick, ban (account + network address), mute
  anyone's voice, teleport, spawn a boss, announce. Players report from the player list (who, when,
  where; never audio). Private `/admin` page with reports and stats.
- **Sharing (R1 Q17, R2):** screenshot key/button stamps name + level and opens a post on X with the
  link. Leaderboard, death card and clip recording are cut.
- **Analytics (R1 Q18):** our own server only: sessions, playtime, deaths, levels, D1/D7 return.
  Private `/stats`. No third-party trackers.

## Screens

- **Landing (R4 Q8):** looping in-game flythrough backdrop, big Play button, live players-online
  count, one line "Built in N hours by Claude Opus 5.5 and Codex. Open source.", GitHub Star/Fork
  buttons that go live when the repo is public.
- **Onboarding (R1 Q18):** ~60 s interactive tutorial in Portus (move, fight, weapons, buttons).
  GitHub star/fork links at the end of onboarding and on the death screen.
- **Design process (R1 Q18):** Fable 5.1 and Opus 5.5 each design the landing page, menus, onboarding
  and transitions; the builder picks the better one.

## Defaults accepted (R4)

- **Controls:** WASD move, mouse aim, left click attack; right click aims down sights (blocks for
  blades, charges for bows); Shift sprint; Space jump; dodge-roll (see run decision D1); 1–4 weapons;
  E pick up; Tab player list (mute, block, invite, party, report); V push-to-talk; B radio; G phrase
  wheel; M map; I inventory; Esc menu. No flying (R1 Q9).
- **Camera:** third person over the shoulder, FOV slider; sniper and bow zoom into a scope.
- **Inventory:** 4 hotbar + 16 backpack slots, no weight limit; trade by dropping items.
- **Movement:** swimming in lakes (slower, no attacks); fall damage from high cliffs; no climbing.
- **Audio:** free licensed music per planet and free sound effects (ZzFX, CC0). ElevenLabs only for a
  few boss lines now (794 credits until 16 Oct 2026 14:53), more after the reset.
- **Settings:** graphics level, resolution, FOV, mouse sensitivity, volumes, voice. Boss lines get
  subtitles; damage colours are colour-blind safe.
- **Server:** US East (Virginia), 20 updates per second.

## Extras after the core (R4 Q10, in order)

1. Photo mode (hide HUD, free camera)
2. Horses (buy in Portus, whistle outside safe zones, drop on death)
3. Weather (rain, lightning storms; aim for the glass box's look)
4. Day/night cycle (until then, each planet has a fixed best-looking time of day)
5. More cosmetics and Easter eggs

## Process

- **Run rules (R4 Q2):** never stop to ask; decide and log here. Stop only for: spending beyond
  current plans; anything public under the owner's name (posts, making the repo public); touching the
  owner's other projects or domains beyond adding FIRSTLIGHT records; a clear copyright/trademark red
  line. Non-blocking check-ins with screenshots at milestones. Continuous deploys to the live address
  (unshared until the owner shares it). Mac stays awake (`caffeinate`).
- **Testing (R4 Q13):** Codex gpt-6.1-sol (fast) computer use runs every UI/E2E test. When its control
  breaks, retry up to 3 times ~10 min apart, then run that check with Playwright (headless). Look-and-
  feel checks wait for Codex. Codex may use its AppleScript fallback, on Chrome only (R4 Q14).
- **Review:** Codex Sol 6.1 (high) + Opus 5.5 + Sonnet 5.5 in parallel before merges and deploys of
  significant work. The reviewers report; the builder decides and fixes.
- **Finish line (R4 Q11, as amended by Q15):**
  - live at the address; 40 test players on one planet don't break the server;
  - tests pass: landing → playing in < 30 s; fighting; death then looting your own pile; voice between
    two browsers plus the radio; email sign-in then the same character in a second browser; a 2-player
    boss kill; the screenshot share;
  - ≥ 60 fps on Medium on the M1 in the busiest scene; Low playable on a weak-laptop profile;
  - the three-model review signs off;
  - photo mode works, plus 5 staged scenes ready to record.

## Run decisions

Append here during the build: `- **D<n> (<time>):** <decision>. Why: <reason>.`

- **D1 (planning):** dodge-roll moves from Ctrl to C. Why: Ctrl+W (dodge while moving forward) closes
  the browser tab, and pages can't block it outside Chrome's fullscreen keyboard lock.
- **D2 (planning):** fast-travel pads are discovered by touching them, and discoveries belong to the
  account (kept on death). Why: big planets need pads, all-pads-from-start shrinks the world, and
  re-walking 20 pads after every death punishes exploration rather than risk.
- **D3 (planning):** player movement is client-predicted with server validation (speed, ground height
  ± 0.3 m, colliders) and snap-back; damage, loot and all state changes stay server-authoritative.
  Why: full server-side input simulation on a sphere costs days; validation stops speed/teleport cheats.
- **D4 (planning):** no navmesh; enemies use steering on the heightfield with prop avoidance. Why:
  navmesh tools assume a flat world; open planets have few walls; leashing keeps AI near camps.
- **D5 (planning):** no ammo items; weapons have magazines and reload times. Why: fewer items to drop,
  balance and display; keeps inventories readable.
- **D6 (planning):** email sign-in tests use a disposable test inbox the builder reads by API (e.g.
  mail.tm), never the owner's inbox. Why: privacy, and tests must run without the owner.
- **D7 (planning):** vanilla three.js for the 3D layer (no React Three Fiber), React 19 only for the DOM
  UI, no ECS library. Why: direct control of WebGPURenderer and the frame loop; fewer moving parts.
- **D8 (planning):** destruction debris uses small custom physics (radial gravity, terrain collision,
  damping), not Rapier. Why: Rapier's compat build is 1.65 MB gzip of the load budget and debris is
  cosmetic. Revisit only if debris looks wrong.
- **D9 (planning):** server deploys are batched (≈ one per 30 min during the run, as needed after launch).
  Why: a Railway service with a volume runs one replica, so every deploy disconnects every player.
- **D10 (planning):** `playfirstlight.vercel.app` redirects to `firstlight.one4all.dev` instead of serving
  the game. Why: `vercel.app` is a public suffix with its own cookie jar and fails the auth origin check.
- **D11 (planning):** our own OTP budget: ≤ 3 codes per email per hour and ≤ 80 per day while Resend is on
  the free plan (100/day). Why: Better Auth reports success even when sending fails; Resend's cap is
  shared with the owner's other uses.
- **D12 (planning):** solo players only enter a world copy with fewer than 36 players; 4 seats stay free for
  parties. Why: Colyseus rejects joining a full room by id, so "party always lands in the leader's copy"
  needs headroom.
- **D13 (planning):** R reloads. Why: magazines (D5) need a reload key; R is the standard.
- **D14 (planning):** cosmetics drop on death like every other item. Why: R2 Q4 ("cosmetics are items
  too, so they drop") and R4 Q5 (only account, name, medals and Hall of Firsts are kept).
- **D15 (planning):** the safe ring around each fast-travel pad has a 12 m radius. Why: big enough to
  arrive and log out safely, small enough that pads don't become fortresses.
- **D16 (planning):** keep the boss name "the Hollow King" (owner-approved in R1–R3; generic words; not a
  game title). Fallback if challenged: "the Mere King".
- **D17 (planning):** three-piñata is MIT (npm licence field + LICENSE in the published tarball). Use the
  npm package only; never copy its unlicensed `demo/` code.
- **D18 (planning):** ElevenLabs is on the owner's paid Starter plan (commercial use allowed). Budget: 9
  boss lines (289 characters) + voice design ≈ 590 of the 794 credits.
- **D19 (planning):** time to level 20 ≈ 112 minutes of focused play (`XP_to_next = round5(50 × L^1.5)`).
  Why: meets "level 2 in ~1 min, level 5 in ~10 min"; one knob to retune.
- **D20 (run, 01:20Z):** Resend is on the owner's paid Transactional Pro plan (Codex checked), so the
  global OTP budget rises from 80/day to 1,000/day; the per-email cap stays 3/hour. Supersedes D11's
  global number.
- **D21 (run, 01:20Z):** Cloudflare has no signed-in account in Chrome; creating one means accepting
  Cloudflare's terms, which needs the owner. Asked the owner (non-blocking). Voice and asset hosting
  are built and tested locally meanwhile.
- **D22 (run, 01:40Z):** owner is using the Mac: all Codex computer-use (Chrome/mouse) work is paused
  until the owner says the screen is free. Code-only work continues; visual checks queue up.
- **D23 (run, 01:55Z):** owner asked to stop using Chrome/computer use (it took over the mouse even
  after cancelling: Codex left a cua kernel + osascript running; both killed). All UI/E2E/visual
  checks move to T3 Code's built-in browser (owner-named tool), which is isolated from the owner's
  mouse. Codex stays for code review and non-GUI work only; no Codex computer use unless the owner
  re-enables it. Supersedes the Codex-computer-use parts of R4 Q13/Q14 and SPEC §9.3.
- **D24 (run, 02:25Z):** Cloudflare: account signed in by the owner; Workers token saved and verified
  (an invalid duplicate line removed); workers.dev subdomain is `rosty-build`, so assets will be at
  `firstlight-assets.rosty-build.workers.dev`. The token can't create TURN keys (no Calls permission);
  the owner creates the TURN key in the dashboard and stores it with `~/.config/firstlight/save-turn-key.sh`
  (secret never shown to the builder).
- **D25 (run, 01:30Z):** game UI is plain DOM + CSS (no React/Vue). Why: a handful of screens, the
  canvas owns the frame loop, and a framework adds bundle and re-render cost for no gain here.
- **D26 (run, 02:10Z):** server hardening after the three-model combat/auth review (Codex Sol, Opus,
  Sonnet; docs/reviews/2026-10-12-*): one authoritative actor per user (process hub; a new session
  takes over the old one, which is retired with app close code 4100; merges use 4101, bans 4102,
  logout 4103); pile + character writes in one SQLite transaction; server-side movement budget, fall
  damage, bow/heavy charge timers and cooldowns; travel only through a portal (`travel` → server
  ticket in the character, checked by /api/play); party placement only from the server's party
  system; account ids never synced to clients; load-test bots never persist; repeat PvP kills on the
  same victim within 10 min give 10% XP; inventory ops ≤ 5/s; per-IP OTP cap 8/h and "+tag" aliases
  share one budget; admin claim needs a saved (email) account. Note: the D20–D24 timestamps above were
  mislabelled (the run started 00:46Z, commits confirm); order is right, clock times are not.
- **D27 (run, 02:35Z):** merged lane/social. Player user ids stay in the room state (they are random
  opaque ids, not credentials; blocks, mutes and parties need them) — reverses that part of D26.
  One close-code table in `packages/shared/src/net/social.ts`: 4100 elsewhere, 4101 merged, 4102
  banned, 4103 logged out, 4104 kicked (social's 4001/4003/4004 sat in Colyseus's reserved range).
  Party headroom comes from the social party system (`partyRoomFor`); a client room hint is honoured
  only if a party member is in it. `/api/play` checks bans/kicks before travel tickets. Test helper
  `joinAs` grants a travel ticket (tests hop bodies); `rules.test.ts` covers the real ticket path.
- **D28 (run, 03:25Z):** terrain landmarks moved off degenerate anchors (lanes reported them):
  Tolling Tower was centred exactly on Hollowmere pad 10 (its triple held two opposite pads) → now
  `between: [10, 8, 0.15]` (125 m from pad 10; the Hollow Nave lies past its foot). Chrome Spires sat
  on Meridian pad 15 → `between: [15, 9, 0.45]` (the Oversight Lobby stays on flat ground at its
  foot). Signal Ridge was the midpoint of two opposite pads (no direction) → `mid: [2, 0]`. New anchor
  form `between`; `anchors.test.ts` rejects collapsing anchors and pads inside a feature's core.
  F2 re-run with NPCs on production: 40 bots × 600 s, 0 failures, tick p95 ≤ 2.94 ms, RSS ≤ 218 MB.
- **D29 (run, 03:40Z):** performance gates are measured in T3 Code's built-in browser (Chromium 152,
  WebGPU) on the owner's M1 instead of Chrome (D23 forbids driving the owner's Chrome). F11's DevTools
  "4× CPU slowdown" is emulated with `?cpuslow=4` (busy-waits 3× each frame's main-thread time).
  three's WebGPU timestamp "GPU ms" sums overlapping passes on Apple GPUs (read 48–68 ms at 60 fps),
  so the probe and ladder ignore a GPU p50 above 1.25× the frame interval and use frame timing.
- **D30 (run, 06:58Z):** player state is not interest-filtered. Every player's position, facing, HP,
  level, weapon, party, name and `userId` in a body room copy goes to every client in that copy
  (`BodyState.players` in `packages/shared/src/net/schema.ts` has no `.view()`; only NPCs and piles
  are view-filtered in `BodyRoom.updateViews`). This is the fallback SPEC §5.2 names ("one shared
  un-viewed player map"), now recorded as the shipped design. Why: copies are capped (40 players,
  `MAX_CLIENTS`), the client needs it (map and compass party markers, party frames, the Tab player
  list, nameplates, the voice planner's nearest peers), and per-client player views cost encode time
  for little gain at this size. The trade-off, stated plainly: a modified client can draw every
  player in its copy with HP through walls or as a radar, a wallhack the game can't prevent, and
  the full player map costs bandwidth (the F12 Sonnet review measured about 17 KB/s per client with
  40 players moving). `userId` is a random opaque account id, not PII and not a credential (D27).
  Interest management or fog-of-war filtering (an unfiltered roster of name/level/party plus
  view-filtered position/HP/weapon) is out of scope until copies grow past the cap or cheating shows up.
- **D31 (run, 06:58Z):** before the repo goes public the owner works through `docs/pre-public.md`
  (history scrub of `docs/reviews/firstlook-1.png`, Easter-egg solutions out of the public source,
  no local paths or personal emails, licences, a secret scan of the whole history, third-party IP
  wording). Why: making the repo public is an owner-only step (Process, R4 Q2), and some items rewrite
  history or change live puzzles, which needs the owner's go-ahead. Done 2026-10-18 (STATUS M9): the
  repo is public and the checklist file is removed; the Easter-egg answers stay public (#41).
- **D32 (run, 11:55Z):** server movement and session rules after the F12 rounds. A takeover keeps
  the old session's protection expiry, cooldowns and effects; fresh spawn protection only without a
  live, dropped or lingering body. Safe zones and portal handoffs skip the 30 s body linger only out
  of combat; travel tickets last 60 s and are refused while combat-tagged. New characters start in
  Portus only. A seat is valid once, for its own account, rechecked when used; ≤ 2 unused seats per
  account, ≤ 10 per address. Movement (`world/movement.ts`): ground covered is charged, height is
  bounded by the jump/air envelope from the last support (terrain or an intact prop top), a step
  onto a prop top from below must fit a jump, a path through a prop is refused, moves near the
  planet centre or with non-finite numbers are refused, a saved position that is broken or > 3 m
  underground rejoins at the pad, one shared swim depth (1.2 m). Dodges are paid from a 1.6 m
  reserve that refills over one cooldown (1.2 s): honest rolling at every cooldown is never
  corrected, and a modified client gains at most ~12 % over sprinting (T9 review probe). Message
  caps per player per second: ping 20, travel 2, respawn 1, questSync/client:info/skySync 2;
  malformed messages are dropped, 20 in 10 s disconnects. `PROTOCOL_VERSION` gates `/api/play`
  (bump it for any incompatible message or schedule change, e.g. the lightning schedule).
  Why: the F12 reviews' blockers (flight, takeover resets, combat logout, stale seats, teleport via
  the centre) and the honest-player corrections the later probes found.
- **D33 (run, 11:55Z):** persistence rules. Every reward that pays XP saves XP/level with everything
  else it pays in one transaction; level-up effects and messages follow the commit and never save
  again. Kill and boss payouts whose save fails are retried after 1, 3 and 6 s (once per key) and
  get one last try when the room closes; a recipient who left, died or was reborn forfeits their
  share, ground loot still lands. A death that can't be saved drops the session (4002) and the
  account is refused (4105, `/api/play` 503 `storage`) until a health write succeeds; an expired
  mark arms a global health check. Per-copy world state (boss timers and fights within 30 s of
  vacancy, cleared/part-killed groups, the Golden Hopbit timer, broken props, staged/assisted marks)
  lives in `copy_state` (migration 3), checkpointed ≤ 1/s with backoff on failure. Piles have
  kinds (death/loot/staged) and expiry (migration 4); past the cap: staged, then loot, then death
  piles older than 10 min, soft-capped at twice the cap. Admin voice mutes persist (migration 5).
  Why: F12 blockers B6 (dupes), Opus B2 (boss reset) and the final-round payout-after-commit findings.
- **D34 (run, 11:55Z):** auth and abuse rules. A sign-in code is emailed only to a saved address or
  to a signed-in player at level ≥ 2; every public request gets the same immediate answer and saved
  addresses get their code from a background queue; unused email-OTP endpoints and
  `/delete-anonymous-user` are disabled; every failed code gets one 400 answer. Budgets: ≤ 10 codes
  per account per day, banned accounts none, public sends ≤ 60 % of the daily budget and ≤ 5 per
  client IP (/64) per day, separate hourly per-address caps for public and level-2 sends.
  Production pins Better Auth's Origin/CSRF checks on. Guests idle > 30 days at level ≤ 2 with
  ≤ 50 XP and no medal but Spark are pruned in recoverable steps (≤ 5,000 per run), names freed.
  Reserved display names: staff/game words at name-part boundaries, admin/oversight/sysop at either
  end, server/support/system/official as prefixes, with ordinary-word exceptions. Why: the F12
  reviews' enumeration, budget-drain, squatting and impersonation findings; easy to loosen later.
- **D35 (run, 11:55Z):** social and voice: a block acts on voice only when new; it rotates the
  blocked player's relay credential only if the pair relayed signalling within 12 h, at most once
  per player per 10 min, outside their mint budget (mint before revoke). A block withdraws invites
  and splits a shared party (leader blocks → the other leaves; otherwise the blocker leaves),
  including blocks merged in by a guest→account link. Reports: 5 per 10 min per account, one per
  target, shared by voice and the Tab list, only against players seen in the last 10 min. Why: Opus
  F12 B1 (voice DoS by repeated blocks) and stalking risk R1.
- **D36 (run, 11:55Z):** NPC and boss rules: an NPC whose target is out of reach (pad ring, other
  medium, perched above melee reach) for 5 s with no ranged attack that reaches evades home and
  heals; boss HP scaling and targeting count players in the arena plus anyone who hit it in the
  last 10 s, hits from beyond radius + 10 m deal nothing and edge hits count only while someone
  alive is inside; arena cover and props block shots, NPC sight and NPC bolts. Staged copies (30
  min) and admin-assisted fights (15 min) write no medals or Hall of Firsts (Spark exempt);
  egg-penalty and staged spawns are capped, expire and pay nothing. Why: F12 pad-cheese, sniping,
  staging and XP-faucet findings.
- **D37 (run, 11:55Z):** onboarding and inventory: the tutorial is offered once per account to a
  level-1, never-died character in Portus; three training dummies (server-validated `train` hits)
  pay 10 XP each and +20 with the Spark medal on completion, in one transaction and only on the
  first durable transition; six free tips follow (switch, pick up, map, phrase wheel, optional
  voice, walk into a portal); skipping keeps XP already earned. The level-2 save prompt waits until
  the tutorial is over and never takes focus while the pointer is locked. Loot goes to the backpack
  except weapon-table items (not the radio), which prefer the hotbar; X on a hovered slot needs a
  second press. Why: Sonnet F12 B2 and should-fix 6, and the T9 browser run.
- **D38 (run, 21:15Z):** Portus is the castle town (the owner's pick: the Opus design): 215 placed
  prefabs from the CC0 Quaternius village and nature kits, rebuilt by `tools/blender/portus/build.sh`
  (verified archives, data-only extraction) into a 2.8 MB asset and generated shared data
  (`content/portusTown.ts`: layout, collider solids, paved ground). The town frame is the game's
  pole frame (east −X, north +Z, geodesic offsets like `places.offsetDir`); the portal courts sit at
  the portals' real arc (16.928 m, `portals.ts` uses 17 m on the tangent plane). The Portus floor is
  flat (exactly the radius) out to 72 m chord, not 50: the castle's far towers stand at 64 m; the
  rim and hills start beyond it and the terrain is unchanged from 132 m on. Spawn, pads, portals,
  Juno, the Hall wall and the dummies were already on flat ground (≤ 28 m) and did not move; Portus
  keeps 0 breakables. Natural props stay outside 52 m, 3 m off the town's paving, roads and
  structures and out from under its trees (render-only; nothing authoritative reads Portus props;
  `PROPS_VERSION` 3 → 4 on top of the vegetation lane's 3). Why: the owner wanted the start
  inside a village with a castle, and the design's walls (r 43–46) and castle sat on the old 0–7 m rim.
- **D39 (run, 21:15Z):** the town's walls, towers, gatehouses, keep, houses, halls, courts, stalls
  and props are shared, indestructible colliders (`planet/town.ts` StructureCollider: one box or
  upright cylinder per solid, resolved by the breakable collider code generalised to `SolidFrame`),
  never in the breakable list (its ids and indices are wire/persistence keys). The client controller
  (`setStructures`) and the server's movement world (tops hold feet; inside and crossing refused) use
  the same solids. Gate passages are 3.8 m (2.2 m for the body's centre between the open doors), the
  castle gate 3.4 m. Solids follow their prefab's frame, so the keep's front steps stand 0.44 m above
  the curved ground at their far edge: a hop, like the drawn step. Client tracers stop at town walls;
  the server's shot and NPC sight paths don't consult them, because Portus refuses shots (safe zone)
  and has no NPCs (`StructureCollider.raycast` is ready if that changes). The server puts players
  down (restored saves, the spawn ring, admin and quest teleports, stage spots) with
  `BodyRoom.placeBody`: on the ground and cleared of structures the way the client's first frame
  pushes (`clearSpot`, 2 cm to spare; nearest clear ring spot where pushes can't settle), so a save
  inside the keep can't loop on corrections (review round 1, B1); the move budget is unchanged.
  The Hall of Firsts board's stand (plinth, backing, posts, cornice; drawn by QuestWorld) is part of
  the same shared solids, placed at the authoritative `hall_wall` spot facing the plaza (round 2, S4).
  Why: the brief's "solid to walk into", with one set of solids so the server never corrects an
  honest client.
- **D40 (run, 21:15Z):** deploying the town: `PROTOCOL_VERSION` 2 → 3, and the client (Vercel, with
  `assets-dev/portus`) goes first, the server right after in the same batch (D9). An old client on
  the new server walks the old 7 m rim at 28–72 m (the server sees it hovering: height refusals and
  pull-downs, rubber-banding) and into invisible houses (prop refusals); a new client on the old
  server can't walk past ~32 m (its floor is up to 7 m under the old rim: ground refusals) and is
  stricter around buildings (no corrections). Without the bump old tabs would keep the first case
  until reloaded; with it their rejoin after the server deploy gets 409 and reloads once into the new
  client. Client first means only page loads in the gap can't join (409, one reload, then an error);
  server first would lock every player out until the client lands. Why: corrections are harmless in
  a safe zone but constant ones aren't playable; the version gate ends mixed sessions.
- **D41 (run, 21:15Z):** the town renders as one merged mesh per material and LOD, baked at load
  from the shared layout: opaque and alpha-tested cutout, LOD0 (198k triangles) and LOD1 (146k: roof
  shells, no vines, tree cards). All kit materials are per-vertex slots over two 16-layer 512 px
  texture arrays (WebP strips, canvas-decoded, cutout colour premultiplied), so the town is 2 draws
  + 2 shadow draws on Medium; measured against 32/64/96 m cells (19–23 + 19, 8–12 + 10, 6 + 8 draws)
  because frustum culling saved < 15 % of the triangles from the plaza. The opaque town casts through
  a depth-only copy on a layer only the sun's shadow camera renders (positions only, roof shells,
  no paving or window glass: 136.8k instead of 170.8k triangles, no texture work in the shadow pass);
  shadow cells were measured and rejected (48 m: +8 draws at the spawn for −9 % triangles). Medium+ shows LOD0 unless
  the camera is 60/90/140 m beyond the town's bounds; Low shows LOD1 without normal maps or shadows.
  If the asset fails, or isn't there 18 s into the arrival (the download itself aborts at 15 s), the
  colliders are drawn as stone boxes (2 draws) before the probe and the warm-up, and a later arrival
  of the asset is ignored until the next visit (review round 1, S1). Why: Medium was already at
  ~290 draws against 250 (F10); triangles are cheap next to draws on Metal (#30560).
- **D-zones-1 (run, 2026-10-15):** Portus: the castle town is the safe zone and the land outside its
  walls is wild, with creeps. Amends "Safe zones: all of Portus" (R2 Q3) and D39's "Portus refuses
  shots and has no NPCs". The safe footprint is the curtain-wall ring, 46 m from the pole (through
  the middle of both gatehouses: the gates are the border), plus the castle ward (|east| ≤ 16.4 m,
  north ≤ 64.1 m). One shared function decides it, `packages/shared/src/planet/zones.ts`
  (`zoneAt`, `isSafe`, `nearSafeZone`, `nearestSafeEntry`): the server's SAFE flag (with the 10 s
  combat tag), logout, horses (the whistle now works outside the walls), NPC steering and the
  client's HUD zone label all read it. Arrival, respawn, rebirth, the dummies, the portals, Juno and
  the Hall are inside. Outside: eight fixed groups (`PORTUS_WILDS`, levels 1–2): Woolbacks within
  ~20 m of each gate, three Hopbits on the rim ~45 m out from each (past their 25 m sight from the
  gate, so nobody is jumped on the doorstep), Hopbits south and behind the castle, Woolbacks and
  two Sparkflies over the rim. Hostile homes keep their wander room plus the 3 m NPC
  margin clear of the town; steering keeps every NPC out (as at pad rings, D36: an unreachable
  target → evade after 5 s). Kills pay from Arcadia's tonic and cosmetic tables. The HUD shows an
  always-on zone label (Safe / Danger, `[data-e2e="zone-label"]` with `data-zone`) from the
  server's flag, the border banner ("Leaving the safe zone · Creeps and other players can hurt you",
  "Safe zone · Portus town · no damage in or out"), a glowing line in the pad rings' colour marks
  the border across both gate passages (one draw), and the compass's SAFE marker points at the
  nearer gate. Inside the walls (away from the gates and below the wall tops) the client draws no
  creeps (they are hidden by the walls anyway), so the NPC layer's ~10–14 draws stay off the plaza's
  budget (D41). The town's walls stop combat too (D-zones-3). No `PROTOCOL_VERSION` bump: the
  client's label and refusals read the server's flag, and old clients draw the Portus creeps with
  the existing NPC layer. Why: the owner started in the
  castle, "fired" at the training dummies inside (tutorial `train` shots), walked out of the gate
  into what reads as danger, found shots refused ("Weapons are holstered in safe zones") and no
  creeps: "the safe zone was not on the inside, it was on the outside". Inside the walls safe,
  outside danger is what a player expects.
- **D-zones-2 (run, 2026-10-15):** creeps near every arrival. Each planet's main pad has a grazing
  herd at ~42 m and a pack of the planet's weakest hostiles at ~62 m (outside the 45 m rule with
  their wander room, which stays), placed toward where the arrival camera looks (the portal home)
  on dry ground (`ARRIVAL_GROUPS`, spawns.ts step 0): Hollowmere Woolbacks L6 and three Bonewalkers
  L6, Meridian Woolbacks L12 and three Associates L12. Arcadia already had both ahead of the camera
  (Woolbacks at 47 m, Hopbits at 68 m; npc-spawns.test.ts holds all three). Measured before: the
  first hostile was 68 / 66 / 134 m and the first wildlife 47 / 181 / 1,095 m from the Arcadia /
  Hollowmere / Meridian arrival, and the client only receives NPCs within 80 m (server AOI; drawn to
  150 m, full detail within 45 m), so Meridian showed nothing on arrival. Also: an attack the
  server refuses for "protected" (the 5 s after arriving), "swimming", "mounted", "overheated" or
  "safe zone" now shows a toast (one per reason per 1.5 s), and melee refusals are sent as
  `denied` like ranged ones. The tracked hunt mission (missions.ts `trackedMission`: the first open
  mission given out on this planet, else the first open one; the HUD tracker and the pointer share
  it) gets a world callout, pinned to the screen edge when off screen: the nearest creep in view
  whose kill would count, else the area. Which creeps count is the server's answer: `huntTargets`
  {id, npcs} lists the tracked hunt's NPCs within 110 m by the kill-credit rule itself
  (`huntCredit`: kind, the NPC's spawn area for place-bound hunts, quotas from the per-target
  `counts` now in `you.missions`), sent when the list changes (A1 points at the
  Clover Fields Hopbits 68 m from Dawnpad; H1 at a Cantor in view; M1 at Checkpoint Seven). H1
  and M1 still send players to their designed camps, not to the arrival packs; changing those
  missions is the owner's call. Why: "Where are all the creeps outside? Let's see the creeps."
- **D-zones-3 (run, 2026-10-15, Codex review):** the Portus town's walls stop combat, and the town
  protects at once. The town's indestructible structures (the shared `StructureCollider`, the same
  solids movement uses) are the combat host's `walls`: they stop hitscan shots, pellets, chain
  bolts, projectiles (a rocket bursts on the near side), melee, line of sight and Patchkit/chain
  lines, shelter whoever stands behind them from blasts (breakable props keep their old rule), stop
  NPC sight, NPC bolts and NPC strikes (from the strike's source to the player's chest), and the
  hammer's slam; NPCs walk round the crates, trees and towers outside the walls (blocked, they
  keep turning to the side they last slid to, sideways and back if need be). Combat tags: whoever
  is inside the town walls is protected at once, tagged or not, and the attack and damage gates
  ask where the player stands now (`BodyRoom.safeNow`), not the flag the tick writes, so a move
  into the town counts before the next tick (Codex round 2); the 10 s tag still holds on the pad rings (F12:
  no running onto a pad mid-fight) and still blocks an instant logout everywhere. Why: Codex showed
  a tagged player inside the walls taking carbine hits through 14 m of wall. The town is the one
  place a new player must be able to trust, its 8 m walls and two gates make "inside" obvious, and
  NPCs can't follow anyone in. The cost: a player can step out of a gate, shoot and step back in;
  the gates are narrow and in plain view, and the planets' pad rings keep the stricter rule.
- **D42 (pads lane, 2026-10-15):** every planet's pad 0 gets an outpost and every pad a landing
  platform, as shared **structure sites** (`planet/sites.ts`): Portus' castle town is one site (its
  solids unchanged), each planet's pad-0 outpost another (Arcadia's Dawnpad hamlet, Hollowmere's
  Lanternfall chapel hamlet, Meridian's Waystation Nine; layouts within 50 m, `content/padOutposts.ts`
  generated by `tools/blender/pads/build.sh`), plus a waystone beside each of the other 41 pads at
  one fixed offset from its platform. Platforms are visual (the pad top is the ground), pad 0's gate
  replaces the portal's base at the same height, and nothing authoritative moved but the new solids.
  The client draws an outpost like the town (D41): one cell, opaque + cutout, LOD per tier, a
  depth-only shadow copy; its paths are ground decals built from the shared path strips (every
  vertex over the terrain's creases, so no ground pokes through); the other pads' platform +
  waystone are one instanced mesh per material, drawn at pads within 450 m (none in range at pad 0);
  with the outpost drawn, the plain pad discs and portal base hide (fallback: stone boxes, old
  discs). Measured at the pad-0 arrival views (Medium/High/Ultra, Low): Arcadia 2 draws 26.5k tris
  + 2 shadow draws 20.2k (Low 2 draws 16.9k), Hollowmere 2 + 2 (12.5k / 10.9k), Meridian 1 + 1
  (16.4k / 15.0k); the old pad disc and portal base were 2 draws. Download per planet (own files):
  624 KB, 238 KB, 467 KB; Arcadia and Hollowmere reuse the Portus layer strips (one decode per
  session). Look: Hollowmere's teal lamps and lit windows glow above the bloom threshold
  (`TOWN_GLOW_LUMINANCE` 1.6, the slot's own tint) and its town materials get a 0.045 albedo floor;
  Meridian's deck trim is 82 % albedo, hazard stripes kept. Grass stays off the pads' paved aprons
  (radius 10.4 m; the mask now ends at 10.6 m, was 9.2) and the outposts' paths and footprints;
  natural props keep 3 m off them and out from under the outposts' trees (`PROPS_VERSION` 4 → 5,
  visual only). The map and minimap draw each outpost's plan like the town's. Creep groups near
  pad 0 (D-zones-2) start with every member 1.5 m + its radius off the outpost (Arcadia's hashed
  Woolback herd stood on the barn; it moved about 6 m west and is still within 50 m of the arrival).
  Why: the arrival on each planet was a bare disc; the owner wanted places to arrive in.
- **D43 (pads lane, 2026-10-15):** the outposts' structures stop combat exactly like the Portus
  town's (D-zones-3: one implementation, the combat host's `walls` is the body's structure collider
  wherever it has solids): shots, pellets, chain bolts, projectiles, melee and slams, line of sight,
  NPC sight, bolts and strikes; blasts don't reach round them (combat blasts and fuel drums), while
  breakables keep their old shelter rules. Ground-touching solids reach 1.5 m below their item's base
  (bases sit up to 1.3 m over the downhill ground, so shots, blast lines and short NPCs passed under
  the barn's back wall). Client: tracers and the Patchkit's ally pick stop at them too. Why: walls
  you can't walk through but can shoot through read as a bug, and one rule is easier to trust.
- **D44 (pads lane, 2026-10-15):** NPCs and the outposts. Steering checks structures with the NPC's
  own radius and height, and follows obstacles (D-zones-3's turns to its kept side, sideways and
  back) everywhere on Portus and within 8 m of a structure on the planets; elsewhere the plain
  slides stay. Spawns, summons, admin spawns and leap landings are put down clear of buildings,
  pulls stop at walls, wander goals inside a building are skipped, and a walk that a building holds
  up ends (wander 30 s; a walk home puts the NPC home after 30 s, as evade does after 20 s). A chase
  that a structure stands in (the line to the target blocked, or every step refused beside one: an
  NPC wedged between the hangar and a pad's no-go ring) without getting 1 m closer for 5 s evades,
  as for an unreachable target (D36). Melee-only NPCs whose target stands at the jetty's end evade
  after 5 s (out of reach over water, D36); the jetty and boardwalk stay. Tested: melee NPCs chasing
  round the barn and the hangar from all four sides reach their target or evade, never inside.
  Why: steer-around and the existing 5 s evade (coordinator), never an NPC stuck at a wall.
- **D45 (pads lane, 2026-10-15):** no perches. Every outpost top is either low (within jump reach
  of the ground: walls, benches, plinths, decks) or out of reach from the ground and from every top
  within 3.5 m (breakables included); roofs aren't walkable (solids end at the eaves). The design
  validator enforces it and a shared test (`sites.test.ts`) checks the generated sites. Why: a
  perch is a free kill spot against melee NPCs (F12) and a camping spot over the arrival.
- **D46 (pads lane, 2026-10-15):** deploying the outposts: `PROTOCOL_VERSION` 3 → 4, client (Vercel,
  with `assets-dev/outposts`) first, the server right after in the same batch, as D40. An old client
  on the new server walks into walls it doesn't draw within ~12–45 m of each pad 0 (crossing
  refusals, rubber-banding) and its shots stop at them; a new client on the old server is stopped by
  walls the server doesn't know (stricter, no corrections) and NPCs walk through what it draws.
  With the bump, old tabs get 409 on their next join and reload once. Why: as D40.
- **D-sfx-1 (run, 10:00Z):** sound effects become ElevenLabs samples served like the boss lines:
  never in git, a versioned set on the asset Worker at `/v/sfx-1/` (`config.sfxBase`,
  `VITE_SFX_BASE`) with a `manifest.json` listing each sound's takes and playback gain. The client
  (`audio/samples.ts`) fetches the manifest at start, decodes every file once and plays a random take
  (never the same one twice in a row) with ±6 % pitch and −1.5 dB…0 level jitter. Any sound without a
  loaded file plays its ZzFX preset (`audio/presets.ts`, mapping in `audio/sounds.ts`), so a missing
  set, file or decode never silences an event; `?zzfx` skips the samples. The owner's "ping" was the
  hit marker, a 1.6 kHz triangle on every landed hit (tutorial dummies included); it and the 900 Hz
  UI blip also get soft low ZzFX stand-ins. Melee swings are per weapon (sword, staff, fists, axe and
  hammer), magic bolts land with a magic hit, and weak-point hits have their own sound. Each sound is
  levelled to the ZzFX sound it replaces (loudest 400 ms, K-weighted). Its playback gain is capped
  so that the loudest decoded take stays under −1 dBFS with master and effects at 100 %. `process.ts`
  applies the cap and checks it, and the client caps again from the decoded buffers. So sounds
  whose ZzFX version was loud play quieter than before: the carbine and the hurt sound by about
  5 dB, the sword swish by about 7 dB, and the portal, Emberglass and Comet by 9–14 dB. The prompts and processing are in `tools/sfx`, which
  writes to `/tmp/fl-go/sfx`. Why: the owner asked for a sword swish, a magic wand and better weapon
  and UI sounds. The boss-line rule (D18, ASSETS) keeps ElevenLabs output out of the CC BY repo, and
  the manifest keeps the client free of file lists: takes can be dropped or added before the upload
  with no code change. After the upload a change needs a new set (`sfx-2` and a `config.sfxBase`
  bump), because `/v/*` is cached as immutable.
- **D-sfx-2 (run, 10:00Z):** ElevenLabs budget and terms for the SFX. The account had 678 of 40,000
  credits left (Starter; resets 16 Oct 2026 19:53Z; the boss lines were already made). The
  sound-effects API bills 10 credits per second of the requested `duration_seconds` (the
  `character-cost` header: 0.5 s = 5, 1.5 s = 15), so the tools always set the duration. The first
  set took 67 takes for 470 credits, keeping 65 files (412 KB), which leaves 208 credits for retakes
  after the owner hears the preview. Terms (checked 15 Oct 2026):
  - paid plans may use the output commercially (Terms of Use §1(c));
  - the user keeps the rights in their output (§4(c)(ii)), and ElevenLabs keeps a licence to it (§4(d));
  - the sound-effects FAQ (elevenlabs.io/sound-effects/commercial) says paid plans need no
    attribution, and asks users not to use the output to build competing products.
  So the files stay out of the repo and out of any reusable pack, and the set carries a `NOTICE.txt`.
  Why: the owner set a hard limit of the credits left, with no top-up.
- **D-home-1 (run, 2026-10-15 05:20Z):** the landing page is now the home page (6a): Play/Continue,
  my progress, Save your progress (guests), Sign in / Sign out, online now per world, the
  leaderboard (top levels, Hall of Firsts, medals) and the four worlds. Opening it never creates a
  guest: it reads `/api/account/me` only when this browser already has a session, and only Play signs
  in anonymously. Sign out is offered to saved accounts only (signing a guest out would orphan its
  character) and clears the local starter, palette and body so the next player picks their own.
  Why: one click to play stays guest-friendly, and a returning player sees their character first.
- **D-home-2 (run, 2026-10-15 05:20Z):** logging out (and "Back to the home page" after a removal)
  reloads the page into the home page instead of showing the LOGGED OUT card over the stopped game
  (`home/leave.ts`, `?autoplay` stripped, a one-shot notice in sessionStorage). Navigation frees the
  renderer, the GPU device, the frame loop, workers, audio and every listener at once; tearing the
  game down in place would need a dispose path through every system and lane. The server has saved
  the character before it sends `loggedOut`, so the client waits at most 2.5 s for the leave. Why:
  robust teardown with no leak risk; the cached bundle makes Continue as fast as before.
- **D-home-3 (run, 2026-10-15 05:20Z):** `GET /api/home` is public and shows display names only:
  per-body counts with up to 12 in-world names each (the names every player already sees above heads
  and in the Tab list; load-test bots excluded), the top 10 live characters by level, the top 10
  accounts by medal count (medals survive death, so an account between lives stays on that board),
  both for accounts with a chosen display name only and never banned ones, and the claimed Hall of
  Firsts plaques. No ids, emails, positions or room copies. Cached (online 3 s, board 60 s) and
  limited to 30 requests per address per minute (IPv6 per /64), keyed by `directRequestIp`, the
  helper `/api/play`'s per-address limits and IP bans use. Both boards read their top rows from
  indexes (migration 6: `character_rank`, and `medal_count` kept by triggers on `medal`), so a
  refresh costs well under a millisecond at 100,000 characters instead of ~120 ms of sorting each. There is no "hide me
  from the home page" setting yet; add one if players ask. Why: the owner asked for names "if
  privacy allows"; public names that are already public in the world, nothing more.
- **D-home-4 (run, 2026-10-15 05:20Z):** DataFast (6f) is optional on both sides. The client build
  injects DataFast's script into `index.html` only when `VITE_DATAFAST_WEBSITE_ID` and
  `VITE_DATAFAST_DOMAIN` are set (`vite.config.ts`, values validated), and uses the cookieless script
  (`script.cookieless.js`, no visitor cookies, so no cookie banner for DataFast; turn on
  "Cookieless / privacy mode" in the DataFast website settings to match; `VITE_DATAFAST_COOKIELESS=false`
  switches to the cookie script). The server reads realtime visitors (last 10 min) and all-time
  sessions with `DATAFAST_API_KEY` (a `df_` website key, server-only, never logged), cached ≥ 60 s,
  one request pair at a time, the last numbers kept on failure. Without it the home page shows our
  own online count and no visits; with it, "Online now: N · Total visits: M". Whenever the script is
  in the page a one-line note says so: "Cookieless analytics by DataFast", or that DataFast sets
  cookies when the cookie script was chosen. Why: the key stays secret, the page works tonight with or without the account.
- **D-home-5 (run, 2026-10-15 05:20Z):** share row (6e) on the home page and in the Esc menu: Share
  uses the Web Share sheet where there is one, else copies `https://firstlight.one4all.dev` with a
  toast; Email is a `mailto:` invite; "Follow on 𝕏" appears only when `VITE_X_HANDLE` is a valid
  handle (never guessed: it publishes under the owner's name); the eye hides the home page to show
  the backdrop. Screenshots stay on P (its own share dialog). Why: the owner's littleprince.dev bar,
  without inventing an account.
- **D-controls-1 (2026-10-15):** Voice chat and the radio are hidden in this build ("Voice chat: coming
  soon"), behind a flag on each side, not deleted. Server `FEATURE_VOICE=1` / client build
  `VITE_FEATURE_VOICE=1` bring them back (both, together). Off: no voice system (the voice and radio
  message types stay registered and answer `voice:denied {reason: "off"}`, so older tabs aren't
  dropped), no TURN credentials minted, the Exchange doesn't sell the radio, a radio can't be dropped
  and one carried into death goes with the old life instead of into the pile; the client has no V/B
  keys, no mic prompt, no voice pill, no voice tutorial tip (step ids unchanged; a saved voice tip is
  kept), no Voice volume or voice column, no voice column or mute in the Tab list, and an owned radio
  reads as an empty slot. The Esc menu shows one disabled "Voice chat: coming soon" line. Block and
  report (Tab list) and the phrase wheel stay. Why: the owner isn't sure about the legal side of live
  voice (risk-assessment §5: the terms page, a public complaints contact and a real legal check are
  still missing), and wants "character should just walk around and do basic" for this build.
- **D-controls-2 (2026-10-15):** No F-key bindings. Performance overlay `` ` `` (was F3), photo mode
  Shift+P (was F9; P alone stays the screenshot), admin console Shift+`` ` `` (was `` ` ``). The game
  no longer swallows F-keys (the browser keeps F5/F11/F12); it swallows `` ` `` and `'` while locked.
  `game/keys.ts` lists every binding and a test checks for F-keys and clashes. Why: on a Mac F1–F12
  are system keys (F3 is Mission Control) and the owner's Fn key belongs to another app.
- **D-controls-3 (2026-10-15):** The pause menu follows a state machine (`ui/pauseFlow.ts`), not every
  `pointerlockchange`. Esc in the menu (also Enter/Space, Resume, a click on the backdrop) goes back to
  the game: the menu closes, a "Click to look around" hint shows, and the next click on the world
  re-locks without reopening the menu. An unlock opens the menu only after it has lasted 150 ms, and a
  lock lost within 500 ms of being granted lands in the game with the hint instead of reopening the
  menu (the owner's blink: Chrome granted the lock and dropped it a few frames later, and the old menu
  mirrored both changes). Refused lock requests (no gesture, Chrome's ~1 s block after an Esc) show the
  hint. Esc in a panel closes it and asks for the pointer back (the panel freed it itself, so Chrome
  allows it without a click). Play still goes fullscreen, now with Keyboard Lock for Esc where it
  exists (Chromium): a short Esc reaches the game (menu, then straight back in without a click) instead
  of dropping out of fullscreen, and holding Esc leaves fullscreen; the menu has a Full screen button.
  The cost: an Esc pressed within 500 ms of clicking into the game shows the hint rather than the
  menu (a second Esc opens it). Why: Esc alone can't re-lock the pointer (it isn't a user gesture),
  and Esc dropping fullscreen gave the owner a full-screen jump on every pause.
- **D-map-1 (map lane, 2026-10-15):** one north for the whole client: the D38 pole frame, toward
  the body's +Z pole (`social/compassMath.ts` `northAt`/`eastAt`, the same as `places.tangentFrame`
  wherever that frame is taken from +Z). The compass used to point north at the +Y pole, where
  Portus sits: at the plaza it fell back to −Z and around it pointed back at the centre, so facing
  the castle (town north) it read S while the map drew the castle up — the owner's "the map is
  inverted". The map and the minimap take north from the same functions, and tests pin "a point due
  east draws right of you, north up" and "every target sits at its compass bearing". Why: the town,
  the places' east/north offsets and the map already used +Z; a north at the hub's own pole is
  undefined exactly where every player starts.
- **D-map-2 (map lane, 2026-10-15):** the map and the minimap draw the ground from one colour atlas
  per body (six cube faces, ~0.75 m texels on Portus, 2–3 m on the planets), baked once per arrival
  in a worker (`world/mapAtlas.worker.ts`, the face under you first) from the shared height function
  and the terrain palette, hill-shaded from the north-west; Portus adds its town plan from a 0.5 m
  raster of the shared layout. The worker also renders the views (the map's globe, the minimap's
  north-up tile around you, refreshed after a quarter of its span) and hands back bitmaps, so the
  main thread only draws images and markers: the minimap is one canvas, ~0.1–0.2 ms a frame (tile
  swaps included, p99 0.3 ms), and Medium held 60 fps with it on and off in a headless WebGPU A/B.
  Why: the old map re-sampled terrain on the main thread per view (22k samples, 72-res while
  dragging); a per-frame minimap couldn't afford that.
- **D-map-3 (map lane, 2026-10-15):** the waypoint is client-only, one per body in localStorage
  (`fl.waypoint.<body>`), dropped by clicking the map (or F over it), cleared by right-click, the
  map's button or arriving within 8 m. It shows on the map, the minimap (pinned to the rim when far),
  the compass (magenta diamond with its distance) and in the world as an unfogged magenta pillar that
  widens with distance (normal blending: additive vanished against daylight sky). Clicking a pad still
  fast-travels when you stand on one; otherwise it sets the waypoint there. On the map, unnamed pads
  read "Pad N" (shared `padName` says "Waypoint N", which the server's pad toasts still use). Why:
  the owner wants "a dot where to go"; sharing it with the party can come later over the party channel.
- **D-map-4 (map lane, 2026-10-15):** the minimap is the first child of the HUD's right column (top
  right; the mission tracker and toasts flow below it), round, turning with the camera by default
  (settings: Minimap, Turn the minimap with the camera; the map's North up / Heading up is
  remembered too). Twice a second it measures the tutorial panel, the player card, the hotbar and
  the save card (the `calloutPlace` idea) and shrinks, down to 110 px, then hides rather than overlap
  them. It shows 60 m around you on Portus and 110 m on the planets: NPCs (hostile or aggroed red,
  bosses ringed, wildlife cream), pads, portals, the guide, mission stars, party and the waypoint.
  Why: top right is the one corner nothing else owns at play time.
- **D-combat-1 (2026-10-15 overnight):** a ranged shot's origin slides along the aim ray to the
  point nearest the shooter's head before the 7 m `ORIGIN_SLACK` check (`aimOrigin`, combat.ts;
  training shots too). The client sends the camera position, and the mouse wheel zooms the camera
  out to 9 m: past ~7 m every Hexquill and carbine shot was refused as "origin", silently (a likely
  cause of the owner's "weapons don't work outside"). A line that never comes near the head is still
  refused. Melee refusals now answer `denied` like fire, and the client shows a notice for each
  attack refusal (safe zone, arrival protection, overheat, reload, swimming, saddle). Why: the aim
  line is what counts; where along it the camera sits is a view setting, not a cheat.
- **D-combat-2 (2026-10-15 overnight):** the dodge-roll keeps C (SPEC §4.4, D1; S stays the back
  step, no double-tap). It starts on the frame C is read, as before, plus: content §0's 100 ms input
  buffer (a press that early rolls when the cooldown ends or on touchdown; an earlier press is
  dropped, never queued into a late roll), 0.12 s of ground grace after stepping off an edge (not
  after a jump), the body turned to the roll at once, and the clip cut from the lean (frame 6, not
  the crouch at 2) with a 0.05 s blend. Keys pressed behind a loading screen are dropped. Why: the
  owner's "it takes a second before it rolls": measured headless, the roll pose showed 75–150 ms
  after the key (the clip stood up first), presses in the cooldown's last moment or just before
  landing were lost, and a C pressed while travelling rolled on arrival. Now 25–75 ms.
- **D-controls-4 (2026-10-15):** Keys work in the "Click to look around" state. Panel and world keys
  (M, I, J, T, E, 1–4, R, H) are gated on `Input.inPlay` (pointer locked, or free with the hint) instead
  of the pointer lock, so a refused or lost lock, or Esc → Esc, never dead-keys them; they stay off
  while the pause menu, a panel or a notice is up. Movement (WASD, Space, C, Shift) works there too, as
  it did; mouse-look and attacks wait for the click that locks the pointer, and so does the phrase
  wheel (G), which is aimed with the mouse. Tab, `` ` ``, Shift+P and P already worked. Behind a
  loading screen (first arrival, travel, rejoin, re-warm) these keys and Tab/P wait for the hand-over
  (`Input.suspendedWhile`, set by Game), and whenever the pointer isn't locked a guard, scope or charge
  in progress is cancelled (no heavy on release or on the next lock). Why: Codex's production smoke
  test found M dead in that state, and real Chrome lands there after a refused lock.
- **D-save-1 (2026-10-15):** saving progress (HANDOFF 5b/5c, the owner's final word: guest play kept,
  email only to save). No card ever opens by itself: a guest gets a "Progress not saved · Esc → Save
  progress" toast once per tab session after the first level-up to 2+ (held while the tutorial, a
  menu or the death screen is up), plus Save progress in the Esc menu, on the death screen and on the home
  page (logging out lands there). The save card is modal and opens only with the mouse free;
  saved accounts, `?devguest` tokens and `?offline`/`?bench` runs never see any of it. The landing's
  "Sign in with email" link is a Sign in button. The level-2 rule for new addresses (D34) stays: below
  it the Esc row is disabled and the card says "Play a little first" (the tutorial pays level 2).
  Mail failures get their own answers: provider quota → `SAVING_BUSY` (503), a recipient Resend
  rejects (422) → `EMAIL_REJECTED` (400), anything else (no key, unverified domain 403, bad key,
  network) → `SAVING_UNAVAILABLE` (503). The last player-initiated send's failure holds for 10 min
  (`MailHealth`); meanwhile public sign-in requests all get the same `SAVING_UNAVAILABLE`/`SAVING_BUSY`
  (address-independent, so D34's no-enumeration holds), and `GET /api/account/save-status` reports it
  so the cards say so before the player types. Background sends to saved addresses never change it.
  `/api/account/me` gains `saveReady`, and its `character.starter` is now the starter index (as in
  PlayerState), not the stored id: a second browser stores it as `fl.starter`. The account cards mount
  on `<body>` (the landing's z 20 hid cards inside `#ui`). Why: the old level-2 card popped up mid-play
  and couldn't be clicked while the pointer was locked, the landing's sign-in card was invisible, and
  with Resend's domain unverified every save ended at a "Check your email" that never came.
- **D-save-2 (2026-10-15):** the OTP day splits into two independent pools: public sends (sign-ins
  with no session that may save) use `OTP_PUBLIC_SHARE` of `OTP_DAILY_BUDGET` (600 of 1,000), saving
  sends use the rest (400), and neither counts the other; a refused saving send says `saving`. Before,
  saving shared one global cap with public sends, which only reach saved addresses, so near the cap a
  level-2 player could probe an address publicly and read "sent" vs `SAVING_BUSY` on their own send
  (Codex review). Supersedes D34's "saving keeps the rest" (it could use idle public slots). Why: no
  enumeration oracle across paths; easy to retune the share.
- **D-combat-3 (2026-10-15):** shots aim at what the crosshair is on: the server's aim point is the
  first thing along the camera ray including actors (rewound, as the player saw them), aimed at
  through the actor's middle, for projectiles and hitscan alike; projectiles search as far as they
  fly (range × 1.2). The dodge cooldown counts wall-clock time (the server's 1.2 s), not the 50 ms
  clamped simulation step. Why: e2e J3.4 missed a Hopbit 40 times: projectiles aimed at the ground
  or sky behind it, and with the camera over the right shoulder the head-to-there line passed
  0.4–0.6 m from the creature's middle, its whole radius. And on a slow frame rate the clamped step
  stretched the 1.2 s cooldown (2.4 s of real time at 10 fps), dropping presses timed by the clock.
- **D-e2e-1 (overnight run, 2026-10-15):** Playwright 1.64.0 journeys are the repeatable browser suite
  (no longer only a fallback for Codex) and Codex is the exploratory beta tester. The journeys
  (`apps/client/e2e`, J1–J7 from HANDOFF 6i) play as a new player, headless and muted (both flags
  checked through CDP before a page loads), on WebGL2 (Playwright Chromium, `?webgl`) and WebGPU
  (installed Chrome, `--enable-unsafe-webgpu`; it works headless on the M1). They read state through
  a test hook, `window.__fl`, that exists only with `?e2e` (a separate chunk; without it nothing loads)
  and drive the game with real mouse and keys; two documented exceptions: Esc while the pointer is
  locked (headless Chrome delivers the key instead of releasing the lock, so the hook does what
  desktop Chrome does) and placement on a planet (local dev admin guests, `dev:<id>:<name>:admin`, plus
  the admin `teleport`/`heal`/`npc list` commands). They're written against the selector contract and
  the handoff's behaviour, so they fail until each lane lands; `apps/client/e2e/gates.json` lists the
  ones that must pass before a deploy (`pnpm e2e:gate`). The local stack serves a production build
  (`vite preview`), so load times and frame times aren't the dev server's. Codex plays 10–15 minutes
  after each deploy against `docs/tests/player-expectations.md`. Why: the owner found the game had no
  creeps outside the castle, a reversed-feeling safe zone and no minimap while every test passed;
  the tests checked pieces against the spec and nothing played the game.
- **D-stalls-1 (2026-10-15 15:15Z):** J1.2's WebGL "stall cluster after arrival" was the harness, not
  the game: the cursor left on "Play as" made lock()'s 1 px nudge a ~476 px move under pointer lock,
  a 60° turn onto the Hollowmere portal, and the walk travelled (loading screen plus a 0.7–3.2 s WebGL
  warm-up frame) in about half the runs; under a busy GPU the blink probe's main-thread readback added
  60–200 ms frames of its own. The harness parks the cursor before the game locks and lock() keeps the
  heading; the probe reads back in a worker and ignores luma jumps while the camera turns; J1.2 is
  gated on WebGL too. From the hand-over through the walk, WebGL Portus frames are 16.6–16.8 ms with
  no shader builds. Why: a journey must measure the game, and a deploy gate that fails on its own
  measurement trains people to ignore it.
- **D-travel-1 (2026-10-15 16:00Z):** Travel warm-up: compile in the scene pass's render context
  (render/compilePass.ts touches three r186's private `_renderContexts.get` for one synchronous call,
  falling back to plain `compileAsync` if it isn't there), add shadow casters a few predicted builds
  per frame, and share vegetation shaders across bodies (palette in render-group uniforms). J1.3 (a
  portal walk to Arcadia: no frame over 500 ms, no builds after the warm-up) is gated on both
  renderers. Why: the WebGL loading screen froze for 0.7–3.3 s on every first travel (one frame
  compiling everything compileAsync had built for the wrong context); three's fix (#34681) isn't
  upstream, and three is pinned (SPEC §3), so a version bump must re-check this file.
- **D-evade-1 (2026-10-15):** creeps give up only on targets they can't reach. "Out of reach" is
  the target standing inside a safe zone (a pad's ring, the Portus town), off the creep's medium or
  perched above its melee (D36, content.md "Leash") — no longer the 3 m band outside a ring.
  Chasing a target who stands outside every zone, a creep may come right up to a zone's edge (0.3 m
  plus its radius), and leaps and charges may land there; wandering and going home it still keeps the
  3 m margin, and one a chase left inside it walks about in it and out. Give-ups (5 s out of reach,
  5 s walled off by a structure, leash, lost sight) still send it home invulnerable to heal, and a
  target that is truly out of reach (a combat-tagged shooter inside a ring) still makes it give up at
  once when it wakes again (F12 SF9: no pad cheese). Why: e2e logging on Arcadia showed new players
  standing ~1.8 m outside Dawnpad's ring land 19–24 carbine hits on a 22 HP Hopbit: it could never
  get within reach (it kept 3 m off the ring), gave up after 5 s, healed to full, and from then on
  every shot woke it into giving up again — "my hits don't work". Tested on Arcadia, Meridian and a
  Hollowmere pad, on the real server path, and against the pad shooter.
- **D-admin-1 (2026-10-15):** admin mode for the owner's testing, admin accounts only. Esc → Admin
  opens a panel: Fly (Space up, C down; no gravity, no fall damage; C doesn't dodge while flying;
  not Ctrl, since Ctrl+W closes the tab, D1), God mode (no damage, full health; who the admin can
  hurt is unchanged, so safe zones still protect others), Speed ×2 (run, sprint, swim, fly), Max
  level, Every item (one of each usable item at the best tier for the level, in the 20 slots), an
  armoury (any item at any tier into the hand; cosmetics into the backpack and worn), and Back to
  normal (switches off; level, items and worn cosmetics as before, kept with the character across
  reconnects). The server decides: the `admin` message is dropped for non-admins and the switches
  only count for admin identities (`adminSwitch`); flying is paid from a 12 m/s 3D allowance with no
  ballistic envelope, Speed ×2 doubles the refill and the bank. A badge on the player card says
  what's on. The one-time claim (`/admin/claim`, a form posting `ADMIN_CLAIM_TOKEN`) now accepts a
  guest account too (admins are never pruned as guests). Non-admin movement rules are unchanged, so
  no protocol bump. Why: the owner wants to inspect the game fast and can't sign in by email yet.
- **D-admin-2 (2026-10-15):** test state is never canonical (Codex security review of D-admin-1).
  Any admin-mode command starts a test session that keeps the character as it was; saves, account
  merges, the leaderboard and analytics only ever see that one (`canonicalChar`), never the boosted
  live one, and nothing is persisted for a later "back to normal". Nothing leaves a session: no
  drops, pickups or piles, no damage to other players, no medals, egg credit or Hall of Firsts, and
  a boss fight a tester hit counts as assisted. It ends with Back to normal, leaving the world
  (travel, closing the game, another window, a merge, a kick), dying (no death and no pile: the real
  character comes back at full health) or losing admin, which the server checks against the account
  on every admin command and every 2 s. The claim is POST only, from the game's origin (through the
  proxy when an origin secret is set), limited to 5 tries per client IP per 10 minutes and 30 an
  hour overall before any comparison, and a token under 32 random bytes switches it off. Why: admin
  powers must not leak into the economy, the boards or other players, and a revoked admin must lose
  them while connected.
- **D-admin-3 (2026-10-15):** the test switches work only in a private sandbox (Codex round 2 on
  D-admin-2: per-system guards kept missing paths). The first switch or test action moves the admin
  into a sandbox: its own BodyRoom copy of the body (same planet, its own NPCs), joinable only by
  that admin while an admin, flagged `sandbox`. Entering needs the real character alive and out of
  a fight; it is saved and leaves the world (a handoff, no linger). Inside, nothing is saved, and
  that is enforced in one place: everything a sandbox room runs (hooks, messages, tick, its timers,
  any method another room calls on it) runs in an AsyncLocalStorage scope; there every process-wide
  store and bus (characters, piles, account progress, copy state, the one-actor hub, pile/NPC/Hall
  events, account timers) resolves to the sandbox's own memory copy, and game.db's single entry
  point `stmt()` turns every write into a no-op. The sandbox is socially offline (no presence,
  parties, blocks, reports, moderation, announcements, analytics). Back to normal is leaving it and
  joining the real world as the real character from the database, on its own body; travel between
  bodies stays in the sandbox; joining the real world anywhere, a merge, a restart or losing admin
  closes it (rights are asked of the account before every privileged message, the 2 s recheck is
  only for the passive switches). The HUD says "SANDBOX — nothing here is saved". Supersedes
  D-admin-2's test sessions (its claim hardening stays). Why: one boundary that every writer goes
  through, instead of a guard in each system; other players can't be in the room, so PvP, heals and
  projectiles can't leak, and tests compare the whole of game.db before and after a sandbox.
  Codex round 3: each sandbox is a generation (`Sandbox.id`); rooms, seats and reconnects belong to
  one and are refused once it closes or is replaced, and matchmaking only reuses the open
  generation's rooms. Caches beside the store don't change from inside a sandbox either: there is no
  voice system there (no mutes, relays or TURN credentials), and the moderation module and the
  social store refuse a sandbox's writes before touching their maps. Kicks and bans reach a sandbox
  body through the sandbox registry (it has no presence) and close the sandbox. Sandboxes aren't the
  public world: not in the online count, the home page or /stats, and they take none of the public
  capacity; at most 8 are open at once ("sandboxes full"). Only inbound server notices cross the other
  way: announcements (and "updating" before a restart) still reach a sandbox, so the admin sees
  them; nothing a sandbox does reaches the real world.
- **D-solid-1 (run, 2026-10-15):** the natural props are solid. Tree trunks (oak, pine, dead tree,
  blossom), boulders, spires and rocks at scale ≥ 0.85 block movement on the client and the server
  as upright cylinders (radius from PROP_DEFS × scale, a little narrower for the round ones;
  colliders stop at 5 m, above any top a player can reach). They come from the same deterministic
  placement the client draws (`solidChunkProps` is exactly the solid subset of `chunkProps`), built
  lazily per terrain chunk and cached per body (`planet/natureSolids.ts`); queries round a point are
  allocation-free once its chunks are built, the server builds the chunks out to where creeps are
  awake round each player (270 m) ahead, within 2 ms a tick (`world/natureWarm.ts`; lazy builds in
  NPC steering had cost a p95 tick of 12.8 ms on Hollowmere's 40-player bench, 0.7 ms after), and the
  client builds the arrival's chunks behind the loading screen, then one a frame. Counts:
  Portus 1,595 (1,363 blossom trees, 232 rocks), Arcadia 24,950 (18,430 oaks, 4,141 pines, 550
  boulders, 1,829 rocks), Hollowmere 34,794 (21,689 dead trees, 8,737 oaks, 792 boulders, 3,576
  rocks), Meridian 13,758 (2,040 spires, 4,011 boulders, 7,707 rocks). Walk-through on purpose:
  bushes, ferns, flowers, mushrooms, reeds, scrub and small rocks (no snagging), NPCs and other
  players (no body-blocking), the mission guides (people, with a staff; no stand), and the Easter-egg
  props (a solid shape could wall off an egg's trigger: E6's well has to be entered). Already solid
  before: the Portus town's 307 structure solids (stalls, wells, lamp posts, signposts, crates,
  barrels, benches, fences, trees, the wagon), the outposts and waystones (46 / 50 / 62 solids) and
  the breakables while intact (220 / 166 / 256: fences, crates, barrels, camp walls, pillars,
  statues, cover); new: Juno's counter at the Portus Exchange (a structure solid like the Hall
  board's stand). The server's movement checks (footing, crossing), placement (`placeBody`: saves,
  teleports, the spawn ring) and NPC steering (NPCs up to 1.2 m wide follow round them, leaps land
  clear, a strike or leap a trunk would stop isn't made: they step round, and a trunk that wedges
  them counts as walling them off) use them; combat doesn't (shots and sight pass between trunks as
  before). On a slope a solid reaches down to the lowest ground round it (no gap under its downhill
  edge), and the client keeps the feet on the ground through each frame's substeps and clears them
  of the solids after its ground snap (Codex review). The camera stops
  short of boulders and spires (not trunks). Walking dead-centre into a trunk stops you, as anywhere;
  off-centre you slide round it. `PROTOCOL_VERSION` 5 (an older client walks through trees and
  would be corrected at each one): deploy the client first, then the server. Why: the owner, "a lot
  of elements walk through … if you run into them they have to be physical elements".
- **D-solid-2 (run, 2026-10-15):** chasing, ground creeps wade as deep as a player can stand
  (`SWIM_DEPTH`, 1.2 m) instead of 0.6 m; calm (wandering, going home) they keep to 0.6 m, and one
  already deeper may move about and out. A player knee-deep in a lake was out of every ground creep's
  reach: it gave up, ran home healed, and each later shot made it give up again at once (the
  pad-shooter rule), so it could never be killed (e2e J3.4 after a back-off into a lake: 70 hits, no
  kill). Only a swimmer (who can't shoot) is out of reach now. The Arcadia jetty's end (over
  knee-deep water) can be reached from the water beside it.
- **D-chars-1 (run, 2026-10-15 07:10 CDT):** a fifth starter, the fire ninja "Hinoko" (owner, HANDOFF
  6h), is appended to `STARTERS` (id `ninja`, starter index 4, default palette Ember) with the Ember
  Kunai (ranged, 3 tiers) and its alt, the Ember Seal: hold RMB 0.4 s (server-timed `charge`), release
  to cast a fireball (direct + splash + burn, heavy destruction, 8/7.5/7 s cooldown by tier). The seal
  is a hidden weapon def (`ember_seal`, `hidden: true`): never sold, never fired directly, reached only
  through the kunai's `special`. Starter clamps follow `STARTERS.length`. The kunai joins the weapon
  drop table like the other starter weapons (16 families). Why: the owner asked for a
  ninja with a fireball technique; a hidden def reuses the projectile, splash, burn and VFX paths
  instead of a new delivery type, and old clients only see an unknown starter or weapon index.
- **D-chars-2 (run, 2026-10-15 07:10 CDT):** the starters are rebuilt as sculpted 3D characters by
  `tools/blender/chars3d` (signed-distance sculpts meshed with OpenVDB, decimated per part, heat-
  weighted on the unchanged UAL rig, textured from the sculpt in numpy). Heads are 1.1–1.15× life size;
  each starter ships a 1024² albedo (alpha = 1 − painted accent mask) and a 1024² tangent normal map as
  WebP, with a 512² set on Low; the avatar toon material gains the normal map (normalScale (1, −1) for
  glTF UVs). Head and face sockets move per starter and scale hats and masks. The 2D portraits and the
  SVG hero figures are replaced by renders of these models. Why: the owner found the 2D art
  "hilarious" and expected real 3D characters at the littleprince.dev level; one rig keeps every clip.
- **D-chars-3 (run, 2026-10-15 22:35 CDT):** Kappa and Unit 7 each get a second look, the Astra
  design-round models (owner round 2: "let's add them both"), as `STARTER_LOOKS` in shared content
  (append-only per starter; look 0 is the original). The look is chosen with the starter on the pick
  screen (first play and rebirth: `/api/play` and `respawn` take an optional `look`) and a living
  character can switch it from the pause menu (`look` message, 2/s, refused for a look the starter
  doesn't have). It is cosmetic only. It is stored in the character's inventory record (no
  migration; older rows read as 0), sent as an appended `PlayerState.look` (older clients ignore it and
  draw the original), and shown on /api/me and the leaderboard. No protocol bump: nothing about
  movement or collision changes. The B models keep their designed proportions on the shared skeleton:
  joints are fitted to each body, the arm bones bind rotated onto the hanging arms while the joint
  nodes rest in the UAL T-pose frames (so every clip's rotations mean the same), and the client
  rescales only the pelvis track to their leg length and quickens their steps
  (`tools/blender/chars3d/rig_astra.py`, `render/avatars/assets.ts`). Why: the owner wants both looks
  for these two; retargeting by shared frames keeps one clip set and costs one track per clip.
  Codex round 2: the pause-menu switch shows the server's look (a request is pending, controls off,
  spaced to the 2/s cap, given up after 1.5 s), and the second looks still load up front with the
  others: each look's materials are their own shader builds (a look fetched on first sight compiled
  14 in play), so the warm-up stands all 42 look × palette pairs (with the kunai now among the held
  items, and Sunbrand's flame drawn in one pass); `?avatars&warmcheck` measured 0 builds after the
  warm-up on WebGPU and WebGL2. They share one flat 4×4 normal map instead of two 1024² files.
- **D-shops-1 (run, 2026-10-15 21:40Z):** a shop in every safe zone (owner, round 2): the Portus
  Exchange plus a trader inside each planet's arrival outpost (Dawnpad Trading Post, Lanternfall
  Stall, Waystation Supply). `packages/shared/src/content/shops.ts` `SHOP_SPOTS` holds each spot's
  world position and till radius (6 m along the ground, 4 m up or down); the keepers in
  `content/world.ts` stand at those positions (Juno Vale included, still within 1 cm of the town's
  market spot), so whoever edits a spot moves its keeper. The planet spots are placeholders beside
  pad 0 (east −4.5 m, north −3 m, the guide's mirror image, inside the 12 m safe ring and clear of the
  outpost's solids); the outposts lane places the stalls and edits those numbers. The server trades
  only inside a spot's radius on that body; tests check every till is safe all the way round.
  Why: one list of shops both sides read, easy to move.
- **D-shops-2 (run, 2026-10-15 21:40Z):** the shop lists every item in the game, and what you can't
  use or afford yet is shown locked with the reason (owner: "I want people to see exactly what is
  accessible there"). Buying now needs the item's level as well as the coins: the server refuses
  `level` like `coins` (shared `buyBlock`), replacing the old "anyone can buy anything, whether you
  can use it is your business". Loot no shop sells (drop-only cosmetics, trophies) shows where it
  comes from and what the shop pays for it; Easter-egg rewards show only as a count ("12 secret
  rewards"), never by name; items switched off in a build (the radio with voice off, the whistle
  with horses off, the M11 extras with their flag off) stay out. Why: the owner's request, and a
  locked row the till would sell anyway would be a lie.
- **D-shops-3 (run, 2026-10-15 22:30Z, Codex review):** trading needs the player protected right
  now (`BodyRoom.safeNow`), not just standing at a till: a pad ring protects only once out of combat,
  so a combat-tagged player who ran into an outpost can't buy or sell while still damageable. The
  till refuses with reason `combat` and "Catch your breath first: no trading for a few seconds after
  a fight". The Portus town protects everyone inside at once (D-zones-3), so Juno is unaffected.
  Why: no shopping for tonics mid-fight from inside a ring that doesn't protect you yet.
- **D-home-6 (run, 2026-10-16):** the public boards show only real people (owner: "don't add fake
  people … make sure the leaderboard actually represents actual people"). Accounts our own automation
  made are **test accounts**: a row in `test_account` (migration 7; a side table rather than an
  `is_test` column so the migration stays idempotent) is the flag, with its source (`tool`, `link`,
  or the backfill's id). They play like anyone, but the leaderboard (levels, medals), the Hall of
  Firsts (in Portus and on the home page), "online now" and the worlds' player counts, `/api/home`,
  `/api/online` and every `/stats` figure leave them out; `/stats` counts them apart. A plaque held
  only by a test account is free for a real player's find (the claim takes it over); test accounts
  never engrave. **Flagging:** the server flags a guest whose request carries our `LOADTEST_SECRET`
  in `x-loadtest-secret` (`/api/play`, `/api/account/*`): only guests (never a saved account), only
  with the right secret (timing-safe), nothing without `LOADTEST_SECRET` on the server; a player
  already in the world drops out of public counts at once. A flagged guest that saves into an
  account created by that same sign-in stays flagged; an existing account never becomes one, and
  then the guest's play sessions and Hall claims stay with the guest's id instead of moving over. `pnpm e2e:prod` sends it for every guest (read from `~/.config/firstlight/.env`, never
  printed, refused without it), and production test runs must use it or send the header themselves
  (`docs/tests/player-expectations.md`, `apps/client/e2e/README.md`). **Backfill:** one-off at boot
  (recorded in `data_migration`, so it runs once, logging how many it flagged): exactly the 13
  automation display names the lead found in production's game.db (case-sensitive, guests only):
  ChromeTester, SmokeGuest42, SmokeTest, TownSmoke, TutorialRun, TutorialRun2–4, BugScout_5817,
  BlinkProbe14, Smoke2Guest, Smoke2Retry, SmokeThree. Never "ros" (the owner's character). Nothing is
  deleted. Why: the owner's request, with a flag only our tools can set.
- **D-b2-1 (buildings-2, 2026-10-15):** every planet's arrival outpost is walled: a ring of wall
  round pad 0 (Arcadia 32 m, Hollowmere 42 m, Meridian 48 m to the wall's centre line) with three
  gates each (`OUTPOSTS[body].wall`), closed but for the gates: over water and shallows the ring
  runs on as a lower sea wall from the lake bed (top 2.4 m over the water or the shore), so nobody
  walks, wades or swims in round a gate (Codex review: Meridian's shallows at 49–62° were open).
  Inside the ring is a safe zone that protects at once, like the Portus town (D-zones-3): no combat
  tag, no damage in or out; outside is wild. Pad 0's 12 m ring folds into it (no ring drawn; the
  zone still reports the ring index, so pad discovery and fast travel keep their rule); the other
  pads keep their rings. The border is drawn across the gate passages; the compass and the zone
  label ("Dawnpad outpost") use the gates. NPC groups start outside with the NPC margin (plus a
  hostile's wander room) to spare; the arrival herds and packs move out past the wall. Arcadia's
  farmstead (barn, windmill, haystacks) stays outside, in the fields, so the outposts' chase and
  sight tests still have a barn out in the open. Pad 0's cover breakables now stand inside a zone
  where nobody fires: they stay in the pinned list and just don't get broken there. Perches inside
  the walls are tolerated (nobody fights there); the wall itself is no perch. `PROTOCOL_VERSION` 5
  (new colliders and a wider protected zone the server enforces). Why: the owner wants the arrival
  outposts "walled in, so there's clear separation" like the Portus castle.
- **D-b2-2 (buildings-2, 2026-10-15):** both portal gates, on different planets: the Opus gate A
  (floating arch, destination globe) stands in Portus' three portal courts and on Meridian's pad;
  Astra's pale stone arch (gate B) on Arcadia's and Hollowmere's, scaled ×1.49 so the game's 2.2 m
  ring clears its piers. The game fills gate A's opening with a swirling arched membrane (TSL) instead
  of the ring and disc (the ring comes back on Meridian if the outpost models aren't drawn); gate B
  keeps the ring. Portal positions and the entry test are unchanged. Gate A's dais is a low
  threshold (0.06 m, then 0.14 m) with no collider: the shared collider steps feet onto a top only
  with the centre already over it, so the design round's 0.21/0.41 m steps stopped players walking in
  (browser check). Why: the owner picked both "on
  different planets"; gate A's sci-fi arch suits Portus' hub and Meridian, gate B's stone the farm and
  the fen.
- **D-b2-3 (buildings-2, 2026-10-15):** a shop stall inside every outpost's walls, facing the pad
  (Arcadia south-west by the shrine path, Hollowmere south, Meridian west in front of Waystation
  Nine); `OUTPOSTS[body].shop.at` is the keeper's spot behind the counter, and `SHOP_SPOTS`
  (content/shops.ts, D-shops-1) hold the keepers' world positions there. Portus keeps Juno's stall.
  The walls protect at once (D-b2-1), so a fighter who runs in to a planet's till trades at once, as
  at Juno's (D-shops-3's refusal now only matters where a zone protects out of combat only). Why: the
  owner wants a shop in every safe zone.
- **D-b2-4 (buildings-2, 2026-10-15):** Waystation Nine (Opus) replaces Meridian's courier depot, on
  the flattest ground west of the pad (0.55 m across its 17 × 13 m plinth); the stilt shelter
  (Astra) replaces Hollowmere's ferry shed by the pond; the Opus market house replaces Portus' four
  houses on the same plots with the same colliders (a 0.4 m smaller footprint so the counters and
  steps stay inside), LOD1 without the small parts. Why: the owner's picks, without moving anything
  the server or the tests rely on.
- **D-b2-5 (buildings-2, 2026-10-15):** round-2 pieces ship as vertex colour over five `OK_*` slots
  (white layer) with ambient occlusion, a little grime and noise baked into the colours; glow slots
  use the town material's glow mode, glass lights up at night. Why: the town material has no
  environment map, so unbaked flat colours read flat in the browser; baking keeps the pieces in the
  existing two-draw town and outpost meshes.
- **D-chars-4 (run, 2026-10-16 04:00 CDT):** the horse's stirrups fit each rider's legs. horse.glb gains
  two stirrup bones (the treads and the straps' lower ends ride them, the straps' tops stay on the
  Torso); the client measures where each look's soles rest in the ride pose (between ankle and ball, at
  the ball's sole height) and moves a horse's stirrups by the difference between its rider's look and
  that starter's original look (`AvatarView.stirrupFit`, `HorseView.setStirrupFit`). The originals keep
  the stirrups where they were made; Kappa · Wayfarer's rise 19 cm and Unit 7 · Scout's 16 cm (and
  5 cm out). Kappa · Wayfarer's hands get webbing between fanned fingers instead of the flat card that
  read as a dark plate. Why: the owner's polish list; moving two bones costs nothing per frame and no
  shader build (`?horses&looks&warmcheck` and `?avatars&warmcheck`: 0 builds after warm-up on WebGPU
  and WebGL2).
- **D-view-1 (2026-10-16):** trees, rocks, procedural props and breakables between the camera and the
  player dissolve with a screen-door dither (render/occluderFade.ts): one shared maskNode in their
  materials, driven by render-group uniforms written each frame (a soft cone from the camera to the
  drawn avatar's chest bone, in the saddle too, plus a narrow one along the aim, only fragments
  nearer to the camera than the chest; Codex review: a depth along the chest direction let the aim
  cone reach far past a camera pulled in by a wall); shadows keep the full
  shape (maskShadowNode). No transparency, so no sorting, and no extra shader variant. Off in photo
  mode and the bench; `?nofade` for A/B. Why: the camera doesn't stop at trunks (D-solid-1), and
  Codex's check found trunks hiding the avatar and the crosshair.
- **D-view-2 (2026-10-16):** no render change for the "Hollowmere WebGL dip" (Codex: 52.1 fps, p95 50
  ms): uncapped, that view renders in 3.9 ms; the dips are ~0.4 s runs of 33/50 ms frames, and a
  page clearing an empty WebGL canvas in another browser stalled at the same wall-clock moments
  (within 4–37 ms, 3 of 3). That strongly suggests Chrome/GPU present stalls on the machine rather
  than the game's own work, though it doesn't fully rule out the game adding to the contention.
  Evidence: docs/research/2026-10-16-hollowmere-webgl-dip.md. Frame-time gates should read
  runs of long frames with that in mind (a control page, or a rerun). Why: cutting bloom mips or
  shadow updates would cost visible quality for stalls the evidence doesn't tie to the game.
- **D-home-7 (2026-10-16):** DataFast is live with the standard script exactly as DataFast issued it (site id `dfid_NA56rn0p8nPJYi59xnBYW`, `script.js`, so the home page's note says DataFast sets cookies). An inline guard placed before it sets DataFast's own opt-out flag (`localStorage.datafast_ignore`) for automated browsers (`navigator.webdriver`) and test URLs (`?e2e`, `?bench`, `?offline`), and the Playwright fixtures set the same flag, so journeys and smoke runs never count as visits. Why: Grok Bot set up the site for the owner, and test traffic shouldn't pollute the analytics.
- **D-ui-1 (2026-10-18):** no live backdrop blur in the UI by default (#20, spec #17). Every surface that
  blurred what was behind it (pause scrim, How to play and the menu's panels, the share row, HUD holo
  panels, home cards, the loader's tip, legacy `.fl-overlay` backdrops) now uses a flat translucent fill:
  the Low tier's tokens (`--hud-scrim`, `--panel-bg`, the .88 scrim), which become the defaults in
  `ui/styles/tokens.css`, so the two looks can't drift; `*-blur` tokens default to `none`. `?blur=1`
  (`fl-blur` on `<html>`, `ui/look.ts`) restores the old blurred values exactly for A/B recordings; Low
  stays flat either way. The low-health vignette and the death drain keep their full-screen grayscale
  backdrop filters (revisit only if drops show up there). `styles/flatLook.test.ts` fails on any new
  backdrop blur outside the `?blur=1` block. The HUD (every `.fl-hud` / `data-hud` root, the tutorial
  panel included) is hidden (`visibility: hidden`, `body.fl-paused`) while the pause menu or its Settings
  is open, also with `?blur=1`, so an A/B recording differs only in the blur. Why: in the owner's
  recording every layer drop had the same shape: the presented frame stopped at the first blurred
  see-through panel and every layer drawn after it was missing for 1–4 frames (menu 72.2–79.3 s, loader
  3.9–5.1 s, the idle home page at 0.8 s and 1.9 s), most likely Chrome's macOS compositor; removing every
  backdrop pass removes that boundary. Related: D-view-1, D-view-2, D-controls-1..4 (the pause flow).
- **D-home-8 (2026-10-18):** the home page leaves the page while the loading screen is up (#21, spec
  #17). Play shows the loader, and two frames later (so the loader has been drawn over it first, no
  frame shows neither) `home/landing.ts` sets `#landing` to `display: none` and `inert`; `home.ts`
  stops its 20 s poll. The way back from a failed load ("Back to the home page", `main.ts`
  `backToLanding`) shows it again first, then hides the loader; `home.ts` fetches `/api/home` and the
  account at once and resumes polling; while it is up, `body.fl-home-up` hides `#ui`, which comes after
  the page (`.fl-home` is z 0) and would otherwise paint the half-started game's HUD over it. A logout
  reloads the page (`home/leave.ts`), so it starts fresh.
  Why: the landing stayed live under the opaque loader for ~10 s (cards, animations, polling) until the
  renderer was up, and in the owner's recording it flashed through the loader 3 times (3.9, 4.6 and
  5.1 s; 4, 4 and 1 frames) when a presented frame lost the loader's layer. This hides the symptom (a
  dropped loader frame now shows the dark page), not the compositor cause (D-ui-1).
- **D-view-3 (2026-10-18):** the 3D canvas is resized only right before a frame is drawn
  (render/frameSize.ts, the render context's one owner of the drawing-buffer size). Every size
  request (resolution-ladder steps from afterFrame, the window's resize event and fullscreen changes,
  settings, tier and render-scale changes, a ladder floor's tier drop) only marks the size pending;
  every draw (the frame's render, warm-up and probe frames, the warm-up's scene-pass probe render)
  applies it first, in one `setDrawingBufferSize` call, skipped when the physical size is unchanged,
  with the camera aspect updated in the same step. The e2e blink probe reads the canvas at the end of
  the frame's task (a microtask after the frame's render) and always reads a frame whose task changed
  the size; `__fl.act.ladderStep` forces a ladder step through afterFrame. J1.4 forces 6 steps and
  2 viewport resizes: 6 blank world frames (alpha 0) before, 0 after on WebGL2 and WebGPU. Not
  chosen: `preserveDrawingBuffer` (a copy per frame for what ordering fixes for free). Builds on
  D-view-1 and D-view-2. Why: assigning a canvas's size clears it, and the ladder resized after the
  frame's draw in the same animation frame, so Chrome presented a blank world under the HUD once per
  step (owner's recording 2026-10-16: 40.8 s, 48.9 s, 69.0 s; spec #17).
- **D-view-4 (2026-10-18):** menus don't move the resolution. The resolution ladder
  (render/timing.ts) has a suspended state: while the pause menu or a full-screen overlay covers the
  world (pause states "menu" and "away": a panel, the death screen, a sign-in card or a notice;
  `coversWorld` in ui/pauseFlow.ts, wired in Game's `menu.onState`), samples are ignored. Suspending
  and resuming drop the current window and slow/fast streaks; resuming goes back to the rung held
  when the suspension began (a tier change or an e2e forced step under the menu is that rung) and
  ignores the first 1 s of samples. Cooldowns and hold-offs keep running in wall time. J5.5 (10
  menus over `?cpuslow=8&notimer` frames, p50 50 ms): the ladder walked 0 → 3 before, stays at 0
  after. With an untrusted GPU timer (the M1: its readings sum overlapping passes above the frame
  interval) the ladder also steps back up: after the up-step hold-off (30 s after a down-step,
  forced ones included) and 4 windows at vsync it makes a trial up-step, kept if the 2 windows
  after its 4 s cooldown stay at vsync; otherwise it steps back down at once and the hold-off
  doubles (up to 480 s), also when a menu paused the trial past the hold-off. "At vsync" is
  measured, not assumed: a window median within 5% + 0.3 ms of the display's frame interval, the
  lowest window median seen (50, 60 and 120 Hz alike; 60 fps on a 120 Hz display is not at vsync).
  Never while suspended; a trusted timer and no timer keep their rules (no timer: never up). A simulated 10-minute capped 60 Hz run: 2 trials, both
  kept, from rung 2 when every rung holds vsync; 4 trials, each reverted within 4 s (gaps 64, 124,
  245 s), when full resolution misses vsync. J1.7, real WebGL2 on the M1 (headless, rAF capped at
  60 Hz, timer marked untrusted, the ladder's clock at 10× for 60 s = 10 ladder-minutes): 2 trials,
  both kept, frames p50 16.7 ms, no blank frame. One real-clock 10-minute run of the same journey
  (E2E_LADDER_CLOCK=1, E2E_LADDER_SECONDS=600, 2026-10-18): 2 trials, 2 kept, 0 reverted (rung
  2 → 1 at 30.3 s, → 0 at 44.7 s, then no trial for the rest), p50 16.7 ms over the last 4096
  frames, no blank frame. Builds on D-view-3 and D-controls-3. Why: the
  ladder counted the blurred menu's slow frames and reached its floor ~3.5 s after the owner opened
  the menu (0.93 → 0.75, ~41 fps), and with the M1's untrusted timer it could never climb back, so
  the rest of the session stayed blurry (spec #17).
- **D-view-5 (2026-10-18):** shop stalls keep the camera out, and what is still in the way fades (#22,
  with D-view-1). Camera-only volumes (`world/stallCamera.ts`, oriented boxes the structures'
  `cameraRay` stops at like a wall; movement, shots and the server never see them, so nothing shared
  changes): Juno's whole stall, from the awning's back edge to the counter's front (its open middle let
  the camera through to look back across the awning), plus her awning, counter top and crate for a
  player standing behind the counter; an outpost stall's awning overhang, valance and coin sign
  (its shared solid already covers the rest). Every volume is padded 0.25 m, so a lens stopped along a
  grazing ray keeps its 0.3 m near plane off the cloth (5 cm at the stall body's sides let a camera
  looking down from behind skim over the awning: 20 % of the view in the e2e). The camera is lifted
  above the ground before the structure check rather than after it (lifted afterwards, a low look put
  the lens into Juno's counter or a planter). Juno's stall, each outpost's stall (baked into its own
  mesh in a faded copy of the town material: one more opaque draw where it's in view, compiled with
  the site behind the loading screen; the buildings never fade) and every quest NPC (keepers,
  guides) take the occluder fade;
  the avatars share their materials with the players, so those take a gated copy (one per-object
  uniform: objects marked `userData.occluderFade` dissolve, players never; the same shaders to warm).
  World labels fade by their depth in front of the camera (`render/labelFade.ts`, in the sprite's
  shader, so for whichever camera draws): gone within 1.5 m, whole beyond 2.5 m; depth rather than
  distance, so a 4.2 m label off to one side counts like one ahead (the round-2 reviews). An outpost
  keeper no longer gets Juno's placeholder stall inside the outpost's own (D-b2-3): its red awning
  poked through the striped one. e2e (`stalls.spec.ts`, WebGL2, 120 poses round and under each stall
  plus a walk; shares in drawn pixels without bloom and weather): turned away from Juno's stall the
  stall covered up to 40 % of the view, 2 % after; in every view on all four bodies the label stays
  under 3 % and the awning under 27 % (an outpost's roof seen from 2.6 m above or from under its
  overhang), turned away the whole stall under 29 %; no frame with the lens inside a stall volume (17
  on Arcadia before); no label drawn nearer than 1.6 m (0.01 m before); E opens the shop from the
  front, both front corners and both sides on all four bodies. Because stalls and walls pin the
  camera to the head, the local player's own avatar (with what it holds and wears) dissolves as a
  whole when the camera comes within 1.2 m of its chest-to-head line, fully within 0.5 m: the gated
  mask's second case (`userData.ownAvatar`, which Game sets; a render-group uniform), the same dither,
  no new shader; other players never fade, and photo mode and the bench keep it off as before. With
  the camera pinned (at the counter turned away, walked into it, backed against a Portus house wall)
  the own avatar covered the bottom of the view or the face filled it; now 0 % of the screen, and
  6.5–7.5 % in the normal views. Why: the owner's recording
  (40.1–40.3 s) had the camera inside the Portus Exchange stall: the awning across the view, the
  label over the top, the keeper's hat over the bottom.
- **D-e2e-2 (2026-10-18):** `?framecount` (#23) shows two frame counters on the bottom edge at the
  left, for recordings: one in the canvas (a red marker and 20 bit cells, most significant first, each
  1/96 of the drawing buffer's height) and the same cells plus the number in a DOM element at z-index
  2147483647 beside it, above the pause menu, the perf overlay and the loader. `RenderCtx.render` takes
  the frame's number just before drawing (which writes the DOM counter) and, right after the post
  pipeline, puts it into the canvas outside three's node system: on WebGL2 a dozen scissored clears
  into the default framebuffer (GL state put back), on WebGPU one scissored draw into the canvas
  texture. Drawn instead as the post output's last step from a uniform, every other frame's pixels
  showed the number from two frames before (readPixels on WebGL2, screenshots on WebGPU), whether the
  uniform was written in its node update or before the render: unexplained, and worth a look for any
  post uniform that changes every frame. Without the flag nothing is created (the DOM counter's
  stylesheet loads with the flag), and smoke frame times on WebGL2 match main's back to back (3 runs
  each: p50 16.7, p95 16.7–16.8, max 16.8 ms; vsync-bound). Why: a re-recording can then tell, frame by frame, a fresh frame (both counters moved on) from a stale or dropped layer (#17).
- **D-renderer-1 (2026-10-18):** a WebGPU start that times out or fails is remembered on the device,
  not just for the tab: `localStorage["fl.gfx.webgpu-failed"]` holds `{v, reason, at, browser, gpu}`
  (reason timeout/error, `Date.now()`, the browser's major version parsed from the user agent such
  as `Chrome/141`, and the GPU name), nothing else, never sent anywhere. Later visits skip WebGPU
  while the record is under 7 days old and the browser version and GPU still match; otherwise
  WebGPU is tried again with the same 8 s deadline. A WebGPU start that works clears the record
  (checked on the backend in use: three r186 catches a failed WebGPU init itself and resolves on
  WebGL2, which counts as an error and is recorded);
  `?webgpu` clears it and tries (a new failure writes a fresh record); `?webgl` still forces WebGL2
  and leaves it alone; storage that is missing or throws means no memory. The GPU name is the
  unmasked WebGL2 renderer string, the same one `renderer.ts` reports on WebGL2: WebGPU can't name
  the GPU when its adapter never answers, so a throwaway WebGL2 context (lost straight after) reads
  it, only when there is a record to check or one to write. Replaces the tab-session memory. Why:
  every new tab or visit on the owner's M1 waited the full 8 s before falling back (#24, spec #18).
  J1.5 (headless Chromium on the M1, an adapter that never answers): navigation to renderer up
  9.2 s on the first visit, 0.55 s on the second, 8.4 s with `?webgpu`.
- **D-load-1 (2026-10-18):** every shader warm-up is timed per phase and the loader shows its real
  progress. `warmup()` returns a report kept in `window.__shaders.warmups` (the e2e hook's
  `warmups()`): label (`arrival:<body>`, `probe`, `graphics`, `reprobe`), backend, tier, total ms,
  node builds and the session's shader count, and per phase ms + builds: the scene-pass compile
  (with the render objects it prepared), compute (none yet), the shadow frames (with the predicted
  builds) and the real frames. J1.2 and J1.3 note it with the frame times inside its window; one
  `[warmup]` console line sums it up. The loader's warm-up step reads "Preparing shaders ready/total":
  GPU programs compiled of those known so far. The bar blends all the work (objects prepared,
  programs compiled, shadow builds, first draws, frames) as weighted units through `MovingProgress`:
  each bit of work covers its share of what is left, so it keeps moving while the total is still
  growing, never goes back, and equals done/total when the total is fixed. The first-visit probe
  ("Tuning graphics…", 82–90%) forwards its warm-ups and measurements, the arrival warm-up starts
  from wherever the bar is, and the mid-game re-warms (graphics change, re-probe) fill from 50%. Baseline (three's own
  compiles, `?serialcompile`; `e2e/bench-warmup.spec.ts`, M1 headless with `--use-angle=metal`, the
  owner's High tier, no probe, a fresh browser per run, load average 17–120 from other apps): 242
  builds, the owner's overlay count. WebGL2 with a cold Metal shader cache: 30.3–48.9 s (4 runs),
  compile 17.0–29.9 s (696 objects, 157 builds), shadows 12.1–19.3 s (44 frames, 85 builds), worst
  frame 2.9–6.1 s with 18–21 frames over 250 ms; with a warm cache 5.1–5.6 s (2 runs), worst frame
  217 ms. WebGPU, warm cache: 3.6–3.9 s (2 runs). macOS keeps each app's compiled Metal shaders in
  its own cache outside the browser profile, so the first visit after shaders change pays the cold
  cost; the owner's ~20 s fits a cold or partly cold cache. Why: the owner's loader sat on "Warming
  up shaders… 92%" for ~20 s (#25, spec #18), and #30 needs to know where the time goes.
- **D-load-2 (2026-10-18):** the shader warm-up compiles programs side by side and paces WebGL2's
  first draws (`render/parallelCompile.ts`). three r186 compiles a pipeline in parallel
  (KHR_parallel_shader_compile on WebGL2, createRenderPipelineAsync on WebGPU) only when handed a
  promise list; compileAsync awaited each object's list before the next, and a real frame handed
  none, so WebGL2 linked every shadow variant synchronously. During a warm-up every new pipeline now
  goes into one shared list: node builds continue while the GPU compiles, a frame skips an object
  until its program is ready, and the shadow frames take 8 new builds instead of 4. On WebGL2 a
  compiled program still costs on its first draw, where ANGLE's Metal backend builds the Metal
  pipeline in the GPU process (the first real frame froze for ~5 s on a cold cache). So first draws go
  out in batches, one in flight at a time behind a WebGL2 fence, sized by how long the GPU took over
  the last one (doubled under 120 ms when full, halved over 250 ms), and the warm-up keeps drawing
  until every program has compiled and drawn once. Batches are priced by GLSL size (vertex + fragment
  characters) at the GPU's measured rate, aiming at 160 ms each; skinned shadow-pass programs get a
  floor so they always go alone. WebGPU only waits for its async pipelines. The
  post-warm-up watch stays at 0 builds. `?serialcompile` keeps three's own compiles for A/B runs.
  Fewer variants was not taken: three keys each instanced mesh's node build by the mesh, but the 242
  builds make only 226–228 vertex and fragment stages (three shares a stage per distinct source),
  so duplicates already share GPU programs; what they still cost is node building on the CPU, which
  only a scene change (fewer instanced meshes per material) would cut.
  Numbers (`e2e/bench-warmup.spec.ts`, M1 headless, the owner's High tier, a fresh browser per run,
  each pair back to back, before = `?serialcompile`): WebGL2 cold Metal cache 33.3/28.9 s → 14.5/14.7 s,
  worst frame 3.1/2.9 s → 0.45/0.53 s, frames over 250 ms 18/17 → 6/5 (single pipelines that take
  the GPU 0.5 s on their own); WebGL2 warm 16.7/6.3 s → 2.6/2.9 s, worst 1.6 s/217 ms → 133/150 ms;
  WebGPU warm 3.2/3.5 s → 2.7/2.4 s, worst 167/200 ms → 217/183 ms. J1 on the final build (load
  ~20): J1.2 Play → world 13.4 s on WebGL2 (6.0 s WebGPU), J1.6 High warm-up 2.0 s (1.9 s), worst
  frame inside it 117 ms (133 ms), 0 builds after. Why: #30 (spec #18), the owner's ~20 s on
  "Warming up shaders".
  Cold-cache analysis (`?warmdiag` and the hook's long tasks, review of #30): the main thread never
  blocks long now (longest task in the warm-up 50–157 ms; before, 16 tasks over 250 ms, up to 2.9 s,
  the synchronous links). The remaining long frames are ANGLE building a Metal pipeline at a
  program's first draw, in the GPU process. Most programs take about 5–6 ms per 1000 GLSL characters,
  and the large ones 170–200 ms each (terrain 41k characters 203 ms, water 26k 189 ms, vegetation
  ~29k 175–185 ms, grass 24k 183 ms). Skinned shadow-pass programs (characters and horses, ~5k
  characters, about 9 distinct) take ~270 ms each, over 250 ms on their own: a platform cost per
  program that batching can't split. The cheapest way to remove them would be characters and horses
  dropping shadow-map shadows for the existing blob shadows (a visual call for the owner; a small
  change plus a look check). Final pairs (back to back, cold): 30.4/32.5 s → 14.2/14.4 s, frames over
  250 ms 17/17 → 1/2; warm WebGL2 14.2/11.9 s → 2.7/2.8 s; warm WebGPU 3.3/2.9 s → 2.3/2.1 s.
  Pricing by size costs time on the first-visit path: J1.2 on WebGL2 (Medium after the probe) went
  from 31 batches and 7.5 s of warm-up with count-based batches to 50 batches and 9.8 s (Play → world
  13.4 s → 16.9 s, still under 30 s); `BATCH_TARGET_MS` is the one knob between the two.
- **D-load-3 (2026-10-18):** characters and horses keep their shaped, animated shadow-map shadows (no
  blob shadows); they share one shadow build per rig, and WebGL2 first draws are priced by the shader
  stages the GPU hasn't drawn yet (#39). A council (Opus 5.5, Sonnet 5.5, GPT-6-Astra, GPT-6.1-Sol,
  Fable 5.1; three rounds, agreed 5/5) found that #39's premise, "~9 skinned shadow programs at
  ~270 ms each", came from the slowest-first top-20 batch log: there were 96 skinned pipelines (48
  shadow, 48 main), because three's shadow pass builds each caster's colour node (the avatars'
  albedo texture and palette constants, the horses' coats) into the shadow fragment for an alpha that
  was a constant 1, and each skinned build names its bone buffer by node id, so no two shared a GPU
  program. Three changes, each with a kill flag for A/B runs:
  (0) `?warmdiag` logs every first-draw batch in send order with stage hashes and a census, and slow
  frames in every phase (the compile included, with links pending); `?warmsolo` sends one pipeline per
  batch. (A) The pacer (`render/parallelCompile.ts`) prices a first draw as the characters of its
  stages not drawn before plus 6000 per pipeline (no skinned-shadow floor), learns only from fenced
  batches less the fence's 33 ms, lets the rate rise at once and fall slowly, grows a batch at most
  1.5× the last completed batch's units (the 24 000 start only before the first) and never past
  40 000 (a single bigger program goes alone); `?oldpacer` is D-load-2's. (B) `render/leanShadow.ts` wraps `Renderer._getShadowNodes` for the
  renderer's life: materials registered by `avatarMaterial()` and `horseMaterial()` take three's
  default opaque shadow path (same depth); one with a map, alpha test or map, transparency, a
  depth/position/cast-shadow node or a mask other than the camera fade's keep-all goes through three's
  own path, as weapons and cosmetics always do; `?fullshadow` turns it off. `?linkcap=N` (links in
  flight) stays as an A/B flag only: it didn't help.
  Measured (`e2e/bench-warmup.spec.ts`, M1 headless, High, WebGL2 cold = Chrome for Testing's Metal
  caches deleted, a fresh browser per run, variants alternated; the owner's apps kept the 1-minute
  load at 14–217 before the runs, logged per run). Census R0 (`?oldpacer&fullshadow`) → A+B: skinned
  shadow pipelines 48 → 2, skinned vertex stages 96 → 50, first-drawn pipelines 164 → 118, node
  builds 328 → 282, `afterWarmup` 0 in every run. Alone (`?warmsolo` and R0's lone batches) a skinned
  shadow pipeline takes 42–166 ms (once 562 ms, right behind a 443 ms batch), a lean one 62–68 ms: no
  ~270 ms platform cost, so neither blob shadows nor a bone texture is needed. Over 400 lone batches
  fit 61–85 ms + 5.8–7.3 ms per 1000 new-stage characters (r² 0.50–0.70; whole-program size
  0.21–0.47). Cold warm-up: R0 36.7/37.9/34.9/29.2 s (load 104/200/14/99) → A+B 33.2/32.7/28.5/
  33.2/24.8/21.5 s (load 217/93/69/53/52/28), drain 14–23 s → 9–18 s; a traced pair at load ~22:
  23.5 → 19.0 s, both with no frame over 250 ms (worst 217/233 ms). Warm WebGL2 4.0/3.9 s (worst
  233/300 ms) → 2.7/2.7 s (worst 167/150 ms; a third A+B warm run, right after a cold one, took
  12.9 s); warm WebGPU 3.5 → 3.5 s (worst 250 → 267 ms, builds 330 → 284). Shadow screenshots (`?avatars` every look
  × palette in two poses, `&fade` with the camera fade dissolving the front rows, `?horses` with
  riders at canter, jump and close up, WebGL2 and WebGPU, one pose on a paused clock) match: two of six
  WebGL2 pairs are identical, the rest differ in 0.06–0.74 % of pixels, as much as two runs of the same
  variant do (0.13–0.74 %), in the sky as much as in the shadows (film grain, horses' random idle
  phase). J1.6 on a cold cache passed 2 of 3 (load 8–19; warm-up 17.8–18.8 s; the failing run had one
  350 ms frame in the drain, its worst otherwise 183 ms); J1.2 WebGL2 Play → world 12.4 s, its
  warm-up 5.9 s, worst frame 217 ms.
  After review (Codex Sol): the pacer first lifted its 40 000 ceiling 1.5× after each quick full batch
  and counted growth from at least the start budget; quick cached or shared stages say nothing about
  the next new ones, so the ceiling is now fixed and growth counts from the last batch's units. The
  numbers above (cold, warm 2.7 s) are from before that. After (104183a), warm WebGL2 6.1/5.9/6.3 s at
  load 21–24 (worst 217/217/183 ms, no frame over 250 ms, 54 batches of ~35 000 instead of 10–11)
  and 8.3/11.4 s at load 207/172; cold 38.1/26.9 s at load 170/262, 7 and 5 frames over 250 ms, all
  but 3 of them the early compile stall and the terrain (below). Slower on a warm cache by ~3 s, by
  the owner's call: smoothness over a short wait.
  Phase 2 (Fable's diagnosis of the early compile stall, the lead's follow-ups): the stall is a
  synchronous WebGL query (a round trip that first drains the GPU process) issued while the GPU process
  is busy with cold-cache work. `?gltrace` logs such calls: with three's own path they blocked 244–386 ms
  in the compile (getExtension, bufferData); the predicted 1.5–5 s COMPLETION_STATUS_KHR wait was never
  caught, since none of the six traced cold runs started its warm-up early (8.7–25 s). Fix 1 waits, a
  frame at a time, for the GPU process to drain before the compile (up to 982 ms measured); Fix 2
  (`render/syncPoll.ts`) answers link polls locally until each link's fence has signalled and no batch is
  in flight (`?syncpoll` turns both off). The longest main-thread task in a warm-up went from 1.5–5.7 s
  to 85–256 ms in every run since (43 runs, load 22–306). Item 5: each program is judged by its own link:
  done within 30 ms of its fence means cached ("warm"; `?warmfence=250` also asks for the fence within
  250 ms of the link call, opt-in, below), priced at the warm rate in cold-priced units (batches hold one class, each class learns its own rate,
  the ceiling and growth stay on cold-priced units). Lone cold programs (≥ 30 000 units) get a frame to
  themselves. The bench gained a returning visit (`BENCH_PROFILE_DIR`: one profile, so Chrome's own
  program cache is warm too) and a realistic first visit (`BENCH_HOME_MS=8000`). Not kept: drawing no
  frame while a batch is in flight (A/B: 22.8/22.6 s and 3/2 frames over 250 ms with it, 19.7–29 s and
  1–4 without; Chrome's compositor waits on the same GPU thread).
  Revised acceptance (the lead, 2026-10-18): in realistic-cold and cold runs no main-thread task over
  250 ms in the warm-up and no frame gap over 250 ms other than a single GPU-process pipeline build of
  a program that can't be split, named; returning visits no slower than R0 with no gap over 250 ms. Why:
  splitting those programs means simplifying their shaders, which the owner's quality call rules out.
  Measured (load 36–306; the owner's apps kept it over 150 for most runs): the main-thread rule holds
  but in three runs at 254–256 ms, all at load 169–267 (otherwise ≤ 202). Named single builds over 250 ms: terrain-L4N
  (41k characters) 283–407 ms in every cold run, water-L2 (26k) 457 ms, grass (24k) 498 ms, an avatar
  toon pipeline (22k) 357–873 ms, skyPlanets (17k) 330 ms, RTT (6k) 583 ms, all at load ≥ 170. Not
  allowed by the rule, so the cold runs fail: compile-phase gaps of 250–450 ms with no batch in flight
  and the main thread idle (the GPU process busy), and in every cold run the last batch of 2–4 small
  non-skinned shadow programs (town, stall, props, weapon; ~2.5k characters each) taking 500–740 ms,
  their links done 8–18 s after their fences, their first draws far dearer than their size. Returning
  visits before the 250 ms fence rule: 3.7/4.1/4.2 s at load 36–100, 102–108 of 118 programs warm,
  11–18 batches, one 272 ms compile gap in three runs (R0 4.1–4.3 s); but cold runs then called 11–21
  programs warm, once a batch of 7 that took 1.3 s. With the rule cold runs call none warm, but at load
  200–230 a returning visit's fences are as slow as a cold one's (p50 0.5–0.6 s) and it ran 8.8/13.1 s.
  WebGPU warm 2.7–2.9 s, no gap over 250 ms. The fence rule is therefore opt-in (`?warmfence=N`), and by
  default a program done at its first poll after its fence is warm, as in 65607a7: load-dependent fences
  misclassified returning visits, the owner's machine runs at that load all day and he'd feel the +5–9 s
  on every visit, while cold visits are rare and were already worse in R0 (the lead's call). So
  `Refs #39`: left are the compile-phase GPU-process gaps, the late batch of small shadow programs, and a
  load-independent warm/cold test (follow-up: a record of program-source hashes drawn on this browser
  and GPU; small shadow-pass programs priced or sent lone; a CPU-sampling profile of the compile gaps). Why: #39 (spec #18) and the owner's call
  (2026-10-18): graphics quality over load time.
- **D-load-4 (2026-10-18):** the avatars' palette colours (the glowing accent included) and the horses'
  coat colours are per-object uniforms: one toon material per look (7) and one horse material, not one
  per look × palette (42) and per coat (6) (#39 step D). Each skinned body carries its palette
  (`setAvatarPalette` in `AvatarView.buildModel`, so `setLook` and the warm-up views too) or its coat
  (`setHorseCoat` in `HorseView.build`), and three sets the uniforms from the drawn mesh right before it
  writes that draw's own uniform buffer: the camera fade gate's pattern (D-view-5). Lean shadows
  (D-load-3) stay registered on both. The avatar warm-up stands each look once (7 views, was 42), each
  holding another item, the palettes cycling; held items keep their per-palette accent materials, which
  share one build. The shadow phase's prediction counts a skinned caster once per material and rig, as
  three keys it (`?fullshadow`: 8, not 48). Tests run three's real WebGL2 and WebGPU backends on a
  recording fake GPU, real frames on one scene and camera: bodies of one look in four palettes (and
  horses of four coats) drawn in turn share one material and build, and each draw reads the buffer
  three made for its own per-object uniforms (bound for it; WebGPU through its bind group), holding its
  own palette as uploaded (WebGPU as at submit), the glow reading the accent's uniform, no palette
  colour left in the shader; a palette change in play builds nothing; after the warm-up no look ×
  palette, held item or coat builds, shadows included.
  Measured (`e2e/bench-warmup.spec.ts` as in D-load-3, D and A+B (69ff92d) built from one checkout
  and alternated back to back on one stack, load 35–55): census A+B → D: skinned main pipelines
  48 → 8, skinned shadow 2 → 2, skinned vertex stages 50 → 10, first-drawn pipelines 118 → 78, node
  builds 282 → 242 (WebGPU 284 → 244), `afterWarmup` 0 in every run, and the dev pages' `&warmcheck`
  (all 42 looks × palettes with their starter weapons; six coats with riders) 0 builds after the
  warm-up on WebGL2 and WebGPU. WebGL2 cold 31.4/27.8 s → 17.1/17.6 s (drain 17.7/16.8 → 8.6/7.7 s,
  compile 12.6/9.8 → 7.5/9.1 s); warm 7.2 → 4.5 s; WebGPU warm 3.2 → 2.3 s, worst frame 233 → 183 ms
  (D's first WebGPU run, its avatar shaders new to Chrome's cache, 4.1 s). Frames over 250 ms: cold
  6/3 → 2/3, warm 1 → 1, WebGPU 0 → 0; none is a character pipeline: each is a big pipeline drawn
  alone (terrain 41k characters 288–289 ms, blossom 272–520 ms, water 248–290 ms) or the early compile
  stall D-load-3 left (5.1 s in one D run, 4.8 s in one A+B run). So D alone does not meet the plan's
  frame gate (no warm-up frame over 250 ms); it stays open for #39 and is judged on the merged build
  against #39's acceptance as the lead revised it with D-load-3: no main-thread long task over 250 ms;
  no rAF gap over 250 ms other than single GPU-process pipeline builds that can't be split, each named;
  warm returning visits no slower than R0. The lean-shadows lane's second phase (no synchronous GL
  polls while the GPU process is busy) is aimed at it. Screenshots (`?avatars` every look ×
  palette with starter weapons and a close-up, `?horses` six coats with riders, without, close up;
  WebGL2 and WebGPU; a fake clock paused at a fixed time, `Math.random` seeded, grain and TRAA off,
  which jitter per run): coats pixel-identical; avatars differ in 0.01–2.0 % of pixels, as much as two
  shots of one A+B build (0.3–2.4 %, the Sunbrand's time-animated flame and its bloom); outside that
  only 1–78 scattered pixels per image, at most 10/255 (rounding: a uniform instead of a constant).
  Why: #39 (spec #18): 40 fewer main-pass builds and pipelines on both backends and the same colours,
  for three colour uniforms in each avatar draw's own buffer in play.
- **D-load-5 (owner, 2026-10-18):** graphics quality over load time: a longer first load is
  acceptable if the game looks better; the loader keeps it fun with rotating quips (owner: "If we
  can have better quality of graphics and sacrifice it with just a little bit more wait time, it's
  fine. I would rather do that trade-off. Even if the wait time to load the game first is longer,
  you can just put funny comments at the bottom while it's loading, like, 'Hey, putting better
  graphics in,' 'Looking for the meaning of life,' or 'Contemplating the universe.'"). The full
  loading screen (first load and travel between bodies) shows one line from `ui/loadingQuips.ts`
  above the pointer-lock note at the bottom right: the owner's three and 27 more in the world's
  voice, at most 45 characters, never mean, nothing that reads like an error, no Easter-egg hints.
  A new line every 3 s from a shuffled deck (every line once before any comes back, a reshuffle
  never opens with the line just shown, the deck carries on across loads), a 320 ms crossfade and
  none under reduced motion. Not on the compact mid-game card, the error state or a full-screen
  line that reports a problem (the server couldn't save, reconnecting, a lost connection; the next
  normal line brings it back), and aria-hidden so the polite live region doesn't read it out every 3 s. Why: the owner's call; a trade-off
  between load time and looks now leans to looks.
- **D-renderer-2 (2026-10-18):** WebGPU gets a second chance after a WebGL2 fallback, at no cost to
  the wait. An abandoned WebGPU start that answers after the 8 s deadline (on WebGPU itself, not
  three's own WebGL2 fallback) notes how late it was: `lateMs` in the device record, in the
  session's start status (`ctx.start`) and in every later warm-up report (`webgpuFallback: {reason,
  lateMs, secondChance}`, absent on WebGPU and `?webgl`), plus one `[gfx]` line. After the hand-over
  a session on WebGL2 because WebGPU didn't start (now or recently) asks for a WebGPU adapter and
  device once, 5 s later at an idle moment (`requestIdleCallback`), renders nothing and destroys the
  device at once. If both answer within the start deadline, the record is marked `second:
  "granted"` and the next visit tries WebGPU again; if that try fails too while the grant still
  applies (same browser version and GPU, under 7 days old), the new record is marked `second:
  "used"` and gets no further second chance, so a device whose WebGPU only hangs at page load pays
  one extra 8 s wait per 7-day record, never one per visit (the #24 problem); a failure after a
  browser update, on another GPU or past the expiry is a first failure with its own second chance.
  Answers after the deadline, no adapter, or a failed request keep the record; an adapter that
  answers after the deadline gets no device request (no GPU work once the check has failed), and
  a device requested in time that answers late is destroyed. The 8 s deadline is
  unchanged (an owner question; the noted lateness is the data for it). Why: the owner's call
  (2026-10-18), "If we can have better quality of graphics and sacrifice it with just a little bit
  more wait time, it's fine. I would rather do that trade-off": one slow start used to cost the
  device WebGPU, and with it High's GTAO and TRAA (`render/quality.ts`), for a week.
- **D-load-6 (2026-10-18):** graphics quality over load time: the loader waits for a fuller world,
  and quality the first load missed comes back at the next loading screen instead of never. (1) The
  arrival waits for every terrain chunk the streaming wants (`Planet.loadRadius`, up to 520 m, past
  every tier's tree distance of 110–260 m) and then for the grass round the camera to fill (the
  camera is placed before the build, so the grass fills where the player looks; `GrassSystem.backlog`),
  streaming without the 200 ms pause and with an 8 ms grass budget behind the loader; the cap is
  30 s (was 15 s at 160 m, grass in play), and after the warm-up the grass gets up to 5 s more for a
  tier the first-visit probe raised. The "Building the world" step reads "Building the world 42/96"
  (chunks in/wanted), then "Building the world: grass…" (`game/worldReady.ts`, the pure predicate).
  (2) A town or outpost download is aborted only after 45 s without a byte (was 15 s for the whole
  download; any town download's bytes count for all, they share the Portus strips), the arrival
  waits up to 50 s for it (was 18 s, D41), and an asset that lands after that is kept: the next
  loading screen on that body (graphics re-warm, re-probe) swaps it in for the stone fallback before
  its warm-up (`SiteTown.swapInLate`), and the next arrival takes it from the session cache.
  (3) A session that started on Low (512² character textures) reloads every look's 1024² textures
  when the tier rises above Low, behind that loading screen (graphics change, re-probe, an arrival
  after a probe), rebinding them in the same materials, so nothing compiles again. The wait is
  bounded at 20 s (`AVATAR_TEXTURE_RAISE_TIMEOUT_MS`): a failed or late download keeps the 512² set;
  every new texture is then released, those already in at once and each later one as it lands
  (a later failure has nothing to release), never rebound or uploaded once play resumes; the
  borrowed flat normal map and the live 512² set are never touched; a later tier change tries again. Measured (M1 headless, other lanes' load 18–20, warm Metal cache, `E2E_WORKERS=1`,
  main f299354 vs this lane; J1.2 = Play → in the world in Portus, J1.3 = portal to Arcadia):
  J1.2 WebGL2 6.4 s → 7.8/8.2 s, WebGPU 7.0/6.9 s → 7.7/8.5 s (one run each way off: a probe that
  picked Low and warmed 11 s, and 7 s spent connecting); J1.3 WebGL2 4.6 s → 6.5/7.3/7.7 s, WebGPU
  5.0/4.3 s → 7.2/6.1/6.5 s. So about +1–2 s in Portus and +2–3 s to a planet: the build itself
  takes 0.2–1.0 s in Portus (32 chunks, as before) and 0.7–1.2 s on Arcadia (95–97 chunks instead
  of ~12 within 160 m), and Arcadia's warm-up compiles ~195 more render objects (763 → 958 items,
  +0.5–1.3 s). Waiting only to the tier's tree distance plus a margin (~20 chunks on Medium) would
  save most of the planet cost but let the far hills stream in during play. No new shader builds
  after any warm-up (J1.3, and a Low → High switch on both backends: 12 full-size texture files,
  0 builds after). Why: the owner's call (2026-10-18), "If we can have better quality of graphics
  and sacrifice it with just a little bit more wait time, it's fine. I would rather do that
  trade-off. Even if the wait time to load the game first is longer..."; the audit found the loader
  hiding at 160 m with grass, far terrain and trees still streaming in, the town giving up after
  15–18 s on a slow network for the whole visit, and Low's 512² character textures kept after a
  tier rise.

- **D-agents-1 (2026-11-12):** AI agents are players, and they are labelled. A join request that
  says so (`x-firstlight-agent: 1` or `agent: true` on `POST /api/play`; the kit always sends it) is
  seated as an agent: `PlayerState.agent` is synced to every client (an `AI` chip on the nameplate
  and in the Tab list), and a guest account that asks once is an agent's from then on
  (`agent_account`, a side table like `test_account`; the flag follows the guest into a brand-new
  saved account, not into an older one it merges with). Agents keep their own flag instead of
  reusing `is_test`: they are real players, not our automation. The levels and medals boards, the
  Hall of Firsts, the home page's online names and count and the play statistics are people's;
  `/api/online` and `/stats` report agents apart. A saved account that plays with the flag is an
  agent for that session only (its board row stays). Why: the owner wants agents and people in the
  same worlds ("Anyone can play it"), and people must be able to tell which is which; an account
  flagged by one experiment shouldn't lose its place on a board for good.
- **D-agents-2 (2026-11-12):** `AGENTS_ENABLED` is on outside production and off in production
  unless set to `1` (`0` turns agents off anywhere); a refused join answers `403 {error: "agents
  off"}`. Why: deploying this lane must not change who can join the public game; letting agents
  onto production is the owner's call (capacity, moderation, whether they may earn medals).
- **D-agents-3 (2026-11-12):** agents can't crowd people out: at most `AGENTS_PER_IP` (4) at once
  from one address and `AGENTS_PER_ROOM` (8 of 40 seats) in one copy of a world. The matchmaker
  sends an agent to a copy with room for one more, opens a new copy if it may, and otherwise refuses
  with `403 {error: "agent limit", message}` instead of putting it in the people's queue. Bodies
  that linger after a drop and seats not used yet count; an agent coming back for its own body
  doesn't count against itself; loopback counts like any address. Why: a room has 40 seats and
  `SOLO_FILL_LIMIT` 36, so 8 leaves people at least 28; four per address is enough for a person's
  experiments and too few to fill a world from one machine.
- **D-agents-4 (2026-11-12):** the flag is honest labelling, not security. A script that leaves it
  out plays as an unlabelled player under the same server rules, and nothing can tell it from a
  person at a keyboard; the docs say so. No detection is attempted. Why: every rule that matters
  (movement, damage, loot, rate limits) is already enforced for every client; guessing who is a bot
  would mislabel people.
- **D-agents-5 (2026-11-12):** the agent kit plays the client's rules, not the server's limits: run
  6 m/s, sprint 9 m/s, one roll per 1.3 s, 20 inputs a second, the same push-out against the shared
  solids. Each step covers the time since the last input sent, and the agent stands still while the
  server sends no state patches for 170 ms. Why: the server's validator pays for at most 0.25 s of
  movement between two inputs it handles, so on a stalling server a sprinting body (a person's too)
  is snapped back; measured on the shared machine, stalls of 200-460 ms gave 2-11 corrections per
  25 s of sprinting before, none after.
- **D-agents-6 (2026-11-12):** agents don't fight people unless asked to: `attack` refuses a player
  target without `pvp`, and the MCP tool describes `pvp` as self-defence only. PvP itself stays by
  the server's rules for everyone. Why: an agent that hunts people at machine reaction time is the
  quickest way to make people leave.
- **D-showcase-1 (owner, 2026-10-18):** the WebGPU start deadline is 20 s (was 8 s), and the wait
  is filled. Asked "Should WebGPU get 20 s to start instead of 8? WebGPU would win more often on a
  slow start, but you could wait up to 12 s longer when it doesn't come", the owner: "Yeah, let's
  stay open, and we can just show some kind of screenshots of what awaits them, or tell them, 'Hey,
  you can contribute to this game or whatever, or you can clone this game and build it yourself.'"
  `WEBGPU_INIT_TIMEOUT_MS` (`render/rendererStart.ts`) is 20 000; everything D-renderer-1 and
  D-renderer-2 key off it follows: a start past 20 s falls back to WebGL2 and writes the device
  record, `lateMs` counts from the start as before, and the second chance's "within the start
  deadline" is 20 s too (a device that answers in 12 s now grants the next visit's try), so a
  device whose WebGPU only hangs at page load pays one 20 s wait per 7-day record, never one per
  visit. While a WebGPU start is still pending after 4 s (`WEBGPU_SLOW_NOTICE_MS`) the loader's
  status reads "Still starting WebGPU…" and the Renderer step's note "the faster path; WebGL2 is
  the backup"; when WebGL2 takes over, "Starting WebGL2…" / "WebGL2, the backup path"
  (`startRenderer`'s `onStage`, `loading.ts` `rendererNote`), nothing that reads like an error,
  and the quips keep running under it. J1.5 now expects the 20 s wait on the first visit, the two
  lines on the loader, and none of that on the visit that skips WebGPU. Why: the owner's call;
  High's GTAO and TRAA need WebGPU (`render/quality.ts`), and graphics quality comes before load
  time (D-load-5).
- **D-octfix-1 (2026-11-12):** The probe keeps Medium's extras only when the measurement with them on also keeps the main thread and the frames in line: its main-thread p50 and its frame-interval p50 may each take the larger of what Medium's measurement predicts (main thread: Medium's × (1 + the plan's CPU cost); frames: Medium's interval) and their budget (main thread: `extrasCpuBudget`, the busiest scenes' predicted p99 inside 90% of the frame; frames: the 60 Hz frame), plus 15% and 0.25 ms of noise; past either, no extras (`extrasRegression`, `render/extrasPlan.ts`). A tab hidden at any moment of the probe, warm-ups and later measurements included, makes it invalid (session-only Medium, no extras, not saved). Why: the GPU busy time can't see extras that cost draws or submit time, and a later stage measured in a hidden tab says nothing about the device (October review findings 1, 2). Frame rate first.
- **D-octfix-2 (2026-11-12):** HD art packs: a missing pack manifest (any 4xx, or a body that isn't a manifest) means "no packs this session": one `console.info`, never asked again until reload. A failure that may pass (network error, 5xx) is asked again after 15 s, then 30 s, at most 3 times a session, never behind a loading screen; only giving up warns. A decode, upload step or rebind that fails drops the whole group (textures disposed, bitmaps closed, shipped bindings kept) and counts as one of the group's two tries; the strip worker's error, unreadable answer or a 30 s decode deadline fails its jobs and replaces the worker. Why: the packs aren't shipped yet, so a missing manifest is the normal case and must cost nothing per travel; every other failure must end in the shipped textures, never in a group stuck loading or a texture bound that never uploaded (October review findings 5–8).
- **D-fixes-1 (2026-11-12):** A slow frame advances the game in full up to 250 ms on foot and 200 ms
  in the saddle (`game/frameClock.ts`), run as movement steps of at most 50 ms; a gap over 1 s counts
  as one 50 ms step. So the game keeps real time down to 4 fps on foot and 5 fps riding (it used to
  clamp every frame to 50 ms: slow motion below 20 fps, #33). The server's movement check is
  unchanged. Why: one input packet per frame has to fit the server's bank (3.5 m on foot, 5 m on a
  horse) with 70 ms of network jitter; a 250 ms sprint (2.25 m) does, a 250 ms gallop (4 m)
  doesn't, so riding keeps the 200 ms cap rather than loosening the anti-cheat limits.
- **D-view-6 (2026-10-18):** the third-person camera keeps its whole near plane out of the solids,
  swaps shoulders against a wall, and a player pinned in a pocket steps out (#34, with D-view-5).
  The lens's line from the head is still cut by one ray, now against the structures, the natural
  solids and the intact breakables too; then each corner of the near plane (padded 5 cm) must be
  clear from the lens, or the lens comes in 0.1 m at a time, the edge bisected. The eased reach of
  the line and where the lens ends up are kept apart (a lens pulled in to the head by a wall there
  otherwise never got out again) and the lens eases back out only through clear positions. A line
  over the right shoulder cut under 1 m while the left one's is 0.5 m longer moves the camera over
  the left (~0.4 s), back once the right line is clear; decided on the lines' own lengths and only
  once arrived (half way both are short, and it flapped). Right in at the head with a corner still in
  a wall beside it, the lens slides across the view off that wall when that clears it. Round every
  Portus item (every spot measured, 178k poses at three pitches; `world/portusCamera.test.ts` keeps every eighth spot): near-plane corners in a
  structure 6.6 % → 0.2 % of poses, the lens itself never; what is left is the head within 0.3 m of
  a castle wall or under a lean-to roof. The own avatar already dissolves near the lens (D-view-5:
  gone within 0.5 m), so no new fade. Pockets: the sweep found one, the Hall of Firsts' column on its
  0.32 m plinth: the column pushes the body into the plinth's side and the plinth pushes it back
  (tops are stepped onto only from within half a body radius of the edge, which no walking step
  reaches: low tops are climbed with a jump, at any frame rate), so a player who dropped in could
  walk nowhere. Walking but held in place 0.5 s, the controller asks the solids for a step-out
  (`game/stepOut.ts`): only where no walking probe (16 ways, the controller's 0.1 m steps with the
  push-out after each) gets 0.25 m, the nearest spot on rings 0.25 m apart out to 1.5 m that is clear,
  reached straight without crossing a solid, on a top if it stands on one, and not a pocket itself.
  The server takes it as an ordinary step (bank full after the pinned half second; the real
  validator in `apps/server/test/step-out.test.ts` refuses nothing at 20 and 60 fps); a player
  pushing into a plain wall never moves. The step-out sees the structures and the natural solids as
  one (the server checks moves against both), its probes stand on tops like the controller and
  count only progress along the ground, and it checks at most 8 spots for being pockets per try.
  Review round 1 (Codex): every lens candidate is checked where it would stand (lifted over the
  ground), the search takes at most eight steps down a line, and a teleport starts the camera
  afresh (full reach, right shoulder). Not done: zero near-plane clips (the head itself next to a
  solid; only a smaller near plane would help, the renderer's call) and the issue's browser walk and
  before/after screenshots. Client only: nothing shared or on the server changes.
  Why: the Oct 16 play-test (#34) saw the camera inside walls, buildings and the head in Portus and
  the player stuck between props; one ray let a lens beside a wall show it from inside.
- **D-fixes-2 (2026-11-12):** A character who dies with the tutorial unfinished keeps it after the
  rebirth in Portus: the steps done and the dummies already knocked down carry over. The first offer
  still needs a level-1 character that never died; the account remembers that it was offered
  (`onboarding_started` stat), and finishing or skipping still ends it for good. Why: the rebirth
  rejoins Portus, where the "never died" check ended the tutorial without a word, and with it the
  dummies' XP that takes a guest to level 2, where saving unlocks (D34, #31, #32). Found in this run's
  play-through.
- **D-fixes-3 (2026-11-12):** The home page's visits line says only "● N online now" (#12, the
  owner's 2026-10-18 call). Total visits sit apart in the footer as plain text until DataFast's
  stats card replaces them (its embed code is in the DataFast dashboard, not public docs). A
  "Privacy" link in the footer, shown only when DataFast is in the page, opens a short card: who
  counts visits, whether that sets cookies, what for, and a "Don't count my visits" switch
  (`fl.noAnalytics`, which the DataFast guard honours on every visit, unlike a hand-set
  `datafast_ignore`, which a normal visit clears since #44). Why: the owner asked for the cookie
  sentence to leave the line and the disclosure to move to a Privacy link.
- **D-hunt-1 (2026-11-12):** A public hunt is back: **The Three Gleams**. Sela Marchbank, the lamp-keeper in Portus Plaza, gives three trials, one per planet and each a different skill (T1 The Swift Gleam: a ring race round Highscore Hill on Arcadia; T2 The Steadfast Gleam: hold a beacon in south Thornwood on Hollowmere; T3 The Patient Gleam: gather eight shards on the Glasspan Salt Flats on Meridian). All three open the Gleam Vault beside her: the Gleamweave Cape (Legendary, unsellable), 600 coins, the medal The Three Gleams (title Gleamkeeper) and, for the first real account ever, the Hall of Firsts line "The Gleam Vault opens". This overrides content.md's header that dropped "the Hunt" of the research reports; nothing of that design (keys, gates, a scoreboard book) is carried over, and every name is our own. Why: the owner asked for a public contest everyone chases across the worlds, and a hub character with a vault in the plaza makes Portus its home.
- **D-hunt-2 (2026-11-12):** Hunt progress belongs to the **life**, like missions: the trials are missions (T1–T3 in `char.missions`), so death and rebirth clear the gleams and the vault opens again in a later life (`life.gleamVault`, once per life, like an egg item). The medal and title are account-level (once per account, life-scoped so a staged or admin-assisted life doesn't earn it) and the Hall line is global. No migration: everything new is optional fields on the saved character JSON. Why: the game's rule is that progression is lost with the life and only medals, account and the Hall survive (D); a once-per-account vault would make its cape a one-off that the first death loses for good, and re-running the trials each life keeps the contest alive.
- **D-hunt-3 (2026-11-12):** Three new mission objective types, run by the server in `apps/server/src/world/quests/trials.ts` for any mission that names them: `race` (rings in order inside a clock that starts at the first ring; time out fails, passing the first ring again restarts), `defend` (E lights a beacon; hold its ring for `holdS` while waves rise near you; outside the ring the clock pauses and after `graceS` the attempt fails) and `collect` (walk over every piece; with `limitS` the clock starts at the first and running out drops them). One attempt per player at a time; the attempt (clock, next ring, waves) lives only in the session, so a reconnect, a death or abandoning ends it and the mission stays accepted. Untimed collect pieces are saved in `counts`. Defend waves come from the NPC system's `createNpc` with `spawned: {reason: "trial"}`: they pay nothing (no XP, coins, drops or hunt credit), are capped at 18 per room, and dissolve when the attempt ends. Why: reusable types for later missions; the session-only attempt keeps a disconnect from pausing a clock; unpaid waves can't be farmed.
- **D-hunt-4 (2026-11-12):** Errand Runner (medal 6) keeps asking for the original nine guide missions (`ERRAND_MISSIONS`), not the later ones (A4, H4, the trials). Why: a medal's condition shouldn't change under players who already earned or nearly earned it.
- **D-balance-1 (2026-11-12):** Balance is computed and gated: `tools/balance` models the shipped
  catalogues (weapon cadence with reloads, heat, draws, heavies and specials as `combat.ts` runs them;
  creature attacks with the AI clamps; XP, coins and the shop along the intended route; starter duels and
  roles) and `pnpm balance` exits non-zero when a number leaves its band; the Vitest project `balance` runs
  it on every test run. Bands come from content §1–§4 (sustained PvP TTK 2.2–3.5 s, burst 1.4–3.5 s, a
  1.4 s floor with heavies and specials, the largest hit ≤ 86% of an equal-level player; level 5 at
  7–13 min, the cap at 60–150 min, no level twice its neighbours; T2 affordable by the gate) plus walls and
  free kills per creature tier (solo TTK regular 0.2–3 s, heavy 1.5–8, elite 3–15, beast 20–45; a pack beaten
  when half its telegraphed hits land; an idle player lasts ≥ 6 s against one creature). Why: the numbers were
  starting values from before anyone played; a model makes every change checkable and explainable, and
  gates future content changes.
- **D-balance-2 (2026-11-12):** Tuned the outliers the model found with the smallest number changes
  (content §2.6 has the before/after): axe chop 6 s cooldown and T2/T3 85/104; hammer T3 slam 86; Hexquill
  T3 25; longbow rate = draw + 0.35 s (1.35/1.25/1.15); Comet headMult 1; Dunebreaker HP₁ 1,000. Why: an
  uncooled chop doubled the axe's DPS and killed in 0.8 s, chop or slam plus one light killed at the gates,
  a ×1.5 rocket headshot one-shot at every level, the code let bow draws chain at the draw time (the content
  lists a 0.35 s recovery), and the Dunebreaker was a wall next to the other beasts.
- **D-balance-3 (2026-11-12):** Ember Seal direct 30/40/52 → 24/32/42. Why: with the seal held before the
  first throw on top of the dart stream, Hinoko won all 16 starter duels (4 opponents × L1/6/12/20); 24/32/42
  is the smallest trim with which every starter leads a role and none leads all.
- **D-balance-4 (2026-11-12):** Starters play differently through a light layer, made without the owner's
  answers to issue #9: max HP ×0.88–1.12, run/sprint ×0.92–1.10 and the dodge cooldown 1.0–1.35 s, per starter (Unit 7 is the reference body: base HP and pace, a slower roll)
  in `content/starters.ts` (content §8.5), fixed multipliers on the level curve; no stamina, jump, carry or
  fall-damage changes. The server applies them (max HP; `movement.ts` takes the starter's sprint for the
  budget and bank, its cooldown for rolls, and a slower starter gets 0.5 m more roll reserve per m/s under the
  base because the 4.5 m roll is shared); the client predicts from the same row (`setStarterMove`); the pick
  screen shows two words and Toughness/Speed/Dodge pips. An optional `spellPower` per starter is for the
  spells lane, applied by the lead at integration. Bands vs per-starter HP: §2.5 bands hold against the base
  HP; against the most fragile starter a kill still takes two hits and ≥ 0.75 s. Why: issue #9 asked for
  starters that feel different; trade-offs (every strength paid for) keep any starter from being strictly
  best, which the model checks (no stat dominance, each leads a role, no duel more lopsided than 0.6).
- **D-gfx-worlds-1 (2026-11-12):** the planets get their own look in the wild, client only, no
  protocol or world-geometry change. (1) Grass: the `?meadow` study's clumps are ported by hand
  (`render/meadow.ts`) and are the look on Medium and up: each grass instance is a clump of blades
  with an optional head on a stem, same cells, counts and one draw per cell. Medium draws the lite
  clump everywhere (3 blades, 8 triangles), High and Ultra the full one within 14 m (5 curved blades,
  22). The species, colours and glow are shared uniforms per body (`render/worldLooks.ts`): daisies,
  buttercups, clover and lavender on Arcadia; fungus caps and ghost blooms that light themselves and
  pale reeds on Hollowmere; dry seed-head scrub on Meridian. (2) Regions (#7): one deterministic
  noise (`render/regionNoise.ts`) moves the worker's ground colours and the clumps' dryness between
  lush, dry and deep together, and wears the ground to earth round the pads and along outpost paths.
  (3) Ground layers in the terrain material, per pixel from slope and height with edges broken by
  the detail noise it already samples (no extra fetch): rock with cracks, worn earth, beach, snow,
  moss, dry cracks on flats. (4) Clouds on a shell round the planet (`render/clouds.ts`): one tap on
  Medium, two octaves lit by a second tap on High; the weather closes the cover. (5) Water: three
  depth stops, texture ripples in place of three 3-D procedural noises, a narrower foam line, mist
  on Hollowmere's meres, glitter on High. (6) Far haze drifts to each planet's air colour, stars
  per sky. (7) Horizon landmarks (`render/landmarks.ts`), one draw per body, 130 m or more above
  the ground, hidden by the planet's sphere in the shader: floating islands with falls of light over
  Arcadia, a broken ring round Hollowmere, orbital yards with blinking tethers over Meridian. Low
  keeps the single blades, a clear sky and the plain water and ground; it gets the regions (vertex
  colours), the haze colour and the landmarks. Kill switches: `?nomeadow ?noclouds ?noterrainfx
  ?nowaterfx ?noaerial ?nolandmarks` (all but aerial are in `?bench=passes`). Measured with
  `?bench=passes` on the M1 (WebGPU, 1280×720, six rounds, the machine at load 190–270): on Medium
  every one of them was inside the noise on Arcadia, Hollowmere and Meridian (largest p50: landmarks
  0.8 ms of a 6.2 ms frame with 2.7 ms of noise; meadow 0.18, 0.04 and −0.03 ms; clouds −0.1, −0.5
  and 0.06 ms) and clouds cost −0.01 ms in Portus (3.95 ms frame, 0.9 ms noise); on High (Arcadia,
  17.7 ms frame) terrainfx 0.63, landmarks 0.49, clouds 0.45, waterfx 0.40, meadow 0.04 ms. All six
  switched off against all on, alternating twice over seven framed views (Medium, WebGPU, GPU busy
  p50): 6.2 ms off, 7.0 ms on, +0.8 ms on average, with the two "on" runs themselves 2 ms apart;
  every view held 16.7 ms frames (p95 16.8) both ways, and WebGL2 held 16.7 ms too. No shader is
  built after the warm-up on either backend (0 in play on all three planets). On the main thread a
  clump takes 2.9× a single blade's time to place (one High chunk, 280k instances, same process),
  inside the grass's 2 ms a frame, so the rim fills in more slowly, never a longer frame. The
  lead's quiet-machine runs decide whether any of it moves a tier. Why: the owner asked for worlds
  people screenshot at no cost to frame rate (#49), and #7 says the planets look the same
  everywhere.
- **D-gfx-worlds-2 (2026-11-12):** tone mapping stays Neutral; `render/post.ts` and
  `render/renderer.ts` are untouched. The study's ACES + S-curve would have changed the hub, the
  avatars and the other graphics lane's grade in the same run. The lime greens the study blamed on
  the curve are fixed where they come from: Arcadia's ground palette is olive, and the clumps pull
  each body's grass colours toward its own lush and straw ends. `?tonemap=aces|agx` still works.
  Why: one global curve change is the other lane's call to make with its grade, and the greens
  didn't need it.
- **D-gfx-worlds-3 (2026-11-12):** the hub keeps its own ground: Portus' lawns stay single blades
  (`GrassSystem`'s `meadow` flag), its terrain colours take no regions and no wear, and it has no
  landmarks. It does get the cloud layer (sparse, `WORLD_LOOKS.portus.clouds.cover` 0.58; 1 turns it
  off). Why: the castle town's look belongs to the hub lane and Portus is the busiest scene, the one
  that sets the M1's frame-rate tail.
- **D-gfx-worlds-4 (2026-11-12):** two new extras, `meadow` (full clumps near the camera) and
  `clouds2` (the lit clouds), exist for `?extras=` and are deliberately not in `EXTRA_COSTS`, so the
  probe never adds them by itself. Why: an extra goes into the cost model with a cost measured on a
  quiet M1 (D-framerate-3), and this run's machine was never quiet.
- **D-gfx-worlds-5 (2026-11-12):** the sky and weather take the server's state as it is on the
  first sync on a body instead of easing toward it (#46): `Environment.settle`, set by `setBody` and
  by the first `setServerSky`; the next update snaps the weather kind, amount and wetness. A URL or
  photo weather override still eases in, and so does every change during play. Why: the world
  darkened and cooled for ~4 s after the loader hid.
- **D-spells-1 (2026-11-12):** every character has a spellbook apart from its weapons: aether (100,
  +6/s, paused 1.5 s after a cast) and four spells on Q / F / X / Z that open at levels 1 / 3 / 6 / 9:
  Skipstep, Frostbloom, Wishfall, Glasswing Ward (numbers: content.md §2.7, code
  `packages/shared/src/content/spells.ts`). Nothing is persisted: the level gates them, so rebirth
  resets them. Aether and cooldowns live per account in process memory (like the Prism Bubble's
  timer), so a body hop doesn't refill them; a server restart does. Aether is private (`you.spells`),
  not a schema field. Why: the owner asked for "more magic", and magic that is a weapon family is
  lost the moment the weapon is swapped; a private resource costs no bandwidth for the other 39 players.
- **D-spells-2 (2026-11-12):** the names are Skipstep, Frostbloom, Wishfall and Glasswing Ward, and
  the resource is aether. "Starfall" was the working name for the third and was dropped: it is a World
  of Warcraft and Warcraft III spell name, which the IP line counts as a near-miss. Why: IP line.
- **D-spells-3 (2026-11-12):** the server moves the body for Skipstep. It walks the blink in 0.5 m
  steps through the movement validator's own world (terrain, intact props, structures, natural
  solids), stops before the first step that isn't allowed, sets the position and sends the usual
  `correct`. Inputs the client sent before it heard (nearer the old place than the new) are dropped
  for up to 1 s instead of being corrected (`PlayerActor.serverMove`): each correction would snap the
  client back for a round trip. A fall under way keeps its peak, so a blink is no way down a cliff.
  Why: D3, and a client-predicted blink would need the client and the server to agree on every
  collider to the centimetre or rubber-band.
- **D-spells-4 (2026-11-12):** Frostbloom slows players too, through the NPC lane's movement effects
  (`applyMoveEffect` + the `npcFx` message the client already predicts), and creatures through a new
  `NpcActor.slow` the brain's `moveDir` multiplies in. Bosses take the damage but not the slow, and a
  creature's charge or leap (attack movement) isn't slowed. Why: the player slow was already
  server-enforced and client-predicted, so it cost nothing new; boss fights are tuned around their
  own movement.
- **D-spells-5 (2026-11-12):** spell damage goes through combat's `dealDamage` and `explode`
  (`explode` gained a `quiet` flag: the spell sends its own event). The Glasswing Ward is a hook in
  `dealDamage` (`CombatHost.wards`) that takes an attacker's damage from the shell before HP; damage
  with no attacker (falls, the admin command) passes. Spells follow the attack gates (dead, safe
  zone, arrival protection, swimming, riding), Skipstep and the ward included. Why: one set of rules
  for safe zones, walls, friendly fire, kill credit and events, and "no magic in town" is easier to
  say than a list of exceptions.
- **D-spells-6 (2026-11-12):** Wishfall warns for 1.2 s, not the brief's ~1.0 s, and deals 60 at the
  centre. Why: its centre is 41–46% of an equal-level target's HP when it unlocks, and content §0
  asks for at least 1.2 s of warning before a hit of 40% or more. One known dip under §2.5's burst
  floor is recorded in §2.7 (a headshot timed on the landing: 1.2 s after the ring, against 1.4 s).
- **D-spells-7 (2026-11-12):** the `cast` message is `{spell, dx, dy, dz, tx?, ty?, tz?}` with the
  spell's string id; Wishfall takes an explicit ground point or, without one, the ray from the
  caster's head. The server pulls a far or hidden point in rather than refusing it. Why: one small
  shape both the game client and headless agents can send without a camera.
- **D-gfx-hub-1 (2026-11-12):** avatars rez in, de-rez and break into light shards, on the look's one
  material. A player who appears (join, portal arrival, fast travel: a jump of over 8 m in a frame,
  rebirth) materialises under a rising scan plane with a glowing edge, a column of light, a ground
  ring and shards falling in (1.25 s); one who leaves is taken apart from the head down (0.85 s,
  `Game.leaving`); one who dies falls for 0.4 s, dissolves into drifting shards (1.7 s) and stays gone
  until they rise (someone already dead when first seen is just not drawn). `render/rez.ts`: the
  body's part is two per-object uniforms (feet, cut/dissolve/glow) read by `rezKeep()` in the mask
  and `rezGlow()` in the emissive of `avatarMaterial()`; the shadow mask stays the camera fade's
  keep-all, so the lean shadow builds stand (D-load-3) and there is still one build per look
  (D-load-4): the view stops casting and hides what it holds while most of the body is missing. The
  light is one shared geometry and additive material (`rezFxMesh`, one draw per running effect),
  warmed with the avatar samples. Kill switch `?norez` (the Rez toggle), on at every tier. Why: the
  owner's "avatars materialise out of light"; a new material variant per effect would have undone
  #39's 48 → 2 shadow pipelines and added first-use stalls.
- **D-gfx-hub-2 (2026-11-12):** portals are a layered vortex, and they answer. On Medium and up every
  portal opening (Portus' three arches, the planets' gate A arch or ring) draws
  `world/portalVortex.ts` instead of the flat membrane: three swirl layers with view parallax, the
  destination's zenith and horizon colours at the far end, a rim glow, motes drifting inwards, all in
  one fragment shader on the same single mesh; `Portals.pulseNear()` sends a ring and a flash across
  the portal someone appeared or vanished in (7 m). Low keeps the plain membrane (`portalfx` is
  tier-gated; `?noportalfx`). Why: the portals are the hub's centrepiece and were flat blobs of one
  colour by day; a portal can fill the screen up close, so Low doesn't pay for it (#49).
- **D-gfx-hub-3 (2026-11-12):** the hologram scoreboard stands south-east of the Portus pad, at
  (7.2 E, −12.6 N), facing the pad: between the Meridian court and the training yard, off the four
  streets' lines. An emitter, a cone of light and a 5.0 × 6.6 m panel floating from 2.7 m up
  (`world/HoloBoard.ts`: three draws, no collider, nothing on the server). It shows the home page's
  public board (GET `/api/home`, on arrival and every 4 minutes): page 1 "FIRSTLIGHT · TOP
  TRAVELLERS" (8 by level), page 2 "HALL OF FIRSTS" (4 by medals) and a block for the hunt, which
  reads "Three trials. Sealed, for now." until someone calls `setHoloHunt({ heading, rows })`
  (`world/holoBoardModel.ts` `HoloHunt`). Both pages share one canvas texture drawn only when the
  data changes; the board flips every 11 s with two uniform writes a frame. `?noholo`; Low drops the
  cone. Why: a public scoreboard everyone can see is part of the shared-universe feel; redrawing a
  canvas per flip would be a texture upload on the main thread every few seconds.
- **D-gfx-hub-4 (2026-11-12):** the sky has traffic. `render/skyLife.ts` draws thin light trails
  between every pair of sky planets and from each down to our horizon, each lane with a few ships
  (bright head, fading tail); 7 shooting stars on their own 45–125 s clocks at night; and, on High
  and up, an aurora low in the dark sky in the body's colours. Two additive draws built once per
  body in the local sky frame, one matrix write a frame, no texture, no atmosphere code touched.
  Fast-travel pads get a 260 m tapered beam that strengthens from dusk (`beamMaterial`). All under
  `skylife` (`?noskylife`), off on Low. Why: the owner's "a sky full of other worlds and traffic
  between them", at a cost that stays in the noise.
- **D-gfx-hub-5 (2026-11-12):** the post pipeline gets a tone step after the grade, in the same
  output pass: a filmic S-curve (`toneContrast`, fixed at black, mid-grey and white) and split toning
  that warms highlights and cools shadows (`toneSplit`), per body in `BODY_TONE` (`render/post.ts`;
  Portus 0.22 / 0.55, the warmest). Bloom thresholds and strengths are unchanged: with the vortex,
  the hologram and the pools at their present strengths, emissives bloom at night without washing
  out the day, and those numbers live in `environment.ts` and `looks.ts` (the worlds lane's). No new
  pass, no lens effects. Why: the grade was flat in the mid-tones, and Portus' evening read cold; a
  few instructions in a pass that already runs cost nothing measurable.
- **D-gfx-hub-6 (2026-11-12):** Portus' ground gets light pools: a warm one under each lamp post from
  dusk, each portal's colour on the paving in front of it, the scoreboard's under its emitter
  (`world/lightPools.ts`, one additive mesh draped 11 cm over the ground, one draw; `?nopools`,
  Medium and up). Not real lights: no material in the town changes and nothing is shadowed. Additive
  strength has to be near 1 to read on dark paving (at 0.4 the pools were invisible). Why: at night
  the plaza floor was a flat dark disc under lit windows.
- **D-security-1 (2026-11-12):** Load-test bots keep skipping the public ceilings but have finite budgets of their own (`world/botBudget.ts`): 320 bots online in all load-test rooms, 2 load-test copies per body and 8 in all, 8 new load-test rooms a minute, 40 unused bot seats, 100 bot `/api/play` calls and 60 minted bot tokens per 10 s; past them `/api/play` answers `loadtest full` or 429. In production the load-test features (bot tokens, bot JWTs, `/api/metrics`) also need `LOADTEST_ENABLED=1`; flagging our tools' guests as test accounts keeps working with the secret alone (D-home-6). `tools/bots` waits and retries on 429. Why: whoever held the load-test secret could mint identities and open unbounded copies on the production process (security pass finding 1); the budgets fit the SPEC's F2 runs (40 bots on a copy, then 2 copies × 4 bodies).
- **D-security-2 (2026-11-12):** The load-test features need a strong `LOADTEST_SECRET` (43+ characters with 12+ distinct, i.e. 32 random bytes; the `ADMIN_CLAIM_TOKEN` rule): a shorter one switches bot tokens, bot JWTs and `/api/metrics` off with a boot warning, while flagging test guests keeps working (D-home-6). Wrong secrets at `/api/test/bot-token` and `/api/metrics` share one budget, 10 per client address (IPv6 per /64) and 100 overall per 10 minutes; past it both answer 429 before comparing anything, the right secret included. Why: the secret was guessable at full speed on two endpoints and any non-empty value enabled it (security pass finding 2).
- **D-security-3 (2026-11-12):** `/api/play` checks in this order: a request budget before any token is looked at (120 per client address, IPv6 per /64, and 1,500 from everyone per 10 s; loopback has no address budget outside production), then the body id and protocol version (400 / 409 even for a bad token), then one JWT verification whose result the ban explainer reuses. The per-account and per-address limits after verification (`PLAY_LIMITS`) are unchanged. Why: invalid tokens and bodies spent no budget and a refused token was verified twice (security pass finding 3). A request with no token at all is refused (401) before the field checks.
- **D-security-4 (2026-11-12):** One client-address rule (`auth/ip.ts`, `docs/tech-facts.md`): direct routes trust only Railway's `X-Real-IP` (the old fallback to the last `X-Forwarded-For` entry is gone), else the socket; routes behind the Vercel rewrite use the first `X-Forwarded-For` entry only after the origin secret matched; every address must parse as an IP; `/api/play`'s per-address limits and unused-seat caps key IPv6 per /64; in production loopback gets no exemption (`GameOptions.production`). Local development and the tests (no edge, loopback, `x-real-ip` set by the test) keep working. Why: limits trusted headers of unchecked provenance and exempted loopback in production (security pass finding 4). Whether Railway overwrites a client's `X-Real-IP` is still unverified on the deployment.
- **D-security-5 (2026-11-12):** Play JWTs carry their issuing Better Auth session (`sid`). Every bearer use (`/api/play`, `/api/account/*`, bearer admin calls) needs that session to exist for that user and not be expired, and a seat is used only while that session lives (`revalidate(userId, sessionId)`), so signing out one browser ends its tokens and seats while the account's other sessions keep working, for guests and saved accounts alike. Tokens without `sid` (minted before this change) are honoured only if issued before the server process started, i.e. for their last minutes after the deploy. Why: a copied token kept working for account actions up to 15 minutes after its session signed out, and could take a seat while any other session existed (security pass finding 5).
- **D-security-6 (2026-11-12):** `POST /api/account/name`: 6 attempts per account and 20 per client address (IPv6 per /64) per 10 minutes, refused ones included; a successful change starts a 60 s cooldown; asking for the name the account already has (after trimming) answers `ok` without writing. Over a limit: 429 with a message the name card shows ("Too many name changes…"). Why: each change wrote game.db and the auth user with no limit (security pass finding 6).
- **D-security-7 (2026-11-12):** Facing is a unit vector: the server normalises the `input` facing before storing it and ignores a zero-length one (the previous facing stays; the position still counts), and the block check divides by the facing's length too (zero never blocks). Why: input only bounded each component, so a facing of (1,1,1) widened the 60° block half-angle to about 73° (security pass finding 7).
- **D-security-8 (2026-11-12):** The admin-claim limiter (`ClaimLimiter`) uses the shared bounded `WindowLimiter`: a refused attempt records nothing, at most 10,000 addresses are remembered (new ones are refused past that), and idle addresses expire on every call. The limits themselves (5 per address per 10 minutes, 30 an hour overall) are unchanged. Why: once the global budget was spent every rejected request inserted a key, and the 10,000-key clean-up sat on a path that was then unreachable (security pass finding 8).
- **D-balance-5 (2026-11-12):** Melee damage lands on the press, as the server's `melee()` applies it: the
  catalogue's `windup` (0.05–0.35 s) is no delay anywhere in the game (neither server nor client reads it), and
  the balance model no longer delays melee hits by it (review finding 3). Why: the model penalised melee in
  duels and PvE with a delay the game doesn't have. A real windup would need a delayed hit on the server
  (rewound against the target's position at release) and client prediction, a combat change larger than this
  pass, and nothing says melee needs slowing: with the delay gone Brother Ash wins 9 of 16 duels (was 8) and
  every check stays in band. The field stays as data for a future swing animation.
- **D-balance-6 (2026-11-12):** The balance model runs two cadences: the shipped client's (each attack waits
  the tier's rate, charges and seals their full time) and the fastest the server accepts (`consumeAttack`'s
  0.85 × rate jitter allowance, 0.9 × heavyTime for charges and seals), which a modified client can play every
  time. §2.5's design bands and floors (sustained 2.2–3.5 s, burst 1.4–3.5 s, the 1.4 s opener floor, DPS and
  class bands, duels, PvE) are measured at the client's cadence; D-balance-4's hard floor (every kill takes two
  hits and ≥ 0.75 s, against every starter's HP, heavies and specials included) holds at the server's.
  Bearded Axe rate 0.8 → 0.9 (all tiers) brings the chop + light back over it (0.68 → 0.77 s against Hinoko and
  Hexwick at L1/6/12). Why: review finding 1. The hard floor is the guarantee no client may break, so it holds
  against what the server accepts. Holding §2.5's 1.4 s there too would slow the honest game by ~15% everywhere
  (the Stillshot's head + body, §2.5's own 1.4 s example, is 1.19 s at 0.85 × its rate): balancing around a
  cheat. That 15% is the server's to close (accept an early attack only to make up for a late one, or hold it
  until due), a follow-up for the lead. The axe's rate is the smallest fix: the chop alone would need
  66/85/104 → 57/73/87.
- **D-balance-7 (2026-11-12):** A throw breaks the Ember Seal's hand seal: `combat.ts` `fire()` drops the
  charge when a dart goes out, and the client throws nothing while a seal is held. The model holds the seal
  after the last dart and makes the dart after a seal wait the rate (`castSpecial()` calls `markAttack()`).
  Ember Seal direct 24/32/42 → 30/40/42: T1/T2 back to the content's values, T3 keeps D-balance-3's trim. Why:
  review finding 2. The server already made the next dart wait after a seal, but it also let the hold run
  while darts flew and the seal skips the rate gate, so a dart and a seal could leave in the same instant and
  every mid-fight seal cost no dart time; modelled as the server ran, Hinoko won all 16 starter duels again
  and Unit 7 led no role, even with the seal cut to 12/16/21. A hand seal that is a real commitment (0.4 s
  with no throws, as content §2.3 describes it) is the smaller change: it is what D-balance-3 had assumed. With
  it, D-balance-3's trim was larger than needed at T1/T2 (30/40 pass every check: Hinoko 12 duel wins, Unit 7
  14) but not at T3 (52 hands Hinoko the duels at L12/L20 and Unit 7 leads nothing), so T1/T2 are restored and
  T3 is kept.
- **D-balance-8 (2026-11-12):** §2.5's 1.4 s burst floor gates best play too: every weapon's kill with
  headshots, heavies and specials (base HP, the client's cadence), and D-balance-6's hard floor counts
  headshots against every starter body. Scatterpipe headMult 1.5 → 1 and Ember Seal headMult 1.5 → 1 (all
  tiers); Yew Longbow rate 1.35/1.25/1.15 → 1.4; Comet Launcher III rate and reload 1.6 → 1.65. Why: review
  finding 4: the gate covered body hits and openers only, and three weapons were under it: two ×1.5 Scatterpipe
  volleys killed in 0.9 s, a longbow head + body in 1.35/1.25/1.15 s, the kunai with a ×1.5 seal fireball in
  1.14 s (L1/6/12). Pellets are point-blank burst, not precision, and the seal is an explosive (§2.1 gives explosives
  ×1.0, as D-balance-2 did for the Comet), so neither takes a head bonus. The bow keeps its ×1.5 (its
  identity) and fires a full draw every 1.4 s, the Stillshot's head + body time; a smaller head bonus would
  have had to fall to ×1.05 at T3. The bow's slower T3 raised the L20 ranged median and left the Comet at 0.59×
  it (class band 0.6), hence 1.65. Each change is load-bearing: reverting any one fails the checks.
- **D-agents-7 (2026-11-12):** The per-address agent cap uses the security lane's one client-address rule (D-security-4): the address `directRequestIp` gives, keyed with `banKey` (an IPv6 /64 is one address); a header that isn't an address counts as absent. Agent requests pass the security lane's checks in its order (request budget, body and protocol version, one token verification) before the agent switch and caps are looked at. Why: the cap was keyed on the raw address, so one IPv6 household could run as many agents as it has addresses; and nothing about agents may make `/api/play` cheaper to hit.
- **D-agents-8 (2026-11-12):** A character in play never turns into another one. Play tokens are bound to their session (D-security-5), so when the guest session behind an agent has ended, a reconnect, a portal hop or a rebirth stops with the agent `offline` and the event "the guest session ended"; only `connect` signs in as a new guest, and its result says so (`newGuest: true`). Why: silently signing in again mid-run would swap a levelled character for a level-1 stranger under the same name in the caller's log.
- **D-agents-9 (2026-11-12):** The kit walks by the character's own row of `content/starters.ts` (run, sprint, dodge cooldown), read from the starter the server seated, and by any slow the server sends (`npcFx`): it never sprints faster than that row, rolls on that cooldown plus 100 ms of clock skew, and doesn't roll while slowed. A Skipstep's `correct` is taken as the new position and is not counted as a correction. Why: the server validates against the same row (D-balance-4); with the shared base numbers a Hinoko agent ran 9% slow and a Brother Ash agent was corrected.
- **D-agents-10 (2026-11-12):** No kill stealing is a kit feature, not only a house rule: an observed creature carries `claimedBy` when another player hit it in the last 6 s or it is chasing them, and `attack(..., { yieldTo: "people" | "anyone" })` breaks off with `yielded` the moment that player hits it. Residents always fight with `yieldTo: "people"`, skip claimed creatures, and stand back 10 m after yielding. Why: a scripted hunter that finishes creatures people are fighting takes their XP and loot at machine speed; the server can't tell that from play, so the well-behaved client has to.
- **D-agents-11 (2026-11-12):** Residents (`tools/agent/residents.ts`) are ordinary labelled agents: no server-side special case, the same switch and caps, their own guest accounts kept in `~/.firstlight/agents/residents/`. They keep 30 m from a boss arena's edge (nothing is picked inside, walks go round), never pass `pvp`, and when a player hurts them they drink and run for a safe zone instead of fighting back. One process runs all of them under a CPU budget (`--cpu`, default half a core: over it every pause stretches). Production keeps agents off (D-agents-2), so residents run there only when the owner turns `AGENTS_ENABLED` on and picks the caps. Why: the owner asked for worlds that feel busy with humans and AIs side by side; doing it through the public agent path keeps one set of rules and makes every resident visible as an AI.
- **D-agents-12 (2026-11-12):** `playTrial` plays a race, defend or collect mission as one action, and the trials are also playable step by step (`moveTo("mission:<id>")` follows the attempt, `interact` lights a beacon). In a defend it holds a spot at least 4 m inside the ring and never follows a creature past it (`attack`'s `leash`). Why: a race needs a ring every few seconds and a defend needs a fight inside a boundary; a model deciding one tool call at a time loses the clock, and a fighter that chases leaves the ring and fails the hold.
- **D-agents-13 (2026-11-12):** The kit doesn't cast Frostbloom or Wishfall while a player stands in the blast: `cast` answers `players in range` and spends nothing, unless `pvp: true` is passed (self-defence, like `attack`'s `pvp`, D-agents-6). Why: friendly fire is on for spells (D-spells), so a hunter clearing two Hopbits next to a person would hurt the person; "agents don't start fights with people" has to hold for area damage too.
- **D-agents-14 (2026-11-12):** An agent that opens the Gleam Vault gets its cape and coins like anyone, but never the "first ever" line on the Hall of Firsts (`GLEAMS.firsts`): the vault's engraving skips `identity.agent`, as the eggs' and the bosses' do. Why: the Hall is people's (D-agents-1); the missions lane added this third engraving site in parallel, without the agent flag to check, and a resident hunt-chaser could have taken the line.
- **D-hunt-5 (2026-11-12):** Skipstep is allowed in the race trials, and a blink counts only along its own path. The trial logic samples each racer's position every room tick (50 ms) between quest ticks and checks the rings along those short segments in order, so a blink (an instant 10 m move) passes a ring only if its straight path comes within the ring radius (4.5 m), and running then blinking inside one 200 ms quest tick can't cut a corner through a ring the player never came near. Why: the spellbook made a 10 m server-side move part of normal play; banning it in a race would be an invisible rule, and position checks along the real path keep rings in order and unskippable without touching the spell lane.
- **D-hunt-6 (2026-11-12):** The Swift Gleam keeps its 75 s clock. Measured, the course is 406 m (412 m over the ground); the slowest sprinter, Brother Ash (8.28 m/s), needs ~50 s, which leaves 25 s of slack (a third of the clock; Hinoko keeps 33 s), and Skipstep buys back up to ~12 s more. Why: the margin was sized at 30 s for the base 9 m/s; 25 s still covers hills, a dodge and a Hopbit, and "slow" is Ash's chosen trade (content.md §5 Sizing).
- **D-hunt-7 (2026-11-12):** Trial creatures belong to their runner: they sense the runner within 60 m through cover and come for them, never target or hurt anyone else, and nobody else's hits or spells land on them (NpcSystem.ownerOf / mayEngage). A dropped socket ends the attempt at once, and a trial says `done` only after its reward commits. Why: the review of the first round (docs/reviews/2026-11-12-missions-three-gleams-gpt-6.1-sol.md, findings 1–3); unpaid creatures loose on strangers, or drawn off by them, made the defend trials a griefing tool.
- **D-gfx-worlds-6 (2026-11-12):** the planets' second pass, client only, no protocol or
  world-geometry change. (1) Meadow grass redrawn (`render/meadow.ts`): leaf-shaped blades (widest a
  third of the way up, ~5 cm on Arcadia) that bend at each row and turn half way to face the camera,
  5 to a clump on Medium (20 triangles) and 7 with three rows near the camera on High (42); roots
  darken into the clump, tips lighten, the wind's travelling wave lights the blades it bends, and
  the turf under the grass takes the blade roots' colour near the camera (`terrainMaterial.ts`
  `under`), so the gaps read as shade. Arcadia's blades are green, not straw. A clump covers more
  ground than a blade, so a tier places 0.7 clumps per blade of its grass count (`MEADOW_SHARE`).
  Clumps thin with distance: each carries its rank in its cell, the shader shrinks away the ranks
  past the share kept at that distance (all within 15% of the grass radius, 30% at the rim) and
  widens the rest, and far cells stop drawing that tail. (2) Beaches: warm bright sand to a ragged
  line ~2 m above the water with faint tide lines, and the grass thins and shortens over the same
  band. (3) Trees and rocks (`foliagefx`, `vegetationAssets.ts`): leaf clusters a metre across run
  lighter and yellower or darker and bluer, the crown is darker inside and below, its sun side is
  lighter, the sun glows through it when you look toward it and rims trunks and crown edges when it
  is low, leaves flutter on top of the sway, every plant and rock darkens into the ground; rocks get
  triplanar grain and cracks and lichen (teal on Hollowmere, pale dust on Meridian). (4) Air
  (`atmosphere.ts`): `shafts`, rays fanning out of a low sun and a wide glow under it, a term of
  the sky and haze colour (one noise tap round a ring about the sun's axis), no pass; `mist`, a
  second low fog layer integrated along the view ray, lying on the water and in ground near its
  level at dawn, in rain, and always on Hollowmere; a stronger far-haze tint per planet; a second
  layer of faint stars and a pale river of star dust. (5) `fireflies`: fireflies on Arcadia and
  rising spores on Hollowmere at night, one additive instanced draw in a box round the camera
  (`weather.ts`); rain rings on water and a sky sheen in the puddles of wet flat ground. (6)
  Landmarks: Arcadia's islands have a domed cap whose turf overhangs, strata that step in and jut
  out as ledges, hanging shards, two kinds of tree, a broken arch with a lit rune on the big ones
  and falls with a bright head; Hollowmere's ring has a lit seam under every slab and crystals on
  its rim; Meridian's yards have bigger lights, lit panels, a green docking beacon and work lights.
  Low keeps its single blades and its plain trees, ground, sky and fog; it gets the reworked
  landmarks and the cheaper grass placement. Why: the owner asked for
  several passes until the worlds are beautiful, and the first pass's sheets showed Medium's grass
  as sparse yellow straw, dull olive beaches, flat-lit trees, long views without depth, cone-shaped
  islands and nights with little to look at.
- **D-gfx-worlds-7 (2026-11-12):** the second pass's four switches (`foliagefx`, `shafts`, `mist`,
  `fireflies`) are uniforms, not shader variants: each term sits behind a branch on its amount
  (`If(atmo.shafts > 0)` and so on), Low and a `?no<name>` switch set the amount to 0
  (`Environment` writes them with the settings and every frame), and the fireflies are a hidden
  draw. So a tier change, a kill switch or a time of day compiles nothing, Low pays a not-taken
  branch, and `?bench=passes` can price each one by switching it (at a time of day that has it:
  `&time=0.17` for shafts and mist, `&time=0` for fireflies). Screen-space derivatives stay outside
  those branches (the rocks' triplanar tap is taken ahead of its branch): WGSL allows none inside
  one, and `shaders.test.ts` checks it. Why: the fog and sky nodes are part of every material's
  shader; a variant per tier would rebuild them all when the resolution ladder drops a tier
  mid-play.
- **D-gfx-worlds-8 (2026-11-12):** the grass's placement on the main thread costs a sixth of what
  it did. The loop tested every blade against every landing pad (a chord per pad); now a cell is
  tested once against the pads' aprons and its blades only if one can reach it. The per-clump data
  is written in line (no call, no third random: the kept clump's own acceptance draw is reused),
  and a tier places 0.7 clumps per blade of its count. Measured in one process (vitest, node 24,
  one High chunk of Arcadia with full grass weight, four alternations after a warm-up): at the
  first pass's head 142–155 ms for 279,577 single blades and 162–184 ms for as many clumps; now
  20–26 ms for the blades and 23–24 ms for 195,704 clumps, so a meadow field takes 0.93× the time
  of the single-blade field it replaces (the first pass measured 2.9× on a loaded machine). Why:
  the brief asked to bring the clumps' placement cost down; the pads were the cost of both.
- **D-fixes-4 (2026-11-12):** The tutorial pays its 50 XP (level 2, where saving unlocks) to the character
  that finishes it. The completion pays its 20 XP, or for a level-1 character below 50 XP (one reborn
  mid-tutorial: the dummies paid its earlier life and the rebirth started it at 0 XP) enough to reach
  50 (`completionXp`, `world/onboarding.ts`). Dummies still pay once per account and the completion
  pays once per account (its flag), so dying on purpose earns nothing: a reborn trainee ends where a
  never-died one does, and a death after the end brings neither the tutorial nor XP back. Why: review
  finding B1: after D-fixes-2 a paid dummy, a death and the rest of the tutorial paid 40 XP, so the
  tutorial ended for good at level 1 with saving locked. Topping up at completion, not at the rebirth,
  is the only point that pays once whatever the number of deaths.
- **D-fixes-5 (2026-11-12):** The camera and the controller ease by game time, not by frames (review
  B2, with D-fixes-1): `placeCamera(camera, dt)` moves the shoulder swap at 4.8 shoulder units/s
  (~0.42 s right to left at any frame rate; it was 0.08 per placement, 6.25 s at 4 fps) and eases the
  lens back out at 15 m/s (0.25 m per placement). Every `min(1, k·dt)` smoothing in them is now
  `easeShare(k, dt)` (`game/frameClock.ts`): the share a 60 fps frame gave, compounded over the
  frame, so 60 fps is unchanged and 4 fps lands in the same place at the same time: ground and air
  acceleration, the roll's slow-down, the facing turn (aiming 18, walking 10, riding 6), the scope's
  field-of-view zoom (14) and the saddle camera's blend (3). Feet within 1 mm above a prop top after
  a frame's move land on it (a flat top's radius grows off its centre; a hair of drift left a fall
  hovering for a frame). Why: since D-fixes-1 a slow frame advances in full, so a fixed step per
  placement made the camera crawl at low frame rates and the linear factors snapped.
- **D-spells-8 (2026-11-12):** review round 1 of the spellbook (six findings, all accepted; table in
  `docs/reviews/2026-11-12-spellbook-gpt-6.1-sol.md`). What changed for players and clients: Frostbloom
  stops at Prism Bubble shells like any blast, the shell paying the nova's damage once. Wishfall's
  landing point is searched back toward the caster until the ground point itself is within 30 m of the
  caster's feet and the line from the head is clear to it; when there is no such point the cast is
  refused as `blocked` and costs nothing (this narrows D-spells-7's "pulls in rather than refusing":
  pulling in is still the rule, refusing is for when nothing is left to pull in to). Frostbloom's
  `npcFx` carries the slow the server holds, with `set`, and the client replaces its own. `cast` may
  carry the client's number (`req`), echoed in `denied.req` and `you.spells.req`. Why: each was a
  place where what the player saw and what the server did could differ. All new fields are optional,
  so no protocol bump.
- **D-spells-9 (2026-11-12):** the starters' spell power (D-balance-4's reserved `spellPower`) is
  applied: it multiplies spell damage (Frostbloom, Wishfall) and the Glasswing Ward's shell, in one
  place on the server (`SpellSystem.power` / `damage`; `spellDamage(base, level, power)` and
  `wardShell(maxHp, power)` in `content/spells.ts`). Aether, costs, cooldowns, ranges, Frostbloom's
  slow and Wishfall's warning stay shared. The pick screen gains a Magic pip row and `pnpm balance`
  a spells section with its checks (`starter.*.spell`, `spell.oneshot`, `spell.pair`,
  `spell.instant`, `spell.telegraph`). The multipliers stay as the balance lane set them
  (0.90–1.15). Re-check of §2.7 with them: no spell is a one-shot (Hexwick's Wishfall centre is at
  most 53% of an equal-level base body, 60% of the most fragile starter, under the Stillshot
  headshot's 73–86%; it is over half only at levels 6 and 7) and the opening pair never kills (at most
  84%). The burst statement was wrong before spell power and is corrected in §2.7: a Frostbloom and a
  Stillshot headshot landing together kill a full-HP base body at levels 6 and 12 at power 1.00 (6,
  7, 12, 13 from Hexwick), because nothing holds a weapon back after a cast. Narrowing the
  multipliers can't remove that (at 1.00 it is already there), so they were left alone and the dip is
  open: either a short weapon hold after a damaging cast (and no damaging cast for as long after a
  shot), or Frostbloom at 17 damage. Spells were not put into the duel model: its duels are weapon
  timelines at 10 m and adding casts would re-tune every duel band. Why: the brief asked for the
  multiplier to be wired and the statements re-checked; a number that can't fix the statement
  shouldn't be changed to look as if it did.
- **D-gfx-hub-7 (2026-11-12):** who gets a rez effect, and what it costs. Only someone who arrives while
  you are there materialises: `Net` marks the players of the join or reconnect snapshot `seeded` and they
  are simply there. An effect needs one of 6 slots (`REZ_MAX_ACTIVE`) and to be within 90 m of the camera
  (`rezAdmits`; the player's own always runs); a frame's arrivals take the slots nearest first. Without a
  slot an arrival is whole at once, a departure is freed at once, and a death dissolves the body without
  its light. Turning Rez off settles everything running at once (`AvatarView.settleRez`: bodies whole, the
  dead lying where they fell, lights hidden, avatars mid de-rez freed). The light meshes are pooled and
  never disposed, and every see-through material of the lane is single-pass (`forceSinglePass`). Why:
  review A1/A2; and three keeps a material's built shader only while a drawn object uses it, so each
  arrival after the last light was freed built `rez_fx` again, twice, in play (a transparent double-sided
  mesh is drawn as two passes, back faces then front: also two draws where one gives the same picture).
- **D-gfx-hub-8 (2026-11-12):** the rez light is light, and a death waits for the fall. The column fades
  at its silhouette (brightest where the view passes through its middle: the opposite of a glass tube's
  rim), a thin core flashes over the bloom threshold as the light arrives, the ground ring is a glyph that
  turns and fades, and 30 motes wind up the column: still one geometry, one material, one draw. A death
  holds 1.05 s before the body breaks up (2.4 s in all, was 0.4 / 1.7), the light starts then, and the
  shards start where the body lies (`DEATH_LIE`: on its back, head 1.13 m behind the feet). Why: by day
  the column read as a glass tube; and the death clip only lies still from about 1.0 s (measured on the
  starter models), so the shards used to leave a standing shape while the body was still on its feet.
- **D-gfx-hub-9 (2026-11-12):** Portus' light pools tint the paving. The pools' geometry is drawn twice:
  first a tint whose blend multiplies what is under it (result = ground × (1 + tint × colour): the stones
  and joints come up in the light's colour, as lit stone does), then a weak additive glow for the hue
  where the ground is nearly black. The scoreboard's pool lies in front of the board. Supersedes
  D-gfx-hub-6's single additive draw. Why: the additive pools laid a flat haze over the paving and hid it.
- **D-gfx-hub-10 (2026-11-12):** Portus' evening air and windows. `world/townLights.ts`: a halo with a
  blooming core at every lantern and brazier, each portal's colour hanging in the air round its arch (the
  walls behind it read as lit by it), the scoreboard's glow at its emitter, and 64 motes drifting up from
  the lamps and fires: camera-facing additive quads in one mesh and one draw, shader-animated, up with the
  lamplight (`townlights`, `?notownlights`, Medium and up). Lit windows cross the bloom threshold at full
  lamplight (`townMaterial` `WINDOW_GLOW` 1.85, was 0.7; the outposts share the material, so their windows
  glow at night too). Why: the owner's "push the atmosphere within budget"; the town's evening had lit
  windows that sat flat on the walls and lanterns that lit nothing round them. Chimney smoke and banner
  colour are not done (they need per-building data the town's baked vertices don't carry).
- **D-gfx-hub-11 (2026-11-12):** a loot pile has a beacon (`world/pileBeacon.ts`): a 34 m shaft of gold
  light that widens with distance (3.2× at 64 m) and blooms at its foot, ripples on the ground and sparks
  winding up round the pile, the last two fading out beyond about 45 m. One geometry, one additive
  material, one draw per pile, on the shared clock; it replaces the pile's short faint beam
  (`pilebeacon`, `?nopilebeacon`, on at every tier: it is a gameplay signal). Why: one life, and your pile
  is anyone's: the pile is the moment the whole game turns on, and its 6 m beam was a few faint pixels at
  60 m.
- **D-gfx-hub-12 (2026-11-12):** nameplates and health bars. A player's plate is larger and outlined,
  whole to 18 m, thinner to 46 m and fades to nothing at 60 m (was a pop at 45 m), a little smaller with
  distance (`render/plates.ts`). Under it hangs a health bar: always when the player is hurt, within 22 m
  at full health, red under 30%. The bar is its own element under the plate's anchor, so the name line
  keeps room for a chip after the name (the agents lane's "AI"). Creature health bars keep their size on
  screen from 16 m out (up to 3×). Why: plates were 11 px text with no backing and no health in a PvP
  game; a creature's bar at 50 m was two pixels high.
- **D-gfx-hub-13 (2026-11-12):** the hologram board asks only while it is on, and draws names inside
  their own rectangle. `world/holoFeed.ts` follows the board's resolved state (off: no request, the one
  under way aborted; on again: asks at once if its data is stale). `world/holoBoardDraw.ts` measures a
  row's value first, cuts the name by `measureText()` between whole characters and clips it; names, titles
  and the hunt's lines lose control characters and the bidirectional marks, overrides and isolates. Why:
  review A3–A5.
- **D-controls-5 (2026-11-12):** Gamepads, through one input layer. `Input` (`game/input.ts`) is the
  only thing the controller, combat, spells and panels read: the gamepad (`game/gamepad.ts`) and the
  touch overlay feed it buttons as the same keydown/keyup events the keyboard sends (`virtualKey`,
  untrusted so they never flip the device), attack/alt as `lmb`/`rmb`, sticks as an analog move vector
  (`moveX/moveY`, a light push walks) and look as radians (`lookYaw/lookPitch`). A new rule, "input
  captured" (`capturedFrom`), replaces the pointer-lock checks for look and mouse combat: the pointer is
  locked, or the player is back in the game with the pointer free (pause state "free") on a pad or touch;
  never under a menu, panel or loading screen. The device is the last one used (a fresh pad press or
  stick push, a touch, a trusted key or a mouse move over 4 px; emulated mouse events after a touch
  don't count). Final layout (standard mapping; Xbox labels, PlayStation and Switch Pro shown in their
  own): LS move (L3 sprints until the stick returns), RS look, A jump, B dodge-roll, X interact/pick
  up/ride when a prompt is up and otherwise reload, Y whistle a horse, RT attack, LT alt (aim, block,
  draw, charge), LB/RB previous/next hotbar slot, D-pad ←↑→↓ the spellbar's four slots left to right
  (Q F X Z), Start pause menu, Select tap map / hold players, R3 inventory; the journal and the tutorial
  checklist are pause-menu rows on a pad (Journal and Players on touch, two rows at most: the menu's
  list has no room for more). Keyboard-only by
  choice: photo mode, screenshot, the perf/admin overlays, the phrase wheel (G needs a pointer to pick),
  invite Y/N (the Players panel has the buttons), voice. Stick tuning: radial dead zone with rescaling
  (default 15 %), a response curve (exponent 1.8), look speed and invert Y separate from the mouse's.
  Aim: a light look slowdown (×0.6) while the crosshair is on a creep, never on players and never any
  pull or snap, so a pad gets no aim help against a person in PvP. Rumble on taking damage, on a kill
  and on death where the browser has `vibrationActuator` (Chrome, Edge). Menus: no menu registers
  anything; `ui/focusNav.ts` moves focus among the controls that are actually on top (a hit test at
  each control's middle, so a modal's scrim hides what's under it), A clicks, B and Start send Esc,
  left/right change sliders and selects, the right stick scrolls; a visible amber ring
  (`fl-padfocus`). Keycaps in the HUD, the prompt and the tutorial switch to the device's glyphs
  through `glyphFor` (`ui/glyphs.ts`); a MutationObserver runs only while a pad or touch is the device.
  Why: anyone should be able to play; one layer keeps keyboard behaviour and tests as they were, and
  sending keys reaches every existing panel and handler without per-panel code.
- **D-controls-6 (2026-11-12):** Touch controls are experimental. A coarse pointer without hover, or
  `?touch`, shows `ui/touchOverlay.ts`: a floating stick on the left half (pushed well past the rim
  straight ahead it sprints), drag-to-look on the right half, Fire (hold keeps firing), Alt, Jump,
  Roll, Reload, Use (only while a prompt is up), Map, Bag (inventory), Menu, the four spells (state and cooldown sweep copied from
  the HUD spell bar, which hides in touch mode); the HUD hotbar's slots take taps. On short landscape
  screens the player card moves to the top left, under it Map/Bag/Menu and the spells.
  Multi-touch by pointer id; under the HUD layers (the HUD passes taps through); safe-area insets; no
  scroll, zoom, selection or long-press menu; a "turn sideways" cover in portrait. The home page's
  phone card keeps "Play on your computer" as the recommendation and adds "Try it on this device
  (experimental)", which reloads with `?touch&tier=low&autoplay`. Why: the owner wants anyone to be
  able to try the game; a playable basic on phones beats a "desktop only" wall, and Low keeps it running.
- **D-controls-7 (2026-11-12):** Input sources own what they hold (review round 1). Held keys are kept per source (keyboard, `pad:<index>`, touch, menu rows) and `Input.keys` is their union; each pad owns its keys, sprint latch and Select. A source that goes away (a pad unplugged, focus lost) cancels alt (`altCancelled`) rather than releasing it, and combat drops the charge. Captured input also needs window focus and a visible page; losing either clears every source, and pads must return to neutral before they count again. Stick look is a turn rate the game integrates with its own frame time. The pad aim slowdown uses the crosshair's target query (`game/crosshairTarget.ts`, shared with spell aiming): only an unobstructed nearest creature counts. `fl-touchmode` follows the device; `touch-action: none` sits only on gameplay surfaces. Why: one device must never cancel, hold or fire for another, and nothing may act while the player isn't looking at the game.
- **D-ui-2 (2026-11-12):** Earned moments are banners, one at a time, top centre under the trial strip (`ui/moments.ts` `BannerQueue`, `ui/momentsView.ts`): level-up, new spell (with its key, at levels 3, 6 and 9), mission complete, trial won, gleam won, the vault, medal earned. Each has its own accent, sprite and sound, and plays its sound when it shows, not when it was earned. The server still sends its text toasts for these; the client drops the ones a banner says (`bannerCovers`). Entering a world shows an arrival title card (name in the wordmark's style, the home page's line for that world, its levels); a reconnect into the same world shows none. Why: a level-up and a gleam used to be one more line in the toast column, the same size as "Reloading…", and two at once overlapped in time; a queue gives each its moment and never covers the crosshair.
- **D-ui-3 (2026-11-12):** A light event feed sits under the minimap (`ui/eventFeed.ts`): who arrived and left, who fell to whom, what we felled (with its XP and coins), and hunt news. At most 4 lines, 6.5 s each (hunt news 10 s), no panel behind them. Agents get an "AI" chip when `PlayerState.agent` is in the schema (read defensively). The server broadcasts `news {kind: "gleam" | "vault", name, mission?}` to the other players in the room when a gleam is won or the vault opens. Load-test bots never report; more than three arrivals in one look become one line. Why: a shared world should show that other people are doing things; room scope keeps it cheap (no cross-room bus) and still covers the hub, where the vault is.
- **D-ui-4 (2026-11-12):** Combat feedback follows content §0: hit-stop is local and holds only our own avatar's pose (light 40 ms, heavy 80, kill 120, boss kill 400; `game/hitStop.ts`), never movement, the camera or the network; a hit on us draws a wedge on a ring round the crosshair toward the attacker (an arc plus a chevron, so not colour alone); a kill opens a diamond round the crosshair; damage numbers land large, settle within 110 ms, hold, then lift, with a dark outline instead of a glow. Why: the doc listed hit-stop and nothing implemented it; "who is hitting me" had no answer on screen.
- **D-ui-5 (2026-11-12):** The first spell hint is one toast ("Press Q to Skipstep"), the first time the player stands outside a safe zone with Skipstep ready, the tutorial's card gone and the world on screen; once per browser, and never for a player who cast first (`game/spellHint.ts`). Why: the tutorial runs inside Portus, where spells are refused, so it can't teach them; a step added there would break at the first cast.
- **D-ui-6 (2026-11-12):** One family for HUD frames: every holo surface gets faint still scan lines over its scrim (a gradient, no filter, D-ui-1 stands) and corner ticks in the world's colour (`--world`, set from `data-body` on the HUD root): four on framed pieces (missions, trial strip, banners), two on the rest; the minimap gets a ring in the same colour. Zone banners and party frames keep their own colours (safe / danger, the slot). Arcade frames (hotbar, spell bar, toasts) are unchanged: warm stays "yours". Why: the first wave added pieces from three lanes; a shared corner and accent make them read as one HUD without moving anything.
- **D-home-9 (2026-11-12):** The home page's hero is built on in-game stills: the Portus plaza still is in `index.html` and paints with the page, the others (one per planet) cross-fade behind the wordmark every 7 s, each downloaded only when its turn comes and the page is on screen. Muted and scrimmed, absolutely placed (no layout shift), still under reduced motion, named in a corner ("Glasswater Lake, Arcadia · in-game"). The nine loader stills were re-captured with `tools/stills` after this run's graphics passes, and `og.jpg` rebuilt from the plaza still and the wordmark (`ui-gallery.html?screen=og` at 1200×630). Why: the page described the game and showed none of it.
- **D-home-10 (2026-11-12):** Under the hero, in this order: online now beside the leaderboard (both kept as decided: real people only, D-home-6), the four worlds as cards with a still, a line, the boss and who is there now, "New in the worlds" (spells, the Three Gleams with its public state read from the Hall of Firsts line `hunt:gleams`, starters), "Humans and AI agents play side by side", then the share row, visits and credits. The tiles are written from the shared catalogues so they can't go stale. The world's short line (`homeModel.ts` `worldLine`) is also the in-game arrival card's. Why: the worlds were four small text cards at the bottom of a dashboard; the new features had no place at all.
- **D-home-11 (2026-11-12):** The agents guide link (`docs/agents/playing.md` in the repo) shows only when `VITE_PUBLIC_REPO` is on, like Star and Fork. Why: a link into a private repo is a 404.
- **D-agents-15 (2026-11-12):** Every agent `/api/play` request holds a claim of its own (`Identity.agentClaim`), not one per account: a request that fails releases only its claim, every outstanding seat counts towards the per-address and per-room caps until it is used or expires, and the room admits the agent again when the seat is used (`useAgentSeat`: switch, both caps, and the claim must still be counted), in the same synchronous step that puts the body in. Why: review 2026-11-12 (agent kit) #1: with claims keyed by account, a failed second request freed the first seat and both caps could be passed without a race.
- **D-agents-16 (2026-11-12):** `pvp: false` (the default) means the agent doesn't damage players at all, not only that it won't pick one as its target: before every weapon attack the kit checks every living person (a player who isn't flagged as an agent: agents fighting side by side don't wait for each other) against the weapon's shape from `content/weapons.ts` (`collateral.ts`: the melee arc and reach, the projectile's path out to the weapon's range with its spread, the splash, chain or thrown radius, each with a margin for lag and the server's own facing). With someone at risk it holds the attack and steps round the target away from them; after 5 s of that `attack` ends with `player in the way`. `pvp: true` switches the check off. Why: review 2026-11-12 (agent kit) #3: the server's melee hits the nearest bodies in the arc and a projectile the first body on its way, so a resident fighting a creature could hurt the person next to it.
- **D-agents-17 (2026-11-12):** Everything the kit and its examples fight on their own yields to people: the example hunter's target choice (`pickTarget`) skips a creature a person has claimed and one it yielded in the last 40 s, and both it and the defend-trial helper (`threatNear`, used by resident chasers) call `attack` with `yieldTo: "people"`; on `yielded` (or `player in the way`) the creature is left for a while and the next look picks another or waits. Why: review 2026-11-12 (agent kit) #4: D-agents-10 held for residents only.
- **D-agents-18 (2026-11-12):** A play session is an agent's or a person's by its own row: `session_log.agent` (migration 10) is written when the session starts, from the seat's agent flag, and the session totals, the D1/D7 return and the agents line on /stats read that column, not the account's flag. Rows from before the column are classed once, by `agent_account` as it stands when the migration runs. A session that starts as one and continues (the same tracker, after a reconnect) as the other keeps its first class. Why: review 2026-11-12 (agent kit) #5: classed by account, a saved account's agent session counted as a person's play and linking an agent's guest into an account rewrote its history.
- **D-agents-19 (2026-11-12):** The kit's session file (the guest cookie: the character's key) is always private and never reached through a symlink: it is written to a new file created exclusively with `0600` enforced on the descriptor (`fchmod`), synced and renamed into place, a path that is a symlink or anything but a regular file is refused for writing and reading, and a file found readable by others is tightened when it is read. A session that can't be saved still plays (the next run is a new guest). Why: review 2026-11-12 (agent kit) #6: `writeFileSync(…, { mode })` only restricts a file it creates.
- **D-polish-ux-1 (2026-11-12):** The HUD missions panel lists at most three missions in this order: the running trial attempt, else the mission just taken; then open missions given out on the current body; then open ones elsewhere, whose line starts "On <Planet> ·"; done missions only fill spare rows. Any open mission that does not fit is counted in a "+N more (J)" line that opens the journal (`ui/trackerRows.ts`). The diamond still marks `trackedMission` (what the pointer follows). Why: the play-test held five missions and the panel silently dropped two, so a new trial never appeared.
- **D-polish-ux-2 (2026-11-12):** The trial strip did render: the play-test's own shot `06-a-05-a4-done` shows it top centre ("KITE SEASON · 5 of 5 kite panels · complete"), in the top column's normal flow under the zone banner and boss bar, which nothing overlaps. What it lacked was a clock on an untimed collect (A4): that clock now counts up from the attempt's first message (`TrialSeen.since`, kept across one attempt's running/paused messages), so race, defend and collect all show a count and a clock. Why: "make the strip show … with its count and clock" for every kind.
- **D-polish-ux-3 (2026-11-12):** "What next" after the tutorial is three one-line toasts, each shown once per device (localStorage `fl.nextSteps`), a few seconds after arrival and never while the tutorial card is up (`game/nextSteps.ts`, `NextStepsClient.ts`): in Arcadia while no guide mission is held, Lark has your first missions; in Portus once any mission is done, Sela Marchbank's trials (unless a trial is held) and the plaza's scoreboard. Mission cards of the trials (Sela's panel, the journal) add how to get there: "Hollowmere: through the plaza's violet portal, then south to Thornwood". The onboarding steps are untouched. Why: after the last step (the Arcadia portal) nothing told a new player about the guide, the trials or the board.
- **D-polish-ux-4 (2026-11-12):** Quest panels (`.fl-q`: Sela's, the guide's, the journal) scroll their body with a visible thin gold scrollbar (`scrollbar-color`, stable gutter) instead of the invisible overlay one, and on screens up to 800 px tall the panel is tighter (94vh, smaller padding, title and card spacing) so Sela's three trials and their buttons fit at 720 px. Her cards' row now says "Trial N" only; the planet is in the card's way line (D-polish-ux-3). Why: at 720 px the third trial's Accept was cut off with no sign the list scrolled.
- **D-polish-ux-5 (2026-11-12):** The Gleam Vault's E prompt counts: "E — Gleam Vault · N of 3 gleams" until all three gleams are won, then "E — Open the Gleam Vault" (`game/worldPrompt.ts`, from `you.missions` like the server's refusal). Why: the prompt promised to open the vault while pressing E said it stays shut, and no count showed anywhere.
- **D-polish-ux-6 (2026-11-12):** The mission pointer's label keeps off the crosshair (a 6u box at the centre) and the top-centre column (zone banner, boss bar, trial strip, earned banners: 44u wide, 13u tall): `placeCallout` takes optional keep-clear rects; a label that would land on one takes the other side of its point, else stands beside the area with an arrow back. The rects come from the window size and `--u`'s formula, recomputed on resize only. Medals needed no change: since the look-and-feel merge the server's "Medal earned: …" toast is dropped (`bannerCovers`) and the medal shows as a queued top-centre banner (`medalMoment`), not over the tracker; the play-test's shot 21 predates that. Why: the pointer's label covered the "Leaving the safe zone" banner and the crosshair.
- **D-polish-ux-7 (2026-11-12):** The tutorial does not restart for a finished account: checked live (finish, Arcadia, back to Portus) the onboarding client is inactive (`active: false`) and no `.fl-onb` element exists. The "tutorial step now move" line came from the live harness, which diffed the idle checklist's first step; `e2e/live/session.ts` now reports a step only while the tutorial runs (and "tutorial done" only on the same body). No game change. Why: the play-test transcript logged it on every return to Portus.
- **D-polish-ux-8 (2026-11-12):** No change to the first hunt (A1, Clover Fields). Packs there are Hopbits 4–6 as in `docs/content.md` §3.2, and the attack-token rule (`NpcSystem.acquireToken`: 2 melee + 2 ranged per player; a Hopbit's hop is a `leap`, so melee) lets at most two Hopbits strike a player at once, however many have aggro. `pnpm balance` puts a level-1 pack's kill-the-player time at 19.7 s at 50% hits with a pack-clear margin of 4.10. The play-test's 93 → 45 HP in under 10 s is those two hitting every hop (6 damage per ~2.2 s each). Why: the brief's bar for thinning was more than about three Hopbits attacking a level-1 player at once, which the token rule already prevents. Hit rate, not density, is the lever if the start still feels harsh.
- **D-polish-1 (2026-11-12):** Night has a floor on every planet: at full night the moon key is 1.9× and the sky fill 1.75× the looks' own numbers, the ground bounce takes 45% of the sky fill's colour, exposure rises another 12%, the night grade lifts shadows (power below 1), avatars, horses and creatures get a moonlit fresnel rim (`atmo.nightRim`), and night clouds are the sky's own colour plus a faint lift with an edge twice as soft, never darker than the sky behind them. Why: the play-test found Arcadia's night unplayable ("ground, sky and creatures all merge into dark blue") and the night clouds drawn as dark bands with hard black outlines; all of it is uniforms and existing shaders, so no new variant to warm.
- **D-polish-2 (2026-11-12):** Ground cover never fills the frame: a grass blade or meadow clump rooted within 0.7 m of the camera is 8% of its height and full size from 2 m, and one within 0.45 m of the sight line from the camera to the player's chest shrinks the same way (full from 1.25 m; the line stops 85% of the way, so the grass at the player's feet stays). Props that already fade between camera and player (trees, scrub, rocks) also dissolve within 0.45–1.3 m of the lens. Why: the play-test left a safe zone "nearly hidden behind blades of grass" and clipped into Meridian's scrub; both rules live in the existing vertex stage and the existing fade mask (shared uniforms), so they cost no pass and no new shader.
- **D-polish-3 (2026-11-12):** The hologram board is read from the pad: the panel is 4.4 × 5.8 m with its lower edge 1.55 m up (was 5.0 × 6.6 m at 2.7 m, its top out of a third-person view), on a dark, 86% solid backing; it shows five level rows, three medal rows and three hunt rows (was 8/4/3) in type about 1.4× the old size, headings in a brighter ink, and the empty states are short ("Be the first on the board"). The light cone is a third as deep front to back and dimmer. Why: the play-test could not read the header or column labels from 5 m, the panel was cut off at the top close up and the reader stood inside the cone.
- **D-polish-4 (2026-11-12):** World labels (keepers, guides, the Gleam Vault) have a size clamp: nearer than 8 m a label shrinks with its depth, so it is never larger on screen than at 8 m (down to 18% of its world size), on top of the fade within 2.5 m. Why: at talking distance Sela's 4.2 m name sprite covered her own "E Talk" prompt; the clamp is the label material's `scaleNode`, one shared node, no new variant.
- **D-polish-5 (2026-11-12):** Arrival light is dimmed near the camera: the pad beam is 22% as bright at the lens, rising to full between 5 and 26 m, the arrival column and its flash are 40% as bright within 4 m, full from 16 m, and a portal's vortex within 8 m is half as bright and loses its night boost (full from 28 m). Why: the play-test's first view of Arcadia was a blown-out centre and Hollowmere's a silhouetted player; from a distance both lights are the landmarks they were. One term in each existing shader.
- **D-polish-6 (2026-11-12):** Sky planets are lit spheres: a sharp terminator (the night side is the sky's own colour a shade darker, like a day moon), a lit limb and a thin atmosphere rim all the way round, stronger land/sea contrast with a coast line and cloud bands from the two noise fields already sampled, crisp from about 12° above the horizon; each is squashed by cos(angle off the view axis) along the line to the screen centre, as a symmetric matrix that leaves its surface frame fixed. Why: the play-test saw "a blurry egg-shaped blob" over Hollowmere (perspective stretches a sphere off-axis, and 40% of it was haze) and "a flat dark teal disc" over Meridian. Same two shaders, same per-frame matrices, nothing allocated.
- **D-polish-7 (2026-11-12):** The Gleam Vault stands on a two-step plinth with two bands of gold light, its three sockets are larger and sit on brass cups above the lid, and two nested see-through shafts of light rise from it; its label sits at 3 m. Why: the play-test read the hunt's goal as "a stump with three dots, half behind a tree". Built from the lane's own `std`/`glow` materials, no new asset; the socket rule (one lit per gleam won) is unchanged.
- **D-polish-8 (2026-11-12):** The defend beacon is a marker, not a floodlight: its ground ring is a thin outline about 10 cm high (it was a metre-high wall of light) with a faint see-through fill, and its column is a soft see-through beam; both the beam and the fill are added light that fades at grazing angles and is 12% as bright at the lens, full from 14 m, so the camera inside the beam sees almost nothing of it. Colours are about a quarter of the old values and stay under the bloom threshold (1.25) at full night, where the solid outline takes the 2× night boost and the beam and fill a quarter of it. Why: on Hollowmere the play-test saw "a near-solid white disc" at 14 m and "a full-height white column" over the player at 3 m. One more pooled material (`trialMarkerSoft`), compiled by the markers' own warm-up hook.
- **D-polish-9 (2026-11-12):** Every race ring carries a post of light that reads from any side: a gold beam 16 m tall and about 1 m wide over the ring to run now (the first ring before the run starts), pulsing with it, and a dim blue one 4 m tall over each later ring; a post starts at the ring's top, so the hoop itself stays clear, and passed rings are still removed with their posts. Why: rings face along the route, so side-on the play-test saw "a thin yellow arc in the grass" at 35 m and found rings only through the marker text. One more pooled instanced mesh on the beacon's see-through material (`trialMarkerSoft`, D-polish-8), which dims within a few metres of the lens; no new shader.
- **D-polish-10 (2026-11-12):** The "E take everything from …'s pile" prompt is not shown while you are dead (until you rise). Why: the play-test saw it behind the death card, over your own pile; E does nothing then. The mission-object and horse prompts already had this guard.
- **D-polish-11 (2026-11-12):** Arcadia's meadow height factor is 1.0, down from 1.3 (clumps about 0.3–0.5 m instead of 0.36–0.65 m). Why: the second play-test could not see a Linewyrm at 15 m: ground creatures are 0.85–0.9 m tall and the taller clumps hid most of them. Checked in a browser at night next to a Hopbit pack (creatures and their bars clear of the grass, the meadow still reads full). Hollowmere and Meridian keep their heights; if small creatures hide there too, lower those the same way.
- **D-gfx-worlds-9 (2026-11-12):** what the second pass costs, as far as this run's machine could
  say. `?bench=passes` (same process, each feature switched off in turn, WebGPU, 1280×720, six
  rounds): on Medium everything was inside the noise: at dawn on Arcadia (3.7 ms frame, 0.6 ms
  noise) terrainfx 0.35, meadow 0.01, landmarks 0.01, shafts 0.00, foliagefx −0.01, mist −0.15 ms;
  at dawn on Hollowmere (4.2 ms, 1.1 ms noise) landmarks 0.41, mist 0.33, terrainfx 0.29, meadow
  0.24, shafts 0.09, foliagefx −0.22 ms; at night on Arcadia (4.7 ms, 1.7 ms noise) foliagefx 0.54,
  fireflies 0.21, meadow 0.05 ms. On High at dawn on Arcadia (16.7 ms frame, GPU-bound, 4.3 ms
  noise) meadow 1.33, terrainfx 0.75, waterfx 0.52, shafts 0.40, landmarks 0.11, foliagefx 0.09,
  mist −0.21 ms. Against the first pass's head, alternating three times over twelve framed views
  (Medium, WebGPU, GPU busy p50, mean of the views): 8.4 ms before, 9.5 ms now, 8.3 ms now with
  the four new switches off; but the same build swung between 4.5 and 16 ms from one round to the
  next as other lanes loaded the machine (Meridian's views, whose scene barely changed, ran at
  0.55× the first pass's time in two rounds and 2× in the third), so that bracket does not resolve
  a difference of 1 ms. Every view held 16.7 ms frames both ways (p95 16.8), bar one 33 ms p95 in
  Arcadia's deep grass in the round where the load peaked. Plain play at each planet's spawn, same
  alternation: Arcadia 5.7/4.2/3.5 ms before and 5.6/4.1/7.9 now, Hollowmere 6.0/4.8/4.5 and
  6.4/4.1/10.0, Meridian 4.7/3.7/3.1 and 3.7/3.4/3.5. Triangles drawn went up in grass-heavy views
  (Arcadia's meadow 524k → 662k, Hollowmere's fen 348k → 500k on Medium; these counts include the
  clumps the shader has shrunk to nothing in a far cell's kept list) and stayed level elsewhere.
  High held 16.7 ms frames in eleven framed views (GPU busy 8.6–13.9 ms, 1.9 M triangles in the
  meadow); its bracket against the first pass did not run (the measuring job hit its time limit).
  No shader is built after the warm-up on either backend (0 in play on all three planets, WebGPU
  and WebGL2). If the lead's quiet-machine run wants triangles back, `MEADOW_SHARE` (0.7 clumps per
  blade) and `MEADOW_FAR_KEEP` (0.3 kept at the rim) in `render/meadow.ts` are the two numbers.
  The hub keeps its own sky: `WORLD_LOOKS.portus.air` has shafts, mist and fireflies at 0. Why:
  the brief asks for each change's cost; a loaded machine gives bounds, not a verdict.
- **D-gfx-worlds-10 (2026-11-12):** the planet graphics review's four findings are fixed
  (`docs/reviews/2026-11-12-planet-graphics-pass1-gpt-6.1-sol.md` has the table), and with them
  four rules. (1) A probe draws the world it measures: it takes a `ProbeWorld` (`render/probe.ts`),
  streams before every frame and, after each tier switch, waits (up to `WORLD_TOPUP_CAP_MS`) for
  the grass that tier sizes before that stage's warm-up and measurement; the first-visit probe, the
  live re-probe (`reprobe()`) and a graphics change all do. What streams in after a warm-up must
  already be compiled by it, so the grass keeps a hidden, empty cell of the tier's grass that only
  the warm-up draws: the same material, attribute layout and shadow flag as the cells (three's
  build key), whatever ground is near. (2) Water takes its ripple slope from a noise vector in world
  space projected onto the surface (`render/waterRipple.ts`), never from a tangent frame built on a
  reference axis: such a frame turns where the axis switches. (3) `aerial` is a shader variant, not
  only a uniform: `fogNodeFor` keeps a plain fog graph and one with the far-haze tint and the
  Aerial switch (`?noaerial`) picks between them, so `aerial` is in `?bench=passes`. This fits
  D-gfx-worlds-7: the far haze is on at every tier, so no tier change and no ladder step switches
  the variant; the switch itself rebuilds the fogged shaders behind its own warm-up, as the Fog
  switch does. (4) What a planet's graphics build per body is freed with the body: the landmarks'
  geometry goes with the body's last planet and their material with the last landmarks; the next
  arrival builds them again before its warm-up. Why: the review (Codex gpt-6.1-sol) found that a
  session starting on Low and re-probing upward compiled `grass-meadow` in play and measured bare
  ground, that the ripples' normal jumped on two latitude circles which lakes cross on all three
  planets, that `?noaerial` saved nothing, and that landmark buffers were never freed.
- **D-gfx-worlds-11 (2026-11-12):** the planet features priced in the one calm stretch of the run
  (load 5–20, 09:19–09:26), and the two extras still not in the cost model. `?bench=passes` on
  Arcadia (M1, headless Chrome, WebGPU, each feature switched off in turn, six rounds of 16-frame
  batches, noon, `e2e/bench-passes.spec.ts` with `BENCH_FLAGS=body=arcadia,benchwarm=20,benchrounds=6,
  benchpasses=meadow+clouds+terrainfx+waterfx+landmarks+aerial+foliagefx+shafts+mist+fireflies`),
  Medium and High alternated twice. Medium (1088×612, 2.86 and 2.74 ms a frame, 0.39 ms noise both
  runs): all ten inside the noise; the largest were landmarks +0.18 then −0.11, terrainfx 0.09 and
  0.17, shafts 0.06 and 0.14, foliagefx 0.09 and 0.08 ms; meadow −0.01 and 0.04, clouds 0.00 and
  0.06, aerial −0.06 and 0.02 ms. High (1280×720, 7.75 and 7.74 ms, GPU-bound, 0.94 and 0.92 ms
  noise): meadow 0.51 and 0.57 ms, terrainfx 0.14 and 0.15, landmarks 0.11 and 0.10, waterfx 0.07
  and 0.07, foliagefx 0.04 and 0.03, aerial 0.03 and 0.00, mist 0.03 and 0.03, shafts and
  fireflies 0.00, clouds −0.16 and −0.03 ms: the two runs agree to 0.06 ms on every feature but
  clouds, so the meadow's 0.5–0.6 ms (7%) on High is real though under the bench's own noise line,
  and nothing else of the planets' passes costs over 0.15 ms there. No shader was built during any
  measurement. The extras: Medium with `extras=meadow,clouds2` against plain Medium, alternated
  twice (twelve rounds), raised the GPU busy p50 over the bench's flight round the spawn from 2.84
  to 3.11 ms and from 2.81 to 3.09 ms (+0.27 and +0.28 ms, 10% of Medium's). That is both extras
  together, and the flight never comes within the 14 m where the `meadow` extra draws its full
  clumps (triangles unchanged at 234k), so it is at most `clouds2`'s price and says nothing of
  `meadow`'s. `EXTRA_COSTS` stays without both (D-gfx-worlds-4 stands): they need a quiet machine,
  one extra a run, and for `meadow` a view at eye height in deep grass (the bench's fixed view and
  flight are too high). The dawn and night runs for shafts, mist and fireflies (`time=0.17`,
  `time=0`) ran as the load went back to 35–440: noise 1.0–6.3 ms, not usable. Why: the first two
  passes measured at load 190–270 and could not resolve a millisecond; a cost goes into the model
  only from a measurement that can (D-framerate-3).
- **D-menu-1 (2026-11-12, example on `lane/menu-orrery`, not merged):** the first screen can be an orrery instead of a page: a star, the hub and the three planets on their rings, drawn by one full-screen WebGL2 shader (no three.js before Play); the traveller turns the sky by dragging or with the arrow keys, the world at the front shows its name and what is true there, and diving into the world Play would enter is Play (Enter, a click on the world, or the ring). No hero image, cards or filled buttons. The classic home page stays in the document and opens with "Open the almanac"; `?menu=classic`, the journeys (`?e2e`), `?autoplay`, phones and touch screens keep it. Why: the owner asked for a menu that is not the layout every game uses. Open: the pause menu and the starter pick still use the old language; a phone version; whether it becomes the default.
- **D-view-1 (2026-11-13):** first person is a second camera on the same controller (`game/view.ts`): V toggles it (push to talk, hidden in this build, moves to K), R3 held on a pad, a View button on the touch overlay, and scrolling one notch past the closest third-person zoom; the choice and a first-person field of view (default 80°) are stored in `fl.ui.v1` and shown in Settings and How to play. Why: the owner asked for it; V is the genre's key and voice is off in this build.
- **D-view-2 (2026-11-13):** first person stays through walking, sprinting, jumping, rolling, blocking, swimming and riding; only death pulls the camera out to third person (the body falls and the death card sits over it), and it goes back in on rising. The eye follows the drawn head's face socket for height and lean (a roll dips it, never below 0.75 m) but its sideways sway only ±6 cm, eased, and the camera never rolls. Why: the head's height is what makes first person feel attached; side-to-side bob and roll are what make people sick.
- **D-view-3 (2026-11-13):** in first person the own avatar stays drawn (body, hands, held weapon, its full shadow) and only a sphere round the head is cut away by the occluder fade's dither (sized once per model from the vertices skinned to the head: a hat's brim, a beak). The body faces the camera on foot, so a swing, a cast or a shot goes where the crosshair is; the server's rules are unchanged (the camera ray already sets the aim, and the eye sits at the head). Why: seeing your own staff and feet costs nothing extra and reads better than a floating weapon; the shadow keeps its head.
- **D-view-4 (2026-11-13):** pressed against a wall, the first-person eye backs off along the heading (up to 0.3 m behind the head's centre, inside the cut head) until its near plane is clear; a third-person camera squeezed within 0.6 m of the head frames from the eyes instead until its line clears past 0.9 m (#34), where the eyes themselves have a clear view. Why: the near plane (0.3 m) is wider than the body; a lower near plane would cost depth precision on a 6 km far plane.
- **D-view-5b (2026-11-13):** a Skipstep keeps a jump that was still rising and doesn't rez the own avatar in; a hop's way down keeps the jump clip instead of the long-fall loop (#78). Why: measured in the browser, the blink's `correct` landed a jump 50 ms after take-off and the 10 m move set off the 1.2 s arrival effect; every flat hop flailed for its second half.
- **D-metrics-1 (2026-11-13):** every measurable number lives in one catalogue (`docs/metrics.md`) and one collector (`pnpm metrics`, `tools/metrics/`): cheap groups by default (static, health), expensive ones behind flags (`--load`, `--server`, `--frame`, `--tests`, `--passes`), one JSON per run in schema v1 (`{id, value, unit, better, group, noise[, floor]}` plus machine and commit), and `--compare` calls a change real only past `max(noise × before, floor)`. Noise is a fraction of the value, measured with `--repeat 3`. Why: the owner wants a list he can point a hill climb at. A hill climb needs one command per number and a noise floor, or it chases noise.
- **D-metrics-2 (2026-11-13):** the modelled props cross-fade between near mesh and far card with a stable screen-door dither over a distance band (`render/lodFade.ts`; Medium 17–27.5 m, High 23.5–37.5 m, Ultra 41.5–57.5 m). The blend comes from each instance's distance in the shader, and each level draws 2.5 m past the band on its own side, so the near meshes still stop at the tier's `fullTo`. The occluder cone's soft rim widens from 0.42 to 0.74 m, with the cleared core unchanged. Why: #74, "I move towards the tree, it changes". Dithering needs no sorting, no blending and no new shader variant, and the extra cost is far cards in the band.
- **D-world-1 (2026-11-13):** wild sites (issue #72) are their own shared content (`content/wildSites.ts`, ids append-only, persisted in `LifeProgress.sites`) placed by a deterministic ring search (`planet/wildSites.ts`) instead of hand coordinates, and their solids join the one structure collider after the outpost's (`sites.ts allStructureSolids`, items from 1000). Why: the server's movement, shots and NPC steering and the client's controller already share that collider, so walls block everyone with no new code paths; a search from content anchors keeps sites off pads, camps, the arena and each other if terrain or pads change, and the shared test catches what it can't (breakables).
- **D-world-2 (2026-11-13):** each wild site is a server camp whose member 0 (the guardian) holds the camp chest's key, with the spawn point on the chest so the loot lands on it; discovery XP is once per life (30 % of `xpToNext(band low)`). Why: it reuses the camp chest path (`rewards.ts rollChest`, level-scaled weapon tiers) instead of a second loot system, and once per life matches eggs and the Gleam Vault (a death resets the reason to go back).
- **D-world-3 (2026-11-13):** the site prefabs are built from primitives in headless Blender (`tools/blender/sites`, no kit), vertex-coloured, no normals or textures (flat normals made on load), one GLB per planet (100–250 KB). Why: original work by construction (CC BY 4.0), no texture budget spent, and one material per site keeps each to one draw (plus one for its lamps).
- **D-agents-1 (2026-11-13):** the game server hosts an agent gateway: a remote MCP endpoint (`/mcp`) and a plain HTTP API (`/api/agent/*`), one implementation over the agent kit; each seat is a kit character joined over loopback through the ordinary `/api/play` path with the caller's address in X-Real-IP (and X-Forwarded-For behind the origin secret for `/api/auth`), so the AI flag, `AGENTS_ENABLED` and the per-address/per-room caps apply unchanged; on top, a global seat cap (`AGENT_GATEWAY_SEATS`, 16), an idle timeout (`AGENT_GATEWAY_IDLE_S`, 600), rate limits per seat and per address, zod-checked capped bodies, and a join that takes only name, starter and world. `@firstlight/agent-kit` and `@firstlight/agent-tools` move from the server's dev to its runtime dependencies (workspace packages; `@colyseus/sdk` 0.18.5 MIT comes with them). Why: "any agent can connect" means nothing to install, and a second world model or a second set of rules would drift.
- **D-agents-2 (2026-11-13):** the MCP endpoint is hand-written and dual-era: 2026-07-28 (stateless; `_meta` protocol version mirrored in `MCP-Protocol-Version`/`Mcp-Method`/`Mcp-Name`, `server/discover`, the seat as a tool argument) and 2025-03-26..2025-11-25 (`initialize`, `Mcp-Session-Id` carrying the seat, `DELETE`); JSON answers only, `GET` is 405. Why: the spec (read 2026-11-13 from modelcontextprotocol/modelcontextprotocol `docs/specification/2026-07-28`) removed sessions this summer while most clients still speak 2025; about 250 lines beat a new dependency and its tree.
- **D-agents-3 (2026-11-13):** residents talk in authored lines only (`packages/shared/src/content/residentLines.ts`): an agent sends `speak {line id, to?, place?, dist?, dir?}`, the server renders it with slots from fixed lists and shows a speech bubble within 30 m; people still have only the phrase wheel; a model brain only chooses among the lines. Why: DECISIONS "No text chat" stands; this gives residents a voice without opening free text to any agent or model.
- **D-agents-4 (2026-11-13):** residents take a people budget (`--max-humans N`): over N people online (`/api/online`, agents left out) they walk to safety and leave, and come back when it falls. Why: #82 wants residents "especially if nobody is playing", not crowding a busy world.
- **D-play-1 (2026-11-13):** the tutorial's attack lesson is one left click anywhere in Portus (#68); the swing's payout is the whole tutorial's, so it still lands on 50 XP and level 2 (saving). The walk through a portal is gone; the tutorial ends in the plaza, and the end card's arrow and the compass point at the Arcadia portal until the player leaves Portus. The separate bottom callout is gone: the way lives in the card (an arrow turned by the bearing, the place, the metres) and on the compass. Why: the owner's play-test ("it just has to be left click", "skip the walk through the portal", "it should be showing me around").
- **D-play-2 (2026-11-13):** one tracked mission, chosen by the player (#69): kept in localStorage and sent to the server (`track`, session-only) so the hunt pointer's targets follow it; a newly accepted mission is tracked only when nothing is (a finished or abandoned choice falls back to the first open one here, which then becomes the choice). Collapse is L (shown on the panel), Shift+L steps through the open missions because the panel can't be clicked while the mouse looks around. Why: the owner asked to choose what to follow, one at a time.
- **D-play-3 (2026-11-13):** out-of-combat regeneration starts when the existing 10 s combat tag runs out, not after a separate 8 s timer (#77): one notion of "in combat" for logout, pad travel and healing, and the HUD's in-combat flag already shows it. 1% of max HP a second. Why: the issue's "for example 8 s" was a suggestion; two thresholds that differ by 2 s would read as a bug.
- **D-play-4 (2026-11-13):** the sky's traffic trails between the planets are gone; only the shooting stars (and the aurora) stay (#75). Why: in the owner's play-test they read as unexplained lines; ships with a visible head would still be thin moving lines until noticed, and the planets are to orbit the sun (#5), which would move the routes anyway. Bring ships back with #5 as objects with a body, not ribbons.

- **D-agents-fix-1 (2026-11-13):** a session holds at most a few calls (8 locally, `GATEWAY_RULES.queuePerSeat` = 4 per gateway seat, the running one included); past it a call is refused with `queue full` (HTTP `429`, `Retry-After`), and every call carries its caller's abort: hanging up, or a legacy `notifications/cancelled`, takes a waiting call out of the queue and stops a running one, and no longer stops another caller's action. Why: review 2026-11-13 #1/#4, a caller could park work faster than it drained and a cancel was ignored.
- **D-agents-fix-2 (2026-11-13):** residents with `--max-humans` start parked and stay parked while the people count is unknown; the resident model brain reserves a call and a token allowance (prompt at 3 chars/token plus `max_tokens`) before each request and reconciles after. Why: review 2026-11-13 #2/#5, both budgets were checked after the spend.
- **D-metrics-3 (2026-11-14):** the metrics collector never reports a broken or partial run as a good one (schema v2, `tools/metrics/`). Each group lists the ids it promises before it runs and records a status (`ok`, `errors`, `missing`) and its own provenance (commit, uncommitted-tree hash, start time, `busy`, peak load); a failed build, crashed subprocess, failed browser run, missing report field, short repeat, server level below its requested population, invalid passes report or a tree edited mid-run makes the group not ok, and the run exits 1. Correctness counts are gates (must be 0, zero tolerance, repeats keep the worst run). `--compare` exits 1 on anything worse, missing, incompatible (unit, direction or group changed), an incomplete after-run or a failing gate, and 3 (inconclusive) when a load-sensitive metric (noise over 2 %) comes from a busy machine outside one session (both busy, within 30 min) or the baseline group is incomplete. The committed baseline keeps tonight's busy-machine browser and server numbers as v1 groups marked incomplete, with the ids they lack listed, so they read as reference but no comparison against them can pass; static, health and tests were re-measured with the final collector (tests marked incomplete too: at load 180–440 its failures were timeouts, not a gate baseline). Why: the owner will point an automated hill climb at these numbers (review 2026-11-13, GPT-6.1 Sol, findings 1–5, 8, 9): a climb accepts whatever exits 0, so a missing group, a stale dist or a timing from a loaded machine must never exit 0.
- **D-metrics-4 (2026-11-14):** the tree cross-fade overlaps the two levels only for kinds whose materials carry the dither (the modelled assets installed); procedural props keep the exclusive split at `fullTo`. The near mesh's shadow fades with its colour (the same dither in the shadow mask, measured from the view camera), so it is gone by the band's end instead of dropping whole at `fullTo`; the occluder fade still leaves shadows whole. Why: review findings 6 and 7: without assets both shapes drew whole through the band, and shadows still popped.
- **D-ship-1 (2026-11-13):** the first-session funnel (#85) is measured by our own server: one `funnel_step` row per first time a subject reached a step, where a subject is a character's account (`u:<id>`, steps the server decides: join, kill, mission, level 2/5, tutorial done, saved, first session length, back on a later day) or a browser visit (`v:<random id>` the page keeps in localStorage; steps only the page knows: page, Play, pick, world with its seconds and renderer, each tutorial step, fallbacks and failure screens), sent to `POST /api/funnel`. A window counts the subjects whose first row falls in it (accounts from their first join), so every step is a subset of the one before. Test visits (our tools' header) and accounts (test_account) and AI agents are stored with their kind and counted apart. Why: the owner wants no third-party service and no personal data, and a cohort makes the #85 percentages honest.
- **D-ship-2 (2026-11-13):** the page's beacons (`/api/funnel`, `/api/client-error`) send text/plain JSON with `fetch` keepalive: a CORS simple request (no preflight) that survives the page closing; both answer 204 whatever happens to the data and are rate-limited per address and overall. Client errors are reported once per kind per page session (at most 8 kinds), with the message, the stack's top, the build id (`VITE_BUILD_ID`, else the deploy's commit), tier and backend, redacted and cut to size on both sides. Why: a crash in the field must reach /stats without a dependency, and a broken page must not flood the server.
- **D-ship-3 (2026-11-13):** a protocol mismatch found while rejoining, after the one automatic reload for that server version is used up, ends on "A new version is out" with Reload instead of seven rejoins and "connection lost"; a failed first boot logs a warning, not a console error (the screen says what happened). Why: brief item 2, every failure ends on a screen that says what to do.
- **D-ship-4 (2026-11-13):** #41: the eggs' rules (`EGG_RULES`: orders, the keypad code, counts and windows) moved from `packages/shared/src/content/secrets.ts` to the server-only `apps/server/src/world/quests/eggRules.ts`; the client keeps the egg names, places and props it draws. A test keeps every rule constant and the code out of `packages/shared`. Why: shared is what the client bundle imports. The answers already published in git history stay public: changing the live answers is the owner's call (the issue's note).
- **D-ship-5 (2026-11-13):** #11: the home page credits "Made by Rostyslav Dzhohola" and the meta description drops the AI credit; the portfolio link is the one constant `config.ownerPortfolio` (empty: the name shows unlinked). Why: the issue waits only on the URL.
- **D-fix-world-1 (2026-11-13):** a solid's top within `PLAYER_BODY.step` (0.35 m) above the feet is a floor as soon as the body overlaps its footprint, not only once the centre is within half the body radius of its edge; the server's support check uses the same rule. Walking into a riser that low steps up onto it, and a body stands on an edge while it still overlaps it. Why: the side push starts at an overlap, so under the old margin no riser of any height could be walked (the watchtowers' stairs, review 2026-11-13 world sites finding 1); a prefab change could not fix it. The stair heads were rebuilt too: each tower's stair ends in a walkway one riser below the deck, past a 1.3–1.7 m gap in the deck rail.
- **D-fix-world-2 (2026-11-13):** the balance route does each wild site once at its band's lower level (discovery, one clear of the guardian and its pack, the chest's coins, 90 s for the trip), and a site's discovery pays 10 % of a level, not 30 %; Bellwether Watch fields 2 Hopbits (was 4), Emberfall Keep 1 Bomblet and 1 Hopbit (was 2 and 3). Why: with the first cut on the route, level 5 came at 6.4 min (band 7–13) and level 11 at 2.3 times its neighbours (band ≤ 2); the bands are the owner's targets, so the site numbers moved. Now 653/653 in band, level 5 at 7.8 min, the cap at 78 min (86 without the sites).
- **D-fixplay-1 (2026-11-14):** "not production" never means "this machine". The dev sign-in code route (#84) needs the explicit `DEV_SIGNIN_CODES=1` (set by `pnpm dev` only; a production config with it refuses to boot), is never mounted in production, answers `Cache-Control: no-store`, and serves only a caller whose TCP socket address is loopback, with a loopback Host and no forwarding header naming anyone else (`localDevRequest` in `auth/ip.ts`). The development exemption from `/api/play`'s per-address limits now also keys on the socket (`loopbackCaller`), not on `X-Real-IP`. Why: a staging server with `NODE_ENV` unset handed any email's code to anyone (review 2026-11-13 #1), and a remote caller could skip the play limits by sending `X-Real-IP: 127.0.0.1`.
- **D-fixplay-2 (2026-11-14):** out-of-combat regeneration (#77) is held for the whole of a boss fight (the boss's fighters while it is engaged) and of a defend attempt (its runner until the attempt ends), then the usual 10 s delay; the race and collect trials keep the ordinary rule. Encoded as `REGEN.PAUSED_IN` in shared `progression.ts`, applied by `holdRegen` (combat.ts) from the boss controller and the defend tick, and checked by `pnpm balance` (`regen.boss.*`, `regen.defend.*`). Why: the balance model, extended to bosses and trials, shows pauses of 10.4 s (Tidewrath's and the Receiver's plate windows, when they hold their attacks), 23 s (H4's waves) and 25 s (T2's), so the combat tag alone would let health come back inside those encounters; a hold is simpler and clearer than lengthening the delay for everyone.
- **D-fix-view-1 (2026-11-14):** in first person on foot the facing the server swings melee along is the camera's heading on the frame of a turn, and a melee message first flushes the input the 20 Hz rate held back; only the drawn body turns after it (`PlayerController.bodyFacing`). Why: the eased facing was 66.8° off the crosshair right after a 90° turn, so a swing could miss what the player aimed at (review finding 1).
- **D-view-6 (2026-11-14):** E takes the world object under the crosshair, in both views: of the objects in reach (the server's reach check is unchanged), the one nearest the camera's ray within a 40° cone round its middle (`game/interactTarget.ts`). In first person nothing outside the cone is taken; in third person, where the crosshair rides over the shoulder and a crate at the feet sits well below it, the nearest in reach is the fallback. Why: in first person a nearer lever beside, or one behind the player, took the press (review finding 3); in third person aiming at the one you mean should win too, without making E stop working at your feet.
- **D-fix-view-2 (2026-11-14):** push to talk stays on K, and photo mode counts as both talk keys released (like typing in a field): K and B there never open the microphone, never start voice setup, and entering photo mode with K held goes off air at once. Why: photo mode's K steps the time of day (review finding 2); moving push to talk to another free key would only wait for the next clash, while being off air in photo mode can't transmit by accident whatever photo mode binds later.
- **D-fix-view-3 (2026-11-14):** #76's block pose is fixed by turning the held item in the hand while the guard is held, not by re-authoring the shared block clip: `Avatars.ts` `BLOCK_GRIP_DEG` gives a per-weapon rotation in the hand socket (after the mount), eased in and out over 0.15 s with `block_hold`. The Riverstaff turns -135°, -5°, 12° (Euler XYZ), so it lies across the guard, long end outward. Checked on both Kappa looks: the held-prop clip check (the weapons lane's `prop_check.py --rot`, block frames 9–17) goes from 4.1 cm into Kappa B's pelvis to clear, and renders from three sides show it clear of the hat brim (Kappa A) and the shell (Kappa B). Why: the clip holds a sword's guard and suits the other melee weapons; a staff held that way ran up through the hat brim and down into the shell, and one rotation per weapon is a small, separate change next to the weapons lane's sculpted items (#63).
- **D-sky-1 (2026-11-13):** the sky is a moving solar system (#5): every body has a circular orbit round the star in `packages/shared/src/orbits.ts` (the orrery menu's order and ring sizes, laps growing as r^1.5, Lumen round Arcadia), a pure function of the server clock. In a body's sky another body sits on the ecliptic, the great circle through the real sun tangent to its daily path, at its elongation as seen from here, so it rises, sets and drifts against the sun and its phase (the shader lights it from the sun) follows the geometry; size scales with the real distance, softened to 0.7–1.5× the look's size. A held time of day (photo mode, `?time`, admin staging, the bench) holds the orbit clock too. The night key is Lumen while it is up, else the highest body, eased. Why: the owner wanted planets that move on their own round the sun like Outer Wilds, the same for everyone with no state streamed; the ecliptic-through-the-sun construction keeps the existing artistic sun path and makes a full moon really opposite the sun.
- **D-sky-2 (2026-11-13):** Arcadia's moon Lumen is a fifth body (`BodyId` "lumen", appended), not a fourth planet: it is out of `PLANET_IDS`, so it has no outpost, shop, eggs, boss or grand-tour requirement; its pads are bare and its one landmark is a wild site on the existing hauler-hull prefab. Arcadia gets a second portal across Dawnpad up to it; Lumen's portal leads back to Arcadia. Why: a small finished place beats a large empty one (brief), and the per-planet content invariants would otherwise all need moon content tonight.
- **D-sky-3 (2026-11-13):** gravity is per body (`BodyDef.gravity`, default `BASE_GRAVITY` 18; Lumen 4.5): the client controller falls under it, the server's ballistic envelope carries it per actor (`PlayerActor.airG`, set on join), and fall damage scales with it (`fallDamageFraction(drop, g)`: the landing speed hurts, not the height). Jump speed stays 6.6 m/s everywhere. Why: low-gravity jumps the server still validates, with one shared rule for both sides.
- **D-weapons-1 (2026-11-13):** sculpted held items (models as code, #54) load with the character assets behind the loading screen (`render/avatars/sculpted.ts`, files under `assets-dev/weapons/`, 512² textures or the 256² set on Low), one geometry and one toon material per item shared by every holder and palette; "painted" glow (1 − albedo alpha glows in its own colour, not the palette accent); the code-built model in `weapons.ts` stays as the stand-in and as the fallback when an item fails to load. Their shop, hotbar and inventory art is a render of the model (`render_prop.py --mode icon`), with the pixel sprite kept as data. Why: the issue's tracer-bullet contract (#61): shared like the starters, no new shader per palette, nothing breaks when an asset is missing, and the warm-up already stands sculpted items in hand.
- **D-weapons-2 (2026-11-13):** three new families, appended (indexes 22–24): Winged Boarspear (melee, 3.2 m thrust through two, RMB brace 40–50%), Windlass Crossbow (ranged, one heavy bolt, ×1.5 heavy price, counted as a burst family in the balance model like the Stillshot and Comet), Shepherd's Lantern (magic, slow piercing lights). Sold at the Portus Exchange, in the drop table, and rare finds (1 in 6) in the Lantern Shrine (the lantern) and the Long Haul wreck (the crossbow) chests via a new optional `CampChest.rare`. Why: the owner asked for new items that widen what a character can be; each class gets a new way to play, and `pnpm balance` holds 755/755 with them in.
- **D-weapons-3 (2026-11-13):** the props build fills the texels no UV island reaches with an opaque, no-glow texel in the prop's mean colour. Why: they were alpha 0, which the client reads as full glow; on long, thin props the first mip levels blended it in and the whole staff glowed a few metres away.
- **D-voice-1 (2026-11-13):** characters speak with recordings made by Kokoro-82M v1.0 (Apache-2.0 weights, run locally with kokoro-onnx, no paid API), one voice per character (`tools/voice/cast.ts`), committed to the client (`public/voice`, about 3.3 MB, a little over the brief's "about 3 MB") with a manifest keyed by each line's exact text: a file made from older words never plays, so speech and subtitle always match (DECISIONS "No text chat" holds: only authored lines are spoken). Why: the owner asked for free local models; a key per text makes regenerating after an edit a one-command step that a test enforces.
- **D-voice-2 (2026-11-13):** boss lines go through the same speech path as every other line, with each boss's treatment (pitch, echo, PA band) baked into its file; the ElevenLabs boss set (`/v/voice-1`, D18) is no longer fetched and `config.voiceBase` is gone. Why: one code path for every spoken line, and the brief asked for generated boss lines; to go back, restore `audio/bossLines.ts` from `45a88188`.
- **D-voice-3 (2026-11-13):** only lines without slots are spoken (a line with `{you}` or `{place}` can't be recorded once); resident greetings lost their `{you}` slot so they can be heard, and the residents past the first four got their own voices and lines (`VOICES` appended; `ROLE_VOICE` still maps roles to the first four). Why: spoken lines map one to one to authored text.
- **D-voice-4 (2026-11-13):** the soundtrack stays generated in the browser (`audio/music.ts`), now with an authored theme per body, a combat layer and a night variant; no music model. Why: the music models small enough for this Mac don't carry a licence the registry allows (MusicGen's weights are CC BY-NC 4.0, non-commercial; Stable Audio Open is under Stability's own community licence, not CC0/CC BY/MIT/Apache), so nothing was downloaded; the in-engine route costs nothing to ship and reacts to the game.

- **D-progress-1 (2026-11-13):** the build tree (#81) is one point per level past the first, five open branches (Body, Blade, Bow and gun, Magic, Travel), eighteen nodes taken top-down at 1, 2, 3, 3 points by row, so a level-20 character (19 points) fills about half of it (content §1.7). Every node changes how the character plays through one shared reader (`content/tree.ts` `buildStats`) that the server, the client's prediction, the balance model and the agent kit all use. Why: the owner asked for choices with no class lock; costs rising by depth make "deep in one branch" and "a little of everything" both real at every level, and one reader keeps the server, the prediction and the model from drifting apart.
- **D-progress-2 (2026-11-13):** the tree is saved beside the character in its own table (`character_tree`, migration 14; renumbered from 12, then from 13, when the lane merged after the funnel's 11 and 12) kept in step by triggers (a death or prune deletes it, an account link moves it), and it goes with the level: a rebirth starts with no nodes. A respec costs 10 coins per point, in a safe zone only. No node touches out-of-combat regeneration. Why: a side table keeps the migration idempotent and renumberable like 6–12; tying the points to the level is what the issue asks; a respec in town for coins makes a choice cheap to change but not free mid-fight.
- **D-progress-3 (2026-11-13):** a level-up offers the choice without taking the mouse: the level banner and a toast name the key (U, free while playing) and the pause menu has a "Build" row on every device (a pad or a touch screen has no U), so the panel never interrupts a fight with a card. Why: the brief's calm-moment rule; the menu row is how pads and touch reach it (the two MENU_KEY_ROWS per device are already used).
- **D-progress-4 (2026-11-13, revised in the review fixes):** #80's careful version ships: a sixth starter, the **Traveller**, appended at index 5 (every existing id and character untouched), listed first on the pick screen and the home page and picked for a new player who has no stored pick (the client's fallback; the server's own default for a join without a starter stays index 0, which only tests and bots reach). It has the base numbers everywhere (HP, pace, roll, spell power), a Sunbrand I, and wears Brother Ash's hooded body until it gets its own model; it leads no role in the balance model by design. The larger change of #80 (looks earned in play, what a death takes, what happens to existing characters and the per-starter stats) waits on the owner's answers in #80. Why: review finding 6 asked for the plain start now; reusing a plain existing body keeps it to content and UI, no new model at night.
- **D-ship-6 (2026-11-14):** funnel visits are issued by the server. The page asks `POST /api/visit` when it loads and gets a signed token (`auth/visitToken.ts`: HMAC over a random id, the kind and the issue time, keyed from the auth secret) whose kind (person, test, agent) is fixed then: test only with our tools' real `LOADTEST_SECRET` or a page that says it is automated (`navigator.webdriver`, `?e2e`, `?bench`), agent with the agent header. Steps and error reports are taken only with a live token (a day; renewable with the same id and kind for 28 days), and `/api/play` carries it so the room records that the visit joined a world. Supersedes the self-made visit ids and per-request kind of D-ship-1/D-ship-2. Why: review 2026-11-13 ship #2 and #5: anyone could invent visits and steps, or move a visit out of the people's figures with any header value.
- **D-ship-7 (2026-11-14):** an anonymous caller costs a fixed amount. Visits are rate-limited (10 per address per 10 min) and capped per UTC day (5,000); each visit holds at most 30 rows; every funnel write spends a daily budget (40,000 visit rows, 40,000 account rows, 1,000 error reports) and goes through one bounded queue (5,000 writes) flushed once a second in one transaction, off the request and the room tick; raw steps are kept 21 days and older cohort days are folded into `funnel_day` (migration 12), error reports kept 30 days; the ingest reads its own 4 kb bodies for every content type, mounted before the global JSON parser. Worst case the funnel tables stay under about 1.8 M raw rows plus a hundred aggregate rows a day. Why: review ship #1: 69 M rows a day were possible, synchronous writes into the game's own SQLite file, and the JSON parser took 32 kb first.
- **D-ship-8 (2026-11-14):** every launch KPI counts subjects that reached both of its steps, and says who vouches for it: "server" (both steps decided by the server) or "page" (the numerator is a client claim). The headline "Play presses that reach the world" uses the server's record of the visit joining a world; the page's own "world on screen" is a second row. New characters are the ones a join created (`new`), so returning characters never enter the cohort. Why: review ship #2 (fabricated events gave 200 % gets-in) and #9 (every join of an old character counted as new).
- **D-ship-9 (2026-11-14):** error reports are scrubbed on both sides by one shared function (`packages/shared/src/net/scrub.ts`): URLs keep only their origin and a script's file name and position (no query, fragment, path or credentials), sensitive path segments, emails (also percent-encoded), JWTs, bearers, key=value secrets and long tokens are removed, stacks keep five frames, and a rejection that isn't an Error is reported by its type only. Why: review ship #3: URL tokens and an encoded email reached SQLite.
- **D-ship-10 (2026-11-14):** the beacon sends a step until the server acknowledges it (a bounded pending list kept across pages, a few retries with backoff), keeps its visit token in memory as well as storage, is off with Do Not Track, Global Privacy Control or the Privacy card's opt-out (`fl.noAnalytics`), and the Privacy card discloses our own funnel whether or not DataFast is configured. Why: review ship #5–#8.
- **D-ship-11 (2026-11-14):** #41: the keypad egg's clue in the mirror room is two images drawn from the server's rule by `tools/eggs/mirror-clue.ts`; no client source holds the answer as text, and `pnpm check:eggs` / `egg-rules.test.ts` scan every client text file and a fresh production build. Why: review ship #4: the answer was still a literal in the client.
- **D-sec2-1 (2026-11-14):** a dev sign-in code (#84) is readable only with this run's key. The root `pnpm dev` (`tools/dev.ts`) makes a random `DEV_SIGNIN_KEY` per run and gives it to the server and Vite; the Vite dev server hands it only to this machine's own pages (`/@firstlight/dev-key`: loopback socket and Host, no proxy header, same-origin), never inside a module; the dev client sends it as `X-Firstlight-Dev-Key`; the server compares in constant time and, without a strong key, does not mount the route. The opt-in, the production refusal (now also of `DEV_SIGNIN_KEY`), `localDevRequest`, no-store and an absent-or-own `Origin` stay as defence in depth; a build has neither the key nor the fetch. The loopback exemption from `/api/play`'s per-address limits was for the in-process tests only: it is their explicit `GameOptions.loopbackExempt`, which `main.ts` never sets. Supersedes D-fixplay-1's socket-only rule. Why: review round two blocker 1: a reverse proxy on the same machine that adds no forwarding header looks exactly like the developer; only a secret proves it is the developer.
- **D-sec2-2 (2026-11-14):** a legacy MCP session runs one join at a time; another join while it runs is refused at once ("join in progress"), nothing waits. `gateway.join` takes the caller's abort signal on every face (HTTP, modern and legacy MCP) and closes the seat it made when the caller hung up or cancelled. Why: review round two #2: twelve concurrent joins all waited past the queue bound, cancelling freed none, and a cancelled join left a live seat.
- **D-sec2-3 (2026-11-14):** the scrubber reads at most 4,096 characters (stacks 8,192, lines 480), cutting before any pattern runs and dropping the word a cut splits; any `scheme://` run is a URL reduced to its origin (IPv6 brackets, userinfo, ports, any case, stacked percent-encoding), every run with a slash loses its query and what follows a sensitive segment, and every pattern starts only at a run boundary so it is linear. Why: review round two #3 and #4 (an IPv6 URL kept its secret path; the email rule was quadratic).
- **D-sec2-4 (2026-11-14):** funnel writes never wait for a lock: 200-row transactions with `busy_timeout 0`, a 4 ms budget per attempt (at least one slice), a lock stops the attempt and backs off (1 s doubling to 30 s), each row gets 12 attempts (about four minutes) before it is dropped; retries, drops and the last error show on `/stats`. Only shutdown writes with the usual lock wait. Chosen over a worker thread: same guarantees for the tick, no second connection or mailbox protocol. Why: review round two #5 and #7 (a locked database held the thread 5.4 s and then lost every accepted row unseen).
- **D-sec2-5 (2026-11-14):** a resident model call keeps its whole reservation unless the provider reports its usage; each reported part (input, output) settles to what it was. Why: review round two #6: a timeout or failed read released an allowance that may have been billed.
- **D-sec2-6 (2026-11-14):** raw funnel rows are kept longer than a visit can act (`VISIT_LIFE_DAYS`, 30 from the token rules; the rollup never uses less) and the default retention is 31 days; a folded visit's rows are deleted, a folded account's are kept and marked `folded` (migration 13) until the account no longer exists. Supersedes D-ship-7's 21 days. Why: review round two #8: a renewed visit's repeated Play after folding counted as a new subject.
- **D-sec2-7 (2026-11-14):** the beacon keeps sent and pending steps for one visit id (`fl.funnel.v3`); a new visit starts with nothing sent and an old visit's pending steps never go out under another token. Why: review round two #9.
- **D-fix-moon-1 (2026-11-14):** the client controller moves along the sphere: each step's ground part turns the position (and the velocity, and a roll's heading) about the centre by the arc it covers, and the radial part moves straight up or down (`PlayerController.advance`). The server's radial ballistic envelope stays as it was on every body. Why: a straight 3D line through the air carried a fast body away from the centre, 1.07 m/s² of lift at a 16 m/s gallop on Lumen (240 m, a quarter of its pull), so mounted jumps there were refused from 1.3 s on (sky review 1); the client was the side that was wrong, and fixing it keeps a jump's height the same at any speed without loosening validation anywhere.
- **D-fix-moon-2 (2026-11-14):** a hunt mission may name a wild site (`MissionDef.hunt.site`) that the mission pointer, the map's mission marker and the agent kit's `missionSpot` lead to when none of its creatures is in view; it doesn't limit which kills count. L1 names the Quietfall Wreck. Why: walking the moon path, L1's pointer had nowhere to point once the pad's Glimmerhops were behind the player (its hunt has no NPC area), so neither a player nor the live harness could find the wreck.
- **D-fix-moon-3 (2026-11-14):** long weapons turn into a carry grip while running, sprinting and rolling (#63): the block grip's mechanism generalised (`Avatars.ts` `HELD_GRIP_DEG`, poses `block` and `carry`, `heldPose(clip)`), a turn about the hand socket's Y axis after the mount: Riverstaff, Yew Longbow and Winged Boarspear 80°, Emberglass Staff 75°, Bearded Axe 90°, eased in and out over 0.15 s. Aim, cast, attack, idle and walk keep the mount. Measured with the props clip check (`prop_check.py`'s maths, many rotations per process) on Hexwick and Kappa, sculpted models: run and sprint go from 8.5–9 cm into the head for every long weapon to no flag at all; the roll loses its 8.5–9 cm head flag, but the axe and the bow keep 4.5–6.6 cm into the right thigh and calf (6.3–6.6 at the grip itself, the same for all 18 rotations tried: the clip tucks the fist into the leg), the staff and the spear 2–2.4 cm. Why: the lane found a rotation about the socket's X axis worse and one about the weapon's own axis no help; Y was the suggested axis and clears the moving clips without new clips; the roll's remainder needs a weapon-class roll clip.
- **D-voice-fix-1 (2026-11-14):** spoken lines follow the latest request per speaker: a recording that finishes loading after a newer line (or after leaving the body) is dropped unplayed and never touches the subtitle; the subtitle is held from the moment the recording starts for its length plus 0.9 s; a speaker is busy until its playback ends (while loading, for as long as the first subtitle shows; text only, for the reading time). Why: review 2026-11-13 findings 1 and 2: out-of-order loads reversed dialogue, and a slow first download left the voice playing with no subtitle.
- **D-voice-fix-2 (2026-11-14):** decoded recordings are held in a 32 MiB least-recently-used cache (`SPEECH_CACHE_BYTES`), never evicting one that is playing or about to. 32 MiB is about 175 s of 48 kHz mono float PCM, some 40 lines at the median 4.1 s, more than every speaking character near you on one body says in greetings, farewells and idles; the full set decoded would be about 190 MiB, too much beside the renderer's textures on a 2020 laptop with 8 GB shared with the GPU. Why: review finding 4: the cache grew without bound.
- **D-voice-fix-3 (2026-11-14):** live music never schedules the past: a late timer tick skips the sixteenths that went by (the bar and phrase keep their place) and writes only the next 250 ms, at most 24 sources a tick (15 measured). Why: review finding 3: a ten-minute timer gap (a throttled tab) replayed 4,781 sources in one callback.
- **D-voice-fix-4 (2026-11-14):** the voice tool sets itself up with `node tools/voice/setup.ts` (pinned requirements, Python 3.11–3.13, models checked by sha256 and fetched only when missing) and checks the set by measurement with `node tools/voice/check.ts` (loudness within 1 LU of the set's median and 2 LU of −17, peak ≤ −1 dBFS, 0.8–8.1 s, pauses ≤ 1.2 s, pace within 35 % of the speaker's median). Nell's takes get a pause cap (her voice breathes under the gate between sentences) and every take is re-limited when the MP3 encoder overshoots. Why: review nit 6 (the setup lines didn't work on a clean machine) and the brief's "check the set by measurement, since nobody can listen".
- **D-progress-5 (2026-11-14):** the balance model counts every defensive tree node (max HP, roll charges, the guard with each blocking weapon's tier, Last Breath, Tonic Craft's heal and cleanse) in built-versus-plain fights, PvP and PvE, as expected effective HP; and a guard with every block node lets through at least half of what a plain guard does. Modelled honestly, the full Body branch with a guard weapon reached a 1.68 edge at level 20 against the 1.45 band, so the node numbers changed, not the band: Hardy ×1.12 → ×1.06, Tonic Craft ×1.4 → ×1.2, Iron Guard +15 → +5 block points, Keen Edge / Steady Hands / Attuned ×1.1 → ×1.08. Why: review finding 4; a band that leaves out half the nodes doesn't hold anything. If the owner wants stronger nodes, the band (BUILD_EDGE) is the number to raise.
- **D-sec3-1 (2026-11-14):** nothing the funnel does holds the game server's thread: the `/stats` report, the daily housekeeping (error pruning, the fold into `funnel_day`) and the boot-time count behind today's caps run in a worker thread with its own connection to game.db (`db/funnelWorker.ts`, driven by `db/funnelService.ts`: one job of each kind at a time, a timeout, a worker that dies after running a while is started again). The report is one linear pass over `funnel_step` in key order for every window (rows read as arrays); the fold writes each day's totals with a `meta:folded` marker in one transaction (the newest marked day is the watermark, re-checked under the lock), then deletes or marks the folded rows in 200-row transactions with a pause of at least four times each one's hold, so it can stop and resume anywhere; while the worker runs it checkpoints the WAL and the game's connection doesn't. The budget never queries on the game's thread (a day this process starts counts from its queue; the worker's count is added at boot). Chosen over incremental aggregates: the KPIs are cohort pairs over sliding windows with medians and a test-account flag applied on read, so keeping them incrementally would have meant redesigning every figure; the worker keeps the figures as they are and needs one file of messages. Node 24 runs a `.ts` worker with type stripping, under `node`, `tsx` and Vitest alike. Supersedes D-sec2-4's "chosen over a worker thread" for reads and housekeeping (writes stay on the queue). Why: review round three, blocker 1: one report over 160,000 rows took 49 s and the fold 41 s on the game's thread.
- **D-sec3-2 (2026-11-14):** the invariant is measured, not argued: `apps/server/test/funnel-stall.test.ts` fills a temporary game.db to the caps (40,000 visit and 40,000 account rows a day for retention + 3 days, about 2.7 M rows, plus a month of error reports) and runs the day's first write, `/stats`, housekeeping and shutdown, free and with another connection holding the write lock, while a 2 ms probe on the game's thread writes a row like a save. The asserted bound is 50 ms of the game thread's CPU between two ticks (and of the worker's CPU while it holds the write lock): CPU time, because on a machine at load 236 an idle process already sees 140 ms wall-clock gaps; the wall-clock figures are logged beside an idle run. `FUNNEL_BENCH_SCALE` (0–1) scales rows per day for a slow machine; the test refuses a scale at which the work itself (the same report run synchronously, each worker job) is under four times the bound. Why: review round three asked for a measured bound; at the caps the game thread stayed at 10 ms of CPU or less, while the same report run on the game's thread takes 4.6 s (the old quadratic one: 49 s at 160,000 rows, per the review).
- **D-sec3-3 (2026-11-14):** `FUNNEL_ENABLED=0` (default on) switches the funnel off: `/api/visit`, `/api/funnel` and `/api/client-error` answer 204 before reading anything, nothing is queued or stored, the room system isn't created, no flush timer or worker starts, `/stats` says it is off. The page takes 204 as "not now" for that page and keeps its steps, so the owner can deploy with it off and turn it on with a server restart, no new client. Why: the owner's launch-day safety switch.
- **D-sec3-4 (2026-11-14):** shutdown flushes the funnel queue the way the timer does (bounded slices, never a lock wait), retrying until one overall deadline (`FUNNEL_LIMITS.closeDeadlineMs`, 2 s); what is left is counted lost and logged once. `Accounts.close()` is async and `main.ts` awaits it. Why: review round three #3: 5,000 rows under a persistent lock took about seven hours.
- **D-sec3-5 (2026-11-14):** a step the page makes while it holds no live visit token (expired, or being renewed) belongs to no visit until the renewal answers, then joins that visit, the same one or a new one, exactly once. Why: review round three #4: a step made during a visit's replacement was tagged with the old visit and dropped.
- **D-sec3-6 (2026-11-14):** the dev sign-in key (#84) reaches the page without any request: the Vite dev server prints, under its URLs, `Dev sign-in codes: open http://localhost:5173/#fl-dev-key=…`, and the page opened from that link keeps the key in its origin's storage and clears the address bar (`net/devKey.ts`). A fragment is never sent, so no proxy, LAN neighbour or other site can obtain the key; the `/@firstlight/dev-key` endpoint and its guard are gone. One click per run for the owner. Chosen over refusing to start Vite on a non-loopback address: a proxy on the same machine forwards to loopback anyway. Production builds hold neither the key nor the fetch (the build scan still runs). Supersedes D-sec2-1's key delivery. Why: review round three #2.
- **D-sec3-7 (2026-11-14):** the scrubber redacts the values of an explicit list of credential keys (`CREDENTIAL_KEYS` in `shared/net/scrub.ts`: token, access/refresh/id/auth/session/csrf tokens, secret, client secret, password, passwd, pwd, passphrase, otp and verification/auth/reset codes, API and private keys, auth, authorization, session, session id, sid, signature, sig, cookie), in any case with `_`, `-` or nothing between their words, never a longer word that ends in one and never a bare `code` or `key`; the trailing-bracket check is linear. Why: review round three #5 and nit 6: `status_code=` and `shader code:` diagnostics were erased.
- **D-ship-12 (2026-11-14):** the launch funnel is off in production unless `FUNNEL_ENABLED=1` (on in
  development and tests, `0` turns it off anywhere). Why: GPT-6.1 Sol's fourth review
  (`docs/reviews/2026-11-13-security-fixes-round4-gpt-6.1-sol.md`) found that accepted client data with
  many distinct tutorial ids makes one day's fold a single write transaction that held the database for
  about 4 s on a loaded machine, blocking game saves; the gateway and the dev sign-in code passed. Turn
  it on after the grouping values are bounded and the game-write wait is measured.
- **D-perf-1 (2026-11-14):** the shared clips file ships only the channels the client plays: every
  joint's rotation and the pelvis' translation. `assets.ts` `slim()` already dropped every scale track
  and every other translation track as it loaded the clips, so they cost 590 KB of download and a
  977 KB glTF JSON parse for nothing. `tools/blender/chars3d/strip_clips.py` (both character builds,
  on the raw export) removes them; the shipped file was stripped in its JSON only, its compressed data
  copied byte for byte, and the 1,716 tracks the game plays compare bit-identical. Why: the first
  "bytes before the world" climb (#85); no picture or motion changes.
- **D-perf-2 (2026-11-14):** the vegetation GLB's two atlases are embedded as lossless WebP
  (`EXT_texture_webp`, required), not PNG: 2.03 MB → 0.88 MB, the file 2.35 → 1.20 MB, and it loads
  on every arrival. `tools/blender/vegetation/glb_webp.py` (run by the vegetation build) encodes with
  `cwebp -lossless -exact` (the colour under transparent texels kept, so cutout edges and mipmaps
  filter as before), decodes each image back and fails unless every RGBA byte equals the PNG's; the
  meshopt data is copied byte for byte. Every supported browser decodes WebP. Why: the "bytes before
  the world" climb (#85) with the same picture.
- **D-perf-3 (2026-11-14):** the wild sites' GLBs are meshopt-compressed (16-bit positions, 16-bit
  colours; the sites build runs the pinned gltf-transform 4.5.1 like the portus and vegetation
  builds): 1.49 MB → 0.61 MB for the three planets, the arriving planet's file fetched on every
  planet arrival. `WildSites.ts` decodes them and bakes each node's dequantising transform into float
  positions before its flat shading. Every one of the 29,824 triangles matches the old file within
  0.6 mm with identical colours. Why: bytes before the world on a planet arrival (#85). Over brotli
  the two are within 2 %; the gain is for raw and gzip transfer and the deploy.
- **D-perf-4 (2026-11-14):** instanced meshes and skinned bodies share their shader programs: the
  renderer reports a uniform-buffer limit of 0 to three's node builder (`render/sharedPrograms.ts`,
  WebGPU and WebGL2; `?uboinstancing` keeps three's choice). Below the limit three r186 puts an
  InstancedMesh's matrices and a skeleton's bones in a uniform buffer named after the node's id and
  sized by the count, so each instanced prop kind, its shadow, each skinned look and each trial
  marker compiled its own vertex program. Past it, three reads interleaved per-instance attributes
  and a bone texture, both named by position. Portus' arrival compiles 152 shader stages, not 190
  (vertex 101 → 66), on both backends; frozen-time stills match. Why: target 2 of the perf climb,
  fewer compiles during the arrival's warm-up with the same picture.
- **D-perf-5 (2026-11-14):** the portal vortex's tint, its destination's sky colours and the
  opening's size, and the pad beam's tint, are uniforms, not constants baked into the shader: every
  portal of one shape (arch or disc) and every pad beam runs one program. Same values (the same
  `THREE.Color` conversion). Portus' bench: 132 → 129 live programs; the arrival 152 → 149 stages.
  Why: target 2 of the perf climb (D-perf-4's census found the three Portus portals compiling one
  fragment program each).

- **D-story-1 (2026-11-23):** Mission chains are ordinary missions with `chain`, `step` and `requires` (shared `content/chains.ts`): the giver's server refuses a step until the one it requires is done in this life (`denied {reason: "requires"}`), and chains start over with a new life like every mission. A chain's steps can be given on any world and handed between givers. Why: the writer's story is told in steps across the worlds; one mission system (saving, tracking, trials, pointer) serves it instead of a second quest system beside it.
- **D-story-2 (2026-11-23):** "The Draft of First Light" is the main quest: the tutorial's end points at Bramwell Holt until its first step is taken, the journal's Story tab leads with it, and a finished step shows a story moment with the giver's completion line, spoken wherever the player is. Why: the brief asks for a visible main quest; a line heard far from the giver is the only way the hand-offs ("show Tomas Kerr on Lumen") reach the player as they happen.
- **D-story-3 (2026-11-23):** Story steps on Scoria wait for the planet lane; meanwhile a chain's next built step requires the last built one before it (P4 ← P2, XW5 ← XW3) and the journal lists the Scoria steps as "opens with that world". Why: without it the rest of The Cracked Arch and the main quest could not be played at all.
- **D-story-4 (2026-11-23):** The writer's mission rewards are kept as written: all missions now pay 40,560 XP per life, more than the 33,570 to the cap. `pnpm balance`'s route still credits only the nine guide missions, so no band moves. Why: the brief keeps the script's numbers unless they leave a band, and story steps are optional; content.md §5.2 records the totals for the lead's balance pass.
- **D-wild-1 (2026-11-14):** regions are named cells (`planet/regions.ts`, ~200 m apart, per-body kinds, neighbours differ) shared by the client looks, the cosmetic scatter, the region card and the server's populations; region scatter only adds walk-through kinds a planet already draws, appended after its older rules. Why: one deterministic answer for "where am I" on both sides, no collider moves (props stay at version 7) and no new draw calls.
- **D-wild-2 (2026-11-14):** ambient wildlife is client-only and draws through the NPC layer's part batcher (`partDrawers`), so it is online-only (the batcher lives in the NPC renderer, which needs a room). Why: no new material, pipeline or draw call while lane perf counts them; offline benches stay unchanged.
- **D-wild-3 (2026-11-14):** the food chain covers only Woolback and Dusk Wolf pack points (no Golden Hopbit in them); camps, beasts, bosses, eggs, arrival groups, Hopbits and staged/egg spawns keep their timers. Populations live per region cell; real wolves do the hunting where a pack is awake, the model does it elsewhere; predator kills pay nobody. Why: the issue's first version, with egg and mission spawns untouched.
- **D-wild-4 (2026-11-14):** Granny Gust is a beast-tier roaming mini-boss on Hollowmere (Whisper Fen) with her own brain (`npc/granny.ts`) and the charge attack as her dash; her lines are `npcSay` subtitles (no recordings yet); REGEN.PAUSED_IN gains `miniboss` so her quarry doesn't out-heal her between dashes. Why: reuses the attack system's telegraphs and hit rules; a lair boss (BossController) is more than a roaming mini-boss needs.
- **D-worlds-1 (2026-11-23):** merged `night/wild` (regions, wildlife, food chain, Granny Gust) into the expansion; its only conflict was `props.test.ts` (kept the base's 30 s describe timeout and wild's region-rule helpers). No review of it existed. Why: the brief's first step; its tests, typecheck and balance were green after the merge.
- **D-worlds-2 (2026-11-23):** world events are one `RoomSystem` per room (`world/worldEvents.ts`), switched on per body by the one table `WORLD_EVENT_BODIES` (a new body such as Scoria has none until it gets a row); their creatures are `spawned: "event"` (no per-kill pay) and the event pays one share per player, priced in `pnpm balance` as 0.5–2× farming XP per minute over its usual minutes. Why: server-authoritative, works on any body, one obvious switch, and rewards that can't be farmed by kill count.
- **D-worlds-3 (2026-11-23):** ring judging (`world/ringJudge.ts`) is shared by the race missions and the open races; the open race courses are shared data (`content/races.ts`) laid beside a pad and frozen by `races.test.ts`; best times go in a new additive `race_time` table (migration 15), read with the home leaderboard's exclusions (agents, test accounts, banned). Why: one judge, the board is the people's.
- **D-worlds-4 (2026-11-23):** the duel ring lifts the safe zone only for its two fighters while they stand in it (`BodyRoom.unsafeFor`, asked by `safeNow`), and combat asks `host.duels` who may hurt whom and turns a killing blow into a knock-out. Why: every attack, spell and damage gate already goes through `safeNow` and `canHurt`, so consent is enforced in one place; nobody can drop anything or die.
- **D-worlds-5 (2026-11-23):** seven more wild sites (two per planet, one on Lumen) appended to `WILD_SITES` after the first ten, so those keep their spots and item indices; three halls you walk into share one Blender builder (`hall()`), and Lumen gets its own `sites_lumen.glb` (its prefab and the hauler hull the Quietfall Wreck reuses; before this Lumen had no site GLB and drew the colliders). Why: the emptiest stretches get something to find, interiors for variety, and one builder instead of three.
- **D-planet-1 (2026-11-23):** Scoria, the forge-world, is a sixth body (`scoria`, R 850 m, 12 pads, levels 8–16) with a walled outpost (Anvil Rest), a shop, a guide and missions, reached through a fourth Portus portal (a plain ring on the plaza at 17 m, bearing 210° in the courts' frame, no masonry court). It is not one of `PLANET_IDS` (the original three that the Grand Tour medal and the eggs count), so no existing medal changes meaning; its looks, sky place, orbit (the outermost ring), music and lists are its own. Why: a new place for the story to stand in without changing what the existing players already earned.
- **D-planet-2 (2026-11-23):** Scoria's "water" is lava: ground under its water level, plus the Crucible Hearth's channel ring, burns (12%/22% of max HP a second wading/swimming, creatures 10%, the Kilnborn immune), server-side in a room system (`world/lava.ts`) with a `PF.BURNING` flag for the HUD and "the lava" as the killer. The terrain keeps every pad's ground above the lava out to 70 m, and Anvil Rest stands on a plateau level with its pad out to 44 m. Why: lava must never trap an arrival, and a hazard you can see and read beats an invisible one.
- **D-planet-3 (2026-11-23):** Anvil Rest is built by its own headless Blender script from primitives and noise (`tools/blender/scoria`), in the structure-site format the client already draws (no new renderer): its layout data lives in `content/scoriaOutpost.ts`, which `padOutposts.ts` (and its generator) includes. No breakable cover inside its walls (the plateau body skips pad 0's cover clusters). Why: the outpost kits the other outposts were packed from are not on this machine, and a build from primitives is our own work with nothing to license.
- **D-planet-4 (2026-11-23):** Mount Bellows stands 366 m from Anvil Rest (between pads 0 and 5) rather than at a face centre: on an 850 m sphere a 250 m peak sinks below the horizon past ~550 m, and the terrain is drawn to 520 m. Its smoke plume (a horizon landmark rising to ~1 km, lit from beneath) is what shows it from most of the planet. Why: the volcano must loom over the arrival and be a bearing from afar.
- **D-planet-5 (2026-11-23):** Scoria's boss is the Kilnwright (docs/story BIBLE §4) in the Crucible Hearth, built on the existing boss system: its Sluice Valves are the boss plates (the Receiver's window flow, here "Quenched"), Slag Pour is a split circle, Kiln Shift a raise; no arena cover yet and no new cosmetics. It is a boss of a non-`PLANET_IDS` body, so the boss firsts and the Hall get a Kilnwright entry but the Grand Tour does not change. Why: the bible's mechanics map onto primitives the server already runs and tests.
- **D-integration-1 (2026-12-01):** Merging `expanse/planet` into `expanse/integration`: appended content keeps the integration branch's lanes first and Scoria's after them (missions: the story's 21, then S1–S3; NPC_DEFS: Granny Gust, then the five Kilnborn; site prefabs and `BUILDERS`: the seven worlds-lane sites, then `s_*`). `PROTOCOL_VERSION` 8 and `PROPS_VERSION` 8 cover the whole 2026-11-23 run. Scoria gets world events (skyfall and surge round its wild sites, never in lava: `goodSpot` checks `lavaAt`; no herd, it has no woolbacks) and an open race (Cinder Lap, pad 2, a 45 m loop at least 3.8 m above the lava), but no regions or ambient wildlife yet (empty rows: a visual change for later). Bramwell Holt moved from (-16, -7) to (-26, -9) on the plaza, at the Hall of Firsts' front corner: the Scoria portal stands 2 m from his old spot (and the duel ring's edge is 1 m from the nearer spots). `StructureCollider.near` now checks bounding spheres, not only grid cells (the worlds lane's big site solids had widened every query to ~50 m). Why: never deployed, so the order is free; one bump for the run; the new body takes part in the shared systems where the data supports it.
- **D-story-5 (2026-12-01):** The story on Scoria lands after the planet lane: P3, XW4, XW7 and The Maker's Stamp are their own list (`SCORIA_STORY_MISSIONS`), appended after Orla Clinker's S1–S3, and the chain links D-story-3 bridged (P4 ← P2, XW5 ← XW3) are back to the script's (P4 ← P3, XW5 ← XW4). The main quest's last step moves its beacon 80 m below the Vent Terrace and ends on an epilogue that points crews to the Kilnwright rather than a step of its own. Why: ids stay append-only; the terrace is inside the boss's reach; the Kilnwright is a group fight the boss system already runs, and a chain step can't require a group to win it.
- **D-sitefix-1 (2026-11-23):** a wild site's floors are a draped part of its prefab: the Blender build puts floors, the chest and loose things on them in a `<prefab>_floor` node, the client lays each vertex on the terrain (its height plus the ground's height above the site's base at its x, z; `WildSites.drape`) and merges it into both LODs, and the prefab data lists the floors' footprints (`floors`). Grass and worn earth leave every site's floors and the ground under its ground-standing solids, on every body, from that data (`siteGrass.ts`). Why: the terrain under a site's footprint varies by ±1.5 m (the base is its median and the terrain is frozen), so a flat floor both floated and sank, and the grass mask only knew the outposts and the town.
- **D-sitefix-2 (2026-11-23):** the sites' interiors are lit by light baked in Blender into the vertex colours' alpha (every glowing piece is a lamp of its colour, halls add soft fills, rays keep it off what walls hide), drawn as emission (colour × alpha × 0.8 by day, 1.0 at lamplight) in the one site material. Why: no scene lights and no extra draw, readable by day and by night on every tier, and any new prefab (Scoria's) gets it from its glow pieces with no code.
- **D-integration-2 (2026-12-01):** the spoken lines ship as mono Opus in WebM at 9 kbps (speech mode, 60 ms frames; `tools/voice/lib.ts` VOICE_CODEC, the format in `voiceLines.json`'s `ext`), re-encoded from the 24 kbps MP3s with `generate.ts --reencode`: 435 lines went from 6.1 MB to 2.68 MB under the 3.6 MB budget, levelled again and peak-checked (`check.ts`: no outliers). A speech-to-text check (whisper small.en, 40 lines) recognised the 9 kbps files as well as the MP3s (9.2 % word error either way, all of it names and numerals). WebM rather than Ogg: Safari decodes Opus in WebM through `decodeAudioData`, Ogg only from 18.4 and not reliably; a browser that can't decode it shows the subtitle alone, as before. Why: the story's 172 lines took the voices over the budget, more lines (Scoria's) are coming, and below ~11 kbps MP3 drops to telephone quality where Opus stays clear.
- **D-integration-3 (2026-12-01):** the voices stay Opus in WebM (D-integration-2). Checked with `decodeAudioData` in an `OfflineAudioContext` on four lines, each also remuxed to Opus in MP4 (`.m4a`, +2.5 % bytes) and Ogg: Playwright's Chromium 156 and WebKit 27.2 decoded all three containers; Playwright's Firefox (Nightly, build 1555) would not start on this Mac ("Could not find profile folder"), and Firefox has decoded Opus in WebM for years. Playwright's WebKit is not Safari on iOS, so the player now also remembers decode failures for the session (`speech.ts` VOICE_DECODE): a line that failed isn't fetched again, and after two the format counts as unsupported and nothing more is fetched; the subtitles carry on. If a real iOS device fails, Opus in MP4 is the fallback (the same 9 kbps stream, remuxed, about 3.15 MB in all). Why: no container change without an engine that needs one; an engine that can't decode stops costing downloads.
- **D-planet-6 (2026-12-01):** Scoria's readability pass (lead review): lava glow only on the lava's shore (the last metre above it) with the pads' ground 2.5 m over the lava; the Kilnborn larger than life with lit seams and rims (Slagling x1.6, Kiln Hound x1.7, Glassback x1.2 with a crazed glass shell, Priest x1.15) and the Kilnwright 10.5 m; beyond 540 m of Mount Bellows a ~1 km far silhouette landmark with a lit summit stands in for it, because an 850 m sphere hides a 250 m peak past ~550 m. Why: on the stills the ground read as lava everywhere, the Kilnborn as dark shapes, and the volcano vanished from the far pads.
- **D-planet-7 (2026-12-01):** Scoria draws its own natural scatter instead of the shared vegetation pack recoloured: petrified trees (3 variants, ember cracks), basalt column clusters (2), obsidian shard clumps (2) and slag heaps (2), built from primitives and noise in headless Blender (`tools/blender/scoria/build_scatter.sh`) into one meshopt GLB (`assets-dev/scatter/scatter_scoria.glb`, ~108 KB, vertex colours, COLOR_0 alpha = glow, no textures). They stand in for its `deadtree`, `boulder`, `spire` and `rock` props at the same placements, scales and colliders (shared chunkProps untouched, so no PROPS_VERSION change), one InstancedMesh per model and level (`render/scatter.ts`, `propModels`/`propVariant` in `vegetationModels.ts`); the rock/boulder merge doesn't apply. Other bodies are unchanged, variant for variant. The Kilnwright reads as the boss from the arena's edge: a wide stance on slab feet, bronze pauldrons rimmed white-hot, a fan of five flame-breathing furnace flues across its back (flues, not a helm: BIBLE §4 rules out crowned forge-god helmets), a bigger core, ~12.8 m to the flame tips, and a painted pool of furnace light round it (`world/npcs/heatPools.ts`: one additive instanced disc, the game has no dynamic lights). Why: the lead's stills read the recoloured kit trees and rocks as another planet's, and the boss as a small pillar.
- **D-online-1 (2026-12-01):** a room drops any message type it has no handler for, counting it like a malformed message (20 in 10 s still disconnects), and the browser runs its world-event system only on bodies whose server runs one. Why: Portus has no world events, so the browser's `worldEventSync` reached a room with no handler and Colyseus closed the connection (4002) while the world was building; everyone who landed in Portus, the hub every new player starts in, saw "Couldn't reach the world". One stray message type must never cost a player their session.
- **D-online-2 (2026-12-01):** Granny Gust's "outran" medal counts every second you are in her sights, the dash that ends in her winded sit and the sit itself included, and she gives up from where she sits once the time is reached. Why: the third dash's seconds went uncounted and she could only give up while running, so the medal came up to a cycle (~12 s) late, depending on her random first dash; that was also the unit test's 50 % flake.
- **D-online-3 (2026-12-01):** journey J10.1 (two real guests in two browser contexts: see each other, a phrase, a party invite while a duel offer stands, a duel to a knock-out, Scoria together) joins the deploy gate on both renderers, as do J9.1, J-story, JW.1 and JW.2; JW.2 now runs the race course on foot (a teleport during a run voids it since the worlds review), and the gate runner accepts the `JW.n` and `J-story` ids. Why: the build has to be shown working for people playing together before anyone is invited to.
- **D-online-4 (2026-12-01):** requests that carry our tools' secret (`x-loadtest-secret`, the journeys and bots, D-home-6) skip the funnel ingest's per-address limits (visits, funnel posts, error reports); the overall and per-visit limits still apply, and a wrong secret counts as a person. Why: a full gate run opens ~50 fresh browsers from one address in ten minutes, and the 10-visits-per-address limit answered the last journeys with 429s (smoke's "no console errors" and Jfail.8 failed on it); a person never sends the secret.
- **D-balance-9 (2026-12-01):** The story's XP is the script's × 0.25 (rounded to 5; coins and items unchanged), superseding D-story-4: the 28 steps pay 9,305 XP (was 37,070) and all 46 missions 28,945 (was 56,710). `pnpm balance` runs two players (`ROUTES` in `tools/balance/model.ts`): one who skips the story (the nine guide missions and the wild sites, as before) and one who also does every chain step from the low end of its recommended range, never before the step it requires. The route is now a clock: missions take time like wild sites (a hunt its kills; anything else 90 s out from the giver and its task), anything open at the player's level is done before farming, and XP past a level carries on (the old route dropped it; that alone moved the skip-story cap from 74.6 to 65.3 min, and the mission minutes to 75.9). New bands for the story player: level 2 ≤ 2 min, level 5 ≥ 7, the cap 60–150, the shop gates, no chain step reached only at the cap, and the missions on its route paying 45–60% of the XP to the cap. A quarter is the largest round scale that keeps every step's XP below the cap (0.27 puts MR4 at it) and lands the share at 0.58; the story player reaches level 5 at 13.3 min and the cap at 112 (the skip-story player 10.6 and 76). Why: with zero-minute missions any story XP is free and no scale keeps the cap ≥ 60 min, which no player could do; counted in minutes, the script's XP was not a fast lane (cap 87.5 min) but overshot: the story player hit the cap with six steps left, 15,450 of the story's XP counting for nothing. The story player's level-5 ceiling and the step check stay the skip-story player's, since a level the story fills with its own steps is content chosen, not a wall.
- **D-balance-10 (2026-12-01):** Scoria's near-town pressure matches the other planets': Anvil Rest's arrival brood is 3 Slaglings (was 4) at 66 m from the pad (was 58), 33 m out of the north gate; its 2 Kiln Hounds stand at 120 m (was 80), 122 m from the brood; Scoria's wilds are at Hollowmere's density 0.25 (was 0.3) with Slagling broods of 3–5 (was 4–6). Measured from the spawn builder: before, the north gate had 6 hostiles in two packs within 60 m (4 Slaglings 25 m out, the hounds behind them), where every other walled planet has at most one pack of 3; beside pad 7 two broods of 6 within a Slagling's 24 m swarm reach woke 6 at once (Hollowmere, Meridian and Lumen pads: 4 at most); the planet carried 106 hostiles per km² against Hollowmere's 90 and Meridian's 57. After: one pack of 3 within 120 m of any gate, at most 4 roused near any pad, 84 per km², wild broods 3.2 on average (Hollowmere's). Sight, hearing, the swarm's 24 m and the 40 m leash stay as they are (the same as every planet's, and the swarm is the Slagling's identity); `npc-spawns.test.ts` now holds the gate and pad limits for every planet. Why: a level-16 play-test died to Slagling swarms by the gate within seconds; `pnpm balance` models fights, not where packs stand, and its Slagling rows were in band (an on-level pack is beaten with a margin of 4), so the crowding was placement and density, not the creature.
- **D-balance-11 (2026-12-02):** The story's XP follows a farming floor, superseding D-balance-9's flat quarter: each chain step pays at least **0.38 ×** what farming the best area for the level the story player does it at would pay in the step's minutes on the model's clock (its turn-in plus a hunt's kills; `storyStepPay()` in `tools/balance/model.ts`), and never less than D-balance-9's quarter; a step under the floor at a quarter is raised to the smallest multiple of 5 that meets it. Six early steps are: P1 40 → 70, XW1 55 → 60, AC2 60 → 85, AC3 95 → 165, HM1 165 → 235, LM1 140 → 225 (the other 22 keep their quarter; coins and items unchanged). The story pays **9,590 XP** (was 9,305) and all 46 missions 29,230 (was 28,945). The story player reaches level 5 at 13.3 min and the cap at 112.3 min, as before (MR4 still takes it there; no step at the cap); the missions on its route are 59% of the XP to the cap (was 58%); it earns **3,340 XP past the cap** (was 3,055: two wild sites, `shelter_seventeen` and `long_haul_wreck`, are done at the cap on both curves); the lowest step pays 0.38 of its farming (AC2, AC3, HM1; was 0.22, P1 and AC3). The player who skips the story is unchanged (10.6 and 75.9 min, nothing past the cap). The route now counts its XP past the cap (`RouteRun.wastedXp`, in the report), and two bands hold this: `xp.story.floor` (every step below the cap ≥ 0.38 × its minutes' farming) and `xp.story.wasted` (≤ 3,360, the quarter's 3,055 + 10%). Why the floor is 0.38 and the late steps can't rise: the story player never farms. The nine guides and the twenty wild sites already pay it 24,250 XP, 72% of the 33,570 from level 1 to the cap; the 28 steps take 66.5 min worth 17,277 XP of on-level farming and paid 12,325 at a quarter, already past the cap (0.27 put MR4 at it). Every XP added to a step is one more past the cap, so a curve can only move XP between steps, and since no step may pay less, only add it. A floor of 1.0 × farming would pay ~15–16k, put MR3 and MR4 at the cap with 8–9k XP past it and the share at 0.76–0.79, as bad as the flat half; 0.39 and up (with no step under its quarter) take the XP past the cap over 3,360 (0.39: 3,365; 0.4: 3,390; 0.45 also puts MR4 at the cap); 0.38 is the highest that passes every band. The early steps are where the quarter was worst against farming (P1 0.22, AC3 0.22, AC2 0.27, HM1 0.27) and cheapest to lift, so the floor lands there: the front-loading is the floor's own. Raising late steps needs room on the curve, which only a change for both players can make (less guide or wild-site XP, or a longer curve).
- **D-polish-3 (2026-12-02):** By day the sky fill's ground colour gains the sunlit ground's bounce: the key's colour × its strength × the sun's height (sine of its elevation) × `DAY_BOUNCE` 0.3 (`render/environment.ts`), nothing at night (the moon keeps D-polish-1's bounce). Why: walls turned from the sun at the wild sites read near black (Shelter Seventeen's concrete at sRGB 2,7,29; the Old Toll Hall's limestone dark teal). The cause was the light, not the meshes (normals and winding checked, a white wall in the same shade read mid-grey): the fill's fixed ground colour gave a vertical face about a tenth of the sunlit side's light, and the Neutral tone mapper's toe crushed what was left. Up-facing surfaces see the sky and are unchanged; a sunlit wall gains about a fifth. One uniform colour per frame, no shader change.
- **D-polish-4 (2026-12-02):** The Glassback is a six-legged crawler, not a glass slab: a slag thorax and abdomen on six two-part legs splayed wide, a domed dark-glass carapace with three molten seams and a crest of four obsidian spines, a short tail with a molten tip, and its front shield (tagged `shield`, it still falls away when broken) is a V-shaped glass cowl with white-hot rims over a head with ember eyes, a jaw and obsidian mandibles. 37 parts (budget 40), same primitives and materials. Why: play-test reviews said it read as a slab at gameplay distance; the cowl and the head under it show its facing from any side.
- **D-polish-5 (2026-12-02):** The Sunken Barrow's mound is a flat-based dome whose underside is the chamber's ceiling at 4.05 m, just over the roof solid (the camera stops under that), with black-oak beams under it; the wall stones are taller so their tops reach into it, and a ring of inward-facing slate just behind the stones lines the chamber from under the ground to the ceiling, open only over the mouth. Solids unchanged. Why: the old mound's flat bottom hung at 1.5 m, so the third-person camera sat inside the mound and saw the sky through its back faces, and chinks between the stones' tapering tops showed sky too.
- **D-polish-6 (2026-12-02):** The Weeping Crypt has a crypt's profile: a tall front gable with coping and an obelisk finial over a blind arch with a glowing fen-light rose above the door, a lower back gable, spired pinnacles on every buttress and at the front gable's feet, and leaning gravestones in the grass either side of the approach (draped). All of it outside or above the hall's solids, so collision is unchanged. Why: it read as a plain block.
- **D-polish-12 (2026-12-04):** Shade reads by day, by three changes that each cost nothing per frame. (1) The tone mapper is Neutral with its toe as a uniform (`render/toneMap.ts`): 0.45 of three's toe by day, all of it at night (`DAY_TOE`, blended by the night factor). (2) The day bounce `DAY_BOUNCE` is 0.42 (was 0.3), and the sun's height in it never counts as less than 0.3 (`LOW_SUN_BOUNCE`), so a low sun still fills shade; Hollowmere's fill lights from all round like its fog (ground colour 0x7c62b8, near its sky colour, intensity 1.5; was 0x2a2030 at 1.3). (3) The wild sites' vertex colours are lifted once at load, colour ^ 0.72 (`SITE_ALBEDO_POWER` in `world/WildSites.ts`; glow meshes untouched). `?oldshade` gives the old toe, bounce and site colours for A/B. Why: shade walls still read charcoal after D-polish-3. Measured, the cause was three steps compounding: a wall turned from the sun gets only the fill (about a quarter of a sunlit wall's light); three's Neutral then squares everything under scene value 0.08 (out = 6.25 x²), which is exactly where fill-lit surfaces sit (Shelter Seventeen's front wall: scene 0.05 → 0.016, sRGB 34); and the sites' albedos were dark (the build's palette is display colours: concrete 0.60 reaches the GLB as albedo 0.32, slate 0.27 as 0.06). The night keeps three's toe because D-polish-1's night floor was tuned on it.
- **D-polish-13 (2026-12-04):** A hall with a whole roof (the Weeping Crypt; `hall()` with `broken=0` in `tools/blender/sites/build_sites.py`) has a deck under each roof slope, inside the panels' thickness. Why: the seam the run log suspected is real: the roof is five panels a slope with 5 cm joints between them, and from inside each joint showed the sky as a bright line. Only `sites_hollowmere.glb` changed (24 triangles more); solids unchanged. Rebuilt with `tools/blender/sites/build.sh`.
- **D-polish-14 (2026-12-04):** The walk-in halls' walls are coursed stone (`Kit.masonry` in `tools/blender/sites/build_sites.py`): rows of blocks, every other row shifted half a block, each block its own shade, with a stone in eight a shade off; 0.7 m courses of 1.4 m blocks at the Old Toll Hall, 0.6 × 1.2 m slate at the Weeping Crypt, 1.3 × 2.6 m poured panels at Shelter Seventeen. The sides are shared-vertex grids (no edge ends on another's middle, so nothing shows through), the part under the ground is one row, and the side walls now stand between the front and back walls instead of through them (coplanar faces of two shades would flicker). Solids, spots and every other prefab's bytes are unchanged (the prefab's random stream moves as the plain box moved it). Why: with the shade fixed, the stills' weakest thing was that each wall was one quad of one colour and read as a painted slab, not stone. Cost: no texture, no shader, no draw; triangles per site LOD0/LOD1 toll hall 2,080/1,434 → 4,336/2,134, crypt 2,548/1,530 → 5,168/2,336, shelter 3,132/2,062 → 4,108/2,342 (one site is in LOD0 range at a time); the three GLBs grow 104 KB in all (1.33 MB of the 1.5 MB budget).
- **D-light-1 (2026-12-04):** The tone mapper's toe is the third input of its function (`softToeNeutralToneMapping(color, exposure, toe)`), passed at the call; a tone-mapping function with a layout never reads a uniform itself. `?oldshade` leaves three's own Neutral registered. Why: both reviews found the blocker: three caches such a function as text once per backend, with the uniform names of its first build, so after any second post build (a tier change, photo mode, a post toggle) the toe was unbound or read another uniform (a compile error or a wrong toe). `shaders.test.ts` now builds the post chain through one `RenderPipeline` across tier changes and photo mode on both backends and checks the toe's binding in each.
- **D-light-2 (2026-12-04):** The sites' albedo lift (D-polish-12, colour ^ 0.72) is one pow per vertex in the lit material's vertex stage; the cached geometry keeps the colours as built, and the baked lamplight (colour × alpha) and the glow meshes read those. This replaces "lifted once at load". Why: the lift at load also raised the emission (a Weeping Crypt vertex: 0.0061 → 0.0212), so lamplit halls were about three times as bright at night; in the shader the night is as it was, nothing can be lifted twice on re-entry, and `?oldshade` is a material switch.
- **D-light-3 (2026-12-04):** A look may carry `sunFill` (the fill's ground colour and intensity while the sun is the key); it fades out with the sun's key (gone from night 0.4), and the dusk-to-night blend starts from the look's plain `hemiGround`/`hemiIntensity`. Hollowmere's brighter day fill (0x7c62b8 at 1.5) is its `sunFill`; its plain numbers are back to 0x2a2030 at 1.3, and `?oldshade` now turns the sunlit fill off too. Why: Hollowmere's sun never goes far under (its deepest night factor is 0.94, not 1), so with the day fill in the plain numbers about 6% of it reached the night. Its night light is now exactly what it was before D-polish-12 (tested with, without and with a far brighter `sunFill`).
- **D-light-4 (2026-12-04):** Coursed stone (D-polish-14) varies in value only: one factor a stone, a spread of ±5% at the Old Toll Hall, ±6.5% at the Weeping Crypt and ±2.5% at Shelter Seventeen (half of before), the odd stone in eight at 0.93 or 1.05 (was 0.86 or 1.1), a block weathered as one piece with half the streak depth. Why: the walls read blotchy, like camouflage, and some stones were green or pink: the odd stone's factor was drawn once per colour channel (a bug, not the lamp tint). Triangle counts, solids and the other prefabs' bytes are unchanged.
- **D-map-5 (2026-12-04):** The map (M) is an explorer's printed chart of each body (#71), and the minimap is drawn from the same ground. **Ground** (`ui/mapRaster.ts`, look in `ui/mapChartStyle.ts`): a height tint per body in its own key hue (Arcadia meadow green to straw to snow, Hollowmere sage to mauve, Meridian salt through orange to oxblood, Scoria ash over basalt with glowing lava, Portus mown green, Lumen grey), the named regions' ground showing through in the lowlands, hillshade from the north-west over a 4-texel slope (the old per-texel slope speckled), water by depth. The atlas also keeps the ground height (1/16 m), and each view draws from it what must stay one pixel wide at any zoom: contour lines (2, 5, 10, 20 or 50 m, the smallest that is at least 3.5× the view's metres per pixel; every fifth heavier), the shoreline in ink and a pale surf band. Site plans (the Portus town, pad outposts) keep their paving, walls, roofs and trees in chart colours; those are the only roads the world has, so no others are drawn. **Ink and paper**: names are warm near-black ink on a paper halo for the land (places, peaks; water and lava names italic in blue or dark red; region names in spaced capitals at 46% ink) and on small paper plates with an ink edge for what you act on (pads, portals, people, lairs, wild sites, missions, the waypoint, party members, events with a colour chip). **Type scale**: Barlow Semi Condensed 14 px (13 px when the map is under 520 px wide), weights 600 and 700; nothing smaller. **Markers**: one inked family, also on the minimap: pad (warm disc with a house for the outpost, teal for discovered, an open dashed ring for undiscovered), portal ring, gold "!" for mission givers and a coin for shops, red horned diamond for a boss lair, bronze doorway for a wild site, capped triangle for a peak, gold star for a mission, the magenta waypoint diamond, and you as a white arrow along your facing over a cone of light along the camera's heading. **By zoom** (ground metres per pixel): pads, places, peaks, lakes, lairs, missions, the waypoint and you always; portals to 3.2; undiscovered pads' names to 3.6 (their rings always); region names from 0.3 to 1.7; the outpost's people and shops to 1.1 (always on Portus), so the whole-globe view names the pad, not six people on top of it. Names never overlap: the placer (`ui/mapLabels.ts`) tries beside the marker, then stacks above and below, keeps off the rose and the scale bar, and drops the lower priority name; an area name sits centred on its ground or is left out. **Furniture**: an eight-point compass rose that turns with the map (N in brass), a four-part scale bar, a 30° graticule and a brass rim with a halo of air on the whole-globe view, a brass double rule round the panel, and "N% charted" beside the body's name. Why: the owner's "map doesn't look good": the old map painted the game's terrain palette with per-texel shading (garish and noisy) and put every name on a dark chip over the thing it named.
- **D-map-6 (2026-12-04):** Fog of war is the player's own memory of a body, client-only (`ui/mapFog.ts`): a bit mask on the six cube faces with cells about 24 m across (33 per face edge on Arcadia, at most 64, so a body's mask is at most 3 KB of bits, 4.1 KB as stored text), in localStorage as `fl.fog.<account or guest id>.<body>`, for the four most recent players on the device (`fl.fog.players`; older ones are dropped). Ground within 135 m of you is seen (checked every 0.4 s, lifted after each 6 m walked), and so is the ground round every pad you have discovered and every wild site you have found, so a character who explored before this shipped opens a map with those places already lifted. The veil is parchment with 13% of the ground showing through and a soft, wandering edge, drawn by the atlas worker per view; under it the map hides the names of places, peaks, lakes, lairs and regions, and still shows pads (as undiscovered rings), portals, the outpost's people, missions, the waypoint and your party, because those are where the game sends you. Portus has no fog. It is kept by account, not by life: dying doesn't make you forget the land. No protocol change, nothing on the server. Why: the owner asked for fog over what hasn't been visited; keeping it on the client costs the server nothing, and losing it with a cleared browser only veils the chart again.
- **D-map-7 (2026-12-04):** The atlas worker keeps the last three bodies' atlases (at most 9.4 MB each: colour and height for 6 × 512² texels), so going back to a planet draws its map at once instead of baking it again; a bake interrupted by travel carries on from the faces it had. Bake and view cost stay in the worker: the main thread draws one image and the markers. Why: the brief's "built once per body"; before, every arrival baked again.
- **D-map-8 (2026-12-04):** A guest's fog goes with them into the account they save into, and nowhere else. When the room closes with `MERGED` (4101), the map client tells the fog store to expect a merge; the next player id set within two minutes takes the guest's masks (OR-ed into its own, body by body), and the guest's keys and index entry are removed. Logging out or signing in to another account keeps the masks apart, as before. The store also stays within four players' masks whatever happens to `fl.fog.players`: a damaged index is rebuilt from the keys in storage, offline play ("local") counts as a player, a tab whose player was evicted comes back into the index when it next saves, and a mask no listed player owns is dropped. Unsaved cells are written by a trailing save a few seconds after the last reveal and when the page is hidden; a write that fails (quota) is kept and tried again. Why: Sol's and Neon's review of #71 found the walked route vanished on save (only the discs round known pads and sites came back), the last seconds of a walk were lost on reload, and the four-player bound failed in three ways.
- **D-map-9 (2026-12-04):** A closed map holds nothing, and a broken atlas worker is replaced. Closing the map (or leaving the body) frees its ground image, disconnects its resize observer and lets go of its requests to the worker (`mapAtlas.release(owner)`: a late image is closed, never drawn); opening it again asks afresh, at the cost of the paper background for the first frames. The minimap does the same on travel. If the worker throws or a bake fails, every waiting view gets "not drawn" and asks again after 0.25 s doubling to 4 s; the worker is replaced after 0.4 s, 0.8 s, 1.6 s (three times in a row at most, counted afresh after a complete bake) with the body's bake and the player's fog sent again; after that the map stays blank for the visit and says so in the console. Every render request is answered, also one that throws, and a view drawn before the last face was baked reports the face count it was drawn from. Until a player's fog reaches the worker a body is drawn fully veiled, and the worker forgets every mask when the player changes. Why: the review found a session-long wedge after one worker error, an image marked complete that wasn't, another player's fog on screen for a moment, and bitmaps of up to 2.9 MB kept after close.
- **D-map-10 (2026-12-04):** Each region name shows once per view, on the patch of it nearest the middle of the view that has room (label groups in `ui/mapLabels.ts`); the next nearest patch is tried when another name is in the way, and the name is left out when none fits. A marker is drawn, hovered and clicked by one rule (`markerShown`), so the guide, shops and portal that the whole-globe view hides can't take a click meant for the pad they stand by. The map takes pointer events: one finger drags, two pinch, a tap is a click; it has a Close button, and focus returns to where it was. The minimap hides a boss lair until its ground is seen, as the map does. Why: the lead's review of the stills (a planet's four region names repeated up to four times each read as clutter) and the reviewers' findings on touch, the hidden markers and the lair.
- **D-map-11 (2026-12-04):** Hill shading reads the slope at two spans, 68% from about 30 m and the rest from the 4-texel span, and Hollowmere's and Scoria's height ramps were redrawn: Hollowmere spends its contrast in the first 15 m above the water (wet moss, pale reed, straw) before mauve stone, with its dark region grounds lifted half-way to paper; Scoria's flats are pale ash against dark basalt rises. Why: on gentle country the fine span alone shaded the ground's metre-scale bumps, so Hollowmere's explored chart was muddy, uniform noise between the lakes. Meridian and Arcadia keep their ramps; their mesas and ridges lose a little edge and gain the same calm.

- **D-eco-1 (2026-12-04):** Use the existing region cells and neighbourhood edges for a per-copy forage and population ledger for open-world Woolbacks, Hopbits and Dusk Wolves (rates and supply bands in content §3.9). Keep authored and egg groups pinned. Share each cell's integer population across nearby wildlife slots, and fill defeated slots with newly bred or incoming animals walking in from dry cover. Wolves hunt visible eligible prey and leave a carcass using the existing animation field. Save the ledger and vacated slots with NPC copy state and read the older Woolback/wolf snapshots. Why: the earlier hybrid timer depended on clearing a fixed group, and natural wolf homes rarely overlapped herds. Finite local populations, nearby dens and bounded crowd scaling make encounters visible while the rest of a planet runs as counters.
- **D-eco-2 (2026-12-04):** Supersede the population, activation and persistence rules in D-eco-1. Each slot has one resident at base capacity. Grazers breed over minutes and gain a limited crowd capacity bonus. Wolves follow prey and thin after sustained scarcity. Crowds can deplete a herd, which recovers through births and regional migration after hunting stops. A group wakes from the ledger in cover and spends an arrival only to refill a killed vacancy while active. The same NPC draw distance applies to both client and spawn visibility, and walk-ins require a dry, clear path. Current snapshots store the ledger. Legacy Hopbit vacancies seed it before bounded catch-up. Why: the old tuning increased hunted populations and could leave a full ledger with permanently empty wildlife slots.
- **D-eco-3 (2026-12-04):** Give wolf dens access to distance-weighted prey within 300 m across regional boundaries. Use timer respawns for dens without reachable grazer habitat. Bound entry work per scan, rotate blocked searches, and screen trails for protected sites and third-person sightlines. Give intercepted wildlife a local leash and enough time to walk home. Why: den and region boundaries can separate predators from nearby prey, and bounded searches let crowded rooms recover wildlife without concentrating work on one tick or one blocked slot.
- **D-perf-6 (2026-12-04):** Each tier caps its default 3D canvas (Low 0.90 Mpx, Medium 1.45 Mpx, High 2.10 Mpx, Ultra 3.70 Mpx). Settings scales the capped tier baseline and the ladder multiplies after the cap. URL and F3 scales retain the explicit scale × ladder calculation with native DPR clamped last. Older saved scales predate source tracking and use that explicit formula until the player changes the Settings slider. Screenshot dimensions follow the forced draw, including a pending resize. Why: #87/#49. Lowering the Settings slider reduces pixel fill below the tier default while DOM text and HUD stay at native DPR.
- **D-perf-7 (2026-12-04):** The resolution ladder uses fresh WebGPU pass-union timings and checks plausibility only for summed timings. It estimates refresh cadence from fast intervals observed in consecutive windows, uses the browser’s presentation timestamps, and requires two consecutive slow windows. Mixed cadence with at least 8% missed refreshes catches a 55 fps stream on a 60 Hz display. A stable 50–60 fps cadence can hold its rung, and a consistently slow start above 22 ms can still step down. Visibility and manual measurements clear stale timing samples. Why: #87. Overlapping sums and vsync quantisation distorted the M1 ladder’s decisions.
- **D-perf-8 (2026-12-04):** High and Ultra use separable seven-tap GTAO denoise into two depthless R8 targets rounded to the AO resolution. The passes read the scene camera’s current clip planes and sample at explicit LOD zero. The resolve reads full-resolution depth to keep clear-depth pixels unoccluded and weights the four AO texels by depth. The older modes remain available to the GTAO bench. Why: #66. The original full-resolution inline denoise ran in bloom and the composite. The lane’s same-build A/B in the fix report measures the effect of changing the denoise mode at a fixed view and pixel count.
- **D-perf-9 (2026-12-04):** Eliminated the top heap-profiler JS allocation sites in `GrassSystem.fill` (inlined bit-for-bit identical mulberry32 PRNG and vertex indexing, `Math.sqrt` instead of variadic `Math.hypot`), `GrassSystem.update` (reused `keep` Set and `wanted` array, removed per-cell corner tuple arrays and out-of-range key strings, O(1) pop), `world/siteGrass.ts` (removed `...spread` on `townCoords`/`siteCoords` and `Math.hypot`), `render/gpuUnion.ts` (no regex or per-resolve Map/tuple allocations), and `world/Planet.ts` (reused `grassChunkList` instead of per-frame generator). Why: #49/#87 — cut `GrassSystem.fill` allocations 69–77% (65 → 15 MB on Portus, 30 → 9 MB on Arcadia/Hollowmere per 15 s) and `siteGrass` 57%, reducing GC-pause risk and main-thread frame time.
- **D-perf-10 (2026-12-04):** Streamed liquid patches are grouped into 2×2 chunk tiles on each cube face. After unloads, a dirty tile rebuilds at most four patches. The original per-patch horizon tests and position-derived frustum spheres determine which index ranges each tile submits. A camera turn updates the affected index ranges without rebuilding vertex data. Why: #49. Face-wide rebuilds recopied unrelated patches and could submit water outside the view. Draws now batch only the patches selected by culling.
- **D-perf-11 (2026-12-04):** The ladder can relearn a slower presentation cadence after three tightly clustered windows with trusted GPU headroom and a median of at most 22 ms. Recovery still follows the up-step hold-off. Why: #87. A 120 Hz display mode could leave a healthy 60 Hz session stuck at reduced resolution.
- **D-perf-12 (2026-12-04):** Both GTAO blur axes and the resolve classify each reduced-resolution AO texel using GTAO's nearest-of-four depth footprint. The destination reads one full-resolution depth texel. Both blur axes sample their six offset AO taps at mip zero. Why: #66. A single depth sample could label a foreground AO texel as background, and three r186 could drop the horizontal tap offsets when cloning the AO texture node twice.
