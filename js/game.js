/* ===================================================================
   game.js — renderer, main loop, campaign flow + mission controller.
   =================================================================== */
(function (G) {
  "use strict";
  var THREE = window.THREE;

  var STATE = {
    LOADING: "loading", MENU: "menu", CAMPAIGN: "campaign", BRIEFING: "briefing",
    ARMORY: "armory", PLAYING: "playing", PAUSED: "paused", RESULTS: "results", GAMEOVER: "gameover",
  };

  // ------------------------------------------------------------------
  //  MissionController — per-type objective logic
  // ------------------------------------------------------------------
  function Mission(game, act, mission) {
    this.game = game; this.act = act; this.def = mission; this.type = mission.type;
    this.done = false; this.failed = false;
    this.startTime = game.time;
    // shared
    this.waveNum = 0; this.waveMax = mission.waves || 0;
    this.intermission = 0; this.spawnTimer = 0;
    // type-specific
    this.terminals = []; this.nests = []; this.extraction = null;
    this.elite = null; this.eliteSpawned = false;
    this.boss = null; this.bossSpawned = false;
    this.killCount = 0; this.killTarget = mission.killTarget || 0;
    this.extractProgress = 0; this.extractPhase = false;
  }

  Mission.prototype.begin = function () {
    var t = this.type, m = this.def;
    G.hud.setObjective(m.objText);
    G.hud.setWaveVisible(t === "survive" || t === "eliminate");
    switch (t) {
      case "survive": case "eliminate":
        this._nextWave(); break;
      case "extract":
        this._nextWave(); break;
      case "terminals":
        this._placeTerminals(m.terminals); this.spawnTimer = 2; break;
      case "destroy":
        this._placeNests(m.nests); this.spawnTimer = 3; break;
      case "hunt":
        this._nextWave(); break;
      case "boss":
        this._spawnBoss(); break;
    }
    this._updateProgressText();
  };

  Mission.prototype._planetColor = function () {
    var p = G.world.planet; return p ? p.accent : 0xaa3355;
  };

  Mission.prototype._placeTerminals = function (n) {
    for (var i = 0; i < n; i++) {
      var pos = G.world.openPosition(28, G.world.groundSize * 0.55);
      var h = G.world.buildTerminal(pos.x, pos.z);
      this.terminals.push({ h: h, x: pos.x, z: pos.z, progress: 0, hacked: false });
    }
  };
  Mission.prototype._placeNests = function (n) {
    for (var i = 0; i < n; i++) {
      var pos = G.world.openPosition(30, G.world.groundSize * 0.55);
      var h = G.world.buildNest(pos.x, pos.z, this._planetColor());
      var maxHp = Math.round(650 * (1 + (this.def.tier - 1) * 0.12) * G.progression.diff().hp);
      this.nests.push({ h: h, hitbox: h.hitbox, x: pos.x, z: pos.z, hp: maxHp, maxHp: maxHp, dead: false, spawnCd: G.util.rand(3, 6) });
    }
  };
  Mission.prototype._spawnBoss = function () {
    var pos = G.world.openPosition(40, 60);
    this.boss = G.enemies.spawnBoss(this.def.boss, pos.x, pos.z, this.def.tier);
    this.bossSpawned = true;
    G.hud.setWaveVisible(false);
  };
  Mission.prototype._spawnElite = function () {
    var pos = G.world.openPosition(45, 80);
    this.elite = G.enemies.makeElite(this.def.elite, pos.x, pos.z, this.def.tier);
    this.eliteSpawned = true;
  };

  Mission.prototype._nextWave = function () {
    this.waveNum++;
    G.hud.setWave(this.waveNum);
    var count = G.enemies.spawnWave(this.def, this.waveNum, G.player.pos);
    G.hud.setEnemies(G.enemies.aliveWave());
    G.hud.toast("WAVE " + this.waveNum + (this.waveMax ? " / " + this.waveMax : ""), count + " HOSTILES INBOUND");
    G.audio.warp();
    // hunt: spawn the elite on wave 2
    if (this.type === "hunt" && !this.eliteSpawned && this.waveNum >= 1) this._spawnElite();
  };

  // Light continuous pressure for objective missions
  Mission.prototype._pressure = function (dt, cap) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && G.enemies.aliveWave() < cap) {
      this.spawnTimer = G.util.rand(2.5, 4.5);
      var n = G.util.randInt(2, 3);
      for (var i = 0; i < n; i++) {
        var ang = Math.random() * Math.PI * 2, d = G.util.rand(45, 85);
        var x = G.util.clamp(G.player.pos.x + Math.cos(ang) * d, -G.world.groundSize + 6, G.world.groundSize - 6);
        var z = G.util.clamp(G.player.pos.z + Math.sin(ang) * d, -G.world.groundSize + 6, G.world.groundSize - 6);
        G.enemies.spawnWave; // no-op ref to keep clarity
        var e = G.enemies.spawn(G.util.pick(this.def.pool), x, z, this.def.tier);
        e.isAdd = true;
      }
      G.enemies._rebuildHitMeshes();
      G.hud.setEnemies(G.enemies.aliveWave());
    }
  };

  Mission.prototype.update = function (dt) {
    if (this.done) return;
    var t = this.type;

    if (t === "survive" || t === "eliminate") {
      G.hud.setEnemies(G.enemies.aliveWave());
      if (G.enemies.aliveWave() === 0) {
        if (this.waveNum >= this.waveMax) { this._complete(); return; }
        if (this.intermission <= 0) { this.intermission = 4; this.game.spawnResupply(); G.hud.toast("SECTOR CLEAR", "Next wave in 4s"); }
        this.intermission -= dt;
        if (this.intermission <= 0) this._nextWave();
      }
    } else if (t === "terminals") {
      this._pressure(dt, 14);
      this._updateTerminals(dt);
      var hacked = this.terminals.filter(function (x) { return x.hacked; }).length;
      if (hacked >= this.terminals.length) { this._complete(); return; }
    } else if (t === "destroy") {
      this._updateNests(dt);
      var alive = this.nests.filter(function (n) { return !n.dead; }).length;
      if (alive === 0) { this._complete(); return; }
    } else if (t === "hunt") {
      this._pressure(dt, 12);
      if (this.eliteSpawned && !G.enemies.getElite()) { this._complete(); return; }
      // keep waves flowing until elite dies
      if (G.enemies.aliveWave() === 0 && G.enemies.getElite()) this._nextWaveThrottled(dt);
    } else if (t === "extract") {
      if (!this.extractPhase) {
        G.hud.setEnemies(G.enemies.aliveWave());
        if (G.enemies.aliveWave() === 0) {
          if (this.waveNum >= this.waveMax) this._openExtraction();
          else { if (this.intermission <= 0) { this.intermission = 3.5; this.game.spawnResupply(); } this.intermission -= dt; if (this.intermission <= 0) this._nextWave(); }
        }
      } else {
        this._pressure(dt, 10);
        this._updateExtraction(dt);
      }
    } else if (t === "boss") {
      this._pressure(dt, 8);
      if (this.bossSpawned && (!G.enemies.boss || G.enemies.boss.dead)) { this._complete(); return; }
    }

    this._updateProgressText();
    this._updateWaypoint();
  };

  Mission.prototype._nextWaveThrottled = function (dt) {
    this.intermission -= dt;
    if (this.intermission <= 0) { this.intermission = 4; this._nextWave(); }
  };

  Mission.prototype._updateTerminals = function (dt) {
    var HACK = 7; // seconds to hack
    for (var i = 0; i < this.terminals.length; i++) {
      var tm = this.terminals[i]; if (tm.hacked) continue;
      var dx = G.player.pos.x - tm.x, dz = G.player.pos.z - tm.z;
      var near = (dx * dx + dz * dz) < 49; // within 7 units
      if (near) {
        tm.progress += dt / HACK;
        if (tm.progress >= 1) { tm.hacked = true; G.audio.pickup(); G.hud.toast("BEACON SECURED", ""); }
      }
      // visual feedback
      var col = tm.hacked ? 0x55ff88 : (near ? 0xffcc44 : 0x46e6ff);
      if (tm.h.panel) { tm.h.panel.material.color.setHex(col); tm.h.panel.material.emissive.setHex(col); }
      if (tm.h.ring) tm.h.ring.rotation.z += dt * (near ? 6 : 1);
      if (tm.h.light) tm.h.light.color.setHex(col);
    }
  };

  Mission.prototype._updateNests = function (dt) {
    for (var i = 0; i < this.nests.length; i++) {
      var n = this.nests[i]; if (n.dead) continue;
      // pulse core
      if (n.h.core) { var s = 1 + Math.sin(this.game.time * 3 + i) * 0.08; n.h.core.scale.setScalar(s); }
      // spawn adds
      n.spawnCd -= dt;
      if (n.spawnCd <= 0 && G.enemies.aliveWave() < 16) {
        n.spawnCd = G.util.rand(4, 7);
        var ang = Math.random() * Math.PI * 2;
        G.enemies.spawnAt(G.util.pick(this.def.pool), n.x + Math.cos(ang) * 5, n.z + Math.sin(ang) * 5, this.def.tier);
        G.hud.setEnemies(G.enemies.aliveWave());
      }
    }
  };

  Mission.prototype._openExtraction = function () {
    this.extractPhase = true;
    var pos = G.world.openPosition(50, 90);
    this.extraction = G.world.buildExtraction(pos.x, pos.z);
    G.hud.setObjective("Reach the evac pad and hold");
    G.hud.toast("EVAC INBOUND", "Get to the landing zone");
    G.audio.warp();
  };
  Mission.prototype._updateExtraction = function (dt) {
    var e = this.extraction; if (!e) return;
    if (e.ring) e.ring.rotation.z += dt * 2;
    var dx = G.player.pos.x - e.x, dz = G.player.pos.z - e.z;
    var inZone = (dx * dx + dz * dz) < 36; // within 6 units
    if (inZone) { this.extractProgress += dt; if (this.extractProgress >= 5) { this._complete(); return; } }
    else this.extractProgress = Math.max(0, this.extractProgress - dt * 0.5);
  };

  Mission.prototype._updateProgressText = function () {
    var t = this.type, txt = "";
    if (t === "terminals") txt = this.terminals.filter(function (x) { return x.hacked; }).length + " / " + this.terminals.length + " secured";
    else if (t === "destroy") txt = (this.nests.length - this.nests.filter(function (n) { return n.dead; }).length) + " nests remaining";
    else if (t === "hunt") txt = this.eliteSpawned ? (G.enemies.getElite() ? "Elite located — kill it" : "") : "Locating elite…";
    else if (t === "boss") txt = "";
    else if (t === "extract" && this.extractPhase) txt = "Hold evac: " + Math.floor(G.util.clamp(this.extractProgress / 5, 0, 1) * 100) + "%";
    else if (t === "survive" || t === "eliminate") txt = "Wave " + this.waveNum + " / " + this.waveMax;
    G.hud.setObjectiveProgress(txt);
  };

  // Primary waypoint target for the current objective
  Mission.prototype._updateWaypoint = function () {
    var target = null, t = this.type;
    if (t === "terminals") {
      var best = null, bd = Infinity;
      this.terminals.forEach(function (tm) {
        if (tm.hacked) return; var dx = G.player.pos.x - tm.x, dz = G.player.pos.z - tm.z, d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = tm; }
      });
      if (best) target = best;
    } else if (t === "destroy") {
      var bn = null, bnd = Infinity;
      this.nests.forEach(function (n) { if (n.dead) return; var dx = G.player.pos.x - n.x, dz = G.player.pos.z - n.z, d = dx * dx + dz * dz; if (d < bnd) { bnd = d; bn = n; } });
      if (bn) target = bn;
    } else if (t === "extract" && this.extractPhase) target = this.extraction;
    else if (t === "hunt") { var el = G.enemies.getElite(); if (el) target = { x: el.x, z: el.z }; }
    else if (t === "boss") { if (G.enemies.boss) target = { x: G.enemies.boss.x, z: G.enemies.boss.z }; }

    if (target) {
      var dx2 = target.x - G.player.pos.x, dz2 = target.z - G.player.pos.z;
      G.hud.waypoint(this.game.camera, target, Math.sqrt(dx2 * dx2 + dz2 * dz2));
    } else G.hud.hideWaypoint();
  };

  Mission.prototype.onNestDestroyed = function () {
    G.hud.toast("NEST DESTROYED", "");
  };

  Mission.prototype._complete = function () {
    if (this.done) return;
    this.done = true;
    this.game._missionComplete(this.game.time - this.startTime);
  };

  // ------------------------------------------------------------------
  //  Game
  // ------------------------------------------------------------------
  function Game() {
    this.state = STATE.LOADING;
    this.renderer = null; this.scene = null; this.camera = null; this.clock = null;
    this.time = 0;
    this.act = null; this.def = null; this.mission = null;
    this.planet = null;
    this._radarTimer = 0; this._raf = null;
  }

  Game.prototype.init = function () {
    var self = this;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    G.$id("game-root").appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1200);
    this.camera.position.set(0, 1.7, 0);
    this.scene.add(this.camera);
    this.clock = new THREE.Clock();

    G.hud.init();
    G.world.init(this.scene);
    G.enemies.init(this.scene);
    G.player.init(this.camera);
    G.weapons.init(this.camera);
    G.input.attach(this.renderer.domElement);
    G.progression.load();

    window.addEventListener("resize", function () { self._onResize(); });
    G.bus.on("player-died", function () { self._onDeath(); });
    G.bus.on("pointerlock", function (locked) { if (!locked && self.state === STATE.PLAYING) self.pause(); });
    G.bus.on("key", function (code) {
      if (code === "Escape") { if (self.state === STATE.PLAYING) self.pause(); else if (self.state === STATE.PAUSED) self.resume(); }
      if (self.state === STATE.PLAYING) {
        if (code === "KeyR") G.weapons.startReload();
        if (code.indexOf("Digit") === 0) { var n = parseInt(code.slice(5), 10) - 1; G.weapons.switchSlot(n); }
      }
    });
    window.addEventListener("wheel", function (e) { if (self.state === STATE.PLAYING) G.weapons.nextWeapon(e.deltaY > 0 ? 1 : -1); }, { passive: true });

    this._loop();
  };

  // ---------------- Screens ----------------
  Game.prototype._screens = function (id) {
    ["menu", "campaign", "briefing", "armory", "pause", "results", "gameover", "loading"].forEach(function (s) {
      var el = G.$id(s); if (el) el.classList.toggle("hidden", s !== id);
    });
  };

  Game.prototype.showMenu = function () {
    this.state = STATE.MENU; G.input.enabled = false; G.input.exitLock(); G.hud.hide();
    this._screens("menu");
  };

  Game.prototype.showCampaign = function () {
    this.state = STATE.CAMPAIGN; G.input.enabled = false; G.input.exitLock(); G.hud.hide();
    this._buildCampaignMap();
    this._screens("campaign");
  };

  Game.prototype._buildCampaignMap = function () {
    var host = G.$id("act-list"); host.innerHTML = "";
    var self = this, P = G.progression;
    G.campaign.acts.forEach(function (act) {
      var planet = G.world.planetById(act.planet);
      var section = document.createElement("div");
      section.className = "act-section";
      var accent = "#" + planet.accent.toString(16).padStart(6, "0");
      section.innerHTML = '<div class="act-head"><span class="act-orb" style="background:radial-gradient(circle at 35% 30%,' + accent + ',#0a0a12)"></span>' +
        '<div><h3>' + act.name + '</h3><p class="act-intro">' + act.intro + '</p></div></div>';
      var row = document.createElement("div"); row.className = "mission-row";
      act.missions.forEach(function (m) {
        var unlocked = P.isUnlockedMission(m.id);
        var complete = P.isComplete(m.id);
        var card = document.createElement("div");
        card.className = "mission-card" + (unlocked ? "" : " locked") + (complete ? " complete" : "") + (m.type === "boss" ? " boss" : "");
        card.innerHTML = '<div class="m-type">' + m.type.toUpperCase() + '</div>' +
          '<div class="m-name">' + m.name + '</div>' +
          '<div class="m-obj">' + m.objText + '</div>' +
          '<div class="m-reward">◈ ' + m.reward.credits + ' &nbsp; ✦ ' + m.reward.xp + ' XP</div>' +
          (unlocked ? "" : '<div class="m-lock">LOCKED</div>');
        if (unlocked) card.addEventListener("click", function () { self.showBriefing(m.id); });
        row.appendChild(card);
      });
      section.appendChild(row);
      host.appendChild(section);
    });
    this._refreshTopStats();
  };

  Game.prototype._refreshTopStats = function () {
    var P = G.progression;
    var el = G.$id("campaign-stats");
    if (el) el.innerHTML =
      "LVL <b>" + P.level + "</b> &nbsp;|&nbsp; ◈ <b style='color:#ffcc44'>" + G.util.commas(P.credits) + "</b>" +
      " &nbsp;|&nbsp; SKILL PTS <b style='color:#55ff88'>" + P.skillPoints + "</b>" +
      " &nbsp;|&nbsp; MISSIONS <b>" + P.completedCount() + " / " + G.campaign.total() + "</b>" +
      " &nbsp;|&nbsp; <b style='color:#46e6ff'>" + P.diff().name + "</b>";
    var dsel = G.$id("difficulty-current"); if (dsel) dsel.textContent = P.diff().name;
  };

  Game.prototype.showBriefing = function (missionId) {
    var found = G.campaign.findMission(missionId);
    if (!found) return;
    this.act = found.act; this.def = found.mission;
    this.state = STATE.BRIEFING; G.input.enabled = false; G.input.exitLock(); G.hud.hide();
    var planet = G.world.planetById(found.act.planet);
    G.$id("brief-title").textContent = found.mission.name;
    G.$id("brief-act").textContent = found.act.name + " — " + planet.name + " (" + planet.biome + ")";
    G.$id("brief-text").textContent = found.mission.brief;
    G.$id("brief-obj").textContent = found.mission.objText;
    G.$id("brief-reward").innerHTML = "◈ " + found.mission.reward.credits + " credits &nbsp; ✦ " + found.mission.reward.xp + " XP" +
      (found.mission.hazard ? ' &nbsp; <span style="color:#ff7744">⚠ ' + found.mission.hazard.toUpperCase() + " HAZARD</span>" : "");
    this._screens("briefing");
  };

  Game.prototype.showArmory = function () {
    this.state = STATE.ARMORY; G.input.enabled = false; G.input.exitLock(); G.hud.hide();
    G.armory.render();
    this._screens("armory");
  };

  // ---------------- Mission lifecycle ----------------
  Game.prototype.startMission = function (missionId) {
    if (missionId) { var f = G.campaign.findMission(missionId); if (f) { this.act = f.act; this.def = f.mission; } }
    var planet = G.world.planetById(this.act.planet);
    this.planet = planet;

    G.audio.init(); G.audio.resume(); G.audio.warp(); G.audio.startAmbient(planet.ambient);

    G.world.load(planet);
    if (this.def.hazard) G.world.placeHazards(this.def.hazard, this.def.hazard === "lava" ? 6 : 8);
    G.enemies.clear();
    G.weapons.reset();
    G.player.reset(0, 0);

    G.hud.show();
    G.hud.setPlanet(planet.name);
    G.hud.setWeapon(G.weapons.def().name);
    G.hud.setAmmo(G.weapons.cur().mag, G.weapons.cur().reserve);
    G.hud.setHealth(G.player.hp, G.player.maxHp);
    G.hud.setGrenades(G.player.grenades);
    this._updateXpHud();
    G.hud.hideBoss(); G.hud.hideWaypoint();

    this.mission = new Mission(this, this.act, this.def);

    this._screens(null); G.hud.show();
    this.state = STATE.PLAYING; G.input.enabled = true; G.input.requestLock();

    this.mission.begin();
  };

  Game.prototype.spawnResupply = function () {
    var p = G.player.pos;
    G.world.spawnPickup("health", p.x + G.util.rand(-6, 6), p.z + G.util.rand(4, 10));
    G.world.spawnPickup("ammo", p.x + G.util.rand(-6, 6), p.z + G.util.rand(4, 10));
  };

  // Nest raycast hooks (used by player)
  Game.prototype.nestHitMeshes = function () {
    if (!this.mission || !this.mission.nests) return [];
    return this.mission.nests.filter(function (n) { return !n.dead; }).map(function (n) { return n.hitbox; });
  };
  Game.prototype.damageNest = function (hitboxMesh, amount) {
    var n = this._findNest(hitboxMesh); if (!n || n.dead) return;
    n.hp -= amount;
    if (n.h.core) { n.h.core.material.emissiveIntensity = 1.6; setTimeout(function () { if (n.h.core.material) n.h.core.material.emissiveIntensity = 0.9; }, 60); }
    G.audio.hit();
    if (n.hp <= 0) this._destroyNest(n);
  };
  Game.prototype.splashNests = function (pos, radius, dmg) {
    if (!this.mission || !this.mission.nests) return;
    for (var i = 0; i < this.mission.nests.length; i++) {
      var n = this.mission.nests[i]; if (n.dead) continue;
      var dx = n.x - pos.x, dz = n.z - pos.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d < radius) { n.hp -= dmg * (1 - d / radius); if (n.hp <= 0) this._destroyNest(n); }
    }
  };
  Game.prototype._findNest = function (mesh) {
    var ns = this.mission.nests;
    for (var i = 0; i < ns.length; i++) if (ns[i].hitbox === mesh) return ns[i];
    return null;
  };
  Game.prototype._destroyNest = function (n) {
    n.dead = true;
    G.enemies._burst(n.h.group.position, 0xffaa33, 40);
    G.audio.explosion();
    this.scene.remove(n.h.group);
    // remove from obstacles
    for (var i = G.world.obstacles.length - 1; i >= 0; i--) {
      var o = G.world.obstacles[i];
      if (Math.abs(o.x - n.x) < 0.5 && Math.abs(o.z - n.z) < 0.5) { G.world.obstacles.splice(i, 1); break; }
    }
    this.mission.onNestDestroyed();
    this.addRewardsFor({ score: 500, xp: 60 });
  };

  // ---------------- Kills / rewards ----------------
  Game.prototype.onKill = function (enemy, headshot) {
    var mult = G.progression.diff().reward;
    var credits = Math.round((enemy.def.score || 50) * (headshot ? 1.4 : 1) * mult);
    G.progression.addCredits(credits);
    var lvls = G.progression.addXp(enemy.def.xp || 10);
    // Leech
    var leech = G.progression.leechLevel();
    if (leech) G.player.heal(leech * 3);
    if (lvls > 0) { G.hud.toast("LEVEL UP", "LVL " + G.progression.level + " — skill point earned"); G.audio.pickup(); G.player.heal(20); }
    this._updateXpHud();
    G.hud.setScore(G.progression.credits);
    G.hud.killfeed("<b>YOU</b> &raquo; " + enemy.def.name + (headshot ? " &nbsp;<span style='color:#ffcc44'>HEADSHOT</span>" : ""));
    if (Math.random() < 0.14) G.world.spawnPickup(Math.random() < 0.5 ? "health" : "ammo", enemy.x, enemy.z);
    if (this.mission) G.hud.setEnemies(G.enemies.aliveWave());
  };
  Game.prototype.onHeadshot = function () {};
  Game.prototype.addRewardsFor = function (r) {
    G.progression.addCredits(Math.round((r.score || 0) * G.progression.diff().reward));
    if (r.xp) { var l = G.progression.addXp(r.xp); if (l > 0) { G.hud.toast("LEVEL UP", "LVL " + G.progression.level); } }
    this._updateXpHud(); G.hud.setScore(G.progression.credits);
  };

  Game.prototype._updateXpHud = function () {
    var P = G.progression;
    G.hud.setLevel(P.level, P.xp / P.xpToNext());
  };

  // ---------------- Pause / resume ----------------
  Game.prototype.pause = function () {
    if (this.state !== STATE.PLAYING) return;
    this.state = STATE.PAUSED; G.input.enabled = false; G.input.exitLock(); this._screens("pause");
  };
  Game.prototype.resume = function () {
    if (this.state !== STATE.PAUSED) return;
    this._screens(null); G.hud.show(); this.state = STATE.PLAYING; G.input.enabled = true; G.input.reset(); G.input.requestLock();
  };
  Game.prototype.abandon = function () {
    G.audio.stopAmbient(); G.enemies.clear(); G.world.clear(); this.mission = null;
    G.progression.save();
    this.showCampaign();
  };

  // ---------------- Mission complete / death ----------------
  Game.prototype._missionComplete = function (elapsed) {
    this.state = STATE.RESULTS; G.input.enabled = false; G.input.exitLock();
    G.audio.stopAmbient();
    var P = G.progression, m = this.def;
    var firstTime = !P.isComplete(m.id);
    // Reward bonus
    P.addCredits(m.reward.credits);
    var lv = P.addXp(m.reward.xp);
    P.completeMission(m.id, m.reward.credits, elapsed);
    var nextId = G.campaign.nextMissionId(m.id);
    P.save();

    var mins = Math.floor(elapsed / 60), secs = Math.floor(elapsed % 60);
    G.$id("results-title").textContent = m.type === "boss" ? "BOSS DEFEATED" : "MISSION COMPLETE";
    G.$id("results-stats").innerHTML =
      "<b>" + m.name + "</b> secured in " + mins + "m " + (secs < 10 ? "0" : "") + secs + "s.<br>" +
      "Mission bonus: ◈ <b style='color:#ffcc44'>" + m.reward.credits + "</b> &nbsp; ✦ <b>" + m.reward.xp + " XP</b><br>" +
      "Level <b>" + P.level + "</b> &nbsp; Credits <b style='color:#ffcc44'>" + G.util.commas(P.credits) + "</b> &nbsp; Skill points <b style='color:#55ff88'>" + P.skillPoints + "</b>" +
      (lv > 0 ? "<br><span style='color:#55ff88'>LEVELED UP! +" + lv + " skill point" + (lv > 1 ? "s" : "") + " — spend them in the Armory.</span>" : "") +
      (firstTime && nextId ? "<br><span style='color:#46e6ff'>Next mission unlocked.</span>" : "") +
      (!nextId ? "<br><span style='color:#ffcc44'>You have reclaimed the frontier. The campaign is complete, Commander.</span>" : "");
    this._nextId = nextId;
    G.$id("btn-next-mission").classList.toggle("hidden", !nextId);
    this._screens("results");
    G.enemies.clear(); G.world.clear(); this.mission = null;
  };

  Game.prototype.nextMission = function () {
    if (this._nextId) this.startMission(this._nextId);
    else this.showCampaign();
  };

  Game.prototype._onDeath = function () {
    this.state = STATE.GAMEOVER; G.input.enabled = false; G.input.exitLock();
    G.audio.stopAmbient(); G.progression.save();
    var m = this.def;
    G.$id("gameover-stats").innerHTML =
      "You fell during <b>" + (m ? m.name : "the mission") + "</b>.<br>" +
      "Progress kept: Level <b>" + G.progression.level + "</b>, ◈ <b style='color:#ffcc44'>" + G.util.commas(G.progression.credits) + "</b> credits.<br>" +
      "Regroup, upgrade in the Armory, and redeploy.";
    this._screens("gameover");
    G.enemies.clear(); G.world.clear(); this.mission = null;
  };

  Game.prototype.retryMission = function () { this.startMission(this.def.id); };

  // ---------------- Main loop ----------------
  Game.prototype._loop = function () {
    var self = this;
    this._raf = requestAnimationFrame(function () { self._loop(); });
    var dt = Math.min(this.clock.getDelta(), 0.05);
    this.time += dt;

    if (this.state === STATE.PLAYING) {
      G.player.update(dt);
      G.enemies.update(dt, G.player.pos, function (dmg) { G.player.damage(dmg); });
      G.world.updatePickups(this.time);
      G.hud.setGrenades(G.player.grenades);
      if (this.mission) this.mission.update(dt);

      this._radarTimer += dt;
      if (this._radarTimer > 0.08) {
        this._radarTimer = 0;
        var blips = G.enemies.blips();
        if (this.mission) {
          this.mission.terminals.forEach(function (t) { if (!t.hacked) blips.push({ x: t.x, z: t.z, type: "obj" }); });
          this.mission.nests.forEach(function (n) { if (!n.dead) blips.push({ x: n.x, z: n.z, type: "obj" }); });
          if (this.mission.extraction) blips.push({ x: this.mission.extraction.x, z: this.mission.extraction.z, type: "obj" });
        }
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
