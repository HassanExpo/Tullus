// Builds Tullus: Duality Chapter I ("The Town That Wasn't") + world skeleton.
// Usage: node build_chapter1.js <sourceDataDir> <targetDataDir>
// Reads every file from the source (a pristine backup) and writes the result into the target,
// so running it again always starts from the same baseline.
"use strict";
const fs = require("fs");
const path = require("path");
const SRC = process.argv[2];
const DST = process.argv[3];
if (!SRC || !DST) throw new Error("usage: node build_chapter1.js <src data> <dst data>");

const cache = {};
const rd = (f) => (cache[f] ??= JSON.parse(fs.readFileSync(path.join(SRC, f), "utf8")));
const mapFile = (id) => "Map" + String(id).padStart(3, "0") + ".json";
const map = (id) => rd(mapFile(id));
const clone = (o) => JSON.parse(JSON.stringify(o));
const out = {};
const save = (f, data) => (out[f] = data);
const log = (...a) => console.log(...a);

// ---------------------------------------------------------------- ids
const SW = {
  prologue: 41, briefed: 42, innNight: 43, innMorning: 44, campFight: 45, campTraveller: 46,
  vision: 47, fracture: 48, metUri: 49, ghostWalk: 50, townShift: 51, ruinsOpen: 52,
  beastDead: 53, paid: 54, past: 55, ch1Done: 56, ch2Open: 57,
  agAsked: 58, agCrystal: 59, agDone: 60, campBlip: 61,
  evieJoined: 62, lanceJoined: 63, tavJoined: 64,
};
const SW_NAMES = {
  41: "Ch1 Prologue done", 42: "Ch1 Guild briefing done", 43: "Ch1 Inn night", 44: "Ch1 Inn morning",
  45: "Ch1 Camp fight won", 46: "Ch1 Camp traveller found", 47: "Ch1 Watchtower vision", 48: "Ch1 Weather fracture",
  49: "Ch1 Met Uri", 50: "Ch1 Ghost walker visible", 51: "Ch1 Town shift seen", 52: "Ch1 Ruins open",
  53: "Ch1 Time Beast defeated", 54: "Ch1 Uri paid", 55: "Ch1 100 years earlier", 56: "Ch1 Complete",
  57: "Ch2 Unlocked (skeleton gates)",
  58: "Side: Agatha asked for crystal", 59: "Side: Crystal of Darkness taken", 60: "Side: Agatha defeated",
  61: "FX: camp burning blip (temp)",
  62: "Party: Evie joined", 63: "Party: Lance joined", 64: "Party: Tav joined",
};
const VAR = { clues: 41, tmpX: 42, tmpY: 43 };
const VAR_NAMES = { 41: "Ch1 Residents questioned", 42: "tmp X", 43: "tmp Y" };
const CE = { briefing: 11, fracture: 12, clue: 13 };
const ENEMY_TB = 14, TROOP_TB = 17, ITEM_SKULL = 31;
const NEW = { innF1: 71, innF2: 72, houseW: 73, tower: 74, monastery: 75, houseE: 76, wellB1: 77, wellB2: 78 };

// ---------------------------------------------------------------- safety: ids must be unused
(function checkFree() {
  const used = { sw: new Set(), v: new Set() };
  const scan = (list) => {
    for (const c of list || []) {
      if (c.code === 121) for (let i = c.parameters[0]; i <= c.parameters[1]; i++) used.sw.add(i);
      if (c.code === 122) for (let i = c.parameters[0]; i <= c.parameters[1]; i++) used.v.add(i);
      if (c.code === 111 && c.parameters[0] === 0) used.sw.add(c.parameters[1]);
      if (c.code === 111 && c.parameters[0] === 1) used.v.add(c.parameters[1]);
    }
  };
  const scanPage = (p) => {
    const k = p.conditions;
    if (k.switch1Valid) used.sw.add(k.switch1Id);
    if (k.switch2Valid) used.sw.add(k.switch2Id);
    if (k.variableValid) used.v.add(k.variableId);
    scan(p.list);
  };
  for (const f of fs.readdirSync(SRC)) {
    if (/^Map\d{3}\.json$/.test(f)) for (const e of rd(f).events) if (e) e.pages.forEach(scanPage);
  }
  for (const c of rd("CommonEvents.json")) if (c) { scan(c.list); if (c.trigger) used.sw.add(c.switchId); }
  for (const t of rd("Troops.json")) if (t) for (const p of t.pages) scan(p.list);
  const sys = rd("System.json");
  for (const id of Object.keys(SW_NAMES).map(Number)) {
    if (used.sw.has(id) || sys.switches[id]) throw new Error("switch " + id + " already used");
  }
  for (const id of Object.keys(VAR_NAMES).map(Number)) {
    if (used.v.has(id) || sys.variables[id]) throw new Error("variable " + id + " already used");
  }
  const ces = rd("CommonEvents.json");
  for (const id of Object.values(CE)) if (ces[id].name || ces[id].list.length > 1) throw new Error("common event " + id + " in use");
  if (rd("Enemies.json")[ENEMY_TB].name) throw new Error("enemy slot used");
  if (rd("Troops.json")[TROOP_TB].members.length) throw new Error("troop slot used");
  if (rd("Items.json")[ITEM_SKULL]) throw new Error("item slot used");
  for (const id of Object.values(NEW)) if (fs.existsSync(path.join(SRC, mapFile(id)))) throw new Error("map " + id + " exists");
})();

// ---------------------------------------------------------------- command builders
const C = (code, parameters = [], indent = 0) => ({ code, indent, parameters });
const shift = (cmds, n) => cmds.map((c) => ({ ...c, indent: c.indent + n }));
const HERO = ["Actor1", 2, "\\N[1]"];
const GM = ["gm", 0, "Guildmaster"];
const URI = ["People2", 0, "Uri"];
// say(speaker, ...lines). speaker = [face, index, name] or null (narration)
const visible = (s) => s.replace(/\\[A-Za-z]+\[[^\]]*\]/g, "").replace(/\\[{}.|!<>^$G]/g, "");
function wrapLines(lines, max) {
  // if any line is too long, reflow the whole message as one paragraph
  if (lines.some((l) => visible(l).length > max)) lines = [lines.filter(Boolean).join(" ")];
  const outLines = [];
  for (const l of lines) {
    if (visible(l).length <= max) { outLines.push(l); continue; }
    let cur = "";
    for (const w of l.split(" ")) {
      const next = cur ? cur + " " + w : w;
      if (visible(next).length > max && cur) { outLines.push(cur); cur = w; } else cur = next;
    }
    if (cur) outLines.push(cur);
  }
  return outLines;
}
function say(sp, ...rawLines) {
  const [face, idx, name] = sp || ["", 0, ""];
  const lines = wrapLines(rawLines, face ? 36 : 54);
  const res = [];
  for (let i = 0; i < lines.length; i += 4) {
    res.push(C(101, [face, idx, 0, 2, name]));
    for (const l of lines.slice(i, i + 4)) res.push(C(401, [l]));
  }
  return res;
}
const narr = (...lines) => say(null, ...lines);
const dim = (...lines) => [C(101, ["", 0, 1, 1, ""]), ...lines.map((l) => C(401, [l]))];
function choice(opts, branches, cancel = -1) {
  const res = [C(102, [opts, cancel, 0, 2, 0])];
  opts.forEach((o, i) => {
    res.push(C(402, [i, o]));
    res.push(...shift(branches[i] || [], 1));
    res.push(C(0, [], 1));
  });
  res.push(C(404, []));
  return res;
}
function ifSw(id, on, then, els) {
  const res = [C(111, [0, id, on ? 0 : 1]), ...shift(then, 1), C(0, [], 1)];
  if (els) res.push(C(411, []), ...shift(els, 1), C(0, [], 1));
  res.push(C(412, []));
  return res;
}
function ifVarGe(id, val, then) {
  return [C(111, [1, id, 0, val, 1]), ...shift(then, 1), C(0, [], 1), C(412, [])];
}
const sw = (id, on = true) => C(121, [id, id, on ? 0 : 1]);
const self = (ch = "A", on = true) => C(123, [ch, on ? 0 : 1]);
const addVar = (id, n) => C(122, [id, id, 1, 0, n]);
const transfer = (m, x, y, dir = 2, fade = 0) => C(201, [0, m, x, y, dir, fade]);
const wait = (f) => C(230, [f]);
const fadeOut = () => C(221, []);
const fadeIn = () => C(222, []);
const tint = (tone, f = 60, w = true) => C(223, [tone, f, w]);
const flash = (col = [255, 255, 255, 170], f = 30, w = true) => C(224, [col, f, w]);
const shake = (p = 5, s = 5, f = 30, w = true) => C(225, [p, s, f, w]);
const weather = (type, power = 5, f = 30, w = false) => C(236, [type, power, f, w]);
const audio = (name, volume = 90, pitch = 100) => ({ name, volume, pitch, pan: 0 });
const se = (name, v = 90, p = 100) => C(250, [audio(name, v, p)]);
const bgm = (name, v = 90) => C(241, [audio(name, v)]);
const fadeBgm = (s = 2) => C(242, [s]);
const bgs = (name, v = 80) => C(245, [audio(name, v)]);
const fadeBgs = (s = 2) => C(246, [s]);
const balloon = (who, id, w = true) => C(213, [who, id, w]);
const transparent = (on) => C(211, [on ? 0 : 1]);
const scroll = (dir, dist, speed = 3) => C(204, [dir, dist, speed, true]);
const gold = (n) => C(125, [0, 0, n]);
const item = (id, n) => C(126, [id, n >= 0 ? 0 : 1, 0, Math.abs(n)]);
const battle = (troop) => C(301, [0, troop, false, false]);
const erase = () => C(214, []);
const callCE = (id) => C(117, [id]);
const achieve = (id) => C(357, ["PKD_SimpleAchievements", "UnlockAchievement", "Unlock achievement", { achievementId: id }]);
// --- recruitable companions (actors 2-4). They join at the leader's current level, fully healed.
const EVIE = ["Actor1", 5, "Evie"], LANCE = ["Actor1", 6, "Lance"], TAV = ["SF_Actor3", 5, "Tav"];
const joinParty = (actorId, name, swId) => [
  C(129, [actorId, 0, false]),
  C(355, [`$gameActors.actor(${actorId}).changeLevel($gameParty.leader().level, false)`]),
  C(314, [0, actorId]), sw(swId), se("Item3"),
  ...narr(`\\C[3]${name}\\C[0] joined the party!`),
];
// move route. who: -1 player, 0 this event, n event id. moves: [code, ...params]
function route(who, moves, { wait = true, skippable = true } = {}) {
  const list = moves.map(([code, ...parameters]) => ({ code, parameters, indent: null }));
  const res = [C(205, [who, { list: [...list, { code: 0, parameters: [] }], repeat: false, skippable, wait }])];
  for (const m of list) res.push(C(505, [m]));
  return res;
}
const M = { down: [1], left: [2], right: [3], up: [4], tDown: [16], tLeft: [17], tRight: [18], tUp: [19], toward: [25], away: [26], throughOn: [37], throughOff: [38], invis: [39], vis: [40], wait: (f) => [15, f], speed: (n) => [29, n], image: (n, i) => [41, n, i] };
const TONE = {
  normal: [0, 0, 0, 0], winter: [-40, -20, 34, 60], sepia: [34, 0, -34, 170], decay: [-30, -40, -50, 140],
  night: [-68, -68, 0, 68], ruins: [-60, -60, -60, 200], white: [255, 255, 255, 0], autumn: [50, 10, -40, 40],
  summer: [30, 20, -10, 0], evening: [20, -20, -40, 30], green: [-30, 20, -30, 40], dark: [-90, -90, -90, 60],
  ghost: [10, 0, -20, 230], red: [68, -34, -34, 60],
};

// ---------------------------------------------------------------- event builders
function page({ cond = {}, img = null, dir = 2, fix = false, trig = "action", pri = "same", through = false, walk = true, step = false, move = 0, list = [] } = {}) {
  const k = { actorId: 1, actorValid: false, itemId: 1, itemValid: false, selfSwitchCh: "A", selfSwitchValid: false, switch1Id: 1, switch1Valid: false, switch2Id: 1, switch2Valid: false, variableId: 1, variableValid: false, variableValue: 0 };
  if (cond.sw) Object.assign(k, { switch1Id: cond.sw, switch1Valid: true });
  if (cond.sw2) Object.assign(k, { switch2Id: cond.sw2, switch2Valid: true });
  if (cond.self) Object.assign(k, { selfSwitchCh: cond.self, selfSwitchValid: true });
  if (cond.v) Object.assign(k, { variableId: cond.v[0], variableValue: cond.v[1], variableValid: true });
  const trigger = { action: 0, touch: 1, eventTouch: 2, auto: 3, parallel: 4 }[trig];
  const priorityType = { below: 0, same: 1, above: 2 }[pri];
  const [characterName, characterIndex] = img || ["", 0];
  return {
    conditions: k, directionFix: fix,
    image: { tileId: 0, characterName, direction: dir, pattern: 1, characterIndex },
    list: [...list, C(0)], moveFrequency: 3,
    moveRoute: { list: [{ code: 0, parameters: [] }], repeat: true, skippable: false, wait: false },
    moveSpeed: 3, moveType: move, priorityType, stepAnime: step, through, trigger, walkAnime: walk,
  };
}
const emptyPage = (cond) => page({ cond, trig: "action", pri: "below" });

const tilesets = rd("Tilesets.json");
// Leaf hedge tops (A4 kind 113 on the Outside sheet) are a solid border: block every direction so the
// player can't walk across them. Done before any placement so NPCs/clutter avoid them too.
for (const ts of tilesets) if (ts && ts.tilesetNames[3] === "Outside_A4")
  for (let t = 2048 + 113 * 48; t < 2048 + 114 * 48; t++) ts.flags[t] |= 0x0f;
save("Tilesets.json", tilesets);
function passable(m, x, y) {
  if (x < 0 || y < 0 || x >= m.width || y >= m.height) return false;
  const flags = tilesets[m.tilesetId].flags;
  for (let z = 3; z >= 0; z--) {
    const t = m.data[(z * m.height + y) * m.width + x];
    if (!t) continue;
    const f = flags[t];
    if (f & 0x10) continue;
    return (f & 0x0f) !== 0x0f;
  }
  return false;
}
const occupied = (m, x, y) => m.events.some((e) => e && e.x === x && e.y === y);
// nearest free walkable tile to (x,y)
function spot(m, x, y, label) {
  for (let r = 0; r < 12; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = x + dx, ny = y + dy;
        if (passable(m, nx, ny) && !occupied(m, nx, ny)) {
          if (r) log(`  [spot] ${label || ""} (${x},${y}) -> (${nx},${ny})`);
          return [nx, ny];
        }
      }
  throw new Error("no free tile near " + x + "," + y + " " + label);
}
// any free tile (walkable or not) for invisible controller events
function freeTile(m, x = 0, y = 0) {
  for (let yy = y; yy < m.height; yy++) for (let xx = x; xx < m.width; xx++) if (!occupied(m, xx, yy)) return [xx, yy];
  throw new Error("map full");
}
function addEvent(m, name, [x, y], pages) {
  let id = m.events.length;
  for (let i = 1; i < m.events.length; i++) if (!m.events[i]) { id = i; break; }
  m.events[id] = { id, name, note: "", pages, x, y };
  return id;
}
function setEvent(m, id, patch) {
  const e = m.events[id];
  if (!e) throw new Error("missing event " + id);
  Object.assign(e, patch);
  return e;
}
const removeEvent = (m, id) => { m.events[id] = null; };
// repoint every Transfer Player command in an event
function retarget(m, id, mapId, x, y, dir = 2) {
  for (const p of m.events[id].pages) for (const c of p.list) if (c.code === 201) c.parameters = [0, mapId, x, y, dir, 0];
}
function bgmOf(m, name) { m.autoplayBgm = true; m.bgm = audio(name); }
function bgsOf(m, name) { m.autoplayBgs = true; m.bgs = audio(name, 60); }
function encounters(m, troops, step = 30) { m.encounterList = troops.map((t) => ({ regionSet: [], troopId: t, weight: 10 })); m.encounterStep = step; }
const gateMsg = (who, lines, pushMove) => [...say(who, ...lines), ...route(-1, [pushMove])];
const later = (where) => narr("The way " + where + " is closed for now.", "\\C[8](This opens in a later chapter.)\\C[0]");

// ================================================================= DATABASE
// --- switches / variables names
const sys = clone(rd("System.json"));
for (const [id, n] of Object.entries(SW_NAMES)) sys.switches[id] = n;
for (const [id, n] of Object.entries(VAR_NAMES)) sys.variables[id] = n;
sys.startMapId = NEW.tower; sys.startX = 12; sys.startY = 20;
save("System.json", sys);

// --- key item
const items = clone(rd("Items.json"));
items[ITEM_SKULL] = { ...clone(items[2]), id: ITEM_SKULL, name: "Time Beast's Skull", iconIndex: 210, description: "The skull of the creature beneath the town.\nIt is still faintly warm.", price: 0, consumable: false, itypeId: 2, effects: [], occasion: 3, scope: 0 };
save("Items.json", items);

// --- animations: small on-tile variants of stock effects (stock ones are screen-sized)
const anims = clone(rd("Animations.json"));
const ANIM = {};
function smallAnim(baseId, name, scale, sound) {
  const id = anims.length;
  anims[id] = { ...clone(anims[baseId]), id, name, displayType: 0, scale, offsetX: 0, offsetY: -24, alignBottom: false,
    soundTimings: sound ? [{ frame: 0, se: audio(sound[0], sound[1], sound[2]) }] : [] };
  return id;
}
ANIM.flashSmall = smallAnim(40, "Flash (small, on tile)", 35, ["Flash2", 70, 130]);
save("Animations.json", anims);

