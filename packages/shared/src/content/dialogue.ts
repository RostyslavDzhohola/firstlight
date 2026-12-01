// What the named characters say (2026-11-13, voice lane): the guides, Sela Marchbank, the four
// shopkeepers and the bosses. There is no text chat (DECISIONS "No text chat"): every word a
// character says is an authored line with a stable id, shown as a subtitle and spoken from a
// recorded file made from exactly this text (tools/voice). Ids are stable: append, don't reuse.
//
// Kinds: `greet` when you open their panel, `farewell` when you close it, `idle` when you walk past
// without stopping. Mission offers are the missions' `pitch` (missions.ts), Sela's progress lines
// are GLEAMS.lines (gleams.ts) and boss lines are BOSS_DEFS[].voice (npcs.ts); SPOKEN_LINES below
// gathers all of them, with the residents' slot-free lines, into the one list the voice tool reads.

import { BOSS_DEFS } from "./npcs.ts";
import { GLEAMS } from "./gleams.ts";
import { GUIDES, MISSIONS, missionGiver, type StepLines } from "./missions.ts";
import { RESIDENT_LINES, type Voice } from "./residentLines.ts";

/** A named character who speaks, keyed by the world object you talk to (content/world.ts). */
export const CHARACTERS = {
  lark: { name: "Lark", object: "guide_arcadia" },
  mabry: { name: "Sexton Mabry", object: "guide_hollowmere" },
  rook: { name: "Rook Calder", object: "guide_meridian" },
  odile: { name: "Surveyor Odile", object: "guide_lumen" },
  orla_clinker: { name: "Orla Clinker", object: "guide_scoria" },
  amos_tallow: { name: "Amos Tallow", object: "shop_scoria" },
  sela: { name: "Sela Marchbank", object: "curator_sela" },
  juno: { name: "Juno Vale", object: "juno_vale" },
  pell: { name: "Pell Hayward", object: "shop_arcadia" },
  nell: { name: "Nell Ashgrove", object: "shop_hollowmere" },
  ostrow: { name: "Clerk Ostrow", object: "shop_meridian" },
  tidewrath: { name: "Tidewrath", object: "tidewrath" },
  hollowking: { name: "The Hollow King", object: "hollow_king" },
  receiver: { name: "The Receiver", object: "the_receiver" },
  // 2026-11-23, the writer's story (docs/story/characters.json; world objects in storyWorld.ts)
  bramwell: { name: "Bramwell Holt", object: "bramwell_holt" },
  maren: { name: "Maren Kettle", object: "maren_kettle" },
  davy: { name: "Davy Calkin", object: "davy_calkin" },
  rowan: { name: "Rowan Bale", object: "rowan_bale" },
  pippa: { name: "Pippa Fallow", object: "pippa_fallow" },
  maud: { name: "Maud Corbel", object: "maud_corbel" },
  gideon: { name: "Gideon Rush", object: "gideon_rush" },
  tomas: { name: "Tomas Kerr", object: "tomas_kerr" },
  vera: { name: "Vera Halstead", object: "vera_halstead" },
  nadia: { name: "Nadia Pelham", object: "nadia_pelham" },
  harlan: { name: "Harlan Croft", object: "harlan_croft" },
  // 2026-12-01, the story on Scoria (Orla Clinker and Amos Tallow are the planet lane's, above)
  marta: { name: "Marta Braze", object: "marta_braze" },
  kester: { name: "Kester Shale", object: "kester_shale" },
  ruth: { name: "Ruth Sinter", object: "ruth_sinter" },
  kilnwright: { name: "The Kilnwright", object: "kilnwright" },
} as const;
export type CharacterId = keyof typeof CHARACTERS;

/**
 * The writer's story cast (2026-11-23): they have idle lines only. Pressing E at one, they say what
 * fits (game/npcTalk.ts storyLine): the offer of a step they have for you, its progress line while
 * you're on it, the after line of the last one you finished, else an idle line.
 */
export const STORY_CAST: readonly CharacterId[] = ["bramwell", "maren", "davy", "rowan", "pippa", "maud", "gideon", "tomas", "vera", "nadia", "harlan", "marta", "kester", "ruth"];

