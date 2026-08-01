/* ===================================================================
   armory.js — between-mission shop: perks, weapon unlocks & upgrades,
   difficulty. Reads/writes G.progression.
   =================================================================== */
(function (G) {
  "use strict";

  var WEAPON_NAMES = {
    rifle: "PULSE RIFLE", scatter: "SCATTER GUN", smg: "NEEDLER SMG",
    rail: "RAILGUN", plasma: "NOVA LANCE", phaser: "ARC PHASER",
    autosg: "RIOT SHOTGUN", gl: "THUMPER GL", antiintel: "DISCORD BEAM",
  };
  var WEAPON_DESC = {
    rifle: "Reliable full-auto. Balanced damage and range.",
    scatter: "Close-range devastation. 9 pellets per shell.",
    smg: "Blistering fire rate, big magazine, low per-hit damage.",
    rail: "One-shot precision. Massive damage, tiny magazine.",
    plasma: "Explosive plasma bolts with splash damage.",
    phaser: "Continuous energy beam — hold to melt. Overheats if held too long; no reload.",
    autosg: "Full-auto scattergun — 12 pellets a shell, wider and faster than the Scatter Gun.",
    gl: "Lobs arcing grenade rounds that explode on impact with splash damage.",
    antiintel: "Anti-intelligence beam: turns an alien against its own kind. Only 3 charges per mission — aim precisely.",
  };
  var TRACK_NAMES = { damage: "DAMAGE", capacity: "MAG SIZE", handling: "HANDLING" };

  function Armory() {}

  Armory.prototype.render = function () {
    var body = G.$id("armory-body");
    var P = G.progression;
    var html = "";

    // Header
    html += '<div class="armory-header">' +
      "◈ <b style='color:#ffcc44'>" + G.util.commas(P.credits) + "</b> credits" +
      " &nbsp;·&nbsp; LVL <b>" + P.level + "</b>" +
      " &nbsp;·&nbsp; <span style='color:#55ff88'>" + P.skillPoints + " skill point" + (P.skillPoints === 1 ? "" : "s") + "</span>" +
      "</div>";

    // Perks
    html += '<div class="armory-section"><h3>PERKS <span class="sub">(spend skill points)</span></h3><div class="perk-grid">';
    P.perkDefs.forEach(function (perk) {
      var lvl = P.perkLevel(perk.id);
      var pips = "";
      for (var i = 0; i < perk.max; i++) pips += '<span class="pip' + (i < lvl ? " on" : "") + '"></span>';
      var can = P.canBuyPerk(perk.id);
      var maxed = lvl >= perk.max;
      html += '<div class="perk-item">' +
        '<div class="perk-top"><span class="perk-name">' + perk.name + '</span><span class="pips">' + pips + '</span></div>' +
        '<div class="perk-desc">' + perk.desc + '</div>' +
        '<button class="buy-btn' + (can ? "" : " disabled") + '" data-perk="' + perk.id + '"' + (can ? "" : " disabled") + '>' +
        (maxed ? "MAXED" : (can ? "UPGRADE (1 pt)" : "NEED POINT")) + '</button>' +
        '</div>';
    });
    html += "</div></div>";

    // Weapons
    html += '<div class="armory-section"><h3>ARMORY <span class="sub">(spend credits)</span></h3><div class="weapon-grid">';
    Object.keys(P.weaponShop).sort(function (a, b) { return P.weaponShop[a].order - P.weaponShop[b].order; }).forEach(function (id) {
      var owned = P.isUnlocked(id);
      html += '<div class="weapon-item">' +
        '<div class="w-name">' + WEAPON_NAMES[id] + (owned ? "" : ' <span class="w-locked">LOCKED</span>') + '</div>' +
        '<div class="w-desc">' + WEAPON_DESC[id] + '</div>';
      if (!owned) {
        var cost = P.unlockCost(id);
        var afford = P.credits >= cost;
        html += '<button class="buy-btn' + (afford ? "" : " disabled") + '" data-unlock="' + id + '"' + (afford ? "" : " disabled") + '>UNLOCK — ◈ ' + cost + '</button>';
      } else {
        html += '<div class="upgrade-tracks">';
        P.upgradeTracks.forEach(function (track) {
          var lvl = P.upgradeLevel(id, track);
          var maxed = lvl >= 3;
          var cost = P.upgradeCost(id, track);
          var afford = !maxed && P.credits >= cost;
          var pips = "";
          for (var i = 0; i < 3; i++) pips += '<span class="pip' + (i < lvl ? " on" : "") + '"></span>';
          html += '<div class="track"><span class="track-name">' + TRACK_NAMES[track] + '</span><span class="pips">' + pips + '</span>' +
            '<button class="mini-btn' + (afford ? "" : " disabled") + '" data-up="' + id + '" data-track="' + track + '"' + (afford ? "" : " disabled") + '>' +
            (maxed ? "MAX" : "◈ " + cost) + '</button></div>';
        });
        html += "</div>";
      }
      html += "</div>";
    });
    html += "</div></div>";

    // Difficulty
    html += '<div class="armory-section"><h3>DIFFICULTY</h3><div class="diff-row">';
    Object.keys(P.difficulties).forEach(function (id) {
      var d = P.difficulties[id];
      var active = P.difficulty === id;
      html += '<button class="diff-btn' + (active ? " active" : "") + '" data-diff="' + id + '">' + d.name +
        '<span class="diff-meta">HP ×' + d.hp + " · DMG ×" + d.dmg + " · ◈ ×" + d.reward + "</span></button>";
    });
    html += "</div></div>";

    body.innerHTML = html;
    this._wire();
    G.game._refreshTopStats();
  };

  Armory.prototype._wire = function () {
    var self = this, P = G.progression;
    G.$id("armory-body").querySelectorAll("[data-perk]").forEach(function (btn) {
      btn.addEventListener("click", function () { if (P.buyPerk(btn.getAttribute("data-perk"))) { G.audio.pickup(); self.render(); } });
    });
    G.$id("armory-body").querySelectorAll("[data-unlock]").forEach(function (btn) {
      btn.addEventListener("click", function () { if (P.buyWeapon(btn.getAttribute("data-unlock"))) { G.audio.pickup(); self.render(); } });
    });
    G.$id("armory-body").querySelectorAll("[data-up]").forEach(function (btn) {
      btn.addEventListener("click", function () { if (P.buyUpgrade(btn.getAttribute("data-up"), btn.getAttribute("data-track"))) { G.audio.pickup(); self.render(); } });
    });
    G.$id("armory-body").querySelectorAll("[data-diff]").forEach(function (btn) {
      btn.addEventListener("click", function () { P.setDifficulty(btn.getAttribute("data-diff")); G.audio.click ? G.audio.click() : 0; self.render(); });
    });
  };

  G.armory = new Armory();
})(window.GAME);