// --- Time Beast enemy (based on Hi_monster so hit-rate traits are right)
const enemies = clone(rd("Enemies.json"));
enemies[ENEMY_TB] = {
  ...clone(enemies[5]), id: ENEMY_TB, name: "Time Beast", battlerName: "Hakutaku", battlerHue: 0,
  params: [700, 60, 34, 16, 30, 20, 28, 30], exp: 300, gold: 0, dropItems: [{ kind: 0, dataId: 1, denominator: 1 }, { kind: 0, dataId: 1, denominator: 1 }, { kind: 0, dataId: 1, denominator: 1 }],
  actions: [{ conditionParam1: 0, conditionParam2: 0, conditionType: 0, rating: 5, skillId: 1 }],
};
save("Enemies.json", enemies);

// --- Time Beast troop with three phases
const troops = clone(rd("Troops.json"));
const tpage = (cond, list, span = 0) => ({
  conditions: { actorHp: 50, actorId: 1, actorValid: false, enemyHp: 50, enemyIndex: 0, enemyValid: false, switchId: 1, switchValid: false, turnA: 0, turnB: 0, turnEnding: false, turnValid: false, ...cond },
  list: [...list, C(0)], span,
});
troops[TROOP_TB] = {
  id: TROOP_TB, name: "Time Beast",
  members: [{ enemyId: ENEMY_TB, x: 408, y: 300, hidden: false }],
  pages: [
    tpage({}, []),
    tpage({ enemyValid: true, enemyHp: 66 }, [
      se("Magic3"), flash([120, 180, 255, 200], 20), ...narr("PHASE II", "The arena shifts through time."),
      tint([-40, -20, 60, 60], 20), ...narr("Ice covers the ground."),
      tint(TONE.red, 20), ...narr("Then fire."), tint(TONE.green, 20), ...narr("Then vegetation."),
      tint(TONE.ruins, 20), ...narr("Then bare stone."), tint(TONE.normal, 30),
    ]),
    tpage({ enemyValid: true, enemyHp: 33 }, [
      fadeBgm(1), flash([255, 255, 255, 120], 30),
      ...narr("PHASE III", "You see brief versions of yourself", "fighting throughout the arena."),
      ...say(["", 0, "???"], "\\C[8]Again...\\C[0]"), ...say(["", 0, "???"], "\\C[8]Again...\\C[0]"), ...say(["", 0, "???"], "\\C[8]Again...\\C[0]"),
      ...say(HERO, "...Have I done this before?"), C(132, [audio("RPGM-FantasyResource02")]), bgm("RPGM-FantasyResource02"), // phase III theme
    ]),
    tpage({ enemyValid: true, enemyHp: 12 }, [
      ...narr("The beast weakens. The temporal sphere", "begins collapsing."),
      ...say(["People2", 0, "Uri (distant)"], "Finish it!"),
    ]),
  ],
};
save("Troops.json", troops);

// --- common events
const ces = clone(rd("CommonEvents.json"));
const ce = (id, name, list) => (ces[id] = { id, list: [...list, C(0)], name, switchId: 1, trigger: 0 });
ce(CE.briefing, "Ch1 Guild Briefing", [
  ...say(GM, "There you are."),
  ...say(HERO, "You were expecting me?"),
  ...say(GM, "Of course. Come. We have much to discuss."),
  ...route(-1, [M.up, M.up, M.tUp]),
  ...say(GM, "You've been travelling for some time now."),
  ...say(HERO, "I arrived yesterday."),
  ...narr("The Guildmaster hesitates."),
  ...say(GM, "Have you?"), wait(40), ...say(GM, "Never mind."),
  se("Book1"), ...narr("He opens a map."),
  ...say(GM, "A town east of here has requested", "assistance. According to its residents,", "time itself has begun behaving strangely."),
  ...say(GM, "Days disappear. Seasons change overnight.", "People remember events that haven't", "happened."),
  ...say(HERO, "And they think something is causing it?"),
  ...say(GM, "Their elder believes something beneath", "the town is responsible."),
  se("Book2"), ...narr("The Guildmaster closes the map."),
  ...say(GM, "His name is Uri. He specifically", "requested an adventurer."),
  ...say(HERO, "Why me?"),
  ...say(GM, "Because you're capable."), wait(40), ...say(GM, "...and because you were expected."),
  ...choice(["Expected by whom?", "I'll take the job.", "What aren't you telling me?"], [
    say(GM, "You'll have to ask Uri."),
    say(GM, "Good."),
    say(GM, "Nothing you need to concern yourself with."),
  ]),
  ...narr("The Guildmaster gestures toward the door."),
  ...say(GM, "Find the source of the disturbance."),
  ...say(GM, "And if something is responsible..."),
  ...narr("He looks toward the Guild emblem."),
  ...say(GM, "...put an end to it."),
  ...say(GM, "Take these for the road."), item(7, 3), se("Item3"), ...narr("Received \\C[3]3 Potions\\C[0]!"),
  ...narr("\\C[6]Head east from the Guild Hall toward\\C[0]", "\\C[6]Uri's town.\\C[0]"),
  sw(SW.briefed),
]);
ce(CE.fracture, "Ch1 Weather Fracture", ifSw(SW.fracture, false, [
  ...narr("Near the town, the distortions intensify."),
  bgs("Rain1"), weather("rain", 6, 20, false), wait(70), ...narr("Rain begins suddenly."),
  fadeBgs(1), weather("none", 0, 10, false), wait(30), ...narr("Then stops."),
  tint(TONE.winter, 20), weather("snow", 7, 20, false), wait(70), ...narr("Snow falls."),
  weather("none", 0, 10, false), tint(TONE.autumn, 30), wait(40), ...narr("Then autumn leaves."),
  tint(TONE.summer, 30), wait(40), ...narr("Then bright summer sun."),
  tint(TONE.normal, 40), ...narr("Everything returns to normal."),
  ...narr("A nearby farmer continues walking."),
  ...say(HERO, "Did you see that?"),
  ...say(["People1", 6, "Farmer"], "See what?"),
  ...narr("You look toward the town.", "It is now close."),
  sw(SW.fracture),
]));
ce(CE.clue, "Ch1 Town Shift Check", ifVarGe(VAR.clues, 3, ifSw(SW.townShift, false, [
  wait(30), fadeBgm(2), fadeBgs(2), wait(60),
  ...narr("Suddenly, all sound disappears."),
  tint(TONE.ghost, 90), shake(2, 3, 40),
  ...narr("The town changes.", "Buildings become older. Some vanish.", "The roads change."),
  ...narr("People unfamiliar to you walk through", "the streets."),
  C(122, [VAR.tmpX, VAR.tmpX, 0, 3, 5, -1, 0]), C(122, [VAR.tmpX, VAR.tmpX, 2, 0, 3]),
  C(122, [VAR.tmpY, VAR.tmpY, 0, 3, 5, -1, 1]),
  sw(SW.ghostWalk), wait(2),
  // event id of the ghost walker is patched in below (placeholder 0)
  C(203, [0, 1, VAR.tmpX, VAR.tmpY, 6]),
  ...route(0, [M.throughOn, M.speed(3), M.right, M.right, M.right, M.right, M.right, M.right, M.invis]),
  ...narr("One woman passes directly through you."),
  sw(SW.ghostWalk, false),
  flash([255, 255, 255, 200], 30), tint(TONE.normal, 30), bgm("Town8"),
  ...narr("Then— everything returns."),
  ...narr("The residents continue their lives as", "if nothing happened."),
  ...say(HERO, "...I need to tell Uri."),
  ...narr("\\C[6]Go to the Town Hall in the north.\\C[0]"),
  sw(SW.townShift),
])));
save("CommonEvents.json", ces);

// ================================================================= MAPS
const infos = clone(rd("MapInfos.json"));
let order = Math.max(...infos.filter(Boolean).map((i) => i.order));
function newMap(id, name, parentId, fromId, displayName) {
  const m = clone(map(fromId));
  m.displayName = displayName;
  infos[id] = { id, expanded: false, name, order: ++order, parentId, scrollX: 800, scrollY: 600 };
  return m;
}
const rename = (id, name) => (infos[id].name = name);
// grow a map downward to at least the screen height (13) by repeating its bottom row, so it never shows black bars;
// existing coordinates (events, transfers) are unaffected
function padBottom(m, minH = 13) {
  const add = minH - m.height; if (add <= 0) return m;
  const W = m.width, H = m.height, nd = [];
  for (let z = 0; z < 6; z++) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) nd.push(m.data[(z * H + y) * W + x]);
    for (let k = 0; k < add; k++) for (let x = 0; x < W; x++) nd.push(z < 4 ? m.data[(z * H + H - 1) * W + x] : 0);
  }
  // the old bottom row and the new rows become "fully surrounded" autotile shapes (shape 0), so no edge seams
  const inner = (t) => (t >= 2048 ? t - ((t - 2048) % 48) : t);
  for (let z = 0; z < 4; z++) for (let y = H - 1; y < H + add; y++) for (let x = 0; x < W; x++) {
    const i = (z * (H + add) + y) * W + x; nd[i] = inner(nd[i]);
  }
  m.data = nd; m.height = H + add; return m;
}
// keep a map's events/settings but replace its tiles + size with a hand-painted template from tools/maps/
function fromTemplate(id, file) {
  const m = clone(map(id));
  const t = JSON.parse(fs.readFileSync(path.join(__dirname, "maps", file), "utf8"));
  Object.assign(m, { width: t.width, height: t.height, data: t.data, tilesetId: t.tilesetId });
  return m;
}

// ---------------------------------------------------------------- 74 Tower Tullus (prologue altar + finale stub)
const tower = newMap(NEW.tower, "Tower Tullus - Altar of Certitude", 63, 58, "");
for (const id of [1, 2, 3]) { retarget(tower, id, 63, 0, 0); tower.events[id].y = 15; tower.events[id].pages[0].trigger = 1; } // dest patched later
tower.events[1].pages[0].trigger = 1;
const light = addEvent(tower, "Light of Certitude", spot(tower, 12, 17, "light"), [
  page({ img: ["!Other2", 5], dir: 2, fix: true, step: true, list: [
    ...narr("An immense pillar of white light.", "\\C[8][Placeholder] The Light of Certitude.\\C[0]", "\\C[8]The final choice will happen here.\\C[0]"),
  ] }),
]);
addEvent(tower, "Prologue", freeTile(tower), [
  page({ trig: "auto", pri: "below", list: [
    fadeOut(), transparent(false), bgs("Wind3", 70), wait(60),
    ...dim("Wind rushes through the darkness—", "not natural wind, but something vast", "moving beyond sight."),
    ...dim("A voice speaks:"),
    ...say(["", 0, "???"], "\\C[6]\"The flaw must be fixed.\"\\C[0]"),
    tint(TONE.dark, 0, false), fadeIn(), wait(30),
    ...narr("A faint light appears."),
    ...narr("You stand upon a massive stone altar with", "no memory of arriving there."),
    ...narr("Ahead rises an immense pillar of white", "light stretching beyond the clouds."),
    tint(TONE.normal, 60), se("Saint1"), ...narr("It grows brighter."),
    tint([80, 80, 80, 0], 40), flash([255, 255, 255, 120], 20), ...narr("Brighter."),
    tint([170, 170, 170, 0], 40), flash([255, 255, 255, 200], 30), se("Flash2"), ...narr("Blinding."),
    ...route(-1, [M.tDown]), ...narr("You raise an arm to shield your eyes."),
    tint(TONE.white, 30), fadeBgs(1), wait(60),
    ...dim("", "\\{\\{        TULLUS: DUALITY"), wait(30),
    ...dim("Silence."), se("Crow", 50), ...dim("Then birdsong."),
    fadeOut(), tint(TONE.normal, 0, false), sw(SW.prologue),
    // flyover of Tullus
    transparent(true), transfer(49, 16, 11, 2, 2), wait(10), bgm("Field1", 70), fadeIn(),
    ...narr("Morning in Tullus.", "Mountains, farms, villages, merchants,", "travellers and distant castles."),
    scroll(6, 8, 3),
    ...narr("Tullus appears prosperous and idyllic."),
    bgs("Wind2", 60), tint(TONE.decay, 5), wait(18), tint(TONE.normal, 5), fadeBgs(1),
    ...narr("For half a second, the landscape flickers.", "Fields wither. Buildings decay.", "The sky darkens."),
    ...narr("Then everything is normal again."),
    fadeOut(), fadeBgm(1), transparent(false), transfer(46, 11, 16, 8, 2), wait(10), fadeIn(),
  ] }),
  page({ cond: { sw: SW.prologue }, trig: "action", pri: "below" }),
]);
save(mapFile(NEW.tower), tower);

// ---------------------------------------------------------------- 46 Guild Hall
{
  const m = clone(map(46));
  bgmOf(m, "Town1");
  addEvent(m, "Guild intro", freeTile(m), [
    page({ trig: "auto", pri: "below", list: [
      ...narr("The Adventurer's Guild."),
      ...narr("Adventurers drink, prepare equipment and", "discuss quests."),
      ...narr("\\C[6]Talk to people with the action button.\\C[0]", "\\C[6]The Guildmaster's office is through\\C[0]", "\\C[6]the north door.\\C[0]"),
      self("A"),
    ] }),
    page({ cond: { self: "A" }, trig: "action", pri: "below" }),
  ]);
  // Old adventurer (sits alone)
  setEvent(m, 3, { name: "Old Adventurer", pages: [
    page({ img: ["People3", 4], dir: 2, list: [
      ...say(HERO, "Waiting for someone?"),
      ...say(["People3", 4, "Old Adventurer"], "I was."),
      ...say(HERO, "Who?"),
      ...narr("The man thinks."),
      ...say(["People3", 4, "Old Adventurer"], "...I don't remember."),
    ] }),
  ] });
  // Merchant
  setEvent(m, 8, { name: "Merchant", pages: [
    page({ img: ["People4", 7], dir: 6, list: [
      ...say(["People4", 7, "Merchant"], "If you're heading north, bring something", "warm."),
      ...say(HERO, "It's summer."),
      ...narr("The merchant pauses."),
      ...say(["People4", 7, "Merchant"], "...Right. Of course it is."),
    ] }),
  ] });
  setEvent(m, 12, { pages: [page({ img: ["People1", 6], dir: 6, list: say(["People1", 6, "Adventurer"], "First time here? The Guildmaster's office", "is through the north door.") })] });
  setEvent(m, 11, { pages: [page({ img: ["People4", 6], dir: 4, list: say(["People4", 6, "Adventurer"], "The Guildmaster's been asking after", "someone all morning. Odd, isn't it?") })] });
  // Exit: locked until briefed
  setEvent(m, 7, { name: "Exit to Eastern Road", pages: [
    page({ trig: "touch", pri: "below", list: gateMsg(HERO, ["I should see the Guildmaster first."], M.up) }),
    page({ cond: { sw: SW.briefed }, trig: "touch", pri: "below", list: [transfer(49, 16, 7, 2)] }),
  ] });
  // EV010 shared the Old Adventurer's sprite (People3 #4) -> unused green-cloaked ranger
  for (const p of m.events[10].pages) {
    Object.assign(p.image, { characterName: "Actor2", characterIndex: 5 });
    for (const c of p.list) if (c.code === 101 && c.parameters[0] === "People3") { c.parameters[0] = "Actor2"; c.parameters[1] = 5; }
  }
  // Ambient life: every NPC except the Old Adventurer idles at its spot, wanders for ~5s,
  // walks back home (EventsMoveCore "Move to Home") and turns to its original facing.
  {
    const turn = { 2: 16, 4: 17, 6: 18, 8: 19 };
    let n = 0;
    for (const e of m.events) {
      if (!e || e.id === 3) continue;
      const p = e.pages[0];
      if (!p.image.characterName || p.trigger !== 0) continue;
      const idle = 150 + ((n * 97) % 240); // 2.5-6.5s at home, staggered so they don't move in sync
      const wander = [];
      for (let i = 0; i < 6; i++) wander.push({ code: 9, parameters: [] }, { code: 15, parameters: [12 + (((n + i) * 7) % 20)] });
      Object.assign(p, { moveType: 3, moveFrequency: 5, moveSpeed: 3, walkAnime: true });
      p.moveRoute = { repeat: true, skippable: true, wait: false, list: [
        { code: 15, parameters: [idle] },
        ...wander,
        // ignore other NPCs (not walls/player) while walking home, so neighbours that
        // swapped tiles can't deadlock (see Tullus_QuestUI.js)
        { code: 45, parameters: ["this._tullusGhost = true;"] },
        { code: 45, parameters: ["Move to Home"] },
        { code: 45, parameters: ["this._tullusGhost = false;"] },
        { code: turn[p.image.direction] || 16, parameters: [] },
        { code: 0, parameters: [] },
      ] };
      n++;
    }
    log("  guild hall: " + n + " wandering NPCs");
  }
  save(mapFile(46), m);
}

