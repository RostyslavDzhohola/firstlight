# FIRSTLIGHT Story Bible

This document sets the canonical through-line, deepened and new cast, Scoria places and boss, mission chains, ambient rumours, and §10 name registry for **FIRSTLIGHT**. Companion data files sit beside it in `docs/story/characters.json` and `docs/story/missions.json`.

No Easter-egg solutions are spoiled or invented here. All mechanics stay inside the game's existing objective types (`hunt`, `find`, `reach`, `collect`, `race`, `defend`) and boss rules (`docs/content.md` §4–§5).

---

## 1. The Through-Line: The Draft of First Light

Long before Portus raised stone walls or anyone carved a name into the **Hall of Firsts**, a single creative flare remembered as **the First Light** poured out of a planetary foundry (**Scoria**) to seed a ring of small, livable worlds around a harbour stone (**Portus**). Nobody remembers who lit the furnace. The makers left no statues, no manifestos, and no owner's manual—only working worlds linked by **the Light-Draft**, the quiet current that flows through the portal arches, keeps the lamps warm, and folds fallen travellers back to Portus to begin a fresh life.

Each world was cast from a different temper of that same fire:

- **Scoria** is the **foundry itself**—black basalt plains, burning rivers, obsidian spires, and **Mount Bellows**, the great kiln left banked and running after the makers walked away. Its **Kilnborn** are not an army; they are untended workshop tools (*Pour-Tenders*, *Slag-Skimmers*) still trying to keep a cooling vat clear of impurities.
- **Arcadia** was poured for **play and pattern**—bright meadow, crisp square-cast stone, and **the Brightbits**, a tidy grid-bound repair crew whose world stays cheerful so long as the pattern-beat stays steady.
- **Hollowmere** was poured for **memory and dampening**—peat marshes, vigil lamps, and bronze bells cast with Scorian slag so excess heat could bleed off as sound instead of flame. Its fog keeps the borders between lives thin.
- **Meridian** was poured for **measure and accounting**—flat salt, sharp sightlines, and tall relays meant to keep the circuit balanced, until its caretaker apparatus (**Meridian Oversight**) decided that keeping accounts meant owning the sky and billing the other worlds as delinquent inventory.
- **Lumen** was the **cool drop** spun off Arcadia when it set—an airless, quarter-gravity lookout post with an old First Light relay buried in **the Hush** to watch over the meadow below.
- **Portus** is the **harbour anvil** at the hub: small enough to keep safe, where **Sela Marchbank** lights the plaza lamps by hand every evening beside the **Gleam Vault**—not a mere treasure chest, as Scoria's maker-marks eventually reveal, but a foundry balance-gauge waiting for travellers to carry live light home from across the worlds.

### What Went Wrong—and the Mystery That Links All Six Bodies

For ages, the circuit balanced itself. Lately, **the draft has gone crooked**, and every world's trouble traces back to the same hidden pull:

1. **Meridian Oversight** found an old survey blueprint in the Cinder Canyons, realised the worlds share one buried light-current, and quietly built **siphon-coils** disguised as relay masts and billboards to drain the other worlds' light-draft into **Foreclosure Yard**—powering endless clone Associates and **The Receiver** so Oversight could foreclose every portal from Portus outward.
2. To map the circuit cleanly in vacuum, Oversight dispatched the freighter ***Quietfall*** through the portal network toward **Lumen** carrying a scorched Scorian slag-core. The old relay in **the Hush** cut the ship's drive mid-descent to stop hot slag hitting Arcadia; the *Quietfall* fell without a sound, and its cracked transponder has been ticking a false **"cold furnace"** alarm back through the portals ever since.
3. That crooked pull threw every world off pitch:
   - On **Arcadia**, stray pattern-light pooled beneath **Glasswater Lake**, waking **Tidewrath** and sending the Brightbits marching out of Highscore Hill into Clover Fields.
   - On **Hollowmere**, the slackened draft pulled every bog-bell half a pitch flat, thinning the fog walls so bells ring on their own and **the Hollow King** summons buried names to the Hollow Nave.
   - On **Scoria**, sensing both Oversight's drain and the *Quietfall*'s false cold-furnace signal, Mount Bellows kicked into emergency over-pour—waking **The Kilnwright** under the caldera and driving the Kilnborn across the basalt toward **Anvil Rest**.
   - In **Portus**, the portal stones have begun to hum, and the brass plaques in the **Hall of Firsts** have grown warm to the touch.

The player's journey across all six bodies (**"The Draft of First Light"**, 7 steps) uncovers how the circuit works, traces the *Quietfall*'s ticking core from Arcadia to Lumen, follows the cracked tuning-plate through Hollowmere to Oversight's stolen spikes on Scoria, blows Oversight's siphon fuse on Meridian, and vents the returning surge on Mount Bellows's **Vent Terrace**—revealing the heart of FIRSTLIGHT: **nobody owns the fire**. The worlds stay bright only because travellers keep stepping through the arches, carrying light between them, and coming back to try again.

---

## 2. The Cast

All new speaking NPCs stand inside safe rings (`portus_plaza`, `dawnpad`, `lanternfall`, `moonfall_pad`, `waystation_nine`, `anvil_rest`) so players are never ambushed mid-dialogue. Every new look follows `docs/content.md` §8.1–§8.2 (shared humanoid rig, clean silhouette, zero franchise near-misses).

### 2.1 Existing Named Characters (Deepened)

