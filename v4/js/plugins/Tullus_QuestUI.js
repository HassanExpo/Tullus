/*:
 * @target MZ
 * @plugindesc [Tullus] Quest tracker toggle (Shift+J), optional quest markers, ambient NPC helper.
 * @author Tullus
 * @base PKD_SimpleQuestSystem
 * @orderAfter PKD_SimpleQuestSystem
 * @orderAfter VisuMZ_1_OptionsCore
 *
 * @help
 * - The on-map active quest tracker starts hidden in a new game.
 * - Shift + J toggles the tracker on/off (plain J still opens the journal).
 * - Quest marker arrows only appear when Options > General > "Quest Markers"
 *   is ON (ConfigManager.questMarkers, default OFF). The option entry itself
 *   lives in VisuMZ_1_OptionsCore's parameters.
 */
(() => {
  "use strict";

  // ------------------------------------------------------------ config option
  ConfigManager.questMarkers = false;
  const _makeData = ConfigManager.makeData;
  ConfigManager.makeData = function () {
    const config = _makeData.call(this);
    config.questMarkers = this.questMarkers;
    return config;
  };
  const _applyData = ConfigManager.applyData;
  ConfigManager.applyData = function (config) {
    _applyData.call(this, config);
    this.questMarkers = config.questMarkers === true;
  };

  // ------------------------------------------------------ tracker hidden by default
  const _sysInit = Game_System.prototype.initialize;
  Game_System.prototype.initialize = function () {
    _sysInit.call(this);
    this._sqsIsTaskWindowDisabled = true;
  };

  const isTrackerShown = () => !$gameSystem._sqsIsTaskWindowDisabled;
  window.TullusToggleQuestTracker = function () {
    if (isTrackerShown()) SQSM.HideMapQuestsList();
    else SQSM.ShowMapQuestsList();
    SoundManager.playCursor();
  };

  // ------------------------------------------------------------- Shift + J
  // PKD's handler opens the journal on J; with Shift held we toggle the tracker instead.
  const _openByButton = Scene_Map.prototype.updateSQSOpenByButtonBody;
  Scene_Map.prototype.updateSQSOpenByButtonBody = function () {
    if (!$gameMessage.isBusy() && !$gameMap.isEventRunning() && Input.isPressed("shift") && Input.isTriggered("j")) {
      window.TullusToggleQuestTracker();
      return;
    }
    _openByButton.call(this);
  };

  // ------------------------------------------------------ ambient NPC "ghost" step
  // Move-route script `this._tullusGhost = true` lets an event pass through OTHER
  // events (walls and the player still block) - used while wandering NPCs walk home
  // so two neighbours that swapped tiles can't deadlock.
  const _collidedEvents = Game_Event.prototype.isCollidedWithEvents;
  Game_Event.prototype.isCollidedWithEvents = function (x, y) {
    if (this._tullusGhost) return false;
    return _collidedEvents.call(this, x, y);
  };

  // ------------------------------------------------------ keep wanderers out of doorways
  // Events whose note has <Avoid Doors> (wandering NPCs and animals, set by the build script)
  // never step onto region 60, which marks the tiles around doors and map exits.
  const DOOR_REGION = 60;
  const _eventMapPassable = Game_Event.prototype.isMapPassable;
  Game_Event.prototype.isMapPassable = function (x, y, d) {
    const data = this.event();
    if (data && data.meta && data.meta["Avoid Doors"]) {
      const x2 = $gameMap.roundXWithDirection(x, d), y2 = $gameMap.roundYWithDirection(y, d);
      if ($gameMap.regionId(x2, y2) === DOOR_REGION) return false;
    }
    return _eventMapPassable.call(this, x, y, d);
  };

  // ------------------------------------------------------------ quest markers
  const _loadPoints = Scene_Map.prototype.loadSQSPoints;
  Scene_Map.prototype.loadSQSPoints = function () {
    if (!ConfigManager.questMarkers) {
      if (this._spriteset && this._spriteset.sqClearQuestNavigator) this._spriteset.sqClearQuestNavigator();
      return;
    }
    _loadPoints.call(this);
  };
})();