// ---------------------------------------------------------------- 47 Guild office
{
  const m = clone(map(47));
  setEvent(m, 3, { name: "Guildmaster", pages: [
    page({ img: ["gm", 0], dir: 2, list: [callCE(CE.briefing)] }),
    page({ cond: { sw: SW.briefed }, img: ["gm", 0], dir: 2, list: say(GM, "Uri is waiting. His town lies east,", "past the old watchtower.") }),
  ] });
  // Evie: one of the Guildmaster's recruits, waiting by the desk. Assigned to the hero at the end of the briefing.
  const evie = addEvent(m, "Evie", [6, 5], [
    page({ img: ["Actor1", 5], dir: 2, list: say(EVIE, "The Guildmaster will see you now.") }),
    emptyPage({ sw: SW.evieJoined }),
  ]);
  const brief = ces[CE.briefing].list;
  const at = brief.findIndex((c) => c.code === 401 && c.parameters[0].includes("Head east from the Guild Hall"));
  if (at < 1) throw new Error("briefing hint not found");
  brief.splice(at - 1, 0, ...[
    ...say(GM, "One more thing. You won't be going alone."),
    ...say(GM, "I'm giving you one of my recruits to aid", "you in your quest."),
    ...say(GM, "Evie. Step forward."),
    ...route(evie, [M.down, M.down, M.right, M.tRight]), ...route(-1, [M.tLeft]),
    ...say(EVIE, "Hi! I'm Evie. I'm a cleric, so keep", "yourself in one piece and I'll keep", "patching you up."),
    ...say(EVIE, "I'm excited to fight alongside you!"),
    ...say(GM, "She's sharper than she lets on.", "Look after each other."),
    ...joinParty(2, "Evie", SW.evieJoined),
  ]);
  setEvent(m, 4, { name: "Briefing trigger", x: 8, y: 9, pages: [
    page({ trig: "touch", pri: "below", list: [callCE(CE.briefing)] }),
    page({ cond: { sw: SW.briefed }, trig: "action", pri: "below" }),
  ] });
  save(mapFile(47), m);
}

// ---------------------------------------------------------------- 49 Eastern Road
{
  const m = clone(map(49));
  m.displayName = "The Eastern Road";
  rename(49, "Ch1 Eastern Road");
  bgmOf(m, "Field1"); encounters(m, []); // village around the Guild: no random battles
  retarget(m, 3, 53, 1, 8, 6); retarget(m, 2, 53, 1, 9, 6); // into the redesigned Eastern Road 2
  // The two houses with visible doors are now enterable (bump into the door)
  addEvent(m, "Door: West House", [6, 11], [page({ trig: "touch", pri: "same", list: [se("Open1"), transfer(NEW.houseW, 8, 10, 8)] })]);
  addEvent(m, "Door: Yellow House", [25, 7], [page({ trig: "touch", pri: "same", list: [se("Open1"), transfer(NEW.houseE, 8, 10, 8)] })]);
  addEvent(m, "Travelling Merchant", spot(m, 21, 13, "merchant"), [page({ img: ["People2", 4], dir: 4, list: say(["People2", 4, "Travelling Merchant"], "Heading east? Good roads, mostly.", "Mind the critters past the bridge.") })]);
  addEvent(m, "Farmer", spot(m, 18, 16, "farmer49"), [page({ img: ["People1", 6], dir: 2, move: 1, list: say(["People1", 6, "Farmer"], "Fine harvest this year. Same as last year.", "Same as the year before, come to think.") })]);
  addEvent(m, "Adventurer", spot(m, 27, 12, "adv49"), [page({ img: ["People3", 5], dir: 4, list: say(["People3", 5, "Adventurer"], "Off to some distant settlement? Me too.", "Funny. I feel like we've met before.") })]);
  save(mapFile(49), m);
}
// ---------------------------------------------------------------- 53 Eastern Road 2 (hand-painted template: forest road + stream + bridge)
{
  const m = fromTemplate(53, "Map053_template.json");
  rename(53, "Ch1 Eastern Road 2"); bgmOf(m, "Field1"); encounters(m, [1, 3]); m.displayName = "The Eastern Road";
  Object.assign(m.events[3], { x: 0, y: 8 }); Object.assign(m.events[1], { x: 0, y: 9 }); // west -> village
  // the template's upper west exit had two transfers back to back (a flash, then the lower tile): keep only the first
  for (const id of [1, 2, 3, 4]) for (const pg of m.events[id].pages) { let seen = false; pg.list = pg.list.filter((c) => c.code !== 201 || (!seen && (seen = true))); }
  Object.assign(m.events[4], { x: 29, y: 8 }); Object.assign(m.events[2], { x: 29, y: 9 }); // east -> Crossroads
  addEvent(m, "Signpost", [8, 8], [page({ list: narr("East: The Crossroads.", "West: The Adventurer's Guild.") })]);
  save(mapFile(53), m);
}

// ---------------------------------------------------------------- Village houses (copies of the old Saragosa house interiors)
const VILLAGER = (img, name) => [img[0], img[1], name];
{
  const m = newMap(NEW.houseW, "Ch1 Village House (West)", 49, 9, "");
  retarget(m, 2, 49, 6, 12, 2);
  removeEvent(m, 3); removeEvent(m, 4);
  const MOM = VILLAGER(["People4", 5], "Villager"), KID = VILLAGER(["People2", 2], "Boy");
  addEvent(m, "Mother", spot(m, 6, 5, "mom"), [page({ img: ["People4", 5], dir: 2, list: [
    ...say(MOM, "Oh! A visitor. Sorry about the mess."),
    ...say(MOM, "My boy swears he saw the well freeze", "over last night. In the middle of summer."),
    ...say(MOM, "Children and their stories..."),
  ] })]);
  addEvent(m, "Boy", spot(m, 9, 7, "kid"), [page({ img: ["People2", 2], dir: 2, move: 1, list: [
    ...say(KID, "It DID freeze! There was ice and", "everything!"),
    ...say(KID, "And then I blinked and it was gone."),
  ] })]);
  save(mapFile(NEW.houseW), m);
}
{
  const m = newMap(NEW.houseE, "Ch1 Village House (Yellow)", 49, 22, "");
  retarget(m, 2, 49, 25, 8, 2);
  removeEvent(m, 3);
  const OLD = VILLAGER(["People4", 4], "Woodcutter"), GIRL = VILLAGER(["People2", 3], "Woodcutter's Daughter");
  addEvent(m, "Woodcutter", spot(m, 6, 5, "woodcutter"), [page({ img: ["People4", 4], dir: 2, list: [
    ...say(OLD, "Cut a tree east of here this morning."),
    ...say(OLD, "Came back at noon and it was standing", "again. Not a mark on it."),
    ...say(OLD, "Either I'm getting old, or the woods are", "playing tricks."),
  ] })]);
  addEvent(m, "Daughter", spot(m, 10, 6, "daughter"), [page({ img: ["People2", 3], dir: 4, list: [
    ...say(GIRL, "Father's been muttering about that tree", "all day."),
    ...say(GIRL, "If you're travelling east, be careful.", "Travellers say the road feels... longer", "than it used to."),
  ] })]);
  save(mapFile(NEW.houseE), m);
}

// ---------------------------------------------------------------- 54 Crossroads (roadside settlement)
{
  const m = clone(map(54));
  m.displayName = "The Crossroads"; rename(54, "Ch1 Crossroads"); bgmOf(m, "Town3");
  retarget(m, 3, NEW.innF1, 11, 11, 8); // building door -> Crossroads Inn
  retarget(m, 1, 53, 28, 8, 4); retarget(m, 2, 53, 28, 9, 4); // west -> redesigned Eastern Road 2
  for (const id of [4, 5, 6]) {
    const x = m.events[id].x;
    setEvent(m, id, { pages: [
      page({ trig: "touch", pri: "below", list: gateMsg(HERO, ["Night is falling. I should rest at the", "inn before going on."], M.up) }),
      page({ cond: { sw: SW.innMorning }, trig: "touch", pri: "below", list: [transfer(48, x - 1, 1, 2)] }),
    ] });
  }
  addEvent(m, "Snow night", freeTile(m), [
    page({ cond: { sw: SW.innNight }, trig: "auto", pri: "below", list: [
      bgs("Wind1", 60), tint(TONE.winter, 0, false), weather("snow", 8, 0, false), wait(40),
      ...narr("Snow covers the ground."),
      ...narr("The moon hangs above a frozen landscape."),
      ...say(HERO, "...Snow?"),
      fadeOut(), weather("none", 0, 0, false), fadeBgs(1), wait(30),
      ...narr("You return inside."), wait(20),
      tint(TONE.night, 0, false), fadeIn(),
      ...narr("When you open the door again—"),
      flash([255, 255, 255, 100], 20), ...narr("Summer.", "No snow."),
      ...narr("You look back toward your room.", "Nothing seems disturbed."),
      fadeOut(), self("A"), sw(SW.innMorning), tint(TONE.normal, 0, false), wait(40),
      ...dim("The next morning..."),
      transfer(NEW.innF2, 5, 5, 2, 2), wait(10), fadeIn(), // wake in your room - Lance is there
    ] }),
    page({ cond: { sw: SW.innNight, self: "A" }, trig: "action", pri: "below" }),
  ]);
  addEvent(m, "Villager", spot(m, 6, 7, "villager54"), [page({ img: ["People1", 5], dir: 2, list: say(["People1", 5, "Villager"], "The inn's the only place to sleep between", "here and the eastern town.") })]);
  save(mapFile(54), m);
}

// ---------------------------------------------------------------- 71/72 Crossroads Inn
{
  const m = newMap(NEW.innF1, "Ch1 Crossroads Inn 1F", 54, 28, "Crossroads Inn");
  bgmOf(m, "Town3");
  retarget(m, 3, 54, 12, 7, 2);
  retarget(m, 4, NEW.innF2, 3, 9, 2);
  retarget(m, 5, NEW.innF2, 13, 9, 2);
  const KEEP = ["People2", 4, "Innkeeper"];
  setEvent(m, 6, { name: "Innkeeper", pages: [
    page({ img: ["People2", 4], dir: 2, list: [
      ...say(KEEP, "Welcome to the Crossroads Inn."),
      ...say(KEEP, "Night's coming on fast. Stay the night?", "Guild folk sleep free."),
      ...choice(["Stay the night", "Not yet"], [[
        fadeOut(), fadeBgm(1), C(249, [audio("Inn1")]), wait(150),
        tint(TONE.night, 0, false), sw(SW.innNight),
        transfer(NEW.innF2, 5, 5, 2, 2), wait(10), fadeIn(),
        ...narr("Later that night, you wake."), ...narr("The inn is silent."),
        ...narr("\\C[6]Something feels off. Step outside.\\C[0]"),
      ], say(KEEP, "Suit yourself. The road's no place to be", "after dark.")]),
    ] }),
    page({ cond: { sw: SW.innNight }, img: ["People2", 4], dir: 2, list: say(KEEP, "Mm...? Can't sleep? Go on back to bed.") }),
    page({ cond: { sw: SW.innMorning }, img: ["People2", 4], dir: 2, list: say(KEEP, "Safe travels. Head south past the old camp", "and the watchtower.") }),
  ] });
  const TA = ["People1", 4, "Traveller"], TB = ["People2", 6, "Other Traveller"];
  const ta = addEvent(m, "Traveller", spot(m, 8, 7, "travA"), [
    page({ img: ["People1", 4], dir: 6, fix: false, list: [
      ...say(TA, "That eastern town? Wouldn't go there."),
      ...say(HERO, "Why?"),
      ...say(TA, "My brother passed through three days ago."),
      ...say(TB, "Three days? He passed through three", "weeks ago."),
      ...narr("The first man frowns."),
      ...say(TA, "No. Three days."),
      ...say(TB, "I was here when he returned."),
      ...say(TA, "Returned?"),
      ...narr("The room goes quiet.", "Neither man understands why they remember", "events differently."),
      ...say(KEEP, "Road does strange things to tired men."),
      self("A"),
    ] }),
    page({ cond: { self: "A" }, img: ["People1", 4], dir: 6, list: say(TA, "Three days. I'm sure of it.") }),
  ]);
  addEvent(m, "Other Traveller", spot(m, 10, 7, "travB"), [page({ img: ["People2", 6], dir: 4, list: say(TB, "Three weeks. Ask anyone.") })]);
  addEvent(m, "Morning", freeTile(m), [
    page({ cond: { sw: SW.innMorning }, trig: "auto", pri: "below", list: [
      ...say(HERO, "Did it snow last night?"),
      ...say(KEEP, "Snow?"), se("Laugh", 60), ...narr("He laughs."), ...say(KEEP, "In summer?"),
      ...narr("You look outside.", "The road is dry."),
      bgm("Town3"), self("A"),
    ] }),
    page({ cond: { sw: SW.innMorning, self: "A" }, trig: "action", pri: "below" }),
  ]);
  void ta;
  save(mapFile(NEW.innF1), m);
  const m2 = newMap(NEW.innF2, "Ch1 Crossroads Inn 2F", 54, 30, "Crossroads Inn");
  retarget(m2, 3, NEW.innF1, 8, 9, 2);
  retarget(m2, 4, NEW.innF1, 14, 9, 2);
  // Lance: in your room when you wake on the morning after the snow; joins the party
  addEvent(m2, "Lance", [5, 7], [
    page({ trig: "action", pri: "below" }),
    page({ cond: { sw: SW.innMorning }, img: ["Actor1", 6], dir: 8, trig: "auto", list: [
      wait(20), balloon(-1, 1),
      ...say(LANCE, "Morning. Easy - I'm not a thief."),
      ...say(LANCE, "The innkeeper put me in here last night.", "Every other room was taken."),
      ...say(HERO, "I didn't see anyone come in."),
      ...say(LANCE, "Strange. I'd have sworn I was here first."),
      ...narr("He frowns, as if trying to remember."),
      ...say(LANCE, "Never mind. The name's Lance."),
      ...say(LANCE, "I've been watching that road east for", "days. Folk go in. Few come back the same."),
      ...say(HERO, "The Guild sent me to find out why."),
      ...say(LANCE, "Then you'll want a shield beside you."),
      ...say(LANCE, "I'm a knight without a lord. I'll take", "a cause instead. Yours will do."),
      ...joinParty(3, "Lance", SW.lanceJoined),
    ] }),
    emptyPage({ sw: SW.lanceJoined }),
  ]);
  save(mapFile(NEW.innF2), m2);
}

// ---------------------------------------------------------------- 48 Abandoned camp
{
  const m = fromTemplate(48, "Map048_template.json"); // hand-painted camp clearing
  for (const id of [1, 2, 3]) Object.assign(m.events[id], { x: m.events[id].x + 7, y: 0 });
  for (const id of [4, 5, 6]) Object.assign(m.events[id], { x: m.events[id].x + 7, y: 16 });
  m.displayName = "Abandoned Camp"; rename(48, "Ch1 Abandoned Camp"); bgsOf(m, "Fire1");
  for (const id of [4, 5, 6]) {
    const x = m.events[id].x;
    setEvent(m, id, { pages: [
      page({ trig: "touch", pri: "below", list: gateMsg(HERO, ["Something happened here. I should search", "the camp first."], M.up) }),
      page({ cond: { sw: SW.campTraveller }, trig: "touch", pri: "below", list: [transfer(55, x - 8, 1, 2)] }),
    ] });
  }
  addEvent(m, "Campfire", [4, 8], [page({ img: ["!Flame", 3], dir: 4, fix: true, step: true, list: narr("The fire still burns. Someone was here", "moments ago.") })]);
  addEvent(m, "Camp arrival", freeTile(m, 5, 0), [
    page({ trig: "auto", pri: "below", list: [
      ...narr("You discover an abandoned campsite."),
      ...narr("Food is still warm.", "A fire burns."),
      // time blip: for a heartbeat the camp is seen burning
      wait(20), se("Fire2", 100), se("Explosion1", 60), sw(SW.campBlip), tint([68, -10, -68, 30], 1, false),
      flash([255, 140, 40, 200], 14, false), shake(3, 6, 18, false), wait(20),
      sw(SW.campBlip, false), tint(TONE.normal, 1, false), wait(30),
      ...narr("For a heartbeat, the whole camp was ablaze."),
      ...say(HERO, "...What was that?"),
      ...narr("Now there is only the small campfire."),
      ...narr("No travellers are nearby."),
      ...narr("Something lies open beside the fire."), self("A"),
    ] }),
    page({ cond: { self: "A" }, trig: "action", pri: "below" }),
  ]);
  // invisible marker on the traveller's tile, used as the anchor for the "appears" flash
  const appearMark = addEvent(m, "Traveller appear marker", [16, 10], [page({ trig: "action", pri: "below", through: true })]);
  addEvent(m, "Journal", [5, 9], [
    page({ img: ["!$Journal", 0], fix: true, step: true, pri: "same", list: [
      se("Book1"), ...narr("You find a journal by the fire.", "Its final entry reads:"),
      ...narr("\\C[6]\"We reached the town tomorrow.\"\\C[0]"),
      se("Book2"), ...narr("You turn the page."), wait(30), ...narr("Nothing."),
      se("Growl"), shake(3, 6, 20), balloon(-1, 1),
      ...narr("A sound comes from the nearby woods!"),
      battle(1),
      wait(20), C(212, [appearMark, ANIM.flashSmall, false]), wait(16), sw(SW.campFight), self("A"), achieve("ch1_camp"), wait(30),
      ...narr("Someone is hiding beneath an", "overturned wagon."),
    ] }),
    page({ cond: { self: "A" }, img: ["!$Journal", 0], fix: true, pri: "same", list: narr("\\C[6]\"We reached the town tomorrow.\"\\C[0]") }),
  ]);
  // burning-camp overlay for the time blip: hidden fire/smoke sprites, shown only while campBlip is on
  const FIRE = [[4, 2, 2], [6, 2, 8], [5, 3, 4], [4, 4, 6], [13, 2, 8], [15, 2, 2], [14, 3, 6], [15, 4, 4],
    [15, 9, 2], [17, 9, 8], [17, 10, 4], [2, 9, 6], [3, 10, 2], [3, 5, 8], [7, 6, 4], [18, 5, 2], [13, 7, 6], [7, 9, 8], [12, 11, 4]];
  FIRE.forEach(([x, y, d], i) => addEvent(m, "Blip fire " + (i + 1), [x, y], [
    page({ trig: "action", pri: "below", through: true }),
    page({ cond: { sw: SW.campBlip }, img: ["!Flame", 4], dir: d, fix: true, step: true, pri: "above", through: true }),
  ]));
  for (const [x, y] of [[5, 1], [14, 1]]) addEvent(m, "Blip smoke", [x, y], [
    page({ trig: "action", pri: "below", through: true }),
    page({ cond: { sw: SW.campBlip }, img: ["!Flame", 3], dir: 6, fix: true, step: true, pri: "above", through: true }),
  ]);
  // Tav: the adventurer who lost her party when time slipped. Joins to find them.
  const TAV_Q = ["SF_Actor3", 5, "Adventurer"];
  addEvent(m, "Tav", [16, 10], [
    page({ trig: "action", pri: "below" }),
    page({ cond: { sw: SW.campFight }, img: ["SF_Actor3", 5], dir: 2, list: [
      ...say(TAV_Q, "Where are they?"),
      ...say(HERO, "Who?"),
      ...say(TAV_Q, "My party."),
      ...say(HERO, "The camp was empty."),
      ...narr("The adventurer becomes terrified."),
      ...say(TAV_Q, "No."), ...say(TAV_Q, "You don't understand."),
      ...say(TAV_Q, "They were standing right beside me."),
      ...say(TAV_Q, "Then everything changed."),
      ...narr("She points east."),
      ...say(TAV_Q, "That town..."), ...say(TAV_Q, "Something's wrong with it."),
      sw(SW.campTraveller),
      ...say(HERO, "Time's tangled up around here. Seasons,", "days, people. Something is pulling at it."),
      ...say(HERO, "Come with us. We'll get this timestream", "back in order - and find your party."),
      wait(30), ...narr("She wipes her eyes and stands."),
      ...say(TAV, "...I'm Tav. Sorcerer."),
      ...say(TAV, "If they're out there somewhere, in some", "other when... I'm going to find them."),
      ...joinParty(4, "Tav", SW.tavJoined), achieve("ch1_party"),
    ] }),
    emptyPage({ sw: SW.tavJoined }),
  ]);
  save(mapFile(48), m);
}