| Character | Body / Place | Wants | Fears | Hides | Voice & Manner |
|---|---|---|---|---|---|
| **Sela Marchbank** | Portus / Portus Plaza (Gleam Vault) | For travellers to keep the circuit alive by carrying the Three Gleams home every life. | That one evening the plaza lamps won't catch when she strikes the wick. | She knows the Gleam Vault was cast on Scoria; she keeps quiet because people walk braver when they think they're earning a prize rather than fixing a valve. | Calm, exact, dry warmth, sparing with praise. |
| **Juno Vale** | Portus / Portus Exchange | A clean counter, fair margins, and customers who live long enough to come back. | Another price panic like the week the Meridian portal flickered and everyone hoarded Large Tonics. | She quietly discounts Small Tonics for fresh newcomers who look lost on the plaza, and logs the difference as "spillage." | Brisk, blunt, unsentimental, secretly maternal. |
| **Lark** | Arcadia / Dawnpad | A calm flock, a latched clover gate, and one quiet morning where Glasswater Lake stays dull. | That whatever sleeps under Gull Point will one day walk up into Clover Fields. | They tried swimming out to the Tide Stones once as a kid; the water went dead flat and whispered their name back, and they've yelled at every sheep near the shore since. | Eager, slightly bossy, watchful, fond of dry exaggerations. |
| **Pell Hayward** | Arcadia / Dawnpad Trading Post | Happy first-time travellers who buy a decent blade and come back with stories. | Watching a bright-eyed newcomer walk straight into Blockyard Camp with fists and optimism. | Keeps a box of slightly dented starter weapons under the counter he bought back off embarrassed veterans for full price. | Chatty, sunny, affectionate toward beginners. |
| **Sexton Mabry** | Hollowmere / Lanternfall | For the dead to stay buried, the ledger columns to stay tidy, and the bells to wait for his hand. | Hearing his own name rung from inside the Hollow Nave. | One page at the back of his ledger is left blank on purpose—reserved for the Hollow King's true name, which even Mabry can't bear to write down. | Slow, dry, unbothered, morbidly polite. |
| **Nell Ashgrove** | Hollowmere / Lanternfall Stall | Clear lantern glass, dry wicks, and travellers who don't shout prices into the fen. | The night Lanternfall's outer posts all gutter at once. | She buys lamp oil in bulk from Juno Vale and mixes in a drop of Arcadia pine-resin so the flames smell faintly of summer. | Quiet, practical, speaks just above a whisper. |
| **Rook Calder** | Meridian / Waystation Nine | To bring down Oversight's billing empire with its own stamped paperwork. | That he's still thinking like an Oversight courier—always delivering someone else's errands. | He kept his old courier keycard; he tells himself it's for emergencies, though mostly it reminds him how easy it was to stop asking questions. | Quick, low-voiced, amused by leaks, conspiratorial. |
| **Clerk Ostrow** | Meridian / Waystation Supply | Orderly queues, exact change, and one square metre of honest shade. | Being reassigned back to the Oversight Lobby—or worse, finding out he's a discontinued desk-batch. | Keeps a framed "Request for Shade — Denied" slip behind the till as a trophy of stubborn survival. | Deadpan bureaucratic rhythm; still thinks in form numbers. |
| **Surveyor Odile** | Lumen / Moonfall Pad | A finished survey map of Lumen and a visitor who stays longer than five minutes. | That the moon portal on Arcadia will close while she's still counting craters. | Her survey finished thirty days ago; she keeps adding decimal places so she has an excuse to stay and watch Arcadia hang in the black sky. | Precise, lightly self-deprecating, warmly lonely. |

### 2.2 New Cast (16 Characters)

#### Portus (3 new)

1. **Bramwell Holt** (`bramwell_holt`) — *Keeper of the Hall of Firsts* · Stands at `portus_plaza` (steps of the Hall of Firsts)
   - **Look:** Thin older archivist in a slate-blue vest over rolled white shirtsleeves, silver hair tied low, leather belt holding brass calipers and rubbing-wax. Wears a single brass jeweller's loupe flipped up on a forehead strap, with ink-stained cuffs.
   - **Voice:** Quietly enthusiastic, scholarly, fond of gentle self-corrections and small footnotes.
   - **Wants:** To prove the six worlds were cast as one joined circuit rather than scattered by accident.
   - **Hides:** The brass ledger inside the Hall of Firsts has begun blistering with tiny scorch-marks beside blank lines, and he knows the heat is coming through the portals.
   - **Through-line:** Anchor of the 7-step cross-world chain (**The Draft of First Light**); connects the Hall's three-notch foundry seal to Scoria and Portus's lamps.

2. **Maren Kettle** (`maren_kettle`) — *Portal Glazier* · Stands at `portus_plaza` (near the portal courts / market hall)
   - **Look:** Sturdy craftswoman in a scorched leather apron over a teal work-shirt, thick cuffed gauntlets, and copper goggles pushed up onto a folded kerchief. Carries a glass-cutter and a leather satchel of putty tins at her hip.
   - **Voice:** Brisk, practical, fond of glasswork and masonry metaphors, intolerant of shoddy repairs.
   - **Wants:** Four clean mineral samples from the outer worlds to anneal a hairline crack humming inside Portus's portal frames.
   - **Hides:** She once patched a portal crack with cheap Meridian resin; the patch started humming like an Oversight relay and nearly jammed the Hollowmere arch shut.
   - **Through-line:** Giver of the 4-step Portus chain (**The Cracked Arch**); proves Portus's portals were cast on Scoria and explains how Oversight first detected the Light-Draft.

3. **Davy Calkin** (`davy_calkin`) — *Harbour Bell-Runner* · Stands at `portus_plaza` (between the East Gate and Portus Exchange)
   - **Look:** Lanky youth in a faded ochre tunic with rolled corduroy trousers and a knit cap tilted back off messy brown hair. Slings a chalk-smudged canvas messenger bag across his chest and wears soft harbour boots.
   - **Voice:** Fast, curious, runs clauses together when excited, asks questions and answers them himself.
   - **Wants:** To save enough coins for a Horse Whistle and ride every road on every world in one unbroken life.
   - **Hides:** He has never actually stepped through a portal; the threshold makes him dizzy, so he invents urgent gate duties.
   - **Through-line:** Ambient hub voice who trades cross-world gossip and points newcomers toward Bramwell, Maren, and Scoria without spoiling anything.

#### Arcadia (2 new)

4. **Rowan Bale** (`rowan_bale`) — *Fence-Mender* · Stands at `dawnpad` (by the low stone perimeter wall facing Clover Fields)
   - **Look:** Broad-shouldered, weather-tanned workman in a patched moss-green waistcoat over a cream linen shirt and mud-caked boots. Keeps a wooden mallet tucked through a rope belt and straw bits caught on his sleeves.
   - **Voice:** Slow, gravelly, dry country humour; treats glowing voxel mysteries like crooked pasture walls.
   - **Wants:** To stop the square voxel stones from Highscore Hill from creeping downhill into Dawnpad's meadow walls overnight.
   - **Hides:** He once pocketed a warm glowing brick from Blockyard Camp to dry his boots, and by morning his tool-shed door had turned itself ninety degrees.
   - **Through-line:** Giver of the 3-step Arcadia chain (**The Singing Bricks**); uncovers that the Brightbits are an old world-maintenance crew responding to a wobbling foundry beat.

