/* ===================================================================
   progression.js — XP/levels, perks, credits, weapon unlocks &
   upgrades, campaign completion, difficulty. Owns all save data.
   =================================================================== */
(function (G) {
  "use strict";

  var PERKS = [
    { id: "vitality",   name: "VITALITY",       max: 5, desc: "+20 max armor per rank" },
    { id: "marksman",   name: "MARKSMAN",       max: 5, desc: "+10% weapon damage per rank" },
    { id: "fleet",      name: "FLEET-FOOTED",   max: 3, desc: "+8% movement speed per rank" },
    { id: "quickdraw",  name: "QUICKDRAW",      max: 3, desc: "+15% reload speed per rank" },
    { id: "bandolier",  name: "BANDOLIER",      max: 3, desc: "+25% reserve ammo per rank" },
    { id: "medic",      name: "NANO-MEDIC",     max: 3, desc: "Faster, earlier armor regen" },
    { id: "demolition", name: "DEMOLITIONS",    max: 3, desc: "+1 grenade & bigger blasts per rank" },
    { id: "vampire",    name: "LEECH FIELD",    max: 3, desc: "Heal on kill (per rank)" },
  ];

  // Weapon store: unlock cost (0 = owned from start) + 3 upgrade tracks.
  var WEAPON_SHOP = {
    rifle:   { unlock: 0,    order: 0 },
    scatter: { unlock: 900,  order: 1 },
    smg:     { unlock: 1400, order: 2 },
    rail:    { unlock: 2200, order: 3 },
    plasma:  { unlock: 3200, order: 4 },
    phaser:  { unlock: 4200, order: 5 },
    autosg:  { unlock: 2600, order: 6 },
    gl:      { unlock: 3600, order: 7 },
    antiintel: { unlock: 5200, order: 8 },
  };
  var UPGRADE_TRACKS = ["damage", "capacity", "handling"];
  var UPGRADE_COST = [400, 800, 1500]; // cost per rank (rank 1..3)

  var DIFFICULTIES = {
    recruit:  { name: "RECRUIT",  hp: 0.7, dmg: 0.6, reward: 0.9 },
    soldier:  { name: "SOLDIER",  hp: 1.0, dmg: 1.0, reward: 1.0 },
    veteran:  { name: "VETERAN",  hp: 1.35, dmg: 1.4, reward: 1.3 },
    legend:   { name: "LEGEND",   hp: 1.8, dmg: 1.9, reward: 1.7 },
  };

  function Progression() {
    this.perkDefs = PERKS;
    this.weaponShop = WEAPON_SHOP;
    this.upgradeTracks = UPGRADE_TRACKS;
    this.difficulties = DIFFICULTIES;
    this.reset(false);
  }

  Progression.prototype.reset = function (save) {
    this.level = 1;
    this.xp = 0;
    this.skillPoints = 0;
    this.credits = 0;
    this.perks = {};
    this.unlocks = { rifle: true };
    this.upgrades = {};       // weaponId -> {damage,capacity,handling}
    this.completed = {};      // missionId -> {best: credits/score, time}
    this.difficulty = "soldier";
    var self = this;
    PERKS.forEach(function (p) { self.perks[p.id] = 0; });
    if (save) this.save();
  };

  // XP required to REACH the given level from the previous one.
  Progression.prototype.xpForLevel = function (level) {
    return Math.floor(80 * Math.pow(level, 1.45));
  };
  Progression.prototype.xpToNext = function () { return this.xpForLevel(this.level); };

  Progression.prototype.addXp = function (amount) {
    this.xp += amount;
    var leveled = 0;
    while (this.xp >= this.xpToNext()) {
      this.xp -= this.xpToNext();
      this.level++;
      this.skillPoints++;
      leveled++;
    }
    return leveled; // number of levels gained
  };

  Progression.prototype.addCredits = function (n) { this.credits += Math.round(n); };
  Progression.prototype.spend = function (n) {
    if (this.credits < n) return false;
    this.credits -= n; return true;
  };

  // ---- Perks ----
  Progression.prototype.perkLevel = function (id) { return this.perks[id] || 0; };
  Progression.prototype.perkDef = function (id) {
    for (var i = 0; i < PERKS.length; i++) if (PERKS[i].id === id) return PERKS[i];
    return null;
  };
  Progression.prototype.canBuyPerk = function (id) {
    var d = this.perkDef(id);
    return d && this.skillPoints > 0 && this.perkLevel(id) < d.max;
  };
  Progression.prototype.buyPerk = function (id) {
    if (!this.canBuyPerk(id)) return false;
    this.perks[id]++; this.skillPoints--;
    this.save();
    return true;
  };

  // ---- Weapons ----
  Progression.prototype.isUnlocked = function (id) { return !!this.unlocks[id]; };
  Progression.prototype.unlockCost = function (id) { return WEAPON_SHOP[id] ? WEAPON_SHOP[id].unlock : Infinity; };
  Progression.prototype.buyWeapon = function (id) {
    if (this.isUnlocked(id)) return false;
    var cost = this.unlockCost(id);
    if (!this.spend(cost)) return false;
    this.unlocks[id] = true; this.save();
    return true;
  };
  Progression.prototype.upgradeLevel = function (id, track) {
    return (this.upgrades[id] && this.upgrades[id][track]) || 0;
  };
  Progression.prototype.upgradeCost = function (id, track) {
    var lvl = this.upgradeLevel(id, track);
    if (lvl >= 3) return Infinity;
    return UPGRADE_COST[lvl];
  };
  Progression.prototype.buyUpgrade = function (id, track) {
    var lvl = this.upgradeLevel(id, track);
    if (lvl >= 3) return false;
    var cost = this.upgradeCost(id, track);
    if (!this.spend(cost)) return false;
    if (!this.upgrades[id]) this.upgrades[id] = {};
    this.upgrades[id][track] = lvl + 1;
    this.save();
    return true;
  };

  // ---- Derived player stats ----
  Progression.prototype.maxHealth = function () { return 100 + this.perkLevel("vitality") * 20; };
  Progression.prototype.damageMul = function () { return 1 + this.perkLevel("marksman") * 0.10; };
  Progression.prototype.speedMul = function () { return 1 + this.perkLevel("fleet") * 0.08; };
  Progression.prototype.reloadMul = function () { return 1 - this.perkLevel("quickdraw") * 0.15; };
  Progression.prototype.reserveMul = function () { return 1 + this.perkLevel("bandolier") * 0.25; };
  Progression.prototype.regenLevel = function () { return this.perkLevel("medic"); };
  Progression.prototype.grenadeBonus = function () { return this.perkLevel("demolition"); };
  Progression.prototype.leechLevel = function () { return this.perkLevel("vampire"); };

  // Per-weapon derived multipliers (base marksman applies globally too)
  Progression.prototype.weaponDamageMul = function (id) { return (1 + this.upgradeLevel(id, "damage") * 0.18) * this.damageMul(); };
  Progression.prototype.weaponMagMul = function (id) { return 1 + this.upgradeLevel(id, "capacity") * 0.30; };
  Progression.prototype.weaponHandlingMul = function (id) { return 1 - this.upgradeLevel(id, "handling") * 0.15; }; // lower = faster reload / rof

  Progression.prototype.diff = function () { return DIFFICULTIES[this.difficulty]; };
  Progression.prototype.setDifficulty = function (id) { if (DIFFICULTIES[id]) { this.difficulty = id; this.save(); } };

  // ---- Mission completion ----
  Progression.prototype.completeMission = function (missionId, credits, time) {
    var prev = this.completed[missionId];
    if (!prev || credits > prev.best) this.completed[missionId] = { best: credits, time: time };
    else if (time < prev.time) prev.time = time;
    this.save();
  };
  Progression.prototype.isComplete = function (missionId) { return !!this.completed[missionId]; };
  Progression.prototype.completedCount = function () { return Object.keys(this.completed).length; };

  // A mission is unlocked if it's the first, or the previous one is complete.
  Progression.prototype.isUnlockedMission = function (missionId) {
    var all = G.campaign.allMissions();
    var idx = G.campaign.missionIndex(missionId);
    if (idx <= 0) return true;
    return this.isComplete(all[idx - 1].mission.id);
  };

  // ---- Persistence ----
  Progression.prototype.save = function () {
    try {
      localStorage.setItem("starfall.campaign", JSON.stringify({
        v: 2, level: this.level, xp: this.xp, skillPoints: this.skillPoints,
        credits: this.credits, perks: this.perks, unlocks: this.unlocks,
        upgrades: this.upgrades, completed: this.completed, difficulty: this.difficulty,
      }));
    } catch (e) { /* ignore */ }
  };
  Progression.prototype.load = function () {
    try {
      var raw = localStorage.getItem("starfall.campaign");
      if (!raw) return;
      var d = JSON.parse(raw);
      this.level = d.level || 1;
      this.xp = d.xp || 0;
      this.skillPoints = d.skillPoints || 0;
      this.credits = d.credits || 0;
      this.perks = Object.assign({}, this.perks, d.perks || {});
      this.unlocks = Object.assign({ rifle: true }, d.unlocks || {});
      this.upgrades = d.upgrades || {};
      this.completed = d.completed || {};
      this.difficulty = d.difficulty || "soldier";
    } catch (e) { /* ignore */ }
  };
  Progression.prototype.wipe = function () {
    try { localStorage.removeItem("starfall.campaign"); } catch (e) {}
    this.reset(true);
  };

  G.progression = new Progression();
})(window.GAME);