export const CHARACTER_BY_OBJECT: ReadonlyMap<string, CharacterId> = new Map(
  (Object.keys(CHARACTERS) as CharacterId[]).map((c) => [CHARACTERS[c].object, c]),
);

export type DialogueKind = "greet" | "farewell" | "idle";

export interface DialogueLine {
  id: string;
  who: CharacterId;
  kind: DialogueKind;
  text: string;
}

const D = (who: CharacterId, kind: DialogueKind, lines: readonly string[]): DialogueLine[] =>
  lines.map((text, i) => ({ id: `${who}.${kind}.${i + 1}`, who, kind, text }));

export const DIALOGUE: readonly DialogueLine[] = [
  // Lark, a young shepherd at Dawnpad. Eager, a bit bossy, convinced the lake is up to something.
  ...D("lark", "greet", [
    "You're new. I can tell, you're still looking at the sky like it owes you an answer.",
    "Back again? Good. The sheep were starting to think they were in charge.",
  ]),
  ...D("lark", "farewell", ["Go on, then. If you see a sheep near the water, shout at it for me.", "Stay out of the lake. I mean it. It's listening."]),
  ...D("lark", "idle", [
    "Forty-two sheep. Forty-one. Hold still, you.",
    "The lake was flat as glass this morning. It's never flat as glass for a good reason.",
    "Somebody keeps leaving the clover gate open. It's the Hopbits. Hopbits can't open gates. And yet.",
  ]),

  // Sexton Mabry, the chapel grave-keeper at Lanternfall. Slow, dry, unbothered by the dead.
  ...D("mabry", "greet", ["Still breathing? Good. That's one less entry for me.", "Mind the lanterns. They're the only thing out here that's on your side."]),
  ...D("mabry", "farewell", ["Go carefully. I've no room left in the ledger this week.", "If the bells start ringing on their own, walk faster."]),
  ...D("mabry", "idle", [
    "Eleven graves dug, nine filled, two waiting. I try not to take it personally.",
    "The fog's thick tonight. Thick fog, thin walls.",
    "Hear that? No? Good. Keep it that way.",
  ]),

  // Rook Calder, an ex-Oversight courier at Waystation Nine. Quick, low-voiced, enjoys a leak.
  ...D("rook", "greet", ["Keep your voice down. The billboards have ears. Fine, the billboards have microphones.", "You again. Good. I've got errands Oversight would hate."]),
  ...D("rook", "farewell", ["If anyone in a suit asks, you were never here. Neither was I.", "Walk like you've got a form to deliver. Nobody stops a person with a form."]),
  ...D("rook", "idle", [
    "Memo forty-one: all smiles are mandatory. Memo forty-two: memos are classified.",
    "Six years I carried their paper. Never once read it. Now I read nothing else.",
    "Salt in my boots, salt in my coffee. This rock gets into everything.",
  ]),

  // Surveyor Odile, stranded at Moonfall Pad on Lumen. Precise, a little lonely, very glad of company.
  ...D("odile", "greet", ["Oh, a visitor. Sorry, I've been talking to the instruments. They don't answer.", "Welcome to Lumen. Gravity is a suggestion here, so step lightly."]),
  ...D("odile", "farewell", ["Mind the crater rims. They're further down than they look.", "Come back. I'll have finished the survey by then. I won't, but I'll say I have."]),
  ...D("odile", "idle", [
    "Day sixty of the survey. The moon is still round. I'll note that.",
    "The Quietfall went down without a sound. That's how it got the name. I gave it the name.",
    "If you hear something ticking in the Hush, walk the other way.",
  ]),

  // Orla Clinker, the forge-scout who guides arrivals at Anvil Rest on Scoria (docs/story BIBLE §2).
  ...D("orla_clinker", "greet", ["Welcome to Anvil Rest. Boots off the lava, eyes on the ridges.", "Rule one on Scoria: bright orange ground isn't decoration. Walk round it."]),
  ...D("orla_clinker", "farewell", ["Ember-fall looks pretty till one lands down your collar. Keep your scarf tucked."]),
  ...D("orla_clinker", "idle", [
    "Mount Bellows has been clearing its throat all week. Never a calming sound.",
    "The Kilnborn don't hate you. They just think you're unmelted ore. Subtle difference.",
  ]),

  // Amos Tallow, the Cooling Rack in Anvil Rest. Cheerful and loud over the forge rumble (BIBLE §2).
  ...D("amos_tallow", "greet", ["The Cooling Rack! Coldest tonics on Scoria, which is a low bar I clear proudly."]),
  ...D("amos_tallow", "farewell", ["Buy two Large Tonics before Mount Bellows. One for the Kilnborn, one for your pride."]),
  ...D("amos_tallow", "idle", [
    "Mind the hilt on that blade. It's warm from the air, not from yesterday's fight.",
    "Slagmere glass keeps drinks chill for six hours. Best trade secret on the plains.",
  ]),

  // Sela Marchbank, lamp-keeper of Portus Plaza, keeper of the Gleam Vault. Calm, exact, hard to impress.
  ...D("sela", "farewell", ["The vault will wait. It's good at waiting. I'm only adequate.", "Bring the light back with you. Not just the gleams. You."]),
  ...D("sela", "idle", [
    "The plaza lamps are lit by hand. Mine. Every evening. Nobody asks.",
    "Three gleams. People hear that and think it's simple. It's three very different afternoons.",
  ]),

  // Juno Vale, the Portus Exchange. Brisk and honest about prices.
  ...D("juno", "greet", ["Portus Exchange. Prices are fair, the counter's clean, and I don't haggle.", "Welcome back. Buying, selling, or just standing near the tonics?"]),
  ...D("juno", "farewell", ["Come back alive. Dead customers don't pay.", "Safe travels. The portals don't do refunds either."]),
  ...D("juno", "idle", ["If you're going through a portal, buy tonics first. Everyone says they will. Then they don't."]),

  // Pell Hayward, the Dawnpad Trading Post on Arcadia. Chatty, sells to beginners, likes them.
  ...D("pell", "greet", ["Morning! Or evening. Arcadia doesn't care much. What can I get you?", "Fresh off the pad? Good. Fresh customers are my favourite kind."]),
  ...D("pell", "farewell", ["Watch for Bomblets. They're friendly right up until they aren't.", "Off you go. Bring me back some stories. And coins."]),
  ...D("pell", "idle", ["Tonics, blades, a slightly used bow. Everything a hero needs, nothing a hero wants."]),

  // Nell Ashgrove, the Lanternfall Stall on Hollowmere. Quiet, practical, speaks just above a whisper.
  ...D("nell", "greet", ["Quietly, please. The things in the fen hear prices.", "You made it to Lanternfall. Most people buy tonics now. Most people are right."]),
  ...D("nell", "farewell", ["Keep to the lantern light where you can.", "Go on. I'll keep a lamp lit."]),
  ...D("nell", "idle", ["Lamp oil, tonics, and the good sense to leave before dark. Two of those I sell."]),

  // Clerk Ostrow, Waystation Supply on Meridian. A former Oversight clerk who still thinks in forms.
  ...D("ostrow", "greet", ["Waystation Supply. Take a number. You are the number. Go ahead.", "Purchase, return, or complaint? Complaints are closed."]),
  ...D("ostrow", "farewell", ["Transaction complete. Please exit through the dangerous part.", "Your receipt is the feeling of being better armed."]),
  ...D("ostrow", "idle", ["Form twelve-B, request for shade. Denied. Again."]),

  // ---------------------------------------------------------------- 2026-11-23, the writer's story (characters.json)
  // Bramwell Holt, Keeper of the Hall of Firsts (Portus). Quietly enthusiastic, scholarly, fond of footnotes.
  ...D("bramwell", "idle", [
    "Every plaque in the Hall is warm today. Brass shouldn't hold heat without a fire.",
    "I keep the names straight. Somebody has to, or the worlds start repeating themselves.",
    "Funny thing about old maps: the margins usually tell more truth than the drawing.",
    "Sela lights the lamps, Juno balances the till, and I dust the history. Fair trade.",
    "If you spot a three-notch stamp out past the portals, write it down. Please.",
  ]),
  // Maren Kettle, Portal Glazier (Portus). Brisk, practical, glass and masonry metaphors.
  ...D("maren", "idle", [
    "Hear that hum in the stonework? Good stone doesn't sing unless it's stressed.",
    "Never rush an anneal. Cool glass too fast and it remembers the grudge.",
    "Everyone walks through the arches; nobody checks the mortar.",
    "Portus holds together because three of us keep our hands dirty. Don't tell Juno.",
    "Bring me clean stone and I'll keep the roads open. Simple bargain.",
  ]),
  // Davy Calkin, Harbour Bell-Runner (Portus). Fast, curious, answers his own questions.
  ...D("davy", "idle", [
    "Fresh off a portal? Which one? Wait, let me guess by the mud on your boots.",
    "Fifteen hundred coins for a Horse Whistle. I've got forty-two. Practically halfway.",
    "I'd go to Scoria myself today, really, only somebody has to mind the supply board.",
    "Saw a Woolback right outside the East Gate earlier. Bold little thing. Stared right at me.",
    "If you hear anything odd out past the arches, tell me first. Bramwell takes forever to react.",
  ]),
  // Rowan Bale, Fence-Mender (Dawnpad). Slow, gravelly, dry country humour.
  ...D("rowan", "idle", [
    "Fixed that stone wall Tuesday. Wednesday it was two paces closer to the lake. Cheeky rock.",
    "Lark watches the sheep. I watch the fence. Fence usually behaves better.",
    "Square rocks, square bugs, round hill. Somebody got tired halfway through building Arcadia.",
    "Don't sit on a warm voxel brick. It'll hum your trousers right off the bench.",
    "Good fence takes plumb line, sweat, and not asking why the clover glows after rain.",
  ]),
  // Pippa Fallow, Woolback Dyer and Kite-Tailor (Dawnpad). Warm, breezy, distracted by the wind.
  ...D("pippa", "idle", [
    "Wind's from the west today. Marigold weather, definitely not indigo weather.",
    "If I stitch a banner wide enough, Odile might see it from Lumen and wave back.",
    "Woolback tufts take clover dye lovely, once you convince the Woolback to hold still.",
    "Saw a Bramblehorn on the ridge this morning. Very polite. I walked the other way fast.",
    "Pell says nobody buys kite silk. Pell has clearly never watched Lark lose a kite.",
  ]),
  // Maud Corbel, Bell-Tuner (Lanternfall). Crisp, rhythmic, half-whispered.
  ...D("maud", "idle", [
    "Listen. Flat by half a note. Even the bog knows something is pulling sharp.",
    "A cracked bell still rings, only it tells the wrong news.",
    "Mabry counts the names; I count the echoes. Lately there are more echoes than names.",
    "Bronze remembers the furnace it came from. Ours is remembering very loudly tonight.",
    "Step softly past the posts. Good iron hates a careless boot.",
  ]),
  // Gideon Rush, Retired Fen-Boatman (Lanternfall). Unhurried, wry, calm about alarming facts.
  ...D("gideon", "idle", [
    "Never trust clear water in a bog. If you can see the mud, the mud can see you.",
    "My knees retired five years back. My curiosity hasn't filed its notice yet.",
    "Fenstalker's out in the shallows again. Leave it its fish and it'll leave you your ribs.",
    "Folks ask what's under my skiff. Timber and moss, mostly. No need to look.",
    "Nell sells good lamp oil. Buy two tins if the fog's sitting low on the reeds.",
  ]),
  // Tomas Kerr, Salvage Mechanic (Moonfall Pad). Dry, clipped, gentle about broken machines.
  ...D("tomas", "idle", [
    "Quarter gravity makes heavy salvage easy until it drifts off into a crater.",
    "Odile named the wreck Quietfall. Fair name. Engines cut dead before she even grazed dust.",
    "Glimmerhops chew copper insulation. Don't ask why. Just keep your boots moving.",
    "Oversight builds freighters cheap and bolts the cargo locks twice. Tells you plenty.",
    "Look up at Arcadia long enough and you forget this rock is mostly broken glass and silt.",
  ]),
  // Vera Halstead, Sky-Counter (Moonfall Pad). Calm, measured, softly awed.
  ...D("vera", "idle", [
    "Three seconds of dim, every hour on the hour. Arcadia doesn't notice. Up here you can't miss it.",
    "No wind, no clouds, no excuses for a sloppy measurement.",
    "Odile talks to her instruments. I mostly listen to the sky. Between us we're good company.",
    "Look past Arcadia's rim when the dark settles. There's a red ember out there that wasn't bright last month.",
    "Walk gently. Footprints stay here until a Cratermaw decides to rearrange the crater.",
  ]),
  // Nadia Pelham, Former Oversight Line-Auditor (Waystation Nine). Crisp, sardonic.
  ...D("nadia", "idle", [
    "Oversight calls it resource alignment. Everywhere else calls it theft with a letterhead.",
    "Rook steals their memos; I read the spreadsheets. Trust me, the spreadsheets are scarier.",
    "Ostrow still asks for form numbers out of habit. Took me six months to stop doing the same.",
    "Look at those billboards. Nobody out here buys anything. Ask yourself what the wiring's really for.",
    "Keep moving on the salt flats. Standing still counts as loitering, and loitering gets mortared.",
  ]),
  // Harlan Croft, Salt-Hauler (Waystation Nine). Laconic, dry as chalk.
  ...D("harlan", "idle", [
    "Salt eats boots. Oversight eats everything else. Buy spare laces.",
    "Long Haul's still half full of copper. Just got a lot of angry suits sitting on it.",
    "Dunebreaker rolls straight. Step sideways, keep your chin up, don't wave red cloth.",
    "Met an Associate once with a cracked visor. Looked tired. Didn't think clones got tired.",
    "Shade's worth ten coins an hour out here. Ostrow'd charge twenty.",
  ]),
  // Marta Braze, Foundry Scholar (Anvil Rest). Quick, incisive, thrilled by ancient craft.
  ...D("marta", "idle", [
    "Look at the joints in that basalt—nobody builds a volcano with dovetails by accident.",
    "Wait—no, that ratio matches Arcadia's soil! Sorry, talking to my rubbings again.",
    "Who leaves a planetary foundry running with the latch off? Brilliant people, terrible housekeepers.",
    "The Kilnborn carry tool-stamps on their shoulders. They're workshop staff gone feral.",
    "If Mount Bellows blows, half my notes go up with it. Mostly worried about the notes.",
  ]),
  // Kester Shale, Obsidian Harvester (Anvil Rest). Soft-spoken, careful, superstitious about reflections.
  ...D("kester", "idle", [
    "Slagmere looks solid. It is solid. Just don't stare straight down into it at dusk.",
    "Cut obsidian along the grain and it sings. Cut against it and it bites back.",
    "Strange thing: sometimes the black glass reflects green grass. There isn't a blade for a million miles.",
    "Glassbacks grow the cleanest black crust on Scoria. Shame they prefer keeping it.",
    "Quiet out past the spires, except when the volcano shifts its shoulders.",
  ]),
  // Ruth Sinter, Heat-Watcher (Anvil Rest). Crisp weather-bulletin cadence.
  ...D("ruth", "idle", [
    "Draft's steady from the caldera. Ten minutes before the next ember-squall—maybe eight.",
    "When the brass whistle drops a note, get under stone. Don't admire the sky.",
    "A volcano breathes slow and uneven. Lately Mount Bellows is ticking like a clock. Hate that.",
    "Orla watches the roads, Amos watches the till, I watch the heat. Somebody has to.",
    "Crucible Lake rose two inches overnight. Either we're boiling over or somebody's pulling the plug.",
  ]),
];