// ---------------------------------------------------------------- 55 road, 57/56/58 watchtower
{
  const m = padBottom(clone(map(55)));
  m.displayName = "Watchtower Road"; rename(55, "Ch1 Watchtower Road"); bgmOf(m, "Field2"); encounters(m, [1, 3]);
  for (const id of [1, 2, 3]) retarget(m, id, 48, m.events[id].x + 8, 15, 8);
  save(mapFile(55), m);
}
{
  const m = clone(map(57));
  m.displayName = "Old Watchtower"; rename(57, "Ch1 Old Watchtower");
  // back to the road: the gap in the road's top edge is one tile wide (x 27); x 26/28 were dead ends that bounced you back
  for (const id of [1, 2, 3]) retarget(m, id, 55, 27, 0, 0);
  for (const id of [6, 7, 8]) {
    const y = m.events[id].y;
    setEvent(m, id, { pages: [
      page({ trig: "touch", pri: "below", list: gateMsg(HERO, ["From the top of the watchtower I could", "see the road ahead."], M.left) }),
      page({ cond: { sw: SW.vision }, trig: "touch", pri: "below", list: [transfer(59, 0, y - 1, 6)] }),
    ] });
  }
  save(mapFile(57), m);
}
{ const m = clone(map(56)); rename(56, "Ch1 Watchtower Stairs"); for (const id of [3, 4]) for (const c of m.events[id].pages[0].list) if (c.code === 201) c.parameters[3] = 16; removeEvent(m, 5); save(mapFile(56), m); }
{
  const m = clone(map(58));
  m.displayName = "Watchtower Top"; rename(58, "Ch1 Watchtower Top"); bgsOf(m, "Wind1");
  for (const id of [1, 2, 3]) { m.events[id].y = 15; m.events[id].pages[0].trigger = 1; }
  retarget(m, 3, 56, 4, 0, 0); // the stairs are two tiles wide (x 3-4)
  addEvent(m, "Spyglass", spot(m, 16, 15, "spyglass"), [
    page({ img: ["!Other2", 7], dir: 8, fix: true, list: [
      ...narr("An old spyglass is mounted on the parapet.", "From here, the eastern town can finally", "be seen in the distance."),
      ...narr("You look through the spyglass."),
      ...narr("The town appears normal."), wait(20), ...narr("Then—"),
      tint(TONE.winter, 15), weather("snow", 6, 0, false), wait(30), ...narr("Winter."),
      weather("none", 0, 0, false), tint(TONE.summer, 15), wait(30), ...narr("Then summer."),
      flash([255, 255, 255, 120], 15), ...narr("Then the settlement becomes larger."),
      flash([255, 255, 255, 120], 15), ...narr("Then smaller."),
      tint(TONE.ruins, 10), se("Darkness3"), wait(20), ...narr("For an instant, nothing stands there", "except ruins."),
      tint(TONE.normal, 20), ...narr("You lower the spyglass."), ...narr("The town appears normal again."),
      ...narr("You look through it once more."), wait(40), ...narr("Normal."),
      sw(SW.vision), achieve("ch1_vision"), ...narr("\\C[6]Continue east toward the town.\\C[0]"),
    ] }),
    page({ cond: { sw: SW.vision }, img: ["!Other2", 7], dir: 8, fix: true, list: narr("Through the spyglass, the town looks...", "normal.") }),
  ]);
  save(mapFile(58), m);
}

// ---------------------------------------------------------------- 59 Road to the town (child + weather fracture + skeleton gate)
{
  const m = padBottom(clone(map(59)));
  m.displayName = "Road to the Eastern Town"; rename(59, "Ch1 Road to Town"); bgmOf(m, "Field2");
  retarget(m, 4, 14, 24, 47, 8);
  retarget(m, 5, 14, 24, 47, 8);
  // a hundred years earlier the town isn't there: the gate leads to its ruins instead
  for (const id of [4, 5]) m.events[id].pages.push(page({ cond: { sw: SW.ch1Done }, trig: "touch", pri: "below", list: [
    ...narr("Where the town will one day stand,", "there are only ruins."), transfer(10, 12, 1, 2),
  ] }));
  const CH = ["People1", 1, "Child"];
  addEvent(m, "Roadside Child", spot(m, 9, 7, "child59"), [
    page({ img: ["People1", 1], dir: 2, list: [
      ...say(HERO, "Are you lost?"),
      ...say(CH, "No."), ...say(CH, "I'm waiting for my father."),
      ...say(HERO, "When will he be back?"),
      ...narr("The child thinks."), ...say(CH, "Yesterday."),
      ...say(HERO, "Yesterday?"),
      ...narr("The child smiles."), ...say(CH, "He'll come back tomorrow."),
      ...narr("You leave."),
      ...route(-1, [M.throughOn, M.away, [12], [12], M.throughOff]),
      ...route(0, [M.image("", 0), M.throughOn]), wait(30),
      ...route(-1, [M.toward]),
      ...narr("When you look back—", "The child is gone."),
      self("A"),
    ] }),
    page({ cond: { self: "A" }, trig: "action", pri: "below", through: true }),
  ]);
  addEvent(m, "Farmer", spot(m, 18, 9, "farmer59"), [page({ img: ["People1", 6], dir: 4, list: ifSw(SW.fracture, true, say(["People1", 6, "Farmer"], "Fine weather today. Isn't it always?"), say(["People1", 6, "Farmer"], "Town's just ahead. Can't miss it.")) })]);
  for (let y = 0; y < m.height; y++) {
    if (!passable(m, 16, y) || occupied(m, 16, y)) continue;
    addEvent(m, "Fracture", [16, y], [
      page({ trig: "touch", pri: "below", list: [callCE(CE.fracture)] }),
      page({ cond: { sw: SW.fracture }, trig: "action", pri: "below" }),
    ]);
  }
  // the north exit is hidden in the solid hedge above the open dirt at x 25-26: "same" priority so walking
  // north into it triggers the touch event (x 27-29 sit above statues/the side hedge and can't be reached)
  for (const x of [25, 26]) {
    addEvent(m, "North road", [x, 0], [
      page({ trig: "touch", pri: "same", list: [...later("north"), ...route(-1, [M.down])] }),
      page({ cond: { sw: SW.ch2Open }, trig: "touch", pri: "same", list: [transfer(61, 26, 42, 8)] }),
    ]);
  }
  save(mapFile(59), m);
}

// ---------------------------------------------------------------- 14 Uri's town
const GHOST_EVENT = {};
{
  const m = clone(map(14));
  rename(14, "Ch1 Uri's Town"); bgmOf(m, "Town8"); // quiet and uneasy while time is broken; Town2 once it's mended
  // old guild door -> Town Hall (Uri's house)
  for (const id of [33, 34, 35]) retarget(m, id, 52, 9, 14, 8);
  // south road: exit back to the road (was the forest) + farewell after payment
  for (const id of [20, 21, 37]) {
    setEvent(m, id, { name: "To the road", pages: [page({ trig: "touch", pri: "below", list: [transfer(59, 21, 6, 2)] })] });
  }
  addEvent(m, "Arrival", freeTile(m), [
    page({ trig: "auto", pri: "below", list: [
      ...narr("At first, everything appears normal.", "People work. Children play.", "Merchants shout."),
      ...narr("You step through the gate."),
      se("Teleport", 70), tint(TONE.winter, 8), weather("snow", 6, 0, false), wait(25), ...narr("Snow."),
      weather("none", 0, 0, false), tint(TONE.summer, 8), wait(25), ...narr("Summer."),
      tint(TONE.sepia, 8), wait(25), ...narr("Buildings decades older."),
      tint(TONE.normal, 10), wait(20), ...narr("Then normal."),
      ...say(HERO, "...What the hell?"),
      ...narr("A voice comes from behind."),
      ...say(URI, "You must be the adventurer."),
      ...route(-1, [M.tDown]),
      ...narr("An elderly man approaches."),
      ...say(URI, "My apologies for the state of things."),
      ...say(HERO, "This is normal?"),
      ...narr("Uri gives a tired laugh."),
      ...say(URI, "Not anymore."),
      ...say(URI, "It began three weeks ago. At first it was", "harmless. A missing day. A sudden season."),
      ...say(URI, "Then people started disappearing."),
      ...say(HERO, "Disappearing from the town?"),
      ...narr("Uri shakes his head."),
      ...say(URI, "From time."),
      ...narr("He looks toward the nearby houses."),
      ...say(URI, "My wife remembers our son."), wait(40),
      ...say(URI, "Our son has never been born."),
      ...say(URI, "Please, look around. Speak with the", "townsfolk. Then come to the Town Hall", "in the north."),
      sw(SW.metUri),
      ...narr("\\C[6]Talk to the residents of the town.\\C[0]"),
      self("A"),
    ] }),
    page({ cond: { self: "A" }, trig: "action", pri: "below" }),
    // also off once the story switch is set (a self switch is keyed by event id, which can shift between builds)
    page({ cond: { sw: SW.metUri }, trig: "action", pri: "below" }),
  ]);
  addEvent(m, "Uri (gate)", [24, 48], [
    page({ img: ["People2", 0], dir: 8, list: [] }),
    page({ cond: { sw: SW.metUri }, trig: "action", pri: "below" }),
  ]);
  // residents — each counts once, then checks for the town shift
  const resident = (name, pos, img, dir, lines) => addEvent(m, name, pos, [
    page({ img, dir, list: [...lines, addVar(VAR.clues, 1), self("A"), callCE(CE.clue)] }),
    page({ cond: { self: "A" }, img, dir, list: [...lines.slice(0, 2)] }),
  ]);
  const R1 = ["People2", 1, "Resident"], R2 = ["People1", 7, "Resident"], KID = ["People1", 0, "Child"];
  resident("Resident (daughter)", spot(m, 20, 30, "r1"), ["People2", 1], 2, [
    ...say(R1, "My daughter was eight yesterday."), ...say(R1, "Today she's twelve."),
    ...say(R1, "Tomorrow..."), wait(30), ...say(R1, "I don't know."),
  ]);
  // moved from (13,24), where she blocked the only way out of the house door
  resident("Resident (window)", spot(m, 8, 25, "r2"), ["People1", 7], 8, [
    ...narr("A woman stares through a window."), ...say(R2, "I remember burying my husband."),
    ...narr("You look inside.", "Her husband is sitting at the table."),
    ...say(R2, "He's standing in his house."),
  ]);
  resident("Child (monster)", spot(m, 30, 41, "r3"), ["People1", 0], 2, [
    ...say(KID, "The monster is underneath us."), ...say(HERO, "How do you know?"),
    ...narr("The child points downward."), ...say(KID, "It told me."),
  ]);
  addEvent(m, "Townsfolk", spot(m, 34, 30, "t1"), [page({ img: ["People3", 5], dir: 2, move: 1, list: say(["People3", 5, "Townsman"], "Elder Uri sent for help? About time.", "Last week lasted a month.") })]);
  GHOST_EVENT.id = addEvent(m, "Ghost walker", [47, 0], [
    page({ trig: "action", pri: "below", through: true }),
    page({ cond: { sw: SW.ghostWalk }, img: ["People2", 5], dir: 6, through: true, pri: "same" }),
  ]);
  // after the beast: the town stabilises
  addEvent(m, "Stabilised", freeTile(m, 1, 0), [
    page({ cond: { sw: SW.beastDead }, trig: "auto", pri: "below", list: [
      tint(TONE.normal, 0, false), weather("none", 0, 0, false), wait(30),
      ...narr("Outside, everything becomes still."),
      ...narr("No changing seasons.", "No disappearing buildings.", "No flickering streets."),
      ...narr("For the first time in weeks, the town", "exists in one moment."),
      se("Applause1"), bgm("Town2"), ...narr("The residents look around.", "Then celebrate."),
      ...narr("\\C[6]Bring the skull to Uri at the Town Hall.\\C[0]"),
      self("A"),
    ] }),
    // from then on the town keeps its brighter theme
    page({ cond: { sw: SW.beastDead, self: "A" }, trig: "parallel", pri: "below", list: [bgm("Town2"), erase()] }),
  ]);
  // farewell at the gate (after Uri pays)
  const crowd = [["Uri", [22, 42], ["People2", 0]], ["Resident", [26, 42], ["People2", 1]], ["Child", [21, 41], ["People1", 0]], ["Resident", [27, 41], ["People1", 7]]];
  for (const [n, p, img] of crowd) addEvent(m, "Farewell " + n, spot(m, p[0], p[1], "crowd"), [page({ pri: "below" }), page({ cond: { sw: SW.paid }, img, dir: 2, list: say([img[0], img[1], n], n === "Uri" ? "May the road be kind to you." : "Goodbye! Come back soon!") })]);
  for (const x of [23, 24, 25]) {
    if (!passable(m, x, 45) || occupied(m, x, 45)) continue;
    addEvent(m, "Farewell", [x, 45], [
      page({ trig: "action", pri: "below" }),
      page({ cond: { sw: SW.paid }, trig: "touch", pri: "below", list: [
        tint(TONE.evening, 30), ...narr("Evening. Uri and many residents gather", "near the gate."),
        ...route(-1, [M.tUp]),
        ...narr("Children wave. Families call goodbye."),
        ...say(URI, "May the road be kind to you."),
        ...say(HERO, "Take care of yourselves."),
        ...say(URI, "We will."),
        ...narr("You turn away."), ...route(-1, [M.tDown, M.down]), ...narr("One step."), ...narr("Then—"),
        bgs("Wind3", 100), se("Wind7", 100), shake(8, 8, 30, false), ...narr("WHOOSH."),
        ...narr("A violent gust strikes from behind,", "nearly knocking you over."),
        se("Flash2"), flash([255, 255, 255, 255], 60), tint(TONE.white, 20),
        ...narr("A blinding light erupts."), ...route(-1, [M.tUp]), ...narr("You turn."),
        fadeBgm(1), fadeBgs(2), ...dim("WHITE FLASH."), wait(60), ...dim("Silence."),
        fadeOut(), tint(TONE.normal, 0, false), sw(SW.past),
        transfer(10, 8, 21, 8, 2),
      ] }),
    ]);
  }
  save(mapFile(14), m);
}
// the ghost walker id is only known now — patch the common event
for (const c of ces[CE.clue].list) {
  if (c.code === 203) c.parameters[0] = GHOST_EVENT.id;
  if (c.code === 205 && c.parameters[0] === 0) c.parameters[0] = GHOST_EVENT.id;
}

