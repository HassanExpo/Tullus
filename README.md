# Tullus: Duality

An RPG Maker MZ game about a world where time has started to come apart.

## The story so far — Chapter I: "The Town That Wasn't"

At the Altar of Certitude in Tower Tullus, a voice speaks to you and a pillar of light falls, and for half a second the city flickers into ruin.

Back at the Adventurers' Guild, the Guildmaster gives you a job. Elder Uri of a small town to the east has asked for help. Something is wrong there, and nobody can say what. She sends one of her recruits, **Evie**, a cleric, with you.

The road east is wrong too. Travellers at the Crossroads Inn remember different weeks. Snow falls out of season. A camp burns for a heartbeat and is cold again. Along the way you meet **Lance**, a knight without a lord, and **Tav**, a sorcerer who lost her party somewhere in the tangle of time.

Uri's town, Saragosa, shifts between seasons and decades as you walk through it. Beneath it lie ruins that exist in every state at once: pristine, overgrown, destroyed and unfinished. At their heart waits the creature tearing the timestream apart, the **Time Beast**.

Defeat it, and the town is saved. Or is it? A blinding light, and you wake **one hundred years earlier**.

## Playing

The current version is in [`v4/`](v4/). Open `v4/game.rmmzproject` in RPG Maker MZ and press Playtest, or serve the `v4/` folder and open `index.html` in a browser.

- **J**: quest journal
- **Shift+J**: show or hide the quest tracker

See the [patch notes](CONTRIBUTING.md) (the Contributing tab above) for what changed from V3.01 to V4. The previous version is kept in [`V3.01/`](V3.01/).

## Tools

[`v4/tools/build_chapter1.js`](v4/tools/build_chapter1.js) rebuilds the Chapter I data (maps, events, the Time Beast fight) from a clean V3.01 data backup:

```
node v4/tools/build_chapter1.js <V3.01 data backup folder> <output data folder>
```