export const DIALOGUE_BY_ID: ReadonlyMap<string, DialogueLine> = new Map(DIALOGUE.map((l) => [l.id, l]));

/** A character's lines of one kind (greet, farewell, idle). */
export function dialogueFor(who: CharacterId, kind: DialogueKind): DialogueLine[] {
  return DIALOGUE.filter((l) => l.who === who && l.kind === kind);
}

// ------------------------------------------------------------------------------------------- spoken

/** Who says a spoken line: a named character, or a resident's voice. */
export type SpeakerId = CharacterId | Voice;

export interface SpokenLine {
  /** The line's id: its file name too (`<id>.mp3`). */
  id: string;
  speaker: SpeakerId;
  text: string;
}

const GUIDE_CHARACTER: Record<keyof typeof GUIDES, CharacterId> = { arcadia: "lark", hollowmere: "mabry", meridian: "rook", lumen: "odile", scoria: "orla_clinker" };
/** The character who gives a mission (its pitch is spoken in their voice). */
export function missionSpeaker(missionId: string): CharacterId | null {
  const m = MISSIONS.find((x) => x.id === missionId);
  if (!m) return null;
  return CHARACTER_BY_OBJECT.get(missionGiver(m)) ?? null;
}
const BOSS_CHARACTER: Record<string, CharacterId> = { tidewrath: "tidewrath", hollow_king: "hollowking", the_receiver: "receiver", kilnwright: "kilnwright" };