// ---------------------------------------------------------------- 52 Town Hall (Uri's house) + hatch
{
  const m = clone(map(52));
  m.displayName = "Town Hall"; rename(52, "Ch1 Town Hall (Uri's House)");
  retarget(m, 3, 14, 24, 13, 2);
  const uriPages = [
    page({ img: ["People2", 0], dir: 2, list: say(URI, "Look around the town first. Speak with", "the people. You'll see what I mean.") }),
    page({ cond: { sw: SW.townShift }, img: ["People2", 0], dir: 2, list: [
      ...say(HERO, "There's something underneath the town."),
      ...narr("Uri nods."), ...say(URI, "The old ruins."),
      ...say(HERO, "What are they?"),
      ...say(URI, "They were here long before the town."),
      ...say(HERO, "And the creature?"),
      ...say(URI, "I don't know what it is."),
      ...narr("Uri looks toward the floor."),
      ...say(URI, "But whenever the distortions worsen..."),
      se("Earth4"), shake(7, 7, 40), ...narr("A deep rumble shakes the building."),
      ...say(URI, "...we hear it."),
      se("Earth5"), shake(9, 8, 40), ...narr("Another impact."),
      ...say(URI, "It's awake."),
      ...say(URI, "The old cellar hatch leads down into the", "ruins. Please... be careful."),
      sw(SW.ruinsOpen),
    ] }),
    page({ cond: { sw: SW.ruinsOpen }, img: ["People2", 0], dir: 2, list: say(URI, "The hatch is just there. Whatever it is", "down there... it's awake.") }),
    page({ cond: { sw: SW.beastDead }, img: ["People2", 0], dir: 2, list: [
      ...narr("You enter the Town Hall carrying the", "beast's skull."),
      ...narr("Uri stares."), ...say(URI, "You did it."),
      item(ITEM_SKULL, -1), ...narr("You place the skull before him."),
      ...say(URI, "After all this time..."),
      ...narr("Uri looks outside."), ...say(URI, "It's finally over."),
      ...say(HERO, "The town is stable."),
      ...narr("Uri smiles."), ...say(URI, "You saved us."),
      ...say(URI, "Take this. It's the least we can give you."),
      gold(500), se("Coin"), ...narr("Received \\C[14]500\\G\\C[0]!"),
      ...say(HERO, "You don't have to repay me."),
      ...say(URI, "Perhaps not."), ...narr("Uri smiles."), ...say(URI, "But I am grateful."),
      ...say(URI, "Come. The whole town wants to see you off", "at the south gate."),
      sw(SW.paid),
    ] }),
    page({ cond: { sw: SW.paid }, img: ["People2", 0], dir: 2, list: say(URI, "Everyone is waiting at the south gate.") }),
  ];
  setEvent(m, 7, { name: "Uri", pages: uriPages });
  // Uri sits behind his desk: invisible stand-ins on the desk tiles let you talk to him across it
  const [ux, uy] = [m.events[7].x, m.events[7].y];
  for (const dx of [-1, 0, 1]) {
    const x = ux + dx, y = uy + 1;
    if (passable(m, x, y) || occupied(m, x, y)) continue; // only on the solid desk itself
    addEvent(m, "Uri (across the desk)", [x, y], uriPages.map((p) => ({ ...clone(p), image: { ...p.image, characterName: "" }, priorityType: 1 })));
  }
  const hatch = spot(m, 14, 12, "hatch");
  addEvent(m, "Cellar hatch", hatch, [
    page({ img: ["!Other1", 4], dir: 2, fix: true, pri: "same", list: narr("An old cellar hatch, bolted shut.") }),
    page({ cond: { sw: SW.ruinsOpen }, img: ["!Other1", 4], dir: 2, fix: true, pri: "same", list: [
      ...narr("The hatch leads down into darkness."),
      ...choice(["Descend", "Not yet"], [[se("Stare"), transfer(11, 12, 33, 8)], []]),
    ] }),
  ]);
  save(mapFile(52), m);
  GHOST_EVENT.hatch = hatch;
}
{ const m = clone(map(51)); rename(51, "Ch1 Town Hall 2F"); save(mapFile(51), m); }

// ---------------------------------------------------------------- 11/12/13 Ruins beneath the town
{
  const m = clone(map(11));
  m.displayName = "Ruins Beneath the Town"; rename(11, "Ch1 Ruins Entrance"); bgmOf(m, "Dungeon3");
  const [hx, hy] = GHOST_EVENT.hatch;
  for (const id of [17, 18, 19]) {
    setEvent(m, id, { pages: [
      // land left of the hatch, inside the room (below it is a ledge you can't step up from; right of it is a solid shelf)
      page({ trig: "touch", pri: "below", list: [transfer(52, hx - 1, hy, 6)] }),
      page({ cond: { sw: SW.past }, trig: "touch", pri: "below", list: [transfer(10, 12, 1, 2)] }),
    ] });
  }
  addEvent(m, "Descent", freeTile(m, 7, 0), [
    page({ cond: { sw: SW.ruinsOpen }, trig: "auto", pri: "below", list: [
      tint(TONE.normal, 0, false),
      ...narr("You enter the underground ruins."),
      ...narr("The structure exists in several states", "simultaneously."),
      self("A"),
    ] }),
    page({ cond: { sw: SW.ruinsOpen, self: "A" }, trig: "action", pri: "below" }),
  ]);
  save(mapFile(11), m);
}
{
  const m = clone(map(12));
  m.displayName = "Ruins Beneath the Town"; rename(12, "Ch1 Ruins Corridors");
  removeEvent(m, 3); removeEvent(m, 7);
  const state = (name, pos, tone, lines) => addEvent(m, name, spot(m, pos[0], pos[1], name), [
    page({ trig: "touch", pri: "below", list: [tint(tone, 40), ...narr(...lines), self("A")] }),
    page({ cond: { self: "A" }, trig: "touch", pri: "below", list: [tint(tone, 30, false)] }),
  ]);
  state("Pristine", [6, 10], TONE.normal, ["One corridor is pristine,", "as if it were built yesterday."]);
  state("Overgrown", [18, 10], TONE.green, ["Another is covered in centuries", "of vegetation."]);
  state("Destroyed", [12, 13], TONE.decay, ["Another lies destroyed."]);
  state("Unfinished", [3, 17], [0, 0, 0, 255], ["Another seems unfinished, as if", "it was never completed."]);
  state("Unstable", [12, 8], [20, -20, 20, 120], ["The deeper you travel, the more", "unstable the ruins become."]);
  save(mapFile(12), m);
}
{
  const m = clone(map(13));
  m.displayName = "The Heart of the Ruins"; rename(13, "Ch1 Time Beast Chamber"); bgmOf(m, ""); // no music: only the darkness ambience until the roar
  removeEvent(m, 2); removeEvent(m, 3);
  const beast = addEvent(m, "Time Beast", [15, 10], [
    page({ img: ["$BigMonster2", 0], dir: 6, fix: true, step: true, list: narr("The creature watches you from within", "the distortion.") }),
    page({ cond: { sw: SW.beastDead }, trig: "action", pri: "below" }),
  ]);
  addEvent(m, "Boss encounter", [15, 17], [
    page({ trig: "touch", pri: "below", list: [
      tint(TONE.normal, 20),
      ...narr("Eventually you reach an enormous chamber."),
      ...narr("At its centre stands a massive creature", "surrounded by distorted space."),
      ...narr("Inside the distortion is the town."),
      ...narr("Not one version."), ...narr("Many."),
      flash([255, 255, 255, 120], 10), ...narr("Young."),
      tint(TONE.sepia, 10), ...narr("Ancient."),
      tint(TONE.red, 10), se("Fire3"), ...narr("Burning."),
      tint(TONE.summer, 10), ...narr("Thriving."),
      tint(TONE.ruins, 10), ...narr("Ruined."),
      tint(TONE.normal, 20), ...narr("All existing at once."),
      se("Monster3", 100, 70), shake(8, 8, 40), ...narr("The creature turns.", "It roars."),
      ...say(HERO, "You're doing this..."),
      C(132, [audio("RPGM-FantasyResource01")]), // the Time Beast's own theme
      battle(TROOP_TB),
      C(132, [audio(rd("System.json").battleBgm.name)]),
      flash([255, 255, 255, 220], 40), se("Collapse4"),
      C(212, [beast, 6, false]), ...narr("You strike."), wait(40),            // Slash Physical
      // silence: cut the music, ambience and any sound effects while the line is up, then bring them back
      C(355, ["$gameTemp._tbHush = { bgm: AudioManager.saveBgm(), bgs: AudioManager.saveBgs() };"]),
      C(655, ["AudioManager.stopBgm(); AudioManager.stopBgs(); AudioManager.stopSe();"]),
      ...narr("Silence."), wait(45),
      C(355, ["const h = $gameTemp._tbHush; if (h) { AudioManager.replayBgm(h.bgm); AudioManager.replayBgs(h.bgs); }"]),
      C(655, ["$gameTemp._tbHush = null;"]),
      ...[11, 12, 13, 14, 15, 26, 27].map((id) => C(212, [beast, id, false])), // every Pierce animation at once
      ...narr("Cracks of light spread across the beast."),
      shake(6, 6, 40), ...narr("It collapses."),
      se("Break"), flash([255, 255, 255, 255], 30), ...narr("The distortion shatters."),
      C(212, [beast, 100, false]), C(212, [beast, 119, false]),              // Light All 3 + Balls of Light
      ...narr("A wave of energy spreads outward."),
      sw(SW.beastDead), item(ITEM_SKULL, 1), se("Item3"), ...narr("You take the \\C[3]Time Beast's Skull\\C[0]."),
      fadeBgs(1), fadeOut(), transfer(14, 24, 14, 2, 2), wait(10), fadeIn(),
    ] }),
    page({ cond: { sw: SW.beastDead }, trig: "action", pri: "below" }),
  ]);
  save(mapFile(13), m);
}

// ---------------------------------------------------------------- 10 Ruins, one hundred years earlier
{
  const m = clone(map(10));
  m.displayName = ""; rename(10, "Ch1 Ruins - 100 Years Earlier"); m.autoplayBgm = false; m.bgm = audio("", 0);
  setEvent(m, 7, { name: "Carved date", pages: [page({ list: narr("A date is carved into the old stone.", "One hundred years before the town you", "saved was ever built.") })] });
  const boyPos = spot(m, 9, 17, "boy");
  const boy = addEvent(m, "Young Uri", boyPos, [
    page({ trig: "action", pri: "below" }),
    page({ cond: { sw: SW.past }, img: ["People1", 2], dir: 2, list: say(["People1", 2, "Boy"], "Mother says not to talk to strangers.") }),
    page({ cond: { sw: SW.ch1Done }, trig: "action", pri: "below" }),
  ]);
  const W = ["", 0, "Woman's voice"], BOY = ["People1", 2, "Boy"];
  addEvent(m, "100 years earlier", freeTile(m), [
    page({ cond: { sw: SW.past }, trig: "auto", pri: "below", list: [
      bgs("Wind1", 50), wait(60), fadeIn(),
      ...narr("The light disappears."), ...narr("You open your eyes."),
      ...narr("The town is gone."), ...narr("No people.", "No houses.", "No Town Hall."), ...narr("Only ruins."),
      ...say(HERO, "...No."),
      ...route(-1, [M.up]),
      ...say(HERO, "Where is everyone?"), wait(40), ...narr("No answer."),
      ...narr("Then movement."),
      ...narr("A boy, perhaps twelve years old,", "explores the ruins."),
      ...narr("Something about his face feels familiar."),
      ...route(boy, [M.tDown]),
      ...say(BOY, "Who are you?"),
      ...narr("You stare."),
      ...say(HERO, "...Is there anyone here?"),
      balloon(boy, 8), ...narr("The boy nods."),
      ...narr("A woman's voice calls from a distance."),
      ...say(W, "Uriiiii!"),
      balloon(-1, 1), ...narr("You freeze."),
      ...route(boy, [M.tUp]),
      ...say(W, "Uri, be careful!"),
      ...route(boy, [M.throughOn, M.speed(4), M.up, M.up, M.up, M.up, M.up, M.invis]),
      ...narr("The child runs toward her."),
      ...narr("You remain motionless.", "You look from the ruins to where the boy", "stood."),
      ...say(HERO, "...No."), ...narr("Realisation sets in."), ...say(HERO, "That can't be..."),
      ...narr("You notice a date carved into an old", "structure."),
      ...narr("The date confirms it."),
      ...dim("\\{100 YEARS EARLIER."),
      ...say(HERO, "...A hundred years."),
      wait(60), ...narr("Silence."),
      ...narr("Then the same whisper heard beneath the", "town:"),
      ...say(["", 0, "???"], "\\C[8]Again...\\C[0]"),
      ...route(-1, [M.tDown]), ...narr("You turn."), ...narr("Nobody is there."),
      fadeOut(), fadeBgs(2), wait(90),
      ...dim("\\{END OF CHAPTER I"), ...dim("\\{THE TOWN THAT WASN'T"),
      sw(SW.ch1Done), sw(SW.ch2Open), self("A"), bgm("Theme6", 60), fadeIn(),
      ...narr("\\C[6]You are in the same place, one hundred\\C[0]", "\\C[6]years in the past.\\C[0]"),
      ...narr("If killing the creature was supposed to", "fix the fracture, why did fixing it make", "everything worse?"),
      ...narr("\\C[6]Climb out of the ruins to the north.\\C[0]"),
    ] }),
    page({ cond: { sw: SW.past, self: "A" }, trig: "action", pri: "below" }),
  ]);
  // after the chapter the ruins open onto the road (they used to lead back down into the ruins under the town)
  for (const id of [1, 2, 4]) m.events[id].pages.push(page({ cond: { sw: SW.ch1Done }, trig: "touch", pri: "below", list: [
    se("Move1"), sw(SW.ch2Open), transfer(59, 21, 6, 2),
  ] }));
  // leftover test events on the south edge reset every achievement when stepped on
  for (const id of [3, 5, 6, 8, 9]) if (m.events[id] && JSON.stringify(m.events[id]).includes("ResetAchievements")) removeEvent(m, id);
  save(mapFile(10), m);
}

// ================================================================= WORLD SKELETON
const ph = (who, ...lines) => say(who, "\\C[8][Placeholder]\\C[0]", ...lines);
// Town 2 = the nearest city (hub for later chapters)
{
  const m = clone(map(61));
  m.displayName = "The City"; rename(61, "Skel City (Revelation)");
  for (const id of [56, 68, 69]) retarget(m, id, 59, 25, 1, 2);       // back to the road: below the north exit (29,1 is a closed-off pocket)
  for (const id of [66, 67]) retarget(m, id, 50, 11, 20, 8);         // west -> garrison (repeating battle)
  retarget(m, 59, 40, 1, 9, 6);                                    // door -> forest
  retarget(m, 63, NEW.monastery, 10, 14, 8);                        // door -> monastery
  addEvent(m, "Rebel Philosopher", spot(m, 26, 38, "philosopher"), [page({ img: ["People2", 6], dir: 2, list: ph(["People2", 6, "Philosopher"], "Doesn't this world feel... rehearsed?", "As if we've all said these lines before.") })]);
  addEvent(m, "City Hall clerk", spot(m, 30, 30, "clerk"), [page({ img: ["People3", 7], dir: 2, list: ph(["People3", 7, "Clerk"], "The City Hall. The Guildmaster is said to", "visit soon. (Revelation scene goes here.)") })]);
  save(mapFile(61), m);
}
{
  const m = clone(map(50));
  rename(50, "Skel Kingdom of the Repeating Battle"); m.displayName = "The Repeating Battle";
  for (const id of [7, 8, 9, 10, 11, 12]) retarget(m, id, 61, 2, 38, 6);
  addEvent(m, "Soldier (dreams)", spot(m, 11, 15, "soldier"), [page({ img: ["People3", 6], dir: 2, list: ph(["People3", 6, "Soldier"], "I dream of choices I never made.", "And every dawn, the same battle begins.") })]);
  save(mapFile(50), m);
}
{
  const m = clone(map(40));
  rename(40, "Skel Forest of Turning Years"); m.displayName = "Forest of Turning Years";
  for (const id of [5, 6]) retarget(m, id, 61, 20, 37, 2);
  addEvent(m, "Ageless Child", spot(m, 6, 9, "forestkid"), [page({ img: ["People1", 3], dir: 2, list: ph(["People1", 3, "Child"], "I was old this morning.", "By tonight I'll be young again.") })]);
  save(mapFile(40), m);
}
{
  const m = newMap(NEW.monastery, "Skel Monastery of Unlived Memories", 61, 24, "Monastery");
  for (let i = 1; i < m.events.length; i++) if (i !== 2) m.events[i] = null;
  retarget(m, 2, 61, 24, 25, 2);
  bgmOf(m, "Scene4");
  addEvent(m, "Monk", spot(m, 10, 9, "monk"), [page({ img: ["People2", 5], dir: 2, list: ph(["People2", 5, "Monk"], "We record memories no one remembers", "living. Would you like to read yours?") })]);
  save(mapFile(NEW.monastery), m);
}
{
  const m = clone(map(63));
  rename(63, "Skel Castle Chronos 1F"); m.displayName = "Castle Chronos";
  const sp = spot(m, 20, 3, "castle stairs");
  addEvent(m, "To Tower Tullus", sp, [page({ trig: "touch", pri: "below", list: [...later("to the tower"), ...route(-1, [M.down])] }), page({ cond: { sw: SW.ch2Open }, trig: "touch", pri: "below", list: [transfer(NEW.tower, 12, 16, 2)] })]);
  addEvent(m, "Spirit of the Fallen God", spot(m, 20, 8, "spirit"), [page({ img: ["$BigMonster2", 0], dir: 4, fix: true, step: true, list: ph(["", 0, "Lingering Spirit"], "\"People should be free to make mistakes,", "and free to learn from them.\"") })]);
  save(mapFile(63), m);
  // tower exit back to the castle
  const back = spot(m, sp[0], sp[1] + 1, "castle return");
  for (const id of [1, 2, 3]) retarget(tower, id, 63, back[0], back[1], 2);
  save(mapFile(NEW.tower), tower);
}
{ const m = clone(map(60)); rename(60, "Skel Castle Chronos B1"); save(mapFile(60), m); }