5. **Pippa Fallow** (`pippa_fallow`) — *Woolback Dyer and Kite-Tailor* · Stands at `dawnpad` (near Dawnpad Trading Post)
   - **Look:** Small, nimble young woman with indigo- and marigold-stained forearms, braided auburn hair, and a pleated canvas smock tied with bright cord. Pins a carved wooden thread-spool at her collar and carries rolled kite-silk on her back.
   - **Voice:** Warm, breezy, easily distracted by wind shifts and shades of dye.
   - **Wants:** To stitch and dye a kite-banner bright enough for Surveyor Odile to spot from Arcadia's moon.
   - **Hides:** She once clipped moss off a sleeping Bramblehorn mistaking it for an enormous Woolback, and still detours whenever it wanders near Clover Fields.
   - **Through-line:** Human bridge between Arcadia and Lumen; nudges players to notice the moon overhead and Odile's survey.

#### Hollowmere (2 new)

6. **Maud Corbel** (`maud_corbel`) — *Bell-Tuner* · Stands at `lanternfall` (under the lantern eaves near Sexton Mabry)
   - **Look:** Tall, sharp-shouldered woman in a dark plum wool shawl pinned with a bronze tuning fork and a mud-hemmed slate skirt. Pale hair coiled tight beneath a plain linen cap, with blackened polish across her knuckles.
   - **Voice:** Crisp, rhythmic, half-whispered; pauses to listen for echoes as though grading the silence.
   - **Wants:** To learn why every bell in Hollowmere has dropped half a pitch since the fog began thickening.
   - **Hides:** She filed a test-shaving from a chapel bell and found a vein of Scorian slag inside the bronze, proving Hollowmere's bells were cast on another world.
   - **Through-line:** Giver of the 3-step Hollowmere chain (**The Unrung Note**); reveals Hollowmere's bells act as a thermal dampener for the entire portal circuit.

7. **Gideon Rush** (`gideon_rush`) — *Retired Fen-Boatman* · Stands at `lanternfall` (by the stacked peat-skiffs on the Whisper Fen side)
   - **Look:** Stooped, wiry older boatman in a waxed peat-brown oilskin coat, thigh-high bog boots, and a drooping felt brimmed hat. Leans on a knotted ash punting-pole hung with a brass marsh-hook.
   - **Voice:** Unhurried, wry, delivers alarming marsh facts as calmly as a weather forecast.
   - **Wants:** Someone with younger knees to check the old shallows markers across Whisper Fen and Mourning Mere.
   - **Hides:** He knocked down a stray Meridian drone skimming Mourning Mere with a lucky stone weeks ago and hid its brass casing under his upturned skiff.
   - **Through-line:** Quiet proof that Meridian Oversight has already been probing Hollowmere's waters.

#### Lumen (2 new)

8. **Tomas Kerr** (`tomas_kerr`) — *Salvage Mechanic* · Stands at `moonfall_pad` (beside a crate of rescued *Quietfall* hull-plates near Surveyor Odile)
   - **Look:** Compact, broad-chested mechanic in a quilted ivory-and-ochre pressure smock with brass seam-buckles, an open collar showing a knit scarf, and a tool-harness across his chest. Wears a battered visorless cloth cap and weighted work boots.
   - **Voice:** Dry, clipped, measures everything by mass and salvage value, unexpectedly gentle about broken machines.
   - **Wants:** To pull the *Quietfall*'s flight logs and beacons clear before the Dustborn grind the wiring to powder.
   - **Hides:** He worked freight-loading for Meridian Oversight and quit the day he saw a scorched Scorian slag-core locked into the *Quietfall*'s hold.
   - **Through-line:** Giver of the 3-step Lumen chain (**Dead Weight**) and Step 2 of **The Draft of First Light**; links the *Quietfall* directly to Foreclosure Yard and Scoria.

9. **Vera Halstead** (`vera_halstead`) — *Sky-Counter* · Stands at `moonfall_pad` (at the crater rim edge watching Arcadia)
   - **Look:** Tall, slim astronomer in a quilted midnight-blue cloak lined with pale reflective foil-cloth, weighted dark boots, and short cropped dark hair. Carries a folded brass quadrant slung at her belt and a slate notebook.
   - **Voice:** Calm, measured, softly awed by quiet distances and exact intervals.
   - **Wants:** To time why Arcadia's sunlit disc dims for three seconds on the hour—a blink nobody down on Arcadia notices.
   - **Hides:** She noticed the hourly blink matches a faint red flare on Scoria and hasn't told Odile yet because Odile already worries enough.
   - **Through-line:** Visual observer of the six-world circuit pulsing in real time across the sky.

#### Meridian (2 new)

10. **Nadia Pelham** (`nadia_pelham`) — *Former Oversight Line-Auditor* · Stands at `waystation_nine` (in the narrow shade behind Waystation Supply)
    - **Look:** Sharp-featured woman in a stripped-down slate-grey Oversight jacket with pale stitch-marks where the hexagonal badge was ripped off, rolled cuffs, and salt-dusted work trousers. Keeps a steel clipboard chained to her belt.
    - **Voice:** Crisp, sardonic, turns polite corporate jargon cleanly back against Oversight.
    - **Wants:** To expose that Oversight's energy-efficiency drive is siphoning light-draft out of the other worlds to power Foreclosure Yard.
    - **Hides:** She signed the original cargo dispatch that loaded the *Quietfall* freighter, thinking it carried ordinary salt-filters until it went down on Lumen.
    - **Through-line:** Giver of the 4-step Meridian chain (**Off the Ledger**) and Step 6 of **The Draft of First Light**; provides the insider knowledge that cuts Oversight's siphon.

11. **Harlan Croft** (`harlan_croft`) — *Salt-Hauler* · Stands at `waystation_nine` (by a stack of salt-encrusted scrap crates at the pad rim)
    - **Look:** Sun-baked, square-jawed hauler in a bleached canvas duster, a dust scarf looped around his chin, and salt-crusted desert boots. Wears round twin-lens amber goggles on a leather strap pushed onto his forehead.
    - **Voice:** Laconic, dry as chalk, drops extra pronouns and wastes no syllables.
    - **Wants:** Oversight's checkpoints thinned off the canyon road so he can haul scrap from the *Long Haul* wreck without getting shot at.
    - **Hides:** He once gave water to a stray Associate whose helmet had cracked in the salt; the clone didn't fire—it just asked what day it was and walked back toward Checkpoint Seven.
    - **Through-line:** Grounds Meridian in working folk who resent Oversight, and quietly hints at the humanity buried inside Oversight's clone line (without spoiling any secret).

