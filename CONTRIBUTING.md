# Tullus: Duality — V4 Patch Notes

Changes from **V3.01** to **V4**. The V4 game is in the `v4/` folder; V3.01 is still in `V3.01/`.
`v4/tools/build_chapter1.js` regenerates the V4 data from a clean V3.01 data backup.

---

## New features

### Chapter I: "The Town That Wasn't" — full story
- **Prologue** at the Altar of Certitude: the voice, the pillar of light, the title card and a flyover of Tullus that flickers into decay for half a second.
- **Guild briefing** with the Guildmaster: the job from Uri, three dialogue choices, 3 Potions for the road. The Guild Hall exit stays locked until you've been briefed.
- **The road east**, scene by scene: Crossroads Inn (the travellers who remember different weeks), the snow night, the abandoned camp, the watchtower spyglass vision, the roadside child, and the weather fracture outside town.
- **Uri's town (Saragosa)**: the arrival as the town flickers between seasons and decades, three residents to question (tracked as 0/3), a ghostly figure that leads you to the Town Hall, and Uri's reveal of the ruins below.
- **The Ruins** beneath the town: corridors in different states (pristine, overgrown, destroyed, unfinished, unstable) and the Time Beast's chamber.
- **Ending**: Uri's reward (500 G), the farewell at the south gate, the blinding light — and you wake **one hundred years earlier**. Ends on "END OF CHAPTER I".

### Party members
- **Evie** (Cleric) — assigned to you by the Guildmaster at the end of the briefing.
- **Lance** (Knight) — in your room at the Crossroads Inn the morning after the snow.
- **Tav** (Sorcerer) — the adventurer hiding at the abandoned camp; joins to set the timestream right and find her lost party.
- Companions join at the Hero's current level with full HP and follow you on the map.

### Time Beast boss fight
- New enemy **Time Beast** with an on-screen HP gauge and three story phases (the arena's past, the "Again..." echoes, the collapsing sphere).
- **Gathering Distortion** (turn 2): a BattleCore action sequence — fire, ice, thunder, water, earth and wind in pairs, then a darkness implosion. The battle warns you at the end of the turn: *"Guard next turn!"*
- **Temporal Rend** (turn 3): a heavy hit with camera zoom and focus.
- **Finale**: Slash animation on "You strike.", music and sound cut out on "Silence.", every Pierce animation at once as cracks of light spread, Light All 3 + Balls of Light for the wave of energy. You receive the **Time Beast's Skull**.

### Music
- **Boss battle themes**: the Time Beast has its own theme, and Phase III ("Again... Have I done this before?") switches to a second, heavier one. Both are from the RPG Maker MZ Fantasy Resource Pack (music by Kensei).
- **Time Beast's chamber** is silent apart from the dark ambience, so the boss theme hits with the roar.
- **Saragosa** plays a quiet, uneasy theme while time is broken, and switches to a brighter town theme once the beast is dead and the town stabilises.

### Secret
- Small secret side story added.

### Quests, journal and achievements
- Main quest **"Chapter I: The Town That Wasn't"** with 12 tasks and 5 journal descriptions that update as you play.
- **J** opens the quest journal; **Shift+J** shows or hides the on-screen quest tracker (hidden by default).
- **Quest Markers** option (Options › General, off by default) for pointer arrows to the next objective.
- Achievements: **Fracture Mended** (defeat the Time Beast) and **Again...** (hidden: complete Chapter I).
- Name labels over key NPCs (Guildmaster, Elder Uri, Innkeeper, Merchant, Old Adventurer, Philosopher).

### Life and atmosphere
- **Guild Hall NPCs** wander a little, then return to their spots.
- **Animals**: dogs, a cat and a pig in the village; a dog at the Crossroads; a flickering cat and a barking dog in Saragosa; the Guild's cat.
- **Ambient animations**: leaf gusts on the roads, time sparkles drifting through Saragosa (they stop once the beast is dead), campfire smoke and embers, motes of light at the Altar, braziers and sparkles in the Magic Shop.
- **Ground detail**: flowers, grass and stones scattered on the roads and in the ruins.
- **Ambience sound**: river in the village, wind at the watchtower, guild and inn chatter, darkness in the ruins.
- **Camp time-blip**: for a heartbeat the abandoned camp is seen ablaze.
- A small flash on the tile where Tav appears after the camp fight.

### World skeleton (for later chapters)
- Placeholder areas with one NPC each: **The City**, **Kingdom of the Repeating Battle**, **Forest of Turning Years**, **Monastery of Unlived Memories**, **Castle Chronos**. The road north and the tower stairs show *"This opens in a later chapter."*

---

## New areas

| Area | Notes |
|---|---|
| **Tower Tullus – Altar of Certitude** | Prologue; final-choice location (placeholder) |
| **Crossroads Inn** (1F and 2F) | Rest stop on the road east; Lance joins here |
| **Village House (West)** | Mother and son who saw the well freeze in summer |
| **Village House (Yellow)** | Woodcutter and daughter; the tree that grew back |
| **Monastery of Unlived Memories** | Later-chapter placeholder |

**Redesigned or repurposed for Chapter I:** Eastern Road (village), Eastern Road 2 (forest road, stream and bridge), The Crossroads, Abandoned Camp, Watchtower Road, Old Watchtower (stairs and top), Road to the Eastern Town, Saragosa (Uri's town), Town Hall (Uri's house), Ruins Entrance, Ruins Corridors, Time Beast Chamber, Ruins – 100 Years Earlier, Guild Hall and Guild office.

---

## Bug fixes
- **Leaf hedge borders** can no longer be walked on, on every outdoor map, including spots where a decoration sat on top of the hedge.
- **Guild Hall**: a ranger NPC shared the Old Adventurer's sprite — now has their own look. Wandering NPCs can no longer get stuck on each other walking back to their spots.
- **Saragosa**: the old guild door now leads to the Town Hall, and the south road leads back to the road instead of the forest.
- **Map links**: roads, the Crossroads, the Inn and the watchtower stairs connect to the right maps and tiles in story order.
- **Uri's arrival scene** can no longer replay if you reach the town out of order (e.g. via debug teleport).
- **Evie, Lance and Tav** could only be recruited in an old, unreachable guild map — now part of the main story.
- **Leaving the ruins** after the Time Beast's chamber put you on a ledge below the cellar hatch that you couldn't step up from. You now arrive inside the Town Hall, next to the hatch.
- **Eastern Road → village**: the upper path ran two transfers in a row, causing a flash and dropping you on the lower path. It now takes you straight to the upper path.
- **Uri** can now be spoken to across his desk in the Town Hall.
