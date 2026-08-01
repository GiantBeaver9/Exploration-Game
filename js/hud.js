/* ===================================================================
   hud.js — updates the DOM overlay during a mission
   =================================================================== */
(function (G) {
  "use strict";

  function HUD() {
    this.el = {};
  }

  HUD.prototype.init = function () {
    var ids = ["hud", "objective-text", "objective-progress", "planet-name", "wave-num", "enemies-left",
      "health-bar", "health-num", "weapon-name", "ammo-mag", "ammo-reserve",
      "reloading", "score-num", "killfeed", "toast", "hitmarker", "damage-vignette",
      "crosshair", "radar-blips", "boss-bar", "boss-name", "boss-fill",
      "xp-fill", "level-num", "nade-count", "waypoint", "waypoint-dist",
      "wave-label", "enemies-label", "heat-wrap", "heat-fill", "heat-label",
      "ammo-count", "mindlock", "dash-ind", "dash-fill", "dash-flash", "weakpoint"];
    var self = this;
    ids.forEach(function (id) { self.el[id] = G.$id(id); });
  };

  HUD.prototype.show = function () { this.el["hud"].classList.remove("hidden"); };
  HUD.prototype.hide = function () { this.el["hud"].classList.add("hidden"); };

  HUD.prototype.setObjective = function (txt) { this.el["objective-text"].textContent = txt; };
  HUD.prototype.setObjectiveProgress = function (txt) {
    var e = this.el["objective-progress"];
    if (!e) return;
    e.textContent = txt || "";
    e.classList.toggle("hidden", !txt);
  };
  HUD.prototype.setPlanet = function (name) { this.el["planet-name"].textContent = name; };
  HUD.prototype.setWave = function (n) { this.el["wave-num"].textContent = n; };
  HUD.prototype.setEnemies = function (n) { this.el["enemies-left"].textContent = n; };
  HUD.prototype.setScore = function (n) { this.el["score-num"].textContent = G.util.commas(n); };

  HUD.prototype.setHealth = function (hp, max) {
    var pct = G.util.clamp(hp / max, 0, 1) * 100;
    this.el["health-bar"].style.width = pct + "%";
    this.el["health-num"].textContent = Math.max(0, Math.ceil(hp));
    if (pct < 33) this.el["health-bar"].classList.add("low");
    else this.el["health-bar"].classList.remove("low");
  };

  HUD.prototype.setWeapon = function (name) { this.el["weapon-name"].textContent = name; };
  HUD.prototype.setAmmo = function (mag, reserve) {
    this.el["ammo-mag"].textContent = mag;
    this.el["ammo-reserve"].textContent = reserve;
    var sep = this.el["ammo-count"].querySelector(".ammo-sep");
    if (sep) sep.style.visibility = "visible";
    this.el["ammo-reserve"].style.display = "";
  };
  HUD.prototype.setAmmoText = function (mag, reserve) {
    this.el["ammo-mag"].textContent = mag;
    this.el["ammo-reserve"].textContent = reserve;
    var sep = this.el["ammo-count"].querySelector(".ammo-sep");
    if (sep) sep.style.visibility = reserve ? "visible" : "hidden";
    this.el["ammo-reserve"].style.display = reserve ? "" : "none";
  };
  // Beam heat gauge
  HUD.prototype.showHeat = function (on) { if (this.el["heat-wrap"]) this.el["heat-wrap"].classList.toggle("hidden", !on); };
  HUD.prototype.setHeat = function (pct, overheated) {
    if (!this.el["heat-fill"]) return;
    this.el["heat-fill"].style.width = G.util.clamp(pct, 0, 1) * 100 + "%";
    this.el["heat-fill"].classList.toggle("hot", overheated || pct > 0.8);
    if (this.el["heat-label"]) this.el["heat-label"].textContent = overheated ? "OVERHEAT — COOLING" : "HEAT";
  };
  // Psion mind-lock overlay
  HUD.prototype.mindLock = function (on) { if (this.el["mindlock"]) this.el["mindlock"].classList.toggle("hidden", !on); };

  // Dodge dash indicator + flash
  HUD.prototype.setDash = function (ready, frac) {
    if (!this.el["dash-ind"]) return;
    this.el["dash-ind"].classList.toggle("ready", ready);
    if (this.el["dash-fill"]) this.el["dash-fill"].style.width = G.util.clamp(frac, 0, 1) * 100 + "%";
  };
  HUD.prototype.dashFlash = function () {
    var f = this.el["dash-flash"]; if (!f) return;
    f.classList.remove("show"); void f.offsetWidth; f.classList.add("show");
  };

  // Boss weak-point callout
  HUD.prototype.weakPoint = function (on) { if (this.el["weakpoint"]) this.el["weakpoint"].classList.toggle("hidden", !on); };
  HUD.prototype.setReloading = function (on) {
    this.el["reloading"].classList.toggle("hidden", !on);
  };

  HUD.prototype.aim = function (on) {
    this.el["crosshair"].classList.toggle("wide", !on && false); // crosshair tightens on aim
    if (on) this.el["crosshair"].classList.remove("wide");
  };
  HUD.prototype.crosshairKick = function () {
    var c = this.el["crosshair"];
    c.classList.add("wide");
    var self = this;
    clearTimeout(this._chT);
    this._chT = setTimeout(function () { c.classList.remove("wide"); }, 90);
  };

  HUD.prototype.hitmarker = function (kill) {
    var h = this.el["hitmarker"];
    h.classList.remove("show", "kill");
    // force reflow to restart animation
    void h.offsetWidth;
    if (kill) h.classList.add("kill");
    h.classList.add("show");
  };

  HUD.prototype.damage = function () {
    var v = this.el["damage-vignette"];
    v.classList.add("hit");
    var self = this;
    clearTimeout(this._dmgT);
    this._dmgT = setTimeout(function () { v.classList.remove("hit"); }, 80);
  };

  HUD.prototype.killfeed = function (text) {
    var kf = this.el["killfeed"];
    var e = document.createElement("div");
    e.className = "kill-entry";
    e.innerHTML = text;
    kf.appendChild(e);
    setTimeout(function () {
      e.style.transition = "opacity 0.4s";
      e.style.opacity = "0";
      setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 420);
    }, 3200);
    // Cap entries
    while (kf.children.length > 5) kf.removeChild(kf.firstChild);
  };

  HUD.prototype.toast = function (main, sub) {
    var t = this.el["toast"];
    t.innerHTML = main + (sub ? '<span class="sub">' + sub + "</span>" : "");
    t.classList.remove("show");
    void t.offsetWidth;
    t.classList.add("show");
  };

  // ---- Boss health bar ----
  HUD.prototype.showBoss = function (name, frac) {
    if (this.el["boss-bar"]) {
      this.el["boss-bar"].classList.remove("hidden");
      this.el["boss-name"].textContent = name;
      this.el["boss-fill"].style.width = G.util.clamp(frac, 0, 1) * 100 + "%";
    }
  };
  HUD.prototype.hideBoss = function () { if (this.el["boss-bar"]) this.el["boss-bar"].classList.add("hidden"); };

  // ---- XP / level ----
  HUD.prototype.setLevel = function (level, xpFrac) {
    if (this.el["level-num"]) this.el["level-num"].textContent = level;
    if (this.el["xp-fill"]) this.el["xp-fill"].style.width = G.util.clamp(xpFrac, 0, 1) * 100 + "%";
  };

  HUD.prototype.setGrenades = function (n) { if (this.el["nade-count"]) this.el["nade-count"].textContent = n; };

  // Wave/hostiles labels can be repurposed (e.g. hidden in boss missions)
  HUD.prototype.setWaveVisible = function (on) {
    ["wave-label", "wave-num", "enemies-label", "enemies-left"].forEach(function (id) {
      var e = this.el[id]; if (e) e.classList.toggle("hidden", !on);
    }, this);
  };

  // ---- On-screen objective waypoint ----
  // cam = THREE.Camera, target = {x,z}, label optional
  HUD.prototype.waypoint = function (cam, target, dist) {
    var wp = this.el["waypoint"]; if (!wp) return;
    if (!target) { wp.classList.add("hidden"); return; }
    var THREE = window.THREE;
    var v = new THREE.Vector3(target.x, G.world.groundHeight(target.x, target.z) + 2.5, target.z);
    v.project(cam);
    var w = window.innerWidth, h = window.innerHeight;
    var behind = v.z > 1;
    var x = (v.x * 0.5 + 0.5) * w;
    var y = (-v.y * 0.5 + 0.5) * h;
    if (behind) { x = w - x; y = h - 10; } // push to bottom edge if behind
    // clamp to screen with margin
    var m = 60;
    x = G.util.clamp(x, m, w - m);
    y = G.util.clamp(y, m, h - m);
    wp.style.left = x + "px";
    wp.style.top = y + "px";
    this.el["waypoint-dist"].textContent = Math.round(dist) + "m";
    wp.classList.remove("hidden");
  };
  HUD.prototype.hideWaypoint = function () { if (this.el["waypoint"]) this.el["waypoint"].classList.add("hidden"); };

  // Radar: blips is array of {x, z, type}, forward is player yaw (radians),
  // px/pz is player world position. Range in world units.
  HUD.prototype.radar = function (blips, px, pz, yaw, range) {
    var host = this.el["radar-blips"];
    host.innerHTML = "";
    var R = 72; // radar radius in px
    var cos = Math.cos(yaw), sin = Math.sin(yaw);
    for (var i = 0; i < blips.length; i++) {
      var b = blips[i];
      var dx = b.x - px, dz = b.z - pz;
      // Rotate into player-facing space (yaw). Forward is -z in three.js default.
      var rx = dx * cos - dz * sin;
      var rz = dx * sin + dz * cos;
      var dist = Math.sqrt(rx * rx + rz * rz);
      if (dist > range) continue;
      var nx = (rx / range) * R;
      var nz = (rz / range) * R;
      var el = document.createElement("div");
      var cls = "blip";
      if (b.type === "obj") cls += " obj";
      else if (b.type === "boss") cls += " boss";
      else if (b.type === "elite") cls += " elite";
      el.className = cls;
      el.style.left = (75 + nx) + "px";
      el.style.top = (75 + nz) + "px";
      host.appendChild(el);
    }
  };

  G.hud = new HUD();
})(window.GAME);