save("MapInfos.json", infos);
save("CommonEvents.json", ces);

// ================================================================= ENGINE PLUGIN INTEGRATION
// PKD_SimpleQuestSystem (quest + task tracker + pointer arrows), PKD_SimpleAchievements,
// VisuMZ_1_BattleCore (boss HP gauge + custom action sequence), VisuMZ_1_EventsMoveCore (NPC labels)
const QID = "ch1_main";
const js = (code) => C(355, [code]);
const quest = (...calls) => js(calls.map((c) => "SQSM." + c + ";").join(" "));
const advance = (done, next) => quest(`CompleteTaskForQuest("${QID}", ${done})`, `ShowTaskForQuest("${QID}", ${next})`);
const outMap = (id) => out[mapFile(id)];
const evNamed = (mapId, name) => {
  const e = outMap(mapId).events.find((x) => x && x.name === name);
  if (!e) throw new Error(`no event "${name}" on map ${mapId}`);
  return e;
};
// insert commands into a list: before the final terminator, or right after the first command matching `after`
function inject(list, cmds, after) {
  let at = list.length - 1;
  let indent = 0;
  if (after) {
    const i = list.findIndex(after);
    if (i < 0) throw new Error("inject anchor not found");
    at = i + 1; indent = list[i].indent;
  }
  list.splice(at, 0, ...shift(cmds, indent));
}
const isSw = (id) => (c) => c.code === 121 && c.parameters[0] === id;
const isSelf = (c) => c.code === 123;

// --- quest hooks, in story order
inject(evNamed(46, "Guild intro").pages[0].list, [
  quest(`AddQuest("${QID}")`, `SetActiveQuest("${QID}", true)`, `ShowTaskForQuest("${QID}", 1)`),
  ...narr("\\C[6]J opens the quest journal.\\C[0]", "\\C[6]Shift+J shows or hides the quest tracker.\\C[0]"),
]);
inject(ces[CE.briefing].list, [advance(1, 2), quest(`ShowDescriptionForQuest("${QID}", 2)`)]);
addEvent(outMap(54), "Crossroads arrival", freeTile(outMap(54), 3, 0), [
  page({ cond: { sw: SW.briefed }, trig: "auto", pri: "below", list: [advance(2, 3), self("A")] }),
  page({ cond: { sw: SW.briefed, self: "A" }, trig: "action", pri: "below" }),
]);
inject(evNamed(NEW.innF1, "Morning").pages[0].list, [advance(3, 4)], isSelf);
inject(evNamed(48, "Tav").pages[1].list, [advance(4, 5)], isSw(SW.campTraveller));
inject(evNamed(58, "Spyglass").pages[0].list, [advance(5, 6)], isSw(SW.vision));
inject(evNamed(14, "Arrival").pages[0].list, [advance(6, 7), quest(`ShowDescriptionForQuest("${QID}", 3)`)], isSw(SW.metUri));
inject(ces[CE.clue].list, [advance(7, 8), achieve("ch1_clues")], isSw(SW.townShift));
inject(evNamed(52, "Uri").pages[1].list, [advance(8, 9)]);
inject(evNamed(11, "Descent").pages[0].list, [advance(9, 10)], isSelf);
inject(evNamed(13, "Boss encounter").pages[0].list, [advance(10, 11), quest(`ShowDescriptionForQuest("${QID}", 4)`), achieve("ch1_beast"),
  // whole party still standing when the beast falls
  C(111, [12, "$gameParty.members().every((a) => a.isAlive())"]), C(357, ["PKD_SimpleAchievements", "UnlockAchievement", "Unlock achievement", { achievementId: "ch1_flawless" }], 1), C(0, [], 1), C(412, []),
], isSw(SW.beastDead));
inject(evNamed(52, "Uri").pages[3].list, [advance(11, 12)]);
inject(evNamed(10, "100 years earlier").pages[0].list, [
  quest(`CompleteTaskForQuest("${QID}", 12)`, `ShowDescriptionForQuest("${QID}", 5)`, `CompleteQuest("${QID}")`),
  achieve("ch1_complete"),
], isSw(SW.ch1Done));

// --- NPC name labels (EventsMoveCore) on always-visible story NPCs
const label = (mapId, name, text) => { evNamed(mapId, name).note = `<Label: ${text}>\n<Label Range: 4>`; };
label(47, "Guildmaster", "Guildmaster");
label(52, "Uri", "Elder Uri");
label(NEW.innF1, "Innkeeper", "Innkeeper");
label(46, "Merchant", "Merchant");
label(46, "Old Adventurer", "Old Adventurer");
label(61, "Rebel Philosopher", "Philosopher");

// --- BattleCore: Time Beast gets an HP gauge and a telegraphed custom-sequence attack
const SK_GATHER = 4, SK_REND = 5, CE_REND = 14, CE_GATHER = 15;
if (ces[CE_GATHER].name || ces[CE_GATHER].list.length > 1) throw new Error("CE 15 in use");
if (ces[CE_REND].name || ces[CE_REND].list.length > 1) throw new Error("CE 14 in use");
const skills = clone(rd("Skills.json"));
if (skills[SK_GATHER].name || skills[SK_REND].name) throw new Error("skill slots 4/5 in use");
skills[SK_GATHER] = { ...clone(skills[1]), id: SK_GATHER, name: "Gathering Distortion", description: "The beast bends time around itself.", scope: 11, damage: { critical: false, elementId: 0, formula: "0", type: 0, variance: 0 }, effects: [{ code: 44, dataId: CE_GATHER, value1: 1, value2: 0 }], animationId: 0, message1: "%1 bends time around itself...", message2: "", stypeId: 0, mpCost: 0, tpCost: 0, note: "<Custom Action Sequence>" };
skills[SK_REND] = { ...clone(skills[1]), id: SK_REND, name: "Temporal Rend", description: "A blow that tears through every moment at once.", scope: 1, damage: { critical: true, elementId: -1, formula: "a.atk * 5 - b.def * 2", type: 1, variance: 15 }, effects: [{ code: 44, dataId: CE_REND, value1: 1, value2: 0 }], animationId: 101, message1: "%1 tears through time!", message2: "", stypeId: 0, mpCost: 0, tpCost: 0, note: "<Custom Action Sequence>" };
save("Skills.json", skills);
// BattleCore reads arg types from key suffixes ("Targets:arraystr", "Mirror:eval"). Without them, targets
// come back empty and "false" is a truthy string - so map each plain key to its declared, typed key.
const BC_ARGS = (() => {
  const src = fs.readFileSync(path.join(DST, "..", "js", "plugins", "VisuMZ_1_BattleCore.js"), "utf8");
  const res = {};
  let cur = null;
  for (const line of src.split("\n")) {
    const c = line.match(/^\s*\*\s*@command\s+(\S+)/);
    if (c) { cur = res[c[1]] = {}; continue; }
    const a = cur && line.match(/^\s*\*\s*@arg\s+(\S+)/);
    if (a) cur[a[1].split(":")[0]] = a[1];
    if (/^\s*\*\s*@(param|end)\b/.test(line)) cur = null;
  }
  return res;
})();
const bc = (cmd, text, args) => {
  const decl = BC_ARGS[cmd];
  if (!decl) throw new Error("unknown BattleCore command " + cmd);
  const typed = {};
  for (const [k, v] of Object.entries(args)) {
    if (!decl[k]) throw new Error(`BattleCore ${cmd} has no arg ${k}`);
    typed[decl[k]] = v;
  }
  return C(357, ["VisuMZ_1_BattleCore", cmd, text, typed]);
};
ce(CE_REND, "BC: Temporal Rend (action sequence)", [
  bc("ActSeq_Set_SetupAction", "SETUP: Action Set", { DisplayAction: "true", ApplyImmortal: "true", ActionStart: "true", WaitForMovement: "true", CastAnimation: "true", WaitForAnimation: "true" }),
  bc("ActSeq_Zoom_Scale", "ZOOM: Change Scale", { Scale: "1.3", Duration: "30", EasingType: "InOutSine", WaitForZoom: "true" }),
  bc("ActSeq_Camera_FocusTarget", "CAMERA: Focus Target(s)", { Targets: '["all targets"]', Duration: "30", EasingType: "InOutSine", WaitForCamera: "true" }),
  shake(7, 7, 20, false),
  bc("ActSeq_Set_WholeActionSet", "ALL TARGETS: Action Set", { DualWield: "false", PerformAction: "true", WaitCount: "Sprite_Battler._motionSpeed", ActionAnimation: "true", WaitForAnimation: "true", ActionEffect: "true", ApplyImmortal: "true" }),
  bc("ActSeq_Zoom_Reset", "ZOOM: Reset Zoom", { Duration: "30", EasingType: "InOutSine", WaitForZoom: "true" }),
  bc("ActSeq_Camera_Reset", "CAMERA: Reset", { ResetFocus: "true", ResetOffset: "true", Duration: "30", EasingType: "InOutSine", WaitForCamera: "true" }),
  bc("ActSeq_Set_FinishAction", "FINISH: Action Set", { ApplyImmortal: "true", WaitForNewLine: "true", WaitForEffect: "true", ClearBattleLog: "true", ActionEnd: "true", WaitForMovement: "true" }),
]);
// Gathering Distortion: every element at once - fire, ice, thunder, water, earth and wind burst around the
// beast in quick succession (animations do not wait for each other), then a darkness implosion
{
  const show = (id) => bc("ActSeq_Animation_ShowAnimation", "ANIM: Show Animation", { Targets: '["user"]', AnimationID: String(id), Mirror: "false", WaitForAnimation: "false" });
  const atXY = (id, dx, dy, mirror = false, waitDone = false) => bc("ActSeq_Animation_PlayAtCoordinate", "ANIM: Play at Coordinate", {
    AnimationID: String(id), Coordinates: "", pointX: `Graphics.width / 2 + ${dx}`, pointY: `Graphics.height / 2 + ${dy}`, Mirror: String(mirror), Mute: "false", WaitComplete: String(waitDone) });
  ce(CE_GATHER, "BC: Gathering Distortion (action sequence)", [
    bc("ActSeq_Set_SetupAction", "SETUP: Action Set", { DisplayAction: "true", ApplyImmortal: "true", ActionStart: "true", WaitForMovement: "true", CastAnimation: "false", WaitForAnimation: "false" }),
    bc("ActSeq_Zoom_Scale", "ZOOM: Change Scale", { Scale: "1.1", Duration: "20", EasingType: "InOutSine", WaitForZoom: "false" }),
    se("Magic3", 80, 70), shake(3, 4, 60, false),
    // three pairs of elements, two animations on screen at a time. Each pair = one on the beast + one at a
    // screen point; "Wait For Animation" only covers battler animations, so the point one waits for itself.
    show(66), atXY(71, -170, -120, false, true),          // fire on the beast + ice upper left
    bc("ActSeq_Animation_WaitForAnimation", "ANIM: Wait For Animation", {}),
    show(76), atXY(81, 170, -130, true, true),            // thunder on the beast + water upper right
    bc("ActSeq_Animation_WaitForAnimation", "ANIM: Wait For Animation", {}),
    show(91), atXY(86, -150, 30, false, true),            // wind on the beast + earth lower left
    bc("ActSeq_Animation_WaitForAnimation", "ANIM: Wait For Animation", {}),
    show(101),                          // the elements collapse into darkness
    bc("ActSeq_Animation_WaitForAnimation", "ANIM: Wait For Animation", {}),
    bc("ActSeq_Zoom_Reset", "ZOOM: Reset Zoom", { Duration: "20", EasingType: "InOutSine", WaitForZoom: "true" }),
    bc("ActSeq_Set_FinishAction", "FINISH: Action Set", { ApplyImmortal: "true", WaitForNewLine: "true", WaitForEffect: "true", ClearBattleLog: "true", ActionEnd: "true", WaitForMovement: "true" }),
  ]);
}
const tb = enemies[ENEMY_TB];
tb.note = "<Show HP Gauge>";
tb.actions = [
  { conditionParam1: 0, conditionParam2: 0, conditionType: 0, rating: 5, skillId: 1 },
  { conditionParam1: 2, conditionParam2: 3, conditionType: 1, rating: 9, skillId: SK_GATHER },
  { conditionParam1: 3, conditionParam2: 3, conditionType: 1, rating: 9, skillId: SK_REND },
];
troops[TROOP_TB].pages.push(tpage({ turnValid: true, turnA: 2, turnB: 3, turnEnding: true }, [
  ...narr("The air ripples. The Time Beast is", "gathering every moment at once!"),
  ...narr("\\C[6]Guard next turn!\\C[0]"),
], 1));

// ================================================================= SIDE STORY: AUNTIE AGATHA'S ERRAND (optional)
// Agatha (Magic Shop, Saragosa / map 35) asks for a "trinket" lost in the village well (map 49).
// Well -> Old Cistern (77) -> Sealed Sanctum (78): Crystal of Darkness. Bringing it back reveals her
// true demon form. The fight is a PLACEHOLDER (stats/AI/visuals to be designed); winning gives magic gear.
const SQID = "side_agatha";
const ITEM_CRYSTAL = 21, WPN_AG = 51, ARM_AG = 101, SK_ABYSS = 48, ENEMY_AG = 15, TROOP_AG = 18;
const AG = ["Evil", 2, "Agatha"];
const AG_TRUE = ["", 0, "Agatha, True Form"];
// map sprites: $BigMonster2 bottom row (facing "up") is the Demon_metamorphosis creature
const AG_DEMON = [[36], [41, "$BigMonster2", 0], [19], [35], [33]];
const AG_HUMAN = [[34], [36], [41, "Evil", 2], [16]];
const sideStep = (done, next) => quest(...(done ? [`CompleteTaskForQuest("${SQID}", ${done})`] : []), ...(next ? [`ShowTaskForQuest("${SQID}", ${next})`] : []));
const sideDesc = (n) => quest(`ShowDescriptionForQuest("${SQID}", ${n})`);
const ifSelfOff = (ch, then) => [C(111, [2, ch, 1]), ...shift(then, 1), C(0, [], 1), C(412, [])];
const weapon = (id, n) => C(127, [id, 0, 0, n, false]);
const armor = (id, n) => C(128, [id, 0, 0, n, false]);
const recoverAll = () => C(314, [0, 0]);
// Battle Processing with win / lose branches (can't escape, can lose)
const battleWL = (troop, win, lose, music = null) => [
  ...(music ? [C(132, [audio(music)])] : []),
  C(301, [0, troop, false, true]),
  C(601, []), ...shift(win, 1), C(0, [], 1),
  C(603, []), ...shift(lose, 1), C(0, [], 1),
  C(604, []),
  ...(music ? [C(132, [audio(rd("System.json").battleBgm.name)])] : []),
];

// --- database
{
  if (items[ITEM_CRYSTAL] && items[ITEM_CRYSTAL].name) throw new Error("item 21 in use");
  items[ITEM_CRYSTAL] = { ...clone(items[2]), id: ITEM_CRYSTAL, name: "Crystal of Darkness", iconIndex: 166,
    description: "A violet crystal, cold as a grave.\nSomething inside it is breathing.", price: 0, consumable: false, itypeId: 2, effects: [], occasion: 3, scope: 0, note: "" };

  if (skills[SK_ABYSS].name) throw new Error("skill 48 in use");
  skills[SK_ABYSS] = { ...clone(skills[1]), id: SK_ABYSS, name: "Abyssal Flame", iconIndex: 71,
    description: "Black fire drawn from the Crystal of Darkness. Darkness damage to one enemy.",
    stypeId: 1, mpCost: 12, tpCost: 0, scope: 1, occasion: 1, hitType: 2, speed: 0, successRate: 100, repeats: 1, tpGain: 0,
    damage: { critical: false, elementId: 9, formula: "150 + a.mat * 2 - b.mdf * 2", type: 1, variance: 20 },
    effects: [], animationId: 101, message1: "%1 casts %2!", message2: "", note: "" };

  const weapons = clone(rd("Weapons.json"));
  if (weapons[WPN_AG]) throw new Error("weapon 51 in use");
  // Glove (wtype 11) so the Martial Artist hero can wield it; grants Magic + Abyssal Flame
  weapons[WPN_AG] = { ...clone(weapons[31]), id: WPN_AG, name: "Mephisto's Grasp", iconIndex: 104, price: 0, wtypeId: 11, etypeId: 1,
    description: "Agatha's clawed gauntlet. Dark magic seeps from\nits knuckles. Grants the spell Abyssal Flame.",
    params: [0, 40, 32, 10, 48, 18, 6, 6], animationId: 101, note: "",
    traits: [
      { code: 31, dataId: 9, value: 0 },          // attack element: Darkness
      { code: 22, dataId: 0, value: 0 },
      { code: 41, dataId: 1, value: 0 },          // add skill type: Magic
      { code: 43, dataId: SK_ABYSS, value: 0 },   // add skill: Abyssal Flame
      { code: 22, dataId: 8, value: 0.05 },       // MP regen 5%
    ] };
  save("Weapons.json", weapons);

  const armors = clone(rd("Armors.json"));
  if (armors[ARM_AG]) throw new Error("armor 101 in use");
  // General Armor (atype 1) body slot so the hero can wear it; mage-style stats
  armors[ARM_AG] = { ...clone(armors[24]), id: ARM_AG, name: "Robe of the Abyss", iconIndex: 139, price: 0, atypeId: 1, etypeId: 4,
    description: "Woven from the shadow Agatha left behind.\nHalves darkness damage and sharpens the mind.",
    params: [120, 40, 0, 32, 30, 42, 0, 0], note: "",
    traits: [
      { code: 11, dataId: 9, value: 0.5 },        // darkness damage x50%
      { code: 23, dataId: 4, value: 0.85 },       // MP cost x85%
    ] };
  save("Armors.json", armors);

  if (enemies[ENEMY_AG].name) throw new Error("enemy 15 in use");
  enemies[ENEMY_AG] = {
    ...clone(enemies[5]), id: ENEMY_AG, name: "Agatha, True Form", battlerName: "Demon_metamorphosis", battlerHue: 0,
    params: [1400, 200, 48, 22, 46, 26, 26, 30], exp: 600, gold: 800,
    dropItems: [{ kind: 0, dataId: 1, denominator: 1 }, { kind: 0, dataId: 1, denominator: 1 }, { kind: 0, dataId: 1, denominator: 1 }],
    actions: [
      { conditionParam1: 0, conditionParam2: 0, conditionType: 0, rating: 5, skillId: 1 },
      { conditionParam1: 0, conditionParam2: 0, conditionType: 0, rating: 5, skillId: SK_ABYSS },
    ],
    note: "<Show HP Gauge>\n[PLACEHOLDER] Agatha's true-form boss: stats, skills and battler to be designed.",
  };
  if (troops[TROOP_AG].members.length) throw new Error("troop 18 in use");
  troops[TROOP_AG] = {
    id: TROOP_AG, name: "Agatha, True Form [PLACEHOLDER]",
    members: [{ enemyId: ENEMY_AG, x: 408, y: 460, hidden: false }],
    pages: [
      tpage({ turnValid: true, turnA: 0, turnB: 0 }, [
        ...narr("\\C[8][Placeholder battle] Agatha's true form will", "get its real skills and phases later.\\C[0]"),
      ]),
      tpage({ enemyValid: true, enemyHp: 50 }, [
        ...say(AG_TRUE, "\\C[2]Hehehe... you're tougher than you look, dearie.\\C[0]"),
      ]),
    ],
  };
}

