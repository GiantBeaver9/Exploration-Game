/* ===================================================================
   hud.js — updates the DOM overlay during a mission
   =================================================================== */
(function (G) {
  "use strict";

  function HUD() {
    this.el = {};
  }

  HUD.prototype.init = function () {
    var ids = ["hud", "objective-text", "planet-name", "wave-num", "enemies-left",
      "health-bar", "health-num", "weapon-name", "ammo-mag", "ammo-reserve",
      "reloading", "score-num", "killfeed", "toast", "hitmarker", "damage-vignette",
      "crosshair", "radar-blips"];
    var self = this;
    ids.forEach(function (id) { self.el[id] = G.$id(id); });
  };

  HUD.prototype.show = function () { this.el["hud"].classList.remove("hidden"); };
  HUD.prototype.hide = function () { this.el["hud"].classList.add("hidden"); };

  HUD.prototype.setObjective = function (txt) { this.el["objective-text"].textContent = txt; };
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
  };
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
      el.className = "blip" + (b.type === "obj" ? " obj" : "");
      el.style.left = (75 + nx) + "px";
      el.style.top = (75 + nz) + "px";
      host.appendChild(el);
    }
  };

  G.hud = new HUD();
})(window.GAME);
