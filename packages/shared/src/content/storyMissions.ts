// The writer's story missions (2026-11-23, lane story-build; docs/story/missions.json, BIBLE.md §5).
// Chain steps on the existing bodies: The Cracked Arch (Maren Kettle, Portus), The Singing Bricks
// (Rowan Bale, Arcadia), The Unrung Note (Maud Corbel, Hollowmere), Dead Weight (Tomas Kerr, Lumen),
// Off the Ledger (Nadia Pelham, Meridian) and the main quest, The Draft of First Light (chains.ts).
// Spread into MISSIONS (missions.ts); their world objects are in storyWorld.ts and their places in
// places.ts's story block. The offer is `pitch`; `lines` holds the rest of what the giver says.
//
// Where the script couldn't work as built, the smallest change that keeps the beat (each listed in
// docs/content.md §5.2): Scoria steps (P3, XW4) wait for the planet lane, so P4 requires P2 and XW5
// requires XW3 until they land; objects that would sit within 30 m of an Easter-egg part moved out
// (P2's tin, XW1's pin, AC2's cube); HM2's Bonewalkers count anywhere on Hollowmere (Saint Orrin's
// camp holds three), XW5's Enforcers come from the Chrome Spires (none spawn on the billboard mesa).

import type { InvItem } from "../net/protocol.ts";
import type { MissionDef } from "./missions.ts";

