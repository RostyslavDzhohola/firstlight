# FIRSTLIGHT content bible (spec extract)

Built 11 Oct 2026 from `DECISIONS.md` (ground truth) plus research reports 04, 05, 06, 08, 12, 13,
r2-02, r2-04, r2-05 and r2-08. I also checked 07, 09, r2-10, r2-11, r2-15 and r3-keyframes for asset
licences, planet scale and the character/boss keyframes. Superseded report content (Zone Laws, Legend,
Continue Coin, Red Book, the Hunt, Glitch Flats/Bastion, level brackets, skulls, wanted systems,
downed state, the 8 old avatars, synthwave as the main look) is not carried forward. The last section
lists the conflicts. (2026-11-12: a public hunt of our own design is back as **The Three Gleams**, §5.1;
D-hunt-1 overrides the drop of the reports' Hunt, none of whose names or mechanics return.)

**Tags:** (D) = DECISIONS.md. [05], [12], [r2-04], etc. = taken from that report. (new) = invented
here. Every number below is a starting value for the tuning sheet, not a measurement.
The models behind the tables were computed in this session. Section 1.1 gives the assumptions.

---

## 0. Global combat constants

| Constant | Value | Src |
|---|---|---|
| Move speed: run / sprint / swim | 6 / 9 / 3 m/s | [r2-10], [r2-11]; swim (new) |
| Dodge-roll (C key) | 4.5 m over 0.30 s; i-frames 0.05–0.30 s; cooldown 1.2 s; 100 ms input buffer; 0.12 s grace after stepping off an edge (D-combat-2) | [05], [r2-05]; key (D) D1 |
| Fall damage | 0 up to 8 m; then 8% max HP per metre (lethal at ≥ 20.5 m); landing in water ≥ 1.5 m deep = 0 | (new) |
| Weak point / headshot | ×1.5 (Stillshot ×1.8); one multiplier per hit, no random crits | [05] |
| Friendly fire | On everywhere outside safe zones, including party, own explosives (self ×0.5) | (D); self ×0.5 (new) |
| Safe zones | Portus town inside its walls (the gates are the border; D-zones-1) + a ring around every fast-travel pad (radius 12 m) (new radius); no damage in or out. Portus outside the walls is wild land with level 1–2 creeps | (D) |
| Hit-stop (local only) | light 40 ms, heavy 80 ms, kill 120 ms, boss kill 400 ms | [r2-05] |
| Screen shake (trauma model) | 0.2 / 0.4 / 0.8; roll ≤ 2°; toggle in settings | [r2-05] |
| Damage numbers (colour-blind safe) | normal: white, regular size; weak point: yellow, 1.3× size + "!"; armour-reduced: grey, small; shield absorbed: cyan outline glyph | (new), per (D) settings rule |
| Telegraph floors (AI) | light ≥ 0.5 s; heavy ≥ 0.9 s; boss lethal-tier (≥ 40% HP) ≥ 1.2 s; recovery after a heavy ≥ 0.8 s | [12] |
| AI single-hit cap (code clamp) | regular/elite/beast ≤ 35% of target max HP; boss ≤ 60%; any AI sequence ≤ 80% within 1.5 s. PvP is not clamped | [12] |

---

## 1. Progression

### 1.1 Level curve (cap 20)

**Formula (new):** `XP_to_next(L) = round_to_5(50 × L^1.5)` for L = 1…19. Total to cap: **33,570 XP**.

**Model assumptions (new):** 2.5 effective kills/min including travel; tier mix ×1.15; on-level kill
XP `10 + 5E`; onboarding pays **50 XP** (since #68 the attack lesson is one left click: a training dummy it reaches falls for 10 XP and the completion tops a level-1 trainee up to 50, D-fixes-4; a swing that reaches no dummy pays the 50 at completion), so **level 2 lands at
the end of the ~60 s tutorial**. That is also the moment the game offers "save your character" (D).
Mission XP is credited at the level it is usually done. Boss XP is excluded, so it only speeds things up.
Since D-balance-9 the route model (`pnpm balance`) also counts each mission's minutes, carries XP past a level into
the next, and runs a second player who does the story (§5.2; its per-step floor and XP past the cap since D-balance-11): the table below is the original model's; the
report's progression tables are the current ones.

| L | XP to next | Cumulative at start of L | Model XP/min | Min at this L | Reached at (min) |
|---:|---:|---:|---:|---:|---:|
| 1 | 50 | 0 | tutorial | 1.0 | 0.0 |
| 2 | 140 | 50 | 58 | 2.4 | 1.0 |
| 3 | 260 | 190 | 72 | 2.5 | 3.4 |
| 4 | 400 | 450 | 86 | 3.2 | 5.9 |
| 5 | 560 | 850 | 101 | 3.8 | **9.2** |
| 6 | 735 | 1,410 | 115 | 6.4 | 13.0 |
| 7 | 925 | 2,145 | 129 | 7.1 | 19.4 |
| 8 | 1,130 | 3,070 | 144 | 3.0 | 26.5 |
| 9 | 1,350 | 4,200 | 158 | 2.8 | 29.5 |
| 10 | 1,580 | 5,550 | 172 | 2.8 | 32.3 |
| 11 | 1,825 | 7,130 | 187 | 9.8 | 35.1 |
| 12 | 2,080 | 8,955 | 201 | 10.3 | 44.9 |
| 13 | 2,345 | 11,035 | 216 | 10.9 | 55.2 |
| 14 | 2,620 | 13,380 | 230 | 2.7 | 66.1 |
| 15 | 2,905 | 16,000 | 244 | 2.1 | 68.8 |
| 16 | 3,200 | 18,905 | 259 | 1.5 | 70.9 |
| 17 | 3,505 | 22,105 | 273 | 12.8 | 72.4 |
| 18 | 3,820 | 25,610 | 288 | 13.3 | 85.2 |
| 19 | 4,140 | 29,430 | 302 | 13.7 | 98.5 |
| 20 | cap | 33,570 | — | — | **112** |

Targets met: level 2 ≈ 1 min, level 5 ≈ 9–10 min (D). The cap takes about 2 h of focused play, which is
the top of the 60–120 min brief in [r2-05]. Boss kills shorten this. Retune with one knob: the 50 in
the formula.

### 1.2 XP per kill

`killXP = round(tierMult × (10 + 5E) × diffMult)`, where E = enemy level, L = player level, Δ = E − L.

| Tier | tierMult | E=1 | E=4 | E=7 | E=10 | E=13 | E=16 | E=20 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Critter (Woolback) | 0.3 | 4 | 9 | 14 | 18 | 22 | 27 | 33 |
| Regular | 1 | 15 | 30 | 45 | 60 | 75 | 90 | 110 |
| Heavy | 2 | 30 | 60 | 90 | 120 | 150 | 180 | 220 |
| Elite (camp leader) | 4 | 60 | 120 | 180 | 240 | 300 | 360 | 440 |
| Neutral beast | 10 | 150 | 300 | 450 | 600 | 750 | 900 | 1,100 |
| Boss (each eligible player) | 40 | — | — | — | — | — | — | — |

Boss XP at boss level: Tidewrath (L8) 2,000; Hollow King (L14) 3,200; The Receiver (L20) 4,400.

| Rule | Value | Src |
|---|---|---|
| diffMult | Δ ≥ +3: ×1.25 · −2…+2: ×1.0 · −3/−4: ×0.6 · ≤ −5: ×0.2 | adapted from [04] |
| Repeat-kill decay | same spawn point within 5 min: −10% per kill, floor 30% | [04] |
| Who gets XP | every player who dealt ≥ 20% of the enemy's max HP, or the killing blow (new) | (new) |
| PvP kill XP | `2 × (10 + 5 × victimLevel) × diffMult`; no coins (the victim's coins go into their pile) | (new) |
| Onboarding | 50 XP total | (new) |

### 1.3 HP and damage scaling

| Quantity | Formula | L1 | L6 | L12 | L20 | Src |
|---|---|---:|---:|---:|---:|---|
| Player max HP | `100 + 10(L−1)` | 100 | 150 | 210 | 290 | adapted [12] |
| Player damage mult | `1 + 0.03(L−1)` | 1.00 | 1.15 | 1.33 | 1.57 | [05] |
| Weapon tier mult | T1 / T2 / T3 = 1.00 / 1.35 / 1.75 (T3 sniper/bow trimmed, see 2.3) | | | | | (new) |
| Enemy HP mult | `1 + 0.12(E−1)` | 1.00 | 1.60 | 2.32 | 3.28 | adapted [12] |
| Enemy damage mult | `1 + 0.08(E−1)` | 1.00 | 1.40 | 1.88 | 2.52 | adapted [12] |

At equal level with the tier the gate allows (T1 at L1, T2 at L6, T3 at L12), player damage and player HP
grow together. PvP time-to-kill (TTK) therefore stays within about ±10% across all levels (see 2.5).
Enemy HP grows faster than player damage, so on-level PvE kills slow down by up to about 30% just
before each tier gate. That pushes players to buy the next tier.

### 1.4 Coins

| Source | Amount | Src |
|---|---|---|
| Kill (always drops, auto-credited to the top damage dealer) | `round(coinMult × (2 + 0.8E))`; coinMult: critter 0, regular 1, heavy 2, elite 5, beast 15 | shape [r2-05], formula (new) |
| Regular kill at E = 1 / 4 / 7 / 10 / 13 / 16 / 20 | 3 / 5 / 8 / 10 / 12 / 15 / 18 | computed |
| Elite kill at the same levels | 14 / 26 / 38 / 50 / 62 / 74 / 90 | computed |
| Camp chest (opens when the camp elite dies) | Blockyard 60 · Ossuary 150 · Checkpoint Seven 300 | (new) |
| Missions | see §5 (25–400 each, 2,395 total with the 2026-11-12 five) | (new) |
| The Gleam Vault (§5.1) | 600, once per life | (new) |
| Boss purse (each eligible player) | Tidewrath 120 · Hollow King 300 · The Receiver 600 | [r2-05] scaled |
| Selling | see 1.5 | |

Modelled cumulative coins with zero spending: **315 at L6** (pays for a 300-coin T2 weapon), **1,648
at L12** (about 1,200 after T2 and tonics, enough for a 900-coin T3), **about 5,800 at L20**. Death
removes every coin (D), so prices are set for one life.

### 1.5 Portus shop: "Portus Exchange", keeper Juno Vale (new)

| Item | Price | Notes |
|---|---:|---|
| Small Tonic (potion) | 10 | +40 HP over 3 s; 0.4 s drink; move at 70% while drinking; stack 10; 8 s shared tonic cooldown; damage does not interrupt (new) |
| Large Tonic (potion) | 35 | +120 HP over 4 s; otherwise as above (new) |
| Regeneration (no item, #77) | free | **1% of max HP a second** once you have neither taken nor dealt damage for **10 s** (the combat tag: `REGEN` in `progression.ts`); any hit or attack stops it. 0 to full: 100 s. Decided on the server; `pnpm balance` checks it never runs inside a creature fight (longest pause between a hostile's attacks 5.0 s, slowest starter swing 0.45 s). **Held for a whole boss fight and a whole defend attempt** (`REGEN.PAUSED_IN`, D-fixplay-2): their own pauses reach the delay (Tidewrath and the Receiver hold their attacks through an 8 s plate window: 10.4 s; the Hollow King's longest gap 9.0 s; H4's waves 23 s apart, T2's 25 s), so a boss's fighters (inside its arena, or hit it in the last few seconds) and a defend runner don't regenerate until 10 s after the encounter lets them go. The race (T1) and collect (T3) trials raise no encounter of their own: ordinary rule. `pnpm balance` lists every boss and trial and fails if one reaches the delay without being held |
| Weapon T1 / T2 / T3 (standard families) | 60 / 300 / 900 | [r2-05] |
| Stillshot Rifle, Comet Launcher, Windlass Crossbow T1 / T2 / T3 | 90 / 450 / 1,350 | ×1.5 heavy-weapon premium (new; the crossbow 2026-11-13) |
| Scrapburst Grenade T1 / T2 / T3 (each) | 15 / 40 / 90 | (new) |
| Patchkit T1 / T2 / T3 (each) | 25 / 60 / 120 | (new) |
| Prism Bubble T1 / T2 / T3 | 120 / 400 / 1,000 | (new) |
| Radio | **100** | (D) |
| Horse Whistle (extra after the core, §1.6) | 1,500 | a normal item: drops in the death pile, so the horse is lost on death (D); price (new) |
| Common cosmetics (7 items, §8.4) | 120 each | (new) |

Equipping still needs the level gate (T2 = L6, T3 = L12) (D). Anyone can buy, pick up or sell anything.

**Sell-back:** 25% of the shop price, rounded down, minimum 1 [r2-05]. Items the shop doesn't sell use
fixed values (new): Wool Tuft 2 · Wolf Pelt 8 · Bramblehorn Antler 120 · Fenstalker Plume 200 ·
Dunebreaker Scale 300 · cosmetics Common 30 / Uncommon 90 / Rare 250 / Legendary 500. Easter-egg items
(§6, the Ferryman's Oar included) can't be sold: they can be claimed once per life, so a price would
make them a coin faucet (F12 review).

### 1.6 Horses (M11 extra #2; code: `packages/shared/src/content/horse.ts`) (new)

| Rule | Value |
|---|---|
| Item | Horse Whistle, 1,500 ◎ at the Portus Exchange (gear, one per slot, sells back for 375). Carried like anything else: it drops in the death pile, whoever picks it up owns a horse |
| Whistle (H) | Outside safe zones only (the Portus town and the 12 m pad rings refuse), with the whistle in the hotbar or backpack, not in deep water; 2 s between whistles. The horse appears 3 m to your side (a dry spot) with a corpuscle burst. One horse per player: whistling again brings the same horse over |
| Get on / off | E (or H) within 3.5 m of your own horse. H while riding always gets off. At most one change per 0.5 s |
| Speed | 14 m/s, Shift gallop 16 m/s (on foot: run 6, sprint 9). Heavier turns and acceleration. Jumping works; fall damage still applies. NPC chill/slow scale it; Cease-and-Desist holds it to 14 |
| From the saddle | **No attacks of any kind** (fire, melee, block, bow draw, scope are refused by the server), also for 0.6 s after getting off (the server still allows horse speed for in-flight inputs); no dodge-roll. Tonics, Patchkits and the Prism Bubble still work; the whistle in hand gets you off. Kept simple on purpose: no one-handed-sidearm exception to balance |
| Thrown off | Any single hit of ≥ 20% of your max HP, or water deeper than 1 m (the horse won't swim; it waits on the last dry spot) |
| Hit box | The rider can be shot in the saddle: the server lifts a mounted player's hit capsule 0.8 m (headshots land on the drawn head; shots at the horse's legs miss) |
| The horse | Never a target, never saved. Leaves 30 s after you get off, and at once when you die, log out, drop your connection, travel (portal or pad fast travel; any teleport), or lose the whistle (sold, dropped). A rider who leaves outside a safe zone lingers on foot |
| Coats | Six (chestnut, bay, grey, palomino, black, white), each with its own blanket colour; your coat is fixed by your account id |

### 1.7 Build tree (issue #81; code: `packages/shared/src/content/tree.ts`) (new)

Every level past the first gives **one point** (19 at level 20). Points go into five open branches in any
mix; inside a branch the nodes are taken top-down (a node needs the one above it) and cost **1, 2, 3, 3**
points by row, so the whole tree (39 points) is about twice what a level-20 character has: two branches to
the bottom, or the top of everything. Points are lost with the level when you die (a rebirth has none).
The server decides every spend and respec and saves the tree with the character (migration 13, table
`character_tree`). Panel: **U**, or Esc → Build on any device.

| Branch | Row | Node | Cost | Effect |
|---|---|---|---|---|
| Body | 1 | Hardy | 1 | Max HP ×1.06 (on the starter's level curve) |
| Body | 2 | Second Roll | 2 | Hold **two** dodge rolls; each comes back one dodge cooldown after it was used (the movement budget holds a roll per charge); two rolls start at least 400 ms apart (`ROLL_GAP_MS`), so a roll's own packets spend one charge |
| Body | 3 | Tonic Craft | 3 | Tonics heal ×1.2 and **end a running slow/chill and a burn** |
| Body | 4 | Last Breath | 3 | A blow from someone that would kill leaves 1 HP instead, once per 90 s (falls are not saved). Regeneration is untouched: no Body node heals inside a fight (§1.1) |
| Blade | 1 | Keen Edge | 1 | Melee damage ×1.08 |
| Blade | 2 | Cleave | 2 | Each swing hits **one more** target, arc +30° |
| Blade | 3 | Iron Guard | 3 | Block +5 points (a T1 Sunbrand blocks 75% instead of 70%, T2 80% instead of 75%), capped at 90% |
| Blade | 4 | Riposte | 3 | Heavy-attack cooldowns ×0.65 (the axe's chop and the hammer's slam: 6 s → 3.9 s) |
| Bow and gun | 1 | Steady Hands | 1 | Ranged-class damage ×1.08 (guns, bows, crossbow, kunai, launcher; not magic weapons) |
| Bow and gun | 2 | Quick Hands | 2 | Reloads ×0.7, bow draw ×0.75 |
| Bow and gun | 3 | Far Sight | 3 | Gun falloff starts ×1.4 farther and the hitscan reach stretches with it |
| Magic | 1 | Attuned | 1 | Spell power ×1.08 (Frostbloom, Wishfall, the ward's shell), on top of the starter's |
| Magic | 2 | Quickened | 2 | Spell cooldowns ×0.75 |
| Magic | 3 | Deep Well | 3 | Aether refill ×1.4 (6 → 8.4 a second) |
| Magic | 4 | Cool Head | 3 | Magic weapons fire ×1.5 shots before overheating (rounded) |
| Travel | 1 | Long Stride | 1 | Run and sprint ×1.06 on foot |
| Travel | 2 | Far Step | 2 | Skipstep reaches 15 m (base 10 m) |
| Travel | 3 | Featherfall | 3 | Falls do no damage up to 14 m (base 8 m), then 8% a metre as before |

**Respec:** in a safe zone (the Portus town or a pad ring, out of combat), **10 ◎ per point spent**;
every point comes back at once. **Balance** (`pnpm balance`, "Build tree"): a plain build, a build focused on
each branch first and a spread build, at levels 5, 10 and 20, each hold the D-balance-4 hard floor (no
kill of the most fragile plain starter in under 0.75 s or in one hit, server cadence, heavies, specials and
headshots) and a fight edge over plain of 1.00–1.45, in PvP (a plain attacker with each weapon family) and
PvE (the level's creatures, packs as their attack tokens allow): best class damage × effective HP, with every
defensive node counted (max HP, roll charges, the guard with each blocking weapon's tier, Last Breath as half
a hit absorbed, the share of a large tonic that lands before the plain character would fall, a cleanse ending
half a burn). Through a guard, the block nodes let at least half of what a plain guard lets through. Attuned
keeps the spell one-shot and opening-pair checks. Hardy, Tonic Craft, Iron Guard, Keen Edge, Steady Hands and
Attuned were cut (from ×1.12, ×1.4, +15 points and ×1.1) when the model first counted the defensive nodes
(build tree review 4): the full Body branch with a guard weapon reached a 1.68 edge at level 20.

---

## 2. Weapons

### 2.1 Data shape (catalog definition; instances are separate) — adapted from [05]

```ts
// weapons.json: one entry per family; tiers inline. Units: metres, seconds. No code in data. [05]
interface WeaponFamily {
  id: string;                 // "weapon.stillshot"
  name: string;               // display name; tier shown as "Stillshot Rifle II"
  class: "melee" | "magic" | "ranged" | "support" | "item";
  starterFor?: ("hexwick" | "brother_ash" | "kappa" | "unit7")[];
  tiers: WeaponTier[];        // length 3 (fists and radio: length 1)
  assets: { modelId: string; iconId: string; sfxSetId: string; vfxSetId: string };
  rights: { basis: "original" | "cc0" | "cc_by"; licenseId: string; manifestEntryId: string };
}
interface WeaponTier {
  tier: 1 | 2 | 3;
  minLevel: 1 | 6 | 12;       // equip gate (D)
  price: number;              // Portus Exchange; sell = floor(price * 0.25)
  attack: {
    kind: "melee_arc" | "hitscan" | "projectile" | "arc_projectile" | "chain" | "thrown" | "heal" | "deploy" | "none";
    damage: number;           // per hit / per pellet / per jump-0 / per explosion centre
    pellets?: number; spreadDeg?: number; adsSpreadDeg?: number;
    intervalS: number;        // onset to onset
    windupS?: number;
    rangeM: number;
    falloff?: { fullToM: number; minAtM: number; minMult: number };
    arcDeg?: number; maxTargets?: number;                       // melee
    projectile?: { speedMps: number; gravity: number; radiusM: number; maxRangeM: number };
    splash?: { radiusM: number; centreDamage: number; edgeMult: number; selfMult: number };
    chain?: { jumps: number; rangeM: number; mult: number };    // includes allies (friendly fire)
    dot?: { perS: number; durationS: number; stacks: false };
    weakPointMult: number;    // 1.5 default, 1.8 sniper, 1.0 explosives/melee
    knockbackM?: number;
    propMult?: number;        // damage multiplier vs breakable props (explosives 2)
  };
  limit:
    | { type: "magazine"; size: number; reloadS: number }
    | { type: "heat"; shotsToOverheat: number; lockoutS: 1.5; coolPerS: 35; coolDelayS: 0.5 }
    | { type: "stack"; max: number; useCooldownS: number }
    | { type: "cooldown"; s: number }
    | { type: "none" };
  alt?:                                         // right mouse button (D controls)
    | { kind: "ads"; zoom: number }
    | { kind: "scope"; zoom: number; glintAtM: 30 }
    | { kind: "block"; frontalDeg: 120; reduction: number; moveMult: 0.5 }
    | { kind: "charge"; chargeS: number; damage: number; radiusM?: number; cooldownS?: number }
    | { kind: "draw"; drawS: number; fullDamage: number; zoomAtFull: number }
    | { kind: "self_use" };
  destruction: "none" | "light" | "heavy";      // see 2.2
  moveMult?: number;                            // while held
  heal?: { pctMaxHp: number; overS: number; channelS: number; allyRangeM: number };
  bubble?: { radiusM: number; shellHpPer100MaxHp: number; durationS: number };
}
```

### 2.2 Shared weapon rules

- **Damage dealt** = `tierDamage × (1 + 0.03(L−1)) × weakPoint × falloff × (1 − armour)`. Armour only
  appears where an enemy row lists it (Enforcer shield, boss armour states). (new)
- **Reload:** auto-reload on empty plus **R**. R is not in the (D) control list; log it as a run decision. (new)
- **Inventory:** 4 hotbar slots (keys 1–4) + 16 backpack slots (D). Stacks: tonic 10, Patchkit 5,
  grenade 5. **Fists** are used when the selected hotbar slot is empty. (new)
- **Ammo:** none. Magic uses heat; guns use magazines with free reloads. This keeps the economy to
  coins only. (new)
- **Destruction classes (new) under (D) rules:**
  - Light breaks crates, barrels and fences.
  - Heavy breaks everything breakable. Heavy covers explosives, heavy weapons and spells.

| Breakable prop | Where | HP (fixed) | Broken by | Rebuild |
|---|---|---:|---|---|
| Crate, barrel | all planets | 40 | light or heavy | 180 s |
| Fence segment (2 m) | farms, camps | 60 | light or heavy | 180 s |
| Fuel drum (new) | Meridian camps | 30 | any hit; explodes for 25% max HP at centre → 8% at 3.5 m | 240 s |
| Statue | ruins, plazas (never Portus) | 300 | heavy | 300 s |
| Pillar | ruins, chapels | 500 | heavy | 300 s |
| Camp wall (4 m segment) | Blockyard, Ossuary, Checkpoint Seven | 600 | heavy | 300 s |
| Boss-arena cover | see §4 | per boss | heavy + boss attacks | 180 s, or instantly on boss reset |

Ground, mountains and Portus buildings never break. The server decides breaks; debris fades after
about 10 s (D).

### 2.3 Weapon table (every family × 3 tiers)

Damage is the base value at L1 before the level multiplier. "Rate" is seconds between attacks.
Heat = shots until a 1.5 s overheat lockout. Explosions fall off linearly from the centre to 25% at the edge.

| Weapon (class) | T | Lv | Damage | Rate s | Range | Delivery | Limit | Special / alt (RMB) | Destr. | Price |
|---|---|---|---|---|---|---|---|---|---|---|
| **Fists** (melee) | – | 1 | 8 | 0.40 | 1.6 m | melee arc 70°, 1 target | none | knockback 0.5 m; always available | none | – |
| **Sunbrand** energy blade (melee) | I | 1 | 18 | 0.45 | 2.4 m | melee arc 110°, ≤ 3 targets, windup 0.12 | none | RMB block 70% (frontal 120°: melee, bolts, hitscan), move ×0.5 | light | 60 |
| | II | 6 | 24 | 0.45 | 2.4 m | same | none | block 75% | light | 300 |
| | III | 12 | 31 | 0.45 | 2.4 m | same | none | block 80% | light | 900 |
| **Riverstaff** bo staff (melee) | I | 1 | 13 | 0.40 | 3.0 m | melee arc 150°, ≤ 4 targets, windup 0.10 | none | every 3rd hit in a row knocks back 3.0 m; RMB block 50% | light | 60 |
| | II | 6 | 18 | 0.40 | 3.0 m | same | none | knockback 3.5 m; block 55% | light | 300 |
| | III | 12 | 23 | 0.40 | 3.0 m | same | none | knockback 4.0 m; block 60% | light | 900 |
| **Bearded Axe** (melee) | I | 1 | 30 | **0.90** (was 0.80, D-balance-6) | 2.2 m | melee arc 90°, ≤ 2 targets, windup 0.25 | none | RMB charge 0.8 s heavy chop 66 (heavy destruction), **6 s chop cooldown** (D-balance-2) | light / heavy on chop | 60 |
| | II | 6 | 41 | **0.90** | 2.2 m | same | none | chop 0.75 s → **85** (was 90, D-balance-2) | same | 300 |
| | III | 12 | 52 | **0.90** | 2.2 m | same | none | chop 0.70 s → **104** (was 114, D-balance-2) | same | 900 |
| **Quarry Hammer** (melee) | I | 1 | 40 | 1.10 | 2.3 m | melee arc 100°, ≤ 3 targets, windup 0.35; move ×0.9 | none | RMB charge 1.0 s ground slam 55, radius 3.0 m (edge 50%), knock-up 1 m, 6 s cooldown | heavy | 60 |
| | II | 6 | 54 | 1.10 | 2.3 m | same | none | slam 74, r 3.5 m | heavy | 300 |
| | III | 12 | 70 | 1.10 | 2.3 m | same | none | slam **86** (was 96, D-balance-2), r 4.0 m | heavy | 900 |
| **Hexquill** wand (magic) | I | 1 | 15 | 0.40 | 40 m | projectile 45 m/s, straight | heat 12 | RMB aim 1.3×; bolts pierce 0 | light | 60 |
| | II | 6 | 20 | 0.40 | 40 m | same | heat 14 | pierce 1 | light | 300 |
| | III | 12 | **25** (was 26, D-balance-2) | 0.40 | 40 m | same | heat 16 | pierce 2 | light | 900 |
| **Emberglass Staff** fire staff (magic) | I | 1 | 24 direct; splash 12 in 2.0 m; burn 4/s × 3 s | 0.80 | 35 m | projectile 28 m/s, straight | heat 5 | burn refreshes, never stacks; RMB aim 1.3× | heavy | 60 |
| | II | 6 | 32; splash 16 in 2.5 m; burn 5/s | 0.80 | 35 m | same | heat 6 | | heavy | 300 |
| | III | 12 | 42; splash 21 in 3.0 m; burn 7/s | 0.80 | 35 m | same | heat 7 | | heavy | 900 |
| **Stormcoil** chain-lightning caster (magic) | I | 1 | 20 first target; ×0.7 per jump | 0.70 | 22 m to first target; jumps 6 m | hitscan + chain, 2 jumps | heat 6 | jumps to the nearest damageable entity, **including allies**; never the caster; never the same target twice | heavy | 60 |
| | II | 6 | 27 | 0.70 | same | 3 jumps | heat 7 | | heavy | 300 |
| | III | 12 | 35 | 0.70 | same | 4 jumps | heat 8 | | heavy | 900 |
| **Pocket Carbine** blaster (ranged) | I | 1 | 9 | 0.25 | full to 25 m, 60% at 45 m | hitscan + bolt tracer; hip 1.5°, ADS 0.3° | mag 24, reload 1.4 s | RMB ADS 1.4× | light | 60 |
| | II | 6 | 12 | 0.25 | same | same | mag 28, 1.3 s | | light | 300 |
| | III | 12 | 16 | 0.25 | same | same | mag 32, 1.2 s | | light | 900 |
| **Scatterpipe** shotgun (ranged) | I | 1 | 7 pellets × 6 | 0.90 | full to 10 m, 30% at 22 m | hitscan pellets, 7° cone (ADS 5°) | mag 6, reload 2.0 s | **no weak-point bonus (×1.0, D-balance-8)**: point-blank pellets are the burst | light | 60 |
| | II | 6 | 7 × 8 | 0.90 | same | same | mag 7, 1.8 s | | light | 300 |
| | III | 12 | 7 × 10 | 0.90 | same | same | mag 8, 1.6 s | | light | 900 |
| **Yew Longbow** (ranged) | I | 1 | tap 15; full draw 45 | draw 1.0, a full draw every **1.4** s (code `rate`; 0.5 → 1.35 by D-balance-2, 1.4 by D-balance-8) | ~100 m arc | arcing projectile, 25 → 55 m/s by draw, gravity 9.8 | none | hold RMB to draw (zoom 1.8× at full), LMB to loose; head ×1.5 | light | 60 |
| | II | 6 | 20; 61 | draw 0.9 (rate **1.4**, was 1.25) | same | same | none | | light | 300 |
| | III | 12 | 25; 75 | draw 0.8 (rate **1.4**, was 1.15) | same | same | none | T3 full draw trimmed from 79 to 75 so two body hits never kill at the L12 gate | light | 900 |
| **Stillshot Rifle** sniper (ranged) | I | 1 | 45 body; head ×1.8 = 81 | 1.40 | 150 m, no falloff | hitscan; unscoped spread 4°, scoped 0° | mag 4, reload 2.2 s | RMB scope 4×; lens glint visible to anyone ≥ 30 m away while scoped | light | 90 |
| | II | 6 | 61 (head 110) | 1.40 | same | same | mag 5, 2.0 s | scope 5× | light | 450 |
| | III | 12 | 75 (head 135) | 1.40 | same | same | mag 5, 1.8 s | scope 6× (75, not 79, to keep 3 body shots) | light | 1,350 |
| **Comet Launcher** rocket (ranged) | I | 1 | direct 70 total; splash 45 at centre, r 3.5 m | 1.80 (reload) | detonates at 80 m | projectile 30 m/s, straight | mag 1, reload 1.8 s | knockback 4 m; self ×0.5; move ×0.85; props ×2; **no weak-point bonus (×1.0, D-balance-2)** | heavy | 90 |
| | II | 6 | 95; splash 61, r 4.0 m | 1.70 | same | same | reload 1.7 s | | heavy | 450 |
| | III | 12 | 123; splash 79, r 4.5 m | **1.65** (was 1.60, D-balance-8) | same | same | reload **1.65 s** | | heavy | 1,350 |
| **Scrapburst Grenade** (support) | I | 1 | 70 at centre, r 4.0 m | 0.8 throw cooldown | ~20 m throw | thrown arc 18 m/s, bounces, fuse 1.6 s | stack 5 | self ×0.5; props ×2 | heavy | 15 ea |
| | II | 6 | 95, r 4.5 m | 0.8 | same | fuse 1.5 s | stack 5 | | heavy | 40 ea |
| | III | 12 | 123, r 5.0 m | 0.8 | same | fuse 1.4 s | stack 5 | | heavy | 90 ea |
| **Patchkit** heal kit (support) | I | 1 | heals 30% of the target's max HP over 2 s | 1.0 channel; 6 s shared cooldown | ally ≤ 4 m in crosshair (LMB) or self (RMB) | heal | stack 5 | damage during the channel cancels it (kit kept); heals anyone, strangers included | none | 25 ea |
| | II | 6 | 40% | 0.9 channel | same | | stack 5 | | none | 60 ea |
| | III | 12 | 50% | 0.8 channel | same | | stack 5 | | none | 120 ea |
| **Prism Bubble** shield bubble (support) | I | 1 | shell HP 150 per 100 owner max HP | cooldown 25 s | sphere r 3.0 m at feet, lasts 6 s | deploy | cooldown (item kept) | blocks hitscan, projectiles and splash crossing the shell either way; melee and walking pass through; boss split circles ignore it | none | 120 |
| | II | 6 | 200 per 100 max HP | 22 s | r 3.5 m, 7 s | | | | none | 400 |
| | III | 12 | 260 per 100 max HP | 20 s | r 4.0 m, 8 s | | | | none | 1,000 |
| **Radio** (item) | – | 1 | – | – | same planet, any distance | channels 1–9, talk on B, crackle filter, max 8 per channel | – | drops on death | none | **100** (D) |
| **Ember Kunai** (ranged; the ninja's starter, HANDOFF 6h) | I | 1 | 13 | 0.38 | 35 m | thrown dart, 42 m/s, gravity 4 | mag 8, reload 1.3 s | RMB: hold 0.4 s hand seal (a throw breaks it, D-balance-7), release: **Ember Seal** fireball (below), 8 s cooldown | light | 60 |
| | II | 6 | 18 | 0.38 | same | same, pierce 1 | mag 9, 1.2 s | seal cooldown 7.5 s | light | 300 |
| | III | 12 | 24 | 0.38 | same | same, pierce 1 | mag 10, 1.1 s | seal cooldown 7 s | light | 900 |
| **Ember Seal** (the kunai's alt; not an item) | I | 1 | **30** (24 under D-balance-3, restored by D-balance-7) direct incl. blast; splash 20 in 2.5 m; burn 4/s × 3 s | cooldown | 30 m | fireball 24 m/s, straight | the kunai tier's cooldown | spends no kunai; the server times the 0.4 s seal; **no weak-point bonus (×1.0, an explosive, D-balance-8)** | heavy | – |
| | II | 6 | **40** (32 under D-balance-3, restored); splash 27 in 2.75 m; burn 5/s | | same | same | | | heavy | – |
| | III | 12 | **42** (was 52, D-balance-3, kept); splash 35 in 3.0 m; burn 6/s | | same | same | | | heavy | – |
| **Winged Boarspear** short spear (melee; new 2026-11-13, sculpted) | I | 1 | 22 | 0.60 | 3.2 m | melee thrust: arc 40°, ≤ 2 targets (a line), windup 0.15 | none | knockback 1 m; RMB brace (block) 40% | light | 60 |
| | II | 6 | 30 | 0.60 | 3.2 m | same | none | block 45% | light | 300 |
| | III | 12 | 39 | 0.60 | 3.2 m | same | none | block 50% | light | 900 |
| **Windlass Crossbow** heavy crossbow (ranged; new 2026-11-13, sculpted) | I | 1 | 50 body; head ×1.5 = 75 | 1.90 (reload) | 90 m | projectile 70 m/s, gravity 3 | mag 1, reload 1.9 s | RMB aim 2×; a burst family (§2.5, D-weapons-2): two bolts kill | light | 90 |
| | II | 6 | 68 (head 102) | 1.80 | same | same | reload 1.8 s | | light | 450 |
| | III | 12 | 84 (head 126) | 1.70 | same | same | reload 1.7 s | | light | 1,350 |
| **Shepherd's Lantern** lantern staff (magic; new 2026-11-13, sculpted) | I | 1 | 17 | 0.55 | 30 m | projectile 22 m/s, straight (a slow drifting light) | heat 8 | pierces 2 (passes through a line of foes) | light | 60 |
| | II | 6 | 23 | 0.55 | same | same | heat 9 | pierce 3 | light | 300 |
| | III | 12 | 30 | 0.55 | same | same | heat 10 | pierce 4 | light | 900 |

### 2.4 Starter weapons (D)

| Character | Starter weapon | Also always has |
|---|---|---|
| Hexwick | Hexquill I | Fists |
| Brother Ash | Sunbrand I | Fists |
| Kappa | Riverstaff I (bo staff) | Fists |
| Unit 7 | Pocket Carbine I (the blaster family) | Fists |
| Hinoko (the ninja, 5th starter) | Ember Kunai I (with the Ember Seal) | Fists |
| Traveller (the plain start, #80; listed first, a new player's default) | Sunbrand I | Fists |

On rebirth: level 1, the chosen starter's T1 weapon, 0 coins (D).

**Looks (new, owner round 2):** Kappa and Unit 7 each have two looks; the others have one. A look is
cosmetic only (same weapon, numbers and hitbox). It is picked with the starter on first play and on
rebirth, and a living character can switch it any time from the pause menu. Ids are append-only per
starter (`STARTER_LOOKS`; `PlayerState.look` and the saved character store the index).

| Character | Look 0 (default) | Look 1 |
|---|---|---|
| Kappa | River ninja (sculpted kasa, bob, wraps, river-stone shell) | Wayfarer (the Astra design-round Kappa: round-headed, vest, plated shell, big kasa) |
| Unit 7 | Trooper (ivory plates over a quilted grey suit) | Scout (the Astra design-round Unit 7: short and round, ceramic shell, radio pack) |

### 2.5 PvP time-to-kill target and check

**Target (new):** at equal level with the gated tier and 100% accuracy:
- **2.2–3.5 s** for sustained weapons.
- **1.4–1.8 s floor** for burst weapons that need a headshot, a direct rocket hit or point-blank pellets. The
  1.4 s floor holds for every weapon with headshots, heavies and specials too (D-balance-8).
- **No one-shot kills at equal level.** The largest single hit is a Stillshot headshot at 73–86% of
  the target's HP.

Higher-level or higher-tier attackers can one-shot weaker players. That is accepted, because (D) allows
any level against any level.

| Weapon (all hits land, body unless stated) | L1 T1 | L6 T2 | L12 T3 | L20 T3 | L20 with T1 (under-geared) |
|---|---|---|---|---|---|
| Fists | 4.8 s / 13 | 6.4 / 17 | 7.6 / 20 | 9.2 / 24 | 9.2 / 24 |
| Sunbrand | 2.25 / 6 | 2.25 / 6 | 2.25 / 6 | 2.25 / 6 | 4.5 / 11 |
| Riverstaff | 2.8 / 8 | 2.8 / 8 | 2.4 / 7 | 3.2 / 9 | 5.6 / 15 |
| Bearded Axe (rate 0.9, D-balance-6) | 2.7 / 4 | 2.7 / 4 | 2.7 / 4 | 2.7 / 4 | 5.4 / 7 |
| Quarry Hammer | 2.2 / 3 | 2.2 / 3 | 2.2 / 3 | 2.2 / 3 | 4.4 / 5 |
| Hexquill | 2.4 / 7 | 2.4 / 7 | 2.4 / 7 | 2.8 / 8 | 6.3 / 13 |
| Emberglass Staff (direct + burn) | 2.4 / 4 | 2.4 / 4 | 2.4 / 4 | 2.4 / 4 | 6.3 / 7 |
| Stormcoil (first target) | 2.8 / 5 | 2.8 / 5 | 2.8 / 5 | 3.5 / 6 | 7.8 / 10 |
| Pocket Carbine | 2.75 / 12 | 2.5 / 11 | 2.25 / 10 | 2.75 / 12 | 5.0 / 21 |
| Scatterpipe (all 7 pellets, ≤ 10 m) | 1.8 / 3 | 1.8 / 3 | 1.8 / 3 | 1.8 / 3 | 3.6 / 5 |
| Yew Longbow (full draws, first one pre-drawn; rate 1.4, D-balance-8) | 2.8 / 3 | 2.8 / 3 | 2.8 / 3 | 2.8 / 3 | 5.6 / 5 |
| Stillshot Rifle, body / head + body | 2.8 / 3 · 1.4 / 2 | same | same | same | 7.8 / 5 |
| Comet Launcher (direct hits) | 1.8 / 2 | 1.7 / 2 | 1.65 / 2 | 1.65 / 2 | 3.6 / 3 |
| Ember Kunai (all darts) | 2.7 / 8 | 2.7 / 8 | 2.3 / 7 | 2.7 / 8 | 5.3 / 15 |

Format: seconds from the first hit / hits needed. PvE comparison: a regular L1 enemy with 22–60 HP dies to
the Pocket Carbine in 0.5–1.5 s, inside [05]'s 1.1–1.8 s band. Build a headless sim that fails the
build if any weapon's TTK leaves 0.6–1.6× of its class median [04].

### 2.6 Balance pass 2026-11-12 (`pnpm balance`, D-balance-1…4)

`tools/balance` models the shipped catalogues (the server's fire rules, AI clamps, the route) and fails when a
number leaves its band (`pnpm balance`, Vitest project `balance`). Its first run on the shipped numbers failed
24 checks; these changes bring every check into band. Every other number is unchanged.

| Number | Old | New | Why (model, before → after) |
|---|---:|---:|---|
| Bearded Axe chop cooldown (all tiers) | none | 6 s | a chop every 0.8 s: 82 DPS at T1 (2.5× the tier median) and a 0.8 s PvP kill → 41 DPS, 1.6 s |
| Bearded Axe II / III chop | 90 / 114 | 85 / 104 | chop + one light still killed an equal-level player at L6 and L12 (0.8 s) → 1.6 s, 3 hits |
| Quarry Hammer III slam | 96 | 86 | slam + one light killed at L12 (1.1 s) → 2.2 s, 3 hits |
| Hexquill III damage | 26 | 25 | 6 bolts killed at L12 (2.0 s, under the 2.2 s floor) → 2.4 s, 7 |
| Yew Longbow rate I / II / III | 0.5 / 0.5 / 0.5 | 1.35 / 1.25 / 1.15 | the code let full draws chain at the draw time (2.0 / 1.8 / 1.6 s TTK); now draw + the 0.35 s recovery this table lists (2.7 / 2.5 / 2.3 s, the §2.5 values). Taps share the rate |
| Comet Launcher headMult | 1.5 (default) | 1.0 | a direct head hit one-shot an equal-level player at every level (105–117% of HP); §2.1 gives explosives ×1.0 |
| Ember Seal direct I / II / III | 30 / 40 / 52 | 24 / 32 / 42 | the seal opener on top of the dart stream made Hinoko win all 16 starter duels; the smallest trim that clears the starter checks |
| Dunebreaker HP₁ | 1,200 | 1,000 | 41 s solo against 30–31 s for the other beasts; a solo player with two tonics lost (margin 0.84) → 37 s, 0.95 |

Model findings left alone (in band, or by design): the Scatterpipe and Stillshot are burst weapons (1.8 / 2.8 s
body, 1.4 s with a headshot); the Marsh Wisp (0.25 s) and the Collector (0.5 s) are designed fragile; beasts
are even fights solo (margin 0.95–1.3 with two tonics). Splash damage (`explode`) is not scaled by the
attacker's level multiplier in code, so splash falls behind direct hits at high level: a candidate for the
next pass with play data.

**Review round 1** (Codex gpt-6.1-sol, `docs/reviews/2026-11-12-balance-starters-gpt-6.1-sol.md`; D-balance-5…8):

- Melee damage lands on the press (`melee()`); the §2.3 `windup` values are not a delay (D-balance-5). No numbers changed.
- Two cadences (D-balance-6): §2.5's bands at the shipped client's; the hard floor (two hits and ≥ 0.75 s against
  every starter) at the fastest the server accepts (0.85 × rate, 0.9 × charge).
- A throw breaks the Ember Seal's hand seal (server and client), and the dart after a seal waits the rate (D-balance-7).
- The 1.4 s floor gates best play (headshots, heavies, specials) at base HP, and the hard floor counts headshots too (D-balance-8).

| Number | Old | New | Why (model, before → after) |
|---|---:|---:|---|
| Ember Seal direct I / II / III | 24 / 32 / 42 | 30 / 40 / 42 | with a throw breaking the hold (D-balance-7) and the dart after a seal waiting the rate, the T1/T2 trim wasn't needed (Hinoko 12 duel wins, Unit 7 14); 52 at T3 still hands Hinoko the L12/L20 duels |
| Scatterpipe headMult (all tiers) | 1.5 (default) | 1.0 | two ×1.5 head volleys (63 each at L1) killed in 0.9 s at every level, under the 1.4 s floor → the body volley, 1.8 s / 3 |
| Yew Longbow rate I / II / III | 1.35 / 1.25 / 1.15 | 1.4 / 1.4 / 1.4 | a head + body pair of full draws killed in 1.35 / 1.25 / 1.15 s → 1.4 s (the Stillshot's head + body); body 2.7 / 2.5 / 2.3 → 2.8 s; a lower head bonus would have needed ×1.05 at T3 |
| Ember Seal headMult (all tiers) | 1.5 (default) | 1.0 | an explosive (§2.1, like the Comet); a ×1.5 fireball head hit put the kunai's best kill at 1.14 s (L1/6/12) and 0.65 s on Hinoko at L6 at the server's cadence → 1.52 s, ≥ 0.97 s |
| Comet Launcher III rate / reload | 1.6 | 1.65 | knock-on of the longbow: the L20 ranged median rose and the Comet sat at 0.59× it (class band 0.6–1.6) → 0.61× |
| Bearded Axe rate (all tiers) | 0.80 | 0.90 | at the server's cadence chop + light killed an 88–90 HP starter at L1/6/12 in 0.68 s → 0.77 s; sustained DPS 44 / 68 / 99 → 40 / 61 / 89, PvP 2.4 → 2.7 s body, 1.6 → 1.8 s with the chop |

### 2.7 Spells (new, 2026-11-12; code: `packages/shared/src/content/spells.ts`, D-spells-1…10)

Every character has a spellbook, apart from the weapon in hand: **aether** and four spells on their
own keys. Nothing is bought or dropped; spells open by character level, so a rebirth (level 1) closes
them again and no new save data is needed. The server decides every cast (`cast` message,
`apps/server/src/world/spells`).

**Aether:** max 100; refills 6 per second, starting 1.5 s after the last cast. Private to its owner
(HUD: the violet bar under HP). It and the cooldowns belong to the account, not the room: a body hop
doesn't refill them. The four spells cost 130 together, so a full book never pays for all of them.

| Spell | Key | Lv | Aether | Cooldown | What it does |
|---|---|---|---:|---:|---|
| **Skipstep** | Q | 1 | 20 | 6 s | Blink up to 10 m the way you look, along the ground. The server walks the path in 0.5 m steps and stops before a wall, an intact prop, a tree or boulder, deep water, or a ledge of more than 1 m per step. Under 1.5 m of room: refused, nothing spent. A fall under way still counts when you land |
| **Frostbloom** | F | 3 | 30 | 10 s | Nova round the caster, radius 5 m: **24** damage (flat in the ring) and a **−40% move speed** slow for 3 s. Not through walls or Prism Bubbles (a shell in the way shelters whoever and whatever is behind it and pays the nova's damage once). Hits allies (friendly fire), never the caster. Bosses take the damage, not the slow. A stronger slow already running stays (the slowed player is told the one the server holds). Light destruction (crates, barrels, fences) |
| **Wishfall** | X | 6 | 45 | 14 s | A star called down on the ground point under the crosshair, up to 30 m from the caster's feet, measured to the ground point itself. The server searches back toward the caster for the farthest point in range with nothing between the caster's head and it; no clear ground in range refuses the cast (nothing spent). Everyone within 160 m sees the ring for **1.2 s**, then it lands: **60** at the centre, falling linearly to 25% at the 4 m edge, knockback 4 m. The caster takes half (own-explosives rule). Heavy destruction. Prism Bubbles and walls shelter as from any blast |
| **Glasswing Ward** | Z | 9 | 35 | 18 s | A shell on the caster for 4 s that absorbs **30 per 100 of the caster's max HP** dealt by players and creatures (burn ticks included). The rest of a bigger hit gets through. Falls and other damage with no attacker ignore it. Someone who arrives while it is up sees it |

**Shared rules:**
- Damage = `base × (1 + 0.03(L−1)) × spell power`: the weapons' level multiplier (§1.3) and the caster's
  starter (§8.5: Hexwick 1.15, Hinoko 1.05, Kappa 1.00, Unit 7 0.95, Brother Ash 0.90). The ward's shell is
  `30% of max HP × spell power`. Aether, costs, cooldowns, ranges, the slow and the warning are the same for
  everyone. Weapon tier never counts. Applied in one place on the server (`SpellSystem.damage` / `power`).
- Spells go through the weapons' damage pipeline: safe zones and arrival protection hold both ways,
  walls stop them (D-zones-3), blocks reduce them, kill credit, XP, threat and the game events are
  the same as for a weapon hit.
- A cast is refused, like an attack, while dead, in a safe zone, under arrival protection, swimming
  or riding; Frostbloom and Wishfall tag combat (10 s), all four cancel a logout countdown.
- No animation lock: a cast never holds a weapon back.

| Level (gate tier) | Player HP | Frostbloom | Wishfall, centre | Ward shell | Opening Frostbloom + Wishfall vs a sustained weapon over 5 s / 8 s / long fights |
|---|---:|---:|---:|---:|---|
| L3 (T1) | 120 | 25 (21%) | – | – | – |
| L6 (T2) | 150 | 28 (18%) | 69 (46%) | – | +33% / +21% / +11% |
| L9 (T2) | 180 | 30 (17%) | 74 (41%) | 54 | +33% / +21% / +11% |
| L12 (T3) | 210 | 32 (15%) | 80 (38%) | 63 | +26% / +16% / +8% |
| L20 (T3) | 290 | 38 (13%) | 94 (32%) | 87 | +26% / +16% / +8% |

The table above is the shared base (spell power 1.00: Kappa). "Sustained weapon" is the mean of
Hexquill, Sunbrand, Pocket Carbine and Bearded Axe at the gated tier (40 / 58 / 63 / 87 / 103 damage
per second). "Long fights" is what aether allows: 75 aether for the pair every ~15.5 s.
`spells.test.ts` in `packages/shared` checks these bands.

**Per starter** (`pnpm balance`, "Spells per starter"): Frostbloom / Wishfall centre / ward shell as the
server lands them (each hit rounded). The ward is 30% of the starter's own max HP, so the sturdy and
the fragile end up close.

| Starter | Spell × | L3 (HP 120) | L6 (HP 150) | L9 (HP 180) | L12 (HP 210) | L20 (HP 290) |
|---|---:|---|---|---|---|---|
| Hexwick | 1.15 | 29 / – / – | 32 / 79 / – | 34 / 86 / 56 | 37 / 92 / 65 | 43 / 108 / 90 |
| Hinoko | 1.05 | 27 / – / – | 29 / 72 / – | 31 / 78 / 50 | 34 / 84 / 58 | 40 / 99 / 80 |
| Kappa | 1.00 | 25 / – / – | 28 / 69 / – | 30 / 74 / 54 | 32 / 80 / 63 | 38 / 94 / 87 |
| Unit 7 | 0.95 | 24 / – / – | 26 / 66 / – | 28 / 71 / 51 | 30 / 76 / 60 | 36 / 89 / 83 |
| Brother Ash | 0.90 | 23 / – / – | 25 / 62 / – | 27 / 67 / 55 | 29 / 72 / 63 | 34 / 85 / 88 |

**Why these numbers (against §2.5), re-checked with spell power (D-spells-9):**
- **Level 1 is untouched.** Skipstep is the only level-1 spell and deals nothing, so every L1 figure
  in the §2.5 table stands.
- **No one-shots.** The largest spell hit is Wishfall's centre: 32–46% of an equal-level target's HP
  at the base, **37–53% from Hexwick** (53% at level 6, under half from level 8), and at most 60%
  against the most fragile starter (Hinoko, 88% HP). All of it is under the Stillshot headshot's
  73–86%. The opening pair, Frostbloom and Wishfall's centre together, is 46–64% at the base and at
  most 84% from Hexwick on Hinoko: the pair alone never kills. `pnpm balance` holds these
  (`spell.oneshot`, `spell.pair`).
- **Warning.** Wishfall always warns for 1.2 s (§0's telegraph floor for a hit of 40% HP or more) and a
  walking target leaves the ring in under a second; Frostbloom's slow is what keeps someone in it.
  Frostbloom lands unwarned and stays at 12–24% of base HP for every starter (`spell.instant`).
- **Two known dips under the §2.5 floors.** Nothing holds a weapon back after a cast, so a spell and a
  weapon hit can land together:
  1. A Stillshot headshot or a direct rocket timed on the star's landing: **1.2 s after the ring
     appears**, against 1.4 s for the two shots alone. It needs the target to stand through the warning.
  2. A Frostbloom with a Stillshot headshot, both at once, target within the nova's 5 m: a full-HP
     base body dies at **levels 6 and 12** (where the next rifle tier opens and leaves 24–30 HP) at
     spell power 1.00, at 6, 7, 12 and 13 from Hexwick, at 6 only from Brother Ash. Against the most
     fragile starter it works at most levels for every caster, because the headshot alone leaves
     Hinoko 3–19% (§2.5's hard floor already rests on the rifle's 1.4 s between shots). This dip was
     in the first numbers too; spell power adds two levels to it and no multiplier in the light layer
     removes it (the base body alone would need Frostbloom at 20 or under, 17 with Hexwick's 1.15). Left for a decision
     (D-spells-9): a short hold on the weapon after a damaging cast, or a smaller Frostbloom.
     `pnpm balance` prints the levels per starter.
- **The ward** lengthens a fight by at most 30% once every 18 s (34% for Hexwick's own HP, 27% for
  Brother Ash's); it never refills HP.
- **Extra damage.** An opening pair adds a quarter to a third to a 5 s fight and about a tenth to a
  long one, because aether, not the cooldowns, is the limit. Hexwick's is 15% more than that
  (+38% / +30% over 5 s), Brother Ash's 10% less.

---

## 3. Enemies and wildlife

### 3.1 Shared enemy rules

| Rule | Value | Src |
|---|---|---|
| Level | fixed per spawn area (tables below), not clamped per player, because the world is shared | (new); replaces [12] clamping |
| Spawn | 1 s materialise as light particles; no damage while materialising | [12], (D) look |
| Attack tokens on one player | 2 melee + 2 ranged (Arcadia, Hollowmere); 2 + 3 (Meridian); each held ≤ 1.5 s, released on a 0.4 s stagger | [12] |
| Perception | sight cone 90°, 25 m (Associates 35 m); hearing 12 m; gunfire is a 30 m noise event; pack mates within 15 m share the target | [12] |
| Leash | 45 m from anchor, or 20 s without line of sight, or 5 s with the target where the NPC can't reach it (inside a pad's safe ring, or out of its medium) and out of its ranged attacks; then EVADE: invulnerable, runs home at 1.5× speed, heals fully. Entering a safe zone drops all aggro instantly | [12], (new) |
| Respawn | pack 120 s after clear (×2 while a player is within 60 m); camp 300 s; neutral beast 15 min; boss 10 min (D). Timers are per copy and survive the copy emptying and server restarts | [12], (new) |
| Telegraph language | colour + shape + sound, never colour alone: red wedge = dodge; amber line = ranged lock; teal ring = step out; white flash = projectile launch | [12] |
| Death | dissolves into light particles; coins auto-credited; item drops appear as a small glowing pickup | (D) look, (new) |

Stat columns below: HP and damage are shown at the minimum–maximum level of the range. They are
computed from the L1 base (HP1 / DMG1 in brackets) with the 1.3 scaling. "%" is the largest hit as a
share of an on-level player's HP at the maximum level (cap 35%).

### 3.2 Arcadia (R 500 m, 12 pads, levels ~1–7): the Brightbits (new)

**Faction look:** chunky voxel bodies of 16 cubes per edge, 4-colour palettes per creature, hard 90°
movement, and they burst into square light-pixels on death. Avoid [12]:
- yellow wedge-mouth circles, domed ghosts with wavy skirts (Pac-Man)
- crab/squid invader silhouettes (Space Invaders), barrels thrown by an ape
- segmented centipedes in mushroom fields
- 4-square falling-block shapes (Tetris trade dress)
- green four-legged exploding cubes and bouncing translucent green slime cubes (Minecraft)

| Area | Type | Enemy Lv | Spawns |
|---|---|---|---|
| Dawnpad (main pad, guide Lark) | safe ring | – | none |
| Clover Fields | fields | 1–3 | Hopbit packs; Woolback herds (4–8); Golden Hopbit in 1 of 25 packs (egg E3) |
| Lacefall | waterfall | 2–4 | Woolbacks; 1–2 Sparkflies (egg E1) |
| Pinewhistle Wood | forest | 2–5 | Sparkfly 2–3; Dusk Wolves L3–6 |
| Glasswater Lake shore + Gull Point | lake / boss lair | 3–6 | Sparkfly + Bomblet pairs; Tidewrath L8 |
| Highscore Hill | voxel-ruin flats | 3–7 | Linewyrm 1–2; Pixel Lancer + 4 Hopbits (egg E2) |
| Kestrel Peak slopes | mountain | 4–7 | Dusk Wolves 4–5; Bramblehorn L8 roams slopes and fields |
| Blockyard Camp | walled enemy camp | 5–7 | Cabinet Golem + 2 Pixel Lancers + 2 Bomblets + 4 Hopbits; camp chest |

| Enemy | Tier | Lv | HP | Attacks: damage (telegraph) | Behaviour | Pack | Drops |
|---|---|---|---|---|---|---|---|
| Hopbit | Regular | 1–4 | 22–30 (22) | contact 6–7 (squashes flat 0.4 s before each hop) | hops a 1 m grid at 4 m/s, never diagonally; dies to 1–2 hits | 4–6 | coins; Small Tonic 1/10 |
| Sparkfly | Regular | 2–6 | 34–48 (30) | pellet 9–11 (body flashes white 0.5 s; pellet visible, 12 m/s), every 2.0 s | hovers 8–12 m away, strafes in 90° steps | 2–3 | coins; tonic 1/10 |
| Linewyrm | Regular | 3–7 | ≈ 112–155 total (head 37–52 + 5 segments of 15–21 each, rounded) | head contact 12–15 (head turns red 0.5 s, then an 8 m/s dash for 3 s); 9% | only the head hurts; each body segment destroyed shortens it; dies when the head dies | 1–2 | coins; grenade 1/25 |
| Bomblet | Regular | 3–7 | 43–60 (35) | lobbed bomb 16–21 in a 3 m circle (ground circle 1.2 s), every 3.0 s; 13% | keeps 15–20 m; backs away when approached | 2 | coins; grenade 1/25 |
| Pixel Lancer | Heavy | 4–7 | 102–129 (75) | poke 12–15 (0.5 s); charge 30–36 (1.0 s two-frame "rev" + ground line along the path), 12 m/s; 22% | lines up, then charges; stunned 1.5 s on hitting an obstacle (punish window) | 1 + Hopbits | coins ×2; weapon 1/15 |
| Cabinet Golem | Elite | 6–7 | 416–447 (260) | slam ring 4 m, 39–41 (0.9 s raised fists + teal ring); coin-cube toss 3 × 17–18 (screen face flashes 0.6 s); 26% | walking arcade-cabinet golem with a glowing screen face; guards the camp chest | 1 per camp | coins ×5; weapon 1/4; opens camp chest (1 weapon, 2 tonics, 60 coins, Voxel Visor 1/10) |

### 3.3 Hollowmere (R 750 m, 12 pads, levels ~6–13): the Hollow Court

**Faction look [12]:** bone-white with teal grave-light, chain and candle motifs. Avoid D&D
product-identity monsters and the crowned-helm/runeblade "Lich King" silhouette.

| Area | Type | Enemy Lv | Spawns |
|---|---|---|---|
| Lanternfall (main pad, guide Sexton Mabry) | safe ring | – | none |
| Whisper Fen | marsh | 6–9 | Marsh Wisps 4–6; Gnawers 2–3; bog Woolbacks (egg E4) |
| Saint Orrin's ruin | ruined chapel | 7–10 | Bonewalkers 2–3; Bone Archers 2 (egg E6) |
| Thornwood | forest | 7–10 | Gnawers 3–4; Dusk Wolves L8–12 |
| Drowned Chapel | flooded ruin | 8–11 | Bonewalkers 3 + Bone Archer 1; Crypt Sentinel (L10) at the altar (egg E5) |
| Mourning Mere | lake | 9–12 | Marsh Wisps; Fenstalker L14 wades the shallows |
| Ossuary Camp | walled camp on the causeway to the Nave | 10–13 | 2 Cantors + 4 Bonewalkers + 2 Bone Archers + Crypt Sentinel at the gate; camp chest |
| Tolling Tower approach | ridge | 11–13 | Bone Archers; Gnawers |
| The Hollow Nave | boss lair (ruined cathedral) | 14 | the Hollow King |

| Enemy | Tier | Lv | HP | Attacks: damage (telegraph) | Behaviour | Pack | Drops |
|---|---|---|---|---|---|---|---|
| Bonewalker | Regular | 6–11 | 88–121 (55) | slash 11–14 (0.6 s); overhead 28–36 (0.9 s teal blade glow + ground wedge); 18% | 2.5 m/s; flanks in pairs; holds an attack token before swinging | 3–4 | coins; tonic 1/12 |
| Bone Archer | Regular | 6–12 | 61–88 (38) | arrow 15–21 (0.8 s draw, glowing tip), 30 m/s arcing; 10% | keeps 20–25 m on high ground; relocates when approached within 8 m | 2 | coins; weapon 1/40 |
| Gnawer (ghoul) | Regular | 7–12 | 65–88 (38) | bite 13–17 (0.5 s); leap 27–34 (0.7 s crouch + screech + landing decal), from 5 m; 16% | 6 m/s; circles, then leaps; low HP | 2–4 | coins |
| Cantor | Regular (kill first) | 8–13 | 92–122 (50) | grave bolt 19–24 (0.8 s, slow 10 m/s); 11% | keeps 10 m; raises 1 Bonewalker from a bone pile every 8 s (1.5 s channel with a visible beam; any hit cancels it; max 3 alive); bone piles break to heavy damage | 1 per pack | coins; weapon 1/40 |
| Marsh Wisp | Regular (fragile) | 6–13 | 24–37 (15) | touch 8–12 + Chill (−20% move for 2 s) (brightens 0.5 s before a lunge); 5% | drifts at 3 m/s toward lights and players; scatters for 5 s from any explosion | 4–6 | coins (half) |
| Crypt Sentinel | Elite | 10–13 | 354–415 (170) | shield bash 28–31 (0.7 s, ground wedge); mace slam 45–51 (1.2 s raised mace + expanding 4 m ring), 1.0 s recovery; 23% | 2 m/s; immune to knockback; guards gates and altars | 1 per post | coins ×5; weapon 1/4; opens Ossuary chest (1 weapon, 2 tonics, 150 coins) |

### 3.4 Meridian (R 1,000 m, 20 pads, levels ~12–20): Meridian Oversight

**Faction look [12]:** slate-grey segmented hardsuits, amber single-slit visors, a hexagonal
corporate glyph, matte finish. Radio barks are passive-aggressive corporate speak, for example
"Asset non-compliant. Escalating." The rank-and-file **Associates are identical clones**: one model,
one helmet, one stance, and only the stencilled ticket number on the shoulder changes (new). Avoid the
Sixers' black-and-grey "6" look, IOI branding and Sorrento-like leaders [12].

| Area | Type | Enemy Lv | Spawns |
|---|---|---|---|
| Waystation Nine (main pad, guide Rook Calder) | safe ring | – | none |
| Cinder Canyons | red canyons | 12–15 | Associate squads of 3 + 1 Collector; Dusk Wolves L14–19 |
| Brinewater Lake | lake | 13–16 | Collector patrols; salt Woolbacks |
| Glasspan Salt Flats | salt lake | 13–17 | Auditor pairs; Dunebreaker L20 |
| Checkpoint Seven | walled camp on the road to the Yard | 14–17 | 6 Associates, 2 Enforcers, 2 Collectors, a Compliance Officer; fuel drums; camp chest (egg E9) |
| Chrome Spires / Oversight Lobby | towers | 15–19 | Associates 4, Enforcers 2, Auditors 2 (egg E7) |
| The Last Billboard mesa | landmark | 16–18 | Auditor pair (egg E8) |
| Foreclosure Yard approach | lair approach | 18–20 | Enforcers, Associates, a Compliance Officer |
| Foreclosure Yard | boss lair | 20 | The Receiver |

| Enemy | Tier | Lv | HP | Attacks: damage (telegraph) | Behaviour | Pack | Drops |
|---|---|---|---|---|---|---|---|
| Associate (clone trooper) | Regular | 12–18 | 116–152 (50) | 3-round burst, 9–12 per round (a thin amber laser settles on the target for 0.5 s first); 13% per burst | uses navmesh cover points; holds one of the ranged tokens; relocates when flanked; bark "Asset located." | 3–4 | coins; Large Tonic 1/12 |
| Enforcer | Heavy | 13–19 | 244–316 (100) + riot shield 171–221 (70) | shove 25–32 + 3 m knockback (0.6 s, shield raises); baton 20–24 (0.5 s); 11% | the shield blocks 100% of frontal damage until broken (cracks visibly at 50%); advances slowly beside Associates; flank it or break the shield | 1–2 | coins ×2; weapon 1/15 |
| Collector (drone) | Regular (support) | 12–20 | 51–72 (22) | taser 9–13 (0.4 s visible charge arc); Tag: 1.0 s scan cone, then the target takes +25% damage from Oversight units for 5 s | flies 6 m/s, about 6 m up; shoot it first | 1–2 | coins |
| Auditor (drone) | Regular (artillery) | 14–20 | 102–131 (40) | 3 mortar shells, 27–33 each in 3 m circles (ground circles 1.2 s), every 5 s; 11% | hovers 15 m up and 20–30 m away; retreats from close range | 2 | coins; grenade 1/25 |
| Compliance Officer | Elite | 16–20 | 392–459 (140) | pistol 29–33 (0.5 s laser); Cease-and-Desist field: grenade arc 1.2 s, then a 4 m dome for 3 s that disables sprint and dodge (walking still works); 11% | buffs Oversight units within 15 m by +15% damage (shown as an amber outline); kill it to drop the buff | 1 per camp | coins ×5; weapon 1/4; opens Checkpoint chest (1 weapon, 2 tonics, 300 coins) |

### 3.5 Wildlife (every planet)

| Animal | Tier | Lv by planet (A / H / M) | HP | Attacks: damage (telegraph) | Behaviour | Group | Spawns | Drops |
|---|---|---|---|---|---|---|---|---|
| **Woolback** (D) | Critter | 1–2 / 6 / 12 | 30 / 48 / 70 | **buck: fixed 2 + 2 m knockback** (rears up 0.4 s); 10% chance when struck | harmless grazer; flees at 5 m/s when hit; regroups after 20 s. Colour per planet: cream (A), peat-brown (H), salt-white (M) (new) | herd 4–8 | fields, farm pens | Wool Tuft 100% (sells for 2); Woolback Plushie 1/300 |
| **Dusk Wolf** (D) | Regular | 3–6 / 8–12 / 14–19 | 52–67 / 77–97 / 108–133 (42) | bite 9–20 (0.5 s); lunge 20–41 (0.8 s crouch + snarl + line decal); 16% | pack howl (1.5 s) before engaging. They circle at 6–8 m: one feints in front while two bite from the flanks. A wolf at < 25% HP flees if fewer than 2 pack mates remain | pack 3–5 | forests, ridges, canyon rims | Wolf Pelt 50% (8); Wolfpelt Cape 1/200 |
| **Bramblehorn** (new) | Neutral beast | Arcadia L8 | 1,656 (900) | antler charge 50 (1.2 s head lowered + ground line); stomp 34, 4 m ring (1.0 s); 29% | 6 m tall mossy grazer with flowering, branching antlers. Neutral until struck, then fights the attacker; leash 40 m | 1 per copy | Clover Fields, Kestrel slopes | 126 coins; Bramblehorn Antler 100% (120); Antler Crown 1/8; weapon T2 1/2 |
| **Fenstalker** (new) | Neutral beast | Hollowmere L14 | 2,560 (1,000) | beak spear 78 (0.9 s neck coil + line); wing buffet 41 + 5 m knockback in a 90° cone, 6 m (1.0 s wings spread); 34% | 7 m stilt-legged wading bird, grey-violet plumage; neutral; spears from the water's edge | 1 per copy | Mourning Mere shallows | 198 coins; Fenstalker Plume 100% (200); Heron Plume Hat 1/8; weapon T3 1/2 |
| **Dunebreaker** (new) | Neutral beast | Meridian L20 | **3,280 (1,000)** (was 3,936 (1,200), D-balance-2) | roll charge 101 (1.2 s curl-up + dust line 25 m long); tail swipe 66 in a 120° cone, 5 m (0.8 s); 35% | armoured, salt-crusted canyon roller; neutral; rolls in straight lines and is stunned 2 s at the end of each roll | 1 per copy | Glasspan Salt Flats | 270 coins; Dunebreaker Scale 100% (300); Saltplate Mantle 1/8; weapon T3 1/2 |

### 3.6 Drop tables (rolled for the top damage dealer) (new; rates from [r2-05])

| Roll | Rate |
|---|---|
| Coins | always (formula in 1.4) |
| Weapon (any of 16 families, excluding fists and radio, uniform; the Ember Kunai is the 16th, never the hidden Ember Seal) | regular 1/40 · heavy 1/15 · elite 1/4 · camp chest 1 |
| Weapon tier by enemy level | E ≤ 5: T1 · E 6–11: T1 30% / T2 70% · E ≥ 12: T2 40% / T3 60% |
| Tonic | Arcadia Small Tonic 1/10; Hollowmere and Meridian Large Tonic 1/12 |
| Scrapburst Grenade (tier as weapon) | 1/25 from listed enemies |
| Planet cosmetics (any eligible enemy on that planet) | Arcadia Messenger's Winged Cap 1/150 · Hollowmere Crowbeak Mask 1/100 · Meridian Hard Hat (Oversight Issue) 1/75; also Petalwake Mask 1/180 on Arcadia and Fenweave Cape 1/160 on Hollowmere; each guaranteed independently after 3× its expected kills in one life (pity) |

### 3.7 Wild sites (new, 2026-11-13, lane world, issue #72; code `packages/shared/src/content/wildSites.ts`)

Built places out in the wilds, three per planet, each with a level band, a guardian and its pack (member 0, the guardian, holds the chest's key: the chest's loot lands on the chest when it falls, rolled like a camp chest at the guardian's level), and a discovery: feet within the site's footprint + 10 m pay XP once per life (10 % of `xpToNext(band low)`, rounded to 5; 30 % in the first cut, see below) and add it to the map and the journal's Sites tab. Camp respawn (300 s). From each planet's easy site its landmark is in sight (under 300 m).

| Site | Planet | Kind | Band | Guardian | Pack | Chest (coins · weapons · tonics · cosmetic) | Discovery XP |
|---|---|---|---|---|---|---|---|
| Bellwether Watch | Arcadia | watchtower (climb to the lookout, 6 m) | 2–3 | Linewyrm L3 | 2 Hopbit L2, 1 Sparkfly L3 | 25 · 0 · 1 | 15 |
| Emberfall Keep | Arcadia | ruin | 4–5 | Pixel Lancer L5 | 1 Bomblet L4, 1 Hopbit L4, 1 Linewyrm L5 | 45 · 1 · 1 | 40 |
| Skyhook Arch | Arcadia | landmark (24 m rock arch) | 6–7 | Cabinet Golem L7 | 2 Pixel Lancer L6, 2 Sparkfly L6, 1 Bomblet L7 | 80 · 1 · 2 · Voxel Visor 1/12 | 75 |
| The Lantern Shrine | Hollowmere | shrine | 7–8 | Cantor L8 | 3 Bonewalker L7, 2 Marsh Wisp L7 | 70 · 0 · 1 · rare: Shepherd's Lantern 1/6 | 95 |
| The Sunken Barrow | Hollowmere | cave you walk into | 9–11 | Crypt Sentinel L11 | 3 Bonewalker L10, 2 Bone Archer L9 | 120 · 1 · 2 | 135 |
| The Hollow Elm | Hollowmere | landmark (37 m dead tree) | 12–13 | Crypt Sentinel L13 | 1 Cantor L12, 2 Bone Archer L12, 3 Gnawer L12 | 200 · 1 · 2 · Crowbeak Mask 1/12 | 210 |
| Relay Mast Four | Meridian | watchtower (climb to the deck, 6 m) | 13–14 | Enforcer L14 | 3 Associate L13, 1 Collector L13 | 150 · 1 · 1 | 235 |
| The Foreclosed Depot | Meridian | ruin | 15–17 | Compliance Officer L17 | 2 Enforcer L16, 3 Associate L15, 1 Auditor L16 | 260 · 1 · 2 | 290 |
| The Long Haul wreck | Meridian | landmark (40 m freighter hull) | 19–20 | Compliance Officer L20 | 2 Enforcer L19, 2 Auditor L19, 1 Collector L20 | 420 · 2 · 2 · rare: Windlass Crossbow 1/6 | 415 |
| Thistledown Mill (2026-11-23) | Arcadia | ruin (windmill) | 3–4 | Linewyrm L4 | 2 Hopbit L3, 1 Sparkfly L3 | 35 · 0 · 1 | 25 |
| The Old Toll Hall (2026-11-23) | Arcadia | hall you walk into | 5–6 | Pixel Lancer L6 | 1 Bomblet L5, 1 Linewyrm L5, 2 Sparkfly L5 | 60 · 1 · 1 | 55 |
| The Nine Stones (2026-11-23) | Hollowmere | shrine (stone circle) | 8–9 | Cantor L9 | 2 Bonewalker L8, 2 Marsh Wisp L8 | 95 · 0 · 1 | 115 |
| The Weeping Crypt (2026-11-23) | Hollowmere | cave kind: a crypt hall you walk into | 10–12 | Crypt Sentinel L12 | 3 Bonewalker L10, 2 Gnawer L11 | 160 · 1 · 2 | 160 |
| Pumpworks Nine (2026-11-23) | Meridian | ruin (pump station) | 14–15 | Enforcer L15 | 3 Associate L14, 1 Collector L14 | 200 · 1 · 1 | 260 |
| Shelter Seventeen (2026-11-23) | Meridian | shelter you walk into | 17–19 | Compliance Officer L19 | 2 Enforcer L18, 2 Auditor L17 | 340 · 1 · 2 | 350 |
| Stillwater Observatory (2026-11-23) | Lumen | domed hall you walk into | 7–8 | Cratermaw L8 | 2 Glimmerhop L7, 2 Dustmoth L7 | 80 · 1 · 1 | 95 |

The seven of 2026-11-23 (lane worlds) stand in the emptiest stretches between pads (anchors between pad 0
and a far pad, chosen for distance from every pad, site and camp) and were appended after the first ten,
so those keep their places. With them on the route level 5 comes at 7.8 min and the cap at 74 min;
every check is in band (`pnpm balance`).

**On the route (`pnpm balance`, review 2026-11-13 finding 3).** The balance model's route does each site
once at its band's lower level: the discovery, one clear of the guardian and its pack (each kill at the
member's own level, no search between them) and the chest's coins (weapons and tonics not counted, like
the camps'), plus 90 s for the trip. With them level 5 comes at 7.8 min and the cap at 78 min (86 without
the sites); every check is in band. The first cut (discovery 30 % of a level, Bellwether with 4 Hopbits,
Emberfall with 2 Bomblets and 3 Hopbits) put level 5 at 6.4 min (band 7–13) and level 11 at 2.3 times
its neighbours (band ≤ 2): discovery is now a token on top of the fight, and the two easy Arcadia packs
are smaller.

| Site | Done at L | Discovery XP | Fight XP | Coins (chest + kills) | Minutes |
|---|---:|---:|---:|---:|---:|
| Bellwether Watch | 2 | 15 | 90 | 41 | 1.6 |
| Emberfall Keep | 4 | 40 | 165 | 73 | 1.6 |
| Skyhook Arch | 6 | 75 | 465 | 168 | 1.7 |
| The Lantern Shrine | 7 | 95 | 275 | 110 | 1.6 |
| The Sunken Barrow | 9 | 135 | 550 | 222 | 1.7 |
| The Hollow Elm | 12 | 210 | 720 | 334 | 1.7 |
| Relay Mast Four | 13 | 235 | 460 | 224 | 1.6 |
| The Foreclosed Depot | 15 | 290 | 1,085 | 455 | 1.8 |
| The Long Haul wreck | 19 | 415 | 1,180 | 630 | 1.8 |
| Thistledown Mill | 3 | 25 | 105 | 52 | 1.6 |
| The Old Toll Hall | 5 | 55 | 220 | 98 | 1.6 |
| The Nine Stones | 8 | 115 | 255 | 128 | 1.6 |
| The Weeping Crypt | 10 | 160 | 590 | 270 | 1.7 |
| Pumpworks Nine | 14 | 260 | 490 | 280 | 1.7 |
| Shelter Seventeen | 17 | 350 | 1,010 | 524 | 1.8 |
| Stillwater Observatory | 7 | 95 | 380 | 154 | 1.6 |


### 3.8 Lumen, Arcadia's moon (new, 2026-11-13, lane sky, issue #6): the Dustborn

R 240 m, 12 pads (no outposts, shop, eggs or boss), levels 6–9, **gravity 4.5 m/s² (a quarter of the
base 18)**: the same 6.6 m/s jump rises ~4.8 m and hangs ~2.9 s, and the server's jump envelope and
fall damage use the body's pull (a drop hurts by its landing speed: 8 m of free fall here is 32 m).
Reached through the moon portal across Dawnpad on Arcadia; Lumen's one portal goes back to Arcadia.
No air: always clear, a black sky, Arcadia hanging still 36° up, about 20° across.

| Area | Type | Enemy Lv | Spawns |
|---|---|---|---|
| Moonfall Pad (main pad, guide Surveyor Odile) | safe ring | – | none; 3 Glimmerhop L6 at 55 m |
| the Hush | dry basin (mid of pads 3 and 7) | 7–9 | Glimmerhop packs of 3–5; Dustmoth pairs with 1–2 Glimmerhops |
| wilds (density 0.22) | craters | 6–9 by distance | Glimmerhops 2–4, Dustmoth pairs, mixed |

| Enemy | Tier | Lv | HP (HP1) | Attacks: damage at L1 (telegraph) | Behaviour | Pack | Drops |
|---|---|---|---|---|---|---|---|
| Glimmerhop | Regular | 6–9 | 64–78 (40) | Moon Leap 15 (0.8 s), a 9 m leap that lands in a 2 m circle; Nip 8 (0.5 s) | leaps in from range, then nips | 2–4 | coins; Small Tonic 1/10 |
| Dustmoth | Regular | 6–9 | 42–51 (26) | Dust Spit 9 (0.6 s), 14 m/s bolt, chill 15% for 1.5 s | hovers 2.4 m up, keeps 9–14 m away | 2–3 | coins; grenade 1/25 |
| Cratermaw | Elite | 8–9 | 350–372 (190) | Moonquake 24, 4.5 m ring + 4 m knockback (1.2 s); Maw 13 (0.6 s) | steadfast; guards the Quietfall Wreck | 1 | weapon 1/4 |

Tonic on Lumen: Small Tonic 1/9. Planet cosmetic: Messenger's Winged Cap 1/150 (Arcadia's).

| Site | Body | Kind | Band | Guardian | Pack | Chest | Discovery XP |
|---|---|---|---|---|---|---|---|
| The Quietfall Wreck | Lumen | landmark (the Long Haul hull prefab, broken across a crater) | 8–9 | Cratermaw L9 | 3 Glimmerhop L8, 2 Dustmoth L8 | 110 · 1 · 1 | 340 |

Mission **L1 The Thing in the Wreck** (hunt, given by Lark on Arcadia, played on Lumen, rec. 6–9):
the Cratermaw and 4 Glimmerhops; 650 XP, 110 coins, 1 Large Tonic.

### 3.9 Scoria, the forge-world (new, 2026-11-23, lane planet, D-planet-1): the Kilnborn

R 850 m, 12 pads (icosa), levels 8–16, base gravity. Reached through the ember portal on Portus'
plaza (a plain ring on the paving, south-west of the pad); Scoria's portal home goes back to Portus.
Black basalt plains over a lava level (lava is the body's water: about 15% of the surface), Mount
Bellows (a 250 m volcano, its crater floor the Crucible Hearth, ~56 m across, ringed by a lava
channel) 366 m from Anvil Rest, Crucible Lake (lava), Slagmere (a cooled glass lake, solid, 0.4 m
over the lava), the Glasshorn Spires, two lava rivers (the Firerun, crossed dry by the Slag
Causeway; the Cinder Vein). Every pad's ground stays above the lava out to 70 m (blending back by
100 m), and Anvil Rest stands on a plateau level with its pad out to 44 m. Weather: ember-fall 45%,
ash haze 30%, clear 25%; a low red sun; the sky glows red from below at night.

**Lava** (server, `planet/lava.ts`, `world/lava.ts`): every 0.5 s, whoever has their feet in lava (on
the ground there, or swimming in it) burns **12% of max HP a second wading, 22% swimming**;
creatures burn 10% a second; **the Kilnborn (and Scoria's boss) are immune**. Safe zones protect as
ever. The HUD edges the screen in ember light and says "You're in the lava"; a death in it is
"Killed by the lava".

| Area | Type | Enemy Lv | Spawns |
|---|---|---|---|
| Anvil Rest (main pad, guide Orla Clinker, shop The Cooling Rack, keeper Amos Tallow) | walled outpost, safe | – | none; 3 Slagling L8 at 66 m (33 m out of the north gate), 2 Kiln Hound L8 at 120 m (D-balance-10) |
| Sootbough | petrified forest toward Crucible Lake | 8–12 | Slagling broods of 4–6; Kiln Hound pairs |
| the Slag Causeway | the dry road over the Firerun | 10–14 | Kiln Hounds 2–3; a Glassback with 2–3 Slaglings |
| Bellows' flank | the volcano's upper slopes over Anvil Rest | 14–16 | Glassbacks with Slaglings; Bellows Priests with hounds |
| the Slagmere shore | round the glass lake | 11–13 | a Glassback with Slaglings; Kiln Hounds |
| the Glasshorn Spires | obsidian spires (pads 1, 6, 7) | 12–15 | Bellows Priests with Slaglings; Kiln Hounds |
| wilds (density 0.25, D-balance-10) | plains | 8–16 by distance | Slaglings 3–5, hounds 2–3, mixed broods |

| Enemy | Tier | Lv | HP (HP1) | Attacks: damage at L1 (telegraph) | Behaviour | Pack | Drops |
|---|---|---|---|---|---|---|---|
| Slagling | Regular | 8–14 | 37–51 (20) | Slag Spatter 6 (0.5 s), a 3.5 m leap into a 1.4 m circle | **swarm**: a struck or alerted one rouses every Slagling within 24 m; coins ×0.5 | 4–7 | coins; Small Tonic 1/14 |
| Kiln Hound | Regular | 9–15 | 86–118 (44) | Furnace Dash 11 (0.6 s), 14 m charge at 15 m/s; Sear Bite 8 (0.5 s) | **dash**: fast (6.8 m/s), howls before it engages | 2–3 | coins; Small Tonic 1/12 |
| Glassback | Heavy | 10–16 | 187–252 (90), glass shell 146–196 (70) | Glass Ram 20 + 3 m knockback (1.0 s); Shard Spray 9, 3 m ring (0.6 s) | **armoured front**: frontal hits break its shell first; steadfast | 1–2 | coins; weapon 1/12 |
| Bellows Priest | Regular | 11–16 | 84–106 (38) | Cinder Lob 13 ×2, 3 m circles that track until 0.5 s before (1.2 s); Ember Bolt 8 (0.6 s) | **ranged lob**: keeps 14–20 m, backs off inside 8 m | 1–2 | coins; Small Tonic 1/8, grenade 1/25 |

Tonic on Scoria: Large Tonic 1/11. Planet cosmetic: Hard Hat 1/90 (Meridian's).

Missions from Orla Clinker at Anvil Rest (docs/story BIBLE §5.1): **S1 Slag Clear** (hunt 8 Slaglings
in Sootbough, rec. 8–11; 950 XP, 155 coins, 1 Large Tonic), **S2 The Cooling Hammer** (find the
Forge-Scout's Hammer on the Slag Causeway, rec. 10–13; 1,350 XP, 210 coins), **S3 Over the Hearth**
(reach the Vent Terrace on Bellows' crater rim, 8 m, rec. 12–15; 1,750 XP, 265 coins, 2 Large Tonics).

---

### 3.9 Regions, ambient wildlife, the food chain and Granny Gust (new, 2026-11-14, lane wild, issues #7, #15, #2)

**Regions (#7; code `packages/shared/src/planet/regions.ts`).** Every planet and the moon is cut into
cells about 200 m apart (a jittered grid on the cube faces, nearest centre wins, borders wobbled by
up to 45 m, looks blended over 28 m), each one region kind of its body; neighbouring cells take
different kinds where possible, so a 500 m straight walk crosses at least two (tested: ≥ 95% of walks
on each planet, ≥ 80% on the moon). Each kind pulls the ground colour, the grass's dryness and its
flower drifts, and adds its own cosmetic undergrowth (walk-through kinds the planet already draws).

| Body | Kinds (cells ≈ 96 / 216 / 384 / 24) |
|---|---|
| Arcadia | Clover Meadows (flowers ×1.8), Fernshade Wood (ferns, toadstools), Thistle Heath (straw, gorse), Sedge Marsh (wet teal ground) |
| Hollowmere | Greyreed Fen (reeds), Inkwater Mire (ferns), Ashwood Barrens (bare grey), Glowcap Hollow (glowing fungi) |
| Meridian | Cracked Flats, Pale Dunes (bare), Rust Steppe (scrub), Saltglass Pan (white, bare) |
| Lumen | Dark Mare, Pale Uplands (no life) |

**Ambient wildlife (#7; client-only, `apps/client/src/world/wildlife.ts`).** Four kinds per planet,
none on Lumen or Portus: Arcadia Hedge Finch, Clover Kit, Lake Darter (fish rings), Lamplight Beetle
(night); Hollowmere Fen Crow, Bog Hopper, Mere Eel, Ghost Moth (night); Meridian Dust Lark, Rock
Skink, Brine Minnow, Ember Mite (night). Groups in 34 m world cells (32% hold one) within 85 m, gone
past 115 m, drawn within 75 m, at most 18 groups and 110 animals. Birds lift at 7 m (13 m when you
run, > 4.5 m/s) and land 4–7 s later further on; grazers keep 11 m off; fish rise every ~3 s and stop
for 10 s when you wade within 4 m; insects drift and scatter within 2.5 m, only when night > 0.45.

**Food chain (#15; `packages/shared/src/content/ecology.ts`, `apps/server/src/world/npc/ecology.ts`).**
Woolbacks and Dusk Wolves in pack spawn points (no Golden Hopbit in them) follow one population per
region cell; every other group (camps, beasts, bosses, eggs, arrival groups, Hopbits) keeps its timer.
Per cell: capacity k = herd slots (min 4), kp = pack slots (min 1.5); a crowd raises k 25% per extra
player (up to +75%). Per second: forage regrows 1/400·f(1−f) + 1/4000·(1−f), is eaten 1/600·(w/k)·f;
Woolbacks are born 1/150·w·f·(1−w/k), starve 1/200 below forage 0.25; wolves kill 1/360·p·x/(x+0.5)
(x = w/k) where no real pack is awake, breed 1/600 logistic toward kp·min(1, x/0.6), +0.1 per kill;
both drift 1/600 toward the planet's mean, never stay under 15% (wanderers refill 1/300 of capacity per
second) or over 140%. Model step 5 s. Settles at herds ≈ ¾ full, packs ≈ 9/10 (12 h test on all three
planets); clearing a cell's wolves gives ≈ 20% more Woolbacks for ≈ 10 min; a wiped herd is back over
half in 10 min. Near players: a herd spawns round(fill × slots) members, gains one about every 40 s
while short, and once cleared comes back walking in from 22 m off, its countdown (120 s) running at
fill/0.75 (max 1.5×) and stopped below fill 0.2. Calm wolves start a hunt about once per 50 s per wolf
for a Woolback within 45 m; the pack runs it down (prey bolts within 14 m), gives up after 25 s, rests
10 s after eating. Predator kills pay nobody. Counts are saved with the copy and run on while it is empty.

**Wildlife populations (2026-12-04, #15, supersedes the first food-chain pass above).**
If a herd has been hunted out, follow the wildlife into nearby fields or let it recover. Open-world
Woolbacks and Hopbits graze, move on to fresh patches and flee from a hunting Dusk Wolf pack. Look
for wolves howling before they chase, or a carcass that stays on the ground for eight seconds.
A wolf kill feeds its pack and pays nobody. Player kills keep the 20%/last-hit XP split and the
existing repeat-kill decay. Arrival groups, the first Dawnpad encounters, Clover Fields' A1 Hopbits,
bog Woolbacks, Golden Hopbit packs, camps, guardians, bosses and scripted groups keep their original rules.

| Rule | Values |
|---|---|
| Habitat | One resident per original member slot in existing region cells. A neighbouring cell without slots can support a two-animal refuge. Up to four new three-wolf dens per planet sit 34–42 m from an eligible herd, on dry approaches outside named areas. Planets with fewer than three eligible herds can gain five-Woolback herds near wolves. |
| Crowds | Each additional player grants grazers +4% capacity, capped at nine additional players. Migration moves finite stock along regional edges at 1/575 of the density gap per second. Surplus disperses or declines after the crowd leaves. |
| Forage and prey | Forage grows at f(1−f)/260 + (1−f)/2600 per second. The combined grazer population eats f × fill/550 per second using base habitat capacity for fill. Grazer births use a logistic rate of 1/330 per second at full forage. Below 25% forage, hunger scales to a maximum of 1/450 per second. |
| Predators | Virtual wolves consume virtual prey at 1/1800 per second per wolf, half at 50% prey fill. Wolves breed at 1/360 per second toward what current prey supports, reaching full support at 65% prey fill. Excess wolves move toward fed habitat or decline at up to 1/240 per second. A live pack that stays underfed for two minutes loses calm animals when it outnumbers regional support. A successful hunt feeds the active pack for 10 s. |
| Recovery and saves | Habitats trend back above 25% of base capacity (at least one animal, where available). Stragglers replenish the floor at up to 1/1250 of capacity per second. A wolf refuge needs prey. The world steps every 5 s, saves every 60 s and on deaths or disposal, and advances vacant copies up to 90 min in 30 s steps. |
| Nearby groups | Wildlife still uses the spawn budget and 200 m activation. Groups wake from the ledger at a hidden home, or enter by a trail when home is visible. While a group stays active, a killed slot needs an arrival from births or migration. Waiting arrivals are limited by the region's unmaterialized population. Arrivals try 42–250 m approaches, at least 32 m from players and outside their view within the 150 m NPC draw distance. Grazers seek walkable patches 22–40 m from their original ground within their region, outside protected locations. |
| Hunts | Calm wolves look for visible prey within 64 m, about once per 32 s per wolf. The lead wolf howls before the chase. Prey flees at 14 m. The chase times out at 25 s, and a successful pack feeds for 10 s. |
| Hunting supply | The balance model measures three representative Arcadia fields during their first hour of hunting, using legacy nearby supply as the minimum. Woolbacks use the measured 42 kills/h solo and 96 kills/h for ten hunters. For five Hopbits or four Dusk Wolves, a clear every 240 s gives ceilings of 75 and 60 per hour. Hours 3–6 must sustain at least the supply of the same field with neighbourhood migration disabled. Actual kills depend on approach routes and player behaviour. |

Each wolf den draws food from its home region and neighbouring region centres within 300 m of
the den. Neighbour weights fall linearly with distance. Virtual kills debit those fields, and
a region reserves at least one wolf for each fed den before allocating surplus wolves. A den
with no reachable grazer habitat uses the original respawn timer.

Each 500 ms scan checks at most 18 walk-in candidates across the room. Blocked searches resume
at the next bearing, with turns rotating across slots and groups. Entry visibility samples
first-person and third-person viewpoints through the same 150 m draw cutoff. Walk-in and grazing
routes keep clear of camps, wild sites and arenas. An intercepted animal leashes from the
encounter when it is on a trail or more than 20 m from home. Its return allows time for the longer
walk. If blocked beyond that time, it resumes the trail on foot.

**Granny Gust (#2; roaming mini-boss, Hollowmere, Whisper Fen; `apps/server/src/world/npc/granny.ts`).**
Level 9, HP1 620, beast tier, 140 coins, weapon drop 1/2 (T2). Sight 45 m all round; roams at 3.2 m/s
within 110 m of her spot; chases at 10.5 m/s (a sprint is 9). **Gale Dash**: charge, 0.9 s tell (a line
of hers, then the red line), 16 m/s for 26 m, 15 damage, knockback 6, range 3–22 m, cooldown 2.2 s.
**Cane Rap**: arc 100°, 2.2 m, 9 damage, 0.5 s tell. After 3 dashes she sits **winded 4.5 s** and takes
×1.8 damage (×0.6 otherwise). Gives up on a target over 80 m away or out of reach for 5 s; after **45 s**
of one chase with you alive she gives up on you (medal 22), and leaves you be 90 s. Regen is held for
her quarry (REGEN.PAUSED_IN `miniboss`). Respawn: the beast timer (900 s).

### 3.10 World events, open races and the duel ring (new, 2026-11-23, lane worlds)

**World events** (`content/worldEvents.ts`, server `world/worldEvents.ts`). One scheduler per room on
each body in `WORLD_EVENT_BODIES` (Arcadia, Hollowmere, Meridian: skyfall, surge, herd; Lumen and Scoria:
skyfall, surge; Portus and any body without a row: none). The first event 90 s after a room opens, then one
every 240–480 s after the last ends; one at a time. Each starts 45–85 m off a random wild site of the
body, at that site's upper level, on dry ground (never in Scoria's lava), never within 60 m of a safe zone or within the arena
radius + 40 m of the boss arena, never on a site's footprint.

| Kind | Flow | Clocks | Paid to |
|---|---|---|---|
| Skyfall (Starcrate Fall, Lantern Coffer, Freight Pod Drop, Moonfall Shard, Cinder Coffer) | falls 20 s with a trail from 600 m up, lands with the body's 3–4 guards (captain at the event level, the rest one under) | gone after 300 s with nobody within 60 m (kept open while anyone is near), hard stop 900 s | everyone who hurt a guard (within 60 m) or stands within 30 m when the last guard falls |
| Surge (Glitch Surge, Restless Night, Audit Sweep, Dust Surge, Slag Stir) | a 16 m ring waits; the first player in starts 4 waves, each `2 + 1 × players inside` (cap 8) of the body's wave creatures, the next 4 s after the last is cleared | gone after 300 s unstarted; failed when the ring is empty 15 s or past 300 s | all inside the ring at the end, and helpers within 24 m |
| Herd (Woolback Migration) | 6 Woolbacks walk 170 m at 1.5 m/s with 3 Dusk Wolves 14 m behind; while any wolf lives one woolback falls every 13 s | failed below 3 woolbacks, done on arrival with 3+ (hard stop 360 s) | wolf hunters within 60 m and everyone within 30 m of the herd on arrival |

Event creatures pay nothing per kill (no XP, coins, drops: `spawned.reason "event"`). Each paid player
gets one share, saved on its own (a failed save is retried a few times, never paid twice), for the life that earned it: XP = share × XP from the level to the next (rounded to 5), coins = per-level × level.

| Kind | XP share | Coins per level | Usual minutes (balance) | Level 3 / 7 / 9 / 13 / 17 |
|---|---|---|---|---|
| Skyfall | 0.60 | 6 | 3.5 | 155 / 555 / 810 / 1,405 / 2,105 XP |
| Surge | 0.70 | 7 | 4 | 180 / 650 / 945 / 1,640 / 2,455 XP |
| Herd | 0.65 | 6 | 4 | 170 / 600 / 880 / 1,525 / 2,280 XP |

`pnpm balance` (`event.<kind>.rate`) holds a share per usual minute at 0.5–2× the best farming XP per
minute at every level an event runs at (lowest 0.52, highest 1.74 after the 2026-11-23 integration). An event comes once every 4–8
minutes per world copy, so the route's XP per hour stays in band.

**Open races** (`content/races.ts`, server `world/races.ts`). One standing ring course per body:
Brightfield Loop (Arcadia, beside pad 3), Fenrunner's Round (Hollowmere, pad 2), Salt Mile (Meridian,
pad 6), Low-G Lap (Lumen, pad 1), Cinder Lap (Scoria, pad 2; 2026-11-23 integration). Each: a start
ring 26 m from the pad, 9 rings round a 45–65 m loop (Cinder Lap 45 m, on a basalt shelf at least 3.8 m
above the lava and dry 6 m either side), a finish ring 9 m beside the start (10 rings), radius 4.5 m
(Lumen 5 m), called off after 150 s (Salt Mile 160 s, Cinder Lap 140 s). Judged like the race missions (`ringJudge.ts`). No reward but the clock: a
person's best per course is saved (`race_time`, migration 15) and the top 10 shown at the start line;
agents, test accounts, load bots and an admin's sandbox run but never rank. Being put somewhere by the server
(a teleport, fast travel) mid-run ends it ("moved"); a Skipstep counts along its own path. Every world copy's
board reads the saved times again when another copy saves a best or a ban changes, and at least every 30 s.
The session board shows this copy's 5 fastest.

**Duel ring** (`content/duels.ts`, server `world/duels.ts`). In Portus at town (−15, −23), radius 7 m.
Exactly two players in the ring get an offer (20 s); both accept (**]** accepts, **[** declines: keys of
their own, apart from the party invite's Y / N; each answer names its offer and counts only before the
deadline with both still in the ring) → both healed, 3 s countdown, fight (90 s, then a draw). From the
countdown on, a targeted Patchkit doesn't cross the duel's line: nobody outside heals a duellist and a
duellist heals nobody outside, checked when the channel starts and when it lands. A blow that would kill knocks out (1 HP) and ends it; walking more than 1.5 m out
of the ring or leaving forfeits. Both are healed and safe at once after; nothing drops, nobody dies.
Wins this session on the board beside the ring (8 names).

## 4. Bosses

### 4.1 Shared boss rules

| Rule | Value | Src |
|---|---|---|
| Availability | always up; respawns **10 min** after a kill, separately in each world copy | (D) |
| HP formula | `HP(n) = HP₂ × (1 + 0.35 × (max(n, 2) − 2))`. n = players alive inside the arena boundary plus anyone who damaged the boss in the last 10 s (any party), recounted on every change; current HP keeps its percentage; n capped at 8. The boss targets the same players. Hits from outside the boundary count only from within 10 m of it and only while someone is inside | (D), (new) |
| Solo | impossible by design: each boss has a mechanic that needs two bodies in two places, or two bodies in one circle | (D), [r2-05] |
| Hints | none: no UI, NPC or voice line explains a mechanic (D). Telegraphs are still fully readable | (D) |
| Reset | no player in the arena for 30 s → full HP, cover rebuilds. An engaged fight survives its room closing or a restart until then | (new) |
| Damage cap | boss single hit ≤ 60% of the target's max HP after all modifiers; split circles are designed to deal exactly 60% each with 2 players | [12], [r2-05] |
| Loot eligibility | alive in the arena at the kill **and** either you contributed (≥ 50% of an equal damage share, held a plate during an opened window, or stood in a split circle) **or** a party member did (party shares boss credit) | [r2-05], (D) |
| Loot delivery | personal: every eligible player rolls their own table; items go into the inventory, and overflow drops at their feet as a normal pile | (D), (new) |
| Voice | 3 lines per boss (engage, phase 2, defeat), ≤ 60 characters. Heard within 120 m; subtitles as `NAME: line`, bottom centre, ≥ 3.5 s on screen | (D), (new) |
| Hall of Firsts | the first kill of each boss engraves every eligible player's name (new; (D) only lists eggs) | (new) |

### 4.2 Tidewrath, Arcadia (lake kaiju, level 8)

**Look:**
- Low, horizontal four-legged sea reptile: crocodilian snout, turtle-like shell of black volcanic stone
  and coral, a crown of branching coral spikes, glowing cyan vents, and one exposed cyan weak point on
  the chest [r3 keyframe].
- Roar: a deep whale-foghorn [r2-04].
- Avoid [r2-04]: an upright charcoal saurian, glowing leaf-shaped back plates, a blue mouth beam, the
  famous roar, and any "-zilla" name.

**Arena:** Glasswater Lake, Gull Point shore. The playable shore is a strip 70 m long and 25 m deep;
Tidewrath stays in the shallows 10–25 m out.

| Item | Value |
|---|---|
| HP₂ | **12,000** (n = 3: 16,200 · n = 4: 20,400). Modelled 2-player kill ≈ 4.7 min with two L7 players on T2 weapons |
| Armour | takes **20%** damage except while Moored |
| **Co-op: Moored** | Two **Tide Stones** (glowing shore plates, 2 m across) sit **30 m apart** (≥ 25 m rule). Both occupied for **3 s** together → Tidewrath is Moored for **8 s**: it slumps, the chest vent opens and takes **×1.5** (100% elsewhere). Stones then go dark for 12 s. A solo player can't hold both |
| Anti-solo | +0.25% max HP/s regeneration whenever no Moor has happened in the last 45 s |
| Breakable cover | 6 **Coral Pillars** on the shore (HP 400 each, heavy destruction or boss hits). They block Brine Spit, Steam Vents and the Tide Surge for anyone directly behind |

| Phase | Trigger | Attacks: damage at L8 (telegraph) |
|---|---|---|
| P1 "Rising" | 100–60% | **Tail Slam**: a 15 × 6 m line on the shore, 70 dmg + 4 m knockback (1.2 s: tail rises, foam-line decal). **Brine Spit**: 3 lobbed globs on 3 players (or 3 around one), 3 m circles, 35 each (1.2 s). **Tide Surge** every 30 s: the lake recedes, then a wave sweeps the shore band 0–20 m from the water, 50 dmg + pushes 6 m inland; cover and high rocks protect (1.5 s: water pulls back + roar) |
| P2 "Undertow" | 60–25% | All P1 attacks, plus **Steam Vents**: a 60° cone at one target, 20 dmg per 0.5 s for 2 s, max 80 (1.0 s vents glow + hiss). **Undertow**: an 8 m whirlpool in the shallows pulls 2 m/s for 4 s, 10 dmg/s inside (1.0 s swirl) |
| P3 "Riptide" | < 25% | All attacks; cooldowns −25% (telegraphs stay at their floors); Tide Surge every 20 s and each surge smashes one Coral Pillar |

| Loot (each eligible player) | |
|---|---|
| Always | 120 coins · 2,000 XP · 1 random T2 weapon · 2 Large Tonics |
| 1/6 | Coral Crown (Rare hat) or Tide Cape (Rare cape), 50/50 |
| 1/25 | Tidewrath Tooth (Legendary backpack) |

| Voice line (≤ 60 chars) | Trigger |
|---|---|
| "The lake was quiet. You woke it." (32) | engage |
| "Every tide comes back. So do I." (31) | phase 2 |
| "The water... remembers you." (27) | defeat |

### 4.3 The Hollow King, Hollowmere (level 14)

**Look (new):**
- A gaunt 4 m figure in tattered violet funeral robes.
- A cage-crown of bone spires hung with small funeral bells. The face is hidden by a veil of hanging
  chains. Carries a bone sceptre topped with a bell.
- Avoid: a crowned plate helm, a runeblade, a frost palette (Lich King) [12].

**Arena:** the Hollow Nave, a ruined cathedral 50 × 30 m.

| Item | Value |
|---|---|
| HP₂ | **28,000** (n = 3: 37,800 · n = 4: 47,600). Modelled 2-player kill ≈ 5.2 min with two L13 players on T3 weapons |
| **Co-op: Royal Judgement** | Every 20 s (P2 18 s, P3 15 s): a **4 m cursed circle** marks one player's position (2.0 s telegraph: a crown sigil falls, a bell tolls three times, a countdown ring). Detonation deals **276 true damage (120% of a L14 player's HP), split equally among players inside**. An **empty circle deals 276 to every player in the arena**. One player inside dies; two take 138 each (60%); three take 92. Against higher-level players the total is 120% of the highest max HP among those taking it (348 at L20), so it stays lethal solo at any level (F12 review). The damage ignores block, Prism Bubble and i-frames, so solo is impossible |
| Breakable cover | 8 stone **Pillars** (HP 600, heavy only). A broken pillar topples along a line (1.0 s creak + dust line): 80 to anyone under it. If it hits the King: 1,000 damage + 3 s stagger, and his rib cage opens (×1.5 for 3 s). Pews (HP 60, light) block Bone Volley |

| Phase | Trigger | Attacks: damage at L14 (telegraph) |
|---|---|---|
| P1 "Audience" | 100–65% | **Sceptre Sweep**: a 180° frontal arc 6 m, 75 (0.9 s sceptre bell rings + red wedge). **Bone Volley**: a fan of 5 shards at one target, 22 each (0.8 s shards hover). **Grave Hands**: 3 circles 2.5 m under players, 55 each + 50% slow for 1.5 s (1.2 s violet cracks). **Court Summons** every 30 s: 2 Bonewalkers (L13) rise from arena-edge bone piles (1.5 s; piles break to heavy damage). Royal Judgement every 20 s |
| P2 "Procession" | 65–30% | All P1 attacks, plus **Toll of Ages**: a 360° shockwave 6 m, 60 + 4 m knockback (1.2 s King raises the bell). Judgement every 18 s |
| P3 "Requiem" | < 30% | Candles gutter and the arena darkens (telegraph decals stay bright). Sceptre Sweep becomes a double sweep 0.6 s apart, with both wedges shown up front. Judgement every 15 s; Summons stop |

| Loot (each eligible player) | |
|---|---|
| Always | 300 coins · 3,200 XP · 1 random T3 weapon |
| 1/3 | an extra random T2 weapon |
| 1/6 | Court Mantle (Rare cape) or Funeral Veil (Rare mask), 50/50 |
| 1/25 | Hollow Crown (Legendary hat) |

| Voice line | Trigger |
|---|---|
| "Kneel. The Court is in session." (31) | engage |
| "Every crown here was once a head." (33) | phase 2 |
| "Ring the bell... for me." (24) | defeat |

### 4.4 The Receiver, Meridian (12 m mech, level 20)

**Look [12]:**
- A 12 m two-legged industrial walker: forklift crossed with riot police, exposed hydraulics, amber
  floodlights.
- Corporate ad panels on the shoulders crack as it takes damage. A rear reactor hatch.
- Avoid: a super-robot silhouette, head fins, rocket fists, Mechagodzilla plating, Gundam tricolour
  or V-crest.

**Arena:** Foreclosure Yard, a 70 × 50 m container yard.

| Item | Value |
|---|---|
| HP₂ | **30,000** (n = 3: 40,500 · n = 4: 51,000). Modelled 2-player kill ≈ 5.8 min with two L19 players on T3 weapons |
| Armour | takes **25%** damage except during Asset Freeze |
| **Co-op 1: Asset Freeze** (plates) | Two **Override Consoles** **32 m apart** (≥ 25 m) at opposite yard edges. Both held for **3 s** together → the Receiver kneels for **8 s**, the rear reactor hatch opens (**×1.5**, 100% elsewhere). Consoles then lock for 15 s. +0.25% max HP/s regeneration if no Freeze in the last 45 s |
| **Co-op 2: Foreclosure** (split circle) | From P2: every 20 s (P3 18 s) a **4.5 m circle** stamps one player's position (2.0 s: amber hologram stamp + klaxon). **348 true damage (120% of a L20 player's HP), split among players inside**; an empty circle deals 348 to every player in the arena (same 120%-of-the-sturdiest-victim floor as Royal Judgement) |
| Combined (P3) | Both run at once on independent timers. A 2-player team must sequence them (soak the circle together, then run to the consoles); 3–4 players can split roles |
| Breakable cover | 8 **Freight Containers** (HP 900, heavy only; Sweep Laser hits deal 300 to them). 4 **Crane Legs** (HP 1,500): breaking one drops the crane arm along a line (1.2 s groan + shadow line), 120 to players; if it hits the Receiver: 2,000 damage + a 3 s kneel (hatch open) |

| Phase | Trigger | Attacks: damage at L20 (telegraph) |
|---|---|---|
| P1 "Audit" | 100–60% | **Stomp**: a 5 m ring around one foot, 95 (1.0 s leg raise + ring decal). **Shoulder Volley**: 3 reticles track 3 players (or ring one) for 1.2 s, then lock: 3 m circles, 50 each. Asset Freeze available |
| P2 "Restructuring" | 60–25% | All P1 attacks + Foreclosure every 20 s + **Collector Drones**: 2 drones (L20) every 25 s; their Tag makes the target take +25% from the Receiver for 5 s, clamped by the 60% cap |
| P3 "Hostile Takeover" | < 25% | All attacks; Foreclosure every 18 s; **Sweep Laser**: a 1.5 s warm-up with the beam path drawn on the ground, then a 90° rotating beam over 2 s, 150 dmg, blocked by containers. Never overlaps with Stomp |

| Loot (each eligible player) | |
|---|---|
| Always | 600 coins · 4,400 XP · 1 random T3 weapon |
| 1/3 | an extra random T3 weapon |
| 1/6 | Wind-Up Key (Rare backpack) or Signal Dish (Rare backpack), 50/50 |
| 1/25 | Receiver Floodlamp (Legendary backpack) |

| Voice line | Trigger |
|---|---|
| "This planet is now under new management." (40) | engage |
| "Resistance has been noted on your file." (39) | phase 2 |
| "Shutting down... pending review." (32) | defeat |

All 9 lines total **289 characters**. ElevenLabs Voice Design (one original voice per boss) plus three
~100-character previews comes to about 590 credits, inside the 794 available until 16 Oct 2026 (D).

---

### 4.5 The Kilnwright, Scoria (foundry engine, level 16; D-planet-5, docs/story BIBLE §4)

The Crucible Hearth: Mount Bellows' flat crater floor (~56 m across, engagement radius 26 m) ringed by
the lava channel (it burns, §3.9). Shared rules as §4.1: HP₂ **24,000** (+35% per player past 2, up to
8), 30 s empty reset, armour **25%** except while **Quenched**. **Cold Quench** (plates): two Sluice
Valves 30 m apart on the floor, both held 3 s → Quenched 8 s (kneels, Crucible Core open ×1.5), valves
lock 14 s; anti-solo regen 0.25%/s after 45 s without a Quench.

| Phase | HP | Attacks (fixed damage, telegraph) |
|---|---|---|
| P1 Stoking | 100–60% | Ladle Slam 85, 14 × 5 m line + 4 m knockback (1.1 s); Cinder Spray 5 × 26 bolts (0.8 s); Slag Pool 3 × 50, 3 m circles + 30% slow 2 s (1.2 s) |
| P2 The Pour | 60–25% | + Slag Pour (split) 300 true damage, 4.5 m, every 22 s (2.0 s); Bellows Exhale 90° 20 m, 25 per 0.5 s × 4 (1.1 s); Kiln Shift: 3 Slaglings L14 every 28 s |
| P3 White Heat | < 25% | Slag Pour every 18 s; Tongs Sweep 80, 7 m ring + 5 m knockback (1.1 s); no Kiln Shift |

Loot (each eligible player): 400 coins, 3,600 XP, a random T3 weapon, 2 Large Tonics; 1/3 an extra T2
weapon. Cover: six Ingot Stacks (750 HP, heavy hits or the boss's own; they block Cinder Spray and
Bellows Exhale) and three Slag Pylons (1,000 HP; a broken one topples its mould: 100 to players in the
line, 1,500 and a 3 s stagger with the core open on the Kilnwright). In P3 Ladle Slam strikes a second
time down the same line 0.7 s later. Not yet in: the cosmetic rolls (Slagplate Apron, Damper Visor,
Crucible Pack: no models yet). The model stands 10.5 m (the bible's 6.5 m scaled up to read from the
arena's edge, lead review 2026-12-01).

## 5. Missions (3 per planet, from the guide NPC at the main pad) (new)

Rules (new):
- All three can be active at once.
- Rewards are paid the moment the objective completes; no turn-in walk.
- Each mission can be done once per life and resets on rebirth (missions are progression, and progression is lost).
- Objective items are mission flags, not inventory items.

| # | Planet / guide | Type | Name | Exact objective | Rec. Lv | Reward | Routes the player toward |
|---|---|---|---|---|---|---|---|
| A1 | Arcadia / **Lark**, a young shepherd | hunt | Pest Control | Kill 8 Hopbits inside Clover Fields | 1–3 | 80 XP, 30 coins, 2 Small Tonics | Clover Fields' far edge looks down on Glasswater Lake; Tidewrath's coral spikes break the surface (lair sightline) |
| A2 | Arcadia | find | The Lost Bell | Pick up the Shepherd's Bell at the edge of Lacefall's plunge pool | 2–4 | 120 XP, 40 coins | **Egg E1**: the bell lies 3 m from the walk-through gap in the falling water; light motes drift out of the gap |
| A3 | Arcadia | reach | The Big Lake | Enter the 8 m trigger at the Gull Point overlook | 3–6 | 180 XP, 60 coins, 1 Large Tonic | **Boss lair**: the two Tide Stones sit on the shore below. Lark: "Folks say the lake breathes. Don't swim at Gull Point." |
| H1 | Hollowmere / **Sexton Mabry**, the chapel grave-keeper | hunt | Silence the Choir | Kill 3 Cantors (Ossuary Camp or the causeway ruins) | 7–10 | 700 XP, 120 coins | Ossuary Camp sits on the causeway to the Hollow Nave |
| H2 | Hollowmere | find | The Sexton's Ledger | Pick up the ledger from the Drowned Chapel altar (knee-deep water, guarded by a Crypt Sentinel) | 8–11 | 900 XP, 150 coins | **Egg E5**: the bell-rope riddle chest stands beside the altar |
| H3 | Hollowmere | reach | The Tolling Tower | Reach the top platform of the Tolling Tower (ramps, no climbing) | 9–12 | 1,100 XP, 180 coins | **Boss lair**: the platform looks into the Hollow Nave's broken roof |
| M1 | Meridian / **Rook Calder**, an ex-Oversight courier | hunt | Performance Review | Kill 6 Associates and the Compliance Officer at Checkpoint Seven | 13–16 | 2,000 XP, 300 coins | Checkpoint Seven guards the canyon road to Foreclosure Yard |
| M2 | Meridian | find | Whistleblower | Pick up the memo drive on the manager's desk in the Oversight Lobby | 14–17 | 2,400 XP, 350 coins | **Egg E7**: the wall safe is in the same office; the break-room mirror is next door |
| M3 | Meridian | reach | Site Visit | Reach the gantry overlook above Foreclosure Yard | 15–18 | 2,800 XP, 400 coins, Copper Orbit Pack | **Boss lair**: both Override Consoles are visible from the gantry |

Totals: 10,280 XP and 1,630 coins per life for the nine (Errand Runner still asks for these nine, D-hunt-4).

**Added 2026-11-12 (new objective types, D-hunt-3):** `race` (rings in order inside a clock that starts at the
first ring), `defend` (E lights a beacon; hold its ring while waves arrive; outside it the clock pauses, past
the grace the attempt fails) and `collect` (walk over every piece; optionally timed from the first). Failing
(time, death, leaving the ring, a dropped connection) ends the attempt; the mission stays accepted, so you try again. Waves pay nothing
and belong to their runner: they come straight for the defender (sensed through cover within 60 m), never target or hurt
anyone else, and nobody else's hits land on them. A room holds at most 18 wave creatures (all defenders together):
when a wave doesn't fit, the rest rise as space frees up and the hold clock waits meanwhile (the strip says so).

| # | Planet / giver | Type | Name | Exact objective | Rec. Lv | Reward | Routes the player toward |
|---|---|---|---|---|---|---|---|
| A4 | Arcadia / Lark | collect | Kite Season | Gather the 5 glowing kite panels in the meadow between Dawnpad and Clover Fields (untimed; pieces are kept across a reconnect) | 1–3 | 60 XP, 25 coins | The bridge from the tutorial into the wild: the meadow runs on into Clover Fields |
| H4 | Hollowmere / Sexton Mabry | defend | The Long Vigil | Light the vigil lamp on the road north-east of Saint Orrin's ruin; hold its 14 m ring for 60 s (10 s grace outside). Waves at L9: 2 Bonewalkers at 2 s, 2 Gnawers at 25 s, 2 Bonewalkers at 45 s | 9–12 | 900 XP, 150 coins | Saint Orrin's ruin |
| T1 | Arcadia / Sela Marchbank (Portus) | race | The Swift Gleam | 8 rings on a 75 m loop round Highscore Hill (~400 m), in order, within 75 s of ring 1 | 4–7 | 300 XP, 80 coins, gleam 1 | Highscore Hill's camps |
| T2 | Hollowmere / Sela Marchbank | defend | The Steadfast Gleam | Light the beacon in south Thornwood; hold its 14 m ring for 90 s (10 s grace). Waves at L9: 2 Bonewalkers at 2 s, 2 Gnawers at 22 s, 2 Bonewalkers at 45 s, 3 Gnawers at 65 s | 9–12 | 1,000 XP, 160 coins, gleam 2 | Thornwood |
| T3 | Meridian / Sela Marchbank | collect | The Patient Gleam | 8 shards spread over ~240 m of the Glasspan Salt Flats, within 240 s of the first | 14–17 | 2,400 XP, 350 coins, gleam 3 | Glasspan's patrols |

Totals with the five: **14,940 XP and 2,395 coins per life** (+4,660 XP, +765 coins; credited at the levels
above, the cap arrives a few minutes sooner, §1.1). Trial sites are on dry ground, outside safe zones and
structures, ≥ 100 m beyond the boss arenas' engagement radius and ≥ 30 m from any egg part (checked in
`packages/shared/src/content/gleams.test.ts`).

**Sizing (new):** *T1:* 7 legs of ~57 m = ~400 m; a sprint (9 m/s) takes ~45 s and a run (6 m/s) ~67 s, so
75 s leaves ~30 s at a sprint for hills, a dodge or a Hopbit in the way and is just doable at a run; a horse
(16 m/s) takes ~25 s but costs 1,500 coins, about five times what a level-6 life has (§1.4).
*Re-checked with the per-starter pace (2026-11-12, D-hunt-6):* measured from the world data, ring 1 → ring 8 is
406 m on the surface, 412 m over the ground (18 m of climb). Sprinting the whole way (sprint has no stamina):
Brother Ash (8.28 m/s) ~50 s, **25 s of slack (a third of the clock)**; Hexwick and Unit 7 (9.0) ~46 s, 29 s;
Kappa (9.36) ~44 s, 31 s; Hinoko (9.9) ~42 s, 33 s. The clock stays 75 s. At a run only Hinoko still
finishes (Ash's 5.52 m/s needs ~75 s); nobody has to run, so that's fine. **Skipstep is allowed in the race**
(D-hunt-5): a blink is 10 m of the route at once, every 6 s (20 aether, which refills faster than that), so up
to ~11 blinks (~110 m, ~12 s at a sprint) in a race. Rings are judged along the blink's own straight path:
a blink through a ring counts it, a blink past one (more than the 4.5 m ring radius to the side) doesn't, and
rings still fall in order. *T2 / H4:* waves
are L9 (×1.96 HP, ×1.64 damage): Bonewalker 108 HP (slash 13, overhead 33), Gnawer 74 HP (bite 15, leap 30),
every hit under the 35% cap (63) of a level-9 player's 180 HP. A level-9 player (×1.24 damage) on a T2 weapon
does 50–66 DPS on paper (Hexquill II after heat, Sunbrand II, Carbine II after reloads), call it ~35 with
misses. T2's nine enemies (4 Bonewalkers 432 HP + 5 Gnawers 370 HP = ~800 HP) take ~23 s of shooting in a 90 s
hold; each wave is two or three enemies and the next comes 20 s later, so a wave cleared in time never stacks,
and one Small Tonic per wave covers the chip damage. H4's six (4 Bonewalkers + 2 Gnawers, ~580 HP) take ~17 s in
60 s. *T3:* the shortest nearest-first route over the eight shards is ~520 m (~60 s at a sprint); 240 s leaves
room for three or four fights with L12–18 Oversight on the open flats. Tests shrink every clock with
`TRIAL_RULES.timeScale`.

### 5.1 The Three Gleams (the hunt, D-hunt-1, D-hunt-2)

Sela Marchbank (the lamp-keeper of Portus Plaza, on its west side between the pad and the Hall of Firsts) gives the three trials T1–T3 above, in
any order; the journal and her panel track them. A gleam is won by completing its trial. With all three won
in one life, E at the **Gleam Vault** beside her pays, once per life: the **Gleamweave Cape** (Legendary cape,
can't be sold), **600 coins**, the medal **The Three Gleams** (title **Gleamkeeper**, medal 21) and, for the
first real account ever, the Hall of Firsts line **"The Gleam Vault opens"**. Gleams are life progress (lost
on rebirth, like missions); medal and Hall line are permanent. Staged copies pay the vault's reward without
the medal or the Hall line; test and load-test accounts never engrave (D-home-6).

Her lines: "Three gleams of the first light, one on each world. The vault remembers who brings them home."
(greeting) · "Every world kept one gleam when the light was young. Win all three and the vault in front of me
opens for you." · "The vault hums when you come near. It can feel what you carry. Bring the rest." · "All
three. Go on, the vault is listening." · "The vault knows your face now. Win them again in another life and
it will open again."


### 5.2 Mission chains: the writer's story (2026-11-23, lane story-build; code `packages/shared/src/content/chains.ts`, `storyMissions.ts`, `storyWorld.ts`; script `docs/story/`)

Rules:
- A chain step is a mission with `chain`, `step` and `requires`. The step's giver refuses it (`denied {reason: "requires", needs}`) until the step it requires is done **in this life**; like every mission it resets on rebirth, so a new life starts each chain over. Steps are saved with the character like other missions.
- A step can be given by a character on another world than the one it is played on (Maren Kettle and Bramwell Holt in Portus, like Sela's trials), and a chain can hand off between givers (the main quest: Bramwell → Tomas Kerr on Lumen → Bramwell → Nadia Pelham on Meridian).
- **The Draft of First Light** is the main quest. A player who finishes the tutorial is pointed at Bramwell Holt (end card arrow, compass, map) until its first step is taken, then at the Arcadia portal. The journal's **Story** tab shows every chain with its steps (done, on it, open, locked, or waiting for a world that isn't open yet) and who gives the next one where. Finishing a step shows a story moment with the giver's completion line (spoken by them) and who gives the next step where.
- A story character with a step you can take now has a gold marker over their head. Pressing E at one: the offer of that step, else the progress line of the step you're on, else the after line of the last one you finished, else an idle line. Characters who give nothing still talk.

| # | Chain · step | Giver (where) | Played on | Type | Name | Objective | Rec. Lv | Reward |
|---|---|---|---|---|---|---|---|---|
| P1 | The Cracked Arch · 1/4 | Maren Kettle (Portus) | Arcadia | collect | Dew-Cut Quartz | 5 quartz chips on Glasswater Lake's south meadow shore (untimed) | 2–5 | 70 XP (was 150; 40 at a quarter), 50 coins |
| P2 | The Cracked Arch · 2/4 | Maren Kettle (Portus) | Hollowmere | find | Fen-Silt Putty | The tin of bog-silt on the path down to the Fen jetty | 7–10 | 190 XP (was 750), 130 coins |
| P4 | The Cracked Arch · 4/4 | Maren Kettle (Portus) | Meridian | defend | A Borrowed Spark | Annealing beacon on Brinewater Lake's shore, 14 m ring, 60 s (10 s grace); waves at L14: 2 Associates at 2 s, 2 Collectors at 22 s, 2 Associates and an Enforcer at 42 s | 13–16 | 550 XP (was 2,200), 320 coins, 2 Large Tonics |
| AC1 | The Singing Bricks · 1/3 | Rowan Bale (Dawnpad) | Arcadia | hunt | Stone-Eaters | Kill 5 Sparkflies in Pinewhistle Wood | 2–4 | 30 XP (was 110), 40 coins, 2 Small Tonics |
| AC2 | The Singing Bricks · 2/3 | Rowan Bale | Arcadia | find | The Plumb-Cube | The Surveyor's Plumb-Cube in the rubble on Highscore Hill's west slope | 4–6 | 85 XP (was 240; 60 at a quarter), 70 coins |
| AC3 | The Singing Bricks · 3/3 | Rowan Bale | Arcadia | defend | Hold the Wall | Boundary lantern 55 m from Blockyard Camp, 14 m ring, 60 s; waves at L6: 3 Hopbits at 2 s, 2 Sparkflies at 22 s, a Pixel Lancer and 2 Hopbits at 42 s | 5–7 | 165 XP (was 380; 95 at a quarter), 100 coins, 1 Large Tonic |
| HM1 | The Unrung Note · 1/3 | Maud Corbel (Lanternfall) | Hollowmere | collect | Cracked Clappers | 5 bronze clappers across Whisper Fen (untimed) | 6–9 | 235 XP (was 650; 165 at a quarter), 115 coins |
| HM2 | The Unrung Note · 2/3 | Maud Corbel | Hollowmere | hunt | Dampening the Choir | Kill 6 Bonewalkers (anywhere on Hollowmere) and 2 Bone Archers at Saint Orrin's ruin | 8–11 | 230 XP (was 920), 155 coins, 1 Large Tonic |
| HM3 | The Unrung Note · 3/3 | Maud Corbel | Hollowmere | reach | The Low Pitch | The 8 m trigger at the ruined choir-arch on Mourning Mere's shore (new place `choir_arch`) | 10–13 | 300 XP (was 1,200), 195 coins |
| LM1 | Dead Weight · 1/3 | Tomas Kerr (Moonfall Pad) | Lumen | collect | Scattered Ballast | 6 hull-plates 22–30 m round Moonfall Pad, within 150 s of the first | 6–8 | 225 XP (was 550; 140 at a quarter), 100 coins |
| LM2 | Dead Weight · 2/3 | Tomas Kerr | Lumen | race | Low-G Relay | 7 rings on a 55 m loop round the Hush (~345 m), in order, within 70 s of ring 1 | 7–9 | 175 XP (was 700), 125 coins |
| LM3 | Dead Weight · 3/3 | Tomas Kerr | Lumen | hunt | Clear the Hold | Kill 5 Dustmoths and 4 Glimmerhops (the pointer leads to the Quietfall Wreck) | 8–9 | 215 XP (was 850), 145 coins, 1 Large Tonic |
| MR1 | Off the Ledger · 1/4 | Nadia Pelham (Waystation Nine) | Meridian | hunt | Line Inspection | Kill 6 Associates and 2 Collectors in the Cinder Canyons | 12–15 | 465 XP (was 1,850), 280 coins |
| MR2 | Off the Ledger · 2/4 | Nadia Pelham | Meridian | collect | Unfiled Requisitions | 6 relay-cards 30–50 m round the Foreclosed Depot, within 180 s of the first | 14–17 | 590 XP (was 2,350), 345 coins |
| MR3 | Off the Ledger · 3/4 | Nadia Pelham | Meridian | find | The Siphon Blueprint | The copper routing-ledger at the foot of the Chrome Spires (Waystation side) | 15–18 | 665 XP (was 2,650), 380 coins, 2 Large Tonics |
| MR4 | Off the Ledger · 4/4 | Nadia Pelham | Meridian | defend | Void the Invoice | Jammer beacon on the Glasspan Salt Flats, 14 m ring, 75 s; waves at L17: 3 Associates at 2 s, 2 Auditors at 22 s, an Enforcer and 2 Associates at 42 s, a Compliance Officer and 2 Collectors at 58 s | 16–19 | 750 XP (was 3,000), 430 coins, 2 Large Tonics |
| XW1 | The Draft of First Light · 1/7 | Bramwell Holt (Portus) | Arcadia | find | The Scorched Margin | The Brass Survey Pin in the clover 33 m west of the lone oak | 3–6 | 60 XP (was 220; 55 at a quarter), 65 coins |
| XW2 | The Draft of First Light · 2/7 | Tomas Kerr (Lumen) | Lumen | reach | What Ticks in the Hush | The 10 m trigger at the centre of the Hush | 6–9 | 165 XP (was 650), 115 coins, 1 Large Tonic |
| XW3 | The Draft of First Light · 3/7 | Bramwell Holt (Portus) | Hollowmere | find | The Borrowed Bell | The Foundry Tuning-Plate on the Tolling Tower's hill, 15 m below its top | 8–11 | 240 XP (was 950), 160 coins |
| XW5 | The Draft of First Light · 5/7 | Bramwell Holt (Portus) | Meridian | hunt | The Siphon Trunk | Kill 4 Auditors on The Last Billboard mesa and 2 Enforcers under the Chrome Spires | 13–16 | 525 XP (was 2,100), 310 coins |
| XW6 | The Draft of First Light · 6/7 | Nadia Pelham (Meridian) | Meridian | race | The Original Invoice | 8 breaker-rings in a line down the Cinder Canyons (~315 m), in order, within 85 s of ring 1 | 14–17 | 625 XP (was 2,500), 365 coins, 2 Large Tonics |
| P3 | The Cracked Arch · 3/4 | Maren Kettle (Portus) | Scoria | collect | Cold Black Glass | 6 obsidian slivers on a 40 m circle across Slagmere, within 180 s of the first | 10–13 | 365 XP (was 1,450), 225 coins |
| XW4 | The Draft of First Light · 4/7 | Bramwell Holt (Portus) | Scoria | collect | Follow the Heat | 5 signal-spikes on the Glasshorn Spires' flanks (40–65 m from the peak), within 180 s of the first | 10–13 | 375 XP (was 1,500), 230 coins |
| XW7 | The Draft of First Light · 7/7 | Bramwell Holt (Portus) | Scoria | defend | Steady the Draft | The Relief Beacon on Mount Bellows' shoulder 80 m below the Vent Terrace, 14 m ring, 90 s; waves at L15: 3 Slaglings and a Kiln Hound at 2 s, 2 Kiln Hounds and a Bellows Priest at 24 s, 2 Glassbacks and a Bellows Priest at 48 s, 2 Kiln Hounds and 2 Bellows Priests at 70 s | 14–16 | 700 XP (was 2,800), 450 coins, 3 Large Tonics |
| SC1 | The Maker's Stamp · 1/4 | Marta Braze (Anvil Rest) | Scoria | find | The First Rubbing | The stamped cast-plate at the Glasshorn Spires' foot (Anvil Rest side) | 9–12 | 275 XP (was 1,100), 175 coins |
| SC2 | The Maker's Stamp · 2/4 | Marta Braze | Scoria | hunt | Stoked to Burst | Kill 4 Kiln Hounds and 2 Glassbacks on the Slag Causeway | 10–13 | 365 XP (was 1,450), 225 coins, 1 Large Tonic |
| SC3 | The Maker's Stamp · 3/4 | Marta Braze | Scoria | race | The Ember Run | 8 rings on a 48 m loop round Slagmere (~300 m), in order, within 80 s of ring 1 | 11–14 | 415 XP (was 1,650), 250 coins |
| SC4 | The Maker's Stamp · 4/4 | Marta Braze | Scoria | defend | Read the Mould | Survey brazier on Crucible Lake's north shore, 14 m ring, 75 s; waves at L14: 3 Slaglings at 2 s, 2 Kiln Hounds at 20 s, a Glassback and a Bellows Priest at 40 s, 2 Kiln Hounds and a Bellows Priest at 58 s | 13–16 | 540 XP (was 2,150), 320 coins, 2 Large Tonics |

The story on Scoria (2026-12-01): P3, XW4, XW7 and The Maker's Stamp (SC1–SC4) above; Orla Clinker's S1–S3 (§5, the planet lane's) speak the script's accept, progress, complete and after lines. P4 requires P3 and XW5 requires XW4; no step waits for a world. The main quest's finale points down to **the Kilnwright** (its epilogue, said in XW7's moment and the journal): "The Kilnwright still hammers in the Crucible Hearth below the Vent Terrace. Bring a crew."

**Totals (D-balance-11, superseding D-balance-9's flat scale; D-balance-9 superseded D-story-4):** the 28 story steps pay **9,590 XP and 5,870 coins per life** (the 21 off Scoria 6,555 XP and 3,995 coins, the 7 on it 3,035 and 1,875); all 46 missions **29,230 XP and 9,005 coins**. The script's XP (37,070 for the story, 56,710 for all 46, against 33,570 XP from level 1 to the cap, §1.1) is scaled by 0.25 and rounded to 5; coins and items are the script's. `pnpm balance` now runs two players (`tools/balance/model.ts` `ROUTES`): one who skips the story (the nine guide missions and the wild sites) and one who also does every chain step from the low end of its recommended range (never before the step it requires). Missions take time on both routes: a hunt is its kills; anything else 90 s out from the giver and then its task (a defend its hold, a race or timed collect 0.6 of its limit, an untimed collect 20 s a piece). With the script's XP the story player reached the cap at 87.5 min with six steps still to do (SC4, MR2, XW6, XW7, MR3, MR4: 15,450 of the story's XP landing at the cap, where it counts for nothing). With a quarter, the largest round scale at which no step's XP lands at the cap, the story player reaches level 5 at 13.3 min and the cap at 112 min with MR4 the step that takes it there; the missions it does (the guides' 10,280 and the story's 9,305) are 58% of the XP to the cap. The player who skips the story reaches level 5 at 10.6 min and the cap at 76 min.

**The farming floor (D-balance-11):** each step pays at least **0.38 ×** what farming the best area for the level the story player does it at pays in the step's minutes (its turn-in plus a hunt's kills; `pnpm balance` `xp.story.floor`), and never less than D-balance-9's quarter. Six early steps sat under the floor at a quarter and are raised to the smallest multiple of 5 that meets it: P1 40 → 70, XW1 55 → 60, AC2 60 → 85, AC3 95 → 165, HM1 165 → 235, LM1 140 → 225 (+285 XP). Every other step keeps its quarter. The late steps can't rise: the story player never farms (the nine guides and the twenty wild sites already pay it 24,250 XP, 72% of the 33,570 to the cap), so every XP added to a step is one more XP past the cap. The quarter already left 3,055 XP there (two wild sites done at the cap) and 0.27 puts MR4 at it; the story player's XP past the cap is held at ≤ 3,360 (`xp.story.wasted`), and the floor's 285 XP take it to 3,340. With it the story player reaches level 5 at 13.3 min and the cap at 112.3 min (MR4 takes it there), its missions are 59% of the XP to the cap, and the lowest step (AC2, AC3, HM1) pays 0.38 of its farming against 0.22 before (P1, AC3); the player who skips the story is unchanged (10.6 and 75.9 min).

| Chain | Steps | XP before | XP now | Coins |
|---|---|---:|---:|---:|
| The Cracked Arch (Maren Kettle) | P1–P4 | 4,550 | 1,175 | 725 |
| The Singing Bricks (Rowan Bale) | AC1–AC3 | 730 | 280 | 210 |
| The Unrung Note (Maud Corbel) | HM1–HM3 | 2,770 | 765 | 465 |
| Dead Weight (Tomas Kerr) | LM1–LM3 | 2,100 | 615 | 370 |
| Off the Ledger (Nadia Pelham) | MR1–MR4 | 9,850 | 2,470 | 1,435 |
| The Draft of First Light (main quest) | XW1–XW7 | 10,720 | 2,690 | 1,695 |
| The Maker's Stamp (Marta Braze) | SC1–SC4 | 6,350 | 1,595 | 970 |
| **All 28 steps** | | **37,070** | **9,590** | **5,870** |

**Changes from the script, each the smallest that keeps the beat** (the script: `docs/story/missions.json`):
- XW7: the Vent Terrace is 60 m from the Crucible Hearth's centre, inside the Kilnwright's reach and well within the 100 m every trial site keeps beyond a boss arena, so the Relief Beacon stands on Mount Bellows' shoulder 80 m below the terrace toward Anvil Rest; the objective says so ("below the Vent Terrace"), the spoken lines still say "Vent Terrace". Its waves are L15 (the step's 14–16).
- SC4's brazier is on Crucible Lake's north shore 110 m from its centre (the lake is lava); SC1's plate is at the Glasshorn Spires' foot 78 m from the peak toward Anvil Rest; P3's slivers and SC3's rings are on Slagmere's cooled glass (dry ground, no lava within 4 m); XW4's spikes on the spires' flanks.
- P2's tin, XW1's pin and AC2's cube would sit within 30 m of an Easter-egg part (the ghost ferry at the Fen jetty, the burrow at the lone oak, the riddle cabinet on Highscore Hill): moved to 33–36 m away on the side toward the pad, objectives reworded ("on the path down to the Fen jetty", "in the clover west of the lone oak", "on Highscore Hill's west slope"); the spoken lines are unchanged.
- HM2: Saint Orrin's camp holds 3 Bonewalkers (a camp respawns in 300 s), so the 6 Bonewalkers count anywhere on Hollowmere; the 2 Bone Archers still count only at the ruin.
- XW5: no Enforcer spawns on The Last Billboard mesa (only Auditors), so its 2 Enforcers count in the Chrome Spires / Oversight Lobby area; the 4 Auditors still count on the mesa.
- LM3 counts Dustmoths and Glimmerhops anywhere on Lumen and points to the Quietfall Wreck (a wild site, not a spawn area), like L1.
- XW3's plate "at the base of the Tolling Tower" sits 15 m from the tower's top on its hill (the tower top is the place's centre, H3's reach).
- HM3's "ruined choir-arch" is a new place on a dry rise of Mourning Mere's shore (the mere's centre is water), 105 m out toward Lanternfall.
- The defend beacons' 14 m rings and the waves' levels (AC3 L6, P4 L14, MR4 L17: each step's recommended low end) are the trials' (§5); the script gave no wave level.
- MR2's relay-cards sit 30–50 m round the Foreclosed Depot wild site, placed from the Cinder Canyons' centre (checked against the site's position in `story.test.ts`).

---

## 6. Easter eggs (4 per planet)

Rules:
- The item can be claimed once per life. It is an item, so it drops on death like everything else (D).
- The hidden medal is earned once per account and stays hidden in the medal list until earned.
- The first account to claim each egg is engraved on that egg's plaque in Portus's **Hall of Firsts**
  (D): 12 egg plaques, alongside the 3 boss plaques.
- Anti-abuse (F12 review): a wrong E2/E5 answer locks that puzzle for the account for 15 s. Penalty
  spawns dissolve after 90 s, are capped at 6 per account and 12 per world copy, and pay nothing when
  killed (no XP, coins or drops). The E7 and E12 keypads lock an account out for 60 s after 5 wrong codes in a row. E10 rejects wrong inputs for 15 s; E11 rejects premature claims and expired attempts for 15 s, with a 45 s attempt window. The new puzzles spawn no NPCs and pay no XP or coins. Lockouts follow accounts across copies and planet changes.

| # | Planet | Name | Location concept | How to find it | Rare item | Hidden medal |
|---|---|---|---|---|---|---|
| E1 | Arcadia | Behind the Curtain | Lacefall waterfall, north shore of Glasswater | Walk through the left edge of the falling water. The 2 m curtain has no collision there. In the cave, press E on the offering bowl of a sleeping voxel Hopbit shrine (costs 1 coin) | **Lantern of Lacefall** (Legendary backpack: a hanging lantern shedding drifting light motes) | Behind the Curtain |
| E2 | Arcadia | Highscore Riddle Chest | A ruined voxel arcade cabinet on Highscore Hill | 4 buttons carry icons (raindrop, leaf, sun, flame). The plaque reads: *"Rain feeds the leaf, the leaf drinks the sun, the sun lights the ember."* Press raindrop → leaf → sun → flame. A wrong press resets and spawns 3 Hopbits. Icons, not colours, carry the order (colour-blind safe) | **Pixel Halo** (Legendary hat: a floating halo of square light-pixels) | New High Score |
| E3 | Arcadia | Follow the Gold | Clover Fields; a burrow under the lone oak | 1 in 25 Hopbit packs includes a non-hostile **Golden Hopbit** that flees. Stay within 15 m of it for 60 s without damaging it, and it hops into a burrow that opens into a small voxel room. Damaging it pops it for 25 coins only | **Golden Hopbit** (Legendary backpack: a tiny golden Hopbit riding the shoulders) | Follow the Gold |
| E4 | Hollowmere | The Ferryman's Lanterns | Whisper Fen and Ferryman's Isle in Mourning Mere | Light all 7 dim marsh lanterns across the Fen (E, 1 s each) within 180 s. A ghost ferry then waits at the Fen jetty for 60 s; stand on it to ride to Ferryman's Isle | **Ferryman's Oar** (Legendary weapon: Riverstaff II stats, oar model, water-wake trail; needs L6) | Paid the Ferryman |
| E5 | Hollowmere | Bellringer | Drowned Chapel, beside the altar (mission H2) | Three bell ropes carry carved icons (skull, broken lantern, candle). The plaque reads: *"Ring for the dead, then the lost, then the living."* Pull skull → broken lantern → candle. A wrong order raises 2 Bonewalkers | **Candle Crown** (Legendary hat: an iron circlet with three lit candles that drip wax) | Bellringer |
| E6 | Hollowmere | Down the Well | Saint Orrin's ruined well | Jump into the 20 m well; it ends in deep water (no fall damage, see §0). A surface-level side arch leads to the **Upside-Down Chapel**, built on its own ceiling, with the reward on the "floor" above | **Bone Bell** (Legendary backpack: a small bone bell that rings when you jump) | Down the Well |
| E7 | Meridian | Employee of the Month | Oversight Lobby manager's office (mission M2) | A wall safe has a 4-digit keypad. The break-room poster says "REFLECT ON YOUR PERFORMANCE". Digits painted mirror-reversed on the opposite wall read **7041** in the break-room mirror (a baked mirror texture, so it works on Low) | **Executive Visor** (Legendary mask: amber one-way visor with a scrolling ticker of light) | Employee of the Month |
| E8 | Meridian | Lights Out | The Last Billboard, a broken Oversight billboard on a mesa above Glasspan | Shoot out its 5 lamp targets (0.4 m each, ≥ 60 m below, no path up) within 20 s; they relight after that. A maintenance hatch at the mesa base opens into the **Signal Room** (a CRT wall) | **Static Cloak** (Legendary cape: shimmering TV-static pattern) | Lights Out |
| E9 | Meridian | Ticket #000 | Checkpoint Seven, back wall | One Associate stands facing a wall, non-hostile, with no level plate and ticket "000". Use the phrase wheel's **"Truce?"** within 5 m: it turns and walks 120 m to a freight lift, which descends to the **Vat Room** (rows of empty trooper pods, one open). Attacking it makes it vanish for 10 min | **Ticket #000 Helmet** (Legendary hat: an Associate helmet stencilled 000) | Not a Clone |
| E10 | Arcadia | The Dewdial | Pinewhistle Wood, a weathered dial among the trees | Interact with the carvings; the dial carries a gardener's clue | **Dewdial Crown** (Legendary hat: twig circlet with orbiting dew beads) | Tended the Dawn |
| E11 | Hollowmere | Afloat in the Dark | Thornwood, floating wicks around a reed coffer | A timed interaction puzzle; a wick keeper's stone carries a clue | **Wickfloat Mantle** (Legendary cape: dusk cloth with three caged amber lights) | Kept the Wicks |
| E12 | Meridian | The Quiet Shift | Cinder Canyons, a discarded work slip beside a timebox | A keypad puzzle; the slip carries an inspection clue | **Quietshift Lens** (Legendary mask: one offset octagonal lens in a copper frame) | Off the Clock |

M11 extra #5 is enabled by default. `FEATURE_COSMETICS_EXTRAS=0` disables its new sources and egg
triggers. Already-owned cosmetics remain usable. New egg rewards cannot be sold. Staged copies,
assisted copies and admin-assisted claims grant the item without writing a medal or first-finder entry.

---

## 7. Achievements: 20 medals + 12 hidden egg medals

Medals are account-bound and survive death (D). Wear one as a **title** under your name. "Life" means
since the last rebirth; "account" means cumulative.

| # | Medal | Type | Exact unlock condition | Scope | Title |
|---|---|---|---|---|---|
| 1 | Spark | progress | Finish onboarding | account | Newcomer |
| 2 | Ten Down | progress | Reach level 10 | life | Seasoned |
| 3 | Firstlight | progress | Reach level 20 | life | Firstlighter |
| 4 | Grand Tour | progress | Set foot on Arcadia, Hollowmere and Meridian | life | Wanderer |
| 5 | Cartographer | progress | Use every fast-travel pad on one planet (12 / 12 / 20) | life | Cartographer |
| 6 | Errand Runner | progress | Complete all 9 missions (the original nine, D-hunt-4) | life | Reliable |
| 7 | Tide Turner | feat | Loot-eligible on a Tidewrath kill | account | Tide Turner |
| 8 | Regicide | feat | Loot-eligible on a Hollow King kill | account | Regicide |
| 9 | Decommissioned | feat | Loot-eligible on a Receiver kill | account | Decommissioner |
| 10 | Triple Crown | feat | Loot-eligible on all three bosses | life | Triple Crown |
| 11 | Demolition Crew | feat | Break 200 props | account | Wrecker |
| 12 | Arc Welder | feat | One Stormcoil cast damages 4 different entities (needs T2+) | account | Conductor |
| 13 | Long Shot | feat | Kill a player or enemy with the Stillshot Rifle at ≥ 120 m | account | Farshot |
| 14 | Back For My Stuff | survival | After a rebirth, pick up ≥ 1 item from the pile your previous life dropped | account | Persistent |
| 15 | Untouchable | survival | Loot-eligible on a boss kill having taken 0 damage from that boss, from your first hit to the kill | account | Untouchable |
| 16 | Old Timer | survival | 3 h of online playtime in one life | life | Old Timer |
| 17 | By a Thread | survival | Drop to ≤ 5% max HP, then still be alive 60 s later | account | Lucky |
| 18 | Killed by a Woolback | joke | Die to a Woolback buck, or to fall damage within 5 s of a Woolback's knockback | account | Fleeced |
| 19 | With Friends Like These | joke | Be killed by a member of your current party | account | Trusting |
| 20 | Own Goal | joke | Die to your own Comet rocket, Scrapburst or Emberglass splash | account | Self-Starter |
| 21 | The Three Gleams | feat | Win all three trials of the Three Gleams in one life and open the Gleam Vault (§5.1) | life (earned once per account) | Gleamkeeper |
| 22 | Not Today, Nana | survival | Survive one of Granny Gust's chases on Hollowmere: 45 s in her sights without falling (§3.9) | account | Light on My Feet |
| 23 | Grounded | feat | Be loot-eligible on a Granny Gust kill (§3.9) | account | Gust Breaker |
| H1–H9 | the original 9 egg medals in §6 | hidden | Claim that egg's item | account | same as the medal name |
| H10 | Tended the Dawn | hidden | Claim the Dewdial Crown | account | Dawn Tender |
| H11 | Kept the Wicks | hidden | Claim the Wickfloat Mantle | account | Wick Keeper |
| H12 | Off the Clock | hidden | Claim the Quietshift Lens | account | Quietshift |

---

## 8. Starter characters and cosmetics

### 8.1 Shared avatar contract

- **Rig:** one humanoid skeleton for all five starters, which differ only in looks and starter weapon (D).
  The second looks (2.4) keep their own proportions on it (short legs, big heads): their joints move,
  the clips are shared, and only the pelvis track is rescaled to their legs (`chars3d/rig_astra.py`).
- **Base mesh:** sculpted in code on the shared Quaternius UAL rig (`tools/blender/chars3d`, docs/design/characters-3d.md);
  the Universal Base Characters body (CC0) [08] was the first restyle and is no longer used.
- **Budget [r2-15]:** 10–15k triangles, 1 skinned mesh, ≤ 2 materials, ≤ 75 bones, one 1024² atlas
  (512² on Low).
- **Shading [r2-15] rule 6:** anime-leaning faces with big rounded eyes that read at three-quarter
  view, chiselled planes, clumped hair, a toon ramp with a rim light, and one identity pattern mask per
  character.
- **Weapon sockets:** right hand, left hand, back.

### 8.2 Visual briefs

| Character | Silhouette | Materials | Default colours | Avoid (IP) |
|---|---|---|---|---|
| **Hexwick**: young wizard, Hexquill | Slim, a long deep-blue robe flaring at the hem; one long single-colour scarf trailing behind; a satchel stuffed with quills; the Hexquill is a quill-shaped wand that writes glowing glyphs in the air on cast [r2-04]. Pattern mask: faint constellation embroidery | brushed wool, leather satchel, ink-stained cuffs, emissive glyph strokes | Midnight palette: deep blue robe, silver trim, cyan glyphs | round glasses; a lightning-bolt scar; striped two-colour "house" scarves (the scarf is always the single primary colour); black school robes with a crest; owls; brooms; invented spell words. Any spoken words are public-domain ones (*Abracadabra*, *Fiat Lux*) [r2-04] |
| **Brother Ash**: hooded desert monk-knight, Sunbrand | Tall; the hood is deep and asymmetric, with layered sand cloth wrapped over one shoulder; a brass face-guard under the hood; brass prayer beads. Sunbrand: a lantern-cage brass hilt and an amber-white blade with a flame ribbon and forge-crackle sound [r2-04]; stowed on the back. Pattern mask: woven sun-and-ash stripes | layered linen, worn leather, hammered brass, emissive blade | Sand palette: sand cloth, umber wraps, amber accents | a brown robe over a cream tunic with a belted sash; a plain cylinder hilt with an emitter; the hum sound; **blade colour coding (the Sunbrand blade is always amber-white whatever the palette; the palette only tints the hilt inlays)**; the words "Jedi" and "lightsaber" |
| **Kappa**: folklore turtle-shell ninja, bo staff | ONE character. Squat and wide, with a domed tortoise shell patterned like river stones; a beaked face; webbed hands; the kappa's water dish on the crown, covered by a wide straw hat (kasa); a wooden Riverstaff lashed with reed cord. Pattern mask: shell-plate lines | matte green skin, shell keratin, straw, cord, wood | Moss palette: natural moss-green skin, straw hat, bark-brown wraps | coloured bandana masks; initial-letter belt buckles; elbow and knee pads; four brothers; Renaissance-artist names; pizza; a rat master; sewers; the words "Ninja Turtle". Also no yellow skin with a spiky green-and-white-rimmed shell and sneakers (a famous platformer's turtles) |
| **Unit 7**: white-armour trooper, Pocket Carbine | Compact and solid. Ivory ceramic plates over a **grey** padded undersuit (never black); a rounded helmet with **ONE round lens visor** [r3]; a "07" stencil on the shoulder; a small radio pack. Pocket Carbine: a boxy compact carbine with a top-mounted battery cell. Pattern mask: panel seams | glazed ceramic, rubberised grey suit, gunmetal | Ivory palette: ivory plates, grey suit, amber lens and bolt tracers | a T-shaped visor; a frowning mouth grille; a black undersuit showing between white plates; bucket helmets with ear caps; DL-44 / E-11 blaster silhouettes; red "pew" bolts [r2-04]. Also keep Unit 7 visibly different from Meridian's slate-grey slit-visor Associates |
| **Kappa · Wayfarer** (second look) | Short, round and big-headed: a wide cheerful face with a short beak, a teal vest with a pale belly plate, a domed shell with raised plates and a straw rim, three-fingered webbed mitts, big three-toed feet, a high conical kasa on chin cords over the crown dish | matte green skin, shell keratin, straw, cloth | Moss palette: vest and shell rim recolour; skin, shell and kasa stay | as Kappa |
| **Unit 7 · Scout** (second look) | Short and round: a big ivory dome helmet with ONE round amber optic in a slate bezel, an ivory chest shell with a vent and a status light, ball-jointed grey limbs, ivory forearm and shin shells, a radio pack with an antenna, a small "07" on the right shoulder | glazed ceramic, grey rubber, slate metal | Ivory palette: ivory shell, grey joints, amber optic | as Unit 7 |
| **Hinoko**: fire ninja, Ember Kunai (5th starter, HANDOFF 6h) | Lean and quick: a charcoal hooded cowl draping onto the shoulders, a cloth face mask, sharp amber eyes and a few dark bangs; a long rust scarf with two tattered tails trailing behind; a short wrap-front jacket with side slits, a wide belt with a knotted rope, baggy trousers into shin wraps, forearm bandages, fingerless gloves, split-toe tabi, a kunai pouch on the right thigh. Ember Seal: a 0.4 s hand seal, then a fireball. Pattern mask: an original ember-in-a-ring emblem on the back | matte cotton, wraps, leather, steel | Ember palette: charcoal cloth, rust scarf and lapel, orange emblem and fire | an orange jumpsuit; a forehead plate or headband with a symbol; leaf or spiral symbols; whisker marks; spiky blond hair; copied technique names ("Rasengan", "Shadow Clone", "Hidden Leaf", "Sharingan", any "jutsu" name from the show) |

### 8.3 The 6 palettes (new); any starter can wear any palette

| # | Palette | Primary | Secondary | Accent (emissive) | Default for |
|---|---|---|---|---|---|
| 1 | Ivory | #E9E4D8 | #6F7780 | #F2B544 | Unit 7 |
| 2 | Sand | #C8A97E | #6B4A32 | #F5A623 | Brother Ash |
| 3 | Midnight | #1E2F5C | #C9CED6 | #6FD3FF | Hexwick |
| 4 | Moss | #5E7A3A | #8A6A43 | #9BE564 | Kappa |
| 5 | Ember | #2E2A2B | #A3402B | #FF8A3D | Hinoko |
| 6 | Dusk | #4A3260 | #3E5568 | #F09A7A | – |

Mapping:
- **Primary** = robe, cloth, armour plates or the shell rim.
- **Secondary** = trim, wraps or undersuit.
- **Accent** = glyphs, visor lens, bolt tracers or hilt inlays.
- Kappa's skin stays in a natural green ramp (only the shell rim, hat band and wraps recolour).
- Hinoko: hood, mask, jacket and trousers primary; scarf and lapel secondary; the back emblem and the
  Ember Seal glow take the accent.
- The Sunbrand blade colour never changes.

### 8.4 First cosmetics list (new names except where marked)

Rarity is shown by colour and a shape icon (colour-blind safe): Common = grey circle, Uncommon = green
triangle, Rare = blue diamond, Legendary = gold star.

Cosmetics are items: they drop on death (D). Slots are hat, cape, mask and backpack.
- **Budget:** ≤ 1,500 triangles each, sharing the character atlas or using their own 256² texture.
- **Capes:** rigid, with 2–3 bones, and no cloth simulation [08].
- **Base gear:** Kappa's straw hat and Ash's hood are part of the base model and hide when a hat is
  worn (new).

| Slot | Item | Rarity | Where it comes from |
|---|---|---|---|
| Hat | Woolly Beanie | Common | Portus shop, 120 |
| Hat | Wide Straw Hat | Common | Portus shop, 120 |
| Hat | Messenger's Winged Cap [r2-04] | Uncommon | any Arcadia enemy 1/150 |
| Hat | Hard Hat (Oversight Issue) | Uncommon | any Meridian enemy 1/75 |
| Hat | Antler Crown | Rare | Bramblehorn 1/8 |
| Hat | Heron Plume Hat | Rare | Fenstalker 1/8 |
| Hat | Coral Crown | Rare | Tidewrath 1/12 (half of 1/6) |
| Hat | Hollow Crown | Legendary | Hollow King 1/25 |
| Hat | Pixel Halo | Legendary | egg E2 |
| Hat | Candle Crown | Legendary | egg E5 |
| Hat | Ticket #000 Helmet | Legendary | egg E9 |
| Cape | Traveller's Cloak | Common | Portus shop, 120 |
| Cape | Wolfpelt Cape | Uncommon | Dusk Wolf 1/200 (any planet) |
| Cape | Tide Cape | Rare | Tidewrath 1/12 |
| Cape | Court Mantle | Rare | Hollow King 1/12 |
| Cape | Saltplate Mantle | Rare | Dunebreaker 1/8 |
| Cape | Static Cloak | Legendary | egg E8 |
| Mask | Fox Mask | Common | Portus shop, 120 |
| Mask | Voxel Visor | Uncommon | Blockyard camp chest 1/10 |
| Mask | Crowbeak Mask [r2-04] | Uncommon | any Hollowmere enemy 1/100 |
| Mask | Funeral Veil | Rare | Hollow King 1/12 |
| Mask | Executive Visor | Legendary | egg E7 |
| Backpack | Bedroll | Common | Portus shop, 120 |
| Backpack | Woolback Plushie | Uncommon | Woolback 1/300 |
| Backpack | Wind-Up Key [r2-04] | Rare | The Receiver 1/12 |
| Backpack | Signal Dish | Rare | The Receiver 1/12 |
| Backpack | Tidewrath Tooth | Legendary | Tidewrath 1/25 |
| Backpack | Receiver Floodlamp | Legendary | The Receiver 1/25 |
| Backpack | Lantern of Lacefall | Legendary | egg E1 |
| Backpack | Golden Hopbit | Legendary | egg E3 |
| Backpack | Bone Bell | Legendary | egg E6 |
| Hat | Bracken Stitch Cap | Common | Portus shop, 120 |
| Cape | Dockfold Cape | Common | Portus shop, 120 |
| Mask | Petalwake Mask | Uncommon | any eligible Arcadia enemy 1/180; independent pity at 540 kills |
| Cape | Fenweave Cape | Rare | any eligible Hollowmere enemy 1/160; independent pity at 480 kills |
| Backpack | Copper Orbit Pack | Rare | Site Visit mission M3, once per life |
| Hat | Dewdial Crown | Legendary | egg E10; cannot be sold |
| Cape | Wickfloat Mantle | Legendary | egg E11; cannot be sold |
| Mask | Quietshift Lens | Legendary | egg E12; cannot be sold |
| Cape | Gleamweave Cape | Legendary | the Gleam Vault (§5.1), once per life; cannot be sold |

Planet cosmetic pity is tracked by account, life and cosmetic across travel and copy recreation.
Counters reset on a server restart or after six hours without an eligible roll for that cosmetic.

M11 looks are procedural shapes in `apps/client/src/render/Cosmetics.ts`. Bracken Stitch Cap is
moss cloth with tan stitches; Dockfold Cape is slate cloth with folded side panels; Petalwake Mask is
a faceted flower with a brass centre; Fenweave Cape is violet cloth with reed strips; Copper Orbit
Pack is a copper courier box with a round dial. The three egg looks are described in §6. All eight
use node materials, stay below 1,500 triangles, and compile in retained shader warm-up samples.
The mask shapes use petals or one offset lens, with no bandanas, T-shaped visors, mouth grilles,
crests, logos or franchise silhouettes from the §8.2 avoid lists.

For the horse (an extra after the core), [r2-04] suggests a later "Sleipnir Saddle" eight-legged horse
skin, if it is ever wanted.


### 8.5 Starter stats (issue #9, D-balance-4; code `packages/shared/src/content/starters.ts`)

A light class layer: each starter changes up to four numbers the server already computes in one place, each within
about ±12% of the base (spell power ±15%), one strength paid for by a weakness. The server applies them (max HP;
the movement budget and the dodge cooldown in `movement.ts`; spell power in `world/spells/SpellSystem.ts`), the
client predicts movement from the same row (`PlayerController.setStarterMove`), and the pick screen shows the
words and Toughness / Speed / Dodge / Magic pips. The roll itself (4.5 m over 0.3 s, i-frames), jump, swim, horse
and fall damage stay shared. **Spell power** multiplies the damage of the starter's spells (Frostbloom, Wishfall)
and the Glasswing Ward's shell; aether, costs, cooldowns, ranges and Frostbloom's slow are shared (the per-starter
spell numbers are in §2.7). Magic pips: Hexwick 5, Hinoko 4, Kappa 3, Unit 7 2, Brother Ash 2.

| Starter | Max HP × (L1 / L20) | Run / sprint m/s | Dodge cooldown | Spell power × | Shown as | Leads (model) |
|---|---|---|---:|---:|---|---|
| Base (all before) | 1.00 (100 / 290) | 6 / 9 | 1.2 s | 1.00 | | |
| Hexwick | 0.90 (90 / 261) | 6 / 9 | 1.1 s | 1.15 | Fragile, Strong magic | magic |
| Brother Ash | 1.12 (112 / 325) | 5.52 / 8.28 | 1.35 s | 0.90 | Sturdy, Slow | toughness |
| Kappa | 1.00 (100 / 290) | 6.24 / 9.36 | 1.0 s | 1.00 | Balanced, Best dodge | crowd clear, evasion |
| Unit 7 | 1.00 (100 / 290) | 6 / 9 | 1.25 s | 0.95 | Steady aim, Slow roll | duels (the reference body; pays with the roll, crowd clear and spell power) |
| Hinoko | 0.88 (88 / 255) | 6.6 / 9.9 | 1.1 s | 1.05 | Fast, Fragile | mobility |
| Traveller (#80) | 1.00 (100 / 290) | 6 / 9 | 1.2 s | 1.00 | Plain, Build it up | none by design: the base numbers, built up through the tree (#81); Brother Ash's body until it has its own |

The calls made for issue #9's open questions (the owner hasn't answered; D-balance-4): (1) max HP, run/sprint
and dodge cooldown vary (no stamina exists; carry slots, jump and fall damage stay shared); (2) a light layer,
not hard classes; (3) fixed multipliers, so they grow with the level curve; (4) yes, words plus pips; (5) every
gain is paid for, and the model checks that no starter is at least as good as another on every stat, that each
leads at least one role and none leads all, and that no starter duel is more lopsided than 0.6.

### 8.6 Controls: gamepad and touch numbers (D-controls-5, D-controls-6; code `apps/client/src/game/padMapping.ts`, `ui/touchOverlay.ts`)

| What | Value |
| --- | --- |
| Stick dead zone (radial, rescaled) | 15 % default, Settings 5–35 % |
| Response curve exponent | 1.8 default, Settings 1 (linear) – 3 |
| Look stick at full throw, look speed 1 | 3.5 rad/s yaw (~200°/s), 2.2 rad/s pitch; Settings 0.3–3× |
| Aim slowdown over a creep (never players, no pull) | look rate × 0.6 within 1.1 m of the crosshair ray, 2–60 m |
| Triggers count as pressed | past 0.35 |
| Select held for the players list | 400 ms |
| Menu focus repeat | first after 380 ms, then every 110 ms |
| Rumble | hit taken 140 ms (strength 0.35 + damage/60), kill 120–180 ms, own death 450 ms full |
| Touch stick throw | 56 px; 12 % dead zone; sprint pushed past 1.35× the throw straight ahead |
| Touch look | 0.0058 rad per px at sensitivity 1 (the mouse sensitivity setting scales it) |

---

### 8.7 Residents who talk (#82, D-agents-3; code `packages/shared/src/content/residentLines.ts`, `apps/server/src/world/residentSpeech.ts`, `tools/agent/resident-talk.ts`)

| Number | Value |
| --- | --- |
| A resident line is heard within | 30 m (speech bubble; a subtitle too for the person it answers) |
| Lines per speaker | one every 2 s, at most 12 a minute (agents only) |
| A resident greets a person within | 6 m, once per person every 5 min (greeting, then what it is doing) |
| It answers phrase-wheel lines said within | 15 m; the nearest resident answers, the rest stay quiet |
| Between two lines of one answer | 2.6 s |
| Bubble time | 2.5 s + 45 ms per character, at most 9 s |
| Lines | 12 voices, one per resident of the cast (2026-11-13; a resident in another role, and names past the cast, speak with the role's: the first four), 9 topics, 186 lines, each at most 140 characters; lines without slots are also spoken aloud (§8.8) |
| Model brain defaults | one call per 6 s at most (whole run), 120 calls and 100,000 tokens per rolling hour, 80 output tokens, 8 s timeout |

### 8.8 Spoken lines and music (2026-11-13, D-voice-1–4; code `packages/shared/src/content/dialogue.ts`, `apps/client/src/audio/speech.ts`, `game/npcTalk.ts`, `audio/music.ts`, `tools/voice`)

| Number | Value |
| --- | --- |
| Spoken lines | 497: guides, Sela, four shopkeepers (greet, farewell, idle), 15 mission offers, Sela's 5, 9 boss lines, residents' slot-free lines; since 2026-11-23 (§5.2, §8.9) the story cast's 55 idle lines, the 21 story steps' offers and their 84 accept / progress / complete / after lines, and 12 resident rumours; Scoria's (planet lane: Orla Clinker, Amos Tallow, S1–S3, the Kilnwright); since 2026-12-01 the story on Scoria: Marta, Kester and Ruth's 15 idle lines, the 7 Scoria steps' offers and 28 other lines, and Orla's 12 S1–S3 lines (accept / progress / complete / after). 3,077,370 bytes in all as 9 kbps Opus (D-integration-2) |
| Recording | Kokoro-82M v1.0, mono 24 kHz MP3 at 24 kbps, levelled to −17 LUFS under a −1.5 dBFS limiter (lowered when the encoder overshoots); about 3.2 MB in all. Measured 2026-11-14 (`tools/voice/check.ts`): 1.9–7.8 s (median 4.1), −18.7 to −17.3 LUFS (median −17.9), peaks −5.0 to −1.0 dBFS, pauses inside at most 1.2 s (Nell's cut to 0.55 s) |
| Speech is heard | from the speaker's head (1.6 m), full level within 3 m, fading out by 45 m (inverse rolloff 1.4); bosses everywhere |
| Music under speech | about −6 dB while a line plays, back over 0.5 s |
| Subtitle time | shown at once for the recording + 0.9 s, at least 2.5 s + 45 ms per character, at most 9 s; held again when the recording starts, for its length + 0.9 s (D-voice-fix-1); text only: the reading time |
| Decoded speech cache | 32 MiB, least recently used out first, never a line that is playing (D-voice-fix-2) |
| Music scheduling | 250 ms ahead on a 50 ms timer; a late tick skips what went by, at most 24 sources a tick (D-voice-fix-3) |
| Idle remarks | the nearest character 3.5–12 m away, not before 6 s on a body, each character at most every 50 s, anyone at most every 18 s, never with a panel open |
| Voices volume | default 90 % (Settings → Audio); Subtitles on by default |
| Music combat layer | in when you hit something or something hits you, out 5 s after the last hit (fades over about 1 s) |
| Music night variant | follows the sky's night factor: pad cutoff −45 %, theme an octave lower and 35 % softer, arpeggio −60 %, high bells |

### 8.9 The story cast (2026-11-23, lane story-build; code `packages/shared/src/content/storyWorld.ts`, `dialogue.ts` STORY_CAST, client `apps/client/src/world/storyCast.ts`; script `docs/story/characters.json`)

Fourteen characters, each inside the safe ring where the script puts them, on clear floor ≥ 8 m from the pad centre, off paths and stalls, ≥ 7 m from portals and ≥ 4 m from every other character and object you use (checked in `packages/shared/src/content/story.test.ts`). Each wears the shared humanoid rig with a palette, a starter body, catalogue cosmetics and one prop of primitives; the label's second line is their role. E talks (§5.2); five idle lines each (the nearest within 12 m says one now and then, §8.8). Voices: `tools/voice/cast.ts`, each unlike whoever stands near them.

| Character | Where (place: east, north m) | Look: palette · body · wears · prop | Voice (Kokoro) | Gives |
|---|---|---|---|---|
| Bramwell Holt, Keeper of the Hall of Firsts | Portus Plaza −16, −7 (steps of the Hall) | Ivory · Hexwick · brass loupe on the brow | bm_george + bm_lewis, 0.98 | The Draft of First Light 1, 3, 5 |
| Maren Kettle, Portal Glazier | Portus Plaza −20.4, 12.3 (Hollowmere portal court) | Ember · Hexwick · a pane of teal glass | af_jessica, 1.05 | The Cracked Arch |
| Davy Calkin, Harbour Bell-Runner | Portus Plaza 21.3, 10.8 (toward the East Gate) | Sand · Hinoko · Woolly Beanie, canvas messenger bag | am_michael + am_puck, 1.14 | — |
| Rowan Bale, Fence-Mender | Dawnpad 22.7, 16.5 (wall toward Clover Fields) | Moss · Kappa · wooden mallet | am_onyx + am_fenrir, 0.88 | The Singing Bricks |
| Pippa Fallow, Woolback Dyer and Kite-Tailor | Dawnpad −6.3, −12.2 (by the Trading Post) | Ivory · Hinoko · marigold-and-indigo kite on her back | af_river, 1.02 | — |
| Maud Corbel, Bell-Tuner | Lanternfall 9, −4 (near Sexton Mabry) | Dusk · Hexwick · bronze tuning fork | bf_alice + bf_lily, 0.94 | The Unrung Note |
| Gideon Rush, Retired Fen-Boatman | Lanternfall −30.7, −22.3 (Whisper Fen side) | Sand · Brother Ash · Wide Straw Hat, punting-pole with a brass hook | bm_daniel + am_fenrir, 0.90 | — |
| Tomas Kerr, Salvage Mechanic | Moonfall Pad −4, −9 (near Odile) | Ivory · Unit 7 Scout · heavy wrench | am_eric + am_onyx, 1.00 | Dead Weight; The Draft of First Light 2 |
| Vera Halstead, Sky-Counter | Moonfall Pad 8, 7 (the rim, watching Arcadia) | Midnight · Hexwick · brass quadrant | af_nova, 0.92 | — |
| Nadia Pelham, Former Oversight Line-Auditor | Waystation Nine −18.5, 9 (behind Waystation Supply) | Midnight · Hexwick (a woman in a stripped slate jacket; Unit 7's armour until 2026-12-01) · steel clipboard | af_alloy, 1.05 | Off the Ledger; The Draft of First Light 6 |
| Harlan Croft, Salt-Hauler | Waystation Nine −12, −5.5 (pad rim) | Sand · Brother Ash · amber twin-lens goggles | am_fenrir + am_echo, 0.88 | — |
| Marta Braze, Foundry Scholar | Anvil Rest −13.1, 3.6 (by the Forge Hall) | Ember · Hinoko · a leather tube of rubbing-paper on her back | af_kore + af_jessica, 1.10 | The Maker's Stamp |
| Kester Shale, Obsidian Harvester | Anvil Rest −18, 21 (toward Slagmere, beside the north gate) | Dusk · Hinoko · a shard of black core-glass | am_liam + am_echo, 0.90 | — |
| Ruth Sinter, Heat-Watcher | Anvil Rest −18, −21 (the rim over Crucible Lake, beside the south gate) | Ivory · Brother Ash · a brass pressure-whistle | bf_emma + bf_isabella, 1.00 | — |

On Scoria, Orla Clinker (the guide) and Amos Tallow (the Cooling Rack) are the planet lane's (D-planet-1); Marta, Kester and Ruth are the story's.

**Portus rumours:** the script's eight rumours are resident lines on a new `rumour` topic (residentLines.ts STORY_RUMOURS; one per resident voice, the first four twice). In Portus a resident's greeting is followed half the time by a rumour instead of what it is doing (`tools/agent/resident-talk.ts`).

## 9. Asset sources

**Rule (D):** code is MIT and our own art is CC BY 4.0. Keep a manifest per file: author, URL, licence,
download date, modifications and hash [13]. **ElevenLabs outputs never go in the repo** (D). Per
[r2-02]:
- No plan allows CC0/CC-BY relicensing of ElevenLabs output.
- Host the boss-line files outside git (Cloudflare asset bucket) with a "not licensed for reuse" note.
- Use Voice Design voices only. Default voices expire 31 Dec 2026, and Library voices are clones of
  real people.

| Need | Source | URL | Licence | Status |
|---|---|---|---|---|
| Rigged base characters | Quaternius Universal Base Characters (free Standard tier; ~13k triangles average) | https://quaternius.itch.io/universal-base-characters | CC0 | verified [08] |
| Outfit parts | Quaternius Modular Character Outfits: Fantasy | https://quaternius.com/packs/modularcharacteroutfitsfantasy.html | CC0 | verified [08] |
| Skeleton / NPC placeholders | KayKit Skeletons; KayKit Adventurers | https://kaylousberg.itch.io/kaykit-skeletons · https://kaylousberg.itch.io/kaykit-adventurers | CC0 | verified [08]; different body style from Quaternius, so restyle before mixing |
| Animations | Quaternius Universal Animation Library 1 and 2 (Standard tier) | https://quaternius.itch.io/universal-animation-library · https://quaternius.itch.io/universal-animation-library-2 | CC0 | licence verified [08]; **exact free-archive clip list not inspected** |
| Animations (fallback) | KayKit Character Animations, the **current** pack (161 clips), not the legacy one | https://kaylousberg.itch.io/kaykit-character-animations | CC0 | verified [08] |
| Rigging aid + clips | Mesh2Motion (code MIT; its rigs and animations CC0) | https://mesh2motion.org/ · https://github.com/Mesh2Motion/mesh2motion-assets | MIT / CC0 | verified [08]; check any third-party sample models separately |
| Prototype characters | Kenney Animated Characters (Protagonists, Retro, Survivors), Blocky Characters | https://kenney.nl/assets/animated-characters-protagonists | CC0 | verified [08] |
| Animals (horse) | Quaternius low-poly animated animals | https://quaternius.itch.io/lowpoly-animated-animals | CC0 | horse verified [r2-04] and used (docs/ASSETS.md); the pack is cow, horse, llama, pig, pug, sheep, zebra (no wolf) |
| Props, HDRIs, textures | Poly Haven | https://polyhaven.com/license | CC0 | verified [13], [07] |
| Materials | ambientCG | https://docs.ambientcg.com/license/ | CC0 | verified [07] |
| Props, UI | Kenney asset packs | https://kenney.nl/support | CC0 | verified [13] |
| Real-object scans | Cleveland Museum of Art armour for man and horse (119.8k triangles, so decimate to ≤ 5k); Tula Arms Museum flintlock | https://sketchfab.com/3d-models/196488-armor-for-man-and-horse-faca2ad557f64809b598c3a646a8804f · https://sketchfab.com/3d-models/flintlock-pistol-792ca024195d4292829d8d0b304ced30 | CC0 | verified on page [r2-04]; other Sketchfab "CC0 heritage" items need a per-model check |
| Prop shattering | three-piñata | – | MIT per (D) | **licence not verified by any report** |
| SFX (code-generated) | ZzFX, ZzFXM | https://github.com/KilledByAPixel/ZzFX · https://github.com/keithclark/ZzFXM | MIT | verified [r2-02] |
| SFX (generator) | jsfxr | https://github.com/chr15m/jsfxr | Unlicense / MIT | tool licence verified; **output terms unstated (unverified)** [r2-02] |
| SFX packs | Kenney audio (Interface 100, Impact 130, RPG 50, Sci-fi 70, Digital 60, UI 50, Jingles 85, Voiceover 90 sounds) | https://kenney.nl/support | CC0, attribution not required | verified [r2-02] |
| SFX gaps | Freesound with the `license:"Creative Commons 0"` filter (BY 4.0 acceptable with credit; skip NC and Sampling+) | https://freesound.org/help/faq/ | CC0 / CC BY 4.0 | filter tested [r2-02]; listen for embedded franchise sounds [07] |
| Music, Arcadia | Juhani Junkala (SubspaceAudio), "5 Chiptunes (Action)" | https://opengameart.org/content/5-chiptunes-action | CC0 | verified [09] |
| Music, Portus / ambient | Kounine, "Bruno Simon Free Music Pack" | https://kounine.itch.io/bruno-simon | CC0 | verified [09]; **per-planet fit not auditioned** |
| Music, Meridian | Pro Sensory "Aerobics Synth Wave" / "Synth Wave"; cynicmusic synthwave tracks (OpenGameArt) | https://opengameart.org/content/aerobics-synth-wave | CC0 | verified [09]; synthwave fits Meridian's chrome only, not the overall look |
| Music, Hollowmere | Kevin MacLeod (incompetech), a dark-ambient track to be picked | https://www.incompetech.com/music/royalty-free/faq.html | CC BY 4.0, exact credit line: "Music by Kevin MacLeod (incompetech.com), Licensed under Creative Commons: By Attribution 4.0" | licence verified [07], [09]; **track not chosen**; Content ID claims possible on videos [07] |
| Music (alternative) | glitchart tracks on OpenGameArt | – | CC BY 4.0 | verified [09] |
| Original music (option) | ACE-Step 1.5, run offline | https://huggingface.co/ACE-Step/Ace-Step1.5 | MIT model; output rights are an inference, not an express grant | [13] |
| Fonts | Google Fonts (OFL families) | https://github.com/google/fonts#license | OFL-1.1 | verified [07] |
| Boss voice lines | ElevenLabs TTS with Voice Design | – | proprietary output; never in the repo | [r2-02]. **Unknown:** the owner's plan. Free is non-commercial and needs "elevenlabs.io" in the title, and the Use Policy forbids under-18-directed experiences without approval |

**Excluded** [08], [07], [13], [r2-02], [09]:
- Characters and animation: Mixamo library clips/characters, Synty, AccuRIG/ActorCore raw exports,
  VRoid presets, Ready Player Me (shut down 31 Jan 2026), Avaturn.
- Audio: Sonniss GDC bundles (repo-unsafe), Pixabay music (no redistribution as music files), White
  Bat Audio, Suno free tier, Udio, MusicGen weights (NC), ElevenLabs SFX/music in the repo.
- Other: British Museum CC BY-NC-SA scans, and scraping Poly Pizza.

---

## 10. Every proper name used, checked against the IP line

Check = no owner names or near-misses (Jedi, lightsaber, Hogwarts, Ninja Turtles, -zilla, one-letter
variants), no famous-franchise proper names, no exact titles of other games. This is a reasoned check,
not a trademark search.

| Group | Names | Result |
|---|---|---|
| Decided (D) | FIRSTLIGHT, Portus, Arcadia, Hollowmere, Meridian, Hall of Firsts, Hexwick, Brother Ash, Unit 7, Hexquill, Sunbrand, Pocket Carbine, Woolback, Dusk Wolf, Tidewrath, The Receiver, Meridian Oversight, Hollow Court | OK, with flags: **Hollow King** is one word from *Hollow Knight* (Team Cherry); keep, with fallback "the Barrow King". **Kappa** is folklore (fine), but also an apparel trademark and a Twitch emote; low risk in games. **Tidewrath** is flagged Y in [r2-04] because of the kaiju archetype; mitigated by the design rules in 4.2 |
| Wild lane (2026-11-14) | Clover Meadows, Fernshade Wood, Thistle Heath, Sedge Marsh, Greyreed Fen, Inkwater Mire, Ashwood Barrens, Glowcap Hollow, Cracked Flats, Pale Dunes, Rust Steppe, Saltglass Pan, Dark Mare, Pale Uplands; Hedge Finch, Clover Kit, Lake Darter, Lamplight Beetle, Fen Crow, Bog Hopper, Mere Eel, Ghost Moth, Dust Lark, Rock Skink, Brine Minnow, Ember Mite; Granny Gust, Gale Dash, Cane Rap; medals Not Today, Nana and Grounded | OK (generic words). Granny Gust builds on the folklore of a speeding old-woman ghost (issue #2); deliberately not "Turbo Granny"/"Turbo Baba" and nothing of any manga or anime version: her look (lantern, cane, teal shawl, white bun, a wisp for feet), lines and mechanics are our own |
| Starter looks (new, round 2) | River ninja, Wayfarer (Kappa); Trooper, Scout (Unit 7) | OK (generic words) |
| Plain starter (new, #80) | Traveller | OK (a generic word; wears Brother Ash's existing body, no new look) |
| Ninja starter (new, 6h) | Hinoko, Ember Kunai, Ember Seal | OK. "Hinoko" is the Japanese common noun for flying sparks (火の粉); no franchise character of that name known to us. "Ember Seal" and "Ember Kunai" are generic words (a kunai is a real tool). Rejected: "Kage", "Rin", "Hotaru", "Homura", "Hibana", "Kitsune"/fox motifs (all close to famous anime characters or the nine-tailed fox), "Wren" (already the example player name in UI copy and tests). Reasoned check only |
| Weapons (new / [05]) | Riverstaff, Bearded Axe, Quarry Hammer, Emberglass Staff [05], Stormcoil, Scatterpipe [05], Yew Longbow, Stillshot Rifle, Comet Launcher, Scrapburst Grenade [05], Patchkit [05], Prism Bubble, Radio, Small/Large Tonic, Ferryman's Oar | OK. I rejected "Skyhammer" (Warhammer), "Boomtube" (DC's "Boom Tube"), "Farsight" (Warhammer 40k) and "Stonemaul" (WoW) |
| Arcadia creatures (new) | Brightbits (faction), Hopbit, Golden Hopbit, Sparkfly, Linewyrm, Bomblet, Pixel Lancer, Cabinet Golem | OK, except "Hopbit": one letter from a franchise word, which this section's own rule bans; owner decision, still open (display name only, the id can stay). Silhouettes must follow the avoid list in 3.2 |
| Hollow Court [12] / (new) | Bonewalker, Gnawer, Cantor, Crypt Sentinel [12]; Bone Archer, Marsh Wisp [r2-04] | OK (generic) |
| Meridian Oversight [12] / (new) | Associate, Enforcer, Collector, Auditor, Compliance Officer | OK (generic job titles; "Collector" is a common noun, not Marvel's character) |
| Wildlife (new) | Bramblehorn, Fenstalker, Dunebreaker | OK |
| NPCs (new) | Lark, Sexton Mabry, Rook Calder, Juno Vale | OK |
| Outpost shops (round 2, new) | Dawnpad Trading Post (Pell Hayward), Lanternfall Stall (Nell Ashgrove), Waystation Supply (Clerk Ostrow) | OK (ordinary given names and surnames; "Waystation" is a common noun). Rejected Odo and Pike (Star Trek characters) |
| Places (new) | Arcadia: Dawnpad, Clover Fields, Glasswater Lake, Gull Point, Tide Stones, Lacefall, Highscore Hill, Blockyard Camp, Kestrel Peak, Pinewhistle Wood. Hollowmere: Lanternfall, Whisper Fen, Drowned Chapel, Saint Orrin's Well, Upside-Down Chapel, Ossuary Camp, Mourning Mere, Ferryman's Isle, Thornwood, Tolling Tower, the Hollow Nave. Meridian: Waystation Nine, Cinder Canyons, Brinewater Lake, Glasspan Salt Flats, Checkpoint Seven, Chrome Spires, Oversight Lobby, The Last Billboard, Signal Room, Vat Room, Foreclosure Yard, Override Consoles. Portus: Portus Exchange | OK. I rejected "Silverfall" (a 2007 RPG title), "Mirrormere" (Tolkien), "Redwall" (book series), "Vesper" (superseded avatar) and "Bitworks" |
| Boss phases and attacks | Rising, Undertow, Riptide, Moored, Tail Slam, Brine Spit, Tide Surge, Steam Vents, Coral Pillars; Audience, Procession, Requiem, Royal Judgement, Sceptre Sweep, Bone Volley, Grave Hands, Toll of Ages, Court Summons; Audit, Restructuring, Hostile Takeover [12], Asset Freeze, Foreclosure, Stomp, Shoulder Volley, Sweep Laser, Freight Containers, Crane Legs | OK |
| Missions | Pest Control, The Lost Bell, The Big Lake, Silence the Choir, The Sexton's Ledger, The Tolling Tower, Performance Review, Whistleblower, Site Visit | OK |
| Eggs and medals | Behind the Curtain, New High Score, Follow the Gold, Paid the Ferryman, Bellringer, Down the Well, Employee of the Month, Lights Out, Not a Clone; Spark, Ten Down, Firstlight, Grand Tour, Cartographer, Errand Runner, Tide Turner, Regicide, Decommissioned, Triple Crown, Demolition Crew, Arc Welder, Long Shot, Back For My Stuff, Untouchable, Old Timer, By a Thread, Killed by a Woolback, With Friends Like These, Own Goal | OK. I rejected "Kingsbane" (Hearthstone weapon), "Kingslayer" (Game of Thrones epithet), "Tidebreaker" (too close to Dota's "Tidebringer"), "Hawkeye" (Marvel) and "Leap of Faith" (Assassin's Creed) |
| Titles | Newcomer, Seasoned, Firstlighter, Wanderer, Reliable, Decommissioner, Wrecker, Conductor, Farshot, Persistent, Lucky, Fleeced, Trusting, Self-Starter | OK |
| Cosmetics | Woolly Beanie, Wide Straw Hat, Messenger's Winged Cap, Hard Hat (Oversight Issue), Antler Crown, Heron Plume Hat, Coral Crown, Hollow Crown, Pixel Halo, Candle Crown, Ticket #000 Helmet, Traveller's Cloak, Wolfpelt Cape, Tide Cape, Court Mantle, Saltplate Mantle, Static Cloak, Fox Mask, Voxel Visor, Crowbeak Mask, Funeral Veil, Executive Visor, Bedroll, Woolback Plushie, Wind-Up Key, Signal Dish, Tidewrath Tooth, Receiver Floodlamp, Lantern of Lacefall, Golden Hopbit, Bone Bell; palettes Ivory, Sand, Midnight, Moss, Ember, Dusk | OK. "Hollow Crown" is Shakespeare (public domain) |
| M11 cosmetics | Bracken Stitch Cap, Dockfold Cape, Petalwake Mask, Fenweave Cape, Copper Orbit Pack, Dewdial Crown, Wickfloat Mantle, Quietshift Lens | Original descriptive names; no §10 franchise names, near-misses or exact game titles identified. Reasoned check only |
| M11 eggs, medals and titles | The Dewdial, Afloat in the Dark, The Quiet Shift, Tended the Dawn, Kept the Wicks, Off the Clock, Dawn Tender, Wick Keeper, Quietshift | Original or ordinary phrases; no §10 franchise names, near-misses or exact game titles identified. Reasoned check only |
| The Three Gleams (2026-11-12) | Sela Marchbank, the Three Gleams, the Swift / Steadfast / Patient Gleam, gleam shard, the Gleam Vault, Gleamweave Cape, Gleamkeeper; Kite Season, The Long Vigil, vigil lamp | Original. Deliberately no keys, gates, egg-hunt or scoreboard-book wording from the well-known contest novel and film, and no names from it. Rejected: "Dawnshard" (a published novella), "Vaultwarden" (a software product), "Vance" and "Teague" as surnames (game and film characters), "Merriweather" (a film character). Reasoned check only |
| Spells (new, 2026-11-12) | Aether; Skipstep, Frostbloom, Wishfall, Glasswing Ward | OK. "Aether" is the old word for the upper air (generic; many games use it as a common noun). "Glasswing" is a real butterfly. Rejected: "Starfall" (a World of Warcraft druid spell and a Warcraft III ability), "Blink" (Dota and Warcraft ability name), "Frost Nova" (Warcraft and Diablo), "Mana" (generic but every other game's word). Reasoned check only |
| AI residents (2026-11-12, `tools/agent/residents.ts`) | Brindle_Oake, Tamsin_Hollis, Marlo_Thistle, Juniper_Fenn, Garnet_Moss, Hesper_Dunn, Sable_Finch, Corbin_Reed, Wendell_Crane, Odessa_Larch, Ptolemy_Birch, Isla_Thornby | OK (ordinary given names with plant, bird and tree surnames; none shares a word with a name already in the game, which `apps/server/test/residents.test.ts` checks). Rejected: "Fennick Shaw" (one step from a Star Wars bounty hunter), "Odessa Quill" (a Marvel surname), "Juniper Vane" (too close to Juno Vale, the Portus keeper), anything with "Wren" (the example player name) |
| Wild sites (2026-11-13, §3.7) | Bellwether Watch, Emberfall Keep, Skyhook Arch, the Lantern Shrine, the Sunken Barrow, the Hollow Elm, Relay Mast Four, the Foreclosed Depot, the Long Haul wreck | OK. Plain English words and compounds; "skyhook" and "long haul" are generic terms, not titles; none names a known game, film or franchise place. |
| Lumen (lane sky, 2026-11-13) | Lumen, the Dustborn, Glimmerhop, Dustmoth, Cratermaw, Surveyor Odile, Moonfall Pad, the Hush, the Quietfall Wreck, The Thing in the Wreck | Original or ordinary words; "Lumen" is a common Latin word for light (also a unit of light), no franchise moon or character of that name known to us. Reasoned check only |
| Weapons (2026-11-13, lane weapons) | Winged Boarspear, Windlass Crossbow, Shepherd's Lantern | OK: ordinary words for real tools (a boar spear has wings; a windlass spans a crossbow; a shepherd carries a lantern on a crook). Rejected "Mothlight" (an experimental film title) and "Thornreach" (too close to Thornwood). The looks avoid the red-tasselled opera spear, repeating and wrist crossbows, a crozier spiral and any soul-in-a-lantern or green ring-lantern (recipe headers in `tools/blender/props3d/items`). |
| The writer's story (2026-11-23, `docs/story/BIBLE.md` §7) | Bramwell Holt, Maren Kettle, Davy Calkin, Rowan Bale, Pippa Fallow, Maud Corbel, Gideon Rush, Tomas Kerr, Vera Halstead, Nadia Pelham, Harlan Croft; Orla Clinker, Amos Tallow, Marta Braze, Kester Shale, Ruth Sinter, The Cooling Rack; Sootbough, The Slag Causeway, The Vent Terrace, The Crucible Hearth, the ruined choir-arch; The Kilnwright; The Light-Draft, Pour-Tender, Slag-Skimmer; chains The Draft of First Light, The Cracked Arch, The Singing Bricks, The Unrung Note, Dead Weight, The Maker's Stamp, Off the Ledger; missions Dew-Cut Quartz, Fen-Silt Putty, Cold Black Glass, A Borrowed Spark, Stone-Eaters, The Plumb-Cube, Hold the Wall, Cracked Clappers, Dampening the Choir, The Low Pitch, Scattered Ballast, Low-G Relay, Clear the Hold, The First Rubbing, Stoked to Burst, The Ember Run, Read the Mould, Line Inspection, Unfiled Requisitions, The Siphon Blueprint, Void the Invoice, The Scorched Margin, What Ticks in the Hush, The Borrowed Bell, Follow the Heat, The Siphon Trunk, The Original Invoice, Steady the Draft | OK, the writer's reasoned check (BIBLE.md §7: ordinary given names with trade, craft and nature surnames; original compounds; no keys, gates, egg-hunt or scoreboard-book wording). Rejected in drafting: Toby Pike, Pippa Wren, Hester Vane, Nadia Kestrel, Vera Lune, Torin Slag, Finnick/Soren Tallow, Selma Braze, Cinderwood/Ashwood/Emberwood, Vulcan/Surtr/Ragnaros/Embermaw (reasons in BIBLE.md). Built so far: everything but the Scoria names, which come with the planet lane |
| World events, races, duel ring, sites (2026-11-23, lane worlds, §3.7, §3.10) | Thistledown Mill, the Old Toll Hall, the Nine Stones, the Weeping Crypt, Pumpworks Nine, Shelter Seventeen, Stillwater Observatory, Starcrate Fall, Lantern Coffer, Freight Pod Drop, Moonfall Shard, Cinder Coffer, Glitch Surge, Restless Night, Audit Sweep, Dust Surge, Slag Stir, Woolback Migration, Brightfield Loop, Fenrunner's Round, Salt Mile, Low-G Lap, Cinder Lap, the Duel ring | OK: plain English, descriptive; no franchise names or near-misses |

---

## 11. Conflicts between the reports and DECISIONS.md (DECISIONS wins)

| Report | Report says | DECISIONS / this bible |
|---|---|---|
| 04 | Cap 30 (99 later), `45 × L^1.8`; Tokens, Legend score, Continue Coin, Zone Laws, the Hunt, attributes, perks, Heirloom kits; 50% of tokens destroyed on death | Cap 20; level 2 in ~1 min, level 5 in ~10 min; coins only; everything drops into a permanent pile; no perks or attributes |
| 04, 05, 12 | PvE first, PvP deferred or opt-in; no friendly fire; explosions don't hit allies | Open PvP outside safe zones at any level; friendly fire on, including in parties |
| 05 | Zone capability rules (Bitcrush Commons, Elderwild Grove, Ember Foundry; tech/magic blocked) | Superseded (Zone Laws) |
| 05 | Rarity tiers (common→legendary, artifact) with mods; Echo Spool, Lane Skimmer, Foundry Walker, Palinode Bell; level cap 10 | 3 tiers per weapon, gated at L6/L12; only the (D) weapon list; rarity only on cosmetics |
| 05 | "No physical terrain destruction" | Destruction is core (props, camp walls, arena cover) |
| 05 | Shift = dodge, Q = utility, two weapon slots + utility/consumable/artifact slots | Shift = sprint, C = dodge (D1), 1–4 hotbar + 16 backpack. **R reload is needed but not in (D)**; log it |
| 05 | Pocket Carbine is the universal starter | Per-character starters; the Carbine is Unit 7's |
| 06 | Firstlight as the hub name; Quarterdeck, Hollow Vault, Gridlock, Bastion; Hunt keys, gates, Red Book, Monolith, seasons; Tally Corp, the Architect; a Hollow King who duels at a game table | Portus hub + Arcadia, Hollowmere, Meridian; Hall of Firsts; the Hollow King is a co-op combat boss |
| 08 | 8 presets (Relay, Vesper, Rivet, Dawn/Night Reed, Ledger, Moss Circuit, Beacon); a parts-based creator | 4 starters × 6 palettes + cosmetics |
| 08 vs r2-15 | Avatar 8–12k triangles / 64 bones | Report-vs-report; this bible uses r2-15's later 10–15k / 75 |
| 12 | Zones Z1 Glitch Flats, Z2 Hollow Court, Z3 Meridian Perimeter, Z4 Castle Siege; Bitrot Leviathan; Meridian Incursion event; siege final battle | Three planets with the (D) bosses; no siege or Incursion |
| 12 | Enemy level clamped to the player's level | Fixed level per area (shared world) |
| 12 | Evac pads, a bail-out teleport, death recap card, arena gate locks at fight start | No evac or bail-out in (D); death card cut; bosses always open, no gate lock |
| 12 | 80–150 ambient crowd avatars in the hub | "No fake players, ever" (D); NPCs must read as NPCs |
| 12 | The Receiver at L15 with 4,000 HP as a solo final-battle boss | L20, co-op-tuned, 30,000 HP₂ |
| r2-04 | Clone soldiers: avoid **white armour** and T-visors | (D) chose a white-armour trooper. Mitigated with ivory plates over grey (never black), one round lens, no T-visor |
| r2-04 vs r3 | Tidewrath as a "low serpentine sea-dragon in verdigris and rust" | Report-vs-report; this bible follows the later keyframe (crocodilian-turtle quadruped, stone and coral) |
| r2-04 | Energy sword named "Thirty-Torch Brand" | (D) named it Sunbrand; the lantern-cage design is kept |
| r2-04 | Clone troopers as "Toothsown Hoplites", every face different | Brief: Meridian clones are identical armoured troopers (Associates) |
| r2-05 | PvP off on planet 1, consent on planet 2, ±5 levels on planet 3; skull, new-player shield, PvP off in boss arenas; coins-only drops; no trading | Open PvP everywhere outside safe zones; no wanted system or brackets; everything drops; trade by dropping |
| r2-05 | Downed-not-dead in arenas (mechanic C) | No downed state (D) |
| r2-05 | Perks at L5/10/15/20; cosmetic wardrobe "decide" | No perks in (D). Cosmetics are items, so they drop on death (D lists only account, name, medals and Hall of Firsts as kept). **This is an interpretation; confirm** |
| r2-05 | 10 s combat tag, 5 s logout channel, body stays 60 s; killer-only loot window | 30 s countdown, 10 s after combat, body stays 30 s; piles last forever and anyone can loot |
| r2-08 | Book: logging out leaves you exposed for about a minute (unverified) | 30 s (D) |
| 13 | CC0 for original art; a "retro future" neon direction | Own art CC BY 4.0 (D); look per R3 Q2 (muted menus, saturated planets) |
| 07 | Apache-2.0 for code | MIT (D) |
| 09 | Synthwave palette and music as the main identity | Palette superseded; synthwave tracks kept only as a Meridian music option |
| r2-02 | ElevenLabs for ~25 SFX, 3 loops, 3 tracks and 30 lines | Only a few boss lines now (794 credits) (D); this bible uses 9 lines (289 characters) |

**Open items for the builder to log as run decisions:**
1. R as the reload key.
2. Confirm that cosmetics drop on death.
3. Safe-zone ring radius of 12 m around pads.
4. Hollow King name risk.
5. three-piñata licence check.
6. Which ElevenLabs plan the owner is on.
