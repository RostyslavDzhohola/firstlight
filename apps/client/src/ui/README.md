# FIRSTLIGHT UI kit

Plain DOM + CSS (D25). The look is the design verdict in `docs/design/ui-judging.md`: Entry B's system
("first light": muted ink menus with one warm horizon line, a HUD made of light over dark scrims, warm
80s arcade sprites for anything the player owns, cold mono only for Meridian Oversight).

See every screen and state with mock data, no server needed: run the client dev server and open
`/ui-gallery.html?screen=hud&nav` (screens: landing (the home page with mock data), home-guest, loading, charpick, hud, hud-oversight, death,
menu, settings, save-code, players, compass, wheel, shop, inventory, inventory-drag, moment-level, arrival, hud-full, hud-combat, og (the share image), onboarding,
onboarding-attack, onboarding-portal, onboarding-done, kit-inventory, kit-onboarding, …). Add
`&live` to keep animations running, `&low` for the Low-tier look and `&blur=1` for the old blurred look.

## Rules

- **Classes, not inline styles,** for anything static. Inline is fine only for dynamic values
  (`el.style.setProperty("--fill", "0.42")`, positions from projected 3D coordinates).
- **13 px minimum** (`--t-xs`). **Colour is never the only signal**: add text, a number or a shape
  (party slots always show their number, rarity has ● ▲ ◆ ★, weak points get "!").
- **Warm = yours** (arcade frames, hotbar, toasts, bubbles) · **photon = world info** (compass, missions,
  prompts) · **red hatch = hostile** · **cold mono = Oversight**. Don't mix inside one component.
- **Per-frame updates touch the DOM only when a value changes** (cache the last value). Fills use
  `transform: scaleX(var(--fill))`, never `width`. No layout reads in the frame loop.
- **No glow filters on things that update every frame.** **No live backdrop blur** (D-ui-1): surfaces
  use the flat tokens (`--panel-bg`, `--hud-scrim`, `--scrim-bg`; their `*-blur` partners are `none`).
  `?blur=1` (`fl-blur` on `<html>`, `look.ts`) brings the old blurred look back for A/B recordings;
  `styles/flatLook.test.ts` fails on a new blur anywhere else. The Low tier (`fl-lowfx`) also drops the
  vignette's and death screen's grayscale backdrop filters.