// --- the well on the Eastern Road village (map 49)
{
  const m = outMap(49);
  addEvent(m, "Old Well", [17, 18], [
    page({ list: [...narr("An old stone well. A cold draft rises", "from the darkness below.")] }),
    page({ cond: { sw: SW.agAsked }, list: [
      ...narr("An old stone well. A cold draft rises", "from the darkness below."),
      ...narr("Iron rungs are set into the inner wall,", "leading down into the dark."),
      ...choice(["Climb down", "Leave"], [[
        ...ifSelfOff("A", [self("A"), sideStep(1, 2)]),
        se("Move1"), transfer(NEW.wellB1, 4, 2, 2),
      ], []], 1),
    ] }),
  ]);
}

// --- B1: Old Cistern (77)
function blankMap(id, name, parentId, file, displayName) {
  const t = JSON.parse(fs.readFileSync(path.join(__dirname, "maps", file), "utf8"));
  const m = { ...t, displayName, events: [null], note: "" };
  infos[id] = { id, expanded: false, name, order: ++order, parentId, scrollX: 800, scrollY: 600 };
  return m;
}
{
  const m = blankMap(NEW.wellB1, "Side: Well Depths - Old Cistern", 49, "MapWell1_template.json", "Old Cistern");
  bgmOf(m, "Dungeon2"); bgsOf(m, "Drips");
  encounters(m, [1, 2, 3], 25);
  addEvent(m, "Rungs up", [4, 1], [page({ list: [
    ...narr("The iron rungs lead back up to the well."),
    ...choice(["Climb up", "Stay"], [[se("Move1"), transfer(49, 17, 17, 8)], []], 1),
  ] })]);
  addEvent(m, "Arrival", [0, 0], [
    page({ trig: "auto", pri: "below", list: [
      wait(20), ...narr("Cold air. Dripping water.", "The village's old cistern stretches into the dark."),
      ...say(HERO, "Agatha's \"trinket\" is somewhere down here..."), self("A"),
    ] }),
    page({ cond: { self: "A" }, trig: "action", pri: "below" }),
  ]);
  const chest = (name, xy, loot, text) => addEvent(m, name, xy, [
    page({ img: ["!Chest", 0], dir: 2, fix: true, walk: false, list: [
      se("Chest1"), ...loot, ...narr(text), self("A"),
    ] }),
    page({ cond: { self: "A" }, img: ["!Chest", 0], dir: 8, fix: true, walk: false }),
  ]);
  chest("Chest (west bank)", [3, 8], [item(10, 2), item(8, 1)], "Found \\C[3]Magic Water\\C[0] x2 and \\C[3]Super Potion\\C[0]!");
  chest("Chest (south alcove)", [3, 13], [gold(300)], "Found \\C[3]300 G\\C[0]!");
  addEvent(m, "Inscribed pillar", [14, 13], [page({ list: [
    ...narr("Words are scratched deep into the pillar:"),
    ...narr("\\C[8]\"We sealed what the witch left in us.\"\\C[0]", "\\C[8]\"Let no one carry it back to her.\"\\C[0]"),
  ] })]);
  addEvent(m, "Stairs down", [21, 13], [page({ trig: "touch", pri: "below", list: [se("Move1"), transfer(NEW.wellB2, 8, 9, 8)] })]);
  save(mapFile(NEW.wellB1), m);
}

// --- B2: Sealed Sanctum (78)
{
  const m = blankMap(NEW.wellB2, "Side: Well Depths - Sealed Sanctum", NEW.wellB1, "MapWell2_template.json", "Sealed Sanctum");
  bgmOf(m, "Dungeon5"); bgsOf(m, "Darkness");
  addEvent(m, "Stairs up", [8, 10], [page({ trig: "touch", pri: "below", list: [se("Move1"), transfer(NEW.wellB1, 21, 12, 2)] })]);
  addEvent(m, "Crystal of Darkness", [8, 3], [
    page({ img: ["!Crystal", 0], dir: 6, fix: true, step: true, list: [
      ...narr("A crystal of deep violet hovers above the dais.", "The darkness around it seems to breathe."),
      ...choice(["Take it", "Leave it"], [[
        se("Darkness3"), flash([120, 0, 160, 200], 30), shake(4, 6, 20),
        item(ITEM_CRYSTAL, 1), sw(SW.agCrystal),
        ...narr("You take the \\C[3]Crystal of Darkness\\C[0]."),
        ...narr("It's cold. Colder than anything should be.", "For a moment you hear an old woman laughing."),
        ...say(HERO, "...Let's get this back to Agatha."),
        sideStep(2, 3), sideDesc(2),
      ], []], 1),
    ] }),
    emptyPage({ sw: SW.agCrystal }),
  ]);
  save(mapFile(NEW.wellB2), m);
}

// --- Agatha (map 35, event 3): offer, reminder, reveal + placeholder boss, aftermath
{
  const m = clone(map(35));
  const ev = m.events[3];
  ev.name = "Agatha";
  const L = ev.pages[0].list;
  const loopStart = L.findIndex((c) => c.code === 112), loopEnd = L.findIndex((c) => c.code === 413);
  if (loopStart < 0 || loopEnd < 0) throw new Error("Agatha shop loop not found");
  const shop = () => clone(L.slice(loopStart, loopEnd + 1));
  const bye = () => say(AG, "I'll see you soon dearie... hehehehe....");
  const img = ["Evil", 2];
  const greet = say(AG, "Hello there dearie, welcome to your dear auntie Agatha's shop, \\c[34]Mephisto's Magical Paradise\\c[0]! To what do I owe this pleasure?");

  const offer = [
    ...say(AG, "Oh, but wait... let auntie have a look at you.", "Strong arms. Quick feet.", "Yes... you'll do nicely."),
    ...say(AG, "Years ago I dropped a little trinket down the old well, in the village on the Eastern Road."),
    ...say(AG, "A dark little crystal. Sentimental value, dearie. The village folk sealed the cistern under it. Silly, superstitious things."),
    ...say(AG, "Fetch it for auntie and I'll make it worth your while... hehe."),
    ...choice(["I'll find it", "Not interested"], [[
      sw(SW.agAsked),
      quest(`AddQuest("${SQID}")`, `ShowTaskForQuest("${SQID}", 1)`),
      ...say(AG, "Wonderful! Wonderful! Off you go, dearie.", "Mind the dark down there."),
      ...narr("\\C[6]Side quest added: Auntie Agatha's Errand\\C[0]"),
    ], [
      ...say(AG, "Pity... The offer stands, should you change your mind."),
    ]], 1),
  ];

  const reveal = [
    ...say(AG, "...That smell. Oh, that delicious smell."), balloon(0, 1),
    ...say(AG, "You found it! My crystal!", "Give it here, dearie. Give it to auntie!"),
    ...choice(["Hand it over", "What is it, really?"], [[
      ...say(HERO, "Here. Your trinket."),
    ], [
      ...say(AG, "Clever, clever... It's a piece of me, dearie. The piece those villagers cut out of me and sealed beneath their well."),
    ]]),
    item(ITEM_CRYSTAL, -1), sideStep(3, 4), sideDesc(3),
    fadeBgm(2), se("Darkness5"), tint([68, -68, -34, 120], 40),
    ...say(AG, "\\{Ahh... I can feel it.\\} Every last drop."),
    shake(6, 6, 40), se("Devil1"), flash([160, 0, 200, 220], 40),
    ...narr("Agatha's shadow stretches across the walls,", "far larger than she is. Her skin splits", "and something old crawls out of it."),
    // transformation: Darkness All 3 on Agatha, her sprite becomes the demon (same art as the battler) mid-animation
    se("Darkness4"), C(212, [0, 105, false]), wait(45), flash([200, 0, 255, 255], 30, false),
    ...route(0, AG_DEMON), shake(8, 8, 30, false), se("Monster3"), wait(75),
    ...say(AG_TRUE, "\\C[2]NOW, DEARIE... LET AUNTIE HAVE A TASTE OF YOU.\\C[0]"),
    C(283, ["DemonicWorld", "DemonicWorld"]), tint(TONE.normal, 1, false),
    ...battleWL(TROOP_AG, [
      tint(TONE.normal, 30),
      ...narr("The demon's form unravels into black smoke,", "pouring back toward the counter..."),
      se("Darkness1"), C(212, [0, 101, true]), // Darkness One 1 where Agatha stands
      ...route(0, AG_HUMAN), // back to her human form
      wait(30), balloon(0, 8),
      ...say(AG, "...Oh my. Oh my, my, my.", "Look at the state of my shop."),
      ...say(AG, "No harm done, dearie. A little family heirloom acting up, that's all. Hehehe..."),
      ...say(AG, "Here, for your trouble. Auntie always pays her debts."),
      se("Item3"), weapon(WPN_AG, 1), armor(ARM_AG, 1),
      ...narr("Obtained \\C[3]Mephisto's Grasp\\C[0] and", "\\C[3]Robe of the Abyss\\C[0]!"),
      ...say(AG, "Now then... Potions? Magical items?", "Auntie's open for business."),
      sw(SW.agDone), achieve("ch1_agatha"), sideStep(4, 0), sideDesc(4), quest(`CompleteQuest("${SQID}")`),
    ], [
      tint(TONE.normal, 30), recoverAll(), ...route(0, AG_HUMAN),
      ...narr("You wake on the floor of the shop.", "The air reeks of sulfur."),
      ...say(AG, "Hehehe... not ripe yet, dearie.", "Come back when you're a little tastier."),
      item(ITEM_CRYSTAL, 1),
    ], "Battle6"),
  ];

  ev.pages = [
    page({ img, list: [...greet, ...offer, ...shop(), ...bye()] }),
    page({ cond: { sw: SW.agAsked }, img, list: [
      ...greet, ...say(AG, "Have you been down the well yet, dearie? The village on the Eastern Road. Don't keep auntie waiting..."),
      ...shop(), ...bye(),
    ] }),
    page({ cond: { sw: SW.agCrystal }, img, list: reveal }),
    page({ cond: { sw: SW.agDone }, img, list: [
      ...say(AG, "Ah, my favourite customer! Don't mind the scorch marks, dearie. What can auntie get you?"),
      ...shop(), ...bye(),
    ] }),
  ];
  save(mapFile(35), m);
}

const SIDE_QUEST = {
  id: SQID, title: "Auntie Agatha's Errand", titleForList: "Auntie Agatha's Errand",
  tasks: [
    "Find the old well in the village on the Eastern Road.",
    "Search the depths beneath the well.",
    "Bring the Crystal of Darkness to Agatha in Saragosa.",
    "Survive Agatha's true form.",
  ],
  descriptions: [
    "Agatha, the magic shop owner in Saragosa, dropped a\n\"little trinket\" down the old well in the village on\nthe Eastern Road. She promised to make it worth your while.",
    "Beneath the well you found the \\c[3]Crystal of Darkness\\c[0].\nAn inscription warned: \"Let no one carry it back to her.\"",
    "The crystal was a piece of Agatha herself.\nWith it back, she showed her true form.",
    "The demon sank back into Agatha, and she's behind her\ncounter as if nothing happened. She paid you with\n\\c[3]Mephisto's Grasp\\c[0] and \\c[3]Robe of the Abyss\\c[0].",
  ],
  pointers: {
    1: [[49, "Old Well"]],
    2: [[NEW.wellB1, "Stairs down"], [NEW.wellB2, "Crystal of Darkness"]],
    3: [[35, "Agatha"]],
    4: [[35, "Agatha"]],
  },
};