const items = (...l: [string, number][]): InvItem[] => l.map(([id, qty]) => ({ id, tier: 1, qty }));
const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}_${i + 1}`);

export const STORY_MISSIONS: readonly MissionDef[] = [
  // ---------------------------------------------------------------- The Cracked Arch (Maren Kettle, Portus Plaza)
  {
    id: "P1", body: "arcadia", guide: "Maren Kettle", giver: "maren_kettle", chain: "portus_glaze", step: 1, type: "collect", name: "Dew-Cut Quartz",
    objective: "Gather 5 sun-warmed quartz chips along the meadow shore of Glasswater Lake", recLevel: [2, 5],
    reward: { xp: 150, coins: 50, items: [] },
    collect: { pieces: ids("p1_quartz", 5), radius: 2.5, itemName: "quartz chips" },
    pitch: "The Portus arches have a singing crack. Bring me five clean quartz chips from Arcadia's lake shore.",
    routes: "Glasswater Lake's meadow edge; reveals square casting-seams under Arcadia's natural stone.",
    lines: {
      accept: "By Glasswater Lake. Dry grass only—don't go wading just to please a glazier.",
      progress: "Five bright chips along Glasswater's meadow rim. They catch the sun like glass.",
      complete: "Square mould-seams underneath every chip. Arcadia's rocks were poured, not grown. Curious.",
      after: "Good clean quartz, odd seams and all. Next batch needs a damper world.",
    },
  },
  {
    id: "P2", body: "hollowmere", guide: "Maren Kettle", giver: "maren_kettle", chain: "portus_glaze", step: 2, requires: "P1", type: "find", name: "Fen-Silt Putty",
    objective: "Pick up the tin of blue bog-silt on the path down to the Fen jetty in Whisper Fen", recLevel: [7, 10],
    reward: { xp: 750, coins: 130, items: [] },
    find: { object: "p2_tin", itemName: "the tin of bog-silt" },
    pitch: "Quartz needs binder. There's a tin of blue bog-silt left on Hollowmere's Fen jetty—fetch it for me.",
    routes: "Whisper Fen and the Fen jetty; reveals iron-smell matching Portus's own portal hinges.",
    lines: {
      accept: "Take the Hollowmere arch. Watch the Marsh Wisps; they love anything shiny.",
      progress: "End of the planks at the Fen jetty. Tin's got my wax mark on the lid.",
      complete: "Smells like hot forge-iron under the peat—same iron in Portus's gate hinges. Funny coincidence.",
      after: "Binder's mixed. Now I need glass born hot enough to hold an arch together.",
    },
  },
  {
    // Step 3 (P3, Cold Black Glass) is on Scoria: until it lands, step 4 follows step 2.
    id: "P4", body: "meridian", guide: "Maren Kettle", giver: "maren_kettle", chain: "portus_glaze", step: 4, requires: "P2", type: "defend", name: "A Borrowed Spark",
    objective: "Light Maren's annealing beacon beside Brinewater Lake and hold its ring for 60 seconds", recLevel: [13, 16],
    reward: { xp: 2200, coins: 320, items: items(["tonic_large", 2]) },
    defend: {
      beacon: "p4_beacon", radius: 14, holdS: 60, graceS: 10, level: 14,
      waves: [
        { atS: 2, npcKind: "associate", count: 2 },
        { atS: 22, npcKind: "collector", count: 2 },
        { atS: 42, npcKind: "associate", count: 2 },
        { atS: 42, npcKind: "enforcer", count: 1 },
      ],
    },
    pitch: "Set my annealing beacon by Brinewater Lake and guard it sixty seconds. Oversight won't like the draw.",
    routes: "Brinewater Lake on Meridian; seals Portus's portal crack and exposes Oversight's resin tap.",
    lines: {
      accept: "Stay inside the ring while it charges. Break the Enforcer's shield if one shows.",
      progress: "Brinewater shore. Light the beacon and keep Oversight's hands off my glaze.",
      complete: "Sealed clean! Truth is, I patched it with Oversight resin once—that's how they heard our light-draft.",
      after: "No more shortcuts, no more humming stone. Portus's arches owe you a quiet year.",
    },
  },

  // ---------------------------------------------------------------- The Singing Bricks (Rowan Bale, Dawnpad)
  {
    id: "AC1", body: "arcadia", guide: "Rowan Bale", giver: "rowan_bale", chain: "arcadia_bricks", step: 1, type: "hunt", name: "Stone-Eaters",
    objective: "Kill 5 Sparkflies in Pinewhistle Wood", recLevel: [2, 4],
    reward: { xp: 110, coins: 40, items: items(["tonic_small", 2]) },
    hunt: { targets: [{ npcKind: "sparkfly", count: 5, label: "Sparkflies" }], place: "pinewhistle_wood" },
    pitch: "Sparkflies in Pinewhistle Wood keep hovering in straight lines like surveyors. Knock five down for me.",
    routes: "Pinewhistle Wood; reveals Sparkflies lining up along an underground seam toward Highscore Hill.",
    lines: {
      accept: "Keep moving when they flash white. Their pellets sting more than wasps.",
      progress: "Five Sparkflies under the pines. Notice how they all face the hill?",
      complete: "Dead straight line pointing at Highscore Hill. Bugs don't survey unless something's calling them.",
      after: "Walls still crept two inches last night. Something up on that hill is tugging.",
    },
  },
  {
    id: "AC2", body: "arcadia", guide: "Rowan Bale", giver: "rowan_bale", chain: "arcadia_bricks", step: 2, requires: "AC1", type: "find", name: "The Plumb-Cube",
    objective: "Pick up the Surveyor's Plumb-Cube in the rubble on Highscore Hill's west slope", recLevel: [4, 6],
    reward: { xp: 240, coins: 70, items: [] },
    find: { object: "ac2_cube", itemName: "the Surveyor's Plumb-Cube" },
    pitch: "There's an old brass plumb-cube wedged in the rubble atop Highscore Hill. Bring it down before it walks.",
    routes: "Highscore Hill; reveals a slow three-beat hum inside Arcadia's voxel stonework.",
    lines: {
      accept: "Watch the Linewyrms up there. Hit the head, dodge the dash.",
      progress: "Top of Highscore Hill, sitting bright in the square rubble.",
      complete: "Feel that three-beat pulse? That's not Brightbit noise—that's a kiln-beat, steady as a clock.",
      after: "Whole hill's humming like an off-balance millstone. One more job to settle it.",
    },
  },
  {
    id: "AC3", body: "arcadia", guide: "Rowan Bale", giver: "rowan_bale", chain: "arcadia_bricks", step: 3, requires: "AC2", type: "defend", name: "Hold the Wall",
    objective: "Light Rowan's boundary lantern outside Blockyard Camp and hold its ring for 60 seconds", recLevel: [5, 7],
    reward: { xp: 380, coins: 100, items: items(["tonic_large", 1]) },
    defend: {
      beacon: "ac3_lantern", radius: 14, holdS: 60, graceS: 10, level: 6,
      waves: [
        { atS: 2, npcKind: "hopbit", count: 3 },
        { atS: 22, npcKind: "sparkfly", count: 2 },
        { atS: 42, npcKind: "pixel_lancer", count: 1 },
        { atS: 42, npcKind: "hopbit", count: 2 },
      ],
    },
    pitch: "Light my boundary lantern by Blockyard Camp and hold sixty seconds. Let's give these bricks a true line.",
    routes: "Blockyard Camp; reveals the Brightbits are an old maintenance crew reacting to a wobbling signal.",
    lines: {
      accept: "Pixel Lancers hate lanterns. Sidestep the charge and let them meet a rock.",
      progress: "Outside Blockyard Camp. Keep the lantern lit till the stones settle.",
      complete: "Bricks went flat at once. The Brightbits aren't invading—they're a repair crew chasing a bent signal.",
      after: "Fence stayed put all morning. First honest day's work it's done in a month.",
    },
  },

  // ---------------------------------------------------------------- The Unrung Note (Maud Corbel, Lanternfall)
  {
    id: "HM1", body: "hollowmere", guide: "Maud Corbel", giver: "maud_corbel", chain: "hollowmere_note", step: 1, type: "collect", name: "Cracked Clappers",
    objective: "Gather 5 fallen bronze bell-clappers across Whisper Fen", recLevel: [6, 9],
    reward: { xp: 650, coins: 115, items: [] },
    collect: { pieces: ids("hm1_clapper", 5), radius: 2.5, itemName: "bell-clappers" },
    pitch: "Five bog-bells dropped their clappers into Whisper Fen last night. Bring me the bronze.",
    routes: "Whisper Fen; reveals every clapper snapped on its north edge toward Mourning Mere.",
    lines: {
      accept: "Follow the dull green gleam in the reeds. Step clear of Gnawers.",
      progress: "Five bronze clappers in Whisper Fen. Don't ring them; listen to the cracks.",
      complete: "Every one snapped clean on the north face—struck by a note nobody living heard.",
      after: "Something out past Saint Orrin's is pulling our bronze flat.",
    },
  },
  {
    id: "HM2", body: "hollowmere", guide: "Maud Corbel", giver: "maud_corbel", chain: "hollowmere_note", step: 2, requires: "HM1", type: "hunt", name: "Dampening the Choir",
    objective: "Kill 6 Bonewalkers (at Saint Orrin's ruin or on the fen roads) and 2 Bone Archers at the ruin", recLevel: [8, 11],
    reward: { xp: 920, coins: 155, items: items(["tonic_large", 1]) },
    hunt: { targets: [{ npcKind: "bonewalker", count: 6, label: "Bonewalkers", place: null }, { npcKind: "bone_archer", count: 2, label: "Bone Archers" }], place: "saint_orrins" },
    pitch: "The dead at Saint Orrin's ruin are humming my flat pitch. Quiet six Bonewalkers and two Archers.",
    routes: "Saint Orrin's ruin; reveals the Hollow Court's bones resonate with a cross-portal hum.",
    lines: {
      accept: "Take the Archers off the broken wall first, or they'll keep your head down.",
      progress: "Saint Orrin's ruin. Listen closely—their ribs rattle on the same half-flat note.",
      complete: "Quiet again. They weren't singing—they were vibrating like strings near an open furnace.",
      after: "One shore left to check, then I'll know what's leaning on Hollowmere's bells.",
    },
  },
  {
    id: "HM3", body: "hollowmere", guide: "Maud Corbel", giver: "maud_corbel", chain: "hollowmere_note", step: 3, requires: "HM2", type: "reach", name: "The Low Pitch",
    objective: "Reach the ruined choir-arch on the shore of Mourning Mere", recLevel: [10, 13],
    reward: { xp: 1200, coins: 195, items: [] },
    reach: { place: "choir_arch", radius: 8 },
    pitch: "Carry my tuning-pin to the choir-arch by Mourning Mere and let it take the lake's note.",
    routes: "Mourning Mere; reveals Hollowmere's bells contain Scorian slag and dampen the sky's light-draft.",
    lines: {
      accept: "Keep clear of the Fenstalker in the shallows. Big bird, short temper.",
      progress: "Shore of Mourning Mere. Stand under the broken arch till the pin sings.",
      complete: "Slag-bronze resonance—same alloy as Scoria. These bells dampen the whole sky, and the furnace is straining them.",
      after: "Hollowmere keeps the worlds from boiling over. Small wonder the fog gets grumpy.",
    },
  },

  // ---------------------------------------------------------------- Dead Weight (Tomas Kerr, Moonfall Pad)
  {
    id: "LM1", body: "lumen", guide: "Tomas Kerr", giver: "tomas_kerr", chain: "lumen_salvage", step: 1, type: "collect", name: "Scattered Ballast",
    objective: "Gather 6 copper hull-plates around the crater rim near Moonfall Pad within 150 seconds of the first", recLevel: [6, 8],
    reward: { xp: 550, coins: 100, items: [] },
    collect: { pieces: ids("lm1_plate", 6), radius: 2.5, limitS: 150, itemName: "hull-plates" },
    pitch: "Six copper hull-plates spun off the Quietfall near the pad rim. Grab them in two and a half minutes.",
    routes: "Moonfall Pad's outer crater rim; reveals the Quietfall burned from inside its cargo hold.",
    lines: {
      accept: "Low gravity helps your stride. Just don't overshoot into a crater wall.",
      progress: "Six scorched copper plates round the rim. Clock ticks from the first grab.",
      complete: "Scorch-marks are on the inside face. Nobody shot the Quietfall down—her own cargo cooked her.",
      after: "Oversight told the crew it was salt-filters. Salt-filters don't melt copper.",
    },
  },
  {
    id: "LM2", body: "lumen", guide: "Tomas Kerr", giver: "tomas_kerr", chain: "lumen_salvage", step: 2, requires: "LM1", type: "race", name: "Low-G Relay",
    objective: "Pass through 7 survey calibration rings looping around the Hush, in order, within 70 seconds of the first", recLevel: [7, 9],
    reward: { xp: 700, coins: 125, items: [] },
    race: { rings: ids("lm2_ring", 7), radius: 4.5, limitS: 70 },
    pitch: "Run seven calibration rings round the Hush in seventy seconds. Let's ping what killed the ship's drive.",
    routes: "The Hush; reveals an older First Light relay shut the freighter's drive down mid-drop.",
    lines: {
      accept: "Ring one starts the timer. Short hops beat giant leaps when you need a turn.",
      progress: "Seven rings around the Hush, in order. Keep your rhythm clean.",
      complete: "Not an Oversight jammer—an old First Light relay killed her engines to stop hot slag hitting Arcadia.",
      after: "Good to know the moon's still watching out for the grass below.",
    },
  },
  {
    id: "LM3", body: "lumen", guide: "Tomas Kerr", giver: "tomas_kerr", chain: "lumen_salvage", step: 3, requires: "LM2", type: "hunt", name: "Clear the Hold",
    objective: "Kill 5 Dustmoths and 4 Glimmerhops around the Quietfall Wreck", recLevel: [8, 9],
    reward: { xp: 850, coins: 145, items: items(["tonic_large", 1]) },
    hunt: { targets: [{ npcKind: "dustmoth", count: 5, label: "Dustmoths" }, { npcKind: "glimmerhop", count: 4, label: "Glimmerhops" }], site: "quietfall_wreck" },
    pitch: "Dustborn are stripping the Quietfall Wreck bare. Clear five Dustmoths and four Glimmerhops for me.",
    routes: "The Quietfall Wreck; Tomas admits he loaded the ship and names Foreclosure Yard as the buyer.",
    lines: {
      accept: "Shoot the Dustmoths before their chill slows your jump. Mind the Cratermaw if it wakes.",
      progress: "Around the broken freighter hull. Five Dustmoths, four Glimmerhops.",
      complete: "Hold's clear—and I owe you truth. I loaded that crate on Meridian. The bill went straight to Foreclosure Yard.",
      after: "Left Oversight over that manifest. Glad somebody's finally reading the fine print.",
    },
  },

  // ---------------------------------------------------------------- Off the Ledger (Nadia Pelham, Waystation Nine)
  {
    id: "MR1", body: "meridian", guide: "Nadia Pelham", giver: "nadia_pelham", chain: "meridian_ledger", step: 1, type: "hunt", name: "Line Inspection",
    objective: "Kill 6 Associates and 2 Collectors in the Cinder Canyons", recLevel: [12, 15],
    reward: { xp: 1850, coins: 280, items: [] },
    hunt: { targets: [{ npcKind: "associate", count: 6, label: "Associates" }, { npcKind: "collector", count: 2, label: "Collectors" }], place: "cinder_canyons" },
    pitch: "Oversight patrols in Cinder Canyons are running unlicensed scans. Retire six Associates and two Collectors.",
    routes: "Cinder Canyons; reveals Collectors are measuring ambient light-density leaking through the canyon rock.",
    lines: {
      accept: "Drop the Collectors first—getting tagged makes every rifle burst hurt twenty-five percent more.",
      progress: "Cinder Canyons. Six Associates, two Collectors. Keep their drone logs intact.",
      complete: "Not contraband scans—ambient light-density logs. Oversight is prospecting the sky itself.",
      after: "Audit step one complete. Now let's check their abandoned freight books.",
    },
  },
  {
    id: "MR2", body: "meridian", guide: "Nadia Pelham", giver: "nadia_pelham", chain: "meridian_ledger", step: 2, requires: "MR1", type: "collect", name: "Unfiled Requisitions",
    objective: "Gather 6 dropped relay-cards around the Foreclosed Depot within 180 seconds of the first", recLevel: [14, 17],
    reward: { xp: 2350, coins: 345, items: [] },
    collect: { pieces: ids("mr2_card", 6), radius: 2.5, limitS: 180, itemName: "relay-cards" },
    pitch: "Six relay-cards scattered round the Foreclosed Depot. Sweep them up inside three minutes before drones wipe them.",
    routes: "The Foreclosed Depot wild site; reveals Oversight stopped mining salt and shifted all freight to siphon-coils.",
    lines: {
      accept: "Clock starts on card one. Watch the Compliance Officer holding the ruin yard.",
      progress: "Around the Foreclosed Depot. Six copper-edged cards before the timer expires.",
      complete: "Zero salt shipments in four years—every crate held copper siphon-coils dressed up as billboard frames.",
      after: "Marketing budget my foot. Next stop's the Chrome Spires.",
    },
  },
  {
    id: "MR3", body: "meridian", guide: "Nadia Pelham", giver: "nadia_pelham", chain: "meridian_ledger", step: 3, requires: "MR2", type: "find", name: "The Siphon Blueprint",
    objective: "Pick up the copper routing-ledger at the foot of the Chrome Spires", recLevel: [15, 18],
    reward: { xp: 2650, coins: 380, items: items(["tonic_large", 2]) },
    find: { object: "mr3_ledger", itemName: "the copper routing-ledger" },
    pitch: "Oversight keeps its master routing-ledger bolted outside Chrome Spires. Unbolt it and bring it home.",
    routes: "Chrome Spires; links Meridian's siphon coils directly to The Receiver at Foreclosure Yard.",
    lines: {
      accept: "Auditors hover high round the towers. Keep moving when the mortar rings appear.",
      progress: "Foot of the Chrome Spires. Heavy copper binder—hard to miss in the glare.",
      complete: "Every line feeds Foreclosure Yard. They're starving the other worlds so The Receiver can seize every portal.",
      after: "One last form to stamp on the salt flats, and their quarter's ruined.",
    },
  },
  {
    id: "MR4", body: "meridian", guide: "Nadia Pelham", giver: "nadia_pelham", chain: "meridian_ledger", step: 4, requires: "MR3", type: "defend", name: "Void the Invoice",
    objective: "Light Nadia's jammer beacon on the Glasspan Salt Flats and hold its ring for 75 seconds", recLevel: [16, 19],
    reward: { xp: 3000, coins: 430, items: items(["tonic_large", 2]) },
    defend: {
      beacon: "mr4_jammer", radius: 14, holdS: 75, graceS: 10, level: 17,
      waves: [
        { atS: 2, npcKind: "associate", count: 3 },
        { atS: 22, npcKind: "auditor", count: 2 },
        { atS: 42, npcKind: "enforcer", count: 1 },
        { atS: 42, npcKind: "associate", count: 2 },
        { atS: 58, npcKind: "compliance_officer", count: 1 },
        { atS: 58, npcKind: "collector", count: 2 },
      ],
    },
    pitch: "Set my jammer on Glasspan Salt Flats and hold seventy-five seconds. Expect a very rude customer response.",
    routes: "Glasspan Salt Flats; jams Oversight's siphon broadcast and squares Nadia's debt over the Quietfall.",
    lines: {
      accept: "Kill the Compliance Officer fast when it drops—its buff makes the whole squad bite harder.",
      progress: "Open salt on Glasspan. Light the jammer and keep your boots inside the ring.",
      complete: "Broadcast dead. Truth? I signed the Quietfall's dispatch once. Consider my account settled.",
      after: "Oversight will file three hundred memos about this. Rook's going to frame every one.",
    },
  },

  // ---------------------------------------------------------------- The Draft of First Light (the main quest)
  {
    id: "XW1", body: "arcadia", guide: "Bramwell Holt", giver: "bramwell_holt", chain: "first_draft", step: 1, type: "find", name: "The Scorched Margin",
    objective: "Pick up the Brass Survey Pin in the clover west of the lone oak in Clover Fields", recLevel: [3, 6],
    reward: { xp: 220, coins: 65, items: [] },
    find: { object: "xw1_pin", itemName: "the Brass Survey Pin" },
    pitch: "The Hall ledger is blistering with heat. Fetch a brass survey pin by Arcadia's lone oak—it's in my oldest footnote.",
    routes: "The lone oak in Clover Fields, then through Dawnpad's moon portal to Tomas Kerr on Lumen.",
    lines: {
      accept: "Clover Fields, by the lone oak. Tell me if the brass feels warm in your hand.",
      progress: "Beside the lone oak in Clover Fields. Look near the roots for dull brass.",
      complete: "Warm—and humming straight up at the moon! Take Dawnpad's moon portal and show Tomas Kerr on Lumen.",
      after: "Bramwell's note checks out. Step through Arcadia's moon portal when you're ready for Lumen.",
    },
  },
  {
    id: "XW2", body: "lumen", guide: "Tomas Kerr", giver: "tomas_kerr", chain: "first_draft", step: 2, requires: "XW1", type: "reach", name: "What Ticks in the Hush",
    objective: "Enter the 10 m trigger at the centre of the Hush on Lumen", recLevel: [6, 9],
    reward: { xp: 650, coins: 115, items: items(["tonic_large", 1]) },
    reach: { place: "the_hush", radius: 10 },
    pitch: "Bramwell's pin matches my wreck transponder. Walk it into the Hush and let's hear what Odile's been dodging.",
    routes: "The Hush on Lumen; confirms an Oversight relay-core is faking a cold-furnace alarm. Return to Bramwell Holt in Portus.",
    lines: {
      accept: "Careful in the basin—Glimmerhops love open ground, and Dustmoths hang high.",
      progress: "Middle of the Hush. Wait for the pin to lock onto the ticking.",
      complete: "A cracked Oversight relay-core, broadcasting 'cold furnace' straight through the light-draft! Tell Bramwell in Portus.",
      after: "Head back through Arcadia to Portus—Bramwell needs that reading before the bells lose their minds.",
    },
  },
  {
    id: "XW3", body: "hollowmere", guide: "Bramwell Holt", giver: "bramwell_holt", chain: "first_draft", step: 3, requires: "XW2", type: "find", name: "The Borrowed Bell",
    objective: "Pick up the Foundry Tuning-Plate at the base of the Tolling Tower", recLevel: [8, 11],
    reward: { xp: 950, coins: 160, items: [] },
    find: { object: "xw3_plate", itemName: "the Foundry Tuning-Plate" },
    pitch: "A false alarm from Lumen has to pass Hollowmere's bells. Fetch the tuning-plate under the Tolling Tower.",
    routes: "Tolling Tower on Hollowmere; proves the false alarm passes through Hollowmere's foundry-cast bells. Return to Bramwell Holt in Portus.",
    lines: {
      accept: "Bone Archers watch the ridge up to the tower. Keep moving sideways.",
      progress: "Base of the Tolling Tower. Look for a cracked bronze plate with three notches.",
      complete: "Split right down the middle—and stamped with the Hall's own three-notch seal! That signal's hitting Scoria now.",
      after: "Hollowmere's dampener is cracked. Come back to Portus when you're armed for Scoria.",
    },
  },
  {
    // Step 4 (XW4, Follow the Heat) is on Scoria: until it lands, step 5 follows step 3.
    id: "XW5", body: "meridian", guide: "Bramwell Holt", giver: "bramwell_holt", chain: "first_draft", step: 5, requires: "XW3", type: "hunt", name: "The Siphon Trunk",
    objective: "Kill 4 Auditors on The Last Billboard mesa and 2 Enforcers under the Chrome Spires", recLevel: [13, 16],
    reward: { xp: 2100, coins: 310, items: [] },
    hunt: { targets: [{ npcKind: "auditor", count: 4, label: "Auditors" }, { npcKind: "enforcer", count: 2, label: "Enforcers", place: "oversight_lobby" }], place: "last_billboard" },
    pitch: "Those Scoria spikes beam straight to Meridian's Last Billboard. Clear four Auditors and two Enforcers guarding its base.",
    routes: "The Last Billboard mesa on Meridian, then straight to Nadia Pelham at Waystation Nine.",
    lines: {
      accept: "Stay under cover when Auditors drop mortar rings. Flank the Enforcers.",
      progress: "The Last Billboard mesa. Four Auditors, two Enforcers—clear the dish's guard.",
      complete: "The billboard's a collector dish! Its trunk line runs through Cinder Canyons—talk to Nadia Pelham at Waystation Nine.",
      after: "Find Nadia Pelham at Waystation Nine. She knows every breaker on that line.",
    },
  },
  {
    id: "XW6", body: "meridian", guide: "Nadia Pelham", giver: "nadia_pelham", chain: "first_draft", step: 6, requires: "XW5", type: "race", name: "The Original Invoice",
    objective: "Pass through 8 breaker-rings along the Cinder Canyons relay line, in order, within 85 seconds of the first", recLevel: [14, 17],
    reward: { xp: 2500, coins: 365, items: items(["tonic_large", 2]) },
    race: { rings: ids("xw6_ring", 8), radius: 4.5, limitS: 85 },
    pitch: "Bramwell's right—the siphon runs down Cinder Canyons. Trip eight breaker-rings in eighty-five seconds.",
    routes: "Cinder Canyons; blows Oversight's siphon fuse and sends surging pressure back toward Scoria. Return to Bramwell Holt in Portus for the finale.",
    lines: {
      accept: "One clean sprint—don't stop to argue with Associates. Ring one starts the surge.",
      progress: "Eight breaker-rings down Cinder Canyons inside eighty-five seconds. Run it hot!",
      complete: "Fuse blown! Oversight never owned the First Light—just tried to bill it. Tell Bramwell; the surge's hitting Scoria!",
      after: "Get back to Portus fast. All that bottled pressure just snapped straight back into Mount Bellows.",
    },
  },
];