- **One banner at a time.** Anything a player earns goes through `hud.moments.push` (the queue), never a second
  banner element. Holo frames take their corner and accent colour from `--world` (the HUD root's `data-body`).
- **HUD roots** carry `.fl-hud` or `data-hud` so photo mode (Shift+P) and the pause menu hide them. Menus and overlays don't.
- **Full-screen overlays that free the mouse** call `overlayOpened(name)` / `overlayClosed(name)`
  (`ui/dom.ts`) so the Esc menu doesn't pop over them. When the last one closes without taking the
  pointer back, the game shows the "Click to look around" hint (`ui/pauseFlow.ts`, D-controls-3).
  Close on Esc with `game.input.lock()`: the overlay freed the pointer itself, so Chrome lets the page
  take it back without a click.
- **Keys:** every binding is in `game/keys.ts` (no F-keys, D-controls-2); hotkeys are read with
  `input.hit(HOTKEYS.x)` in the frame loop or `hits(HOTKEYS.x, e.code, e.shiftKey)` in a listener.
  Gate keys that act in the world or open panels on `input.inPlay`, not `input.locked`: the pointer
  may be free with the "Click to look around" hint and the player is still playing (D-controls-4).

## Files

| File | What |
|---|---|
| `styles/tokens.css` | Variables (colours, type scale, spacing, radii, motion, z-scale) on `:root` and `.fl-ui`, fonts |
| `styles/components.css` | Primitives: panel, holo, buttons, keycaps, chips, bars, tier pips, forms, tabs, table, tooltip, overlay/modal, wordmark, Oversight and arcade frames, icons, portraits, pips, rarity |
| `styles/icons.css` | 50 line icons: `<i class="li li-mic"></i>` (take `currentColor`) |
| `sprites.ts` | 16×16 pixel sprites as editable maps; `installSprites()` adds `.px-<name>`; `itemSprite(id)`, `portraitSprite(starter)` |
| `styles/kit.css` | Inventory and onboarding pieces (below) |
| `styles/compat.css` | Legacy `.fl-overlay > .fl-panel` markup gets the kit's centred card |
| `dom.ts` | `el`, `sprite`, `icon`, `button`, `keycaps`, `uiRoot`, `isolateKeys`, overlay registry |
| `hud.ts` | The HUD (API below) |
| `account.ts` | Save card, sign-in and name picker (API below) |
| `saveOffer.ts` | When saving is offered: the pure rules (unit-tested) |
| `loading.ts`, `loadingQuips.ts`, `styles/loading.css` | The loading screen: boot steps, tips, the compact mid-game card, the error with Retry, and the funny lines that rotate at the bottom of the full screen (D-load-5) |
| `share.ts` | `shareRow(parent, { onHideUi? })`: the share bar (Share / Email / Follow on 𝕏 when `VITE_X_HANDLE` is set / hide-UI eye), on the home page and in the Esc menu (6e) |
| `styles/home.css`, `../home/` | The home page (6a): `home.ts` fills the cards in `index.html` from `/api/home` and `/api/account/me`; `homeModel.ts` is the pure part; `leave.ts` goes home after a logout; `landing.ts` takes the page out under the loader and brings it back (D-home-8) |
| `map.ts`, `mapView.ts`, `mapMarkers.ts`, `mapRaster.ts`, `mapAtlas.ts`, `mapAtlasBaker.ts` | The map (M): projection (north = the compass's, `social/compassMath.ts`), markers and the one rule for what is drawn, hovered and clicked (`markerShown`), the per-body ground atlas (baked and drawn by `mapAtlasBaker.ts` inside `world/mapAtlas.worker.ts`), and the worker's client (owned requests, `release`, restart after a failure: D-map-9) |
| `mapChartStyle.ts`, `mapChart.ts`, `mapLabels.ts`, `mapFog.ts` | The chart's look (D-map-5): per-body tints, ink and paper; the canvas names, markers, rose and scale bar; name placement; the fog of war (D-map-6) |
| `minimap.ts`, `minimapLayout.ts`, `minimapTile.ts` | The HUD minimap, its size/avoid rules, and when it asks the atlas worker for a new ground tile |
| `waypoint.ts` | The player's waypoint (one per body, localStorage; `WAYPOINT_COLOUR` / `--waypoint`) |
| `moments.ts`, `momentsView.ts`, `moments.css` | The HUD's moments (D-ui-2…6): earned banners and their queue, the arrival title card (`arrivalCard.ts`), the event feed (`eventFeed.ts`), the "hit from" ring (`hitFrom.ts`) and the kill mark; fed by `game/MomentsClient.ts`. Gallery: `moment-level` … `moment-medal`, `arrival`, `hud-full`, `hud-combat` |
| `spellBar.ts`, `spellBar.css` | The spellbook on the HUD: four spell slots beside the hotbar (keycap, icon, cooldown sweep, "Lv N" while locked) and the aether bar under HP; fed by `game/SpellClient.ts` from `game/spellBook.ts` |

**Size unit.** Use `calc(N * var(--u))` where a design says N rem (`--u` is 14 px at 1280 wide, 19 px
at 2560). Tokens: `--t-xs … --t-5xl`, `--sp-1 … --sp-8`, `--r-1/2/3/pill`, `--z-vignette 5`,
`--z-hud 10`, `--z-toast 30`, `--z-menu 40`, `--z-modal 50`, `--z-loading 60`.

## HUD API (`game.hud`)

```ts
hud.setYou(you)                       // level, coins, XP, hotbar, ammo (from the `you` message)
hud.setIdentity(name, starter, palette)
hud.setHp(hp, max)                    // "!" after the number and a heartbeat vignette under 25%
hud.setSafe(on)                       // 2.5 s zone banner on change + "Safe" chip
hud.setLogout(endsAt, serverNow)      // 30 s ring
hud.setPrompt("E — take everything from Wren's pile")   // or setPrompt(text, "E")
hud.hit(weak); hud.hurt()
hud.damageNumber(x, y, amount, weak, kind?)              // kind: "normal" | "weak" | "armour" | "shield" | "heal"
hud.toast(text, kind?, { title?, sub?, sprite?, ms? })   // kind: info | xp | coins | medal | warn | mission; returns the element
hud.bubble(x, y, text, { name?, slot? })                 // phrase-wheel lines get their icon
hud.subtitle(speaker, text, ms?)
hud.bossBar({ name, hp, max, level?, phase?, phaseName?, variant?: "monster" | "oversight", notches?, note? })
hud.hideBossBar()                     // already driven by world/npcs/bossStore via ui/bossHud.ts
hud.setParty(members)                 // already driven by the social lane (ui/partyFrames.ts)
hud.setMissions(lines, header)        // already driven by the quests MissionTracker
hud.voiceSlot                         // bottom-right container for voice indicators
hud.minimapSlot                       // top of the right column: the minimap (ui/minimap.ts, driven by game/MapClient.ts)
hud.spellSlot / hud.aetherSlot        // beside the hotbar / under HP on the player card: the spell bar and aether (ui/spellBar.ts)
hud.moments.push(...moments)          // earned banners, one at a time (ui/moments.ts builds them: levelMoments, missionMoments, medalMoment)
hud.moments.arrival(arrivalCard(body)) // the arrival title card
hud.moments.feed(kind, parts, now)    // a line in the event feed under the minimap (ui/eventFeed.ts feedText.*)
hud.moments.hitFrom(angle, now)       // "hit from" wedge round the crosshair; hud.moments.kill(boss?) the kill mark
hud.death(info) / hud.characterPick(opts)   // both resolve { starter, palette }, or null when closeDeath() / cancelCharacterPick() closed them
```

## Saving progress (HANDOFF 5c)

Guests play with one click; the email is asked for only to save, at moments that never need the
locked mouse. Entry points: the "Progress not saved · Esc → Save progress" toast (once per tab
session after the first level-up, `data-e2e="save-toast"`), the Esc menu row (`menu-save`), the death
screen (`death-save`) and the home page's "Save your progress" (`src/home/home.ts`; logging out lands there).

```ts
import { saveStatus } from "../net/auth.ts";        // "guest" | "saved" | "none": never creates a session
import { openSaveProgress, showSignIn } from "./account.ts";

if ((await saveStatus()) === "guest") showSaveButton();       // saved players never see a save prompt
await openSaveProgress({ later: "Esc → Save progress" });     // "saved" | "dismissed"; the card is data-e2e="save-card"
await showSignIn();                                           // "signed-in" | "dismissed" (data-e2e="signin-card")
```

`openSaveProgress()` refuses to open while the pointer is locked, resolves "saved" at once for a saved
account, and checks the server first (`GET /api/account/save-status`, `saveReady` on
`/api/account/me`): it opens on "Saving is temporarily unavailable" (`data-e2e="save-unavailable"`),
"busy" or "Play a little first" (below level 2, D34) instead of an email field that leads nowhere.

## Markup

### Panel, buttons, keycaps, chips

```html
<section class="fl-panel fl-panel--pad">            <!-- ink glass with the horizon line -->
  <div class="fl-eyebrow">Portus Exchange</div>
  <h2 class="fl-title">Buy</h2>
  <p class="fl-lede">Anyone can buy anything.</p>
  <div class="fl-actions fl-actions--end">
    <button class="fl-btn fl-btn--ghost">Close</button>
    <button class="fl-btn fl-btn--primary">Buy <span class="fl-key">E</span></button>
  </div>
  <span class="fl-chip fl-chip--dawn">Tier II</span> <span class="fl-chip fl-chip--danger">Needs Lv 12</span>
</section>
```

Buttons: `fl-btn` + `--primary` (one per screen) `--ghost` `--danger` `--sm` `--lg` `--icon` `--block`.
Chips: `fl-chip` + `--dawn` `--ok` `--danger` `--photon` `--cold`. HUD frames: `fl-holo` (+ `fl-corners`).
Yours: `fl-arcade` (+ `fl-arcade--lit`). Oversight: `fl-cold` with `<span class="fl-hex">`.

### Overlay / modal

```html
<div class="fl-overlay fl-overlay--modal fl-ui">    <!-- centred, scrim; register it with overlayOpened() -->
  <section class="fl-modal fl-panel">
    <h2>Pick a name</h2><p>Other players see it above your head.</p>
    <input class="fl-input" placeholder="Your name"><div class="fl-status">3–16 letters, numbers or _</div>
    <div class="fl-actions fl-actions--split"><button class="fl-btn fl-btn--ghost">Later</button><button class="fl-btn fl-btn--primary">Play</button></div>
  </section>
</div>
```

Forms: `fl-input` (`is-error` / `is-ok`), `fl-switch` (checkbox), `fl-check`, `fl-range` (set
`--val: 40%`), `fl-seg` (buttons, `.is-on`), tabs `fl-tabs > button.fl-tab.is-on`.

### Table / player list (fixed layout, never wider than its panel)

```html
<table class="fl-table">
  <colgroup><col><col class="fl-col-xs"><col class="fl-col-md"><col class="fl-col-md"><col class="fl-col-lg"></colgroup>
  <thead><tr><th>Player</th><th class="r">Lv</th><th>Character</th><th>Voice</th><th></th></tr></thead>
  <tbody>
    <tr class="is-me"><td><span class="fl-pip">1</span>Wren_07 <span class="fl-chip">You</span></td><td class="r num">7</td><td>Unit 7</td><td class="fl-ok">voice on</td><td></td></tr>
  </tbody>
</table>
```

The live player list is `social/playerList.ts` (styles in `social/social.css`).

### Item slot + tooltip (inventory)

```html
<div class="fl-inv__grid">
  <div class="fl-islot fl-arcade is-sel"><span class="fl-islot__k">1</span><i class="px px-carbine"></i>
    <span class="fl-tier"><i class="on"></i><i class="on"></i><i></i></span><span class="fl-islot__q num">21</span></div>
  <div class="fl-islot fl-arcade is-gated"><i class="px px-sunbrand"></i><i class="px px-lock fl-islot__lock"></i><span class="fl-islot__q fl-danger">Lv 12</span></div>
  <div class="fl-islot fl-arcade"><i class="px px-cloak"></i><span class="fl-rar fl-rar--rare"></span></div>
  <div class="fl-islot fl-arcade is-empty"></div>
</div>
<!-- placed beside the hovered slot (left/top set by code), never over the figure or footer -->
<div class="fl-itip">
  <div class="fl-itip__head"><i class="px px-stormcoil"></i><div><b>Stormcoil II</b>
    <div class="fl-itip__meta"><span class="fl-tierbadge">◆◆◇ II</span>Magic</div></div></div>
  <div class="fl-itip__gate"><i class="px px-lock"></i><span>Needs <b>level 12</b>.</span></div>
  <dl class="fl-stats"><dt>Damage</dt><span class="fl-bar"><i></i></span><dd>27<span class="is-up">+7</span></dd></dl>
  <div class="fl-itip__foot"><span>Sells for</span><span class="fl-coin">75</span></div>
</div>
```

Radio picker: `.fl-chans > button.fl-ch(.is-on|.is-full) > b + span`. Drop zone: `.fl-dropzone` (`.is-armed`).
Full example: `ui/gallery/kitExamples.ts` (`INVENTORY_HTML`).

### Onboarding (checklist + current key card)

```html
<div class="fl-onb fl-ui" data-hud>
  <section class="fl-onb__list fl-holo"><h3>First minute · 4 / 12</h3>
    <div class="fl-onb__st is-done"><i></i>Move<span class="fl-keys"><span class="fl-key">W</span>…</span></div>
    <div class="fl-onb__st is-now"><i></i>Sprint<span class="fl-keys"><span class="fl-key fl-key--wide">Shift</span></span></div>
  </section>
  <div class="fl-onb__rail"><span class="fl-onb__rail-t">Step <b>4</b> of 12</span><div class="fl-onb__segs"><i class="is-done"></i><i class="is-now"></i><i></i></div></div>
  <div class="fl-onb__skip"><button class="fl-btn fl-btn--sm">Skip tutorial</button></div>
  <section class="fl-onb__step fl-holo fl-corners"><span class="fl-onb__step-k">Step 4 · Sprint</span><h2>Run faster</h2>
    <div class="fl-onb__keys"><span class="fl-key fl-key--wide">Shift</span><span class="fl-onb__plus">+</span><span class="fl-key">W</span></div>
    <p>Hold <b>Shift</b> while you move.</p>
    <div class="fl-onb__hold"><span class="fl-bar"><i></i></span><span class="num">1.9 / 3 s</span></div>
    <div class="fl-onb__next"><span>Next</span><b>Dodge <span class="fl-key">C</span></b></div></section>
  <div class="fl-callout"><div class="fl-callout__line"></div><div class="fl-callout__dot"></div><div class="fl-callout__box fl-holo">Training dummies<small>10 XP each</small></div></div>
</div>
```

Set the bar fill with `--fill` (0–1) and the callout position with `--x` / `--y`. A callout pinned to the screen edge gets `.is-edge` (an arrow, `.fl-callout__arrow`, turned by `--a`) and `.is-flip` to put its label on the left. A tip that moved on by itself is a checklist row with `.is-moved`.
Full example: `ui/gallery/kitExamples.ts` (`ONBOARDING_HTML`).

### Phrase wheel, shop, map, journal

Built by their lanes (`ui/phraseWheel.ts`, `ui/panels.ts`, `ui/map.ts`) and restyled with the kit
(`ui/phraseWheel.css`, `ui/quests.css`); keep their class names when changing markup.

### Gamepad and touch (D-controls-5, D-controls-6)

- **Keycaps follow the device.** Write keycaps as before (`.fl-key` with the keyboard key's text, the
  spell bar's `.fl-spell__k`, the hotbar's `.fl-slot__k`). Inside `.fl-hud` and `.fl-onb`, `ui/glyphs.ts`
  adds `data-glyph` with the pad button or the touch word (`glyphFor`), and `controls.css` draws that in
  place of the text; `data-glyph=""` hides a cap (A/S/D next to the stick's W). Menus keep keyboard
  caps; the pad layout shows in How to play and Settings (`ui/padLayout.ts`).
- **Menus need nothing for the pad.** `ui/focusNav.ts` moves focus among the buttons, inputs and
  `[tabindex]` controls that are visible and on top (a hit test), A clicks, B and Start send Esc. Make
  new controls real buttons (or give them `tabindex="0"` and a click handler), and handle Esc to close.
  `.is-resume`, `.fl-btn--primary` or `[autofocus]` marks the control focused first.
- **Touch overlay** (`ui/touchOverlay.ts`, `ui/touch.css`) sits at z-index 9, under the HUD layers:
  keep HUD panels `pointer-events: none` so taps reach it. In touch mode (`html.fl-touchmode`) the HUD
  hotbar slots take taps and the HUD spell bar hides (the overlay's spell buttons copy its state).
- `html[data-device]` is `kbm`, `pad` or `touch` once a pad or touch was used.
