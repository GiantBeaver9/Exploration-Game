/* ===================================================================
   game.js — renderer, scene, main loop, state machine, waves, scoring
   =================================================================== */
(function (G) {
  "use strict";
  var THREE = window.THREE;

  var STATE = { LOADING: "loading", MENU: "menu", STARMAP: "starmap", PLAYING: "playing", PAUSED: "paused", CLEARED: "cleared", GAMEOVER: "gameover" };

  function Game() {
    this.state = STATE.LOADING;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.clock = null;
    this.time = 0;
    this.score = 0;
    this.kills = 0;
    this.wave = 1;
    this.planet = null;
    this.planetIdx = 0;
    this.maxUnlocked = 0;
    this.cleared = {};        // planetId -> true
    this.enemiesTotal = 0;
    this._intermission = 0;   // countdown to next wave (0 = none)
    this._radarTimer = 0;
    this._raf = null;
  }

  Game.prototype.init = function () {
    var self = this;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    var root = G.$id("game-root");
    root.appendChild(this.renderer.domElement);

    // Scene + camera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1200);
    this.camera.position.set(0, 1.7, 0);
    this.scene.add(this.camera);

    this.clock = new THREE.Clock();

    // Subsystems
    G.hud.init();
    G.world.init(this.scene);
    G.enemies.init(this.scene);
    G.player.init(this.camera);
    G.weapons.init(this.camera);
    G.input.attach(this.renderer.domElement);

    this._loadProgress();

    // Events
    window.addEventListener("resize", function () { self._onResize(); });
    G.bus.on("player-died", function () { self._onDeath(); });
    G.bus.on("pointerlock", function (locked) {
      if (!locked && self.state === STATE.PLAYING) self.pause();
    });
    G.bus.on("key", function (code) {
      if (code === "Escape") {
        if (self.state === STATE.PLAYING) self.pause();
        else if (self.state === STATE.PAUSED) self.resume();
      }
      if (self.state === STATE.PLAYING) {
        if (code === "Digit1") G.weapons.switchTo(0);
        if (code === "Digit2") G.weapons.switchTo(1);
        if (code === "Digit3") G.weapons.switchTo(2);
        if (code === "KeyR") G.weapons.startReload();
      }
    });
    // Mouse wheel weapon switch
    window.addEventListener("wheel", function (e) {
      if (self.state !== STATE.PLAYING) return;
      G.weapons.nextWeapon(e.deltaY > 0 ? 1 : -1);
    }, { passive: true });

    // Start render loop
    this._loop();
  };

  // ---------------- Progress persistence ----------------
  Game.prototype._loadProgress = function () {
    try {
      var raw = localStorage.getItem("starfall.progress");
      if (raw) {
        var d = JSON.parse(raw);
        this.maxUnlocked = d.maxUnlocked || 0;
        this.cleared = d.cleared || {};
        this.highScore = d.highScore || 0;
      }
    } catch (e) { /* ignore */ }
    this.highScore = this.highScore || 0;
  };
  Game.prototype._saveProgress = function () {
    try {
      localStorage.setItem("starfall.progress", JSON.stringify({
        maxUnlocked: this.maxUnlocked, cleared: this.cleared, highScore: this.highScore,
      }));
    } catch (e) { /* ignore */ }
  };

  // ---------------- State transitions ----------------
  Game.prototype.showMenu = function () {
    this.state = STATE.MENU;
    G.input.enabled = false; G.input.exitLock();
    G.hud.hide();
    this._screens("menu");
  };

  Game.prototype.showStarMap = function () {
    this.state = STATE.STARMAP;
    G.input.enabled = false; G.input.exitLock();
    G.hud.hide();
    this._buildStarMap();
    this._screens("starmap");
  };

  Game.prototype._screens = function (id) {
    ["menu", "starmap", "pause", "cleared", "gameover", "loading"].forEach(function (s) {
      var el = G.$id(s); if (el) el.classList.toggle("hidden", s !== id);
    });
    if (!id) document.querySelectorAll(".screen").forEach(function (s) { s.classList.add("hidden"); });
  };

  Game.prototype._buildStarMap = function () {
    var host = G.$id("planet-list");
    host.innerHTML = "";
    var planets = G.world.planets();
    var self = this;
    planets.forEach(function (p, i) {
      var unlocked = i <= self.maxUnlocked;
      var card = document.createElement("div");
      card.className = "planet-card" + (unlocked ? "" : " locked") + (self.cleared[p.id] ? " cleared" : "");
      var orbColor = "#" + p.accent.toString(16).padStart(6, "0");
      var groundColor = "#" + p.ground.toString(16).padStart(6, "0");
      card.innerHTML =
        '<div class="planet-orb" style="background:radial-gradient(circle at 35% 30%, ' + orbColor + ', ' + groundColor + ');"></div>' +
        "<h4>" + p.name + "</h4>" +
        '<div class="planet-meta">' +
        "Biome: <b>" + p.biome + "</b><br>" +
        "Threat: <b>" + p.threat + "</b><br>" +
        "Waves: <b>" + p.waves + "</b><br>" +
        "Gravity: <b>" + (p.gravity / 22).toFixed(2) + "g</b>" +
        (unlocked ? "" : "<br><b style='color:#ff3b5c'>LOCKED</b>") +
        "</div>";
      if (unlocked) card.addEventListener("click", function () { self.startMission(i); });
      host.appendChild(card);
    });
    var stats = G.$id("starmap-stats");
    stats.innerHTML = "CREDITS: <b style='color:#ffcc44'>" + G.util.commas(this.score) +
      "</b> &nbsp;|&nbsp; BEST: <b style='color:#46e6ff'>" + G.util.commas(this.highScore) +
      "</b> &nbsp;|&nbsp; WORLDS CLEARED: <b>" + Object.keys(this.cleared).length + " / " + G.world.planets().length + "</b>";
  };

  // ---------------- Mission ----------------
  Game.prototype.startMission = function (planetIdx) {
    var planets = G.world.planets();
    this.planetIdx = planetIdx;
    this.planet = planets[planetIdx];
    this.wave = 1;
    this._intermission = 0;

    G.audio.init(); G.audio.resume();
    G.audio.warp();
    G.audio.startAmbient(this.planet.ambient);

    G.world.load(this.planet);
    G.enemies.clear();
    G.weapons.reset();
    // Spawn player near the ship, facing outward
    G.player.reset(0, 0);

    G.hud.show();
    G.hud.setPlanet(this.planet.name);
    G.hud.setScore(this.score);
    G.hud.setWeapon(G.weapons.def().name);
    G.hud.setAmmo(G.weapons.cur().mag, G.weapons.cur().reserve);
    G.hud.setHealth(G.player.hp, G.player.maxHp);

    this._screens(null);
    this.state = STATE.PLAYING;
    G.input.enabled = true;
    G.input.requestLock();

    this._startWave();
  };

  Game.prototype._startWave = function () {
    this.enemiesTotal = G.enemies.spawnWave(this.planet, this.wave, G.player.pos);
    G.hud.setWave(this.wave);
    G.hud.setEnemies(G.enemies.alive());
    G.hud.setObjective("Eliminate all hostiles");
    G.hud.toast("WAVE " + this.wave, this.enemiesTotal + " HOSTILES INBOUND");
  };

  Game.prototype.pause = function () {
    if (this.state !== STATE.PLAYING) return;
    this.state = STATE.PAUSED;
    G.input.enabled = false; G.input.exitLock();
    this._screens("pause");
  };

  Game.prototype.resume = function () {
    if (this.state !== STATE.PAUSED) return;
    this._screens(null);
    this.state = STATE.PLAYING;
    G.input.enabled = true; G.input.reset();
    G.input.requestLock();
  };

  Game.prototype.abandon = function () {
    G.audio.stopAmbient();
    G.enemies.clear();
    this.showStarMap();
  };

  // Called by player raycast on kill
  Game.prototype.onKill = function (enemy, headshot) {
    this.kills++;
    var pts = enemy.def.score * (headshot ? 1.5 : 1);
    this.addScore(pts);
    G.hud.setEnemies(G.enemies.alive());
    G.hud.killfeed("<b>YOU</b> &raquo; " + enemy.def.name + (headshot ? " &nbsp;<span style='color:#ffcc44'>HEADSHOT</span>" : ""));
    // Chance to drop a pickup
    if (Math.random() < 0.16) {
      var type = Math.random() < 0.5 ? "health" : "ammo";
      G.world.spawnPickup(type, enemy.x, enemy.z);
    }
    this._checkWaveClear();
  };

  Game.prototype.onHeadshot = function () { /* feedback handled in hitmarker */ };

  Game.prototype.addScore = function (pts) {
    this.score += Math.round(pts);
    if (this.score > this.highScore) this.highScore = this.score;
    G.hud.setScore(this.score);
  };

  Game.prototype._checkWaveClear = function () {
    if (this.state !== STATE.PLAYING) return;
    if (G.enemies.alive() > 0) return;

    // Wave cleared. Drop a resupply.
    G.world.spawnPickup("health", G.player.pos.x + 4, G.player.pos.z + 2);
    G.world.spawnPickup("ammo", G.player.pos.x - 4, G.player.pos.z + 2);

    if (this.wave >= this.planet.waves) {
      this._planetCleared();
    } else {
      this._showCleared(false);
    }
  };

  Game.prototype._showCleared = function (planetDone) {
    this.state = STATE.CLEARED;
    G.input.enabled = false; G.input.exitLock();
    var title = G.$id("cleared-title");
    var text = G.$id("cleared-text");
    var nextBtn = G.$id("btn-next-wave");
    if (planetDone) {
      title.textContent = "SECTOR SECURED";
      title.className = "";
      text.innerHTML = this.planet.name + " is clear. All " + this.planet.waves +
        " waves repelled.<br>Credits earned this run: <b style='color:#ffcc44'>" + G.util.commas(this.score) + "</b>" +
        (this.planetIdx + 1 < G.world.planets().length && this.maxUnlocked >= this.planetIdx + 1
          ? "<br><span style='color:#55ff88'>New destination unlocked on the star map.</span>" : "");
      nextBtn.classList.add("hidden");
    } else {
      title.textContent = "WAVE " + this.wave + " CLEARED";
      title.className = "";
      text.innerHTML = "Resupply collected. Wave " + (this.wave + 1) + " of " + this.planet.waves +
        " is standing by.<br>Credits: <b style='color:#ffcc44'>" + G.util.commas(this.score) + "</b>";
      nextBtn.classList.remove("hidden");
    }
    this._screens("cleared");
  };

  Game.prototype._planetCleared = function () {
    this.cleared[this.planet.id] = true;
    if (this.planetIdx + 1 > this.maxUnlocked) this.maxUnlocked = this.planetIdx + 1;
    this._saveProgress();
    G.audio.stopAmbient();
    this._showCleared(true);
  };

  Game.prototype.nextWave = function () {
    this.wave++;
    this._screens(null);
    this.state = STATE.PLAYING;
    G.input.enabled = true; G.input.reset();
    G.input.requestLock();
    this._startWave();
  };

  Game.prototype._onDeath = function () {
    this.state = STATE.GAMEOVER;
    G.input.enabled = false; G.input.exitLock();
    G.audio.stopAmbient();
    if (this.score > this.highScore) this.highScore = this.score;
    this._saveProgress();
    G.$id("gameover-stats").innerHTML =
      "You fell on <b style='color:#ffcc44'>" + this.planet.name + "</b>, wave <b>" + this.wave + "</b>.<br>" +
      "Kills: <b>" + this.kills + "</b> &nbsp; Credits: <b style='color:#ffcc44'>" + G.util.commas(this.score) + "</b><br>" +
      "Best: <b style='color:#46e6ff'>" + G.util.commas(this.highScore) + "</b>";
    this._screens("gameover");
  };

  Game.prototype.respawn = function () {
    // Restart the current planet from wave 1, keep accumulated score as "best" only
    this.score = 0;
    G.hud.setScore(0);
    this.startMission(this.planetIdx);
  };

  // ---------------- Main loop ----------------
  Game.prototype._loop = function () {
    var self = this;
    this._raf = requestAnimationFrame(function () { self._loop(); });
    var dt = Math.min(this.clock.getDelta(), 0.05); // clamp for stability
    this.time += dt;

    if (this.state === STATE.PLAYING) {
      G.player.update(dt);
      G.enemies.update(dt, G.player.pos, function (dmg) { G.player.damage(dmg); }, null);
      G.world.updatePickups(this.time);

      // Radar (throttled)
      this._radarTimer += dt;
      if (this._radarTimer > 0.08) {
        this._radarTimer = 0;
        var blips = G.enemies.blips();
        if (G.world.ship) blips.push({ x: G.world.ship.x, z: G.world.ship.z, type: "obj" });
        G.hud.radar(blips, G.player.pos.x, G.player.pos.z, G.player.yaw, 90);
      }
    }

    this.renderer.render(this.scene, this.camera);
  };

  Game.prototype._onResize = function () {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  G.game = new Game();
  G.STATE = STATE;
})(window.GAME);