/** Spoken ids for the lines that live in other catalogues. */
export const spokenId = {
  guideGreeting: (body: keyof typeof GUIDES) => `${GUIDE_CHARACTER[body]}.greet.0`,
  mission: (id: string) => `mission.${id}`,
  /** A story step's other lines (missions.ts StepLines): `mission.<id>.accept` … `.after`. */
  step: (id: string, kind: keyof StepLines) => `mission.${id}.${kind}`,
  gleams: (k: keyof typeof GLEAMS.lines | "greeting") => `sela.${k}`,
  boss: (bossId: string, trigger: "engage" | "phase2" | "defeat") => `boss.${bossId}.${trigger}`,
};

/** The story steps' lines beyond the offer, in the order a player hears them. */
export const STEP_KINDS: readonly (keyof StepLines)[] = ["accept", "progress", "complete", "after"];

/** A line with a slot ({you}, {place}…) can't be recorded once, so only slot-free lines are spoken. */
export const hasSlots = (text: string) => /\{[a-z]+\}/.test(text);

/** Every line a character speaks aloud, in one list: the voice tool records each from its text. */
export const SPOKEN_LINES: readonly SpokenLine[] = [
  ...(Object.keys(GUIDES) as (keyof typeof GUIDES)[]).map((b) => ({ id: spokenId.guideGreeting(b), speaker: GUIDE_CHARACTER[b], text: GUIDES[b].greeting })),
  ...DIALOGUE.map((l) => ({ id: l.id, speaker: l.who, text: l.text })),
  ...MISSIONS.map((m) => ({ id: spokenId.mission(m.id), speaker: missionSpeaker(m.id)!, text: m.pitch })),
  ...MISSIONS.flatMap((m) => (m.lines ? STEP_KINDS.map((k) => ({ id: spokenId.step(m.id, k), speaker: missionSpeaker(m.id)!, text: m.lines![k] })) : [])),
  { id: spokenId.gleams("greeting"), speaker: "sela", text: GLEAMS.greeting },
  ...(Object.keys(GLEAMS.lines) as (keyof typeof GLEAMS.lines)[]).map((k) => ({ id: spokenId.gleams(k), speaker: "sela" as const, text: GLEAMS.lines[k] })),
  ...BOSS_DEFS.flatMap((b) =>
    (["engage", "phase2", "defeat"] as const).map((t) => ({ id: spokenId.boss(b.id, t), speaker: BOSS_CHARACTER[b.id]!, text: b.voice[t] })),
  ),
  ...RESIDENT_LINES.filter((l) => !hasSlots(l.text)).map((l) => ({ id: l.id, speaker: l.voice, text: l.text })),
];

export const SPOKEN_BY_ID: ReadonlyMap<string, SpokenLine> = new Map(SPOKEN_LINES.map((l) => [l.id, l]));

/**
 * The key a recording is checked against: FNV-1a of the exact text. A file made from older text
 * no longer matches, so the game never plays words that differ from the subtitle.
 */
export function textKey(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