#### Scoria (5 new)

12. **Orla Clinker** (`orla_clinker`, world object `guide_scoria`) — *Scoria Guide* · Stands at `anvil_rest` (beside the main pad's lava-ward cairn)
    - **Look:** Broad-shouldered forge-scout in a heavy soot-grey leather coat studded with brass heat-rivets, thick woven heat-gloves, and a scarf wound high over her collar. Short iron-grey hair dusted with pale ash, with a slag-pick strapped at her hip.
    - **Voice:** Warm, blunt, darkly cheerful about lethal heat; sounds like a veteran firefighter welcoming rookies.
    - **Wants:** To keep Anvil Rest standing until someone cools Mount Bellows down from boiling to simmering.
    - **Hides:** She dropped her brother's forge-hammer on the Slag Causeway during her first retreat from the Kilnborn, and frames its recovery as a routine scouting run.
    - **Through-line:** Scoria's planetary guide; gives core missions **S1–S3** leading travellers from Sootbough across the Slag Causeway to the Vent Terrace overlooking **The Kilnwright**.

13. **Amos Tallow** (`amos_tallow`, world object `shop_scoria`) — *Keeper of The Cooling Rack* · Stands at `anvil_rest` (behind the arrival outpost shop counter)
    - **Look:** Round, bustling merchant in a copper-stitched apron over a sleeveless linen tunic, leather forearm guards, and a sweatband tied across his brow. Carries a jingling ring of iron tongs at his waist beside a chilled basalt tonic-box.
    - **Voice:** Cheerful, loud over the forge rumble, treats volcanic heat like a slightly overheated kitchen.
    - **Wants:** To keep his tonics cold in a Slagmere-glass pit and turn Anvil Rest into a proper trading post.
    - **Hides:** Half the spare blades on his stall were pried off cooled Kilnborn—he buffs the slag-marks smooth before Juno Vale ever visits.
    - **Through-line:** Scoria's outpost trader (counterpart to Pell Hayward, Nell Ashgrove, and Clerk Ostrow); keeps Anvil Rest feeling stubbornly livable.

14. **Marta Braze** (`marta_braze`) — *Foundry Scholar* · Stands at `anvil_rest` (hunched over a slate rubbing-table under the shelter canopy)
    - **Look:** Wiry, intense scholar in a charcoal sleeveless duster with brass clasps, charcoal smudges across one cheek, and thick iron-shod boots. Carries a leather tube of rubbing-paper and chalk sticks strapped across her back.
    - **Voice:** Quick, incisive, interrupts herself when a clue clicks together; genuinely thrilled by ancient craft.
    - **Wants:** To decode the maker's-marks stamped into Scoria's basalt and learn whether the foundry was ever meant to shut down.
    - **Hides:** She matched the three-notch foundry stamp from Crucible Lake to a rubbing of Portus's Gleam Vault—meaning Sela Marchbank's vault was forged right under Mount Bellows.
    - **Through-line:** Giver of the 4-step Scoria chain (**The Maker's Stamp**); decodes the ancient foundry's true purpose as world-maker and ties it back to Portus.

15. **Kester Shale** (`kester_shale`) — *Obsidian Harvester* · Stands at `anvil_rest` (crouched near a crate of black-glass shards facing Slagmere)
    - **Look:** Lean, wiry glass-cutter in a sleeveless russet canvas vest, wrapped leather shin-guards, and thick canvas hand-wraps. Keeps a smoked-glass monocle tucked in his belt and a sling-bag of black crystal chips at his side.
    - **Voice:** Soft-spoken, careful, slightly superstitious about reflections; speaks as if testing thin ice.
    - **Wants:** Clean, uncracked core-glass from Slagmere before Mount Bellows's tremors shatter the last smooth veins.
    - **Hides:** At dusk he swears Slagmere's black glass reflects landmarks from other worlds—a green hill, a drowned spire, white salt—as if Scoria remembers everything it poured.
    - **Through-line:** Adds uncanny wonder to Scoria—proof that the cooled foundry remembers the worlds it cast.

16. **Ruth Sinter** (`ruth_sinter`) — *Heat-Watcher* · Stands at `anvil_rest` (at the rim railing overlooking Crucible Lake)
    - **Look:** Compact, keen-eyed older sentry in a hooded ash-grey cloak lined with dull copper foil, heavy charcoal-stained gloves, and laced basalt-grip boots. Wears a brass pressure-whistle on a cord around her neck.
    - **Voice:** Crisp weather-bulletin cadence; measures danger in wind-shifts and kettle-boils.
    - **Wants:** Someone sturdy enough to keep the outer vent gauges clear so Anvil Rest gets ten minutes' warning before an ember-squall.
    - **Hides:** Her pressure whistles stopped singing in Scoria's natural rhythm three weeks ago and began pulsing on the exact mechanical beat of Meridian's relay masts.
    - **Through-line:** Early warning voice on Scoria connecting Mount Bellows's artificial rhythm straight back to Meridian.

---

## 3. Scoria: New Named Places

Fixed canon places (unchanged): **Anvil Rest** (`anvil_rest`, arrival pad), **Mount Bellows** (`mount_bellows`, volcano), **Crucible Lake** (`crucible_lake`, lava lake), **Slagmere** (`slagmere`, cooled black-glass lake), **Glasshorn Spires** (`glasshorn_spires`, obsidian spires).

Four new places added so missions and the boss have clear anchors:

| Place | Id | Kind | Lv | One-sentence placement brief |
|---|---|---|---|---|
| **Sootbough** | `sootbough` | area | 8–12 | An ash-grey forest of petrified trunks south-east of Anvil Rest where drifting embers catch in hollow branches and Slagling packs nest among cooled roots. |
| **The Slag Causeway** | `slag_causeway` | area | 10–14 | A cracked basalt bridge-road spanning a narrow arm of Crucible Lake toward Mount Bellows, patrolled by Kiln Hounds and Glassbacks around ruined slag-kilns. |
| **The Vent Terrace** | `vent_terrace` | landmark | 12–16 | A stepped basalt overlook high on Mount Bellows's shoulder with a clear sightline down into the caldera hearth and its two Sluice Valves. |
| **The Crucible Hearth** | `crucible_hearth` | lair | 16 | A sunken 56 m basalt foundry floor beneath Mount Bellows's open vent, ringed by a burning lava channel where the Kilnwright hammers without rest. |

Outpost shop: **The Cooling Rack** (`shop_scoria`), tended by **Amos Tallow** inside **Anvil Rest**.

---

## 4. Scoria's Boss: The Kilnwright (Level 16)

### Look
- A hunched, 6.5 m bronze-and-basalt foundry automaton wearing an apron of riveted black slag plates, with a bellows-ribbed torso that breathes orange furnace-light through heavy iron slats.
- Two unequal arms: a broad flat **tongs-shield** on the left and a long-handled **ladle-hammer** on the right that drips molten glass. No human face—an arched iron furnace-door mask with a horizontal damper slit that widens when it speaks or vents heat, and a recessed white-hot **Crucible Core** behind hinged chest ribs.
- **Avoid (IP):** demonic horns or fire-whips (Balrog), generic magma-cracked humanoid rock giants, floating fiery eyes, twin-bladed greatswords, or crowned forge-god helmets from Warcraft / Dark Souls / Elden Ring.

### Arena & Shared Rules
- **Arena:** **The Crucible Hearth**, a circular sunken basalt floor 56 m across beneath Mount Bellows's open vent, ringed by a glowing lava channel (stepping in burns).
- Follows `docs/content.md` §4.1: always up, 10 min respawn per copy, `HP(n) = HP₂ × (1 + 0.35 × (max(n, 2) − 2))` capped at `n = 8`, 30 s empty-arena reset, 60% single-hit cap (L16 player has 250 HP → 150 dmg single-hit cap), no UI hints for mechanics, regeneration paused for the whole fight.

| Item | Value |
|---|---|
| **HP₂** | **24,000** (`n = 3`: 32,400 · `n = 4`: 40,800). Modelled 2-player kill ≈ 5.0 min with two L15–16 players on T3 weapons |
| **Armour** | Takes **25%** damage except while **Quenched** |
| **Co-op 1: Cold Quench (plates)** | Two **Sluice Valves** (iron floor wheels on glowing basalt plates, 2.2 m across) sit **30 m apart** on opposite edges of the Hearth. Both held together for **3 s** → twin jets of cold ground-mist hiss across the floor and **Quench** the Kilnwright for **8 s**: its slag crust cracks, it drops to one knee, and its Crucible Core vents open (**×1.5** damage on the core, 100% elsewhere). Valves then vent steam and lock for **14 s**. Anti-solo: +0.25% max HP/s regeneration whenever no Quench has happened in the last 45 s. |
| **Co-op 2: Slag Pour (split circle)** | From P2: every 22 s (P3: 18 s) a **4.5 m circle** locks onto one player's position (2.0 s telegraph: ladle lifts overhead + foundry bell + orange countdown ring). Deals **300 true damage (120% of a L16 player's 250 HP)**, split equally among players inside; an empty circle splashes 300 to every player in the arena. Scales to 120% of the highest max HP among victims (348 at L20), ignoring block, Prism Bubble, and i-frames so solo is impossible at any level. |
| **Breakable cover** | 6 **Ingot Stacks** (HP 750, heavy destruction or boss hits) block Cinder Spray and Bellows Exhale. 3 **Slag Pylons** (HP 1,000): breaking one topples a cooled basalt mould along a line (1.1 s groan + dust line), 100 dmg to players; if it hits the Kilnwright: **1,500 damage** + **3 s stagger** with its Crucible Core cracked open (×1.5). |

### Three Phases

| Phase | Trigger | Attacks: damage at L16 (telegraph) |
|---|---|---|
| **P1 "Stoking"** | 100–60% | **Ladle Slam** (`line`, heavy): 14 × 5 m straight smash, 85 dmg + 4 m knockback (1.1 s: ladle glows white + ground strip). **Cinder Spray** (`bolt`, light): fan of 5 molten-glass bolts at one target, 26 each (0.8 s: damper slit flares white). **Slag Pool** (`circle`, heavy): 3 lobbed globs at player positions, 3 m circles, 50 each + 30% slow for 2 s (1.2 s: red-amber rings). Cold Quench active. |
| **P2 "The Pour"** | 60–25% | All P1 attacks, plus **Slag Pour** (`split`, lethal) every 22 s, plus **Bellows Exhale** (`arc`, heavy): 90° frontal furnace blast, 20 m reach, 25 dmg per 0.5 s for 2 s, max 100 (1.1 s bellows inhale + red wedge), plus **Kiln Shift** (`raise`, heavy) every 28 s: calls 3 **Slaglings** (L14) from the rim vents (1.5 s telegraph). |
| **P3 "White Heat"** | < 25% | Ember-fall thickens and the outer lava channel brightens (telegraph decals stay high-contrast). All attacks; **Slag Pour** every 18 s; **Tongs Sweep** (`ring`, heavy): 360° 7 m close-range spin, 80 dmg + 5 m knockback (1.1 s crouch + teal ring); **Ladle Slam** fires a second follow-up slam 0.7 s later (both lines telegraphed up front). Kiln Shift stops so the finale is a clean two-mechanic dance. |

### Loot (each eligible player)

| Roll | Reward |
|---|---|
| Always | **400 coins** · **3,600 XP** (`40 × (10 + 5 × 16)`) · 1 random T3 weapon · 2 Large Tonics |
| 1/3 | An extra random T2 weapon |
| 1/6 (50/50) | **Slagplate Apron** (Rare cape: soot-black riveted half-cloak with ember trim) or **Damper Visor** (Rare mask: riveted iron furnace-slit visor) |
| 1/25 | **Crucible Pack** (Legendary backpack: miniature brass bellows venting drifting sparks) |

### Voice Lines (≤ 60 chars, hollow metallic furnace-echo)

| Line | Chars | Trigger |
|---|---:|---|
| `"The mould is cold. Step onto the hearth."` | 40 | engage |
| `"Too much dross. Burn it clean."` | 30 | phase 2 |
| `"The fire... still needs... a keeper."` | 36 | defeat |

### Why It Is There
The Kilnwright was never a tyrant or monster—it is the foundry's chief shaping engine, built to pour new worlds and tend the Light-Draft. When the makers vanished and Oversight later began siphoning Meridian's end of the circuit while the *Quietfall*'s broken transponder broadcast a false cold-furnace signal, the Kilnwright's gauges read a catastrophic cooling. Following its only instruction, it stoked Mount Bellows to white heat to melt down the "dross" and re-pour the worlds from scratch—forcing crews to drop into the Crucible Hearth, quench its core, and remind the furnace that the worlds it built are still alive.

---

## 5. Missions Overview (31 New Missions, 7 Chains)

Full structured data—including exact targets, wave schedules, `requires` links, and all five spoken lines (`offer`, `accept`, `progress`, `complete`, `after`, every line under 120 characters)—lives in `docs/story/missions.json`.

### 5.1 Scoria Core Missions (Guide: Orla Clinker at Anvil Rest)

| Id | Type | Name | Objective | Rec. Lv | Reward | Leads Toward |
|---|---|---|---|---|---|---|
| `S1` | hunt | Slag Clear | Kill 8 Slaglings inside Sootbough | 8–11 | 950 XP, 155 coins, 1 Large Tonic | Sootbough's far edge overlooks Crucible Lake and Mount Bellows |
| `S2` | find | The Cooling Hammer | Pick up the Forge-Scout's Hammer at the broken kiln on the Slag Causeway | 10–13 | 1,350 XP, 210 coins | The Slag Causeway crosses Crucible Lake toward Mount Bellows |
| `S3` | reach | Over the Hearth | Enter the 8 m trigger at the Vent Terrace overlooking Mount Bellows's caldera | 12–15 | 1,750 XP, 265 coins, 2 Large Tonics | **Boss lair:** sightline straight down to the Crucible Hearth, both Sluice Valves, and the Kilnwright |

### 5.2 Body Character Chains (6 Chains, 21 Missions)

#### Portus Chain — *The Cracked Arch* (`portus_glaze`, Giver: Maren Kettle in Portus Plaza)

| Id | Step | Played On | Type | Name | Objective | Rec. Lv | Reward | Story Reveal |
|---|---:|---|---|---|---|---|---|---|
| `P1` | 1 | Arcadia | collect | Dew-Cut Quartz | Gather 5 quartz chips along Glasswater Lake's meadow shore (untimed) | 2–5 | 150 XP, 50 coins | Arcadia's stones carry tiny square mould-seams underneath. |
| `P2` | 2 | Hollowmere | find | Fen-Silt Putty | Pick up the tin of blue bog-silt at the Fen jetty | 7–10 | 750 XP, 130 coins | The bog-silt smells of the exact forge-iron in Portus's gate hinges. |
| `P3` | 3 | Scoria | collect | Cold Black Glass | Gather 6 obsidian slivers across Slagmere within 180 s | 10–13 | 1,450 XP, 225 coins | Slagmere's glass melts at the exact pitch of Portus's arches—the portals were cast on Scoria. |
| `P4` | 4 | Meridian | defend | A Borrowed Spark | Hold Maren's annealing beacon by Brinewater Lake for 60 s (3 waves: Associates, Collectors, Enforcer) | 13–16 | 2,200 XP, 320 coins, 2 Large Tonics | Maren admits she once used cheap Oversight resin—that's how Meridian first detected the Light-Draft. |

#### Arcadia Chain — *The Singing Bricks* (`arcadia_bricks`, Giver: Rowan Bale at Dawnpad)

| Id | Step | Type | Name | Objective | Rec. Lv | Reward | Story Reveal |
|---|---:|---|---|---|---|---|---|
| `AC1` | 1 | hunt | Stone-Eaters | Kill 5 Sparkflies in Pinewhistle Wood | 2–4 | 110 XP, 40 coins, 2 Small Tonics | The Sparkflies line up along a buried seam pointing at Highscore Hill. |
| `AC2` | 2 | find | The Plumb-Cube | Pick up the Surveyor's Plumb-Cube on Highscore Hill | 4–6 | 240 XP, 70 coins | The cube hums with a steady three-beat foundry rhythm, not Brightbit chatter. |
| `AC3` | 3 | defend | Hold the Wall | Hold Rowan's boundary lantern outside Blockyard Camp for 60 s (3 waves: Hopbits, Sparkflies, Pixel Lancer) | 5–7 | 380 XP, 100 coins, 1 Large Tonic | The Brightbits aren't invaders—they're a repair crew chasing a wobbling signal. |

#### Hollowmere Chain — *The Unrung Note* (`hollowmere_note`, Giver: Maud Corbel at Lanternfall)

| Id | Step | Type | Name | Objective | Rec. Lv | Reward | Story Reveal |
|---|---:|---|---|---|---|---|---|
| `HM1` | 1 | collect | Cracked Clappers | Gather 5 fallen bronze bell-clappers across Whisper Fen (untimed) | 6–9 | 650 XP, 115 coins | Every clapper snapped on its north edge toward Mourning Mere. |
| `HM2` | 2 | hunt | Dampening the Choir | Kill 6 Bonewalkers and 2 Bone Archers at Saint Orrin's ruin | 8–11 | 920 XP, 155 coins, 1 Large Tonic | The dead aren't chanting freely—their bones are vibrating with an outside furnace hum. |
| `HM3` | 3 | reach | The Low Pitch | Reach the ruined choir-arch on Mourning Mere's shore | 10–13 | 1,200 XP, 195 coins | Hollowmere's bells contain Scorian slag and act as a dampener for the whole sky. |

#### Lumen Chain — *Dead Weight* (`lumen_salvage`, Giver: Tomas Kerr at Moonfall Pad)

| Id | Step | Type | Name | Objective | Rec. Lv | Reward | Story Reveal |
|---|---:|---|---|---|---|---|---|
| `LM1` | 1 | collect | Scattered Ballast | Gather 6 copper hull-plates near Moonfall Pad within 150 s | 6–8 | 550 XP, 100 coins | The plates are scorched from inside—the *Quietfall*'s own cargo cooked her. |
| `LM2` | 2 | race | Low-G Relay | Run 7 calibration rings around the Hush within 70 s | 7–9 | 700 XP, 125 coins | An older First Light relay shut the freighter's drive down to protect Arcadia below. |
| `LM3` | 3 | hunt | Clear the Hold | Kill 5 Dustmoths and 4 Glimmerhops around the Quietfall Wreck | 8–9 | 850 XP, 145 coins, 1 Large Tonic | Tomas confesses he loaded the crate on Meridian—billed straight to Foreclosure Yard. |

#### Scoria Chain — *The Maker's Stamp* (`scoria_stamp`, Giver: Marta Braze at Anvil Rest)

| Id | Step | Type | Name | Objective | Rec. Lv | Reward | Story Reveal |
|---|---:|---|---|---|---|---|---|
| `SC1` | 1 | find | The First Rubbing | Pick up the stamped basalt cast-plate at the foot of Glasshorn Spires | 9–12 | 1,100 XP, 175 coins | Four cooling ratios (meadow, marsh, salt, moon) prove Scoria poured the other worlds. |
| `SC2` | 2 | hunt | Stoked to Burst | Kill 4 Kiln Hounds and 2 Glassbacks along the Slag Causeway | 10–13 | 1,450 XP, 225 coins, 1 Large Tonic | Kilnborn chassis stamps read "Pour-Tender" and "Slag-Skimmer"—workshop staff gone feral. |
| `SC3` | 3 | race | The Ember Run | Run 8 pressure-check rings round Slagmere within 80 s | 11–14 | 1,650 XP, 250 coins | Heat is being pulled actively out through one portal line toward Meridian. |
| `SC4` | 4 | defend | Read the Mould | Hold Marta's survey brazier by Crucible Lake for 75 s (4 waves: Slaglings, Kiln Hounds, Glassback, Bellows Priests) | 13–16 | 2,150 XP, 320 coins, 2 Large Tonics | The three-notch seal matches Portus's **Gleam Vault**—Sela's vault was cast right here. |

#### Meridian Chain — *Off the Ledger* (`meridian_ledger`, Giver: Nadia Pelham at Waystation Nine)

| Id | Step | Type | Name | Objective | Rec. Lv | Reward | Story Reveal |
|---|---:|---|---|---|---|---|---|
| `MR1` | 1 | hunt | Line Inspection | Kill 6 Associates and 2 Collectors in the Cinder Canyons | 12–15 | 1,850 XP, 280 coins | Collectors are logging ambient light-density leaking through the rock. |
| `MR2` | 2 | collect | Unfiled Requisitions | Gather 6 relay-cards around the Foreclosed Depot within 180 s | 14–17 | 2,350 XP, 345 coins | Oversight hasn't mined salt in years; every shipment built billboard siphon-coils. |
| `MR3` | 3 | find | The Siphon Blueprint | Pick up the copper routing-ledger at the foot of Chrome Spires | 15–18 | 2,650 XP, 380 coins, 2 Large Tonics | Every siphon coil feeds Foreclosure Yard so The Receiver can seize the portals. |
| `MR4` | 4 | defend | Void the Invoice | Hold Nadia's jammer beacon on Glasspan Salt Flats for 75 s (4 waves: Associates, Auditors, Enforcer, Compliance Officer, Collectors) | 16–19 | 3,000 XP, 430 coins, 2 Large Tonics | Broadcast silenced; Nadia admits she signed the *Quietfall*'s dispatch and squares her ledger. |

### 5.3 Cross-World Mystery Chain — *The Draft of First Light* (`first_draft`, 7 Steps, All 6 Bodies)

Follows the actual portal topology (Portus ↔ Arcadia ↔ Lumen, Portus ↔ Hollowmere, Portus ↔ Scoria, Portus ↔ Meridian) with zero wasted round trips:

| Id | Step | Giver (Location) | Played On | Type | Name | Objective | Rec. Lv | Reward | Story Reveal |
|---|---:|---|---|---|---|---|---|---|---|
| `XW1` | 1 | Bramwell Holt (Portus) | Arcadia | find | The Scorched Margin | Pick up the Brass Survey Pin by the lone oak in Clover Fields | 3–6 | 220 XP, 65 coins | The Hall ledger is blistering; the old Arcadia pin is warm and humming toward the moon. |
| `XW2` | 2 | Tomas Kerr (Lumen) | Lumen | reach | What Ticks in the Hush | Enter the 10 m trigger at the centre of the Hush | 6–9 | 650 XP, 115 coins, 1 Large Tonic | A cracked Oversight core from the *Quietfall* is broadcasting a false "cold furnace" alarm. |
| `XW3` | 3 | Bramwell Holt (Portus) | Hollowmere | find | The Borrowed Bell | Pick up the Foundry Tuning-Plate at the base of the Tolling Tower | 8–11 | 950 XP, 160 coins | Hollowmere's dampener plate is split in half and stamped with the Hall's three-notch foundry seal. |
| `XW4` | 4 | Bramwell Holt (Portus) | Scoria | collect | Follow the Heat | Gather 5 melted Oversight signal-spikes among the Glasshorn Spires within 180 s | 10–13 | 1,500 XP, 230 coins | Oversight staked Scoria with siphon-pins before Anvil Rest even opened. |
| `XW5` | 5 | Bramwell Holt (Portus) | Meridian | hunt | The Siphon Trunk | Kill 4 Auditors and 2 Enforcers around The Last Billboard mesa | 13–16 | 2,100 XP, 310 coins | The Last Billboard is a collector dish drinking Scoria's heat; its trunk runs down Cinder Canyons. |
| `XW6` | 6 | Nadia Pelham (Meridian) | Meridian | race | The Original Invoice | Run 8 breaker-rings down the Cinder Canyons relay line within 85 s | 14–17 | 2,500 XP, 365 coins, 2 Large Tonics | Blows Oversight's siphon fuse—sending the bottled pressure surging back into Mount Bellows. |
| `XW7` | 7 | Bramwell Holt (Portus) | Scoria | defend | Steady the Draft | Light the First-Light Relief Beacon on Mount Bellows's Vent Terrace and hold 90 s (4 waves of Kilnborn) | 14–16 | 2,800 XP, 450 coins, 3 Large Tonics | Bleeds the surge safely across all six worlds; cools the Hall ledger; proves no one owns the First Light—only travellers who keep the roads alive. |

---

## 6. Portus Rumours (8 Resident Lines)

Slot-free, under 120 characters, spoken aloud in Portus to nudge players toward the new characters, Scoria, and the chains without spoiling anything (also stored in `docs/story/characters.json` under `rumours`):

1. *"Hear the portal stones humming? Maren Kettle says it isn't weather—she needs clean rock from past the arches."*
2. *"Bramwell Holt's been muttering over the Hall of Firsts ledger all morning. Swears the brass is warm to the touch."*
3. *"New arch opened hot—Scoria, they call it. Ash trees, black glass lakes, and a guide named Orla who laughs at lava."*
4. *"Rowan Bale down on Arcadia claims the square rocks on Highscore Hill are walking closer to Dawnpad every night."*
5. *"Maud Corbel on Hollowmere says every bog-bell dropped half a pitch at once. Sexton Mabry didn't even look surprised."*
6. *"Word off Arcadia's moon is a salvage man named Tomas dug into the Quietfall—and the hull burned from inside."*
7. *"An ex-auditor named Nadia turned up at Waystation Nine minus her badge. Rook Calder's grinning like it's holiday."*
8. *"They say Mount Bellows on Scoria never had an off-switch—and something huge is still hammering down inside the crater."*

---

## 7. Names Table for `docs/content.md` §10

Reasoned IP-line check (not a formal trademark search): zero franchise names or near-misses, zero contest-novel/film wording (no keys, gates, egg-hunt, scoreboard-book terms), zero overlap with existing NPCs, the 12 AI residents, places, or previously rejected names in §10.

| Group | Names | Result & Reasoned Check |
|---|---|---|
| **New Portus NPCs** | Bramwell Holt, Maren Kettle, Davy Calkin | OK. Ordinary English given names and trade/nature surnames ("calkin" = forged horseshoe grip; "kettle" = vessel). Zero overlap with existing NPCs or residents. |
| **New Arcadia NPCs** | Rowan Bale, Pippa Fallow | OK. Pastoral craft/field words ("bale", "fallow"). Zero overlap with existing cast or banned "Wren". |
| **New Hollowmere NPCs** | Maud Corbel, Gideon Rush | OK. Architectural/marsh terms ("corbel" = stone bracket; "rush" = marsh reed). Zero overlap with existing cast or rejected "Vane". |
| **New Lumen NPCs** | Tomas Kerr, Vera Halstead | OK. Ordinary given names and surnames; no franchise astronauts or sci-fi characters of those names. |
| **New Meridian NPCs** | Nadia Pelham, Harlan Croft | OK. Ordinary given names and surnames; no overlap with "Kestrel" or rejected "Vance". |
| **New Scoria NPCs & Shop** | Orla Clinker, Amos Tallow, Marta Braze, Kester Shale, Ruth Sinter; The Cooling Rack | OK. Metallurgy, fuel, and stone common nouns ("clinker" = fused kiln slag; "tallow", "braze", "shale", "sinter"). Ordinary shop phrase. |
| **New Scoria Places** | Sootbough, The Slag Causeway, The Vent Terrace, The Crucible Hearth | OK. Original descriptive compounds; avoids repeating "Cinder" (Meridian's Cinder Canyons), "Ash" (Brother Ash / Nell Ashgrove), and "-wood" (Pinewhistle Wood / Thornwood). |
| **Scoria Boss, Mechanics & Loot** | The Kilnwright; Stoking, The Pour, White Heat; Cold Quench, Sluice Valves, Slag Pour, Ladle Slam, Cinder Spray, Slag Pool, Bellows Exhale, Kiln Shift, Tongs Sweep, Ingot Stacks, Slag Pylons; Slagplate Apron, Damper Visor, Crucible Pack | OK. Original foundry/kiln compounds ("kilnwright" parallels wheelwright/shipwright). Boss silhouette and attack names avoid Warcraft, Dark Souls, Elden Ring, and Tolkien fire-demon motifs. |
| **Lore Terms & Chains** | The Light-Draft, Pour-Tender, Slag-Skimmer; The Draft of First Light, The Cracked Arch, The Singing Bricks, The Unrung Note, Dead Weight, The Maker's Stamp, Off the Ledger | OK. Plain English compounds and idiom phrases; zero contest-novel or franchise terminology. |
| **New Mission Titles (31)** | Slag Clear, The Cooling Hammer, Over the Hearth; Dew-Cut Quartz, Fen-Silt Putty, Cold Black Glass, A Borrowed Spark; Stone-Eaters, The Plumb-Cube, Hold the Wall; Cracked Clappers, Dampening the Choir, The Low Pitch; Scattered Ballast, Low-G Relay, Clear the Hold; The First Rubbing, Stoked to Burst, The Ember Run, Read the Mould; Line Inspection, Unfiled Requisitions, The Siphon Blueprint, Void the Invoice; The Scorched Margin, What Ticks in the Hush, The Borrowed Bell, Follow the Heat, The Siphon Trunk, The Original Invoice, Steady the Draft | OK. Original descriptive titles; no exact game, book, or film titles identified. |

### Names Rejected During Drafting

| Rejected Name | Reason |
|---|---|
| **Toby Pike** | "Pike" already rejected in `docs/content.md` §10 (Star Trek character). Replaced with **Davy Calkin**. |
| **Pippa Wren** | "Wren" explicitly banned in §10 (example player name in UI copy and tests). Replaced with **Pippa Fallow**. |
| **Hester Vane** | "Vane" rejected in §10 (too close to Juno Vale). Replaced with **Maud Corbel**. |
| **Nadia Kestrel** | Reuses "Kestrel" from Arcadia's **Kestrel Peak**. Replaced with **Nadia Pelham**. |
| **Vera Lune** | Too repetitive next to the moon's name **Lumen**. Replaced with **Vera Halstead**. |
| **Torin Slag / Finnick Tallow / Soren Tallow** | "Torin" near-miss for Tolkien's Thorin; "Finnick" is a Hunger Games character and near-miss for rejected "Fennick"; "Soren" heavily used in Fire Emblem / Minecraft Story Mode. Replaced with **Orla Clinker** and **Amos Tallow**. |
| **Selma Braze** | Too close phonetically to **Sela Marchbank**. Replaced with **Marta Braze**. |
| **Cinderwood / Ashwood / Emberwood** | Overlap with Meridian's **Cinder Canyons**, **Brother Ash** / **Nell Ashgrove**, and Arcadia's **Emberfall Keep**. Replaced with **Sootbough**. |
| **Vulcan / Surtr / Ragnaros / Embermaw** | Mythic/franchise fire figures (Star Trek, Marvel/Norse, Warcraft) or too close to Lumen's **Cratermaw**. Replaced with **The Kilnwright**. |