// ================================================================= AMBIENT & DECOR PASS (all story/side maps)
// Ground clutter (walkable flora/gravel only), animated prop sprites, wandering animals, small looping
// on-tile animations and ambience BGS. Everything is additive: no existing tile or event is changed.
{
  const getMap = (id) => out[mapFile(id)] || (save(mapFile(id), clone(map(id))), out[mapFile(id)]);
  const rng = (seed) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const at = (m, z, x, y) => m.data[(z * m.height + y) * m.width + x];
  const kindOf = (t) => (t >= 2048 ? Math.floor((t - 2048) / 48) : -1);

  // small on-tile versions of stock animations (no sound: ambience should be quiet)
  ANIM.sparkle = smallAnim(96, "Ambient: sparkle", 30);
  ANIM.gust = smallAnim(91, "Ambient: leaf gust", 30);
  ANIM.drip = smallAnim(81, "Ambient: water drip", 22);
  ANIM.ember = smallAnim(66, "Ambient: embers", 18);
  ANIM.pulse = smallAnim(101, "Ambient: dark pulse", 30);
  ANIM.motes = smallAnim(119, "Ambient: motes of light", 45);

  // walkable, undecorated cells on real ground: grassy A2 kinds outdoors (never forest canopy, roads or
  // water), plain cave/stone floors in dungeons
  // returns "lush" (grass/moss), "dry" (dirt/sand) or null; dungeons: stone/cave floors count as "dry"
  const GROUND = {
    2: (t) => ([16, 25, 33, 39].includes(kindOf(t)) ? "lush" : [17, 24, 32].includes(kindOf(t)) ? "dry" : [18, 26, 34].includes(kindOf(t)) ? "road" : null),
    4: (t) => ((t >= 1536 && t < 2048) || [16, 18, 24, 26].includes(kindOf(t)) ? "dry" : null),
  };
  function groundCells(m, { pad = 1 } = {}) {
    const ok = GROUND[m.tilesetId] || (() => null), res = [];
    for (let y = pad; y < m.height - pad; y++) for (let x = pad; x < m.width - pad; x++) {
      if (!passable(m, x, y) || occupied(m, x, y)) continue;
      if (at(m, 1, x, y) || at(m, 2, x, y) || at(m, 3, x, y)) continue;
      const g = ok(at(m, 0, x, y));
      if (g) res.push([x, y, g]);
    }
    return res;
  }
  function scatter(id, sets, density) {
    const m = getMap(id), r = rng(id * 7919);
    let n = 0;
    for (const [x, y, g] of groundCells(m)) {
      const tiles = sets[g];
      if (!tiles || r() >= density) continue;
      const t = tiles[Math.floor(r() * tiles.length)];
      if (!t) continue; // 0 entries thin out sparse sets (roads)
      m.data[(2 * m.height + y) * m.width + x] = t;
      n++;
    }
    return n;
  }
  function pickCells(id, n, seed = 1) {
    const m = getMap(id), cells = groundCells(m), r = rng(id * 31 + seed), res = [];
    while (res.length < n && cells.length) res.push(cells.splice(Math.floor(r() * cells.length), 1)[0].slice(0, 2));
    return res;
  }
  // a parallel event that hops between cells, playing a small animation on each, with pauses
  function fxLoop(id, name, anim, cells, waits = [180, 260, 340], cond = null) {
    const m = getMap(id), list = [];
    cells.forEach(([x, y], i) => list.push(wait(waits[i % waits.length]), C(203, [0, 0, x, y, 0]), C(212, [0, anim, false])));
    const pages = [page({ trig: "parallel", pri: "below", through: true, list })];
    if (cond) pages.push(page({ cond, trig: "action", pri: "below", through: true }));
    addEvent(m, "Ambient FX: " + name, freeTile(m), pages);
  }
  function prop(id, name, xy, [img, idx], dir, { pri = "same", text = null } = {}) {
    const m = getMap(id);
    addEvent(m, name, xy, [page({ img: [img, idx], dir, fix: true, step: true, walk: false, pri, through: pri !== "same", list: text ? narr(...text) : [] })]);
  }
  function critter(id, name, near, [img, idx], lines) {
    const m = getMap(id);
    addEvent(m, name, spot(m, near[0], near[1], name), [page({ img: [img, idx], dir: 2, move: 1, list: narr(...lines) })]);
  }
  const bgsLow = (id, name, vol) => { const m = getMap(id); m.autoplayBgs = true; m.bgs = audio(name, vol); };

  // --- ground clutter
  const FLORA = { lush: [152, 153, 154, 155, 160, 161, 162, 163, 250, 252, 246, 171], dry: [152, 153, 154, 155, 171, 252], road: [171, 252, 171, 152, 0, 0] };
  const CAVE = { dry: [32, 33, 36, 39, 38] };
  const scattered = {};
  for (const id of [49, 53, 54, 55, 57, 59, 14, 10]) scattered[id] = scatter(id, FLORA, 0.09);
  for (const id of [12, 13, 77]) scattered[id] = scatter(id, CAVE, 0.07);
  log("  [ambient] clutter:", JSON.stringify(scattered));

  // --- roads & outdoors: occasional leaf gusts; the river village gets water ambience
  for (const id of [49, 53, 55, 57, 59]) fxLoop(id, "leaf gusts", ANIM.gust, pickCells(id, 5), [240, 360, 300, 420, 280]);
  bgsLow(49, "River", 35);
  bgsLow(57, "Wind1", 40);

  // --- animals
  critter(49, "Village dog", [16, 12], ["Nature", 3], ["The dog wags its tail at you."]);
  critter(49, "Village pig", [9, 21], ["Nature", 2], ["Oink."]);
  critter(49, "Village cat", [27, 11], ["Nature", 1], ["The cat stares at you, unimpressed."]);
  critter(54, "Crossroads dog", [12, 9], ["Nature", 0], ["The dog sniffs your boots, then trots off."]);
  critter(14, "Saragosa cat", [20, 31], ["Nature", 1], ["The cat flickers - for a moment there are", "two of it. Then just one again."]);
  critter(14, "Saragosa dog", [30, 40], ["Nature", 3], ["The dog barks at something only it can see."]);
  critter(46, "Guild cat", [11, 13], ["Nature", 1], ["The guild's cat ignores you completely."]);
  bgsLow(46, "People2", 30);
  bgsLow(NEW.innF1, "People1", 25);

  // --- Saragosa: time sparkles drifting through the streets until the beast is dead
  fxLoop(14, "time sparkles", ANIM.sparkle, pickCells(14, 8, 3), [150, 220, 190, 260], { sw: SW.beastDead });

  // --- Abandoned camp: smoke over the fire and embers
  prop(48, "Campfire smoke", [4, 7], ["!Other2", 6], 2, { pri: "above" });
  fxLoop(48, "embers", ANIM.ember, [[4, 8], [4, 8], [4, 8]], [120, 200, 160]);

  // --- Ruins and the beast's chamber
  bgsLow(13, "Darkness", 40);

  // --- Tower Tullus altar: motes of light around the pillar
  fxLoop(NEW.tower, "motes of light", ANIM.motes, pickCells(NEW.tower, 5, 5), [120, 180, 150]);

  // --- Magic shop: braziers behind the counter and drifting sparkles
  prop(35, "Purple brazier", [6, 4], ["!Other2", 7], 6);
  prop(35, "Blue brazier", [9, 4], ["!Other2", 7], 4);
  fxLoop(35, "magic sparkles", ANIM.sparkle, [[6, 6], [10, 7], [7, 8], [9, 6], [8, 7]], [140, 200, 170]);

  // --- Well: drips into the cistern channel; purple braziers and a pulse on the crystal in the sanctum
  fxLoop(NEW.wellB1, "drips", ANIM.drip, [[5, 9], [12, 10], [17, 9], [8, 10], [22, 10], [15, 9]], [90, 150, 120, 200]);
  prop(NEW.wellB1, "Brazier", [2, 11], ["!Other2", 7], 2);
  prop(NEW.wellB1, "Brazier", [22, 11], ["!Other2", 7], 2);
  prop(NEW.wellB2, "Purple brazier", [2, 4], ["!Other2", 7], 6);
  prop(NEW.wellB2, "Purple brazier", [14, 4], ["!Other2", 7], 6);
  fxLoop(NEW.wellB2, "crystal pulse", ANIM.pulse, [[8, 3]], [150], { sw: SW.agCrystal });
}

// --- solid leaf hedge: where a passable decoration tile sits on top of a hedge-top cell, the decoration's
// flags win and the cell stays walkable. Cover those cells with an invisible blocking event.
{
  const HEDGE = [2048 + 113 * 48, 2048 + 114 * 48];
  let n = 0;
  // every Outside map, including ones this build doesn't otherwise touch
  for (const f of fs.readdirSync(SRC).filter((k) => /^Map\d{3}\.json$/.test(k))) {
    const src = out[f] || rd(f);
    if (tilesets[src.tilesetId].tilesetNames[3] !== "Outside_A4") continue;
    // an existing solid event already blocks the cell; triggers (below/through) can share it with a blocker
    const solid = (m, x, y) => m.events.some((e) => e && e.x === x && e.y === y && e.pages.every((p) => p.priorityType === 1 && !p.through));
    const cells = [];
    for (let y = 0; y < src.height; y++) for (let x = 0; x < src.width; x++) {
      const t = [0, 1].map((z) => src.data[(z * src.height + y) * src.width + x]);
      if (t.some((v) => v >= HEDGE[0] && v < HEDGE[1]) && passable(src, x, y) && !solid(src, x, y)) cells.push([x, y]);
    }
    if (!cells.length) continue;
    const m = out[f] || (save(f, clone(src)), out[f]);
    for (const [x, y] of cells) {
      addEvent(m, "Hedge blocker", [x, y], [page({ trig: "action", pri: "same" })]);
      n++;
    }
  }
  log("  [hedge] blockers over decorated hedge cells:", n);
}

// --- keep wandering NPCs and animals out of doorways
// Every tile within 2 steps of a door/exit gets region 60, and every event that walks on its own
// (random movement, or a custom route with random steps) gets <Avoid Doors> (handled in Tullus_QuestUI.js).
// Standing NPCs and cutscene movement are untouched; tiles where an event starts are never marked,
// so wanderers that walk back home ("Move to Home") can always reach their spot.
{
  const REGION = 60, R = 2;
  const moves = (p) => p.moveType === 1 || p.moveType === 2 || (p.moveType === 3 && p.moveRoute.list.some((c) => c.code === 9 || c.code === 10));
  let maps = 0, tagged = 0;
  // original maps plus the ones this script creates (village houses, inn, well...)
  for (const f of new Set([...fs.readdirSync(SRC), ...Object.keys(out)].filter((f) => /^Map\d+\.json$/.test(f)))) {
    const m = out[f] || clone(rd(f));
    const wanderers = m.events.filter((e) => e && e.pages.some((p) => (p.image.characterName || p.image.tileId) && moves(p)));
    const doors = m.events.filter((e) => e && e.pages.some((p) => p.list.some((c) => c.code === 201)));
    if (!wanderers.length || !doors.length) continue;
    const W = m.width, H = m.height, at = (x, y) => (5 * H + y) * W + x;
    const nearDoor = (x, y) => doors.some((d) => Math.abs(d.x - x) + Math.abs(d.y - y) <= R);
    // a wanderer whose home is in a door area would stand guard there: move it to the nearest free tile outside
    for (const e of wanderers) {
      if (!nearDoor(e.x, e.y)) continue;
      const seen = new Set([e.x + "," + e.y]), q = [[e.x, e.y]];
      while (q.length) {
        const [x, y] = q.shift();
        if (!nearDoor(x, y) && !occupied(m, x, y)) { log(`  [doors] ${e.name} moved off a doorway (${e.x},${e.y}) -> (${x},${y})`); Object.assign(e, { x, y }); break; }
        for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen.has(nx + "," + ny) || !passable(m, nx, ny)) continue;
          seen.add(nx + "," + ny); q.push([nx, ny]);
        }
      }
    }
    const starts = new Set(m.events.filter(Boolean).map((e) => e.x + "," + e.y));
    for (const d of doors) for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = d.x + dx, y = d.y + dy;
      if (Math.abs(dx) + Math.abs(dy) > R || x < 0 || y < 0 || x >= W || y >= H) continue;
      if ((dx || dy) && starts.has(x + "," + y)) continue;
      if (m.data[at(x, y)] === 0) m.data[at(x, y)] = REGION;
    }
    for (const e of wanderers) if (!/<Avoid Doors>/.test(e.note || "")) { e.note = (e.note ? e.note + "\n" : "") + "<Avoid Doors>"; tagged++; }
    if (!out[f]) save(f, m);
    maps++;
  }
  log("  [doors] wanderers kept out of doorways:", tagged, "on", maps, "maps");
}

// --- plugin parameters (quests, pointer arrows, achievements)
{
  const plugSrc = path.join(SRC, "plugins.js.bak");
  const plugDst = path.join(DST, "..", "js", "plugins.js");
  const text = fs.readFileSync(plugSrc, "utf8");
  const plugins = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1));
  const S = JSON.stringify;
  const qs = plugins.find((p) => p.name === "PKD_SimpleQuestSystem").parameters;
  const tasks = [
    "Meet the Guildmaster in his office.",
    "Travel east along the Eastern Road.",
    "Rest for the night at the Crossroads Inn.",
    "Search the abandoned camp.",
    "Look out from the old watchtower.",
    "Reach Uri's town.",
    "Question the townsfolk (\\V[41]/3).",
    "Tell Uri what you saw.",
    "Descend into the ruins beneath the town.",
    "Find the source of the disturbance.",
    "Bring the skull to Uri at the Town Hall.",
    "Say farewell at the south gate.",
  ];
  const descriptions = [
    "You've arrived at the Adventurer's Guild.\nThe Guildmaster is said to be expecting someone...",
    "A town east of the Guild has asked for help.\nDays disappear, seasons change overnight, and people\nremember things that haven't happened.\nTheir elder, \\c[6]Uri\\c[0], specifically requested an adventurer.",
    "Uri's town flickers between seasons and decades.\nPeople are disappearing - not from the town,\nbut from time. Something beneath the town is responsible.",
    "The creature is dead. For the first time in weeks,\nthe town exists in a single moment.\nUri is waiting at the Town Hall.",
    "As you left, a blinding light swept the town away.\nYou stand in its ruins... one hundred years earlier.\n\\c[8]Again...\\c[0]",
  ];
  const quests = JSON.parse(qs["sqsQuests:structA"]).filter((q) => ![QID, SQID].includes(JSON.parse(q).id));
  quests.push(S({
    id: QID, title: "Chapter I: The Town That Wasn't", titleForList: "The Town That Wasn't", titleImage: "questTitle",
    "tasks:strA": S(tasks), "descriptions:strA": S(descriptions.map((d) => S(d))),
    "priority:int": "10", "difficulty:int": "2", categoryId: "Main", "onCompleted:int": "0", "onFailed:int": "0", "autoConditions:struct": "",
  }));
  quests.push(S({
    id: SQID, title: SIDE_QUEST.title, titleForList: SIDE_QUEST.titleForList, titleImage: "questTitle",
    "tasks:strA": S(SIDE_QUEST.tasks), "descriptions:strA": S(SIDE_QUEST.descriptions.map((d) => S(d))),
    "priority:int": "5", "difficulty:int": "3", categoryId: "Side", "onCompleted:int": "0", "onFailed:int": "0", "autoConditions:struct": "",
  }));
  qs["sqsQuests:structA"] = S(quests);
  const id = (m, n) => (typeof n === "number" ? n : evNamed(m, n).id);
  const pointers = {
    1: [[46, 6], [47, "Guildmaster"]],
    2: [[46, 7], [49, 2], [53, 2]],
    3: [[54, 3], [NEW.innF1, "Innkeeper"]],
    4: [[54, 5], [48, "Journal"]],
    5: [[48, 5], [55, 5], [57, 4], [56, 4], [58, "Spyglass"]],
    6: [[57, 7], [59, 4]],
    7: [[14, "Resident (daughter)"]],
    8: [[14, 34], [52, "Uri"]],
    9: [[52, "Cellar hatch"]],
    10: [[11, 20], [12, 2], [13, "Boss encounter"]],
    11: [[13, "Boss encounter"], [14, 34], [52, "Uri"]],
    12: [[52, 3], [14, "Farewell"]],
  };
  const ptr = S({
    questId: QID,
    "pointsData:structA": S(Object.entries(pointers).map(([t, pts]) => S({
      "taskIndex:int": String(t),
      "points:structA": S(pts.map(([m, n]) => S({ "mapId:int": String(m), "evId:int": String(id(m, n)) }))),
    }))),
  });
  const ptrs = JSON.parse(qs["sqsPointers:structA"] || "[]").filter((p) => ![QID, SQID].includes(JSON.parse(p).questId));
  const sptr = S({
    questId: SQID,
    "pointsData:structA": S(Object.entries(SIDE_QUEST.pointers).map(([t, pts]) => S({
      "taskIndex:int": String(t),
      "points:structA": S(pts.map(([m, n]) => S({ "mapId:int": String(m), "evId:int": String(id(m, n)) }))),
    }))),
  });
  qs["sqsPointers:structA"] = S([...ptrs, ptr, sptr]);

  const ach = plugins.find((p) => p.name === "PKD_SimpleAchievements").parameters;
  const list = JSON.parse(ach["achievements:structA"]).filter((a) => !/^ch1_/.test(JSON.parse(a).id));
  const mk = (aid, name, desc, img, hidden, me) => S({ id: aid, name, description: desc, unlocked_image: img, locked_image: "achievement_locked", "is_hidden:b": String(hidden), unlockAchievementME: me, unlockPreviewImagePosition: "topRight", "unlockPreviewAnimation:int": "0", extraImage: "" });
  list.push(mk("ch1_beast", "Fracture Mended", "Defeated the Time Beast beneath Uri's town.", "achievement_example3", false, "Item"));
  list.push(mk("ch1_vision", "Through the Glass", "Saw the town's other times through the watchtower spyglass.", "achievement_example", false, "Item"));
  list.push(mk("ch1_camp", "Something in the Woods", "Survived the ambush at the abandoned camp.", "achievement_example", false, "Item"));
  list.push(mk("ch1_party", "Full Company", "Evie, Lance and Tav joined your party.", "achievement_example2", false, "Item"));
  list.push(mk("ch1_clues", "Asking Around", "Questioned all three residents of Saragosa.", "achievement_example", false, "Item"));
  list.push(mk("ch1_flawless", "Untouched by Time", "Defeated the Time Beast with the whole party still standing.", "achievement_example3", false, "Item"));
  list.push(mk("ch1_agatha", "Auntie's Favourite", "Survived Auntie Agatha's true form.", "achievement_example2", true, "Mystery"));
  list.push(mk("ch1_complete", "Again...", "Completed Chapter I: The Town That Wasn't.", "achievement_example2", true, "Mystery"));
  ach["achievements:structA"] = S(list);

  // Tullus_QuestUI: tracker hidden by default, Shift+J toggle, opt-in quest markers
  const qsIdx = plugins.findIndex((p) => p.name === "PKD_SimpleQuestSystem");
  if (!plugins.some((p) => p.name === "Tullus_QuestUI"))
    plugins.splice(qsIdx + 1, 0, { name: "Tullus_QuestUI", status: true, description: "[Tullus] Quest tracker toggle (Shift+J) and optional quest markers.", parameters: {} });
  // Options > General > "Quest Markers" (OptionsCore), default OFF
  const oc = plugins.find((p) => p.name === "VisuMZ_1_OptionsCore").parameters;
  const cats = JSON.parse(oc["Categories:arraystruct"]);
  const gi = cats.findIndex((c) => JSON.parse(c)["Name:str"] === "General");
  const general = JSON.parse(cats[gi]);
  // "Random Encounters" is a playtest tool: drop it from General (Playtest > Random Encounters stays)
  const opts = JSON.parse(general["List:arraystruct"]).filter((o) => !["questMarkers", "randomEncounters"].includes(JSON.parse(o)["Symbol:str"]));
  const base = JSON.parse(opts.find((o) => JSON.parse(o)["Symbol:str"] === "alwaysDash"));
  const marker = { ...base, "Symbol:str": "questMarkers", "Icon:num": "190", "TextStr:str": "Quest Markers", "TextJS:func": S("return 'Quest Markers';"),
    "DefaultJS:func": S("const config = arguments[0];\nconst symbol = arguments[1];\nConfigManager[symbol] = false;"),
    "LoadJS:func": S("const config = arguments[0];\nconst symbol = arguments[1];\nConfigManager[symbol] = config[symbol] === true;") };
  const after = opts.findIndex((o) => JSON.parse(o)["Symbol:str"] === "questTrackerPosition");
  opts.splice(after + 1, 0, S(marker));
  general["List:arraystruct"] = S(opts);
  cats[gi] = S(general);
  oc["Categories:arraystruct"] = S(cats);

  const body = "// Generated by RPG Maker.\n// Do not edit this file directly.\nvar $plugins =\n[\n" + plugins.map((p) => S(p)).join(",\n") + "\n];\n";
  fs.writeFileSync(plugDst, body);
  log("updated js/plugins.js (quest, pointers, achievements)");
}

// ================================================================= write
for (const f of fs.readdirSync(SRC)) if (!out[f] && f.endsWith(".json")) fs.copyFileSync(path.join(SRC, f), path.join(DST, f));
for (const [f, data] of Object.entries(out)) fs.writeFileSync(path.join(DST, f), JSON.stringify(data));
log("wrote", Object.keys(out).length, "changed files:", Object.keys(out).join(", "));
